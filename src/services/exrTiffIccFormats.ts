import { encodeRgbaToBmpDataUrl, linearToSrgb, srgbToLinear } from './bmpEncoder';

// ---------- OPENEXR (.exr) HALF-FLOAT SCANLINE ENCODER & DECODER ----------

export function float32ToFloat16Bits(val: number): number {
  const buf = new ArrayBuffer(4);
  new DataView(buf).setFloat32(0, val, true);
  const f = new DataView(buf).getUint32(0, true);
  const sign = (f >>> 16) & 0x8000;
  const exp = ((f >>> 23) & 0xff) - 112;
  const mant = f & 0x7fffff;
  if (exp <= 0) {
    if (exp < -10) return sign;
    const m = (mant | 0x800000) >> (1 - exp);
    return sign | ((m + 0x1000) >> 13);
  }
  if (exp >= 31) return sign | 0x7c00;
  return sign | (exp << 10) | ((mant + 0x1000) >> 13);
}

export function float16BitsToFloat32(h: number): number {
  const sign = (h & 0x8000) ? -1 : 1;
  const exp = (h >>> 10) & 0x1f;
  const mant = h & 0x3ff;
  if (exp === 0) {
    if (mant === 0) return sign * 0;
    return sign * Math.pow(2, -14) * (mant / 1024);
  }
  if (exp === 31) return mant === 0 ? sign * Infinity : NaN;
  return sign * Math.pow(2, exp - 15) * (1 + mant / 1024);
}

function pushAsciiZ(arr: number[], str: string) {
  for (let i = 0; i < str.length; i++) arr.push(str.charCodeAt(i) & 0xff);
  arr.push(0);
}

function pushU32Le(arr: number[], v: number) {
  arr.push(v & 0xff, (v >>> 8) & 0xff, (v >>> 16) & 0xff, (v >>> 24) & 0xff);
}

function pushI32Le(arr: number[], v: number) {
  pushU32Le(arr, v >>> 0);
}

function pushExrAttr(arr: number[], name: string, type: string, payload: number[]) {
  pushAsciiZ(arr, name);
  pushAsciiZ(arr, type);
  pushU32Le(arr, payload.length);
  for (let i = 0; i < payload.length; i++) arr.push(payload[i]);
}

/**
 * Encodes an RGBA buffer into uncompressed IEEE 754 Half-Float OpenEXR (.exr) scanline container
 * in linear light (channels sorted alphabetically: A, B, G, R per OpenEXR spec).
 */
export function encodeRgbaToOpenExr(
  pixels: Uint8ClampedArray,
  width: number,
  height: number
): Blob {
  const w = Math.max(1, Math.round(width));
  const h = Math.max(1, Math.round(height));
  const hdr: number[] = [0x76, 0x2f, 0x31, 0x01, 2, 0, 0, 0];

  const chPayload: number[] = [];
  for (const chName of ['A', 'B', 'G', 'R']) {
    pushAsciiZ(chPayload, chName);
    pushU32Le(chPayload, 1);
    chPayload.push(0, 0, 0, 0);
    pushU32Le(chPayload, 1);
    pushU32Le(chPayload, 1);
  }
  chPayload.push(0);
  pushExrAttr(hdr, 'channels', 'chlist', chPayload);
  pushExrAttr(hdr, 'compression', 'compression', [0]);

  const box2i: number[] = [];
  pushI32Le(box2i, 0);
  pushI32Le(box2i, 0);
  pushI32Le(box2i, w - 1);
  pushI32Le(box2i, h - 1);
  pushExrAttr(hdr, 'dataWindow', 'box2i', box2i);
  pushExrAttr(hdr, 'displayWindow', 'box2i', box2i);
  pushExrAttr(hdr, 'lineOrder', 'lineOrder', [0]);
  pushExrAttr(hdr, 'pixelAspectRatio', 'float', [0, 0, 0x80, 0x3f]);
  const zeroV2: number[] = [0, 0, 0, 0, 0, 0, 0, 0];
  pushExrAttr(hdr, 'screenWindowCenter', 'v2f', zeroV2);
  pushExrAttr(hdr, 'screenWindowWidth', 'float', [0, 0, 0x80, 0x3f]);
  hdr.push(0);

  const scanlineDataBytes = w * 4 * 2;
  const scanlineChunkBytes = 4 + 4 + scanlineDataBytes;
  const offsetTableStart = hdr.length;
  const pixelStart = offsetTableStart + h * 8;
  const totalBytes = pixelStart + h * scanlineChunkBytes;

  const out = new Uint8Array(totalBytes);
  out.set(hdr, 0);
  const view = new DataView(out.buffer);

  for (let y = 0; y < h; y++) {
    const off = pixelStart + y * scanlineChunkBytes;
    view.setUint32(offsetTableStart + y * 8, off, true);
    view.setUint32(offsetTableStart + y * 8 + 4, 0, true);
  }

  for (let y = 0; y < h; y++) {
    const chunkBase = pixelStart + y * scanlineChunkBytes;
    view.setInt32(chunkBase, y, true);
    view.setUint32(chunkBase + 4, scanlineDataBytes, true);
    const dataBase = chunkBase + 8;
    for (let x = 0; x < w; x++) {
      const si = (y * w + x) * 4;
      const linA = pixels[si + 3] / 255;
      const linB = srgbToLinear(pixels[si + 2]);
      const linG = srgbToLinear(pixels[si + 1]);
      const linR = srgbToLinear(pixels[si]);
      view.setUint16(dataBase + x * 2, float32ToFloat16Bits(linA), true);
      view.setUint16(dataBase + w * 2 + x * 2, float32ToFloat16Bits(linB), true);
      view.setUint16(dataBase + w * 4 + x * 2, float32ToFloat16Bits(linG), true);
      view.setUint16(dataBase + w * 6 + x * 2, float32ToFloat16Bits(linR), true);
    }
  }

  return new Blob([out.buffer], { type: 'image/x-exr' });
}

/**
 * Decodes an uncompressed OpenEXR (.exr) scanline container with Reinhard HDR tonemapping.
 */
export function decodeOpenExrBuffer(bytes: Uint8Array): {
  width: number;
  height: number;
  previewDataUrl: string;
} {
  if (
    bytes.length < 32 ||
    bytes[0] !== 0x76 ||
    bytes[1] !== 0x2f ||
    bytes[2] !== 0x31 ||
    bytes[3] !== 0x01
  ) {
    throw new Error('Unsupported or corrupted OpenEXR (.exr) signature.');
  }

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let pos = 8;
  const readCString = (): string => {
    const start = pos;
    while (pos < bytes.length && bytes[pos] !== 0) pos++;
    const s = String.fromCharCode(...bytes.subarray(start, pos));
    if (pos < bytes.length) pos++;
    return s;
  };

  let minX = 0;
  let minY = 0;
  let maxX = 0;
  let maxY = 0;
  let compression = 0;
  const channels: Array<{ name: string; pixelType: number }> = [];

  while (pos < bytes.length) {
    const attrName = readCString();
    if (!attrName) break;
    const attrType = readCString();
    const attrSize = view.getUint32(pos, true);
    pos += 4;
    const payloadStart = pos;

    if (attrName === 'dataWindow' && attrType === 'box2i' && attrSize >= 16) {
      minX = view.getInt32(payloadStart, true);
      minY = view.getInt32(payloadStart + 4, true);
      maxX = view.getInt32(payloadStart + 8, true);
      maxY = view.getInt32(payloadStart + 12, true);
    } else if (attrName === 'compression' && attrSize >= 1) {
      compression = bytes[payloadStart];
    } else if (attrName === 'channels' && attrType === 'chlist') {
      let cpos = payloadStart;
      const cend = payloadStart + attrSize;
      while (cpos < cend && bytes[cpos] !== 0) {
        const nameStart = cpos;
        while (cpos < cend && bytes[cpos] !== 0) cpos++;
        const chName = String.fromCharCode(...bytes.subarray(nameStart, cpos));
        cpos++;
        const pixelType = view.getUint32(cpos, true);
        channels.push({ name: chName, pixelType });
        cpos += 16;
      }
    }
    pos = payloadStart + attrSize;
  }

  if (compression !== 0) {
    throw new Error('Only uncompressed OpenEXR scanline files are supported in-browser.');
  }

  const width = Math.max(1, maxX - minX + 1);
  const height = Math.max(1, maxY - minY + 1);
  const offsetTableBase = pos;
  const rgba = new Uint8ClampedArray(width * height * 4);

  const chStride = (pt: number) => (pt === 1 ? 2 : 4);
  const readSample = (off: number, pt: number): number => {
    if (off + chStride(pt) > bytes.length) return 0;
    if (pt === 1) return float16BitsToFloat32(view.getUint16(off, true));
    if (pt === 2) return view.getFloat32(off, true);
    return view.getUint32(off, true);
  };

  for (let row = 0; row < height; row++) {
    const chunkOff = view.getUint32(offsetTableBase + row * 8, true);
    if (chunkOff <= 0 || chunkOff + 8 >= bytes.length) continue;
    const yCoord = view.getInt32(chunkOff, true) - minY;
    if (yCoord < 0 || yCoord >= height) continue;

    let chOffset = chunkOff + 8;
    const rPlane: Float32Array | null = channels.some((c) => c.name === 'R') ? new Float32Array(width) : null;
    const gPlane: Float32Array | null = channels.some((c) => c.name === 'G') ? new Float32Array(width) : null;
    const bPlane: Float32Array | null = channels.some((c) => c.name === 'B') ? new Float32Array(width) : null;
    const aPlane: Float32Array | null = channels.some((c) => c.name === 'A') ? new Float32Array(width) : null;

    for (const ch of channels) {
      const bpp = chStride(ch.pixelType);
      const target =
        ch.name === 'R' ? rPlane : ch.name === 'G' ? gPlane : ch.name === 'B' ? bPlane : ch.name === 'A' ? aPlane : null;
      if (target) {
        for (let x = 0; x < width; x++) {
          target[x] = readSample(chOffset + x * bpp, ch.pixelType);
        }
      }
      chOffset += width * bpp;
    }

    for (let x = 0; x < width; x++) {
      const di = (yCoord * width + x) * 4;
      const lr = Math.max(0, rPlane ? rPlane[x] : 0);
      const lg = Math.max(0, gPlane ? gPlane[x] : lr);
      const lb = Math.max(0, bPlane ? bPlane[x] : lr);
      const la = aPlane ? aPlane[x] : 1;
      rgba[di] = linearToSrgb(lr / (1 + lr));
      rgba[di + 1] = linearToSrgb(lg / (1 + lg));
      rgba[di + 2] = linearToSrgb(lb / (1 + lb));
      rgba[di + 3] = Math.max(0, Math.min(255, Math.round(la * 255)));
    }
  }

  return {
    width,
    height,
    previewDataUrl: encodeRgbaToBmpDataUrl(rgba, width, height),
  };
}

// ---------- 16-BIT RGB TIFF ENCODER & DECODER ----------

/**
 * Encodes RGBA pixels into a true 16-bit per channel uncompressed RGB TIFF Blob (little-endian).
 */
export function encodeRgbaTo16BitTiff(
  pixels: Uint8ClampedArray,
  width: number,
  height: number
): Blob {
  const w = Math.max(1, Math.round(width));
  const h = Math.max(1, Math.round(height));
  const headerSize = 8;
  const pixelBytes = w * h * 3 * 2;
  const ifdEntries = 10;
  const ifdOffset = headerSize + pixelBytes;
  const extraOffset = ifdOffset + 2 + ifdEntries * 12 + 4;
  const totalSize = extraOffset + 6;
  const buf = new ArrayBuffer(totalSize);
  const view = new DataView(buf);

  view.setUint16(0, 0x4949, false);
  view.setUint16(2, 42, true);
  view.setUint32(4, ifdOffset, true);

  let p = headerSize;
  for (let i = 0; i < w * h * 4; i += 4) {
    view.setUint16(p, Math.round((pixels[i] / 255) * 65535), true);
    view.setUint16(p + 2, Math.round((pixels[i + 1] / 255) * 65535), true);
    view.setUint16(p + 4, Math.round((pixels[i + 2] / 255) * 65535), true);
    p += 6;
  }

  view.setUint16(extraOffset, 16, true);
  view.setUint16(extraOffset + 2, 16, true);
  view.setUint16(extraOffset + 4, 16, true);

  view.setUint16(ifdOffset, ifdEntries, true);
  const writeTag = (idx: number, tag: number, type: number, count: number, value: number) => {
    const off = ifdOffset + 2 + idx * 12;
    view.setUint16(off, tag, true);
    view.setUint16(off + 2, type, true);
    view.setUint32(off + 4, count, true);
    view.setUint32(off + 8, value, true);
  };
  writeTag(0, 256, 4, 1, w);
  writeTag(1, 257, 4, 1, h);
  writeTag(2, 258, 3, 3, extraOffset);
  writeTag(3, 259, 3, 1, 1);
  writeTag(4, 262, 3, 1, 2);
  writeTag(5, 273, 4, 1, headerSize);
  writeTag(6, 277, 3, 1, 3);
  writeTag(7, 278, 4, 1, h);
  writeTag(8, 279, 4, 1, pixelBytes);
  writeTag(9, 284, 3, 1, 1);
  view.setUint32(ifdOffset + 2 + ifdEntries * 12, 0, true);

  return new Blob([buf], { type: 'image/tiff' });
}

/**
 * Decodes an uncompressed 8-bit or 16-bit RGB/RGBA TIFF buffer into width, height, and previewDataUrl.
 */
export function decodeTiffBuffer(bytes: Uint8Array): {
  width: number;
  height: number;
  bitsPerSample: number;
  previewDataUrl: string;
} {
  if (bytes.length < 16) throw new Error('Invalid TIFF buffer.');
  const isLe = bytes[0] === 0x49 && bytes[1] === 0x49;
  const isBe = bytes[0] === 0x4d && bytes[1] === 0x4d;
  if (!isLe && !isBe) throw new Error('Not a TIFF file.');
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (view.getUint16(2, isLe) !== 42) throw new Error('Unsupported TIFF magic.');
  const ifdOff = view.getUint32(4, isLe);
  const count = view.getUint16(ifdOff, isLe);

  let width = 0;
  let height = 0;
  let bitsPerSample = 8;
  let samplesPerPixel = 3;
  let stripOffset = 8;

  for (let i = 0; i < count; i++) {
    const e = ifdOff + 2 + i * 12;
    const tag = view.getUint16(e, isLe);
    const type = view.getUint16(e + 2, isLe);
    const cnt = view.getUint32(e + 4, isLe);
    const val = type === 3 && cnt === 1 ? view.getUint16(e + 8, isLe) : view.getUint32(e + 8, isLe);
    if (tag === 256) width = val;
    else if (tag === 257) height = val;
    else if (tag === 258) {
      if (cnt > 1 && val + 2 <= bytes.length) bitsPerSample = view.getUint16(val, isLe);
      else bitsPerSample = val;
    } else if (tag === 273) stripOffset = cnt === 1 ? val : view.getUint32(val, isLe);
    else if (tag === 277) samplesPerPixel = val;
  }

  if (width <= 0 || height <= 0) throw new Error('TIFF dimensions missing.');
  const rgba = new Uint8ClampedArray(width * height * 4);
  const is16 = bitsPerSample > 8;
  const stride = samplesPerPixel * (is16 ? 2 : 1);

  for (let i = 0; i < width * height; i++) {
    const src = stripOffset + i * stride;
    const di = i * 4;
    if (src + stride > bytes.length) break;
    if (is16) {
      rgba[di] = Math.round(view.getUint16(src, isLe) / 257);
      rgba[di + 1] = samplesPerPixel >= 2 ? Math.round(view.getUint16(src + 2, isLe) / 257) : rgba[di];
      rgba[di + 2] = samplesPerPixel >= 3 ? Math.round(view.getUint16(src + 4, isLe) / 257) : rgba[di];
      rgba[di + 3] = samplesPerPixel >= 4 ? Math.round(view.getUint16(src + 6, isLe) / 257) : 255;
    } else {
      rgba[di] = bytes[src];
      rgba[di + 1] = samplesPerPixel >= 2 ? bytes[src + 1] : bytes[src];
      rgba[di + 2] = samplesPerPixel >= 3 ? bytes[src + 2] : bytes[src];
      rgba[di + 3] = samplesPerPixel >= 4 ? bytes[src + 3] : 255;
    }
  }

  return {
    width,
    height,
    bitsPerSample,
    previewDataUrl: encodeRgbaToBmpDataUrl(rgba, width, height),
  };
}

// ---------- BINARY ICC v2/v4 (.icc / .icm) 3D LUT PARSER ----------

export interface ParsedIccProfile {
  description: string;
  colorSpace: string;
  pcs: string;
  gridSize: number;
  lut3dData: number[] | null;
  matrix3x3: number[] | null;
}

function readTagFourCc(bytes: Uint8Array, off: number): string {
  return String.fromCharCode(bytes[off] ?? 0, bytes[off + 1] ?? 0, bytes[off + 2] ?? 0, bytes[off + 3] ?? 0);
}

/**
 * Parses binary ICC (.icc/.icm) profile headers, matrix tags (rXYZ/gXYZ/bXYZ),
 * and A2B0 3D CLUT (mft1 / mft2) tables for genuine trilinear ICC color proofing.
 */
export function parseIccProfileBinary(bytes: Uint8Array): ParsedIccProfile {
  if (bytes.length < 132 || readTagFourCc(bytes, 36) !== 'acsp') {
    throw new Error('Invalid ICC profile: missing acsp signature.');
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const colorSpace = readTagFourCc(bytes, 16).trim();
  const pcs = readTagFourCc(bytes, 20).trim();
  const tagCount = Math.min(256, view.getUint32(128, false));

  let description = `Custom ICC (${colorSpace} -> ${pcs})`;
  let gridSize = 0;
  let lut3dData: number[] | null = null;
  const rgbMatrix = [1, 0, 0, 0, 1, 0, 0, 0, 1];
  let hasMatrix = false;

  for (let i = 0; i < tagCount; i++) {
    const rec = 132 + i * 12;
    if (rec + 12 > bytes.length) break;
    const sig = readTagFourCc(bytes, rec);
    const off = view.getUint32(rec + 4, false);
    const size = view.getUint32(rec + 8, false);
    if (off + 8 > bytes.length) continue;

    const tagType = readTagFourCc(bytes, off);
    if (sig === 'desc' && size > 12) {
      if (tagType === 'desc') {
        const len = Math.min(96, view.getUint32(off + 8, false));
        const txt = String.fromCharCode(...bytes.subarray(off + 12, Math.min(bytes.length, off + 12 + len))).replace(/\0+$/, '');
        if (txt) description = txt;
      } else if (tagType === 'mluc' && size >= 28) {
        const strLen = Math.min(96, view.getUint32(off + 20, false));
        const strOff = off + view.getUint32(off + 24, false);
        let decoded = '';
        for (let p = strOff; p + 1 < Math.min(bytes.length, strOff + strLen); p += 2) {
          const code = view.getUint16(p, false);
          if (code >= 32 && code < 127) decoded += String.fromCharCode(code);
        }
        if (decoded.trim()) description = decoded.trim();
      }
    } else if ((sig === 'rXYZ' || sig === 'gXYZ' || sig === 'bXYZ') && tagType === 'XYZ ' && size >= 20) {
      const col = sig === 'rXYZ' ? 0 : sig === 'gXYZ' ? 1 : 2;
      rgbMatrix[col] = view.getInt32(off + 8, false) / 65536;
      rgbMatrix[3 + col] = view.getInt32(off + 12, false) / 65536;
      rgbMatrix[6 + col] = view.getInt32(off + 16, false) / 65536;
      hasMatrix = true;
    } else if (sig === 'A2B0' && (tagType === 'mft1' || tagType === 'mft2') && size >= 52) {
      const inCh = bytes[off + 8];
      const outCh = bytes[off + 9];
      const g = bytes[off + 10];
      if (inCh === 3 && outCh >= 3 && g >= 2 && g <= 33) {
        gridSize = g;
        const is16 = tagType === 'mft2';
        const inTabEntries = is16 ? view.getUint16(off + 48, false) : 256;
        const outTabEntries = is16 ? view.getUint16(off + 50, false) : 256;
        const headerBytes = is16 ? 52 : 48;
        const inTableBytes = inCh * inTabEntries * (is16 ? 2 : 1);
        const clutOffset = off + headerBytes + inTableBytes;
        const entries = g * g * g;
        const parsedLut = new Array<number>(entries * 3);
        const stepBytes = outCh * (is16 ? 2 : 1);
        if (clutOffset + entries * stepBytes <= bytes.length + outTabEntries * 0) {
          for (let k = 0; k < entries; k++) {
            const p = clutOffset + k * stepBytes;
            if (is16) {
              parsedLut[k * 3] = view.getUint16(p, false) / 65535;
              parsedLut[k * 3 + 1] = view.getUint16(p + 2, false) / 65535;
              parsedLut[k * 3 + 2] = view.getUint16(p + 4, false) / 65535;
            } else {
              parsedLut[k * 3] = bytes[p] / 255;
              parsedLut[k * 3 + 1] = bytes[p + 1] / 255;
              parsedLut[k * 3 + 2] = bytes[p + 2] / 255;
            }
          }
          lut3dData = parsedLut;
        }
      }
    }
  }

  return {
    description,
    colorSpace,
    pcs,
    gridSize,
    lut3dData,
    matrix3x3: hasMatrix ? rgbMatrix : null,
  };
}
