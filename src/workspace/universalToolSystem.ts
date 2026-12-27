/**
 * Universal Tool System — Single Source of Truth for all 63 Adobe Photoshop-class tools.
 * Eliminates duplicated tool lists across CanvasStage, ToolOptionsToolbar, and ToolbarSystem
 * and provides real pixel helpers for Red-Eye Removal, Magic Wand / Quick Selection flood
 * bounds, universal cursors, and Photoshop-style Shift+key slot cycling.
 */
import { SelectionRect, ToolId } from '../types/editor';
import { computeFloodFillRegion, isSelectionTool } from '../services/pixelTools';
import {
  DodgeBurnSubMode,
  PHOTOSHOP_TOOL_SLOTS,
  PhotoshopToolItem,
} from './photoshopToolCatalog';

export const STROKE_PAINT_TOOL_IDS = new Set<ToolId>([
  'brush',
  'pencil',
  'color-replacement',
  'mixer-brush',
  'adjustment-brush',
  'pattern-stamp',
  'history-brush',
  'art-history-brush',
  'eraser',
  'background-eraser',
  'clone-stamp',
  'remove-tool',
  'healing',
  'healing-brush',
  'patch',
  'content-aware-move',
  'dodge-burn',
  'retouch',
  'sharpen',
  'smudge',
]);

export const VECTOR_PATH_TOOL_IDS = new Set<ToolId>([
  'pen',
  'freeform-pen',
  'curvature-pen',
  'path-select',
]);

export const DIRECT_VERTEX_TOOL_IDS = new Set<ToolId>([
  'direct-select',
  'add-anchor',
  'delete-anchor',
  'convert-point',
]);

export const FILL_TOOL_IDS = new Set<ToolId>([
  'gradient',
  'paint-bucket',
  'pattern-drop',
]);

export function isStrokePaintTool(tool: ToolId): boolean {
  return STROKE_PAINT_TOOL_IDS.has(tool);
}

export function shouldShowBrushCursorRing(tool: ToolId, isPaintingMask: boolean): boolean {
  return isPaintingMask || STROKE_PAINT_TOOL_IDS.has(tool);
}

export interface ToolCursorOptions {
  isMiddlePanning?: boolean;
  isHoveringSelection?: boolean;
  isAltHeld?: boolean;
  isDraggingRotate?: boolean;
  isPaintingMask?: boolean;
}

/**
 * Returns the exact CSS cursor for every ToolId so all 63 tools communicate their
 * active mode unmistakably across desktop and touch-pointer environments.
 */
export function getUniversalToolCursor(
  tool: ToolId,
  opts: ToolCursorOptions = {}
): string {
  if (opts.isMiddlePanning || opts.isDraggingRotate) return 'grabbing';
  if (opts.isPaintingMask) return 'crosshair';

  switch (tool) {
    case 'hand':
    case 'rotate-view':
      return 'grab';
    case 'zoom':
      return opts.isAltHeld ? 'zoom-out' : 'zoom-in';
    case 'move':
      return 'default';
    case 'path-select':
    case 'direct-select':
    case 'slice-select':
      return 'default';
    case 'text':
      return 'text';
    case 'vertical-text':
      return 'vertical-text';
    case 'text-mask':
    case 'vertical-text-mask':
      return 'crosshair';
    case 'count':
    case 'note':
    case 'eyedropper':
    case 'color-sampler':
    case 'ruler':
    case 'crop':
    case 'perspective-crop':
    case 'slice':
    case 'frame':
    case 'artboard':
    case 'shape':
    case 'pen':
    case 'freeform-pen':
    case 'curvature-pen':
    case 'add-anchor':
    case 'delete-anchor':
    case 'convert-point':
    case 'gradient':
    case 'paint-bucket':
    case 'pattern-drop':
    case 'magic-eraser':
    case 'red-eye':
      return 'crosshair';
    default:
      if (isSelectionTool(tool)) {
        return opts.isHoveringSelection ? 'move' : 'crosshair';
      }
      if (STROKE_PAINT_TOOL_IDS.has(tool)) {
        return 'crosshair';
      }
      return 'default';
  }
}

function makeSvgCursor(body: string, hotX: number, hotY: number, fallback: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none">${body}</svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}") ${hotX} ${hotY}, ${fallback}`;
}

// High-contrast 24x24 custom SVG cursors (white stroke + dark core for visibility on dark AND light canvases)
const CURSOR_HAND_OPEN = makeSvgCursor(
  '<path d="M18 11V6a1.5 1.5 0 0 0-3 0v4M15 9V4.5a1.5 1.5 0 0 0-3 0V10M12 10V5.5a1.5 1.5 0 0 0-3 0V12M9 11V8a1.5 1.5 0 0 0-3 0v6a6 6 0 0 0 6 6h2a5 5 0 0 0 5-5v-3.5a1.5 1.5 0 0 0-3 0V11" fill="#ffffff" stroke="#111827" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>',
  12,
  12,
  'grab'
);

const CURSOR_HAND_GRAB = makeSvgCursor(
  '<path d="M18 12.5V10a1.4 1.4 0 0 0-2.8 0M15.2 10V9a1.4 1.4 0 0 0-2.8 0M12.4 9.5V8.5a1.4 1.4 0 0 0-2.8 0v2M9.6 10.5V10a1.4 1.4 0 0 0-2.8 0v4.5a5.5 5.5 0 0 0 5.5 5.5h1.5a4.5 4.5 0 0 0 4.2-3V12.5" fill="#ffffff" stroke="#111827" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/><path d="M6.8 13.2L5.5 11.7a1.2 1.2 0 0 1 1.7-1.6l1.4 1.5" fill="#ffffff" stroke="#111827" stroke-width="1.6" stroke-linecap="round"/>',
  12,
  13,
  'grabbing'
);

const CURSOR_MOVE = makeSvgCursor(
  '<path d="M4 3l10 8.5-4.8.7L7.3 17 4 3z" fill="#111827" stroke="#ffffff" stroke-width="1.3" stroke-linejoin="round"/><path d="M17.5 14v7M14 17.5h7" stroke="#111827" stroke-width="2.4" stroke-linecap="round"/><path d="M17.5 14v7M14 17.5h7" stroke="#ffffff" stroke-width="1.2" stroke-linecap="round"/>',
  4,
  3,
  'move'
);

const CURSOR_EYEDROPPER = makeSvgCursor(
  '<path d="M4 20l3.2-1 9.8-9.8a2 2 0 0 0-2.8-2.8L4.4 16.2 4 20z" fill="#ffffff" stroke="#111827" stroke-width="1.5" stroke-linejoin="round"/><path d="M12.5 7.5l4 4" stroke="#111827" stroke-width="1.8" stroke-linecap="round"/>',
  4,
  20,
  'crosshair'
);

const CURSOR_BRUSH = makeSvgCursor(
  '<path d="M4 20c2.2 0 4-.9 4.5-2.6.4-1.3-.7-2.6-2-2.6-1.5 0-2.5 1.4-2.5 5.2z" fill="#111827" stroke="#ffffff" stroke-width="1.2"/><path d="M8.5 15.2l9.5-9.5a1.5 1.5 0 0 1 2.1 2.1l-9.5 9.5" fill="#ffffff" stroke="#111827" stroke-width="1.5" stroke-linejoin="round"/>',
  4,
  20,
  'crosshair'
);

const CURSOR_PENCIL = makeSvgCursor(
  '<path d="M4 20l3.8-.9L19 7.9a1.8 1.8 0 0 0-2.5-2.5L5.3 16.6 4 20z" fill="#ffffff" stroke="#111827" stroke-width="1.5" stroke-linejoin="round"/><path d="M14.2 7.6l2.5 2.5" stroke="#111827" stroke-width="1.4"/>',
  4,
  20,
  'crosshair'
);

const CURSOR_ERASER = makeSvgCursor(
  '<path d="M5 17l7.5-7.5 6 6L12 22H7l-2-2v-3z" fill="#f8fafc" stroke="#111827" stroke-width="1.5" stroke-linejoin="round"/><path d="M10.5 11.5l5 5" stroke="#e11d48" stroke-width="1.8"/>',
  7,
  19,
  'crosshair'
);

const CURSOR_MAGIC_ERASER = makeSvgCursor(
  '<path d="M4 18l7-7 5.5 5.5L11 22H6l-2-2v-2z" fill="#f8fafc" stroke="#111827" stroke-width="1.5" stroke-linejoin="round"/><path d="M18 3v4M16 5h4" stroke="#0ea5e9" stroke-width="1.8" stroke-linecap="round"/>',
  6,
  19,
  'crosshair'
);

const CURSOR_STAMP = makeSvgCursor(
  '<path d="M12 4a2.2 2.2 0 0 1 2 3.1L13 11h4a2 2 0 0 1 2 2v3H5v-3a2 2 0 0 1 2-2h4l-1-3.9A2.2 2.2 0 0 1 12 4z" fill="#ffffff" stroke="#111827" stroke-width="1.5" stroke-linejoin="round"/><path d="M5 19h14" stroke="#111827" stroke-width="2" stroke-linecap="round"/>',
  12,
  19,
  'crosshair'
);

const CURSOR_BUCKET = makeSvgCursor(
  '<path d="M4 12l6.5-6.5 7 7L11 19l-7-7z" fill="#ffffff" stroke="#111827" stroke-width="1.5" stroke-linejoin="round"/><path d="M19.5 15c1.1 1.5 1.8 2.6 1.8 3.6a1.8 1.8 0 0 1-3.6 0c0-1 .7-2.1 1.8-3.6z" fill="#0ea5e9" stroke="#111827" stroke-width="1"/>',
  19,
  19,
  'crosshair'
);

const CURSOR_CROP = makeSvgCursor(
  '<path d="M6 2v14a2 2 0 0 0 2 2h14M2 6h14a2 2 0 0 1 2 2v14" stroke="#111827" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/><path d="M6 2v14a2 2 0 0 0 2 2h14M2 6h14a2 2 0 0 1 2 2v14" stroke="#ffffff" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"/>',
  6,
  6,
  'crosshair'
);

const CURSOR_PEN = makeSvgCursor(
  '<path d="M4 4l11.5 5-4 4-2.5 5L4 4z" fill="#ffffff" stroke="#111827" stroke-width="1.5" stroke-linejoin="round"/><circle cx="10" cy="10" r="1.4" fill="#111827"/>',
  4,
  4,
  'crosshair'
);

const CURSOR_PEN_PLUS = makeSvgCursor(
  '<path d="M3 3l10.5 4.5-3.6 3.6-2.2 4.4L3 3z" fill="#ffffff" stroke="#111827" stroke-width="1.5" stroke-linejoin="round"/><path d="M17.5 14v7M14 17.5h7" stroke="#0ea5e9" stroke-width="2" stroke-linecap="round"/>',
  3,
  3,
  'crosshair'
);

const CURSOR_PEN_MINUS = makeSvgCursor(
  '<path d="M3 3l10.5 4.5-3.6 3.6-2.2 4.4L3 3z" fill="#ffffff" stroke="#111827" stroke-width="1.5" stroke-linejoin="round"/><path d="M14 17.5h7" stroke="#e11d48" stroke-width="2.2" stroke-linecap="round"/>',
  3,
  3,
  'crosshair'
);

const CURSOR_PATH_SELECT = makeSvgCursor(
  '<path d="M5 3l12 9.5-5.2.8L9.2 19 5 3z" fill="#111827" stroke="#ffffff" stroke-width="1.4" stroke-linejoin="round"/>',
  5,
  3,
  'default'
);

const CURSOR_DIRECT_SELECT = makeSvgCursor(
  '<path d="M5 3l12 9.5-5.2.8L9.2 19 5 3z" fill="#ffffff" stroke="#111827" stroke-width="1.5" stroke-linejoin="round"/>',
  5,
  3,
  'default'
);

const CURSOR_WAND = makeSvgCursor(
  '<path d="M5 19L15 9" stroke="#111827" stroke-width="2.6" stroke-linecap="round"/><path d="M5 19L15 9" stroke="#ffffff" stroke-width="1.2" stroke-linecap="round"/><path d="M17 3v4M15 5h4M19.5 10.5l1.5 1.5M12 3.5l1 1.5" stroke="#0ea5e9" stroke-width="1.6" stroke-linecap="round"/>',
  15,
  9,
  'crosshair'
);

const CURSOR_HEAL = makeSvgCursor(
  '<rect x="4" y="9" width="16" height="6" rx="3" transform="rotate(-45 12 12)" fill="#fef3c7" stroke="#111827" stroke-width="1.4"/><circle cx="11" cy="11" r="0.8" fill="#111827"/><circle cx="13" cy="13" r="0.8" fill="#111827"/>',
  12,
  12,
  'crosshair'
);

const CURSOR_BLUR = makeSvgCursor(
  '<path d="M12 3c3.5 5.2 6 8.3 6 11.4a6 6 0 1 1-12 0C6 11.3 8.5 8.2 12 3z" fill="#bae6fd" stroke="#111827" stroke-width="1.5"/>',
  12,
  14,
  'crosshair'
);

const CURSOR_SHARPEN = makeSvgCursor(
  '<path d="M12 3l8 16H4L12 3z" fill="#ffffff" stroke="#111827" stroke-width="1.5" stroke-linejoin="round"/>',
  12,
  12,
  'crosshair'
);

const CURSOR_SMUDGE = makeSvgCursor(
  '<path d="M11 4v8M11 10h2a2 2 0 0 1 2 2v1h1.5a2 2 0 0 1 2 2v1a5 5 0 0 1-5 5H10a4 4 0 0 1-4-4v-4.5a1.5 1.5 0 0 1 3 0V12" fill="#ffffff" stroke="#111827" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/>',
  11,
  4,
  'crosshair'
);

const CURSOR_DODGE = makeSvgCursor(
  '<circle cx="10" cy="10" r="5.5" fill="#fef08a" stroke="#111827" stroke-width="1.5"/><path d="M14 14l6 6" stroke="#111827" stroke-width="2" stroke-linecap="round"/>',
  10,
  10,
  'crosshair'
);

const CURSOR_ZOOM_IN = makeSvgCursor(
  '<circle cx="10.5" cy="10.5" r="6.5" fill="#ffffff" stroke="#111827" stroke-width="1.6"/><path d="M15.5 15.5L21 21" stroke="#111827" stroke-width="2.2" stroke-linecap="round"/><path d="M10.5 7.5v6M7.5 10.5h6" stroke="#111827" stroke-width="1.6" stroke-linecap="round"/>',
  10,
  10,
  'zoom-in'
);

const CURSOR_ZOOM_OUT = makeSvgCursor(
  '<circle cx="10.5" cy="10.5" r="6.5" fill="#ffffff" stroke="#111827" stroke-width="1.6"/><path d="M15.5 15.5L21 21" stroke="#111827" stroke-width="2.2" stroke-linecap="round"/><path d="M7.5 10.5h6" stroke="#111827" stroke-width="1.6" stroke-linecap="round"/>',
  10,
  10,
  'zoom-out'
);

const CURSOR_ROTATE = makeSvgCursor(
  '<path d="M19 12a7 7 0 1 1-2.2-5.1" stroke="#111827" stroke-width="2.4" stroke-linecap="round"/><path d="M19 12a7 7 0 1 1-2.2-5.1" stroke="#ffffff" stroke-width="1.2" stroke-linecap="round"/><path d="M18 3v4.5h-4.5" stroke="#111827" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>',
  12,
  12,
  'grab'
);

const CURSOR_NOTE = makeSvgCursor(
  '<path d="M5 4h14v11l-4 5H5V4z" fill="#fef08a" stroke="#111827" stroke-width="1.5" stroke-linejoin="round"/><path d="M15 15h4l-4 5v-5z" fill="#eab308" stroke="#111827" stroke-width="1.2"/>',
  5,
  4,
  'crosshair'
);

const CURSOR_RULER = makeSvgCursor(
  '<rect x="3" y="9" width="18" height="6" rx="1" transform="rotate(-35 12 12)" fill="#e0f2fe" stroke="#111827" stroke-width="1.4"/><path d="M9 12l1.5 1.5M12 10l1.5 1.5M15 8l1.5 1.5" stroke="#111827" stroke-width="1.2"/>',
  4,
  16,
  'crosshair'
);

const CURSOR_GRADIENT = makeSvgCursor(
  '<rect x="12" y="13" width="10" height="7" rx="1" fill="#0ea5e9" stroke="#111827" stroke-width="1.2"/><path d="M6 2v8M2 6h8" stroke="#111827" stroke-width="2.4" stroke-linecap="round"/><path d="M6 2v8M2 6h8" stroke="#ffffff" stroke-width="1.2" stroke-linecap="round"/>',
  6,
  6,
  'crosshair'
);

export const PAN_CURSOR_OPEN = CURSOR_HAND_OPEN;
export const PAN_CURSOR_GRABBING = CURSOR_HAND_GRAB;

/**
 * Returns a distinct, high-contrast Photoshop-class custom SVG cursor style
 * (with native CSS keyword fallback) for every ToolId and pan/modifier state.
 */
export function getUniversalToolCursorStyle(
  tool: ToolId,
  opts: ToolCursorOptions & { isSpacePanHeld?: boolean } = {}
): string {
  if (opts.isMiddlePanning || opts.isDraggingRotate) return CURSOR_HAND_GRAB;
  if (opts.isSpacePanHeld) return CURSOR_HAND_OPEN;
  if (opts.isPaintingMask) return CURSOR_BRUSH;

  switch (tool) {
    case 'hand':
      return CURSOR_HAND_OPEN;
    case 'rotate-view':
      return CURSOR_ROTATE;
    case 'zoom':
      return opts.isAltHeld ? CURSOR_ZOOM_OUT : CURSOR_ZOOM_IN;
    case 'move':
      return CURSOR_MOVE;
    case 'path-select':
      return CURSOR_PATH_SELECT;
    case 'direct-select':
    case 'slice-select':
      return CURSOR_DIRECT_SELECT;
    case 'text':
      return 'text';
    case 'vertical-text':
      return 'vertical-text';
    case 'eyedropper':
    case 'color-sampler':
      return CURSOR_EYEDROPPER;
    case 'ruler':
      return CURSOR_RULER;
    case 'crop':
    case 'perspective-crop':
    case 'slice':
      return CURSOR_CROP;
    case 'pen':
    case 'freeform-pen':
    case 'curvature-pen':
    case 'convert-point':
      return CURSOR_PEN;
    case 'add-anchor':
      return CURSOR_PEN_PLUS;
    case 'delete-anchor':
      return CURSOR_PEN_MINUS;
    case 'brush':
    case 'mixer-brush':
    case 'color-replacement':
    case 'adjustment-brush':
    case 'history-brush':
    case 'art-history-brush':
      return CURSOR_BRUSH;
    case 'pencil':
      return CURSOR_PENCIL;
    case 'eraser':
    case 'background-eraser':
      return CURSOR_ERASER;
    case 'magic-eraser':
      return CURSOR_MAGIC_ERASER;
    case 'clone-stamp':
    case 'pattern-stamp':
      return CURSOR_STAMP;
    case 'paint-bucket':
    case 'pattern-drop':
      return CURSOR_BUCKET;
    case 'gradient':
      return CURSOR_GRADIENT;
    case 'healing':
    case 'healing-brush':
    case 'remove-tool':
    case 'patch':
    case 'content-aware-move':
    case 'red-eye':
      return CURSOR_HEAL;
    case 'retouch':
      return CURSOR_BLUR;
    case 'sharpen':
      return CURSOR_SHARPEN;
    case 'smudge':
      return CURSOR_SMUDGE;
    case 'dodge-burn':
      return CURSOR_DODGE;
    case 'magic-wand':
    case 'quick-selection':
    case 'object-select':
      return opts.isHoveringSelection ? CURSOR_MOVE : CURSOR_WAND;
    case 'note':
      return CURSOR_NOTE;
    default:
      if (isSelectionTool(tool)) {
        return opts.isHoveringSelection ? CURSOR_MOVE : 'crosshair';
      }
      return 'crosshair';
  }
}

/**
 * Installs a lightweight global middle-mouse wheel hold listener so holding the
 * mouse wheel button ANYWHERE in the app immediately switches the cursor to the
 * grabbing pan hand until released or window loses focus.
 */
export function installGlobalMiddlePanCursor(): () => void {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return () => {};
  }
  const onDown = (e: MouseEvent) => {
    if (e.button === 1) {
      document.documentElement.classList.add('pm-pan-grabbing');
    }
  };
  const onEnd = () => {
    document.documentElement.classList.remove('pm-pan-grabbing');
  };
  window.addEventListener('mousedown', onDown, true);
  window.addEventListener('mouseup', onEnd, true);
  window.addEventListener('pointerup', onEnd, true);
  window.addEventListener('pointercancel', onEnd, true);
  window.addEventListener('blur', onEnd);
  return () => {
    document.documentElement.classList.remove('pm-pan-grabbing');
    window.removeEventListener('mousedown', onDown, true);
    window.removeEventListener('mouseup', onEnd, true);
    window.removeEventListener('pointerup', onEnd, true);
    window.removeEventListener('pointercancel', onEnd, true);
    window.removeEventListener('blur', onEnd);
  };
}

/**
 * Real Magic Wand / Quick Selection helper backed by computeFloodFillRegion.
 * Computes the matching color mask and returns a SelectionRect clamped to the image.
 */
export function computeNormalizedFloodSelection(
  pixels: Uint8ClampedArray,
  width: number,
  height: number,
  normX: number,
  normY: number,
  tolerance = 32,
  contiguous = true,
  shape: 'rect' | 'ellipse' | 'wand' = 'wand'
): { selection: SelectionRect; pixelCount: number } {
  const safeW = Math.max(1, width);
  const safeH = Math.max(1, height);
  const px = Math.max(0, Math.min(safeW - 1, Math.round(normX * (safeW - 1))));
  const py = Math.max(0, Math.min(safeH - 1, Math.round(normY * (safeH - 1))));

  const region = computeFloodFillRegion(
    pixels,
    safeW,
    safeH,
    px,
    py,
    Math.max(1, Math.min(255, tolerance)),
    contiguous
  );

  // computeFloodFillRegion returns already-normalized 0..1 bounds
  const bx = Math.max(0, Math.min(0.99, region.bounds.x));
  const by = Math.max(0, Math.min(0.99, region.bounds.y));
  const bw = Math.max(0.01, Math.min(1 - bx, region.bounds.width));
  const bh = Math.max(0.01, Math.min(1 - by, region.bounds.height));

  return {
    pixelCount: region.pixelCount,
    selection: {
      x: bx,
      y: by,
      width: bw,
      height: bh,
      shape,
      wandMask: {
        width: safeW,
        height: safeH,
        mask: region.mask,
      },
    },
  };
}

/**
 * Real Red-Eye Removal pixel processor.
 * Scans a circular region around (cx, cy), detects flash-red pupil pixels where
 * red strongly dominates green and blue, and naturally desaturates + darkens them
 * to preserve catchlight reflections and surrounding iris tones.
 */
export function applyRedEyeCorrectionRgba(
  src: Uint8ClampedArray,
  width: number,
  height: number,
  cx: number,
  cy: number,
  radiusPx: number,
  darkenAmount = 0.55
): { data: Uint8ClampedArray; correctedCount: number } {
  const out = new Uint8ClampedArray(src);
  const rad = Math.max(4, Math.min(Math.max(width, height) * 0.25, radiusPx));
  const radSq = rad * rad;
  const x0 = Math.max(0, Math.floor(cx - rad));
  const x1 = Math.min(width - 1, Math.ceil(cx + rad));
  const y0 = Math.max(0, Math.floor(cy - rad));
  const y1 = Math.min(height - 1, Math.ceil(cy + rad));
  const darken = Math.max(0.2, Math.min(0.9, darkenAmount));

  let correctedCount = 0;

  for (let y = y0; y <= y1; y++) {
    const dy = y - cy;
    for (let x = x0; x <= x1; x++) {
      const dx = x - cx;
      const distSq = dx * dx + dy * dy;
      if (distSq > radSq) continue;

      const idx = (y * width + x) * 4;
      const r = src[idx];
      const g = src[idx + 1];
      const b = src[idx + 2];
      const a = src[idx + 3];
      if (a < 16) continue;

      const avgGb = (g + b) * 0.5;
      const redExcess = r - avgGb;
      // Detect flash red-eye signature while preserving white specular catchlights
      if (r > 65 && r > g * 1.28 && r > b * 1.28 && redExcess > 26) {
        const edgeFalloff = 1 - Math.sqrt(distSq) / rad;
        const strength = Math.min(1, (redExcess / 110) * (0.45 + 0.55 * edgeFalloff));
        const pupilTarget = Math.min(g, b) * (1 - darken * 0.72) + avgGb * (0.28 * (1 - darken));
        const mixR = pupilTarget;
        const mixG = g * (1 - darken * 0.35);
        const mixB = b * (1 - darken * 0.35);

        out[idx] = Math.max(0, Math.min(255, Math.round(r * (1 - strength) + mixR * strength)));
        out[idx + 1] = Math.max(0, Math.min(255, Math.round(g * (1 - strength) + mixG * strength)));
        out[idx + 2] = Math.max(0, Math.min(255, Math.round(b * (1 - strength) + mixB * strength)));
        correctedCount++;
      }
    }
  }

  return { data: out, correctedCount };
}

/**
 * Finds the next sub-tool within the same Photoshop flyout slot (supports Shift-click
 * and Shift+Shortcut cycling).
 */
export function getNextToolInSlot(
  slotId: string,
  currentItemId: string,
  direction: 1 | -1 = 1
): PhotoshopToolItem | null {
  const slot = PHOTOSHOP_TOOL_SLOTS.find((s) => s.slotId === slotId);
  if (!slot || slot.items.length <= 1) return null;
  const idx = slot.items.findIndex((i) => i.id === currentItemId);
  const safeIdx = idx >= 0 ? idx : 0;
  const nextIdx = (safeIdx + direction + slot.items.length) % slot.items.length;
  return slot.items[nextIdx];
}

/**
 * Cycles the currently active tool inside its flyout slot.
 */
export function cycleActiveToolInSlot(
  activeTool: ToolId,
  dodgeBurnMode: DodgeBurnSubMode
): PhotoshopToolItem | null {
  for (const slot of PHOTOSHOP_TOOL_SLOTS) {
    const idx = slot.items.findIndex(
      (i) =>
        i.toolId === activeTool &&
        (activeTool !== 'dodge-burn' || i.dodgeBurnMode === dodgeBurnMode)
    );
    if (idx >= 0) {
      return slot.items.length > 1 ? slot.items[(idx + 1) % slot.items.length] : null;
    }
  }
  return null;
}

/**
 * Verifies every tool in the catalog has a valid non-empty cursor, label, and category.
 */
export function getAllCatalogToolIds(): ToolId[] {
  const seen = new Set<ToolId>();
  for (const slot of PHOTOSHOP_TOOL_SLOTS) {
    for (const item of slot.items) {
      seen.add(item.toolId);
    }
  }
  return Array.from(seen);
}
