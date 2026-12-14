import { PhotoDocument, PresetDefinition } from '../types/editor';
import { renderDocumentToCanvas } from '../layers/compositor';
import { applyOutputSharpenAsync } from '../preset-engine/workerClient';
import { applyIccColorProfileToPixels, PrintIccProfile } from './proFormats';
import { loadLocalMeta, saveMetaValue } from './storage';

export type PrintPaperStandard = 'iso' | 'ansi' | 'photo' | 'custom';
export type PrintUnit = 'mm' | 'in';
export type PrintOrientation = 'auto' | 'portrait' | 'landscape';
export type PrintScaleMode = 'fit' | 'fill' | 'actual' | 'custom';
export type PrintLayoutMode =
  | 'single'
  | 'contact-2up'
  | 'contact-4up'
  | 'contact-6up'
  | 'contact-9up'
  | 'contact-custom';
export type PrintMarginPreset = 'standard' | 'narrow' | 'borderless' | 'custom';
export type PrintMediaFinish = 'glossy' | 'matte' | 'fine-art';
export type PrintColorProfile = PrintIccProfile | 'grayscale';

export interface PrintPaperPreset {
  id: string;
  name: string;
  standard: Exclude<PrintPaperStandard, 'custom'>;
  widthMm: number;
  heightMm: number;
  regionHint: string;
}

export const PRINT_PAPER_PRESETS: PrintPaperPreset[] = [
  // ISO 216 (Global / Europe / Asia / Latin America)
  { id: 'iso-a0', name: 'A0', standard: 'iso', widthMm: 841, heightMm: 1189, regionHint: 'ISO Architectural / Banner' },
  { id: 'iso-a1', name: 'A1', standard: 'iso', widthMm: 594, heightMm: 841, regionHint: 'ISO Large Poster' },
  { id: 'iso-a2', name: 'A2', standard: 'iso', widthMm: 420, heightMm: 594, regionHint: 'ISO Exhibition Print' },
  { id: 'iso-a3', name: 'A3', standard: 'iso', widthMm: 297, heightMm: 420, regionHint: 'ISO Poster / Studio' },
  { id: 'iso-a4', name: 'A4', standard: 'iso', widthMm: 210, heightMm: 297, regionHint: 'ISO Global Standard' },
  { id: 'iso-a5', name: 'A5', standard: 'iso', widthMm: 148, heightMm: 210, regionHint: 'ISO Booklet / Card' },
  { id: 'iso-a6', name: 'A6', standard: 'iso', widthMm: 105, heightMm: 148, regionHint: 'ISO Postcard' },
  { id: 'iso-b4', name: 'B4', standard: 'iso', widthMm: 250, heightMm: 353, regionHint: 'ISO Publishing Standard' },
  { id: 'iso-b5', name: 'B5', standard: 'iso', widthMm: 176, heightMm: 250, regionHint: 'ISO Editorial Book' },

  // North America / ANSI
  { id: 'ansi-letter', name: 'US Letter (8.5 × 11")', standard: 'ansi', widthMm: 215.9, heightMm: 279.4, regionHint: 'North America Office' },
  { id: 'ansi-legal', name: 'US Legal (8.5 × 14")', standard: 'ansi', widthMm: 215.9, heightMm: 355.6, regionHint: 'North America Long' },
  { id: 'ansi-tabloid', name: 'Tabloid / Ledger (11 × 17")', standard: 'ansi', widthMm: 279.4, heightMm: 431.8, regionHint: 'North America Large' },

  // Photographic Print Lab Standards
  { id: 'photo-4x6', name: '4 × 6" Photo', standard: 'photo', widthMm: 101.6, heightMm: 152.4, regionHint: 'Standard Lab Print' },
  { id: 'photo-5x7', name: '5 × 7" Portrait', standard: 'photo', widthMm: 127, heightMm: 177.8, regionHint: 'Frame / Greeting' },
  { id: 'photo-8x10', name: '8 × 10" Studio', standard: 'photo', widthMm: 203.2, heightMm: 254, regionHint: 'Portfolio Frame' },
  { id: 'photo-8x12', name: '8 × 12" Full-Frame 3:2', standard: 'photo', widthMm: 203.2, heightMm: 304.8, regionHint: 'DSLR Native Ratio' },
  { id: 'photo-12x18', name: '12 × 18" Fine Art', standard: 'photo', widthMm: 304.8, heightMm: 457.2, regionHint: 'Exhibition Poster' },
  { id: 'photo-8x8', name: '8 × 8" Square', standard: 'photo', widthMm: 203.2, heightMm: 203.2, regionHint: 'Square Monograph' },
];

export interface PrintSettings {
  paperId: string;
  unit: PrintUnit;
  customWidthMm: number;
  customHeightMm: number;
  orientation: PrintOrientation;
  layoutMode: PrintLayoutMode;
  customRows: number;
  customCols: number;
  cellGapMm: number;
  scaleMode: PrintScaleMode;
  customScalePct: number; // 25..200
  marginPreset: PrintMarginPreset;
  customMarginMm: number;
  dpi: 150 | 300 | 600;
  bleedMm: 0 | 3 | 5;
  cropMarks: boolean;
  registrationMarks: boolean;
  colorCalibrationBar: boolean;
  includeCaption: boolean;
  captionIncludeExif: boolean;
  iccProfile: PrintColorProfile;
  mediaFinish: PrintMediaFinish;
  outputSharpen: boolean;
  copies: number;
  backgroundHex: string;
}

export const DEFAULT_PRINT_SETTINGS: PrintSettings = {
  paperId: 'iso-a4',
  unit: 'mm',
  customWidthMm: 210,
  customHeightMm: 297,
  orientation: 'auto',
  layoutMode: 'single',
  customRows: 2,
  customCols: 2,
  cellGapMm: 6,
  scaleMode: 'fit',
  customScalePct: 100,
  marginPreset: 'standard',
  customMarginMm: 10,
  dpi: 300,
  bleedMm: 0,
  cropMarks: false,
  registrationMarks: false,
  colorCalibrationBar: false,
  includeCaption: false,
  captionIncludeExif: true,
  iccProfile: 'srgb',
  mediaFinish: 'glossy',
  outputSharpen: true,
  copies: 1,
  backgroundHex: '#ffffff',
};

const PRINT_SETTINGS_STORAGE_KEY = 'print_studio_settings_v1';
const MM_PER_INCH = 25.4;
const PT_PER_INCH = 72;

export function mmToInches(mm: number): number {
  return mm / MM_PER_INCH;
}

export function inchesToMm(inches: number): number {
  return inches * MM_PER_INCH;
}

export function formatPhysicalLength(mm: number, unit: PrintUnit): string {
  if (unit === 'in') {
    return `${(mm / MM_PER_INCH).toFixed(2)} in`;
  }
  return `${Math.round(mm * 10) / 10} mm`;
}

export function loadSavedPrintSettings(): PrintSettings {
  const saved = loadLocalMeta<Partial<PrintSettings> | null>(PRINT_SETTINGS_STORAGE_KEY, null);
  if (!saved || typeof saved !== 'object') return { ...DEFAULT_PRINT_SETTINGS };
  return {
    ...DEFAULT_PRINT_SETTINGS,
    ...saved,
    copies: Math.max(1, Math.min(99, Math.round(Number(saved.copies ?? DEFAULT_PRINT_SETTINGS.copies)))),
    customRows: Math.max(1, Math.min(8, Math.round(Number(saved.customRows ?? DEFAULT_PRINT_SETTINGS.customRows)))),
    customCols: Math.max(1, Math.min(8, Math.round(Number(saved.customCols ?? DEFAULT_PRINT_SETTINGS.customCols)))),
  };
}

export function savePrintSettings(settings: PrintSettings): void {
  saveMetaValue(PRINT_SETTINGS_STORAGE_KEY, settings);
}

export function resolveMarginMm(settings: PrintSettings): number {
  switch (settings.marginPreset) {
    case 'borderless':
      return 0;
    case 'narrow':
      return 5;
    case 'custom':
      return Math.max(0, Math.min(60, Number(settings.customMarginMm) || 0));
    case 'standard':
    default:
      return 10;
  }
}

export interface ResolvedSheetDimensions {
  widthMm: number;
  heightMm: number;
  widthIn: number;
  heightIn: number;
  widthPt: number;
  heightPt: number;
  pixelWidth: number;
  pixelHeight: number;
  renderScaleFactor: number;
  effectiveOrientation: 'portrait' | 'landscape';
  marginMm: number;
  bleedMm: number;
  paperLabel: string;
}

export function resolvePrintSheetDimensions(
  settings: PrintSettings,
  primaryDocWidth = 1000,
  primaryDocHeight = 1000,
  maxCanvasDim = 4200
): ResolvedSheetDimensions {
  const preset = PRINT_PAPER_PRESETS.find((p) => p.id === settings.paperId);
  const rawW = preset ? preset.widthMm : Math.max(30, Math.min(1500, Number(settings.customWidthMm) || 210));
  const rawH = preset ? preset.heightMm : Math.max(30, Math.min(1500, Number(settings.customHeightMm) || 297));

  const shortSide = Math.min(rawW, rawH);
  const longSide = Math.max(rawW, rawH);

  let effectiveOrientation: 'portrait' | 'landscape';
  if (settings.orientation === 'portrait') {
    effectiveOrientation = 'portrait';
  } else if (settings.orientation === 'landscape') {
    effectiveOrientation = 'landscape';
  } else {
    effectiveOrientation = primaryDocWidth > primaryDocHeight ? 'landscape' : 'portrait';
  }

  let widthMm = preset
    ? effectiveOrientation === 'landscape'
      ? longSide
      : shortSide
    : rawW;
  let heightMm = preset
    ? effectiveOrientation === 'landscape'
      ? shortSide
      : longSide
    : rawH;

  if (!preset && settings.orientation !== 'auto') {
    widthMm = effectiveOrientation === 'landscape' ? longSide : shortSide;
    heightMm = effectiveOrientation === 'landscape' ? shortSide : longSide;
  }

  const totalExtraMm = settings.bleedMm * 2;
  const fullMmW = widthMm + totalExtraMm;
  const fullMmH = heightMm + totalExtraMm;

  const widthIn = widthMm / MM_PER_INCH;
  const heightIn = heightMm / MM_PER_INCH;
  const widthPt = Number(((fullMmW / MM_PER_INCH) * PT_PER_INCH).toFixed(2));
  const heightPt = Number(((fullMmH / MM_PER_INCH) * PT_PER_INCH).toFixed(2));

  const idealPxW = Math.max(120, Math.round((fullMmW / MM_PER_INCH) * settings.dpi));
  const idealPxH = Math.max(120, Math.round((fullMmH / MM_PER_INCH) * settings.dpi));
  const renderScaleFactor = Math.min(1, maxCanvasDim / Math.max(idealPxW, idealPxH));
  const pixelWidth = Math.max(120, Math.round(idealPxW * renderScaleFactor));
  const pixelHeight = Math.max(120, Math.round(idealPxH * renderScaleFactor));

  return {
    widthMm,
    heightMm,
    widthIn,
    heightIn,
    widthPt,
    heightPt,
    pixelWidth,
    pixelHeight,
    renderScaleFactor,
    effectiveOrientation,
    marginMm: resolveMarginMm(settings),
    bleedMm: settings.bleedMm,
    paperLabel: preset ? preset.name : `Custom (${Math.round(widthMm)} × ${Math.round(heightMm)} mm)`,
  };
}

export function resolveGridDimensions(
  layoutMode: PrintLayoutMode,
  effectiveOrientation: 'portrait' | 'landscape',
  customRows = 2,
  customCols = 2
): { rows: number; cols: number } {
  switch (layoutMode) {
    case 'contact-2up':
      return effectiveOrientation === 'landscape' ? { rows: 1, cols: 2 } : { rows: 2, cols: 1 };
    case 'contact-4up':
      return { rows: 2, cols: 2 };
    case 'contact-6up':
      return effectiveOrientation === 'landscape' ? { rows: 2, cols: 3 } : { rows: 3, cols: 2 };
    case 'contact-9up':
      return { rows: 3, cols: 3 };
    case 'contact-custom':
      return {
        rows: Math.max(1, Math.min(8, Math.round(customRows))),
        cols: Math.max(1, Math.min(8, Math.round(customCols))),
      };
    case 'single':
    default:
      return { rows: 1, cols: 1 };
  }
}

export interface PrintCellPlacement {
  cellIndex: number;
  cellX: number;
  cellY: number;
  cellW: number;
  cellH: number;
  drawX: number;
  drawY: number;
  drawW: number;
  drawH: number;
  cropMode: 'contain' | 'cover';
  printedWidthIn: number;
  printedHeightIn: number;
}

export function computePrintLayoutCells(
  docs: Array<{ width: number; height: number }>,
  settings: PrintSettings,
  sheet: ResolvedSheetDimensions
): PrintCellPlacement[] {
  const { rows, cols } = resolveGridDimensions(
    settings.layoutMode,
    sheet.effectiveOrientation,
    settings.customRows,
    settings.customCols
  );
  const totalSlots = rows * cols;
  const pxPerMm = sheet.pixelWidth / (sheet.widthMm + sheet.bleedMm * 2);
  const bleedPx = sheet.bleedMm * pxPerMm;
  const marginPx = sheet.marginMm * pxPerMm;
  const footerReservePx = settings.includeCaption ? Math.max(18, Math.round(9 * pxPerMm)) : 0;
  const pressBarReservePx = settings.colorCalibrationBar ? Math.max(14, Math.round(7 * pxPerMm)) : 0;
  const gapPx = totalSlots > 1 ? Math.max(0, settings.cellGapMm) * pxPerMm : 0;

  const printableX = bleedPx + marginPx;
  const printableY = bleedPx + marginPx + pressBarReservePx;
  const printableW = Math.max(40, sheet.pixelWidth - bleedPx * 2 - marginPx * 2);
  const printableH = Math.max(40, sheet.pixelHeight - bleedPx * 2 - marginPx * 2 - footerReservePx - pressBarReservePx);

  const cellW = Math.max(20, (printableW - gapPx * (cols - 1)) / cols);
  const cellH = Math.max(20, (printableH - gapPx * (rows - 1)) / rows);

  const placements: PrintCellPlacement[] = [];
  for (let idx = 0; idx < totalSlots; idx++) {
    const row = Math.floor(idx / cols);
    const col = idx % cols;
    const cx = printableX + col * (cellW + gapPx);
    const cy = printableY + row * (cellH + gapPx);

    const doc = docs[idx % Math.max(1, docs.length)] ?? { width: 1000, height: 1000 };
    const docAspect = Math.max(1, doc.width) / Math.max(1, doc.height);
    const cellAspect = cellW / cellH;

    let drawW = cellW;
    let drawH = cellH;
    let cropMode: 'contain' | 'cover' = 'contain';

    if (settings.scaleMode === 'fill') {
      cropMode = 'cover';
      // Cover full bleed area if single + borderless
      const fillBaseX = totalSlots === 1 && settings.marginPreset === 'borderless' ? 0 : cx;
      const fillBaseY = totalSlots === 1 && settings.marginPreset === 'borderless' ? 0 : cy;
      const fillBaseW = totalSlots === 1 && settings.marginPreset === 'borderless' ? sheet.pixelWidth : cellW;
      const fillBaseH = totalSlots === 1 && settings.marginPreset === 'borderless' ? sheet.pixelHeight : cellH;
      const fillRatio = fillBaseW / fillBaseH;
      if (docAspect > fillRatio) {
        drawH = fillBaseH;
        drawW = fillBaseH * docAspect;
      } else {
        drawW = fillBaseW;
        drawH = fillBaseW / docAspect;
      }
      const drawX = fillBaseX + (fillBaseW - drawW) / 2;
      const drawY = fillBaseY + (fillBaseH - drawH) / 2;
      const printedWidthIn = fillBaseW / pxPerMm / MM_PER_INCH;
      const printedHeightIn = fillBaseH / pxPerMm / MM_PER_INCH;
      placements.push({
        cellIndex: idx,
        cellX: fillBaseX,
        cellY: fillBaseY,
        cellW: fillBaseW,
        cellH: fillBaseH,
        drawX,
        drawY,
        drawW,
        drawH,
        cropMode,
        printedWidthIn,
        printedHeightIn,
      });
      continue;
    }

    if (settings.scaleMode === 'actual') {
      const naturalInchesW = doc.width / settings.dpi;
      const naturalInchesH = doc.height / settings.dpi;
      drawW = naturalInchesW * MM_PER_INCH * pxPerMm;
      drawH = naturalInchesH * MM_PER_INCH * pxPerMm;
    } else if (settings.scaleMode === 'custom') {
      const pct = Math.max(0.2, Math.min(2.5, (settings.customScalePct || 100) / 100));
      if (docAspect > cellAspect) {
        drawW = cellW * pct;
        drawH = drawW / docAspect;
      } else {
        drawH = cellH * pct;
        drawW = drawH * docAspect;
      }
    } else {
      // 'fit'
      if (docAspect > cellAspect) {
        drawW = cellW;
        drawH = cellW / docAspect;
      } else {
        drawH = cellH;
        drawW = cellH * docAspect;
      }
    }

    const drawX = cx + (cellW - drawW) / 2;
    const drawY = cy + (cellH - drawH) / 2;
    const visibleW = Math.min(cellW, drawW);
    const visibleH = Math.min(cellH, drawH);

    placements.push({
      cellIndex: idx,
      cellX: cx,
      cellY: cy,
      cellW,
      cellH,
      drawX,
      drawY,
      drawW,
      drawH,
      cropMode,
      printedWidthIn: Math.max(0.1, visibleW / pxPerMm / MM_PER_INCH),
      printedHeightIn: Math.max(0.1, visibleH / pxPerMm / MM_PER_INCH),
    });
  }

  return placements;
}

export interface PrintQualityAssessment {
  effectivePpi: number;
  rating: 'optimal' | 'good' | 'low';
  label: string;
  recommendation: string;
  needsUpscale: boolean;
}

export function evaluatePrintQuality(
  srcWidthPx: number,
  srcHeightPx: number,
  printedWidthIn: number,
  printedHeightIn: number
): PrintQualityAssessment {
  const safeW = Math.max(1, srcWidthPx);
  const safeH = Math.max(1, srcHeightPx);
  const wIn = Math.max(0.1, printedWidthIn);
  const hIn = Math.max(0.1, printedHeightIn);

  const ppiX = safeW / wIn;
  const ppiY = safeH / hIn;
  const effectivePpi = Math.round(Math.min(ppiX, ppiY));

  if (effectivePpi >= 250) {
    return {
      effectivePpi,
      rating: 'optimal',
      label: `${effectivePpi} PPI · Press Optimal`,
      recommendation: 'Crisp photographic detail suited for gallery & commercial printing.',
      needsUpscale: false,
    };
  }
  if (effectivePpi >= 150) {
    return {
      effectivePpi,
      rating: 'good',
      label: `${effectivePpi} PPI · Standard Print`,
      recommendation: 'Good sharpness at normal viewing distance. Upscaling boosts fine detail.',
      needsUpscale: true,
    };
  }
  return {
    effectivePpi,
    rating: 'low',
    label: `${effectivePpi} PPI · Low Resolution`,
    recommendation: 'Source pixels are stretched for this print size. Enhance resolution before printing.',
    needsUpscale: true,
  };
}

function drawCropAndRegistrationMarks(
  ctx: CanvasRenderingContext2D,
  sheet: ResolvedSheetDimensions
): void {
  const pxPerMm = sheet.pixelWidth / (sheet.widthMm + sheet.bleedMm * 2);
  const bleedPx = sheet.bleedMm * pxPerMm;
  const x0 = bleedPx;
  const y0 = bleedPx;
  const x1 = sheet.pixelWidth - bleedPx;
  const y1 = sheet.pixelHeight - bleedPx;
  const markLen = Math.max(10, Math.round(4.5 * pxPerMm));
  const gap = Math.max(3, Math.round(1.4 * pxPerMm));

  ctx.save();
  ctx.strokeStyle = '#18181b';
  ctx.lineWidth = Math.max(1, sheet.pixelWidth * 0.00055);
  ctx.beginPath();

  // Corner trim marks
  ctx.moveTo(x0, y0 + gap);
  ctx.lineTo(x0, y0 + gap + markLen);
  ctx.moveTo(x0 + gap, y0);
  ctx.lineTo(x0 + gap + markLen, y0);

  ctx.moveTo(x1, y0 + gap);
  ctx.lineTo(x1, y0 + gap + markLen);
  ctx.moveTo(x1 - gap, y0);
  ctx.lineTo(x1 - gap - markLen, y0);

  ctx.moveTo(x0, y1 - gap);
  ctx.lineTo(x0, y1 - gap - markLen);
  ctx.moveTo(x0 + gap, y1);
  ctx.lineTo(x0 + gap + markLen, y1);

  ctx.moveTo(x1, y1 - gap);
  ctx.lineTo(x1, y1 - gap - markLen);
  ctx.moveTo(x1 - gap, y1);
  ctx.lineTo(x1 - gap - markLen, y1);
  ctx.stroke();
  ctx.restore();
}

function drawRegistrationTargets(
  ctx: CanvasRenderingContext2D,
  sheet: ResolvedSheetDimensions
): void {
  const pxPerMm = sheet.pixelWidth / (sheet.widthMm + sheet.bleedMm * 2);
  const r = Math.max(5, Math.round(2 * pxPerMm));
  const points = [
    { x: sheet.pixelWidth / 2, y: r + 6 },
    { x: sheet.pixelWidth / 2, y: sheet.pixelHeight - r - 6 },
    { x: r + 6, y: sheet.pixelHeight / 2 },
    { x: sheet.pixelWidth - r - 6, y: sheet.pixelHeight / 2 },
  ];

  ctx.save();
  ctx.strokeStyle = '#18181b';
  ctx.lineWidth = Math.max(1, sheet.pixelWidth * 0.0005);
  for (const pt of points) {
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, r, 0, Math.PI * 2);
    ctx.moveTo(pt.x - r * 1.4, pt.y);
    ctx.lineTo(pt.x + r * 1.4, pt.y);
    ctx.moveTo(pt.x, pt.y - r * 1.4);
    ctx.lineTo(pt.x, pt.y + r * 1.4);
    ctx.stroke();
  }
  ctx.restore();
}

function drawColorCalibrationBar(
  ctx: CanvasRenderingContext2D,
  sheet: ResolvedSheetDimensions
): void {
  const pxPerMm = sheet.pixelWidth / (sheet.widthMm + sheet.bleedMm * 2);
  const bleedPx = sheet.bleedMm * pxPerMm;
  const marginPx = sheet.marginMm * pxPerMm;
  const swatches = [
    '#00a8e8', '#ec008c', '#fff200', '#18181b',
    '#ef4444', '#22c55e', '#3b82f6', '#a1a1aa', '#e4e4e7', '#ffffff',
  ];
  const barH = Math.max(8, Math.round(4 * pxPerMm));
  const swW = barH * 1.5;
  const startX = bleedPx + marginPx;
  const startY = bleedPx + Math.max(4, marginPx * 0.45);

  ctx.save();
  swatches.forEach((hex, idx) => {
    ctx.fillStyle = hex;
    ctx.fillRect(startX + idx * swW, startY, swW, barH);
    ctx.strokeStyle = '#52525b';
    ctx.lineWidth = 0.6;
    ctx.strokeRect(startX + idx * swW, startY, swW, barH);
  });
  ctx.restore();
}

function applyGrayscaleToCanvas(canvas: HTMLCanvasElement): void {
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return;
  const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const d = imgData.data;
  for (let i = 0; i < d.length; i += 4) {
    const lum = Math.round(0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]);
    d[i] = lum;
    d[i + 1] = lum;
    d[i + 2] = lum;
  }
  ctx.putImageData(imgData, 0, 0);
}

/**
 * Composites 1 or multiple edited PhotoDocuments onto an exact physical-dimension Print Sheet Canvas.
 */
export async function renderPrintSheetCanvas(params: {
  docs: PhotoDocument[];
  allPresets: PresetDefinition[];
  settings: PrintSettings;
  previewMaxDim?: number;
}): Promise<{
  canvas: HTMLCanvasElement;
  sheet: ResolvedSheetDimensions;
  cells: PrintCellPlacement[];
}> {
  const { docs, allPresets, settings, previewMaxDim = 3600 } = params;
  const primary = docs[0];
  const sheet = resolvePrintSheetDimensions(
    settings,
    primary?.width ?? 1000,
    primary?.height ?? 1000,
    previewMaxDim
  );

  const sheetCanvas = document.createElement('canvas');
  sheetCanvas.width = sheet.pixelWidth;
  sheetCanvas.height = sheet.pixelHeight;
  const ctx = sheetCanvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    return {
      canvas: sheetCanvas,
      sheet,
      cells: computePrintLayoutCells(docs, settings, sheet),
    };
  }

  ctx.fillStyle = settings.backgroundHex || '#ffffff';
  ctx.fillRect(0, 0, sheet.pixelWidth, sheet.pixelHeight);

  // Render each unique document once cleanly
  const renderedByDocId = new Map<string, HTMLCanvasElement>();
  for (const doc of docs) {
    if (renderedByDocId.has(doc.id)) continue;
    const c = document.createElement('canvas');
    const activePreset = doc.activePresetId
      ? allPresets.find((p) => p.id === doc.activePresetId) ?? null
      : null;
    await renderDocumentToCanvas(c, {
      originalDataUrl: doc.originalDataUrl,
      width: doc.width,
      height: doc.height,
      activePreset,
      presetIntensity: doc.presetIntensity,
      manualAdjustments: doc.manualAdjustments,
      layers: doc.layers,
      crop: doc.crop,
      transform: doc.transform,
      maxPreviewDim: previewMaxDim,
      applyEdits: true,
    });

    if (settings.outputSharpen && c.width >= 3 && c.height >= 3) {
      const amount =
        settings.mediaFinish === 'matte'
          ? 0.42
          : settings.mediaFinish === 'fine-art'
            ? 0.36
            : 0.24;
      const cCtx = c.getContext('2d', { willReadFrequently: true });
      if (cCtx) {
        const imgData = cCtx.getImageData(0, 0, c.width, c.height);
        const sharp = await applyOutputSharpenAsync(imgData.data, c.width, c.height, amount);
        cCtx.putImageData(new ImageData(new Uint8ClampedArray(sharp), c.width, c.height), 0, 0);
      }
    }

    if (settings.iccProfile === 'grayscale') {
      applyGrayscaleToCanvas(c);
    } else if (settings.iccProfile !== 'srgb') {
      const cCtx = c.getContext('2d', { willReadFrequently: true });
      if (cCtx) {
        const imgData = cCtx.getImageData(0, 0, c.width, c.height);
        applyIccColorProfileToPixels(imgData.data, settings.iccProfile);
        cCtx.putImageData(imgData, 0, 0);
      }
    }

    renderedByDocId.set(doc.id, c);
  }

  const cells = computePrintLayoutCells(docs, settings, sheet);
  const pxPerMm = sheet.pixelWidth / (sheet.widthMm + sheet.bleedMm * 2);

  for (const cell of cells) {
    const doc = docs[cell.cellIndex % Math.max(1, docs.length)];
    const srcCanvas = doc ? renderedByDocId.get(doc.id) : undefined;
    if (!srcCanvas) continue;

    ctx.save();
    ctx.beginPath();
    ctx.rect(cell.cellX, cell.cellY, cell.cellW, cell.cellH);
    ctx.clip();
    ctx.drawImage(srcCanvas, cell.drawX, cell.drawY, cell.drawW, cell.drawH);
    ctx.restore();
  }

  if (settings.colorCalibrationBar) {
    drawColorCalibrationBar(ctx, sheet);
  }
  if (settings.cropMarks) {
    drawCropAndRegistrationMarks(ctx, sheet);
  }
  if (settings.registrationMarks) {
    drawRegistrationTargets(ctx, sheet);
  }

  if (settings.includeCaption && primary) {
    const bleedPx = sheet.bleedMm * pxPerMm;
    const marginPx = sheet.marginMm * pxPerMm;
    const fontSize = Math.max(10, Math.round(3.1 * pxPerMm));
    const exif = primary.exif;
    const exifText =
      settings.captionIncludeExif && exif
        ? [exif.cameraMakeModel, exif.focalLength, exif.aperture, exif.iso]
            .filter(Boolean)
            .join(' · ')
        : '';
    const line = [
      docs.length > 1 ? `Contact Sheet (${docs.length} photos)` : primary.name,
      `${sheet.paperLabel}`,
      `${settings.dpi} DPI`,
      settings.iccProfile.toUpperCase(),
      exifText,
    ]
      .filter(Boolean)
      .join('  |  ');

    ctx.save();
    ctx.fillStyle = '#3f3f46';
    ctx.font = `500 ${fontSize}px "JetBrains Mono", monospace`;
    ctx.textBaseline = 'bottom';
    ctx.fillText(line, bleedPx + Math.max(6, marginPx), sheet.pixelHeight - bleedPx - Math.max(4, marginPx * 0.45));
    ctx.restore();
  }

  return { canvas: sheetCanvas, sheet, cells };
}

/**
 * Generates an exact physical-dimension PDF 1.4 Blob with accurate MediaBox points (1pt = 1/72 in)
 * and optional multi-page copies sharing a single embedded JPEG XObject stream.
 */
export async function exportPrintSheetPdfBlob(
  canvas: HTMLCanvasElement,
  widthPt: number,
  heightPt: number,
  copies = 1,
  quality = 0.94
): Promise<Blob> {
  const jpegBlob: Blob = await new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('PDF JPEG encode failed'))), 'image/jpeg', quality)
  );
  const jpegBytes = new Uint8Array(await jpegBlob.arrayBuffer());
  const w = canvas.width;
  const h = canvas.height;
  const pw = Math.max(36, Number(widthPt.toFixed(2)));
  const ph = Math.max(36, Number(heightPt.toFixed(2)));
  const pageCount = Math.max(1, Math.min(50, Math.round(copies)));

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

  // Object numbering:
  // 1: Catalog
  // 2: Pages
  // 3: Shared Image XObject (/Im0)
  // 4: Shared Page Content Stream
  // 5..(4 + pageCount): Page objects
  const kidsRefs = Array.from({ length: pageCount }, (_, i) => `${5 + i} 0 R`).join(' ');

  pushStr('%PDF-1.4\n');
  offsets.push(cursor);
  pushStr('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');

  offsets.push(cursor);
  pushStr(`2 0 obj\n<< /Type /Pages /Kids [${kidsRefs}] /Count ${pageCount} >>\nendobj\n`);

  offsets.push(cursor);
  pushStr(
    `3 0 obj\n<< /Type /XObject /Subtype /Image /Width ${w} /Height ${h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpegBytes.length} >>\nstream\n`
  );
  pushBytes(jpegBytes);
  pushStr('\nendstream\nendobj\n');

  const contentStream = `q\n${pw} 0 0 ${ph} 0 0 cm\n/Im0 Do\nQ\n`;
  offsets.push(cursor);
  pushStr(`4 0 obj\n<< /Length ${contentStream.length} >>\nstream\n${contentStream}endstream\nendobj\n`);

  for (let p = 0; p < pageCount; p++) {
    const objId = 5 + p;
    offsets.push(cursor);
    pushStr(
      `${objId} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pw} ${ph}] /Resources << /XObject << /Im0 3 0 R >> >> /Contents 4 0 R >>\nendobj\n`
    );
  }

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

/**
 * Dispatches the composed print sheet to the OS/Device System Print Dialog
 * (Windows/macOS/Linux desktop browsers, Tauri WebView, Mobile AirPrint / Android Mopria)
 * without using window.open or popups.
 */
export async function dispatchSystemPrint(params: {
  sheetDataUrl: string;
  widthMm: number;
  heightMm: number;
  copies?: number;
  title?: string;
}): Promise<void> {
  if (typeof document === 'undefined' || typeof window === 'undefined') {
    throw new Error('Printing requires a browser or desktop/mobile WebView context.');
  }

  const copies = Math.max(1, Math.min(20, Math.round(params.copies ?? 1)));
  const wMm = Number(params.widthMm.toFixed(2));
  const hMm = Number(params.heightMm.toFixed(2));

  // Inject temporary dynamic @page sizing & printable overlay container
  const existingStyle = document.getElementById('photomaster-print-page-style');
  existingStyle?.remove();
  const existingRoot = document.getElementById('photomaster-print-sheet');
  existingRoot?.remove();

  const styleEl = document.createElement('style');
  styleEl.id = 'photomaster-print-page-style';
  styleEl.textContent = `
    @media print {
      @page {
        size: ${wMm}mm ${hMm}mm;
        margin: 0;
      }
      html, body {
        margin: 0 !important;
        padding: 0 !important;
        background: #ffffff !important;
      }
      body > *:not(#photomaster-print-sheet) {
        display: none !important;
      }
      #photomaster-print-sheet {
        display: block !important;
        position: static !important;
        width: ${wMm}mm !important;
      }
      #photomaster-print-sheet .pm-print-page {
        width: ${wMm}mm;
        height: ${hMm}mm;
        page-break-after: always;
        break-after: page;
        display: flex;
        align-items: center;
        justify-content: center;
        overflow: hidden;
      }
      #photomaster-print-sheet .pm-print-page:last-child {
        page-break-after: auto;
        break-after: auto;
      }
      #photomaster-print-sheet img {
        width: 100%;
        height: 100%;
        object-fit: contain;
        display: block;
      }
    }
  `;

  const container = document.createElement('div');
  container.id = 'photomaster-print-sheet';
  container.setAttribute('aria-hidden', 'true');
  container.style.display = 'none';

  for (let i = 0; i < copies; i++) {
    const page = document.createElement('div');
    page.className = 'pm-print-page';
    const img = document.createElement('img');
    img.src = params.sheetDataUrl;
    img.alt = params.title ?? 'PHOTO MASTER Print Sheet';
    page.appendChild(img);
    container.appendChild(page);
  }

  document.head.appendChild(styleEl);
  document.body.appendChild(container);

  const cleanup = () => {
    window.removeEventListener('afterprint', cleanup);
    styleEl.remove();
    container.remove();
  };

  window.addEventListener('afterprint', cleanup, { once: true });

  await new Promise<void>((resolve) => {
    requestAnimationFrame(() => {
      try {
        if (typeof window.print === 'function') {
          window.print();
        }
      } finally {
        // Fallback cleanup if browser doesn't fire afterprint (or in headless test runners)
        window.setTimeout(() => {
          cleanup();
          resolve();
        }, 250);
      }
    });
  });
}
