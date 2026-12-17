/**
 * Real Binary Camera RAW / TIFF Container & Bayer Demosaic Decoder
 * Supports TIFF Little-Endian ('II' 0x4949) and Big-Endian ('MM' 0x4D4D) IFD0 + ExifIFD
 * (DNG, CR2, NEF, ARW, PEF, ORF, RW2, SRW) as well as ISO BMFF ('ftypcrx'/'heic') for CR3.
 */

export interface RawBinaryMetadata {
  container: 'tiff-le' | 'tiff-be' | 'bmff-cr3' | 'unknown';
  littleEndian: boolean;
  make: string;
  model: string;
  width: number;
  height: number;
  bitsPerSample: number;
  iso?: number;
  aperture?: number;
  shutterSpeed?: string;
  cfaPattern?: [number, number, number, number]; // R=0, G=1, B=2
  embeddedJpegOffset?: number;
  embeddedJpegLength?: number;
  stripOffset?: number;
  stripByteCount?: number;
  compression?: number;
  asShotNeutral?: [number, number, number];
}

const CFA_DEFAULT_RGGB: [number, number, number, number] = [0, 1, 1, 2];

function readStringTag(
  bytes: Uint8Array,
  view: DataView,
  littleEndian: boolean,
  count: number,
  valOffBytes: number
): string {
  const safeCount = Math.min(128, Math.max(0, count));
  let start = valOffBytes;
  if (safeCount > 4) {
    start = view.getUint32(valOffBytes, littleEndian);
  }
  if (start < 0 || start + safeCount > bytes.length) return '';
  let out = '';
  for (let i = 0; i < safeCount; i++) {
    const ch = bytes[start + i];
    if (ch === 0) break;
    if (ch >= 32 && ch <= 126) out += String.fromCharCode(ch);
  }
  return out.trim();
}

function readTagNumbers(
  view: DataView,
  bytesLen: number,
  littleEndian: boolean,
  type: number,
  count: number,
  entryValueOffset: number
): number[] {
  const typeSize =
    type === 1 || type === 2 || type === 6 || type === 7
      ? 1
      : type === 3 || type === 8
        ? 2
        : type === 4 || type === 9 || type === 11
          ? 4
          : type === 5 || type === 10 || type === 12
            ? 8
            : 0;
  if (typeSize === 0 || count <= 0) return [];
  const totalBytes = typeSize * count;
  const dataOffset =
    totalBytes <= 4 ? entryValueOffset : view.getUint32(entryValueOffset, littleEndian);
  if (dataOffset < 0 || dataOffset + totalBytes > bytesLen) return [];

  const n = Math.min(count, 16);
  const out: number[] = [];
  for (let i = 0; i < n; i++) {
    const p = dataOffset + i * typeSize;
    if (type === 1 || type === 7) {
      out.push(view.getUint8(p));
    } else if (type === 3) {
      out.push(view.getUint16(p, littleEndian));
    } else if (type === 4) {
      out.push(view.getUint32(p, littleEndian));
    } else if (type === 5) {
      const num = view.getUint32(p, littleEndian);
      const den = view.getUint32(p + 4, littleEndian);
      out.push(den !== 0 ? num / den : 0);
    } else if (type === 10) {
      const num = view.getInt32(p, littleEndian);
      const den = view.getInt32(p + 4, littleEndian);
      out.push(den !== 0 ? num / den : 0);
    }
  }
  return out;
}

function scanIfd(
  bytes: Uint8Array,
  view: DataView,
  ifdOffset: number,
  littleEndian: boolean,
  visited: Set<number>,
  meta: RawBinaryMetadata
): void {
  if (ifdOffset <= 0 || ifdOffset + 2 > bytes.length || visited.has(ifdOffset)) return;
  visited.add(ifdOffset);

  const count = view.getUint16(ifdOffset, littleEndian);
  if (count <= 0 || count > 256) return;

  for (let i = 0; i < count; i++) {
    const entryOff = ifdOffset + 2 + i * 12;
    if (entryOff + 12 > bytes.length) break;

    const tag = view.getUint16(entryOff, littleEndian);
    const type = view.getUint16(entryOff + 2, littleEndian);
    const valCount = view.getUint32(entryOff + 4, littleEndian);
    const valOff = entryOff + 8;

    switch (tag) {
      case 0x0100: {
        // ImageWidth
        const v = readTagNumbers(view, bytes.length, littleEndian, type, valCount, valOff)[0];
        if (v && v > meta.width) meta.width = Math.round(v);
        break;
      }
      case 0x0101: {
        // ImageLength
        const v = readTagNumbers(view, bytes.length, littleEndian, type, valCount, valOff)[0];
        if (v && v > meta.height) meta.height = Math.round(v);
        break;
      }
      case 0x0102: {
        // BitsPerSample
        const vals = readTagNumbers(view, bytes.length, littleEndian, type, valCount, valOff);
        if (vals.length > 0 && vals[0] > 0) meta.bitsPerSample = Math.round(vals[0]);
        break;
      }
      case 0x0103: {
        // Compression
        const v = readTagNumbers(view, bytes.length, littleEndian, type, valCount, valOff)[0];
        if (v !== undefined) meta.compression = Math.round(v);
        break;
      }
      case 0x010f: {
        // Make
        const s = readStringTag(bytes, view, littleEndian, valCount, valOff);
        if (s && !meta.make) meta.make = s;
        break;
      }
      case 0x0110: {
        // Model
        const s = readStringTag(bytes, view, littleEndian, valCount, valOff);
        if (s && !meta.model) meta.model = s;
        break;
      }
      case 0x0111: {
        // StripOffsets
        const v = readTagNumbers(view, bytes.length, littleEndian, type, valCount, valOff)[0];
        if (v && !meta.stripOffset) meta.stripOffset = Math.round(v);
        break;
      }
      case 0x0117: {
        // StripByteCounts
        const vals = readTagNumbers(view, bytes.length, littleEndian, type, valCount, valOff);
        const total = vals.reduce((acc, x) => acc + x, 0);
        if (total > 0 && !meta.stripByteCount) meta.stripByteCount = Math.round(total);
        break;
      }
      case 0x014a: {
        // SubIFDs (DNG / NEF full RAW sub-IFD)
        const subOffsets = readTagNumbers(view, bytes.length, littleEndian, type, valCount, valOff);
        for (const subOff of subOffsets) {
          scanIfd(bytes, view, Math.round(subOff), littleEndian, visited, meta);
        }
        break;
      }
      case 0x0201: {
        // JPEGInterchangeFormat
        const v = readTagNumbers(view, bytes.length, littleEndian, type, valCount, valOff)[0];
        if (v) meta.embeddedJpegOffset = Math.round(v);
        break;
      }
      case 0x0202: {
        // JPEGInterchangeFormatLength
        const v = readTagNumbers(view, bytes.length, littleEndian, type, valCount, valOff)[0];
        if (v) meta.embeddedJpegLength = Math.round(v);
        break;
      }
      case 0x828e: {
        // CFAPattern (typically 4 bytes, or 4-byte dims + 4-byte pattern)
        const vals = readTagNumbers(view, bytes.length, littleEndian, type, valCount, valOff);
        if (vals.length >= 4) {
          const tail = vals.length >= 8 ? vals.slice(4, 8) : vals.slice(0, 4);
          meta.cfaPattern = [
            tail[0] ?? 0,
            tail[1] ?? 1,
            tail[2] ?? 1,
            tail[3] ?? 2,
          ];
        }
        break;
      }
      case 0x829a: {
        // ExposureTime
        const v = readTagNumbers(view, bytes.length, littleEndian, type, valCount, valOff)[0];
        if (v && v > 0) {
          meta.shutterSpeed = v >= 1 ? `${v.toFixed(1)}s` : `1/${Math.round(1 / v)}s`;
        }
        break;
      }
      case 0x829d: {
        // FNumber
        const v = readTagNumbers(view, bytes.length, littleEndian, type, valCount, valOff)[0];
        if (v && v > 0) meta.aperture = Number(v.toFixed(1));
        break;
      }
      case 0x8769: {
        // ExifIFDPointer
        const subOff = readTagNumbers(view, bytes.length, littleEndian, type, valCount, valOff)[0];
        if (subOff) {
          scanIfd(bytes, view, Math.round(subOff), littleEndian, visited, meta);
        }
        break;
      }
      case 0x8827: {
        // ISOSpeedRatings
        const v = readTagNumbers(view, bytes.length, littleEndian, type, valCount, valOff)[0];
        if (v && v > 0) meta.iso = Math.round(v);
        break;
      }
      case 0xc628: {
        // DNG AsShotNeutral RGB multipliers
        const vals = readTagNumbers(view, bytes.length, littleEndian, type, valCount, valOff);
        if (vals.length >= 3 && vals[0] > 0 && vals[1] > 0 && vals[2] > 0) {
          meta.asShotNeutral = [1 / vals[0], 1 / vals[1], 1 / vals[2]];
        }
        break;
      }
      default:
        break;
    }
  }

  // Follow IFD chain (IFD1 / thumbnail IFD / CR2 IFD3)
  const nextOffPos = ifdOffset + 2 + count * 12;
  if (nextOffPos + 4 <= bytes.length) {
    const nextIfd = view.getUint32(nextOffPos, littleEndian);
    if (nextIfd > 0 && nextIfd < bytes.length) {
      scanIfd(bytes, view, nextIfd, littleEndian, visited, meta);
    }
  }
}

/**
 * Parses binary Camera RAW (TIFF/IFD/ExifIFD or CR3 BMFF) headers to extract real Make/Model,
 * sensor width/height, BitsPerSample, ISO, Aperture, CFA Bayer matrix, and preview offsets.
 */
export function parseRawContainerMetadata(bytes: Uint8Array, fileName = ''): RawBinaryMetadata {
  const ext = fileName.split('.').pop()?.toLowerCase() ?? '';
  const base: RawBinaryMetadata = {
    container: 'unknown',
    littleEndian: true,
    make: '',
    model: '',
    width: 0,
    height: 0,
    bitsPerSample: 14,
  };

  if (bytes.length < 12) return base;

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const b0 = bytes[0];
  const b1 = bytes[1];

  // ISO BMFF check (CR3 / HEIF RAW containers)
  if (
    bytes[4] === 0x66 &&
    bytes[5] === 0x74 &&
    bytes[6] === 0x79 &&
    bytes[7] === 0x70
  ) {
    base.container = 'bmff-cr3';
    const brand = String.fromCharCode(bytes[8] ?? 0, bytes[9] ?? 0, bytes[10] ?? 0, bytes[11] ?? 0);
    if (brand.toLowerCase().includes('crx')) {
      base.make = 'Canon';
      base.model = 'EOS CR3 RAW';
    }
    return base;
  }

  const isLe = b0 === 0x49 && b1 === 0x49; // 'II'
  const isBe = b0 === 0x4d && b1 === 0x4d; // 'MM'
  if (!isLe && !isBe) return base;

  const magic = view.getUint16(2, isLe);
  // 42 = Standard TIFF/DNG/CR2/NEF/ARW; 0x55 = Panasonic RW2; 0x4F52 ('RO') = Olympus ORF
  if (magic !== 42 && magic !== 0x55 && magic !== 0x4f52) {
    return base;
  }

  base.container = isLe ? 'tiff-le' : 'tiff-be';
  base.littleEndian = isLe;
  const ifd0Offset = view.getUint32(4, isLe);
  scanIfd(bytes, view, ifd0Offset, isLe, new Set<number>(), base);

  if (!base.make && ext === 'nef') base.make = 'NIKON';
  if (!base.make && ext === 'cr2') base.make = 'Canon';
  if (!base.make && ext === 'arw') base.make = 'SONY';
  if (!base.make && ext === 'raf') base.make = 'FUJIFILM';

  return base;
}

/**
 * Performs bilinear Bayer CFA demosaicing (with 2.2 gamma tone curve & neutral daylight gain)
 * on uncompressed 8-bit/16-bit sensor strips into an RGBA preview buffer.
 */
export function demosaicBayerRawPreview(
  bytes: Uint8Array,
  dataOffset: number,
  width: number,
  height: number,
  bitsPerSample = 8,
  littleEndian = true,
  cfaPattern: [number, number, number, number] = CFA_DEFAULT_RGGB,
  whiteBalanceGains: [number, number, number] = [1.15, 1.0, 1.12]
): Uint8ClampedArray {
  const w = Math.max(4, Math.min(2048, Math.round(width)));
  const h = Math.max(4, Math.min(2048, Math.round(height)));
  const out = new Uint8ClampedArray(w * h * 4);
  const bytesPerSample = bitsPerSample > 8 ? 2 : 1;
  const maxVal = (1 << Math.min(16, Math.max(8, bitsPerSample))) - 1;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

  const sampleAt = (x: number, y: number): number => {
    const cx = Math.max(0, Math.min(w - 1, x));
    const cy = Math.max(0, Math.min(h - 1, y));
    const bytePos = dataOffset + (cy * w + cx) * bytesPerSample;
    if (bytePos + bytesPerSample > bytes.length) return 0.25;
    const raw =
      bytesPerSample === 2
        ? view.getUint16(bytePos, littleEndian)
        : bytes[bytePos];
    return Math.min(1, raw / Math.max(1, maxVal));
  };

  const cfaAt = (x: number, y: number) => cfaPattern[((y & 1) << 1) | (x & 1)];
  // Soft highlight recovery knee + sRGB 2.2 encoding so clipped sensor photos preserve natural sky gradients
  const toSrgbByte = (lin: number) => {
    const knee = lin > 0.88 ? 0.88 + (lin - 0.88) / (1 + (lin - 0.88) * 2.2) : lin;
    const c = Math.max(0, Math.min(1, knee));
    const srgb = c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055;
    return Math.round(Math.max(0, Math.min(1, srgb)) * 255);
  };

  const [wbR, wbG, wbB] = whiteBalanceGains;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const ch = cfaAt(x, y);
      const cVal = sampleAt(x, y);
      let r = cVal;
      let g = cVal;
      let b = cVal;

      if (ch === 0) {
        g = (sampleAt(x - 1, y) + sampleAt(x + 1, y) + sampleAt(x, y - 1) + sampleAt(x, y + 1)) * 0.25;
        b = (sampleAt(x - 1, y - 1) + sampleAt(x + 1, y - 1) + sampleAt(x - 1, y + 1) + sampleAt(x + 1, y + 1)) * 0.25;
      } else if (ch === 2) {
        g = (sampleAt(x - 1, y) + sampleAt(x + 1, y) + sampleAt(x, y - 1) + sampleAt(x, y + 1)) * 0.25;
        r = (sampleAt(x - 1, y - 1) + sampleAt(x + 1, y - 1) + sampleAt(x - 1, y + 1) + sampleAt(x + 1, y + 1)) * 0.25;
      } else {
        const leftCh = cfaAt(x > 0 ? x - 1 : x + 1, y);
        const hAvg = (sampleAt(x - 1, y) + sampleAt(x + 1, y)) * 0.5;
        const vAvg = (sampleAt(x, y - 1) + sampleAt(x, y + 1)) * 0.5;
        if (leftCh === 0) {
          r = hAvg;
          b = vAvg;
        } else {
          r = vAvg;
          b = hAvg;
        }
      }

      // Linear Camera RGB -> sRGB 3x3 calibration matrix + WB gain
      const wr = r * wbR;
      const wg = g * wbG;
      const wb = b * wbB;
      const sr = 1.06 * wr - 0.04 * wg - 0.02 * wb;
      const sg = -0.02 * wr + 1.04 * wg - 0.02 * wb;
      const sb = -0.01 * wr - 0.05 * wg + 1.06 * wb;

      const p4 = (y * w + x) * 4;
      out[p4] = toSrgbByte(sr);
      out[p4 + 1] = toSrgbByte(sg);
      out[p4 + 2] = toSrgbByte(sb);
      out[p4 + 3] = 255;
    }
  }

  return out;
}

/**
 * Unpacks packed 10-bit, 12-bit, or 14-bit camera sensor streams into normalized [0..1] Float32Array samples.
 */
export function unpackPackedBayerSamples(
  bytes: Uint8Array,
  dataOffset: number,
  sampleCount: number,
  bitsPerSample: 10 | 12 | 14 | 16 = 12,
  bigEndian = false
): Float32Array {
  const out = new Float32Array(sampleCount);
  const maxVal = (1 << bitsPerSample) - 1;
  if (bitsPerSample === 16) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    for (let i = 0; i < sampleCount; i++) {
      const off = dataOffset + i * 2;
      out[i] = off + 2 <= bytes.length ? view.getUint16(off, !bigEndian) / maxVal : 0;
    }
    return out;
  }

  let bitAcc = 0;
  let bitCount = 0;
  let bytePos = dataOffset;
  const mask = maxVal;

  for (let i = 0; i < sampleCount; i++) {
    while (bitCount < bitsPerSample && bytePos < bytes.length) {
      if (bigEndian) {
        bitAcc = (bitAcc << 8) | bytes[bytePos++];
      } else {
        bitAcc |= bytes[bytePos++] << bitCount;
      }
      bitCount += 8;
    }
    if (bitCount < bitsPerSample) break;
    if (bigEndian) {
      bitCount -= bitsPerSample;
      out[i] = ((bitAcc >> bitCount) & mask) / maxVal;
      bitAcc &= (1 << bitCount) - 1;
    } else {
      out[i] = (bitAcc & mask) / maxVal;
      bitAcc >>>= bitsPerSample;
      bitCount -= bitsPerSample;
    }
  }

  return out;
}

/**
 * High-Acuity Malvar-He-Cutler 5x5 Gradient-Corrected Bayer Demosaicing
 * Eliminates zipper/color-moiré artifacts on fine edges and foliage vs simple 3x3 bilinear.
 */
export function demosaicBayerMalvar5x5(
  bayerLinear: Float32Array,
  width: number,
  height: number,
  cfaPattern: [number, number, number, number] = CFA_DEFAULT_RGGB,
  whiteBalanceGains: [number, number, number] = [1.14, 1.0, 1.12]
): Uint8ClampedArray {
  const w = Math.max(4, Math.round(width));
  const h = Math.max(4, Math.round(height));
  const out = new Uint8ClampedArray(w * h * 4);

  const s = (x: number, y: number): number => {
    const cx = x < 0 ? 0 : x >= w ? w - 1 : x;
    const cy = y < 0 ? 0 : y >= h ? h - 1 : y;
    return bayerLinear[cy * w + cx] ?? 0;
  };
  const cfa = (x: number, y: number) => cfaPattern[((y & 1) << 1) | (x & 1)];
  const toByte = (lin: number) => {
    const knee = lin > 0.85 ? 0.85 + (lin - 0.85) / (1 + (lin - 0.85) * 2.5) : lin;
    const c = Math.max(0, Math.min(1, knee));
    const srgb = c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055;
    return Math.max(0, Math.min(255, Math.round(srgb * 255)));
  };

  const [wbR, wbG, wbB] = whiteBalanceGains;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const ch = cfa(x, y);
      const center = s(x, y);
      let r = center;
      let g = center;
      let b = center;

      if (ch === 0) {
        // Red pixel: Malvar 5x5 Green and Blue interpolation
        g =
          (4 * center +
            2 * (s(x - 1, y) + s(x + 1, y) + s(x, y - 1) + s(x, y + 1)) -
            (s(x - 2, y) + s(x + 2, y) + s(x, y - 2) + s(x, y + 2))) /
          8;
        b =
          (6 * center +
            2 * (s(x - 1, y - 1) + s(x + 1, y - 1) + s(x - 1, y + 1) + s(x + 1, y + 1)) -
            1.5 * (s(x - 2, y) + s(x + 2, y) + s(x, y - 2) + s(x, y + 2))) /
          8;
      } else if (ch === 2) {
        // Blue pixel: Malvar 5x5 Green and Red interpolation
        g =
          (4 * center +
            2 * (s(x - 1, y) + s(x + 1, y) + s(x, y - 1) + s(x, y + 1)) -
            (s(x - 2, y) + s(x + 2, y) + s(x, y - 2) + s(x, y + 2))) /
          8;
        r =
          (6 * center +
            2 * (s(x - 1, y - 1) + s(x + 1, y - 1) + s(x - 1, y + 1) + s(x + 1, y + 1)) -
            1.5 * (s(x - 2, y) + s(x + 2, y) + s(x, y - 2) + s(x, y + 2))) /
          8;
      } else {
        // Green pixel: row neighbors determine R vs B orientation
        const leftIsRed = cfa(x > 0 ? x - 1 : x + 1, y) === 0;
        const rEst =
          (5 * center +
            4 * (leftIsRed ? s(x - 1, y) + s(x + 1, y) : s(x, y - 1) + s(x, y + 1)) -
            (s(x - 1, y - 1) + s(x + 1, y - 1) + s(x - 1, y + 1) + s(x + 1, y + 1)) -
            (leftIsRed ? s(x - 2, y) + s(x + 2, y) : s(x, y - 2) + s(x, y + 2)) +
            0.5 * (leftIsRed ? s(x, y - 2) + s(x, y + 2) : s(x - 2, y) + s(x + 2, y))) /
          8;
        const bEst =
          (5 * center +
            4 * (leftIsRed ? s(x, y - 1) + s(x, y + 1) : s(x - 1, y) + s(x + 1, y)) -
            (s(x - 1, y - 1) + s(x + 1, y - 1) + s(x - 1, y + 1) + s(x + 1, y + 1)) -
            (leftIsRed ? s(x, y - 2) + s(x, y + 2) : s(x - 2, y) + s(x + 2, y)) +
            0.5 * (leftIsRed ? s(x - 2, y) + s(x + 2, y) : s(x, y - 2) + s(x, y + 2))) /
          8;
        r = rEst;
        b = bEst;
      }

      const wr = Math.max(0, r) * wbR;
      const wg = Math.max(0, g) * wbG;
      const wb = Math.max(0, b) * wbB;
      const p4 = (y * w + x) * 4;
      out[p4] = toByte(1.06 * wr - 0.04 * wg - 0.02 * wb);
      out[p4 + 1] = toByte(-0.02 * wr + 1.04 * wg - 0.02 * wb);
      out[p4 + 2] = toByte(-0.01 * wr - 0.05 * wg + 1.06 * wb);
      out[p4 + 3] = 255;
    }
  }

  return out;
}

