import { DocumentUnit } from '../types/editor';

export const MIN_DOCUMENT_DIM = 16;
export const MAX_DOCUMENT_DIM = 20000;
export const MAX_BLANK_RASTER_DIM = 2048;
export const MAX_SAFE_RASTER_DIM = 8192;
export const DEFAULT_DOCUMENT_DPI = 300;

const MM_PER_INCH = 25.4;
const CM_PER_INCH = 2.54;
const PT_PER_INCH = 72;

export type UniversalPaperCategory = 'iso-a' | 'iso-b' | 'ansi' | 'photo' | 'digital';

export interface UniversalDocumentPreset {
  id: string;
  label: string;
  category: UniversalPaperCategory;
  /** Physical width when defined in real-world unit, or pixel width when unit === 'px' */
  width: number;
  height: number;
  unit: DocumentUnit;
  defaultDpi: number;
  subtitle: string;
}

export const UNIVERSAL_DOCUMENT_PRESETS: UniversalDocumentPreset[] = [
  // ISO 216 A-Series
  { id: 'iso-a0', label: 'A0', category: 'iso-a', width: 841, height: 1189, unit: 'mm', defaultDpi: 300, subtitle: 'ISO 841 × 1189 mm' },
  { id: 'iso-a1', label: 'A1', category: 'iso-a', width: 594, height: 841, unit: 'mm', defaultDpi: 300, subtitle: 'ISO 594 × 841 mm' },
  { id: 'iso-a2', label: 'A2', category: 'iso-a', width: 420, height: 594, unit: 'mm', defaultDpi: 300, subtitle: 'ISO 420 × 594 mm' },
  { id: 'iso-a3', label: 'A3', category: 'iso-a', width: 297, height: 420, unit: 'mm', defaultDpi: 300, subtitle: 'ISO 297 × 420 mm' },
  { id: 'iso-a4', label: 'A4', category: 'iso-a', width: 210, height: 297, unit: 'mm', defaultDpi: 300, subtitle: 'ISO 210 × 297 mm' },
  { id: 'iso-a5', label: 'A5', category: 'iso-a', width: 148, height: 210, unit: 'mm', defaultDpi: 300, subtitle: 'ISO 148 × 210 mm' },
  { id: 'iso-a6', label: 'A6', category: 'iso-a', width: 105, height: 148, unit: 'mm', defaultDpi: 300, subtitle: 'ISO 105 × 148 mm' },

  // ISO 216 B-Series
  { id: 'iso-b0', label: 'B0', category: 'iso-b', width: 1000, height: 1414, unit: 'mm', defaultDpi: 300, subtitle: 'ISO 1000 × 1414 mm' },
  { id: 'iso-b1', label: 'B1', category: 'iso-b', width: 707, height: 1000, unit: 'mm', defaultDpi: 300, subtitle: 'ISO 707 × 1000 mm' },
  { id: 'iso-b2', label: 'B2', category: 'iso-b', width: 500, height: 707, unit: 'mm', defaultDpi: 300, subtitle: 'ISO 500 × 707 mm' },
  { id: 'iso-b3', label: 'B3', category: 'iso-b', width: 353, height: 500, unit: 'mm', defaultDpi: 300, subtitle: 'ISO 353 × 500 mm' },
  { id: 'iso-b4', label: 'B4', category: 'iso-b', width: 250, height: 353, unit: 'mm', defaultDpi: 300, subtitle: 'ISO 250 × 353 mm' },
  { id: 'iso-b5', label: 'B5', category: 'iso-b', width: 176, height: 250, unit: 'mm', defaultDpi: 300, subtitle: 'ISO 176 × 250 mm' },

  // North American / ANSI
  { id: 'ansi-letter', label: 'US Letter', category: 'ansi', width: 8.5, height: 11, unit: 'in', defaultDpi: 300, subtitle: '8.5 × 11 in' },
  { id: 'ansi-legal', label: 'US Legal', category: 'ansi', width: 8.5, height: 14, unit: 'in', defaultDpi: 300, subtitle: '8.5 × 14 in' },
  { id: 'ansi-tabloid', label: 'Tabloid / ANSI B', category: 'ansi', width: 11, height: 17, unit: 'in', defaultDpi: 300, subtitle: '11 × 17 in' },
  { id: 'ansi-c', label: 'ANSI C', category: 'ansi', width: 17, height: 22, unit: 'in', defaultDpi: 300, subtitle: '17 × 22 in' },
  { id: 'ansi-d', label: 'ANSI D', category: 'ansi', width: 22, height: 34, unit: 'in', defaultDpi: 300, subtitle: '22 × 34 in' },
  { id: 'ansi-e', label: 'ANSI E', category: 'ansi', width: 34, height: 44, unit: 'in', defaultDpi: 300, subtitle: '34 × 44 in' },

  // Photo Lab Print Standards
  { id: 'photo-4x6', label: '4 × 6 Photo', category: 'photo', width: 4, height: 6, unit: 'in', defaultDpi: 300, subtitle: '4 × 6 in' },
  { id: 'photo-5x7', label: '5 × 7 Photo', category: 'photo', width: 5, height: 7, unit: 'in', defaultDpi: 300, subtitle: '5 × 7 in' },
  { id: 'photo-8x10', label: '8 × 10 Studio', category: 'photo', width: 8, height: 10, unit: 'in', defaultDpi: 300, subtitle: '8 × 10 in' },
  { id: 'photo-12x18', label: '12 × 18 Poster', category: 'photo', width: 12, height: 18, unit: 'in', defaultDpi: 300, subtitle: '12 × 18 in' },

  // Digital & Ultra-High Resolution
  { id: 'dig-square', label: 'Square 1080', category: 'digital', width: 1080, height: 1080, unit: 'px', defaultDpi: 72, subtitle: '1080 × 1080 px' },
  { id: 'dig-1080p', label: 'Full HD 1080p', category: 'digital', width: 1920, height: 1080, unit: 'px', defaultDpi: 72, subtitle: '1920 × 1080 px' },
  { id: 'dig-4k', label: '4K UHD', category: 'digital', width: 3840, height: 2160, unit: 'px', defaultDpi: 96, subtitle: '3840 × 2160 px' },
  { id: 'dig-8k', label: '8K UHD', category: 'digital', width: 7680, height: 4320, unit: 'px', defaultDpi: 150, subtitle: '7680 × 4320 px' },
  { id: 'dig-16k', label: '16K Cinema', category: 'digital', width: 15360, height: 8640, unit: 'px', defaultDpi: 300, subtitle: '15360 × 8640 px' },
  { id: 'dig-20k', label: '20K Ultra Master', category: 'digital', width: 20000, height: 20000, unit: 'px', defaultDpi: 300, subtitle: '20000 × 20000 px · 400MP' },
];

export function clampDpi(dpi: number): number {
  const clean = Number(dpi);
  if (!Number.isFinite(clean) || clean <= 0) return DEFAULT_DOCUMENT_DPI;
  return Math.max(36, Math.min(2400, Math.round(clean)));
}

export function unitToPixels(value: number, unit: DocumentUnit, dpi = DEFAULT_DOCUMENT_DPI): number {
  const safeVal = Number.isFinite(value) ? Math.max(0, value) : 0;
  const safeDpi = clampDpi(dpi);
  let px: number;
  switch (unit) {
    case 'px':
      px = safeVal;
      break;
    case 'in':
      px = safeVal * safeDpi;
      break;
    case 'pt':
      px = (safeVal / PT_PER_INCH) * safeDpi;
      break;
    case 'mm':
      px = (safeVal / MM_PER_INCH) * safeDpi;
      break;
    case 'cm':
      px = (safeVal / CM_PER_INCH) * safeDpi;
      break;
    default:
      px = safeVal;
  }
  return Math.max(MIN_DOCUMENT_DIM, Math.min(MAX_DOCUMENT_DIM, Math.round(px)));
}

export function pixelsToUnit(px: number, unit: DocumentUnit, dpi = DEFAULT_DOCUMENT_DPI): number {
  const safePx = Number.isFinite(px) ? Math.max(0, px) : 0;
  const safeDpi = clampDpi(dpi);
  switch (unit) {
    case 'px':
      return Math.round(safePx);
    case 'in':
      return Number((safePx / safeDpi).toFixed(3));
    case 'pt':
      return Number(((safePx / safeDpi) * PT_PER_INCH).toFixed(2));
    case 'mm':
      return Number(((safePx / safeDpi) * MM_PER_INCH).toFixed(2));
    case 'cm':
      return Number(((safePx / safeDpi) * CM_PER_INCH).toFixed(2));
    default:
      return Math.round(safePx);
  }
}

export function convertLengthUnit(
  value: number,
  fromUnit: DocumentUnit,
  toUnit: DocumentUnit,
  dpi = DEFAULT_DOCUMENT_DPI
): number {
  if (fromUnit === toUnit) return value;
  const safeVal = Number.isFinite(value) ? Math.max(0, value) : 0;
  const safeDpi = clampDpi(dpi);
  // Convert without integer pixel clamping so physical unit switches remain exact
  let inches = 0;
  switch (fromUnit) {
    case 'px':
      inches = safeVal / safeDpi;
      break;
    case 'in':
      inches = safeVal;
      break;
    case 'pt':
      inches = safeVal / PT_PER_INCH;
      break;
    case 'mm':
      inches = safeVal / MM_PER_INCH;
      break;
    case 'cm':
      inches = safeVal / CM_PER_INCH;
      break;
  }
  switch (toUnit) {
    case 'px':
      return Math.max(MIN_DOCUMENT_DIM, Math.min(MAX_DOCUMENT_DIM, Math.round(inches * safeDpi)));
    case 'in':
      return Number(inches.toFixed(3));
    case 'pt':
      return Number((inches * PT_PER_INCH).toFixed(2));
    case 'mm':
      return Number((inches * MM_PER_INCH).toFixed(2));
    case 'cm':
      return Number((inches * CM_PER_INCH).toFixed(2));
  }
}

export function maxValueForUnit(unit: DocumentUnit, dpi = DEFAULT_DOCUMENT_DPI): number {
  return pixelsToUnit(MAX_DOCUMENT_DIM, unit, dpi);
}

export function minValueForUnit(unit: DocumentUnit, dpi = DEFAULT_DOCUMENT_DPI): number {
  switch (unit) {
    case 'px':
      return MIN_DOCUMENT_DIM;
    case 'pt':
      return 1;
    case 'mm':
      return 1;
    case 'cm':
      return 0.1;
    case 'in':
      return 0.05;
  }
}

export function formatUnitValue(px: number, unit: DocumentUnit, dpi = DEFAULT_DOCUMENT_DPI): string {
  const v = pixelsToUnit(px, unit, dpi);
  switch (unit) {
    case 'px':
      return `${Math.round(v)} px`;
    case 'pt':
      return `${Math.round(v * 10) / 10} pt`;
    case 'mm':
      return `${Math.round(v * 10) / 10} mm`;
    case 'cm':
      return `${Math.round(v * 100) / 100} cm`;
    case 'in':
      return `${Math.round(v * 100) / 100} in`;
  }
}

export function clampBlankBackingDimensions(
  logicalWidth: number,
  logicalHeight: number,
  maxBackingDim = MAX_BLANK_RASTER_DIM
): { width: number; height: number } {
  const cleanW = Math.max(MIN_DOCUMENT_DIM, Math.min(MAX_DOCUMENT_DIM, Math.round(logicalWidth)));
  const cleanH = Math.max(MIN_DOCUMENT_DIM, Math.min(MAX_DOCUMENT_DIM, Math.round(logicalHeight)));
  const maxSide = Math.max(cleanW, cleanH);
  if (maxSide <= maxBackingDim) {
    return { width: cleanW, height: cleanH };
  }
  const scale = maxBackingDim / maxSide;
  return {
    width: Math.max(16, Math.round(cleanW * scale)),
    height: Math.max(16, Math.round(cleanH * scale)),
  };
}
