import { DocumentUnit } from '../types/editor';
import { clampDpi, DEFAULT_DOCUMENT_DPI } from './documentUnits';

const MM_PER_INCH = 25.4;
const CM_PER_INCH = 2.54;
const PT_PER_INCH = 72;

export const RULER_UNIT_CYCLE: DocumentUnit[] = ['px', 'pt', 'mm', 'cm', 'in'];

export const RULER_UNIT_LABELS: Record<DocumentUnit, string> = {
  px: 'Pixels (px)',
  pt: 'Points (pt)',
  mm: 'Millimeters (mm)',
  cm: 'Centimeters (cm)',
  in: 'Inches (in)',
};

export interface RulerTick {
  /** Coordinate in document pixel space (0..docLength) */
  docPx: number;
  /** Screen pixel offset relative to the ruler element start */
  screenPos: number;
  /** Value expressed in the active measurement unit relative to origin */
  value: number;
  /** Major labeled tick, mid tick, or minor subdivision */
  level: 'major' | 'mid' | 'minor';
  label?: string;
}

export interface RulerStepConfig {
  majorStep: number;
  subdivisions: number;
  midIndex: number | null;
  decimals: number;
}

export interface RulerOrigin {
  x: number; // normalized 0..1 of document width
  y: number; // normalized 0..1 of document height
}

/** Signed conversion from document pixels to any measurement unit. */
export function signedPixelsToUnit(
  px: number,
  unit: DocumentUnit,
  dpi = DEFAULT_DOCUMENT_DPI
): number {
  const safeDpi = clampDpi(dpi);
  switch (unit) {
    case 'px':
      return px;
    case 'in':
      return px / safeDpi;
    case 'pt':
      return (px / safeDpi) * PT_PER_INCH;
    case 'mm':
      return (px / safeDpi) * MM_PER_INCH;
    case 'cm':
      return (px / safeDpi) * CM_PER_INCH;
    default:
      return px;
  }
}

/** Signed conversion from any measurement unit back to document pixels. */
export function signedUnitToPixels(
  value: number,
  unit: DocumentUnit,
  dpi = DEFAULT_DOCUMENT_DPI
): number {
  const safeDpi = clampDpi(dpi);
  switch (unit) {
    case 'px':
      return value;
    case 'in':
      return value * safeDpi;
    case 'pt':
      return (value / PT_PER_INCH) * safeDpi;
    case 'mm':
      return (value / MM_PER_INCH) * safeDpi;
    case 'cm':
      return (value / CM_PER_INCH) * safeDpi;
    default:
      return value;
  }
}

/** Number of document pixels corresponding to 1 unit. */
export function pixelsPerUnit(unit: DocumentUnit, dpi = DEFAULT_DOCUMENT_DPI): number {
  const safeDpi = clampDpi(dpi);
  switch (unit) {
    case 'px':
      return 1;
    case 'in':
      return safeDpi;
    case 'pt':
      return safeDpi / PT_PER_INCH;
    case 'mm':
      return safeDpi / MM_PER_INCH;
    case 'cm':
      return safeDpi / CM_PER_INCH;
    default:
      return 1;
  }
}

const STANDARD_STEPS_METRIC = [
  0.05, 0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000, 2500, 5000, 10000, 20000,
];

const STANDARD_STEPS_INCHES = [
  0.0625, 0.125, 0.25, 0.5, 1, 2, 4, 5, 10, 20, 50, 100,
];

/**
 * Computes a clean major interval and subdivision count so major tick labels
 * remain readable (at least `minMajorGapPx` screen pixels apart) at any zoom.
 */
export function pickRulerStep(
  screenPxPerDocPx: number,
  unit: DocumentUnit,
  dpi = DEFAULT_DOCUMENT_DPI,
  minMajorGapPx = 56
): RulerStepConfig {
  const safeScale = Math.max(1e-4, screenPxPerDocPx);
  const pxPerU = pixelsPerUnit(unit, dpi);
  const screenPxPerUnit = safeScale * pxPerU;
  const minUnits = minMajorGapPx / Math.max(1e-4, screenPxPerUnit);

  const candidates = unit === 'in' ? STANDARD_STEPS_INCHES : STANDARD_STEPS_METRIC;
  let majorStep = candidates[candidates.length - 1];
  for (const step of candidates) {
    if (step >= minUnits) {
      majorStep = step;
      break;
    }
  }

  let subdivisions = 10;
  let midIndex: number | null = 5;

  if (unit === 'in') {
    subdivisions = majorStep <= 0.25 ? 4 : 8;
    midIndex = subdivisions / 2;
  } else if (majorStep === 1 && unit === 'px') {
    subdivisions = 1;
    midIndex = null;
  } else if (majorStep === 2) {
    subdivisions = 2;
    midIndex = 1;
  } else if (majorStep === 5 || majorStep === 50 || majorStep === 500 || majorStep === 5000) {
    subdivisions = 5;
    midIndex = null;
  } else if (majorStep === 25 || majorStep === 250 || majorStep === 2500) {
    subdivisions = 5;
    midIndex = null;
  } else if (majorStep === 20 || majorStep === 200 || majorStep === 2000 || majorStep === 0.2) {
    subdivisions = 4;
    midIndex = 2;
  } else {
    subdivisions = 10;
    midIndex = 5;
  }

  // Collapse sub-ticks when they would crowd under 4px apart
  while (subdivisions > 1 && (majorStep * screenPxPerUnit) / subdivisions < 4.5) {
    if (subdivisions === 10) {
      subdivisions = 5;
      midIndex = null;
    } else if (subdivisions === 8) {
      subdivisions = 4;
      midIndex = 2;
    } else if (subdivisions % 2 === 0) {
      subdivisions = subdivisions / 2;
      midIndex = subdivisions % 2 === 0 && subdivisions >= 4 ? subdivisions / 2 : null;
    } else {
      subdivisions = 1;
      midIndex = null;
    }
  }

  const decimals =
    majorStep >= 1 ? 0 : majorStep >= 0.1 ? 1 : majorStep >= 0.01 ? 2 : 3;

  return { majorStep, subdivisions, midIndex, decimals };
}

/** Clean label for ruler major ticks (strips trailing zeroes, normalizes -0). */
export function formatRulerTickLabel(value: number, decimals: number): string {
  const rounded = decimals === 0 ? Math.round(value) : Number(value.toFixed(decimals));
  const clean = Math.abs(rounded) < 1e-6 ? 0 : rounded;
  return decimals === 0 ? String(Math.round(clean)) : clean.toFixed(decimals).replace(/\.?0+$/, '');
}

/** Human-friendly coordinate readout with unit suffix (supports negative values). */
export function formatRulerCoord(
  pxRelativeToOrigin: number,
  unit: DocumentUnit,
  dpi = DEFAULT_DOCUMENT_DPI
): string {
  const val = signedPixelsToUnit(pxRelativeToOrigin, unit, dpi);
  const clean = Math.abs(val) < 1e-4 ? 0 : val;
  switch (unit) {
    case 'px':
      return `${Math.round(clean)} px`;
    case 'pt':
      return `${clean.toFixed(1).replace(/\.0$/, '')} pt`;
    case 'mm':
      return `${clean.toFixed(1).replace(/\.0$/, '')} mm`;
    case 'cm':
      return `${clean.toFixed(2).replace(/\.?0+$/, '')} cm`;
    case 'in':
      return `${clean.toFixed(2).replace(/\.?0+$/, '')} in`;
  }
}

export interface ComputeRulerTicksOptions {
  /** Length of the ruler track in screen pixels */
  rulerLengthPx: number;
  /** Screen pixel coordinate of document pixel 0 relative to the ruler start */
  canvasStartScreenPx: number;
  /** Screen pixels occupied by the full document along this axis */
  canvasLengthScreenPx: number;
  /** Full document dimension in document pixels along this axis */
  docLengthPx: number;
  /** Ruler origin in normalized document coords (0..1) */
  originNorm: number;
  unit: DocumentUnit;
  dpi?: number;
  minMajorGapPx?: number;
}

/** Generates visible major/mid/minor tick marks covering the entire ruler track. */
export function computeRulerTicks(opts: ComputeRulerTicksOptions): {
  ticks: RulerTick[];
  step: RulerStepConfig;
} {
  const {
    rulerLengthPx,
    canvasStartScreenPx,
    canvasLengthScreenPx,
    docLengthPx,
    originNorm,
    unit,
    dpi = DEFAULT_DOCUMENT_DPI,
    minMajorGapPx = 56,
  } = opts;

  if (rulerLengthPx <= 0 || canvasLengthScreenPx <= 0 || docLengthPx <= 0) {
    return {
      ticks: [],
      step: { majorStep: 100, subdivisions: 5, midIndex: null, decimals: 0 },
    };
  }

  const screenPxPerDocPx = canvasLengthScreenPx / docLengthPx;
  const step = pickRulerStep(screenPxPerDocPx, unit, dpi, minMajorGapPx);
  const pxPerU = pixelsPerUnit(unit, dpi);
  const originDocPx = originNorm * docLengthPx;

  // Visible document pixel range along the ruler track
  const minDocPx = (0 - canvasStartScreenPx) / screenPxPerDocPx;
  const maxDocPx = (rulerLengthPx - canvasStartScreenPx) / screenPxPerDocPx;

  const minUnitVal = (minDocPx - originDocPx) / pxPerU;
  const maxUnitVal = (maxDocPx - originDocPx) / pxPerU;

  const minorStep = step.majorStep / step.subdivisions;
  const firstIdx = Math.floor(minUnitVal / step.majorStep) - 1;
  const lastIdx = Math.ceil(maxUnitVal / step.majorStep) + 1;

  const ticks: RulerTick[] = [];
  // Guard against pathological range explosions
  const maxMajorCount = 120;
  const clampedLast = Math.min(lastIdx, firstIdx + maxMajorCount);

  for (let m = firstIdx; m <= clampedLast; m++) {
    const majorVal = m * step.majorStep;
    for (let s = 0; s < step.subdivisions; s++) {
      const val = majorVal + s * minorStep;
      const docPx = originDocPx + val * pxPerU;
      const screenPos = canvasStartScreenPx + docPx * screenPxPerDocPx;
      if (screenPos < -2 || screenPos > rulerLengthPx + 2) continue;

      if (s === 0) {
        ticks.push({
          docPx,
          screenPos,
          value: val,
          level: 'major',
          label: formatRulerTickLabel(val, step.decimals),
        });
      } else if (step.midIndex !== null && s === step.midIndex) {
        ticks.push({ docPx, screenPos, value: val, level: 'mid' });
      } else {
        ticks.push({ docPx, screenPos, value: val, level: 'minor' });
      }
    }
  }

  return { ticks, step };
}

/** Snaps a normalized coordinate to the nearest major ruler tick if within threshold. */
export function snapNormToRulerTick(
  norm: number,
  docLengthPx: number,
  screenPxPerDocPx: number,
  originNorm: number,
  unit: DocumentUnit,
  dpi = DEFAULT_DOCUMENT_DPI
): number {
  if (docLengthPx <= 0 || screenPxPerDocPx <= 0) return norm;
  const step = pickRulerStep(screenPxPerDocPx, unit, dpi);
  const pxPerU = pixelsPerUnit(unit, dpi);
  const originDocPx = originNorm * docLengthPx;
  const docPx = norm * docLengthPx;
  const unitVal = (docPx - originDocPx) / pxPerU;
  const snapStep = step.majorStep / (step.subdivisions >= 4 ? 2 : 1);
  const snappedUnit = Math.round(unitVal / snapStep) * snapStep;
  const snappedDocPx = originDocPx + snappedUnit * pxPerU;
  return Math.max(0.005, Math.min(0.995, snappedDocPx / docLengthPx));
}

/** Constrain a ruler measurement endpoint to 0°, 45°, 90°, etc. when Shift is held. */
export function constrainRulerAngle(
  x0Norm: number,
  y0Norm: number,
  x1Norm: number,
  y1Norm: number,
  docWidth: number,
  docHeight: number
): { x: number; y: number } {
  const dx = (x1Norm - x0Norm) * docWidth;
  const dy = (y1Norm - y0Norm) * docHeight;
  const dist = Math.hypot(dx, dy);
  if (dist < 1e-4) return { x: x1Norm, y: y1Norm };
  const angle = Math.atan2(dy, dx);
  const stepRad = Math.PI / 4; // 45° increments
  const snapped = Math.round(angle / stepRad) * stepRad;
  return {
    x: Math.max(0, Math.min(1, x0Norm + (Math.cos(snapped) * dist) / Math.max(1, docWidth))),
    y: Math.max(0, Math.min(1, y0Norm + (Math.sin(snapped) * dist) / Math.max(1, docHeight))),
  };
}
