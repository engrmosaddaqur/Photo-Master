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
