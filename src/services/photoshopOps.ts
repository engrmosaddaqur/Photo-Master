import {
  ActionMacro,
  BezierAnchor,
  CanvasGuide,
  SelectionCombineMode,
  SelectionRect,
} from '../types/editor';
import {
  createWandHighlightDataUrl,
  isPointInSelection,
  rasterizeBezierSelectionMask,
} from './pixelTools';
import { loadImageElement } from './samplePhotos';
import {
  clampBlankBackingDimensions,
  MAX_DOCUMENT_DIM,
  MAX_SAFE_RASTER_DIM,
  MIN_DOCUMENT_DIM,
} from './documentUnits';

export type CanvasAnchor9 = 'tl' | 'tc' | 'tr' | 'ml' | 'mc' | 'mr' | 'bl' | 'bc' | 'br';

export const BUILTIN_ACTION_MACROS: ActionMacro[] = [
  {
    id: 'macro-editorial-polish',
    name: 'Editorial Polish + Crisp Web',
    isBuiltin: true,
    steps: [
      { kind: 'auto-enhance', label: 'Auto-Enhance Balanced', payload: { mode: 'balanced' } },
      { kind: 'adjustment', label: 'Sharpen +18 & Clarity +10', payload: { sharpen: 18, clarity: 10 } },
    ],
  },
  {
    id: 'macro-cinema-matte',
    name: 'Cinema Teal + Film Vignette',
    isBuiltin: true,
    steps: [
      { kind: 'preset', label: 'Apply Cinema Teal Orange', payload: { presetId: 'cinema-teal-orange', intensity: 85 } },
      { kind: 'adjustment', label: 'Add Subtle Vignette & Fade', payload: { vignette: 18, fade: 10 } },
    ],
  },
  {
    id: 'macro-bw-gallery',
    name: 'Gallery Monochrome Print',
    isBuiltin: true,
    steps: [
      { kind: 'preset', label: 'Apply Classic B&W', payload: { presetId: 'bw-classic', intensity: 100 } },
      { kind: 'adjustment', label: 'Micro Contrast & Grain', payload: { contrast: 14, clarity: 16, grain: 10 } },
    ],
  },
];

export function createBlankDocumentDataUrl(
  width: number,
  height: number,
  fillMode: 'white' | 'dark' | 'transparent' | 'custom',
  customColor = '#ffffff'
): string {
  const safe = clampBlankBackingDimensions(width, height);
  const c = document.createElement('canvas');
  c.width = safe.width;
  c.height = safe.height;
  const ctx = c.getContext('2d');
  if (ctx) {
    if (fillMode === 'white') {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, c.width, c.height);
    } else if (fillMode === 'dark') {
      ctx.fillStyle = '#18181b';
      ctx.fillRect(0, 0, c.width, c.height);
    } else if (fillMode === 'custom') {
      ctx.fillStyle = customColor;
      ctx.fillRect(0, 0, c.width, c.height);
    }
  }
  return c.toDataURL('image/png');
}

export async function resizeDataUrlImage(
  sourceDataUrl: string,
  targetWidth: number,
  targetHeight: number
): Promise<string> {
  const img = await loadImageElement(sourceDataUrl);
  const logicalW = Math.max(MIN_DOCUMENT_DIM, Math.min(MAX_DOCUMENT_DIM, Math.round(targetWidth)));
  const logicalH = Math.max(MIN_DOCUMENT_DIM, Math.min(MAX_DOCUMENT_DIM, Math.round(targetHeight)));
  const maxSide = Math.max(logicalW, logicalH);
  const scale = maxSide > MAX_SAFE_RASTER_DIM ? MAX_SAFE_RASTER_DIM / maxSide : 1;
  const w = Math.max(MIN_DOCUMENT_DIM, Math.round(logicalW * scale));
  const h = Math.max(MIN_DOCUMENT_DIM, Math.round(logicalH * scale));
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D unavailable');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, w, h);
  return c.toDataURL('image/png');
}

export function computeCanvasAnchorOffset(
  srcW: number,
  srcH: number,
  dstW: number,
  dstH: number,
  anchor: CanvasAnchor9
): { dx: number; dy: number } {
  const col = anchor[1]; // l, c, r
  const row = anchor[0]; // t, m, b
  const dx =
    col === 'l' ? 0 : col === 'r' ? dstW - srcW : Math.round((dstW - srcW) / 2);
  const dy =
    row === 't' ? 0 : row === 'b' ? dstH - srcH : Math.round((dstH - srcH) / 2);
  return { dx, dy };
}

export async function resizeDataUrlCanvasBounds(
  sourceDataUrl: string,
  srcWidth: number,
  srcHeight: number,
  targetWidth: number,
  targetHeight: number,
  anchor: CanvasAnchor9,
  fillColor: string | 'transparent'
): Promise<string> {
  const img = await loadImageElement(sourceDataUrl);
  const logicalDstW = Math.max(MIN_DOCUMENT_DIM, Math.min(MAX_DOCUMENT_DIM, Math.round(targetWidth)));
  const logicalDstH = Math.max(MIN_DOCUMENT_DIM, Math.min(MAX_DOCUMENT_DIM, Math.round(targetHeight)));
  const maxSide = Math.max(logicalDstW, logicalDstH);
  const backingScale = maxSide > MAX_SAFE_RASTER_DIM ? MAX_SAFE_RASTER_DIM / maxSide : 1;
  const dstW = Math.max(MIN_DOCUMENT_DIM, Math.round(logicalDstW * backingScale));
  const dstH = Math.max(MIN_DOCUMENT_DIM, Math.round(logicalDstH * backingScale));
  const scaledSrcW = Math.max(1, Math.round(srcWidth * backingScale));
  const scaledSrcH = Math.max(1, Math.round(srcHeight * backingScale));

  const c = document.createElement('canvas');
  c.width = dstW;
  c.height = dstH;
  const ctx = c.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D unavailable');
  if (fillColor !== 'transparent') {
    ctx.fillStyle = fillColor;
    ctx.fillRect(0, 0, dstW, dstH);
  }
  const { dx, dy } = computeCanvasAnchorOffset(scaledSrcW, scaledSrcH, dstW, dstH, anchor);
  ctx.drawImage(img, dx, dy, scaledSrcW, scaledSrcH);
  return c.toDataURL('image/png');
}

/**
 * Converts any SelectionRect into a raster binary mask at (w, h)
 */
export function rasterizeSelectionMask(
  selection: SelectionRect,
  width: number,
  height: number
): Uint8Array {
  const mask = new Uint8Array(width * height);
  for (let y = 0; y < height; y++) {
    const ny = (y + 0.5) / height;
    for (let x = 0; x < width; x++) {
      const nx = (x + 0.5) / width;
      if (isPointInSelection(nx, ny, selection)) {
        mask[y * width + x] = 1;
      }
    }
  }
  return mask;
}

export function selectionFromBinaryMask(
  mask: Uint8Array,
  width: number,
  height: number
): SelectionRect | null {
  let minX = width;
  let maxX = -1;
  let minY = height;
  let maxY = -1;
  let count = 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (mask[y * width + x]) {
        count++;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (count === 0 || maxX < minX || maxY < minY) return null;
  const maskDataUrl =
    typeof document !== 'undefined' ? createWandHighlightDataUrl(mask, width, height) : undefined;
  return {
    x: minX / width,
    y: minY / height,
    width: Math.max(0.01, (maxX - minX + 1) / width),
    height: Math.max(0.01, (maxY - minY + 1) / height),
    shape: 'wand',
    wandMask: { width, height, mask },
    maskDataUrl,
  };
}

export function invertSelectionMask(
  selection: SelectionRect,
  width = 160,
  height = 160
): SelectionRect | null {
  const srcMask = rasterizeSelectionMask(selection, width, height);
  const inv = new Uint8Array(srcMask.length);
  for (let i = 0; i < srcMask.length; i++) {
    inv[i] = srcMask[i] ? 0 : 1;
  }
  return selectionFromBinaryMask(inv, width, height);
}

export function modifySelectionBounds(
  selection: SelectionRect,
  deltaPx: number,
  canvasW: number,
  canvasH: number
): SelectionRect | null {
  if (selection.shape === 'rect') {
    const dx = deltaPx / Math.max(1, canvasW);
    const dy = deltaPx / Math.max(1, canvasH);
    const nx = Math.max(0, selection.x - dx);
    const ny = Math.max(0, selection.y - dy);
    const nw = Math.min(1 - nx, Math.max(0.02, selection.width + dx * 2));
    const nh = Math.min(1 - ny, Math.max(0.02, selection.height + dy * 2));
    return { ...selection, x: nx, y: ny, width: nw, height: nh };
  }
  const w = Math.min(180, Math.max(48, canvasW));
  const h = Math.min(180, Math.max(48, canvasH));
  const src = rasterizeSelectionMask(selection, w, h);
  const out = new Uint8Array(src);
  const rad = Math.max(1, Math.min(8, Math.round(Math.abs(deltaPx) / 3)));
  const expand = deltaPx >= 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const p = y * w + x;
      if (expand && !src[p]) {
        let hit = false;
        for (let ky = -rad; ky <= rad && !hit; ky++) {
          for (let kx = -rad; kx <= rad && !hit; kx++) {
            const sx = x + kx;
            const sy = y + ky;
            if (sx >= 0 && sx < w && sy >= 0 && sy < h && src[sy * w + sx]) hit = true;
          }
        }
        if (hit) out[p] = 1;
      } else if (!expand && src[p]) {
        let edge = false;
        for (let ky = -rad; ky <= rad && !edge; ky++) {
          for (let kx = -rad; kx <= rad && !edge; kx++) {
            const sx = x + kx;
            const sy = y + ky;
            if (sx < 0 || sx >= w || sy < 0 || sy >= h || !src[sy * w + sx]) edge = true;
          }
        }
        if (edge) out[p] = 0;
      }
    }
  }
  return selectionFromBinaryMask(out, w, h);
}

export function combineSelections(
  existing: SelectionRect | null,
  incoming: SelectionRect,
  mode: SelectionCombineMode,
  width = 160,
  height = 160
): SelectionRect | null {
  if (!existing || mode === 'new') return incoming;
  const a = rasterizeSelectionMask(existing, width, height);
  const b = rasterizeSelectionMask(incoming, width, height);
  const out = new Uint8Array(width * height);
  for (let i = 0; i < out.length; i++) {
    if (mode === 'add') out[i] = a[i] || b[i] ? 1 : 0;
    else if (mode === 'subtract') out[i] = a[i] && !b[i] ? 1 : 0;
    else if (mode === 'intersect') out[i] = a[i] && b[i] ? 1 : 0;
  }
  return selectionFromBinaryMask(out, width, height);
}

export interface SmartSnapResult {
  x: number;
  y: number;
  activeGuides: Array<{ axis: 'h' | 'v'; position: number }>;
}

/**
 * Computes Photoshop-style Smart Guides snapping against canvas center/edges,
 * custom Rulers Guides, and sibling overlay layer bounding boxes.
 */
export function computeSmartSnapGuides(
  movingBox: { left: number; top: number; width: number; height: number },
  siblingBoxes: Array<{ left: number; top: number; width: number; height: number }>,
  userGuides: CanvasGuide[] = [],
  threshold = 0.015
): SmartSnapResult {
  const candidatesX = [0.5, 0, 1];
  const candidatesY = [0.5, 0, 1];
  for (const g of userGuides) {
    if (g.axis === 'v') candidatesX.push(g.position);
    else candidatesY.push(g.position);
  }
  for (const b of siblingBoxes) {
    candidatesX.push(b.left, b.left + b.width / 2, b.left + b.width);
    candidatesY.push(b.top, b.top + b.height / 2, b.top + b.height);
  }

  let bestDx = 0;
  let bestDistX = threshold;
  let snapLineX: number | null = null;
  const mLeft = movingBox.left;
  const mCenterX = movingBox.left + movingBox.width / 2;
  const mRight = movingBox.left + movingBox.width;

  for (const targetX of candidatesX) {
    for (const anchorX of [mLeft, mCenterX, mRight]) {
      const dist = Math.abs(targetX - anchorX);
      if (dist < bestDistX) {
        bestDistX = dist;
        bestDx = targetX - anchorX;
        snapLineX = targetX;
      }
    }
  }

  let bestDy = 0;
  let bestDistY = threshold;
  let snapLineY: number | null = null;
  const mTop = movingBox.top;
  const mCenterY = movingBox.top + movingBox.height / 2;
  const mBottom = movingBox.top + movingBox.height;

  for (const targetY of candidatesY) {
    for (const anchorY of [mTop, mCenterY, mBottom]) {
      const dist = Math.abs(targetY - anchorY);
      if (dist < bestDistY) {
        bestDistY = dist;
        bestDy = targetY - anchorY;
        snapLineY = targetY;
      }
    }
  }

  const activeGuides: Array<{ axis: 'h' | 'v'; position: number }> = [];
  if (snapLineX !== null) activeGuides.push({ axis: 'v', position: snapLineX });
  if (snapLineY !== null) activeGuides.push({ axis: 'h', position: snapLineY });

  return {
    x: movingBox.left + bestDx,
    y: movingBox.top + bestDy,
    activeGuides,
  };
}

/**
 * Dodge (brighten highlights/midtones), Burn (darken shadows/midtones), or Sponge (saturate/desaturate)
 */
export function applyDodgeBurnStrokeBuffer(
  sourcePixels: Uint8ClampedArray,
  width: number,
  height: number,
  points: Array<{ x: number; y: number }>,
  brushSizePx: number,
  opacity: number,
  mode: 'dodge' | 'burn' | 'sponge'
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(width * height * 4);
  if (points.length === 0) return out;

  const radius = Math.max(4, brushSizePx * 0.55);
  const strength = Math.max(0.08, Math.min(1, opacity / 100));

  let minX = width;
  let maxX = 0;
  let minY = height;
  let maxY = 0;
  const pxPts = points.map((p) => {
    const x = p.x * width;
    const y = p.y * height;
    minX = Math.min(minX, Math.floor(x - radius - 2));
    maxX = Math.max(maxX, Math.ceil(x + radius + 2));
    minY = Math.min(minY, Math.floor(y - radius - 2));
    maxY = Math.max(maxY, Math.ceil(y + radius + 2));
    return { x, y };
  });

  minX = Math.max(0, minX);
  maxX = Math.min(width - 1, maxX);
  minY = Math.max(0, minY);
  maxY = Math.min(height - 1, maxY);

  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      let minDistSq = 1e9;
      for (let k = 0; k < pxPts.length; k++) {
        const a = pxPts[k];
        const b = k + 1 < pxPts.length ? pxPts[k + 1] : a;
        const abx = b.x - a.x;
        const aby = b.y - a.y;
        const abLenSq = abx * abx + aby * aby;
        const t =
          abLenSq > 0.0001
            ? Math.max(0, Math.min(1, ((x - a.x) * abx + (y - a.y) * aby) / abLenSq))
            : 0;
        const dx = x - (a.x + abx * t);
        const dy = y - (a.y + aby * t);
        const dSq = dx * dx + dy * dy;
        if (dSq < minDistSq) minDistSq = dSq;
      }

      const dist = Math.sqrt(minDistSq);
      if (dist > radius) continue;

      const falloff = Math.pow(Math.max(0, 1 - dist / radius), 1.1) * strength;
      const i = (y * width + x) * 4;
      const r = sourcePixels[i];
      const g = sourcePixels[i + 1];
      const b = sourcePixels[i + 2];

      if (mode === 'dodge') {
        const lift = 1 + 0.45 * falloff;
        out[i] = Math.min(255, Math.round(r * lift + 12 * falloff));
        out[i + 1] = Math.min(255, Math.round(g * lift + 12 * falloff));
        out[i + 2] = Math.min(255, Math.round(b * lift + 12 * falloff));
      } else if (mode === 'burn') {
        const dim = 1 - 0.45 * falloff;
        out[i] = Math.max(0, Math.round(r * dim));
        out[i + 1] = Math.max(0, Math.round(g * dim));
        out[i + 2] = Math.max(0, Math.round(b * dim));
      } else {
        // Sponge: boost local saturation smoothly
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        const satGain = 1 + 0.65 * falloff;
        out[i] = Math.max(0, Math.min(255, Math.round(lum + (r - lum) * satGain)));
        out[i + 1] = Math.max(0, Math.min(255, Math.round(lum + (g - lum) * satGain)));
        out[i + 2] = Math.max(0, Math.min(255, Math.round(lum + (b - lum) * satGain)));
      }
      out[i + 3] = Math.round(255 * Math.min(1, falloff * 1.15));
    }
  }

  return out;
}

export interface LiquifyWarpOp {
  x: number; // normalized 0..1
  y: number;
  dx: number; // normalized delta
  dy: number;
  radius: number; // normalized radius 0.03..0.35
  mode: 'push' | 'bloat' | 'pucker' | 'twirl-cw' | 'twirl-ccw';
  strength?: number;
}

/**
 * Applies interactive Liquify warp displacements (Push, Bloat, Pucker, Twirl CW/CCW) with bilinear interpolation
 */
export function applyLiquifyWarpBuffer(
  sourcePixels: Uint8ClampedArray,
  width: number,
  height: number,
  ops: LiquifyWarpOp[]
): Uint8ClampedArray {
  let current = new Uint8ClampedArray(sourcePixels);
  if (ops.length === 0) return current;

  const sampleBilinear = (buf: Uint8ClampedArray, sx: number, sy: number, c: number) => {
    const cx = Math.max(0, Math.min(width - 1.001, sx));
    const cy = Math.max(0, Math.min(height - 1.001, sy));
    const x0 = Math.floor(cx);
    const y0 = Math.floor(cy);
    const tx = cx - x0;
    const ty = cy - y0;
    const p00 = buf[(y0 * width + x0) * 4 + c];
    const p10 = buf[(y0 * width + x0 + 1) * 4 + c];
    const p01 = buf[((y0 + 1) * width + x0) * 4 + c];
    const p11 = buf[((y0 + 1) * width + x0 + 1) * 4 + c];
    return (
      p00 * (1 - tx) * (1 - ty) +
      p10 * tx * (1 - ty) +
      p01 * (1 - tx) * ty +
      p11 * tx * ty
    );
  };

  for (const op of ops) {
    const next = new Uint8ClampedArray(current);
    const cx = op.x * width;
    const cy = op.y * height;
    const radPx = Math.max(8, op.radius * Math.min(width, height));
    const radSq = radPx * radPx;
    const strength = op.strength ?? 0.55;

    const minX = Math.max(0, Math.floor(cx - radPx));
    const maxX = Math.min(width - 1, Math.ceil(cx + radPx));
    const minY = Math.max(0, Math.floor(cy - radPx));
    const maxY = Math.min(height - 1, Math.ceil(cy + radPx));

    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        const vx = x - cx;
        const vy = y - cy;
        const dSq = vx * vx + vy * vy;
        if (dSq >= radSq) continue;
        const falloff = Math.pow(1 - dSq / radSq, 2);

        let srcX = x;
        let srcY = y;
        if (op.mode === 'push') {
          srcX = x - op.dx * width * falloff * strength * 1.4;
          srcY = y - op.dy * height * falloff * strength * 1.4;
        } else if (op.mode === 'bloat') {
          const scale = 1 - 0.35 * strength * falloff;
          srcX = cx + vx * scale;
          srcY = cy + vy * scale;
        } else if (op.mode === 'pucker') {
          const scale = 1 + 0.45 * strength * falloff;
          srcX = cx + vx * scale;
          srcY = cy + vy * scale;
        } else {
          // twirl-cw / twirl-ccw
          const sign = op.mode === 'twirl-cw' ? -1 : 1;
          const theta = sign * strength * falloff * 1.45;
          const cosT = Math.cos(theta);
          const sinT = Math.sin(theta);
          srcX = cx + vx * cosT - vy * sinT;
          srcY = cy + vx * sinT + vy * cosT;
        }

        const i = (y * width + x) * 4;
        next[i] = Math.round(sampleBilinear(current, srcX, srcY, 0));
        next[i + 1] = Math.round(sampleBilinear(current, srcX, srcY, 1));
        next[i + 2] = Math.round(sampleBilinear(current, srcX, srcY, 2));
        next[i + 3] = Math.round(sampleBilinear(current, srcX, srcY, 3));
      }
    }
    current = next;
  }

  return current;
}

export interface AlignableLayerBox {
  id: string;
  x: number; // normalized 0..1
  y: number;
  width: number;
  height: number;
}

/**
 * Computes aligned or evenly distributed normalized layer coordinates (Photoshop Move Tool Align/Distribute).
 * When only 1 box is selected, aligns against canvas bounds (0..1); otherwise aligns to selection bounds.
 */
export function computeAlignedLayerPositions(
  boxes: AlignableLayerBox[],
  mode: 'left' | 'center-h' | 'right' | 'top' | 'center-v' | 'bottom' | 'dist-h' | 'dist-v'
): Record<string, { x: number; y: number }> {
  const result: Record<string, { x: number; y: number }> = {};
  if (boxes.length === 0) return result;

  const singleCanvasAlign = boxes.length === 1;
  const minX = singleCanvasAlign ? 0 : Math.min(...boxes.map((b) => b.x));
  const maxX = singleCanvasAlign ? 1 : Math.max(...boxes.map((b) => b.x + b.width));
  const minY = singleCanvasAlign ? 0 : Math.min(...boxes.map((b) => b.y));
  const maxY = singleCanvasAlign ? 1 : Math.max(...boxes.map((b) => b.y + b.height));
  const spanCenterX = (minX + maxX) / 2;
  const spanCenterY = (minY + maxY) / 2;

  if (mode === 'dist-h' && boxes.length >= 3) {
    const sorted = [...boxes].sort((a, b) => a.x + a.width / 2 - (b.x + b.width / 2));
    const firstCenter = sorted[0].x + sorted[0].width / 2;
    const lastCenter = sorted[sorted.length - 1].x + sorted[sorted.length - 1].width / 2;
    const step = (lastCenter - firstCenter) / (sorted.length - 1);
    sorted.forEach((b, idx) => {
      result[b.id] = { x: firstCenter + idx * step - b.width / 2, y: b.y };
    });
    return result;
  }

  if (mode === 'dist-v' && boxes.length >= 3) {
    const sorted = [...boxes].sort((a, b) => a.y + a.height / 2 - (b.y + b.height / 2));
    const firstCenter = sorted[0].y + sorted[0].height / 2;
    const lastCenter = sorted[sorted.length - 1].y + sorted[sorted.length - 1].height / 2;
    const step = (lastCenter - firstCenter) / (sorted.length - 1);
    sorted.forEach((b, idx) => {
      result[b.id] = { x: b.x, y: firstCenter + idx * step - b.height / 2 };
    });
    return result;
  }

  for (const b of boxes) {
    let nx = b.x;
    let ny = b.y;
    if (mode === 'left') nx = minX;
    else if (mode === 'center-h') nx = spanCenterX - b.width / 2;
    else if (mode === 'right') nx = maxX - b.width;
    else if (mode === 'top') ny = minY;
    else if (mode === 'center-v') ny = spanCenterY - b.height / 2;
    else if (mode === 'bottom') ny = maxY - b.height;
    result[b.id] = { x: nx, y: ny };
  }

  return result;
}

function ramerDouglasPeucker(
  pts: Array<{ x: number; y: number }>,
  epsilon: number
): Array<{ x: number; y: number }> {
  if (pts.length <= 2) return pts;
  const first = pts[0];
  const last = pts[pts.length - 1];
  const dx = last.x - first.x;
  const dy = last.y - first.y;
  const lenSq = dx * dx + dy * dy;

  let maxDist = 0;
  let index = 0;
  for (let i = 1; i < pts.length - 1; i++) {
    const p = pts[i];
    const dist =
      lenSq < 1e-10
        ? Math.hypot(p.x - first.x, p.y - first.y)
        : Math.abs(dy * p.x - dx * p.y + last.x * first.y - last.y * first.x) / Math.sqrt(lenSq);
    if (dist > maxDist) {
      maxDist = dist;
      index = i;
    }
  }

  if (maxDist > epsilon) {
    const left = ramerDouglasPeucker(pts.slice(0, index + 1), epsilon);
    const right = ramerDouglasPeucker(pts.slice(index), epsilon);
    return [...left.slice(0, -1), ...right];
  }
  return [first, last];
}

/**
 * Combines two closed Bezier paths using boolean Unite, Subtract, or Intersect operations,
 * extracting an ordered vector outline with Ramer-Douglas-Peucker simplification.
 */
export function combineVectorPathsBoolean(
  pointsA: BezierAnchor[],
  pointsB: BezierAnchor[],
  op: 'unite' | 'subtract' | 'intersect' | 'exclude',
  gridSize = 140
): BezierAnchor[] {
  const maskA = rasterizeBezierSelectionMask(pointsA, true, gridSize, gridSize);
  const maskB = rasterizeBezierSelectionMask(pointsB, true, gridSize, gridSize);
  const combined = new Uint8Array(gridSize * gridSize);

  let activeCount = 0;
  for (let i = 0; i < combined.length; i++) {
    let hit = false;
    if (op === 'unite') hit = Boolean(maskA[i] || maskB[i]);
    else if (op === 'subtract') hit = Boolean(maskA[i] && !maskB[i]);
    else if (op === 'exclude') hit = Boolean(maskA[i]) !== Boolean(maskB[i]);
    else hit = Boolean(maskA[i] && maskB[i]);
    if (hit) {
      combined[i] = 1;
      activeCount++;
    }
  }
  if (activeCount === 0) return [];

  // Find top-leftmost foreground pixel to start Moore-neighbor contour tracing
  let startX = -1;
  let startY = -1;
  for (let y = 0; y < gridSize && startX === -1; y++) {
    for (let x = 0; x < gridSize; x++) {
      if (combined[y * gridSize + x]) {
        startX = x;
        startY = y;
        break;
      }
    }
  }
  if (startX === -1) return [];

  // 8-neighborhood clockwise starting from West
  const dirs = [
    [-1, 0],
    [-1, -1],
    [0, -1],
    [1, -1],
    [1, 0],
    [1, 1],
    [0, 1],
    [-1, 1],
  ];

  const isOn = (x: number, y: number) =>
    x >= 0 && y >= 0 && x < gridSize && y < gridSize && combined[y * gridSize + x] === 1;

  const contour: Array<{ x: number; y: number }> = [];
  let cx = startX;
  let cy = startY;
  let backtrackDir = 0; // arrived from West (outside)
  const maxSteps = gridSize * gridSize * 2;

  for (let step = 0; step < maxSteps; step++) {
    contour.push({
      x: (cx + 0.5) / gridSize,
      y: (cy + 0.5) / gridSize,
    });
    let foundNext = false;
    for (let k = 0; k < 8; k++) {
      const idx = (backtrackDir + k) % 8;
      const nx = cx + dirs[idx][0];
      const ny = cy + dirs[idx][1];
      if (isOn(nx, ny)) {
        // Update backtrack direction to point just before found neighbor from new pixel
        const opp = (idx + 4) % 8;
        backtrackDir = (opp + 1) % 8;
        cx = nx;
        cy = ny;
        foundNext = true;
        break;
      }
    }
    if (!foundNext || (cx === startX && cy === startY && contour.length > 2)) {
      break;
    }
  }

  if (contour.length < 3) {
    // Fallback bounding box
    let minX = 1;
    let minY = 1;
    let maxX = 0;
    let maxY = 0;
    for (let y = 0; y < gridSize; y++) {
      for (let x = 0; x < gridSize; x++) {
        if (combined[y * gridSize + x]) {
          minX = Math.min(minX, x / gridSize);
          minY = Math.min(minY, y / gridSize);
          maxX = Math.max(maxX, (x + 1) / gridSize);
          maxY = Math.max(maxY, (y + 1) / gridSize);
        }
      }
    }
    return [
      { x: minX, y: minY },
      { x: maxX, y: minY },
      { x: maxX, y: maxY },
      { x: minX, y: maxY },
    ];
  }

  const simplified = ramerDouglasPeucker(contour, 0.011);
  return simplified.slice(0, 64).map((p) => ({
    x: Number(p.x.toFixed(4)),
    y: Number(p.y.toFixed(4)),
  }));
}

/**
 * Computes Photoshop-style Frequency Separation buffers:
 * - lowFreq: smoothed color/tone base
 * - highFreq: neutral-gray centered surface texture (128 + (orig - low) * 0.5) for Linear Light blending
 */
export function createFrequencySeparationBuffers(
  pixels: Uint8ClampedArray,
  width: number,
  height: number,
  blurRadius = 5
): { lowFreq: Uint8ClampedArray; highFreq: Uint8ClampedArray } {
  const rad = Math.max(1, Math.min(18, Math.round(blurRadius)));
  const horiz = new Float32Array(pixels.length);
  const lowFreq = new Uint8ClampedArray(pixels.length);
  const highFreq = new Uint8ClampedArray(pixels.length);

  // Horizontal box pass
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      let cnt = 0;
      const x0 = Math.max(0, x - rad);
      const x1 = Math.min(width - 1, x + rad);
      for (let sx = x0; sx <= x1; sx++) {
        const si = (y * width + sx) * 4;
        r += pixels[si];
        g += pixels[si + 1];
        b += pixels[si + 2];
        a += pixels[si + 3];
        cnt++;
      }
      const di = (y * width + x) * 4;
      horiz[di] = r / cnt;
      horiz[di + 1] = g / cnt;
      horiz[di + 2] = b / cnt;
      horiz[di + 3] = a / cnt;
    }
  }

  // Vertical pass + High-frequency detail extraction
  for (let y = 0; y < height; y++) {
    const y0 = Math.max(0, y - rad);
    const y1 = Math.min(height - 1, y + rad);
    for (let x = 0; x < width; x++) {
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      let cnt = 0;
      for (let sy = y0; sy <= y1; sy++) {
        const si = (sy * width + x) * 4;
        r += horiz[si];
        g += horiz[si + 1];
        b += horiz[si + 2];
        a += horiz[si + 3];
        cnt++;
      }
      const i = (y * width + x) * 4;
      const lr = Math.round(r / cnt);
      const lg = Math.round(g / cnt);
      const lb = Math.round(b / cnt);
      const la = Math.round(a / cnt);

      lowFreq[i] = lr;
      lowFreq[i + 1] = lg;
      lowFreq[i + 2] = lb;
      lowFreq[i + 3] = la;

      highFreq[i] = Math.max(0, Math.min(255, Math.round(128 + (pixels[i] - lr) * 0.5)));
      highFreq[i + 1] = Math.max(0, Math.min(255, Math.round(128 + (pixels[i + 1] - lg) * 0.5)));
      highFreq[i + 2] = Math.max(0, Math.min(255, Math.round(128 + (pixels[i + 2] - lb) * 0.5)));
      highFreq[i + 3] = pixels[i + 3];
    }
  }

  return { lowFreq, highFreq };
}

/**
 * Mertens-inspired Exposure Fusion (HDR Merge): weights each bracketed exposure by well-exposedness
 * (Gaussian centered around mid-luminance 0.5) and blends smoothly into a high-dynamic-range tone-mapped image.
 */
export function mergeHdrExposureBuffer(
  frames: Uint8ClampedArray[],
  width: number,
  height: number
): Uint8ClampedArray {
  const n = width * height;
  const out = new Uint8ClampedArray(n * 4);
  if (frames.length === 0) return out;
  if (frames.length === 1) return new Uint8ClampedArray(frames[0]);

  for (let i = 0; i < n; i++) {
    const p4 = i * 4;
    let wSum = 0;
    let sr = 0;
    let sg = 0;
    let sb = 0;
    let sa = 0;

    for (let f = 0; f < frames.length; f++) {
      const buf = frames[f];
      const r = buf[p4] / 255;
      const g = buf[p4 + 1] / 255;
      const b = buf[p4 + 2] / 255;
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      const d = lum - 0.5;
      const weight = Math.exp(-(d * d) / (2 * 0.22 * 0.22)) + 0.02;
      sr += buf[p4] * weight;
      sg += buf[p4 + 1] * weight;
      sb += buf[p4 + 2] * weight;
      sa += buf[p4 + 3] * weight;
      wSum += weight;
    }

    // Mild micro-contrast & highlight recovery tone curve
    const rr = sr / wSum;
    const gg = sg / wSum;
    const bb = sb / wSum;
    out[p4] = Math.max(0, Math.min(255, Math.round(rr)));
    out[p4 + 1] = Math.max(0, Math.min(255, Math.round(gg)));
    out[p4 + 2] = Math.max(0, Math.min(255, Math.round(bb)));
    out[p4 + 3] = Math.max(0, Math.min(255, Math.round(sa / wSum)));
  }

  return out;
}

/**
 * Focus Stacking: computes per-pixel local Laplacian sharpness magnitude across frames
 * and selects the crispest in-focus pixel from the stack.
 */
export function mergeFocusStackBuffer(
  frames: Uint8ClampedArray[],
  width: number,
  height: number
): Uint8ClampedArray {
  const n = width * height;
  const out = new Uint8ClampedArray(n * 4);
  if (frames.length === 0) return out;
  if (frames.length === 1) return new Uint8ClampedArray(frames[0]);

  const sharpnessScore = (buf: Uint8ClampedArray, x: number, y: number): number => {
    const lumAt = (px: number, py: number) => {
      const cx = Math.max(0, Math.min(width - 1, px));
      const cy = Math.max(0, Math.min(height - 1, py));
      const p4 = (cy * width + cx) * 4;
      return 0.299 * buf[p4] + 0.587 * buf[p4 + 1] + 0.114 * buf[p4 + 2];
    };
    const center = lumAt(x, y);
    const lap =
      Math.abs(lumAt(x - 1, y) + lumAt(x + 1, y) + lumAt(x, y - 1) + lumAt(x, y + 1) - 4 * center);
    return lap;
  };

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let bestFrame = 0;
      let bestScore = -1;
      for (let f = 0; f < frames.length; f++) {
        const s = sharpnessScore(frames[f], x, y);
        if (s > bestScore) {
          bestScore = s;
          bestFrame = f;
        }
      }
      const p4 = (y * width + x) * 4;
      const src = frames[bestFrame];
      out[p4] = src[p4];
      out[p4 + 1] = src[p4 + 1];
      out[p4 + 2] = src[p4 + 2];
      out[p4 + 3] = src[p4 + 3];
    }
  }
  return out;
}

/**
 * Panorama Stitcher: horizontally aligns and feather-blends adjacent overlapping photo strips.
 */
export function stitchPanoramaHorizontalBuffer(
  frames: Uint8ClampedArray[],
  frameWidth: number,
  height: number,
  overlapRatio = 0.18
): { data: Uint8ClampedArray; width: number; height: number } {
  if (frames.length === 0) {
    return { data: new Uint8ClampedArray(0), width: 0, height: 0 };
  }
  if (frames.length === 1) {
    return { data: new Uint8ClampedArray(frames[0]), width: frameWidth, height };
  }

  const overlapPx = Math.max(4, Math.min(Math.floor(frameWidth * 0.45), Math.round(frameWidth * overlapRatio)));
  const stride = frameWidth - overlapPx;
  const totalWidth = frameWidth + stride * (frames.length - 1);
  const out = new Uint8ClampedArray(totalWidth * height * 4);
  const weightMap = new Float32Array(totalWidth * height);

  for (let f = 0; f < frames.length; f++) {
    const src = frames[f];
    const startX = f * stride;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < frameWidth; x++) {
        let w = 1;
        if (f > 0 && x < overlapPx) {
          w = x / overlapPx;
        }
        if (f < frames.length - 1 && x >= frameWidth - overlapPx) {
          const rightW = (frameWidth - 1 - x) / overlapPx;
          w = Math.min(w, Math.max(0.01, rightW));
        }
        const gx = startX + x;
        const si = (y * frameWidth + x) * 4;
        const gi = y * totalWidth + gx;
        const g4 = gi * 4;
        const prevW = weightMap[gi];
        const nextW = prevW + w;
        if (prevW === 0) {
          out[g4] = src[si];
          out[g4 + 1] = src[si + 1];
          out[g4 + 2] = src[si + 2];
          out[g4 + 3] = src[si + 3];
        } else {
          out[g4] = Math.round((out[g4] * prevW + src[si] * w) / nextW);
          out[g4 + 1] = Math.round((out[g4 + 1] * prevW + src[si + 1] * w) / nextW);
          out[g4 + 2] = Math.round((out[g4 + 2] * prevW + src[si + 2] * w) / nextW);
          out[g4 + 3] = Math.round((out[g4 + 3] * prevW + src[si + 3] * w) / nextW);
        }
        weightMap[gi] = nextW;
      }
    }
  }

  return { data: out, width: totalWidth, height };
}



