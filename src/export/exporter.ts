import {
  PhotoDocument,
  PresetDefinition,
  PresetExportPackage,
  ProjectFilePmaster,
} from '../types/editor';
import { renderDocumentToCanvas, renderLayerOrGroupToCanvas } from '../layers/compositor';
import { applyOutputSharpenAsync } from '../preset-engine/workerClient';
import { loadImageElement } from '../services/samplePhotos';
import {
  encodeDocumentToPsd,
  encodeDocumentToSvg,
  encodeRgbaTo16BitTiff,
  encodeRgbaToOpenExr,
  encodeRgbaToRadianceHdr,
  PrintIccProfile,
  PsdLayerInput,
  renderPrintPrepCanvas,
} from '../services/proFormats';
import { embedExifInJpegBlob } from '../services/exif';
import { embedIccProfile, ExportIccProfileId } from '../services/iccProfile';
import { exportDocumentToDxf } from '../services/vectorCad';
import { resizeCanvasHighQuality } from '../services/highSpeedEngine';
import {
  encodeFramesToApng,
  encodeFramesToGif89a,
  encodeFramesToVideoBlob,
  evaluateLayersAtFrame,
} from '../services/animationEngine';
import { saveNativeBinaryOrDownload } from '../services/nativeBridge';

export type ExportFormat =
  | 'jpeg'
  | 'png'
  | 'webp'
  | 'bmp'
  | 'tiff'
  | 'tiff16'
  | 'pdf'
  | 'pdfx1a'
  | 'psd'
  | 'svg'
  | 'dxf'
  | 'hdr'
  | 'exr'
  | 'gif'
  | 'apng'
  | 'webm'
  | 'mp4';

export interface ExportDimensionPreset {
  id: string;
  label: string;
  width: number;
  height: number;
}

export const SOCIAL_EXPORT_PRESETS: ExportDimensionPreset[] = [
  { id: 'original', label: 'Original Dimensions', width: 0, height: 0 },
  { id: 'ig-square', label: 'Instagram Square (1080 × 1080)', width: 1080, height: 1080 },
  { id: 'ig-portrait', label: 'Instagram Portrait (1080 × 1350)', width: 1080, height: 1350 },
  { id: 'yt-thumb', label: 'YouTube Thumbnail (1280 × 720)', width: 1280, height: 720 },
  { id: 'fb-cover', label: 'Facebook Cover (851 × 315)', width: 851, height: 315 },
  { id: 'hd-1080', label: 'Full HD (1920 × 1080)', width: 1920, height: 1080 },
  { id: 'uhd-4k', label: '4K Ultra HD (3840 × 2160)', width: 3840, height: 2160 },
];

/**
 * Encodes a Canvas2D buffer into a true binary Windows BMP (24-bit) Blob
 */
export function encodeCanvasToBmp(canvas: HTMLCanvasElement): Blob {
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas context unavailable');
  const { width: w, height: h } = canvas;
  const data = ctx.getImageData(0, 0, w, h).data;
  const rowSize = Math.floor((24 * w + 31) / 32) * 4;
  const pixelArraySize = rowSize * h;
  const fileSize = 54 + pixelArraySize;
  const buf = new ArrayBuffer(fileSize);
  const view = new DataView(buf);

  // BMP Header
  view.setUint16(0, 0x424d, false); // 'BM'
  view.setUint32(2, fileSize, true);
  view.setUint32(10, 54, true);
  // DIB Header
  view.setUint32(14, 40, true);
  view.setInt32(18, w, true);
  view.setInt32(22, h, true);
  view.setUint16(26, 1, true);
  view.setUint16(28, 24, true);
  view.setUint32(34, pixelArraySize, true);

  const bytes = new Uint8Array(buf);
  for (let y = 0; y < h; y++) {
    const srcRow = h - 1 - y;
    const dstOffset = 54 + y * rowSize;
    for (let x = 0; x < w; x++) {
      const si = (srcRow * w + x) * 4;
      const di = dstOffset + x * 3;
      bytes[di] = data[si + 2]; // B
      bytes[di + 1] = data[si + 1]; // G
      bytes[di + 2] = data[si]; // R
    }
  }
  return new Blob([buf], { type: 'image/bmp' });
}

/**
 * Encodes Canvas2D pixels into a baseline uncompressed RGB TIFF Blob
 */
export function encodeCanvasToTiff(canvas: HTMLCanvasElement): Blob {
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas context unavailable');
  const { width: w, height: h } = canvas;
  const data = ctx.getImageData(0, 0, w, h).data;
  const rgbSize = w * h * 3;
  const headerSize = 8;
  const ifdEntries = 10;
  const ifdOffset = headerSize + rgbSize;
  const extraOffset = ifdOffset + 2 + ifdEntries * 12 + 4;
  const totalSize = extraOffset + 6; // 3 shorts for BitsPerSample

  const buf = new ArrayBuffer(totalSize);
  const view = new DataView(buf);
  const bytes = new Uint8Array(buf);

  // Little-endian TIFF header 'II' + 42
  view.setUint16(0, 0x4949, false);
  view.setUint16(2, 42, true);
  view.setUint32(4, ifdOffset, true);

  // Pixel data RGB
  let p = headerSize;
  for (let i = 0; i < data.length; i += 4) {
    bytes[p++] = data[i];
    bytes[p++] = data[i + 1];
    bytes[p++] = data[i + 2];
  }

  // BitsPerSample [8,8,8]
  view.setUint16(extraOffset, 8, true);
  view.setUint16(extraOffset + 2, 8, true);
  view.setUint16(extraOffset + 4, 8, true);

  // IFD
  view.setUint16(ifdOffset, ifdEntries, true);
  const writeTag = (idx: number, tag: number, type: number, count: number, value: number) => {
    const off = ifdOffset + 2 + idx * 12;
    view.setUint16(off, tag, true);
    view.setUint16(off + 2, type, true);
    view.setUint32(off + 4, count, true);
    view.setUint32(off + 8, value, true);
  };

  writeTag(0, 256, 4, 1, w); // ImageWidth
  writeTag(1, 257, 4, 1, h); // ImageLength
  writeTag(2, 258, 3, 3, extraOffset); // BitsPerSample
  writeTag(3, 259, 3, 1, 1); // Compression = None
  writeTag(4, 262, 3, 1, 2); // PhotometricInterpretation = RGB
  writeTag(5, 273, 4, 1, headerSize); // StripOffsets
  writeTag(6, 277, 3, 1, 3); // SamplesPerPixel
  writeTag(7, 278, 4, 1, h); // RowsPerStrip
  writeTag(8, 279, 4, 1, rgbSize); // StripByteCounts
  writeTag(9, 284, 3, 1, 1); // PlanarConfiguration

  view.setUint32(ifdOffset + 2 + ifdEntries * 12, 0, true);
  return new Blob([buf], { type: 'image/tiff' });
}

function hexToPdfRgbFloats(hex: string | undefined, fallback: [number, number, number] = [0.96, 0.62, 0.04]): string {
  if (!hex || hex === 'none') return `${fallback[0]} ${fallback[1]} ${fallback[2]}`;
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const n = parseInt(full, 16);
  if (!Number.isFinite(n)) return `${fallback[0]} ${fallback[1]} ${fallback[2]}`;
  const r = ((n >> 16) & 255) / 255;
  const g = ((n >> 8) & 255) / 255;
  const b = (n & 255) / 255;
  return `${r.toFixed(3)} ${g.toFixed(3)} ${b.toFixed(3)}`;
}

function escapePdfText(text: string): string {
  return text
    .replace(/[^\x20-\x7e]/g, '?')
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

export interface VectorPrintPdfOptions {
  rasterCanvas: HTMLCanvasElement;
  widthPt: number;
  heightPt: number;
  bleedMm?: number;
  cropMarks?: boolean;
  registrationMarks?: boolean;
  colorCalibrationBar?: boolean;
  captionText?: string;
  vectorLayers?: PhotoDocument['layers'];
  copies?: number;
  quality?: number;
  iccProfile?: string;
  pdfx1a?: boolean;
}

/**
 * Generates a vector-grade PDF 1.4 with exact physical /MediaBox, /BleedBox, and /TrimBox
 * in PDF points (72 pt/in), shared embedded JPEG XObject, crisp vector crop/registration/calibration
 * paths, vector shape layer overlays, and Type1 Helvetica typography.
 */
export async function encodeVectorPrintPdf(options: VectorPrintPdfOptions): Promise<Blob> {
  const {
    rasterCanvas,
    widthPt,
    heightPt,
    bleedMm = 0,
    cropMarks = false,
    registrationMarks = false,
    colorCalibrationBar = false,
    captionText,
    vectorLayers = [],
    copies = 1,
    quality = 0.94,
    iccProfile,
    pdfx1a = false,
  } = options;

  const jpegBlob: Blob = await new Promise((resolve, reject) =>
    rasterCanvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('PDF JPEG encode failed'))),
      'image/jpeg',
      Math.max(0.1, Math.min(1, quality))
    )
  );
  const jpegBytes = new Uint8Array(await jpegBlob.arrayBuffer());
  const w = Math.max(1, rasterCanvas.width);
  const h = Math.max(1, rasterCanvas.height);

  const trimW = Math.max(36, Number(widthPt.toFixed(2)));
  const trimH = Math.max(36, Number(heightPt.toFixed(2)));
  const bleedPt = Number(((Math.max(0, bleedMm) / 25.4) * 72).toFixed(2));
  const markPadPt = cropMarks || registrationMarks ? 18 : 0;
  const mediaW = Number((trimW + (bleedPt + markPadPt) * 2).toFixed(2));
  const mediaH = Number((trimH + (bleedPt + markPadPt) * 2).toFixed(2));
  const trimX0 = Number((bleedPt + markPadPt).toFixed(2));
  const trimY0 = Number((bleedPt + markPadPt).toFixed(2));
  const trimX1 = Number((trimX0 + trimW).toFixed(2));
  const trimY1 = Number((trimY0 + trimH).toFixed(2));
  const bleedX0 = Number(markPadPt.toFixed(2));
  const bleedY0 = Number(markPadPt.toFixed(2));
  const bleedX1 = Number((mediaW - markPadPt).toFixed(2));
  const bleedY1 = Number((mediaH - markPadPt).toFixed(2));

  const pageCount = Math.max(1, Math.min(50, Math.round(copies)));

  const ops: string[] = [];
  // Draw full raster layer inside bleed box (or trim box if bleed=0)
  const artW = Number((bleedX1 - bleedX0).toFixed(2));
  const artH = Number((bleedY1 - bleedY0).toFixed(2));
  ops.push(`q\n${artW} 0 0 ${artH} ${bleedX0} ${bleedY0} cm\n/Im0 Do\nQ`);

  // Crisp vector overlay paths for visible Shape layers (lines, rects, circles, polygons)
  for (const lyr of [...vectorLayers].reverse()) {
    if (!lyr.visible || lyr.type !== 'shape') continue;
    const lx = lyr.x ?? 0.2;
    const ly = lyr.y ?? 0.2;
    const lw = lyr.width ?? 0.3;
    const lh = lyr.height ?? 0.2;
    const strokeRgb = hexToPdfRgbFloats(lyr.strokeColor, [1, 1, 1]);
    const fillRgb = hexToPdfRgbFloats(lyr.fillColor, [0.96, 0.62, 0.04]);
    const hasFill = Boolean(lyr.fillColor && lyr.fillColor !== 'none');
    const hasStroke = Boolean(lyr.strokeWidth && lyr.strokeWidth > 0 && lyr.strokeColor !== 'none');
    const lineW = Math.max(0.5, (lyr.strokeWidth ?? 1.5) * 0.5).toFixed(2);

    ops.push(`q\n${lineW} w\n${strokeRgb} RG\n${fillRgb} rg`);
    if (lyr.shapeKind === 'line') {
      const p1x = (trimX0 + lx * trimW).toFixed(2);
      const p1y = (trimY1 - ly * trimH).toFixed(2);
      const p2x = (trimX0 + (lx + lw) * trimW).toFixed(2);
      const p2y = (trimY1 - (ly + lh) * trimH).toFixed(2);
      ops.push(`${p1x} ${p1y} m\n${p2x} ${p2y} l\nS`);
    } else if (lyr.shapeKind === 'circle') {
      const rx = (lw * trimW) / 2;
      const ry = (lh * trimH) / 2;
      const cx = trimX0 + lx * trimW + rx;
      const cy = trimY1 - (ly * trimH + ry);
      const k = 0.55228475;
      const ox = rx * k;
      const oy = ry * k;
      ops.push(
        `${(cx + rx).toFixed(2)} ${cy.toFixed(2)} m\n` +
          `${(cx + rx).toFixed(2)} ${(cy + oy).toFixed(2)} ${(cx + ox).toFixed(2)} ${(cy + ry).toFixed(2)} ${cx.toFixed(2)} ${(cy + ry).toFixed(2)} c\n` +
          `${(cx - ox).toFixed(2)} ${(cy + ry).toFixed(2)} ${(cx - rx).toFixed(2)} ${(cy + oy).toFixed(2)} ${(cx - rx).toFixed(2)} ${cy.toFixed(2)} c\n` +
          `${(cx - rx).toFixed(2)} ${(cy - oy).toFixed(2)} ${(cx - ox).toFixed(2)} ${(cy - ry).toFixed(2)} ${cx.toFixed(2)} ${(cy - ry).toFixed(2)} c\n` +
          `${(cx + ox).toFixed(2)} ${(cy - ry).toFixed(2)} ${(cx + rx).toFixed(2)} ${(cy - oy).toFixed(2)} ${(cx + rx).toFixed(2)} ${cy.toFixed(2)} c\n` +
          (hasFill && hasStroke ? 'B' : hasFill ? 'f' : 'S')
      );
    } else if (lyr.shapeKind === 'triangle') {
      const topX = (trimX0 + (lx + lw / 2) * trimW).toFixed(2);
      const topY = (trimY1 - ly * trimH).toFixed(2);
      const rightX = (trimX0 + (lx + lw) * trimW).toFixed(2);
      const botY = (trimY1 - (ly + lh) * trimH).toFixed(2);
      const leftX = (trimX0 + lx * trimW).toFixed(2);
      ops.push(`${topX} ${topY} m\n${rightX} ${botY} l\n${leftX} ${botY} l\n${hasFill && hasStroke ? 'b' : hasFill ? 'h f' : 's'}`);
    } else if (lyr.shapeKind === 'polygon') {
      const rx = (lw * trimW) / 2;
      const ry = (lh * trimH) / 2;
      const cx = trimX0 + lx * trimW + rx;
      const cy = trimY1 - (ly * trimH + ry);
      for (let i = 0; i < 6; i++) {
        const ang = (Math.PI / 3) * i - Math.PI / 2;
        const vx = (cx + Math.cos(ang) * rx).toFixed(2);
        const vy = (cy + Math.sin(ang) * ry).toFixed(2);
        ops.push(i === 0 ? `${vx} ${vy} m` : `${vx} ${vy} l`);
      }
      ops.push(hasFill && hasStroke ? 'b' : hasFill ? 'h f' : 's');
    } else {
      const rx = (trimX0 + lx * trimW).toFixed(2);
      const ry = (trimY1 - (ly + lh) * trimH).toFixed(2);
      const rw = (lw * trimW).toFixed(2);
      const rh = (lh * trimH).toFixed(2);
      ops.push(`${rx} ${ry} ${rw} ${rh} re\n${hasFill && hasStroke ? 'B' : hasFill ? 'f' : 'S'}`);
    }
    ops.push('Q');
  }

  // Vector Corner Crop Marks around exact TrimBox
  if (cropMarks) {
    const len = 12;
    const gap = 3;
    ops.push('q\n0.45 w\n0.08 0.08 0.10 RG');
    // Top-left
    ops.push(`${(trimX0 - gap - len).toFixed(2)} ${trimY1} m ${(trimX0 - gap).toFixed(2)} ${trimY1} l S`);
    ops.push(`${trimX0} ${(trimY1 + gap).toFixed(2)} m ${trimX0} ${(trimY1 + gap + len).toFixed(2)} l S`);
    // Top-right
    ops.push(`${(trimX1 + gap).toFixed(2)} ${trimY1} m ${(trimX1 + gap + len).toFixed(2)} ${trimY1} l S`);
    ops.push(`${trimX1} ${(trimY1 + gap).toFixed(2)} m ${trimX1} ${(trimY1 + gap + len).toFixed(2)} l S`);
    // Bottom-left
    ops.push(`${(trimX0 - gap - len).toFixed(2)} ${trimY0} m ${(trimX0 - gap).toFixed(2)} ${trimY0} l S`);
    ops.push(`${trimX0} ${(trimY0 - gap - len).toFixed(2)} m ${trimX0} ${(trimY0 - gap).toFixed(2)} l S`);
    // Bottom-right
    ops.push(`${(trimX1 + gap).toFixed(2)} ${trimY0} m ${(trimX1 + gap + len).toFixed(2)} ${trimY0} l S`);
    ops.push(`${trimX1} ${(trimY0 - gap - len).toFixed(2)} m ${trimX1} ${(trimY0 - gap).toFixed(2)} l S`);
    ops.push('Q');
  }

  // Vector Prepress Registration Targets (4 edge midpoints)
  if (registrationMarks) {
    const midX = (trimX0 + trimX1) / 2;
    const midY = (trimY0 + trimY1) / 2;
    const targets: Array<[number, number]> = [
      [midX, trimY1 + 9],
      [midX, trimY0 - 9],
      [trimX0 - 9, midY],
      [trimX1 + 9, midY],
    ];
    const r = 3.5;
    const k = r * 0.55228;
    ops.push('q\n0.45 w\n0.05 0.05 0.05 RG');
    for (const [cx, cy] of targets) {
      ops.push(
        `${(cx - r * 1.5).toFixed(2)} ${cy.toFixed(2)} m ${(cx + r * 1.5).toFixed(2)} ${cy.toFixed(2)} l S\n` +
          `${cx.toFixed(2)} ${(cy - r * 1.5).toFixed(2)} m ${cx.toFixed(2)} ${(cy + r * 1.5).toFixed(2)} l S\n` +
          `${(cx + r).toFixed(2)} ${cy.toFixed(2)} m\n` +
          `${(cx + r).toFixed(2)} ${(cy + k).toFixed(2)} ${(cx + k).toFixed(2)} ${(cy + r).toFixed(2)} ${cx.toFixed(2)} ${(cy + r).toFixed(2)} c\n` +
          `${(cx - k).toFixed(2)} ${(cy + r).toFixed(2)} ${(cx - r).toFixed(2)} ${(cy + k).toFixed(2)} ${(cx - r).toFixed(2)} ${cy.toFixed(2)} c\n` +
          `${(cx - r).toFixed(2)} ${(cy - k).toFixed(2)} ${(cx - k).toFixed(2)} ${(cy - r).toFixed(2)} ${cx.toFixed(2)} ${(cy - r).toFixed(2)} c\n` +
          `${(cx + k).toFixed(2)} ${(cy - r).toFixed(2)} ${(cx + r).toFixed(2)} ${(cy - k).toFixed(2)} ${(cx + r).toFixed(2)} ${cy.toFixed(2)} c S`
      );
    }
    ops.push('Q');
  }

  // Vector Prepress CMYK + RGB + Grayscale Calibration Strip
  if (colorCalibrationBar) {
    const swatches = [
      '0.000 0.680 0.937', // C
      '0.925 0.000 0.549', // M
      '1.000 0.949 0.000', // Y
      '0.100 0.100 0.110', // K
      '0.920 0.120 0.140', // R
      '0.100 0.720 0.310', // G
      '0.110 0.360 0.850', // B
      '0.850 0.850 0.850', // 15%
      '0.500 0.500 0.500', // 50%
      '0.220 0.220 0.220', // 78%
    ];
    const swW = 8;
    const swH = 5;
    const barY = Number(Math.max(4, bleedY0 - 9).toFixed(2));
    ops.push('q');
    swatches.forEach((rgb, i) => {
      const bx = (trimX0 + i * (swW + 1.5)).toFixed(2);
      ops.push(`${rgb} rg\n${bx} ${barY} ${swW} ${swH} re f`);
    });
    ops.push('Q');
  }

  // Vector Caption / ICC Footer Text
  const infoText = captionText || (iccProfile && iccProfile !== 'srgb' ? `ICC: ${iccProfile.toUpperCase()} | Bleed: ${bleedMm}mm` : '');
  if (infoText) {
    const tx = trimX0.toFixed(2);
    const ty = Number(Math.max(3, trimY0 - 13)).toFixed(2);
    ops.push(`q\nBT\n/F1 6.5 Tf\n0.30 0.30 0.34 rg\n${tx} ${ty} Td\n(${escapePdfText(infoText)}) Tj\nET\nQ`);
  }

  const contentStream = ops.join('\n') + '\n';

  const enc = new TextEncoder();
  const chunks: Uint8Array[] = [];
  const offsets: number[] = [];
  let cursor = 0;

  const pushStr = (s: string) => {
    const b = enc.encode(s);
    chunks.push(b);
    cursor += b.length;
  };
  const pushBytes = (b: Uint8Array) => {
    chunks.push(b);
    cursor += b.length;
  };

  // Objects:
  // 1: Catalog
  // 2: Pages
  // 3: Image XObject (/Im0)
  // 4: Helvetica Font (/F1)
  // 5: Page Content Stream
  // 6..(5 + pageCount): Page objects
  const kidsRefs = Array.from({ length: pageCount }, (_, i) => `${6 + i} 0 R`).join(' ');
  const outputIntentId = 6 + pageCount;
  const infoId = outputIntentId + (pdfx1a ? 1 : 0);

  pushStr('%PDF-1.4\n');
  offsets.push(cursor);
  if (pdfx1a) {
    pushStr(
      `1 0 obj\n<< /Type /Catalog /Pages 2 0 R /OutputIntents [${outputIntentId} 0 R] >>\nendobj\n`
    );
  } else {
    pushStr('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');
  }

  offsets.push(cursor);
  pushStr(`2 0 obj\n<< /Type /Pages /Kids [${kidsRefs}] /Count ${pageCount} >>\nendobj\n`);

  offsets.push(cursor);
  pushStr(
    `3 0 obj\n<< /Type /XObject /Subtype /Image /Width ${w} /Height ${h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpegBytes.length} >>\nstream\n`
  );
  pushBytes(jpegBytes);
  pushStr('\nendstream\nendobj\n');

  offsets.push(cursor);
  pushStr('4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n');

  offsets.push(cursor);
  pushStr(`5 0 obj\n<< /Length ${contentStream.length} >>\nstream\n${contentStream}endstream\nendobj\n`);

  for (let p = 0; p < pageCount; p++) {
    const objId = 6 + p;
    offsets.push(cursor);
    pushStr(
      `${objId} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${mediaW} ${mediaH}] /BleedBox [${bleedX0} ${bleedY0} ${bleedX1} ${bleedY1}] /TrimBox [${trimX0} ${trimY0} ${trimX1} ${trimY1}] /Resources << /XObject << /Im0 3 0 R >> /Font << /F1 4 0 R >> >> /Contents 5 0 R >>\nendobj\n`
    );
  }

  if (pdfx1a) {
    const condId = iccProfile?.includes('fogra') ? 'FOGRA39' : 'CGATS TR 001';
    const condName = iccProfile?.includes('fogra')
      ? 'Coated FOGRA39 (ISO 12647-2:2004)'
      : 'U.S. Web Coated (SWOP) v2';
    offsets.push(cursor);
    pushStr(
      `${outputIntentId} 0 obj\n<< /Type /OutputIntent /S /GTS_PDFX /OutputConditionIdentifier (${condId}) /RegistryName (http://www.color.org) /Info (${condName}) >>\nendobj\n`
    );
    offsets.push(cursor);
    pushStr(
      `${infoId} 0 obj\n<< /GTS_PDFXVersion (PDF/X-1a:2001) /Trapped /False /Producer (PHOTO MASTER Prepress) >>\nendobj\n`
    );
  }

  const xrefPos = cursor;
  pushStr(`xref\n0 ${offsets.length + 1}\n0000000000 65535 f \n`);
  for (const off of offsets) {
    pushStr(`${String(off).padStart(10, '0')} 00000 n \n`);
  }
  const infoEntry = pdfx1a ? ` /Info ${infoId} 0 R` : '';
  pushStr(`trailer\n<< /Size ${offsets.length + 1} /Root 1 0 R${infoEntry} >>\nstartxref\n${xrefPos}\n%%EOF`);

  const merged = new Uint8Array(cursor);
  let pos = 0;
  for (const c of chunks) {
    merged.set(c, pos);
    pos += c.length;
  }
  return new Blob([merged], { type: 'application/pdf' });
}

/**
 * Generates a valid vector-grade PDF 1.4 wrapping an embedded JPEG image stream
 */
export async function encodeCanvasToPdf(canvas: HTMLCanvasElement, quality = 0.92): Promise<Blob> {
  const w = Math.max(1, canvas.width);
  const h = Math.max(1, canvas.height);
  const ptScale = Math.min(1, 792 / Math.max(w, h));
  const pw = Math.round(w * ptScale);
  const ph = Math.round(h * ptScale);
  return encodeVectorPrintPdf({
    rasterCanvas: canvas,
    widthPt: pw,
    heightPt: ph,
    quality,
  });
}

export interface ExportWatermarkOptions {
  enabled: boolean;
  text: string;
  opacity?: number; // 0..1
  position?: 'bottom-right' | 'bottom-left' | 'center';
}

export function formatExportFilename(
  template: string,
  params: {
    docName: string;
    presetName?: string;
    width: number;
    height: number;
    format: ExportFormat;
    date?: Date;
  }
): string {
  const baseName =
    params.docName
      .replace(/\.[^.]+$/, '')
      .trim()
      .replace(/[\\/:*?"<>|]+/g, '-') || 'photo';
  const presetSlug = (params.presetName || 'manual')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'manual';
  const d = params.date ?? new Date();
  const dateStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;

  const raw = (template || '{name}-photomaster').trim() || '{name}-photomaster';
  const replaced = raw
    .replace(/\{name\}/gi, baseName)
    .replace(/\{preset\}/gi, presetSlug)
    .replace(/\{w\}/gi, String(Math.round(params.width)))
    .replace(/\{h\}/gi, String(Math.round(params.height)))
    .replace(/\{date\}/gi, dateStr)
    .replace(/[\\/:*?"<>|]+/g, '-')
    .replace(/\s+/g, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^-+|-+$/g, '');

  const ext =
    params.format === 'jpeg'
      ? 'jpg'
      : params.format === 'tiff16'
        ? 'tiff'
        : params.format === 'pdfx1a'
          ? 'pdf'
          : params.format === 'apng'
            ? 'png'
            : params.format;
  const stem = replaced.replace(/\.(jpe?g|png|apng|webp|bmp|tiff|pdf|psd|svg|dxf|hdr|exr|gif|webm|mp4)$/i, '') || `${baseName}-photomaster`;
  return `${stem}.${ext}`;
}

async function applyOutputSharpenPass(canvas: HTMLCanvasElement, amount = 0.28): Promise<void> {
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  if (w < 3 || h < 3) return;
  const imgData = ctx.getImageData(0, 0, w, h);
  const sharpened = await applyOutputSharpenAsync(imgData.data, w, h, amount);
  ctx.putImageData(new ImageData(new Uint8ClampedArray(sharpened), w, h), 0, 0);
}

function drawExportWatermark(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  wm: ExportWatermarkOptions
): void {
  const text = wm.text.trim();
  if (!wm.enabled || !text) return;
  const fontSize = Math.max(14, Math.round(Math.min(width, height) * 0.032));
  const pad = Math.max(16, Math.round(fontSize * 0.9));
  const opacity = Math.max(0.05, Math.min(1, wm.opacity ?? 0.45));

  ctx.save();
  ctx.globalAlpha = opacity;
  ctx.font = `600 ${fontSize}px "Plus Jakarta Sans", system-ui, sans-serif`;
  ctx.shadowColor = 'rgba(0,0,0,0.55)';
  ctx.shadowBlur = Math.max(3, Math.round(fontSize * 0.2));
  ctx.fillStyle = '#ffffff';

  if (wm.position === 'center') {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, width / 2, height / 2);
  } else if (wm.position === 'bottom-left') {
    ctx.textAlign = 'left';
    ctx.textBaseline = 'bottom';
    ctx.fillText(text, pad, height - pad);
  } else {
    ctx.textAlign = 'right';
    ctx.textBaseline = 'bottom';
    ctx.fillText(text, width - pad, height - pad);
  }
  ctx.restore();
}

export async function exportDocumentBlob(
  doc: PhotoDocument,
  activePreset: PresetDefinition | null,
  options: {
    format: ExportFormat;
    quality: number; // 10-100
    targetWidth?: number;
    targetHeight?: number;
    transparentBackground?: boolean;
    filenameTemplate?: string;
    presetName?: string;
    sharpen?: boolean;
    watermark?: ExportWatermarkOptions;
    iccProfile?: PrintIccProfile;
    bleedMm?: number;
    cropMarks?: boolean;
    dpi?: number;
    artboardId?: string;
    preserveExif?: boolean;
    animationFps?: number;
    animationFrames?: number;
    animationLoop?: boolean;
  }
): Promise<{ blob: Blob; filename: string; width: number; height: number }> {
  if (options.format === 'dxf') {
    const dxfText = exportDocumentToDxf(doc);
    const filename = formatExportFilename(options.filenameTemplate ?? '{name}-photomaster', {
      docName: doc.name,
      presetName: options.presetName ?? activePreset?.name,
      width: doc.width,
      height: doc.height,
      format: 'dxf',
    });
    return {
      blob: new Blob([dxfText], { type: 'application/dxf' }),
      filename,
      width: doc.width,
      height: doc.height,
    };
  }

  const fullCanvas = document.createElement('canvas');
  await renderDocumentToCanvas(fullCanvas, {
    originalDataUrl: doc.originalDataUrl,
    width: doc.width,
    height: doc.height,
    activePreset,
    presetIntensity: doc.presetIntensity,
    manualAdjustments: doc.manualAdjustments,
    layers: doc.layers,
    crop: doc.crop,
    transform: doc.transform,
    savedPaths: doc.savedPaths,
    bitDepth: doc.bitDepth,
    maxPreviewDim: 4096,
    applyEdits: true,
  });

  // Optional Artboard regional slice
  let sourceCanvas: HTMLCanvasElement = fullCanvas;
  const selectedArtboard = options.artboardId
    ? doc.artboards?.find((ab) => ab.id === options.artboardId)
    : undefined;
  if (selectedArtboard) {
    const isNorm = selectedArtboard.width <= 1 && selectedArtboard.height <= 1;
    const sx = Math.max(0, Math.round(isNorm ? selectedArtboard.x * fullCanvas.width : (selectedArtboard.x / Math.max(1, doc.width)) * fullCanvas.width));
    const sy = Math.max(0, Math.round(isNorm ? selectedArtboard.y * fullCanvas.height : (selectedArtboard.y / Math.max(1, doc.height)) * fullCanvas.height));
    const sw = Math.max(16, Math.round(isNorm ? selectedArtboard.width * fullCanvas.width : (selectedArtboard.width / Math.max(1, doc.width)) * fullCanvas.width));
    const sh = Math.max(16, Math.round(isNorm ? selectedArtboard.height * fullCanvas.height : (selectedArtboard.height / Math.max(1, doc.height)) * fullCanvas.height));
    const abCanvas = document.createElement('canvas');
    abCanvas.width = sw;
    abCanvas.height = sh;
    const abCtx = abCanvas.getContext('2d');
    if (abCtx) {
      abCtx.drawImage(fullCanvas, sx, sy, sw, sh, 0, 0, sw, sh);
      sourceCanvas = abCanvas;
    }
  }

  let outW =
    options.targetWidth && options.targetWidth > 0 ? Math.min(20000, Math.round(options.targetWidth)) : sourceCanvas.width;
  let outH =
    options.targetHeight && options.targetHeight > 0 ? Math.min(20000, Math.round(options.targetHeight)) : sourceCanvas.height;

  // Guard Canvas2D GPU memory limit (~8192px max side / 67MP area for HTML5 raster canvas)
  let rasterW = outW;
  let rasterH = outH;
  if (options.format !== 'svg') {
    const maxRasterSide = 8192;
    if (Math.max(rasterW, rasterH) > maxRasterSide) {
      const s = maxRasterSide / Math.max(rasterW, rasterH);
      rasterW = Math.max(16, Math.round(rasterW * s));
      rasterH = Math.max(16, Math.round(rasterH * s));
    }
    if (options.format !== 'psd') {
      outW = rasterW;
      outH = rasterH;
    }
  }

  const finalCanvas = document.createElement('canvas');
  finalCanvas.width = rasterW;
  finalCanvas.height = rasterH;
  const ctx = finalCanvas.getContext('2d');
  if (!ctx) throw new Error('Canvas context unavailable');

  if (
    !options.transparentBackground &&
    options.format !== 'png' &&
    options.format !== 'webp' &&
    options.format !== 'psd' &&
    options.format !== 'svg'
  ) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, rasterW, rasterH);
  }

  // Cover/fit cleanly onto target dimensions
  const srcRatio = sourceCanvas.width / sourceCanvas.height;
  const dstRatio = rasterW / rasterH;
  let drawW = rasterW;
  let drawH = rasterH;
  let dx = 0;
  let dy = 0;
  if (Math.abs(srcRatio - dstRatio) > 0.01) {
    if (srcRatio > dstRatio) {
      drawH = rasterH;
      drawW = rasterH * srcRatio;
      dx = (rasterW - drawW) / 2;
    } else {
      drawW = rasterW;
      drawH = rasterW / srcRatio;
      dy = (rasterH - drawH) / 2;
    }
    ctx.drawImage(sourceCanvas, dx, dy, drawW, drawH);
  } else if (sourceCanvas.width !== rasterW || sourceCanvas.height !== rasterH) {
    // High-quality Lanczos3 resampling via Pica when exporting at a scaled resolution
    const resized = document.createElement('canvas');
    resized.width = rasterW;
    resized.height = rasterH;
    await resizeCanvasHighQuality(sourceCanvas, resized, {
      filter: 'lanczos3',
      unsharpAmount: options.sharpen ? 40 : 0,
      unsharpRadius: 0.6,
      unsharpThreshold: 2,
    });
    ctx.drawImage(resized, 0, 0);
  } else {
    ctx.drawImage(sourceCanvas, 0, 0, rasterW, rasterH);
  }

  if (options.sharpen) {
    await applyOutputSharpenPass(finalCanvas, 0.3);
  }
  if (options.watermark?.enabled && options.watermark.text.trim()) {
    drawExportWatermark(ctx, outW, outH, options.watermark);
  }

  let exportCanvas: HTMLCanvasElement = finalCanvas;
  const isPdfLike = options.format === 'pdf' || options.format === 'pdfx1a';
  const needsPrintPrep =
    options.format !== 'psd' &&
    options.format !== 'svg' &&
    options.format !== 'exr' &&
    ((!isPdfLike && ((options.bleedMm ?? 0) > 0 || Boolean(options.cropMarks))) ||
      (options.iccProfile && options.iccProfile !== 'srgb'));

  if (needsPrintPrep) {
    exportCanvas = renderPrintPrepCanvas(finalCanvas, {
      iccProfile: options.iccProfile ?? 'srgb',
      bleedMm: isPdfLike ? 0 : options.bleedMm ?? 0,
      cropMarks: isPdfLike ? false : Boolean(options.cropMarks),
      dpi: options.dpi ?? 300,
    });
    outW = exportCanvas.width;
    outH = exportCanvas.height;
  }

  const q = Math.max(0.1, Math.min(1, options.quality / 100));

  let blob: Blob;
  if (options.format === 'psd') {
    const eCtx = exportCanvas.getContext('2d', { willReadFrequently: true });
    const flatPixels = eCtx
      ? eCtx.getImageData(0, 0, outW, outH).data
      : new Uint8ClampedArray(outW * outH * 4);
    const psdLayers: PsdLayerInput[] = [];
    for (const lyr of doc.layers) {
      if (lyr.type === 'group') {
        psdLayers.push({
          id: lyr.id,
          parentId: lyr.parentId,
          layerType: 'group',
          groupState: 'open',
          name: lyr.name,
          pixels: new Uint8ClampedArray(0),
          width: 0,
          height: 0,
          opacity: lyr.opacity,
          visible: lyr.visible,
          blendMode: lyr.blendMode,
        });
        continue;
      }
      if (lyr.type === 'adjustment') {
        psdLayers.push({
          id: lyr.id,
          parentId: lyr.parentId,
          layerType: 'adjustment',
          name: lyr.name,
          pixels: new Uint8ClampedArray(outW * outH * 4),
          width: outW,
          height: outH,
          opacity: lyr.opacity,
          visible: lyr.visible,
          blendMode: lyr.blendMode,
          blendIf: lyr.blendIf,
          adjustmentParams: lyr.adjustmentParams,
        });
        continue;
      }
      try {
        const lCanvas = document.createElement('canvas');
        const res = await renderLayerOrGroupToCanvas(lCanvas, {
          originalDataUrl: doc.originalDataUrl,
          width: doc.width,
          height: doc.height,
          activePreset,
          presetIntensity: doc.presetIntensity,
          manualAdjustments: doc.manualAdjustments,
          layers: doc.layers,
          crop: doc.crop,
          savedPaths: doc.savedPaths,
          maxPreviewDim: Math.max(outW, outH),
          applyEdits: true,
          targetLayerId: lyr.id,
        });
        if (res.renderedLayerCount > 0) {
          const sized = document.createElement('canvas');
          sized.width = outW;
          sized.height = outH;
          const sCtx = sized.getContext('2d', { willReadFrequently: true });
          if (sCtx) {
            sCtx.drawImage(lCanvas, 0, 0, outW, outH);
            let maskPixels: Uint8ClampedArray | undefined;
            if (lyr.hasMask && lyr.maskDataUrl) {
              try {
                const mImg = await loadImageElement(lyr.maskDataUrl);
                const mCanvas = document.createElement('canvas');
                mCanvas.width = outW;
                mCanvas.height = outH;
                const mCtx = mCanvas.getContext('2d', { willReadFrequently: true });
                if (mCtx) {
                  mCtx.drawImage(mImg, 0, 0, outW, outH);
                  const mRgba = mCtx.getImageData(0, 0, outW, outH).data;
                  maskPixels = new Uint8ClampedArray(outW * outH);
                  for (let p = 0; p < outW * outH; p++) {
                    maskPixels[p] = mRgba[p * 4 + 3] > 0 ? mRgba[p * 4] : mRgba[p * 4 + 3];
                  }
                }
              } catch {
                // Skip unreadable mask URL
              }
            }
            psdLayers.push({
              id: lyr.id,
              parentId: lyr.parentId,
              layerType: lyr.type,
              name: lyr.name,
              pixels: sCtx.getImageData(0, 0, outW, outH).data,
              maskPixels,
              width: outW,
              height: outH,
              opacity: lyr.opacity,
              visible: lyr.visible,
              blendMode: lyr.blendMode,
              blendIf: lyr.blendIf,
              effects: lyr.effects,
              shapeMeta:
                lyr.type === 'shape'
                  ? {
                      shapeKind: lyr.shapeKind,
                      fillColor: lyr.fillColor,
                      shapeGradient: lyr.shapeGradient,
                      strokeColor: lyr.strokeColor,
                      strokeWidth: lyr.strokeWidth,
                      x: lyr.x,
                      y: lyr.y,
                      width: lyr.width,
                      height: lyr.height,
                    }
                  : undefined,
              textMeta:
                lyr.type === 'text' && lyr.textContent
                  ? {
                      content: lyr.textContent,
                      fontFamily: lyr.fontFamily,
                      fontSize: lyr.fontSize,
                      color: lyr.textColor,
                      openTypeLigatures: lyr.openTypeLigatures,
                      stylisticSet: lyr.stylisticSet,
                    }
                  : undefined,
            });
          }
        }
      } catch {
        // Ignore single layer rasterization issues in PSD fallback
      }
    }
    blob = encodeDocumentToPsd(outW, outH, flatPixels, psdLayers, {
      dpi: options.dpi ?? 300,
    });
  } else if (options.format === 'hdr') {
    const eCtx = exportCanvas.getContext('2d', { willReadFrequently: true });
    const hdrPixels = eCtx
      ? eCtx.getImageData(0, 0, outW, outH).data
      : new Uint8ClampedArray(outW * outH * 4);
    blob = encodeRgbaToRadianceHdr(hdrPixels, outW, outH);
  } else if (options.format === 'exr') {
    const eCtx = exportCanvas.getContext('2d', { willReadFrequently: true });
    const exrPixels = eCtx
      ? eCtx.getImageData(0, 0, outW, outH).data
      : new Uint8ClampedArray(outW * outH * 4);
    blob = encodeRgbaToOpenExr(exrPixels, outW, outH);
  } else if (options.format === 'svg') {
    const svgText = encodeDocumentToSvg(doc, exportCanvas.toDataURL('image/png'));
    blob = new Blob([svgText], { type: 'image/svg+xml' });
  } else if (options.format === 'bmp') {
    blob = encodeCanvasToBmp(exportCanvas);
  } else if (
    options.format === 'gif' ||
    options.format === 'apng' ||
    options.format === 'webm' ||
    options.format === 'mp4'
  ) {
    const anim = doc.animation;
    const hasTracks = Boolean(anim && anim.tracks.length > 0);
    const requestedFrames =
      options.animationFrames ?? (hasTracks ? anim!.totalFrames : options.format === 'gif' ? 1 : 24);
    const totalFrames = hasTracks ? Math.max(2, Math.min(48, requestedFrames)) : 1;
    const effFps = options.animationFps ?? anim?.fps ?? 24;
    const delayCs = Math.max(2, Math.round(100 / Math.max(1, effFps)));
    const delayMs = Math.max(16, Math.round(1000 / Math.max(1, effFps)));
    const effLoop = options.animationLoop ?? anim?.loop ?? true;
    const maxMotionDim = options.format === 'gif' ? 480 : 1280;
    const scale = Math.min(1, maxMotionDim / Math.max(outW, outH));
    const gw = Math.max(16, Math.round(outW * scale));
    const gh = Math.max(16, Math.round(outH * scale));
    const frames: Array<{ rgba: Uint8ClampedArray; delayCs: number; delayMs: number }> = [];

    for (let f = 0; f < totalFrames; f++) {
      const fCanvas = document.createElement('canvas');
      if (totalFrames === 1) {
        fCanvas.width = gw;
        fCanvas.height = gh;
        const fCtx = fCanvas.getContext('2d', { willReadFrequently: true });
        if (fCtx) {
          fCtx.drawImage(exportCanvas, 0, 0, gw, gh);
          frames.push({ rgba: fCtx.getImageData(0, 0, gw, gh).data, delayCs, delayMs });
        }
      } else {
        const frameLayers = evaluateLayersAtFrame(doc.layers, anim, f);
        await renderDocumentToCanvas(fCanvas, {
          originalDataUrl: doc.originalDataUrl,
          width: doc.width,
          height: doc.height,
          activePreset,
          presetIntensity: doc.presetIntensity,
          manualAdjustments: doc.manualAdjustments,
          layers: frameLayers,
          crop: doc.crop,
          transform: doc.transform,
          savedPaths: doc.savedPaths,
          bitDepth: doc.bitDepth,
          maxPreviewDim: Math.max(gw, gh),
          applyEdits: true,
        });
        const fCtx = fCanvas.getContext('2d', { willReadFrequently: true });
        if (fCtx) {
          const sized = document.createElement('canvas');
          sized.width = gw;
          sized.height = gh;
          const sCtx = sized.getContext('2d', { willReadFrequently: true });
          if (sCtx) {
            sCtx.drawImage(fCanvas, 0, 0, gw, gh);
            frames.push({ rgba: sCtx.getImageData(0, 0, gw, gh).data, delayCs, delayMs });
          }
        }
      }
    }
    if (options.format === 'gif') {
      blob = encodeFramesToGif89a(frames, gw, gh, effLoop);
    } else if (options.format === 'apng') {
      blob = encodeFramesToApng(frames, gw, gh, effLoop);
    } else {
      const vid = await encodeFramesToVideoBlob(
        frames,
        gw,
        gh,
        options.format === 'mp4' ? 'mp4' : 'webm',
        effFps
      );
      blob = vid.blob;
    }
  } else if (options.format === 'tiff16') {
    const eCtx = exportCanvas.getContext('2d', { willReadFrequently: true });
    const px = eCtx ? eCtx.getImageData(0, 0, outW, outH).data : new Uint8ClampedArray(outW * outH * 4);
    blob = encodeRgbaTo16BitTiff(px, outW, outH);
  } else if (options.format === 'tiff') {
    blob = encodeCanvasToTiff(exportCanvas);
  } else if (options.format === 'pdf' || options.format === 'pdfx1a') {
    const effDpi = Math.max(72, options.dpi ?? doc.dpi ?? 300);
    blob = await encodeVectorPrintPdf({
      rasterCanvas: exportCanvas,
      widthPt: (outW / effDpi) * 72,
      heightPt: (outH / effDpi) * 72,
      bleedMm: options.bleedMm ?? 0,
      cropMarks: Boolean(options.cropMarks) || options.format === 'pdfx1a',
      registrationMarks: options.format === 'pdfx1a',
      colorCalibrationBar: options.format === 'pdfx1a',
      vectorLayers: doc.layers,
      quality: q,
      iccProfile: options.iccProfile,
      pdfx1a: options.format === 'pdfx1a',
    });
  } else {
    const mime =
      options.format === 'png'
        ? 'image/png'
        : options.format === 'webp'
          ? 'image/webp'
          : 'image/jpeg';
    blob = await new Promise((resolve, reject) =>
      exportCanvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Export encode failed'))), mime, q)
    );
    if (options.format === 'jpeg' && doc.exif && options.preserveExif !== false) {
      try {
        blob = await embedExifInJpegBlob(blob, doc.exif);
      } catch {
        // Keep base JPEG blob if EXIF segment insertion encounters unexpected bytes
      }
    }
    if ((options.format === 'png' || options.format === 'jpeg') && options.iccProfile) {
      try {
        const rawBytes = new Uint8Array(await blob.arrayBuffer());
        const mappedProfile: ExportIccProfileId =
          options.iccProfile === 'display-p3'
            ? 'display-p3'
            : options.iccProfile === 'adobe-rgb'
              ? 'adobe-rgb'
              : options.iccProfile.includes('swop') || options.iccProfile.includes('fogra')
                ? 'cmyk-swop'
                : 'srgb';
        const tagged = embedIccProfile(rawBytes, mime, mappedProfile);
        const safeCopy = new ArrayBuffer(tagged.byteLength);
        new Uint8Array(safeCopy).set(tagged);
        blob = new Blob([safeCopy], { type: mime });
      } catch {
        // Keep base blob if ICC injection encounters unexpected bytes
      }
    }
  }

  const filename = formatExportFilename(options.filenameTemplate ?? '{name}-photomaster', {
    docName: selectedArtboard ? `${doc.name}-${selectedArtboard.name}` : doc.name,
    presetName: options.presetName ?? activePreset?.name,
    width: outW,
    height: outH,
    format: options.format,
  });

  return {
    blob,
    filename,
    width: outW,
    height: outH,
  };
}

export function sanitizeLayerExportFilename(docName: string, layerName: string): string {
  const docBase = docName
    .replace(/\.[^.]+$/, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'photo';
  const layerSlug = layerName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'layer';
  return `${docBase}-${layerSlug}.png`;
}

/**
 * Flattens an individual layer or layer group and exports it as a transparent PNG Blob.
 */
export async function exportLayerAsTransparentPng(
  doc: PhotoDocument,
  targetLayerId: string,
  activePreset: PresetDefinition | null
): Promise<{ blob: Blob; filename: string; width: number; height: number; renderedLayerCount: number }> {
  const targetLayer = doc.layers.find((l) => l.id === targetLayerId);
  if (!targetLayer) {
    throw new Error('Selected layer not found.');
  }
  if (targetLayer.type === 'adjustment') {
    throw new Error('Adjustment layers contain no pixels; group it with a layer to flatten and export.');
  }

  const outCanvas = document.createElement('canvas');
  const { renderedLayerCount } = await renderLayerOrGroupToCanvas(outCanvas, {
    originalDataUrl: doc.originalDataUrl,
    width: doc.width,
    height: doc.height,
    activePreset,
    presetIntensity: doc.presetIntensity,
    manualAdjustments: doc.manualAdjustments,
    layers: doc.layers,
    crop: doc.crop,
    maxPreviewDim: 4096,
    applyEdits: true,
    targetLayerId,
  });

  if (renderedLayerCount === 0) {
    throw new Error('No visible pixel layers inside this group to export.');
  }

  const blob: Blob = await new Promise((resolve, reject) =>
    outCanvas.toBlob((b) => (b ? resolve(b) : reject(new Error('PNG export failed'))), 'image/png')
  );

  return {
    blob,
    filename: sanitizeLayerExportFilename(doc.name, targetLayer.name),
    width: outCanvas.width,
    height: outCanvas.height,
    renderedLayerCount,
  };
}

export function triggerBlobDownload(blob: Blob, filename: string) {
  void saveNativeBinaryOrDownload(blob, filename);
}

export const DEFAULT_PROJECT_EXTENSION = '.pmd';

export function isPmdProjectFilename(filename: string): boolean {
  const lower = filename.toLowerCase();
  return lower.endsWith('.pmd') || lower.endsWith('.pmaster');
}

/**
 * Serializes a PhotoDocument into the native .pmd JSON format (compatible with legacy .pmaster).
 */
export function serializePmasterProject(
  doc: PhotoDocument,
  customPresets: PresetDefinition[] = []
): string {
  const payload: ProjectFilePmaster = {
    format: 'PHOTO_MASTER_PROJECT',
    formatVersion: '1.0',
    app: 'PHOTO MASTER',
    developer: 'Mosaddaq',
    savedAt: new Date().toISOString(),
    document: {
      id: doc.id,
      name: doc.name,
      originalDataUrl: doc.originalDataUrl,
      width: doc.width,
      height: doc.height,
      activePresetId: doc.activePresetId,
      presetIntensity: doc.presetIntensity,
      manualAdjustments: doc.manualAdjustments,
      layers: doc.layers,
      selectedLayerId: doc.selectedLayerId,
      crop: doc.crop,
      createdAt: doc.createdAt,
      updatedAt: Date.now(),
      isFavorite: doc.isFavorite,
      isDraft: doc.isDraft,
      exif: doc.exif,
      history: doc.history.slice(-15),
    },
    customPresets,
  };
  return JSON.stringify(payload, null, 2);
}

/**
 * Parses and validates a .pmd (or legacy .pmaster) project file.
 */
export function parsePmasterProject(rawJson: string): ProjectFilePmaster {
  const parsed = JSON.parse(rawJson) as ProjectFilePmaster;
  if (parsed?.format !== 'PHOTO_MASTER_PROJECT' || !parsed?.document?.originalDataUrl) {
    throw new Error('Invalid .pmd project file format.');
  }
  return parsed;
}

export const serializePmdProject = serializePmasterProject;
export const parsePmdProject = parsePmasterProject;

export function serializePresetPackage(presets: PresetDefinition[]): string {
  const pkg: PresetExportPackage = {
    format: 'PHOTO_MASTER_PRESETS',
    formatVersion: '1.0',
    exportedAt: new Date().toISOString(),
    presets,
  };
  return JSON.stringify(pkg, null, 2);
}

export function parsePresetPackage(rawJson: string): PresetDefinition[] {
  const parsed = JSON.parse(rawJson) as PresetExportPackage | PresetDefinition[];
  if (Array.isArray(parsed)) {
    return parsed.map((p) => ({ ...p, isCustom: true }));
  }
  if (parsed?.format === 'PHOTO_MASTER_PRESETS' && Array.isArray(parsed.presets)) {
    return parsed.presets.map((p) => ({ ...p, isCustom: true }));
  }
  throw new Error('Invalid PHOTO MASTER preset package.');
}
