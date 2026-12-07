import { ExifMetadata } from '../types/editor';

/**
 * Formats an ExifMetadata object into a concise human-readable summary line.
 */
export function formatExifSummary(exif?: ExifMetadata): string {
  if (!exif) return '';
  const parts: string[] = [];
  if (exif.captureDate) parts.push(exif.captureDate);
  if (exif.cameraMakeModel) parts.push(exif.cameraMakeModel);
  const exposureParts = [exif.focalLength, exif.aperture, exif.shutterSpeed, exif.iso].filter(Boolean);
  if (exposureParts.length > 0) parts.push(exposureParts.join(' '));
  if (exif.location) parts.push(exif.location);
  return parts.join(' · ');
}

/**
 * Builds a standard JPEG APP1 EXIF segment (0xFFE1 + "Exif\0\0" + TIFF IFD0)
 * containing DateTime, Model/Camera, and ImageDescription (location + lens + camera settings).
 */
export function buildJpegExifApp1Segment(exif: ExifMetadata): Uint8Array {
  const enc = new TextEncoder();
  const makeStr = (val?: string) => (val?.trim() ? `${val.trim()}\0` : null);

  const dateAscii = makeStr(
    (exif.captureDate || new Date().toISOString().slice(0, 19).replace('T', ' ')).replace(/-/g, ':')
  );
  const modelAscii = makeStr(exif.cameraMakeModel || 'PHOTO MASTER Camera');
  const descText = [
    exif.location ? `Location: ${exif.location}` : '',
    exif.lens ? `Lens: ${exif.lens}` : '',
    [exif.focalLength, exif.aperture, exif.shutterSpeed, exif.iso].filter(Boolean).join(' '),
  ]
    .filter(Boolean)
    .join(' | ');
  const descAscii = makeStr(descText || 'Edited with PHOTO MASTER 1.0');
  const softwareAscii = makeStr('PHOTO MASTER 1.0 by Mosaddaq');

  const entries: Array<{ tag: number; bytes: Uint8Array }> = [];
  if (descAscii) entries.push({ tag: 0x010e, bytes: enc.encode(descAscii) }); // ImageDescription
  if (modelAscii) entries.push({ tag: 0x0110, bytes: enc.encode(modelAscii) }); // Model
  if (softwareAscii) entries.push({ tag: 0x0131, bytes: enc.encode(softwareAscii) }); // Software
  if (dateAscii) entries.push({ tag: 0x0132, bytes: enc.encode(dateAscii) }); // DateTime

  entries.sort((a, b) => a.tag - b.tag);

  // Little-endian TIFF header (8 bytes) + IFD0 count (2) + N*12 + nextIFD (4)
  const tiffHeaderSize = 8;
  const ifdSize = 2 + entries.length * 12 + 4;
  let extraDataSize = 0;
  for (const e of entries) {
    if (e.bytes.length > 4) extraDataSize += e.bytes.length;
  }

  const tiffLen = tiffHeaderSize + ifdSize + extraDataSize;
  const app1PayloadLen = 6 + tiffLen; // "Exif\0\0" + TIFF
  const totalLen = 2 + 2 + app1PayloadLen; // 0xFFE1 + len(2) + payload

  const out = new Uint8Array(totalLen);
  const view = new DataView(out.buffer);

  // APP1 Marker
  view.setUint16(0, 0xffe1, false);
  view.setUint16(2, 2 + app1PayloadLen, false);
  // "Exif\0\0"
  out.set([0x45, 0x78, 0x69, 0x66, 0x00, 0x00], 4);

  const tiffStart = 10;
  // Little-endian TIFF ('II', 42, IFD0 offset = 8)
  out[tiffStart] = 0x49;
  out[tiffStart + 1] = 0x49;
  view.setUint16(tiffStart + 2, 42, true);
  view.setUint32(tiffStart + 4, 8, true);

  const ifdOffset = tiffStart + 8;
  view.setUint16(ifdOffset, entries.length, true);

  let dataCursor = 8 + ifdSize; // offset relative to tiffStart
  entries.forEach((entry, idx) => {
    const entryOff = ifdOffset + 2 + idx * 12;
    view.setUint16(entryOff, entry.tag, true);
    view.setUint16(entryOff + 2, 2, true); // ASCII type
    view.setUint32(entryOff + 4, entry.bytes.length, true);
    if (entry.bytes.length <= 4) {
      out.set(entry.bytes, entryOff + 8);
    } else {
      view.setUint32(entryOff + 8, dataCursor, true);
      out.set(entry.bytes, tiffStart + dataCursor);
      dataCursor += entry.bytes.length;
    }
  });

  // Next IFD = 0
  view.setUint32(ifdOffset + 2 + entries.length * 12, 0, true);
  return out;
}

/**
 * Injects synced EXIF APP1 metadata into a JPEG binary buffer (bytes starting with 0xFF 0xD8).
 */
export function injectExifIntoJpegBytes(jpegBytes: Uint8Array, exif: ExifMetadata): Uint8Array {
  if (jpegBytes.length < 4 || jpegBytes[0] !== 0xff || jpegBytes[1] !== 0xd8) {
    return jpegBytes;
  }
  const app1 = buildJpegExifApp1Segment(exif);
  const merged = new Uint8Array(jpegBytes.length + app1.length);
  // Copy SOI (FF D8)
  merged.set(jpegBytes.subarray(0, 2), 0);
  // Insert APP1 Exif
  merged.set(app1, 2);
  // Copy remaining JPEG frames
  merged.set(jpegBytes.subarray(2), 2 + app1.length);
  return merged;
}

export async function embedExifInJpegBlob(blob: Blob, exif: ExifMetadata): Promise<Blob> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const updated = injectExifIntoJpegBytes(bytes, exif);
  return new Blob([updated.buffer as ArrayBuffer], { type: 'image/jpeg' });
}

/**
 * Extracts real camera EXIF metadata (Camera Make/Model, Lens, Focal Length, Aperture,
 * Shutter Speed, ISO, Capture Date, Location) directly from raw JPEG bytes (APP1 0xFFE1 TIFF IFD0/ExifIFD).
 */
export function extractExifFromJpegBytes(jpegBytes: Uint8Array): ExifMetadata | undefined {
  if (jpegBytes.length < 16 || jpegBytes[0] !== 0xff || jpegBytes[1] !== 0xd8) {
    return undefined;
  }

  const view = new DataView(jpegBytes.buffer, jpegBytes.byteOffset, jpegBytes.byteLength);
  let pos = 2;

  while (pos + 4 <= jpegBytes.length) {
    if (jpegBytes[pos] !== 0xff) break;
    const marker = jpegBytes[pos + 1];
    if (marker === 0xda || marker === 0xd9) break; // SOS / EOI
    if (marker >= 0xd0 && marker <= 0xd8) {
      pos += 2;
      continue;
    }

    const segLen = view.getUint16(pos + 2, false);
    if (segLen < 2 || pos + 2 + segLen > jpegBytes.length) break;

    if (
      marker === 0xe1 &&
      segLen >= 16 &&
      jpegBytes[pos + 4] === 0x45 && // E
      jpegBytes[pos + 5] === 0x78 && // x
      jpegBytes[pos + 6] === 0x69 && // i
      jpegBytes[pos + 7] === 0x66 && // f
      jpegBytes[pos + 8] === 0x00 &&
      jpegBytes[pos + 9] === 0x00
    ) {
      const tiffStart = pos + 10;
      const tiffEnd = pos + 2 + segLen;
      return parseTiffExif(jpegBytes, view, tiffStart, tiffEnd);
    }

    pos += 2 + segLen;
  }

  return undefined;
}

function parseTiffExif(
  bytes: Uint8Array,
  view: DataView,
  tiffStart: number,
  tiffEnd: number
): ExifMetadata | undefined {
  if (tiffStart + 8 > tiffEnd) return undefined;
  const endianTag = view.getUint16(tiffStart, false);
  const littleEndian = endianTag === 0x4949; // 'II' vs 'MM' (0x4D4D)
  if (!littleEndian && endianTag !== 0x4d4d) return undefined;

  const ifd0Rel = view.getUint32(tiffStart + 4, littleEndian);
  const readAscii = (valOffset: number, count: number): string => {
    const start = tiffStart + valOffset;
    if (start < tiffStart || start + count > tiffEnd) return '';
    const slice = bytes.subarray(start, start + count);
    let end = slice.indexOf(0);
    if (end === -1) end = slice.length;
    return new TextDecoder().decode(slice.subarray(0, end)).trim();
  };

  const readRational = (valOffset: number): number | null => {
    const start = tiffStart + valOffset;
    if (start < tiffStart || start + 8 > tiffEnd) return null;
    const num = view.getUint32(start, littleEndian);
    const den = view.getUint32(start + 4, littleEndian);
    return den > 0 ? num / den : null;
  };

  type IfdEntry = { type: number; count: number; valueOffset: number; inlineOffset: number };
  const readIfd = (ifdRel: number): Map<number, IfdEntry> => {
    const abs = tiffStart + ifdRel;
    const map = new Map<number, IfdEntry>();
    if (abs + 2 > tiffEnd) return map;
    const count = view.getUint16(abs, littleEndian);
    for (let i = 0; i < count; i++) {
      const entryOff = abs + 2 + i * 12;
      if (entryOff + 12 > tiffEnd) break;
      const tag = view.getUint16(entryOff, littleEndian);
      const type = view.getUint16(entryOff + 2, littleEndian);
      const valCount = view.getUint32(entryOff + 4, littleEndian);
      const valueOffset = view.getUint32(entryOff + 8, littleEndian);
      map.set(tag, { type, count: valCount, valueOffset, inlineOffset: entryOff + 8 - tiffStart });
    }
    return map;
  };

  const ifd0 = readIfd(ifd0Rel);
  const readStrTag = (map: Map<number, IfdEntry>, tag: number): string => {
    const item = map.get(tag);
    if (!item || item.type !== 2 || item.count === 0) return '';
    return item.count <= 4
      ? readAscii(item.inlineOffset, item.count)
      : readAscii(item.valueOffset, item.count);
  };

  const make = readStrTag(ifd0, 0x010f);
  const model = readStrTag(ifd0, 0x0110);
  const imgDesc = readStrTag(ifd0, 0x010e);
  const dateIfd0 = readStrTag(ifd0, 0x0132);

  const exifPtrEntry = ifd0.get(0x8769);
  const exifIfd = exifPtrEntry ? readIfd(exifPtrEntry.valueOffset) : new Map<number, IfdEntry>();

  const dateOrig = readStrTag(exifIfd, 0x9003) || dateIfd0;
  const lensModel = readStrTag(exifIfd, 0xa434);

  const fNumEntry = exifIfd.get(0x829d);
  const fNum = fNumEntry && fNumEntry.type === 5 ? readRational(fNumEntry.valueOffset) : null;

  const focalEntry = exifIfd.get(0x920a);
  const focalMm = focalEntry && focalEntry.type === 5 ? readRational(focalEntry.valueOffset) : null;

  const expEntry = exifIfd.get(0x829a);
  const expSec = expEntry && expEntry.type === 5 ? readRational(expEntry.valueOffset) : null;

  const isoEntry = exifIfd.get(0x8827);
  let isoVal: number | null = null;
  if (isoEntry && isoEntry.type === 3) {
    isoVal =
      isoEntry.count <= 2
        ? view.getUint16(tiffStart + isoEntry.inlineOffset, littleEndian)
        : view.getUint16(tiffStart + isoEntry.valueOffset, littleEndian);
  }

  let cameraMakeModel = '';
  if (make && model) {
    cameraMakeModel = model.toLowerCase().startsWith(make.toLowerCase()) ? model : `${make} ${model}`;
  } else {
    cameraMakeModel = model || make;
  }

  let locationHint = '';
  let lensFromDesc = '';
  let exposureHint = '';
  if (imgDesc) {
    const locMatch = imgDesc.match(/Location:\s*([^|]+)/i);
    if (locMatch) locationHint = locMatch[1].trim();
    const lensMatch = imgDesc.match(/Lens:\s*([^|]+)/i);
    if (lensMatch) lensFromDesc = lensMatch[1].trim();
    const segments = imgDesc.split('|').map((s) => s.trim());
    const lastSeg = segments[segments.length - 1];
    if (lastSeg && !lastSeg.includes(':')) exposureHint = lastSeg;
  }

  let focalStr = focalMm ? `${Math.round(focalMm)}mm` : '';
  let apertureStr = fNum ? `f/${Number(fNum.toFixed(1))}` : '';
  let shutterStr = expSec
    ? expSec < 0.5
      ? `1/${Math.max(1, Math.round(1 / expSec))}s`
      : `${Number(expSec.toFixed(2))}s`
    : '';
  let isoStr = isoVal ? `ISO ${isoVal}` : '';

  if (exposureHint) {
    if (!focalStr) {
      const m = exposureHint.match(/(\d+\s*mm)/i);
      if (m) focalStr = m[1].replace(/\s+/g, '');
    }
    if (!apertureStr) {
      const m = exposureHint.match(/(f\/\d+(?:\.\d+)?)/i);
      if (m) apertureStr = m[1];
    }
    if (!shutterStr) {
      const m = exposureHint.match(/(1\/\d+s|\d+(?:\.\d+)?s)/i);
      if (m) shutterStr = m[1];
    }
    if (!isoStr) {
      const m = exposureHint.match(/(ISO\s*\d+)/i);
      if (m) isoStr = m[1].toUpperCase();
    }
  }

  const normalizedDate = dateOrig
    ? dateOrig.replace(/^(\d{4}):(\d{2}):(\d{2})/, '$1-$2-$3').slice(0, 16)
    : undefined;

  const exif: ExifMetadata = {
    ...(normalizedDate ? { captureDate: normalizedDate } : {}),
    ...(locationHint ? { location: locationHint } : {}),
    ...(cameraMakeModel ? { cameraMakeModel } : {}),
    ...(lensModel || lensFromDesc ? { lens: lensModel || lensFromDesc } : {}),
    ...(focalStr ? { focalLength: focalStr } : {}),
    ...(apertureStr ? { aperture: apertureStr } : {}),
    ...(shutterStr ? { shutterSpeed: shutterStr } : {}),
    ...(isoStr ? { iso: isoStr } : {}),
  };

  return Object.keys(exif).length > 0 ? exif : undefined;
}

