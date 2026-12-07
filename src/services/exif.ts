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
