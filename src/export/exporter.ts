import {
  PhotoDocument,
  PresetDefinition,
  PresetExportPackage,
  ProjectFilePmaster,
} from '../types/editor';
import { renderDocumentToCanvas, renderLayerOrGroupToCanvas } from '../layers/compositor';
import { applyOutputSharpenAsync } from '../preset-engine/workerClient';
import {
  encodeDocumentToPsd,
  encodeDocumentToSvg,
  PrintIccProfile,
  PsdLayerInput,
  renderPrintPrepCanvas,
} from '../services/proFormats';
import { embedExifInJpegBlob } from '../services/exif';

export type ExportFormat = 'jpeg' | 'png' | 'webp' | 'bmp' | 'tiff' | 'pdf' | 'psd' | 'svg';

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

/**
 * Generates a valid PDF 1.4 wrapping an embedded JPEG image stream
 */
export async function encodeCanvasToPdf(canvas: HTMLCanvasElement, quality = 0.92): Promise<Blob> {
  const jpegBlob: Blob = await new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('JPEG encode failed'))), 'image/jpeg', quality)
  );
  const jpegBytes = new Uint8Array(await jpegBlob.arrayBuffer());
  const w = canvas.width;
  const h = canvas.height;
  // Scale page dimensions into PDF points (max 792pt)
  const ptScale = Math.min(1, 792 / Math.max(w, h));
  const pw = Math.round(w * ptScale);
  const ph = Math.round(h * ptScale);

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

  pushStr('%PDF-1.4\n');
  offsets.push(cursor);
  pushStr('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');
  offsets.push(cursor);
  pushStr('2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n');
  offsets.push(cursor);
  pushStr(
    `3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pw} ${ph}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>\nendobj\n`
  );
  offsets.push(cursor);
  pushStr(
    `4 0 obj\n<< /Type /XObject /Subtype /Image /Width ${w} /Height ${h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpegBytes.length} >>\nstream\n`
  );
  pushBytes(jpegBytes);
  pushStr('\nendstream\nendobj\n');

  const contentStream = `q\n${pw} 0 0 ${ph} 0 0 cm\n/Im0 Do\nQ\n`;
  offsets.push(cursor);
  pushStr(`5 0 obj\n<< /Length ${contentStream.length} >>\nstream\n${contentStream}endstream\nendobj\n`);

  const xrefPos = cursor;
  pushStr(`xref\n0 ${offsets.length + 1}\n0000000000 65535 f \n`);
  for (const off of offsets) {
    pushStr(`${String(off).padStart(10, '0')} 00000 n \n`);
  }
  pushStr(`trailer\n<< /Size ${offsets.length + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF`);

  const merged = new Uint8Array(cursor);
  let pos = 0;
  for (const c of chunks) {
    merged.set(c, pos);
    pos += c.length;
  }
  return new Blob([merged], { type: 'application/pdf' });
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

  const ext = params.format === 'jpeg' ? 'jpg' : params.format;
  const stem = replaced.replace(/\.(jpe?g|png|webp|bmp|tiff|pdf|psd|svg)$/i, '') || `${baseName}-photomaster`;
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
  }
): Promise<{ blob: Blob; filename: string; width: number; height: number }> {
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
    maxPreviewDim: 4096,
    applyEdits: true,
  });

  // Optional Artboard regional slice
  let sourceCanvas: HTMLCanvasElement = fullCanvas;
  const selectedArtboard = options.artboardId
    ? doc.artboards?.find((ab) => ab.id === options.artboardId)
    : undefined;
  if (selectedArtboard) {
    const sx = Math.max(0, Math.round(selectedArtboard.x * fullCanvas.width));
    const sy = Math.max(0, Math.round(selectedArtboard.y * fullCanvas.height));
    const sw = Math.max(16, Math.round(selectedArtboard.width * fullCanvas.width));
    const sh = Math.max(16, Math.round(selectedArtboard.height * fullCanvas.height));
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
  }
  ctx.drawImage(sourceCanvas, dx, dy, drawW, drawH);

  if (options.sharpen) {
    await applyOutputSharpenPass(finalCanvas, 0.3);
  }
  if (options.watermark?.enabled && options.watermark.text.trim()) {
    drawExportWatermark(ctx, outW, outH, options.watermark);
  }

  let exportCanvas: HTMLCanvasElement = finalCanvas;
  const needsPrintPrep =
    options.format !== 'psd' &&
    options.format !== 'svg' &&
    ((options.bleedMm ?? 0) > 0 ||
      Boolean(options.cropMarks) ||
      (options.iccProfile && options.iccProfile !== 'srgb'));

  if (needsPrintPrep) {
    exportCanvas = renderPrintPrepCanvas(finalCanvas, {
      iccProfile: options.iccProfile ?? 'srgb',
      bleedMm: options.bleedMm ?? 0,
      cropMarks: Boolean(options.cropMarks),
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
    for (const lyr of [...doc.layers].reverse()) {
      if (lyr.type === 'group' || lyr.type === 'adjustment') continue;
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
            psdLayers.push({
              name: lyr.name,
              pixels: sCtx.getImageData(0, 0, outW, outH).data,
              width: outW,
              height: outH,
              opacity: lyr.opacity,
              visible: lyr.visible,
              blendMode: lyr.blendMode,
            });
          }
        }
      } catch {
        // Ignore single layer rasterization issues in PSD fallback
      }
    }
    blob = encodeDocumentToPsd(outW, outH, flatPixels, psdLayers);
  } else if (options.format === 'svg') {
    const svgText = encodeDocumentToSvg(doc, exportCanvas.toDataURL('image/png'));
    blob = new Blob([svgText], { type: 'image/svg+xml' });
  } else if (options.format === 'bmp') {
    blob = encodeCanvasToBmp(exportCanvas);
  } else if (options.format === 'tiff') {
    blob = encodeCanvasToTiff(exportCanvas);
  } else if (options.format === 'pdf') {
    blob = await encodeCanvasToPdf(exportCanvas, q);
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
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Serializes a PhotoDocument into the native .pmaster JSON format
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
 * Parses and validates a .pmaster project file
 */
export function parsePmasterProject(rawJson: string): ProjectFilePmaster {
  const parsed = JSON.parse(rawJson) as ProjectFilePmaster;
  if (parsed?.format !== 'PHOTO_MASTER_PROJECT' || !parsed?.document?.originalDataUrl) {
    throw new Error('Invalid .pmaster project file format.');
  }
  return parsed;
}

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
