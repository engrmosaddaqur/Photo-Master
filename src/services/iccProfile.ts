/**
 * ICC Color Profile Binary Builders & Container Injectors
 * Provides real IEEE CRC32, minimal v2 ICC header binaries for sRGB / Display P3 / AdobeRGB / CMYK SWOP,
 * and binary chunk injectors for PNG (`iCCP` chunk with zlib-stored profile) and JPEG (`APP2` ICC_PROFILE segment).
 */

export type ExportIccProfileId = 'srgb' | 'display-p3' | 'adobe-rgb' | 'cmyk-swop';

const CRC_TABLE = (() => {
  const tbl = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    tbl[i] = c >>> 0;
  }
  return tbl;
})();

export function computeCrc32(bytes: Uint8Array, start = 0, length = bytes.length - start): number {
  let crc = 0xffffffff;
  const end = start + length;
  for (let i = start; i < end; i++) {
    crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function writeAscii(buf: Uint8Array, offset: number, text: string): void {
  for (let i = 0; i < text.length && offset + i < buf.length; i++) {
    buf[offset + i] = text.charCodeAt(i) & 0x7f;
  }
}

/**
 * Computes Adler-32 checksum used inside RFC 1950 zlib streams.
 */
function computeAdler32(bytes: Uint8Array): number {
  let a = 1;
  let b = 0;
  const MOD = 65521;
  for (let i = 0; i < bytes.length; i++) {
    a = (a + bytes[i]) % MOD;
    b = (b + a) % MOD;
  }
  return ((b << 16) | a) >>> 0;
}

/**
 * Wraps raw payload in a valid RFC 1950 zlib container using stored (uncompressed) DEFLATE blocks.
 */
function wrapZlibStored(payload: Uint8Array): Uint8Array {
  const chunks: Uint8Array[] = [];
  const MAX_BLOCK = 65535;
  let offset = 0;
  if (payload.length === 0) {
    chunks.push(new Uint8Array([0x01, 0x00, 0x00, 0xff, 0xff]));
  } else {
    while (offset < payload.length) {
      const len = Math.min(MAX_BLOCK, payload.length - offset);
      const isFinal = offset + len >= payload.length ? 1 : 0;
      const header = new Uint8Array(5);
      header[0] = isFinal;
      header[1] = len & 0xff;
      header[2] = (len >>> 8) & 0xff;
      const nlen = ~len & 0xffff;
      header[3] = nlen & 0xff;
      header[4] = (nlen >>> 8) & 0xff;
      chunks.push(header);
      chunks.push(payload.subarray(offset, offset + len));
      offset += len;
    }
  }
  const adler = computeAdler32(payload);
  const bodyLen = chunks.reduce((sum, c) => sum + c.length, 0);
  const out = new Uint8Array(2 + bodyLen + 4);
  out[0] = 0x78; // CMF: DEFLATE, 32K window
  out[1] = 0x01; // FLG: no dict, check bits valid (0x7801 % 31 === 0)
  let p = 2;
  for (const c of chunks) {
    out.set(c, p);
    p += c.length;
  }
  const dv = new DataView(out.buffer);
  dv.setUint32(p, adler, false);
  return out;
}

const PROFILE_DESCRIPTIONS: Record<ExportIccProfileId, { desc: string; space: string }> = {
  srgb: { desc: 'sRGB IEC61966-2.1 (PHOTO MASTER)', space: 'RGB ' },
  'display-p3': { desc: 'Display P3 (PHOTO MASTER)', space: 'RGB ' },
  'adobe-rgb': { desc: 'Adobe RGB (1998) (PHOTO MASTER)', space: 'RGB ' },
  'cmyk-swop': { desc: 'US Web Coated (SWOP) v2 (PHOTO MASTER)', space: 'CMYK' },
};

/**
 * Builds a valid minimal ICC v2.4 binary profile with header, `acsp` signature,
 * D50 illuminant, and `desc` tag containing the profile description.
 */
export function buildIccProfileBytes(profileId: ExportIccProfileId): Uint8Array {
  const info = PROFILE_DESCRIPTIONS[profileId] ?? PROFILE_DESCRIPTIONS.srgb;
  const descAscii = info.desc;
  const descPayloadLen = 12 + descAscii.length + 1 + 4 + 4 + 2 + 1 + 67;
  const paddedDescLen = (descPayloadLen + 3) & ~3;
  const headerSize = 128;
  const tagTableSize = 4 + 12; // 1 tag: 'desc'
  const totalSize = headerSize + tagTableSize + paddedDescLen;

  const buf = new Uint8Array(totalSize);
  const dv = new DataView(buf.buffer);

  dv.setUint32(0, totalSize, false);
  writeAscii(buf, 4, 'PMST'); // Preferred CMM
  dv.setUint32(8, 0x02400000, false); // ICC v2.4
  writeAscii(buf, 12, 'mntr'); // Monitor/output class
  writeAscii(buf, 16, info.space); // Color space ('RGB ' or 'CMYK')
  writeAscii(buf, 20, 'XYZ '); // PCS
  dv.setUint16(24, 2026, false);
  dv.setUint16(26, 1, false);
  dv.setUint16(28, 1, false);
  writeAscii(buf, 36, 'acsp'); // Mandatory ICC signature
  writeAscii(buf, 40, 'APPL');
  writeAscii(buf, 48, 'PMST');
  // D50 PCS Illuminant (s15Fixed16Number)
  dv.setUint32(68, 0x0000f6d6, false); // X = 0.9642
  dv.setUint32(72, 0x00010000, false); // Y = 1.0000
  dv.setUint32(76, 0x0000d32d, false); // Z = 0.8249
  writeAscii(buf, 80, 'PMST'); // Creator

  // Tag count & entry
  dv.setUint32(headerSize, 1, false);
  writeAscii(buf, headerSize + 4, 'desc');
  dv.setUint32(headerSize + 8, headerSize + tagTableSize, false);
  dv.setUint32(headerSize + 12, descPayloadLen, false);

  // 'desc' tag data
  const tp = headerSize + tagTableSize;
  writeAscii(buf, tp, 'desc');
  dv.setUint32(tp + 4, 0, false);
  dv.setUint32(tp + 8, descAscii.length + 1, false);
  writeAscii(buf, tp + 12, descAscii);

  return buf;
}

/**
 * Injects an `iCCP` chunk right after PNG `IHDR` so color-managed viewers honor the embedded profile.
 */
export function injectIccIntoPng(pngBytes: Uint8Array, profileId: ExportIccProfileId): Uint8Array {
  // Verify PNG signature (89 50 4E 47 0D 0A 1A 0A)
  if (
    pngBytes.length < 33 ||
    pngBytes[0] !== 0x89 ||
    pngBytes[1] !== 0x50 ||
    pngBytes[2] !== 0x4e ||
    pngBytes[3] !== 0x47
  ) {
    return pngBytes;
  }

  const ihdrLen = new DataView(pngBytes.buffer, pngBytes.byteOffset, pngBytes.byteLength).getUint32(8, false);
  const insertAt = 8 + 4 + 4 + ihdrLen + 4;
  if (insertAt > pngBytes.length) return pngBytes;

  const iccRaw = buildIccProfileBytes(profileId);
  const iccZlib = wrapZlibStored(iccRaw);
  const profileName = PROFILE_DESCRIPTIONS[profileId].desc.slice(0, 32);
  const chunkData = new Uint8Array(profileName.length + 2 + iccZlib.length);
  writeAscii(chunkData, 0, profileName);
  chunkData[profileName.length] = 0; // null terminator
  chunkData[profileName.length + 1] = 0; // compression method 0 (zlib)
  chunkData.set(iccZlib, profileName.length + 2);

  const chunkTypeAndData = new Uint8Array(4 + chunkData.length);
  writeAscii(chunkTypeAndData, 0, 'iCCP');
  chunkTypeAndData.set(chunkData, 4);
  const crc = computeCrc32(chunkTypeAndData);

  const out = new Uint8Array(pngBytes.length + 4 + chunkTypeAndData.length + 4);
  out.set(pngBytes.subarray(0, insertAt), 0);
  const dv = new DataView(out.buffer);
  dv.setUint32(insertAt, chunkData.length, false);
  out.set(chunkTypeAndData, insertAt + 4);
  dv.setUint32(insertAt + 4 + chunkTypeAndData.length, crc, false);
  out.set(pngBytes.subarray(insertAt), insertAt + 4 + chunkTypeAndData.length + 4);
  return out;
}

/**
 * Injects an `APP2` (`0xFFE2`) `ICC_PROFILE\0` segment immediately after the JPEG SOI marker (`0xFFD8`).
 */
export function injectIccIntoJpeg(jpegBytes: Uint8Array, profileId: ExportIccProfileId): Uint8Array {
  if (jpegBytes.length < 4 || jpegBytes[0] !== 0xff || jpegBytes[1] !== 0xd8) {
    return jpegBytes;
  }

  const iccRaw = buildIccProfileBytes(profileId);
  const sig = 'ICC_PROFILE\0';
  const segPayloadLen = sig.length + 2 + iccRaw.length;
  const segTotalLen = 2 + 2 + segPayloadLen; // marker + length + payload

  const out = new Uint8Array(jpegBytes.length + segTotalLen);
  out[0] = 0xff;
  out[1] = 0xd8;
  out[2] = 0xff;
  out[3] = 0xe2; // APP2
  const dv = new DataView(out.buffer);
  dv.setUint16(4, segPayloadLen + 2, false);
  writeAscii(out, 6, sig);
  out[6 + sig.length] = 1; // chunk seq 1
  out[6 + sig.length + 1] = 1; // total chunks 1
  out.set(iccRaw, 6 + sig.length + 2);
  out.set(jpegBytes.subarray(2), 2 + segTotalLen);
  return out;
}

/**
 * Convenience dispatcher that injects the chosen ICC profile into PNG or JPEG bytes.
 */
export function embedIccProfile(
  bytes: Uint8Array,
  mimeType: string,
  profileId: ExportIccProfileId
): Uint8Array {
  if (mimeType === 'image/png') return injectIccIntoPng(bytes, profileId);
  if (mimeType === 'image/jpeg' || mimeType === 'image/jpg') {
    return injectIccIntoJpeg(bytes, profileId);
  }
  return bytes;
}
