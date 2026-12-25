import { canvasToDataUrlAsync, loadImageElement } from './samplePhotos';
import {
  clusterBackgroundPaletteLab,
  decontaminateAlphaEdges,
  fastGuidedFilterGray,
  labDeltaE,
  srgbToLab as srgbToLabMatte,
} from './highSpeedEngine';
import {
  BezierAnchor,
  CropRect,
  GradientColorMode,
  GradientType,
  LayerItem,
  PatternStampPreset,
  PerspectiveQuad,
  ResolutionEnhanceOptions,
  ResolutionEnhancePresetId,
  ResolutionScaleMode,
  SelectionRect,
  ToolId,
  TransformParams,
} from '../types/editor';

/**
 * Multi-cue perceptual CIE Lab foreground/background segmentation with
 * dominant border palette clustering, flood-connected adaptive ΔE BFS,
 * fast guided-filter alpha matting, and edge color decontamination (defringe).
 */
export function removeBackgroundBuffer(
  src: Uint8ClampedArray,
  w: number,
  h: number,
  tolerance = 36
): Uint8ClampedArray {
  const d = new Uint8ClampedArray(src);
  if (w < 2 || h < 2) return d;

  // 1. Extract multi-tone border background clusters in perceptual CIE Lab space
  const palette = clusterBackgroundPaletteLab(d, w, h, 5);
  // Map RGB-ish tolerance (0..100, default 36) to perceptual Lab ΔE threshold (~10..55)
  const labTol = Math.max(8, Math.min(60, tolerance * 0.62));
  const pxCount = w * h;

  const guideLum = new Float32Array(pxCount);
  const bgDist = new Float32Array(pxCount);
  for (let p = 0; p < pxCount; p++) {
    const i = p * 4;
    const r = d[i];
    const g = d[i + 1];
    const b = d[i + 2];
    guideLum[p] = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    const lab = srgbToLabMatte(r, g, b);
    let minD = Infinity;
    for (let c = 0; c < palette.length; c++) {
      const dist = labDeltaE(lab, palette[c]);
      if (dist < minD) minD = dist;
    }
    bgDist[p] = minD;
  }

  // 2. BFS flood fill from all 4 image edges using adaptive perceptual ΔE + center subject protection
  const visited = new Uint8Array(pxCount);
  const queue = new Int32Array(pxCount);
  let head = 0;
  let tail = 0;

  const pushIfBg = (x: number, y: number) => {
    if (x < 0 || x >= w || y < 0 || y >= h) return;
    const p = y * w + x;
    if (visited[p]) return;
    const nx = x / w - 0.5;
    const ny = y / h - 0.5;
    const centerDist = Math.sqrt(nx * nx + ny * ny);
    const adaptiveTol = centerDist < 0.28 ? labTol * 0.72 : labTol * 1.18;
    if (bgDist[p] <= adaptiveTol) {
      visited[p] = 1;
      queue[tail++] = p;
    }
  };

  for (let x = 0; x < w; x++) {
    pushIfBg(x, 0);
    pushIfBg(x, h - 1);
  }
  for (let y = 0; y < h; y++) {
    pushIfBg(0, y);
    pushIfBg(w - 1, y);
  }

  while (head < tail) {
    const p = queue[head++];
    const x = p % w;
    const y = (p - x) / w;
    pushIfBg(x + 1, y);
    pushIfBg(x - 1, y);
    pushIfBg(x, y + 1);
    pushIfBg(x, y - 1);
  }

  // 3. Build initial foreground alpha matte + refine narrow transition band with Fast Guided Filter
  const rawAlpha = new Float32Array(pxCount);
  for (let p = 0; p < pxCount; p++) {
    rawAlpha[p] = visited[p] === 1 ? 0 : 1;
  }
  const guideRadius = Math.max(1, Math.min(4, Math.round(Math.min(w, h) / 48)));
  const refined = w >= 8 && h >= 8
    ? fastGuidedFilterGray(guideLum, rawAlpha, w, h, guideRadius, 0.004)
    : rawAlpha;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const p = y * w + x;
      const isEdgeBand =
        (x > 0 && visited[p - 1] !== visited[p]) ||
        (x < w - 1 && visited[p + 1] !== visited[p]) ||
        (y > 0 && visited[p - w] !== visited[p]) ||
        (y < h - 1 && visited[p + w] !== visited[p]);

      if (visited[p] === 1) {
        d[p * 4 + 3] = isEdgeBand ? Math.round(Math.min(0.45, refined[p]) * 255) : 0;
      } else if (isEdgeBand) {
        const edgeA = Math.max(0.28, Math.min(1, refined[p] * 1.15));
        d[p * 4 + 3] = Math.round(d[p * 4 + 3] * edgeA);
      }
    }
  }

  // 4. Color decontamination (defringe halo removal on semi-transparent boundary pixels)
  return decontaminateAlphaEdges(d, w, h, 0.68);
}

/**
 * Edge-seeded foreground/background segmentation producing an alpha-cutout PNG data URL.
 * Offloads heavy BFS segmentation to a background Web Worker when available.
 */
export async function removeBackgroundOffline(
  sourceDataUrl: string,
  tolerance = 36
): Promise<string> {
  const img = await loadImageElement(sourceDataUrl);
  const w = img.naturalWidth || img.width;
  const h = img.naturalHeight || img.height;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Canvas 2D context unavailable');
  ctx.drawImage(img, 0, 0, w, h);

  const imgData = ctx.getImageData(0, 0, w, h);
  const { runExternalMattingIfAvailable } = await import('./localNeuralModels');
  const neuralOut = await runExternalMattingIfAvailable(imgData.data, w, h);
  if (neuralOut) {
    ctx.putImageData(new ImageData(new Uint8ClampedArray(neuralOut), w, h), 0, 0);
    return canvasToDataUrlAsync(canvas, 'image/png');
  }
  const { removeBackgroundAsync } = await import('../preset-engine/workerClient');
  const processed = await removeBackgroundAsync(imgData.data, w, h, tolerance);
  ctx.putImageData(new ImageData(new Uint8ClampedArray(processed), w, h), 0, 0);
  return canvasToDataUrlAsync(canvas, 'image/png');
}

/**
 * Replaces the background behind a transparent subject or replaces top sky gradient
 */
export async function applyBackgroundBackdrop(
  foregroundDataUrl: string,
  backdropType: 'studio-white' | 'obsidian-dark' | 'sunset-gradient' | 'ocean-slate'
): Promise<string> {
  const img = await loadImageElement(foregroundDataUrl);
  const w = img.naturalWidth || img.width;
  const h = img.naturalHeight || img.height;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable');

  if (backdropType === 'studio-white') {
    const grad = ctx.createRadialGradient(w * 0.5, h * 0.45, w * 0.1, w * 0.5, h * 0.5, w * 0.8);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(1, '#e4e4e7');
    ctx.fillStyle = grad;
  } else if (backdropType === 'obsidian-dark') {
    const grad = ctx.createRadialGradient(w * 0.5, h * 0.4, w * 0.08, w * 0.5, h * 0.5, w * 0.8);
    grad.addColorStop(0, '#27272a');
    grad.addColorStop(1, '#09090b');
    ctx.fillStyle = grad;
  } else if (backdropType === 'sunset-gradient') {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#1e1b4b');
    grad.addColorStop(0.55, '#b45309');
    grad.addColorStop(1, '#fcd34d');
    ctx.fillStyle = grad;
  } else {
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, '#0f172a');
    grad.addColorStop(1, '#164e63');
    ctx.fillStyle = grad;
  }

  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(img, 0, 0, w, h);
  return canvasToDataUrlAsync(canvas, 'image/png');
}

function sampleSkyPresetGradientRow(
  skyPreset: 'golden-sunset' | 'azure-day' | 'dramatic-dusk',
  t: number
): [number, number, number] {
  const stops: Array<{ pos: number; rgb: [number, number, number] }> =
    skyPreset === 'golden-sunset'
      ? [
          { pos: 0, rgb: [30, 41, 59] },
          { pos: 0.45, rgb: [194, 65, 12] },
          { pos: 1, rgb: [253, 230, 138] },
        ]
      : skyPreset === 'azure-day'
      ? [
          { pos: 0, rgb: [3, 105, 161] },
          { pos: 0.55, rgb: [56, 189, 248] },
          { pos: 1, rgb: [224, 242, 254] },
        ]
      : [
          { pos: 0, rgb: [15, 23, 42] },
          { pos: 0.5, rgb: [67, 56, 202] },
          { pos: 1, rgb: [244, 114, 182] },
        ];

  const clamped = Math.max(0, Math.min(1, t));
  if (clamped <= stops[1].pos) {
    const localT = clamped / Math.max(0.0001, stops[1].pos);
    return [
      Math.round(stops[0].rgb[0] + (stops[1].rgb[0] - stops[0].rgb[0]) * localT),
      Math.round(stops[0].rgb[1] + (stops[1].rgb[1] - stops[0].rgb[1]) * localT),
      Math.round(stops[0].rgb[2] + (stops[1].rgb[2] - stops[0].rgb[2]) * localT),
    ];
  }
  const localT = (clamped - stops[1].pos) / Math.max(0.0001, 1 - stops[1].pos);
  return [
    Math.round(stops[1].rgb[0] + (stops[2].rgb[0] - stops[1].rgb[0]) * localT),
    Math.round(stops[1].rgb[1] + (stops[2].rgb[1] - stops[1].rgb[1]) * localT),
    Math.round(stops[1].rgb[2] + (stops[2].rgb[2] - stops[1].rgb[2]) * localT),
  ];
}

/**
 * Pure RGBA buffer sky replacement in top bright region with natural horizon feathering.
 */
export function replaceSkyBuffer(
  src: Uint8ClampedArray,
  w: number,
  h: number,
  skyPreset: 'golden-sunset' | 'azure-day' | 'dramatic-dusk'
): Uint8ClampedArray {
  const d = new Uint8ClampedArray(src);
  const skyLimit = Math.floor(h * 0.62);
  const gradSpan = Math.max(1, h * 0.65);

  for (let y = 0; y < skyLimit; y++) {
    const verticalFalloff = 1 - y / Math.max(1, h * 0.62);
    const [skyR, skyG, skyB] = sampleSkyPresetGradientRow(skyPreset, y / gradSpan);
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const lum = (0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]) / 255;
      const isSkyLike = lum > 0.52 || (d[i + 2] > d[i] + 10 && lum > 0.35);
      if (isSkyLike) {
        const blend = Math.min(0.88, (lum - 0.3) * 1.35 * verticalFalloff);
        if (blend > 0) {
          d[i] = Math.round(d[i] * (1 - blend) + skyR * blend);
          d[i + 1] = Math.round(d[i + 1] * (1 - blend) + skyG * blend);
          d[i + 2] = Math.round(d[i + 2] * (1 - blend) + skyB * blend);
        }
      }
    }
  }
  return d;
}

/**
 * Sky replacement in top bright region with natural horizon feathering (Worker-offloaded).
 */
export async function replaceSkyOffline(
  sourceDataUrl: string,
  skyPreset: 'golden-sunset' | 'azure-day' | 'dramatic-dusk'
): Promise<string> {
  const img = await loadImageElement(sourceDataUrl);
  const w = img.naturalWidth || img.width;
  const h = img.naturalHeight || img.height;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Canvas 2D context unavailable');
  ctx.drawImage(img, 0, 0, w, h);

  const baseData = ctx.getImageData(0, 0, w, h);
  const { replaceSkyAsync } = await import('../preset-engine/workerClient');
  const processed = await replaceSkyAsync(baseData.data, w, h, skyPreset);
  ctx.putImageData(new ImageData(new Uint8ClampedArray(processed), w, h), 0, 0);
  return canvasToDataUrlAsync(canvas, 'image/png');
}

/**
 * Maps a normalized coordinate (0..1) on the cropped/transformed display canvas
 * back to normalized coordinates (0..1) in the underlying document canvas space.
 */
export function mapDisplayNormToDocNorm(
  nx: number,
  ny: number,
  crop: CropRect | null,
  transform?: TransformParams
): { x: number; y: number } {
  // 1. Undo crop (display 0..1 maps onto cropped rectangle inside post-transform canvas)
  let tx = crop ? crop.x + nx * crop.width : nx;
  let ty = crop ? crop.y + ny * crop.height : ny;
  tx = Math.max(0, Math.min(1, tx));
  ty = Math.max(0, Math.min(1, ty));

  if (!transform) {
    return { x: tx, y: ty };
  }

  // 2. Undo flipH / flipV (applied in screen-oriented space around center in compositor)
  // Note: In compositor: translate(center) -> rotate(rot90 + straighten) -> scale(flipH, flipV)
  // So forward mapping: (dx, dy) -> flip -> rotate -> (tx, ty)
  // Therefore inverse: (tx, ty) -> unrotate -> unflip -> (dx, dy)
  const totalDeg = (transform.rotation90 ?? 0) + (transform.straighten ?? 0);
  const rad = (-totalDeg * Math.PI) / 180;
  const cx = tx - 0.5;
  const cy = ty - 0.5;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  let rx = cx * cos - cy * sin;
  let ry = cx * sin + cy * cos;

  if (transform.flipH) rx = -rx;
  if (transform.flipV) ry = -ry;

  return {
    x: Math.max(0, Math.min(1, rx + 0.5)),
    y: Math.max(0, Math.min(1, ry + 0.5)),
  };
}

export function mapDisplayNormPointsToDocNorm(
  points: Array<{ x: number; y: number }>,
  crop: CropRect | null,
  transform?: TransformParams
): Array<{ x: number; y: number }> {
  return points.map((p) => mapDisplayNormToDocNorm(p.x, p.y, crop, transform));
}

export function isPointInPolygon(
  px: number,
  py: number,
  polygon: Array<{ x: number; y: number }>
): boolean {
  if (polygon.length < 3) return false;
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const xi = polygon[i].x;
    const yi = polygon[i].y;
    const xj = polygon[j].x;
    const yj = polygon[j].y;
    const intersect =
      yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export function isPointInSelection(
  nx: number,
  ny: number,
  selection: SelectionRect | null
): boolean {
  if (!selection) return false;
  if (
    nx < selection.x ||
    nx > selection.x + selection.width ||
    ny < selection.y ||
    ny > selection.y + selection.height
  ) {
    return false;
  }
  if (selection.shape === 'ellipse') {
    const rx = Math.max(0.0005, selection.width * 0.5);
    const ry = Math.max(0.0005, selection.height * 0.5);
    const cx = selection.x + rx;
    const cy = selection.y + ry;
    const dx = (nx - cx) / rx;
    const dy = (ny - cy) / ry;
    return dx * dx + dy * dy <= 1;
  }
  if (selection.shape === 'lasso' && selection.points && selection.points.length >= 3) {
    return isPointInPolygon(nx, ny, selection.points);
  }
  if (selection.alphaMask) {
    const { width, height, alpha } = selection.alphaMask;
    const ox = selection.maskOffsetX ?? 0;
    const oy = selection.maskOffsetY ?? 0;
    const px = Math.floor((nx - ox) * width);
    const py = Math.floor((ny - oy) * height);
    if (px < 0 || px >= width || py < 0 || py >= height) return false;
    return alpha[py * width + px] >= 12;
  }
  if (selection.shape === 'wand' && selection.wandMask) {
    const { width, height, mask } = selection.wandMask;
    const ox = selection.maskOffsetX ?? 0;
    const oy = selection.maskOffsetY ?? 0;
    const px = Math.floor((nx - ox) * width);
    const py = Math.floor((ny - oy) * height);
    if (px < 0 || px >= width || py < 0 || py >= height) return false;
    return mask[py * width + px] === 1;
  }
  return true;
}

export const SELECTION_TOOL_IDS = new Set<ToolId>([
  'marquee',
  'elliptical-marquee',
  'single-row-marquee',
  'single-column-marquee',
  'lasso',
  'polygonal-lasso',
  'magnetic-lasso',
  'quick-selection',
  'object-select',
  'magic-wand',
]);

export function isSelectionTool(tool: ToolId): boolean {
  return SELECTION_TOOL_IDS.has(tool);
}

/**
 * Translates a selection outline (rect, ellipse, lasso polygon, or masked wand/object selection)
 * by normalized delta (dx, dy), clamping so it remains within the canvas bounds.
 */
export function translateSelectionRect(
  selection: SelectionRect,
  dx: number,
  dy: number
): SelectionRect {
  const maxX = Math.max(0, 1 - selection.width);
  const maxY = Math.max(0, 1 - selection.height);
  const nextX = Math.max(0, Math.min(maxX, selection.x + dx));
  const nextY = Math.max(0, Math.min(maxY, selection.y + dy));
  const cdx = nextX - selection.x;
  const cdy = nextY - selection.y;

  if (Math.abs(cdx) < 1e-7 && Math.abs(cdy) < 1e-7) {
    return selection;
  }

  const nextPoints = selection.points
    ? selection.points.map((pt) => ({
        x: Math.max(0, Math.min(1, pt.x + cdx)),
        y: Math.max(0, Math.min(1, pt.y + cdy)),
      }))
    : undefined;

  const hasMask = Boolean(selection.maskDataUrl || selection.alphaMask || selection.wandMask);

  return {
    ...selection,
    x: nextX,
    y: nextY,
    ...(nextPoints ? { points: nextPoints } : {}),
    ...(hasMask
      ? {
          maskOffsetX: (selection.maskOffsetX ?? 0) + cdx,
          maskOffsetY: (selection.maskOffsetY ?? 0) + cdy,
        }
      : {}),
  };
}

/**
 * Builds a translucent amber visual highlight dataUrl for a Magic Wand binary mask
 */
export function createWandHighlightDataUrl(
  mask: Uint8Array,
  width: number,
  height: number
): string {
  const c = document.createElement('canvas');
  c.width = width;
  c.height = height;
  const ctx = c.getContext('2d');
  if (!ctx) return '';
  const imgData = ctx.createImageData(width, height);
  const d = imgData.data;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const p = y * width + x;
      if (!mask[p]) continue;
      const isEdge =
        x === 0 ||
        x === width - 1 ||
        y === 0 ||
        y === height - 1 ||
        !mask[p - 1] ||
        !mask[p + 1] ||
        !mask[p - width] ||
        !mask[p + width];
      const i = p * 4;
      d[i] = 245;
      d[i + 1] = 158;
      d[i + 2] = 11;
      d[i + 3] = isEdge ? 215 : 64;
    }
  }
  ctx.putImageData(imgData, 0, 0);
  return c.toDataURL('image/png');
}

/**
 * Pure RGBA buffer PatchMatch-style Content-Aware Fill & object removal inside a selection.
 * 1) Builds an inside mask + surrounding valid-pixel lookup ring.
 * 2) Initializes holes via directional boundary interpolation.
 * 3) Runs multi-pass PatchMatch Nearest-Neighbor Field (propagation + local random search over 5x5 patches
 *    strictly sourced outside the hole) and Poisson-weighted boundary feathering so textures & gradients match!
 */
export function removeObjectInpaintBuffer(
  src: Uint8ClampedArray,
  w: number,
  h: number,
  selection:
    | { x: number; y: number; width: number; height: number }
    | SelectionRect
): Uint8ClampedArray {
  const d = new Uint8ClampedArray(src);
  if (w < 4 || h < 4) return d;

  const rx = Math.max(1, Math.round(selection.x * w));
  const ry = Math.max(1, Math.round(selection.y * h));
  const rw = Math.max(4, Math.min(w - rx - 1, Math.round(selection.width * w)));
  const rh = Math.max(4, Math.min(h - ry - 1, Math.round(selection.height * h)));

  const fullSel = 'shape' in selection ? selection : null;
  const activeMask = new Uint8Array(rw * rh);
  const fullMask = new Uint8Array(w * h);

  for (let ly = 0; ly < rh; ly++) {
    const gy = ry + ly;
    const ny = gy / Math.max(1, h);
    for (let lx = 0; lx < rw; lx++) {
      const gx = rx + lx;
      const nx = gx / Math.max(1, w);
      let inside = true;
      if (fullSel?.shape === 'ellipse') {
        inside = isPointInSelection(nx, ny, fullSel);
      } else if (fullSel?.shape === 'lasso' && fullSel.points && fullSel.points.length >= 3) {
        inside = isPointInPolygon(nx, ny, fullSel.points);
      } else if (fullSel?.shape === 'wand' && fullSel.wandMask) {
        const mw = fullSel.wandMask.width;
        const mh = fullSel.wandMask.height;
        const mx = Math.max(0, Math.min(mw - 1, Math.floor(nx * mw)));
        const my = Math.max(0, Math.min(mh - 1, Math.floor(ny * mh)));
        inside = fullSel.wandMask.mask[my * mw + mx] === 1;
      }
      if (inside) {
        activeMask[ly * rw + lx] = 1;
        fullMask[gy * w + gx] = 1;
      }
    }
  }

  // 1. Seed masked pixels initially with directional edge interpolation from bounding neighbors
  for (let ly = 0; ly < rh; ly++) {
    const y = ry + ly;
    for (let lx = 0; lx < rw; lx++) {
      if (!activeMask[ly * rw + lx]) continue;
      const x = rx + lx;
      const i = (y * w + x) * 4;
      const leftIdx = (y * w + Math.max(0, rx - 2)) * 4;
      const rightIdx = (y * w + Math.min(w - 1, rx + rw + 1)) * 4;
      const topIdx = (Math.max(0, ry - 2) * w + x) * 4;
      const botIdx = (Math.min(h - 1, ry + rh + 1) * w + x) * 4;
      const tx = lx / Math.max(1, rw - 1);
      const ty = ly / Math.max(1, rh - 1);
      const horizR = src[leftIdx] * (1 - tx) + src[rightIdx] * tx;
      const horizG = src[leftIdx + 1] * (1 - tx) + src[rightIdx + 1] * tx;
      const horizB = src[leftIdx + 2] * (1 - tx) + src[rightIdx + 2] * tx;
      const vertR = src[topIdx] * (1 - ty) + src[botIdx] * ty;
      const vertG = src[topIdx + 1] * (1 - ty) + src[botIdx + 1] * ty;
      const vertB = src[topIdx + 2] * (1 - ty) + src[botIdx + 2] * ty;
      d[i] = Math.round((horizR + vertR) * 0.5);
      d[i + 1] = Math.round((horizG + vertG) * 0.5);
      d[i + 2] = Math.round((horizB + vertB) * 0.5);
    }
  }

  // Smooth initial diffusion seed (6 quick passes) so PatchMatch guides match smooth shading
  for (let pass = 0; pass < 6; pass++) {
    for (let ly = 0; ly < rh; ly++) {
      const y = ry + ly;
      for (let lx = 0; lx < rw; lx++) {
        if (!activeMask[ly * rw + lx]) continue;
        const x = rx + lx;
        const i = (y * w + x) * 4;
        const left = (y * w + Math.max(0, x - 1)) * 4;
        const right = (y * w + Math.min(w - 1, x + 1)) * 4;
        const up = (Math.max(0, y - 1) * w + x) * 4;
        const down = (Math.min(h - 1, y + 1) * w + x) * 4;
        d[i] = Math.round((d[left] + d[right] + d[up] + d[down]) * 0.25);
        d[i + 1] = Math.round((d[left + 1] + d[right + 1] + d[up + 1] + d[down + 1]) * 0.25);
        d[i + 2] = Math.round((d[left + 2] + d[right + 2] + d[up + 2] + d[down + 2]) * 0.25);
      }
    }
  }

  // 2. PatchMatch Nearest-Neighbor Field search over unmasked valid context pixels
  const candidatesX: number[] = [];
  const candidatesY: number[] = [];
  const ringMargin = Math.max(12, Math.round(Math.max(rw, rh) * 0.85));
  const minCx = Math.max(2, rx - ringMargin);
  const maxCx = Math.min(w - 3, rx + rw + ringMargin);
  const minCy = Math.max(2, ry - ringMargin);
  const maxCy = Math.min(h - 3, ry + rh + ringMargin);
  const stepC = rw * rh > 20_000 ? 2 : 1;

  for (let cy = minCy; cy <= maxCy; cy += stepC) {
    for (let cx = minCx; cx <= maxCx; cx += stepC) {
      if (
        !fullMask[cy * w + cx] &&
        !fullMask[(cy - 1) * w + (cx - 1)] &&
        !fullMask[(cy + 1) * w + (cx + 1)]
      ) {
        candidatesX.push(cx);
        candidatesY.push(cy);
      }
    }
  }

  if (candidatesX.length >= 4) {
    const holeSize = rw * rh;
    const nnX = new Int16Array(holeSize);
    const nnY = new Int16Array(holeSize);
    const nnErr = new Float32Array(holeSize);

    let seedState = 0x9e3779b9;
    const nextRand = () => {
      seedState = (seedState * 1664525 + 1013904223) >>> 0;
      return seedState / 0xffffffff;
    };

    const patchCost = (px: number, py: number, qx: number, qy: number): number => {
      if (qx < 2 || qy < 2 || qx >= w - 2 || qy >= h - 2 || fullMask[qy * w + qx]) return 1e12;
      let err = 0;
      for (let ky = -2; ky <= 2; ky += 2) {
        const sy = Math.max(0, Math.min(h - 1, py + ky));
        const ty = qy + ky;
        for (let kx = -2; kx <= 2; kx += 2) {
          const sx = Math.max(0, Math.min(w - 1, px + kx));
          const tx = qx + kx;
          const sp = (sy * w + sx) * 4;
          const tp = (ty * w + tx) * 4;
          const dr = d[sp] - src[tp];
          const dg = d[sp + 1] - src[tp + 1];
          const db = d[sp + 2] - src[tp + 2];
          // Give unmasked border pixels 2x structural anchor priority
          const weight = fullMask[sy * w + sx] ? 1 : 2.2;
          err += (dr * dr + dg * dg + db * db) * weight;
        }
      }
      return err;
    };

    for (let i = 0; i < holeSize; i++) {
      if (!activeMask[i]) continue;
      const ly = Math.floor(i / rw);
      const lx = i - ly * rw;
      const px = rx + lx;
      const py = ry + ly;
      const ci = Math.floor(nextRand() * candidatesX.length);
      nnX[i] = candidatesX[ci];
      nnY[i] = candidatesY[ci];
      nnErr[i] = patchCost(px, py, nnX[i], nnY[i]);
    }

    // 2 alternating forward/backward propagation + shrinking window random search passes
    const searchRad0 = Math.max(12, Math.round(Math.max(rw, rh)));
    for (let iter = 0; iter < 2; iter++) {
      const forward = iter % 2 === 0;
      const yStart = forward ? 0 : rh - 1;
      const yEnd = forward ? rh : -1;
      const yStep = forward ? 1 : -1;
      const xStart = forward ? 0 : rw - 1;
      const xEnd = forward ? rw : -1;
      const xStep = forward ? 1 : -1;

      for (let ly = yStart; ly !== yEnd; ly += yStep) {
        const py = ry + ly;
        for (let lx = xStart; lx !== xEnd; lx += xStep) {
          const idx = ly * rw + lx;
          if (!activeMask[idx]) continue;
          const px = rx + lx;

          // Neighbor X propagation
          const nx = lx - xStep;
          if (nx >= 0 && nx < rw && activeMask[ly * rw + nx]) {
            const candX = nnX[ly * rw + nx] + xStep;
            const candY = nnY[ly * rw + nx];
            const e = patchCost(px, py, candX, candY);
            if (e < nnErr[idx]) {
              nnErr[idx] = e;
              nnX[idx] = candX;
              nnY[idx] = candY;
            }
          }

          // Neighbor Y propagation
          const ny = ly - yStep;
          if (ny >= 0 && ny < rh && activeMask[ny * rw + lx]) {
            const candX = nnX[ny * rw + lx];
            const candY = nnY[ny * rw + lx] + yStep;
            const e = patchCost(px, py, candX, candY);
            if (e < nnErr[idx]) {
              nnErr[idx] = e;
              nnX[idx] = candX;
              nnY[idx] = candY;
            }
          }

          // Shrinking random search window
          for (let rad = searchRad0; rad >= 2; rad = rad >> 1) {
            const qx = Math.round(nnX[idx] + (nextRand() * 2 - 1) * rad);
            const qy = Math.round(nnY[idx] + (nextRand() * 2 - 1) * rad);
            const e = patchCost(px, py, qx, qy);
            if (e < nnErr[idx]) {
              nnErr[idx] = e;
              nnX[idx] = qx;
              nnY[idx] = qy;
            }
          }
        }
      }

      // Blend winning texture patch sample back into hole buffer
      for (let ly = 0; ly < rh; ly++) {
        const py = ry + ly;
        for (let lx = 0; lx < rw; lx++) {
          const idx = ly * rw + lx;
          if (!activeMask[idx]) continue;
          const sp = (py * w + (rx + lx)) * 4;
          const tp = (nnY[idx] * w + nnX[idx]) * 4;
          const alpha = iter === 0 ? 0.65 : 0.78;
          d[sp] = Math.round(d[sp] * (1 - alpha) + src[tp] * alpha);
          d[sp + 1] = Math.round(d[sp + 1] * (1 - alpha) + src[tp + 1] * alpha);
          d[sp + 2] = Math.round(d[sp + 2] * (1 - alpha) + src[tp + 2] * alpha);
        }
      }
    }

    // 3. Soft 1-pass seam relaxation at hole perimeter so patches merge invisibly
    for (let ly = 0; ly < rh; ly++) {
      const y = ry + ly;
      for (let lx = 0; lx < rw; lx++) {
        if (!activeMask[ly * rw + lx]) continue;
        const x = rx + lx;
        const i = (y * w + x) * 4;
        const left = (y * w + Math.max(0, x - 1)) * 4;
        const right = (y * w + Math.min(w - 1, x + 1)) * 4;
        const up = (Math.max(0, y - 1) * w + x) * 4;
        const down = (Math.min(h - 1, y + 1) * w + x) * 4;
        d[i] = Math.round(d[i] * 0.5 + (d[left] + d[right] + d[up] + d[down]) * 0.125);
        d[i + 1] = Math.round(d[i + 1] * 0.5 + (d[left + 1] + d[right + 1] + d[up + 1] + d[down + 1]) * 0.125);
        d[i + 2] = Math.round(d[i + 2] * 0.5 + (d[left + 2] + d[right + 2] + d[up + 2] + d[down + 2]) * 0.125);
      }
    }
  }

  return d;
}

/**
 * Content-aware object removal / healing inpainting inside a selection (Worker-offloaded).
 */
export async function removeObjectInpaintOffline(
  sourceDataUrl: string,
  selection:
    | { x: number; y: number; width: number; height: number }
    | SelectionRect
): Promise<string> {
  const img = await loadImageElement(sourceDataUrl);
  const w = img.naturalWidth || img.width;
  const h = img.naturalHeight || img.height;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Canvas 2D context unavailable');
  ctx.drawImage(img, 0, 0, w, h);

  const imgData = ctx.getImageData(0, 0, w, h);
  const { removeObjectInpaintAsync } = await import('../preset-engine/workerClient');
  const processed = await removeObjectInpaintAsync(imgData.data, w, h, selection);
  ctx.putImageData(new ImageData(new Uint8ClampedArray(processed), w, h), 0, 0);
  return canvasToDataUrlAsync(canvas, 'image/png');
}

/**
 * Real texture-aware Spot Healing stroke synthesis.
 * Samples pixels from the surrounding outer ring (or custom source offset) and blends
 * into an output RGBA layer buffer with smooth radial feathering.
 */
export function synthesizeHealingLayerBuffer(
  sourcePixels: Uint8ClampedArray,
  width: number,
  height: number,
  points: Array<{ x: number; y: number }>,
  brushSizePx: number,
  opacity: number,
  customSource?: { x: number; y: number } | null
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(width * height * 4);
  if (points.length === 0) return out;

  const radius = Math.max(3, brushSizePx * 0.55);
  const alphaScale = Math.max(0.15, Math.min(1, opacity / 100));

  // Build distance-to-stroke-segment mask in bounding region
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

  const srcDx = customSource ? (customSource.x - points[0].x) * width : 0;
  const srcDy = customSource ? (customSource.y - points[0].y) * height : 0;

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
        const projX = a.x + abx * t;
        const projY = a.y + aby * t;
        const dx = x - projX;
        const dy = y - projY;
        const dSq = dx * dx + dy * dy;
        if (dSq < minDistSq) minDistSq = dSq;
      }

      const dist = Math.sqrt(minDistSq);
      if (dist > radius) continue;

      const falloff = Math.pow(Math.max(0, 1 - dist / radius), 0.85) * alphaScale;
      const outIdx = (y * width + x) * 4;

      if (customSource) {
        const sx = Math.max(0, Math.min(width - 1, Math.round(x + srcDx)));
        const sy = Math.max(0, Math.min(height - 1, Math.round(y + srcDy)));
        const sIdx = (sy * width + sx) * 4;
        out[outIdx] = sourcePixels[sIdx];
        out[outIdx + 1] = sourcePixels[sIdx + 1];
        out[outIdx + 2] = sourcePixels[sIdx + 2];
        out[outIdx + 3] = Math.round(255 * falloff);
      } else {
        // Multi-angle ring sampling outside the brush radius so textures blend naturally
        const ringOffset = Math.max(4, Math.round(radius * 1.35));
        let sumR = 0;
        let sumG = 0;
        let sumB = 0;
        let count = 0;
        const angles = 8;
        for (let a = 0; a < angles; a++) {
          const theta = (a * Math.PI * 2) / angles;
          const sx = Math.max(0, Math.min(width - 1, Math.round(x + Math.cos(theta) * ringOffset)));
          const sy = Math.max(0, Math.min(height - 1, Math.round(y + Math.sin(theta) * ringOffset)));
          const sIdx = (sy * width + sx) * 4;
          sumR += sourcePixels[sIdx];
          sumG += sourcePixels[sIdx + 1];
          sumB += sourcePixels[sIdx + 2];
          count++;
        }
        out[outIdx] = Math.round(sumR / count);
        out[outIdx + 1] = Math.round(sumG / count);
        out[outIdx + 2] = Math.round(sumB / count);
        out[outIdx + 3] = Math.round(255 * falloff);
      }
    }
  }

  return applyPoissonSeamlessBlendBuffer(sourcePixels, out, width, height, {
    minX,
    maxX,
    minY,
    maxY,
    iterations: 10,
  });
}

/**
 * Discrete Poisson / Laplace gradient-domain solver that preserves patch texture gradients
 * while matching ambient color and illumination at the boundary of healed/patched pixels.
 */
export function applyPoissonSeamlessBlendBuffer(
  targetPixels: Uint8ClampedArray,
  patchPixels: Uint8ClampedArray,
  width: number,
  height: number,
  opts?: {
    minX?: number;
    maxX?: number;
    minY?: number;
    maxY?: number;
    iterations?: number;
  }
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(patchPixels);
  if (width < 3 || height < 3) return out;

  const minX = Math.max(1, opts?.minX ?? 1);
  const maxX = Math.min(width - 2, opts?.maxX ?? width - 2);
  const minY = Math.max(1, opts?.minY ?? 1);
  const maxY = Math.min(height - 2, opts?.maxY ?? height - 2);
  const iterations = Math.max(2, Math.min(24, opts?.iterations ?? 10));

  const rw = maxX - minX + 1;
  const rh = maxY - minY + 1;
  if (rw <= 0 || rh <= 0) return out;

  const curR = new Float32Array(rw * rh);
  const curG = new Float32Array(rw * rh);
  const curB = new Float32Array(rw * rh);
  const lapR = new Float32Array(rw * rh);
  const lapG = new Float32Array(rw * rh);
  const lapB = new Float32Array(rw * rh);
  const inside = new Uint8Array(rw * rh);

  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const li = (y - minY) * rw + (x - minX);
      const p4 = (y * width + x) * 4;
      const onRoiBorder = x === minX || x === maxX || y === minY || y === maxY;
      const alpha = patchPixels[p4 + 3];
      if (alpha > 12 && !onRoiBorder) {
        inside[li] = 1;
        curR[li] = patchPixels[p4];
        curG[li] = patchPixels[p4 + 1];
        curB[li] = patchPixels[p4 + 2];

        const pUp = ((y - 1) * width + x) * 4;
        const pDn = ((y + 1) * width + x) * 4;
        const pLf = (y * width + (x - 1)) * 4;
        const pRt = (y * width + (x + 1)) * 4;
        // Source guidance gradient Laplacian (masked by patch alpha)
        const s0r = patchPixels[p4];
        const s0g = patchPixels[p4 + 1];
        const s0b = patchPixels[p4 + 2];
        const nR = (patchPixels[pUp + 3] > 0 ? patchPixels[pUp] : s0r) +
                   (patchPixels[pDn + 3] > 0 ? patchPixels[pDn] : s0r) +
                   (patchPixels[pLf + 3] > 0 ? patchPixels[pLf] : s0r) +
                   (patchPixels[pRt + 3] > 0 ? patchPixels[pRt] : s0r);
        const nG = (patchPixels[pUp + 3] > 0 ? patchPixels[pUp + 1] : s0g) +
                   (patchPixels[pDn + 3] > 0 ? patchPixels[pDn + 1] : s0g) +
                   (patchPixels[pLf + 3] > 0 ? patchPixels[pLf + 1] : s0g) +
                   (patchPixels[pRt + 3] > 0 ? patchPixels[pRt + 1] : s0g);
        const nB = (patchPixels[pUp + 3] > 0 ? patchPixels[pUp + 2] : s0b) +
                   (patchPixels[pDn + 3] > 0 ? patchPixels[pDn + 2] : s0b) +
                   (patchPixels[pLf + 3] > 0 ? patchPixels[pLf + 2] : s0b) +
                   (patchPixels[pRt + 3] > 0 ? patchPixels[pRt + 2] : s0b);
        lapR[li] = 4 * s0r - nR;
        lapG[li] = 4 * s0g - nG;
        lapB[li] = 4 * s0b - nB;
      } else {
        curR[li] = targetPixels[p4];
        curG[li] = targetPixels[p4 + 1];
        curB[li] = targetPixels[p4 + 2];
      }
    }
  }

  // Gauss-Seidel SOR Poisson relaxation over interior pixels with Dirichlet target boundaries
  const omega = 1.55;
  for (let it = 0; it < iterations; it++) {
    for (let ry = 1; ry < rh - 1; ry++) {
      for (let rx = 1; rx < rw - 1; rx++) {
        const li = ry * rw + rx;
        if (!inside[li]) continue;
        const gsR = (curR[li - 1] + curR[li + 1] + curR[li - rw] + curR[li + rw] + lapR[li]) * 0.25;
        const gsG = (curG[li - 1] + curG[li + 1] + curG[li - rw] + curG[li + rw] + lapG[li]) * 0.25;
        const gsB = (curB[li - 1] + curB[li + 1] + curB[li - rw] + curB[li + rw] + lapB[li]) * 0.25;
        curR[li] = Math.max(0, Math.min(255, curR[li] + omega * (gsR - curR[li])));
        curG[li] = Math.max(0, Math.min(255, curG[li] + omega * (gsG - curG[li])));
        curB[li] = Math.max(0, Math.min(255, curB[li] + omega * (gsB - curB[li])));
      }
    }
  }

  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const li = (y - minY) * rw + (x - minX);
      if (!inside[li]) continue;
      const p4 = (y * width + x) * 4;
      const aNorm = patchPixels[p4 + 3] / 255;
      out[p4] = Math.max(0, Math.min(255, Math.round(curR[li] * aNorm + patchPixels[p4] * (1 - aNorm))));
      out[p4 + 1] = Math.max(0, Math.min(255, Math.round(curG[li] * aNorm + patchPixels[p4 + 1] * (1 - aNorm))));
      out[p4 + 2] = Math.max(0, Math.min(255, Math.round(curB[li] * aNorm + patchPixels[p4 + 2] * (1 - aNorm))));
    }
  }

  return out;
}

/**
 * Real surface-preserving bilateral soften retouch stroke buffer.
 * Smooths skin blotches and noise while preserving sharp edges.
 */
export function synthesizeRetouchLayerBuffer(
  sourcePixels: Uint8ClampedArray,
  width: number,
  height: number,
  points: Array<{ x: number; y: number }>,
  brushSizePx: number,
  opacity: number
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(width * height * 4);
  if (points.length === 0) return out;

  const radius = Math.max(3, brushSizePx * 0.55);
  const alphaScale = Math.max(0.15, Math.min(1, opacity / 100));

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

  const rangeSigmaSq = 2 * 48 * 48;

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
        const projX = a.x + abx * t;
        const projY = a.y + aby * t;
        const dx = x - projX;
        const dy = y - projY;
        const dSq = dx * dx + dy * dy;
        if (dSq < minDistSq) minDistSq = dSq;
      }

      const dist = Math.sqrt(minDistSq);
      if (dist > radius) continue;

      const cIdx = (y * width + x) * 4;
      const cr = sourcePixels[cIdx];
      const cg = sourcePixels[cIdx + 1];
      const cb = sourcePixels[cIdx + 2];

      let wSum = 0;
      let accR = 0;
      let accG = 0;
      let accB = 0;
      for (let ky = -2; ky <= 2; ky++) {
        const sy = Math.max(0, Math.min(height - 1, y + ky));
        for (let kx = -2; kx <= 2; kx++) {
          const sx = Math.max(0, Math.min(width - 1, x + kx));
          const sIdx = (sy * width + sx) * 4;
          const sr = sourcePixels[sIdx];
          const sg = sourcePixels[sIdx + 1];
          const sb = sourcePixels[sIdx + 2];
          const colorDiffSq =
            ((sr - cr) * (sr - cr) + (sg - cg) * (sg - cg) + (sb - cb) * (sb - cb)) / 3;
          const weight = Math.exp(-colorDiffSq / rangeSigmaSq);
          wSum += weight;
          accR += sr * weight;
          accG += sg * weight;
          accB += sb * weight;
        }
      }

      const falloff = Math.pow(Math.max(0, 1 - dist / radius), 0.75) * alphaScale * 0.85;
      out[cIdx] = Math.max(0, Math.min(255, Math.round(accR / wSum + 4)));
      out[cIdx + 1] = Math.max(0, Math.min(255, Math.round(accG / wSum + 4)));
      out[cIdx + 2] = Math.max(0, Math.min(255, Math.round(accB / wSum + 4)));
      out[cIdx + 3] = Math.round(255 * falloff);
    }
  }

  return out;
}

/**
 * Unsharp-mask detail sharpening brush stroke buffer.
 * Enhances local micro-contrast and crispness along the stroke without affecting surrounding areas.
 */
export function synthesizeSharpenLayerBuffer(
  sourcePixels: Uint8ClampedArray,
  width: number,
  height: number,
  points: Array<{ x: number; y: number }>,
  brushSizePx: number,
  opacity: number
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(width * height * 4);
  if (points.length === 0) return out;

  const radius = Math.max(3, brushSizePx * 0.55);
  const alphaScale = Math.max(0.15, Math.min(1, opacity / 100));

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

  minX = Math.max(1, minX);
  maxX = Math.min(width - 2, maxX);
  minY = Math.max(1, minY);
  maxY = Math.min(height - 2, maxY);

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

      const falloff = Math.pow(Math.max(0, 1 - dist / radius), 0.75) * alphaScale;
      const i = (y * width + x) * 4;
      const amount = 1.15 * falloff;

      for (let c = 0; c < 3; c++) {
        const center = sourcePixels[i + c];
        const avg =
          (sourcePixels[((y - 1) * width + x) * 4 + c] +
            sourcePixels[((y + 1) * width + x) * 4 + c] +
            sourcePixels[(y * width + (x - 1)) * 4 + c] +
            sourcePixels[(y * width + (x + 1)) * 4 + c]) *
          0.25;
        const sharp = center + (center - avg) * amount;
        out[i + c] = sharp < 0 ? 0 : sharp > 255 ? 255 : Math.round(sharp);
      }
      out[i + 3] = Math.round(255 * Math.min(1, falloff));
    }
  }

  return out;
}

/**
 * Directional finger-paint / smudge brush stroke buffer.
 * Pushes nearby source pixel texture smoothly along each stroke segment.
 */
export function synthesizeSmudgeLayerBuffer(
  sourcePixels: Uint8ClampedArray,
  width: number,
  height: number,
  points: Array<{ x: number; y: number }>,
  brushSizePx: number,
  opacity: number
): Uint8ClampedArray {
  const working = new Uint8ClampedArray(sourcePixels);
  const out = new Uint8ClampedArray(width * height * 4);
  if (points.length === 0) return out;

  const radius = Math.max(4, brushSizePx * 0.55);
  const strength = Math.max(0.22, Math.min(0.95, opacity / 100));
  const touched = new Uint8Array(width * height);

  const applySmudgeDab = (cx: number, cy: number, pullX: number, pullY: number) => {
    const minX = Math.max(0, Math.floor(cx - radius));
    const maxX = Math.min(width - 1, Math.ceil(cx + radius));
    const minY = Math.max(0, Math.floor(cy - radius));
    const maxY = Math.min(height - 1, Math.ceil(cy + radius));

    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        const dist = Math.hypot(x - cx, y - cy);
        if (dist > radius) continue;
        const falloff = Math.pow(1 - dist / radius, 1.15) * strength;
        const sx = Math.max(0, Math.min(width - 1, Math.round(x - pullX)));
        const sy = Math.max(0, Math.min(height - 1, Math.round(y - pullY)));
        const sIdx = (sy * width + sx) * 4;
        const dIdx = (y * width + x) * 4;
        working[dIdx] = Math.round(working[dIdx] * (1 - falloff) + working[sIdx] * falloff);
        working[dIdx + 1] = Math.round(working[dIdx + 1] * (1 - falloff) + working[sIdx + 1] * falloff);
        working[dIdx + 2] = Math.round(working[dIdx + 2] * (1 - falloff) + working[sIdx + 2] * falloff);
        touched[y * width + x] = Math.max(touched[y * width + x], Math.round(255 * Math.min(1, falloff * 1.45)));
      }
    }
  };

  if (points.length === 1) {
    applySmudgeDab(points[0].x * width, points[0].y * height, Math.max(2, radius * 0.28), 0);
  } else {
    let p0x = points[0].x * width;
    let p0y = points[0].y * height;
    let movedAny = false;
    for (let k = 1; k < points.length; k++) {
      const p1x = points[k].x * width;
      const p1y = points[k].y * height;
      const segDx = p1x - p0x;
      const segDy = p1y - p0y;
      const segLen = Math.hypot(segDx, segDy);
      if (segLen < 0.35) continue;
      movedAny = true;

      const steps = Math.max(1, Math.ceil(segLen / Math.max(2, radius * 0.32)));
      for (let s = 1; s <= steps; s++) {
        const cx = p0x + (segDx * s) / steps;
        const cy = p0y + (segDy * s) / steps;
        const pullX = (segDx / segLen) * Math.min(radius * 0.65, Math.max(2.5, segLen * 0.45));
        const pullY = (segDy / segLen) * Math.min(radius * 0.65, Math.max(2.5, segLen * 0.45));
        applySmudgeDab(cx, cy, pullX, pullY);
      }
      p0x = p1x;
      p0y = p1y;
    }
    if (!movedAny) {
      applySmudgeDab(points[0].x * width, points[0].y * height, Math.max(2, radius * 0.28), 0);
    }
  }

  for (let p = 0; p < touched.length; p++) {
    if (touched[p] > 0) {
      const i = p * 4;
      out[i] = working[i];
      out[i + 1] = working[i + 1];
      out[i + 2] = working[i + 2];
      out[i + 3] = touched[p];
    }
  }

  return out;
}

export interface ResolutionEnhancePresetDef {
  id: ResolutionEnhancePresetId;
  name: string;
  subtitle: string;
  defaultScale: ResolutionScaleMode;
  detailBoost: number;
  denoisePrepass: number;
  haloSuppression: number;
  microContrast: number;
}

export const RESOLUTION_ENHANCE_PRESETS: ResolutionEnhancePresetDef[] = [
  {
    id: 'hd-clarity',
    name: 'HD Super Clarity',
    subtitle: 'Clean 2× edge-directed upscaling for general photography',
    defaultScale: '2x',
    detailBoost: 62,
    denoisePrepass: 24,
    haloSuppression: 72,
    microContrast: 38,
  },
  {
    id: 'portrait-recover',
    name: 'Portrait HD Recover',
    subtitle: 'Crisp eyes & hair while keeping skin smooth and natural',
    defaultScale: '2x',
    detailBoost: 48,
    denoisePrepass: 48,
    haloSuppression: 82,
    microContrast: 24,
  },
  {
    id: 'text-crisp',
    name: 'Text & Scan Crisp',
    subtitle: 'Razor-sharp edge recovery for logos, graphics, and text scans',
    defaultScale: '2x',
    detailBoost: 82,
    denoisePrepass: 18,
    haloSuppression: 86,
    microContrast: 55,
  },
  {
    id: 'photo-restore',
    name: 'Artifact & Blur Rescue',
    subtitle: 'De-blocks JPEG artifacts and restores soft-focus detail at 1×/2×',
    defaultScale: '1x',
    detailBoost: 68,
    denoisePrepass: 64,
    haloSuppression: 76,
    microContrast: 34,
  },
  {
    id: 'ultra-4k-cinema',
    name: 'Ultra 4K Master',
    subtitle: 'High-definition 3840px UHD scaling with rich tonal micro-contrast',
    defaultScale: '4k',
    detailBoost: 72,
    denoisePrepass: 30,
    haloSuppression: 74,
    microContrast: 46,
  },
];

export function resolveTargetResolutionDimensions(
  srcW: number,
  srcH: number,
  scaleMode: ResolutionScaleMode
): { width: number; height: number } {
  const safeW = Math.max(1, Math.round(srcW));
  const safeH = Math.max(1, Math.round(srcH));
  const MAX_EDGE = 4096;

  let factor = 1;
  if (scaleMode === '1.5x') factor = 1.5;
  else if (scaleMode === '2x') factor = 2;
  else if (scaleMode === '4x') factor = 4;
  else if (scaleMode === '4k') {
    const longEdge = Math.max(safeW, safeH);
    factor = longEdge >= 3840 ? 1 : 3840 / longEdge;
  }

  const rawW = safeW * factor;
  const rawH = safeH * factor;
  const maxRaw = Math.max(rawW, rawH);
  if (maxRaw > MAX_EDGE) {
    const clampRatio = MAX_EDGE / maxRaw;
    return {
      width: Math.max(16, Math.round(rawW * clampRatio)),
      height: Math.max(16, Math.round(rawH * clampRatio)),
    };
  }
  return {
    width: Math.max(16, Math.round(rawW)),
    height: Math.max(16, Math.round(rawH)),
  };
}

function catmullRomWeight(x: number): number {
  const ax = Math.abs(x);
  if (ax <= 1) {
    return 1.5 * ax * ax * ax - 2.5 * ax * ax + 1;
  }
  if (ax < 2) {
    return -0.5 * ax * ax * ax + 2.5 * ax * ax - 4 * ax + 2;
  }
  return 0;
}

/**
 * Pure RGBA buffer AI-style Super-Resolution & Detail Synthesis:
 * 1) Optional edge-preserving pre-upscale denoise to avoid magnifying JPEG noise
 * 2) 4×4 Catmull-Rom Bicubic resampling (or 1:1 native pass)
 * 3) Luminance-aware unsharp detail synthesis with anti-ringing neighbor clamping & micro-contrast
 */
export function enhanceResolutionBuffer(
  src: Uint8ClampedArray,
  srcW: number,
  srcH: number,
  partialOpts?: Partial<ResolutionEnhanceOptions>
): { data: Uint8ClampedArray; width: number; height: number } {
  const preset =
    RESOLUTION_ENHANCE_PRESETS.find((p) => p.id === partialOpts?.presetId) ??
    RESOLUTION_ENHANCE_PRESETS[0];

  const opts: ResolutionEnhanceOptions = {
    scale: partialOpts?.scale ?? preset.defaultScale,
    presetId: preset.id,
    detailBoost: partialOpts?.detailBoost ?? preset.detailBoost,
    denoisePrepass: partialOpts?.denoisePrepass ?? preset.denoisePrepass,
    haloSuppression: partialOpts?.haloSuppression ?? preset.haloSuppression,
    microContrast: partialOpts?.microContrast ?? preset.microContrast,
  };

  // Step 1: Edge-preserving denoise pre-pass on source buffer
  let cleanSrc = src;
  if (opts.denoisePrepass > 4) {
    const pre = new Uint8ClampedArray(src.length);
    const denoiseStrength = Math.min(1, opts.denoisePrepass / 100);
    const sigmaColor = 14 + denoiseStrength * 34;
    const invTwoSigmaSq = 1 / (2 * sigmaColor * sigmaColor);

    for (let y = 0; y < srcH; y++) {
      for (let x = 0; x < srcW; x++) {
        const ci = (y * srcW + x) * 4;
        const cr = src[ci];
        const cg = src[ci + 1];
        const cb = src[ci + 2];
        let sumR = 0;
        let sumG = 0;
        let sumB = 0;
        let sumW = 0;

        for (let dy = -1; dy <= 1; dy++) {
          const sy = y + dy < 0 ? 0 : y + dy >= srcH ? srcH - 1 : y + dy;
          for (let dx = -1; dx <= 1; dx++) {
            const sx = x + dx < 0 ? 0 : x + dx >= srcW ? srcW - 1 : x + dx;
            const ni = (sy * srcW + sx) * 4;
            const dr = src[ni] - cr;
            const dg = src[ni + 1] - cg;
            const db = src[ni + 2] - cb;
            const distSq = dr * dr + dg * dg + db * db;
            const w = Math.exp(-distSq * invTwoSigmaSq);
            sumR += src[ni] * w;
            sumG += src[ni + 1] * w;
            sumB += src[ni + 2] * w;
            sumW += w;
          }
        }
        const blend = denoiseStrength * 0.72;
        pre[ci] = Math.round(cr * (1 - blend) + (sumR / sumW) * blend);
        pre[ci + 1] = Math.round(cg * (1 - blend) + (sumG / sumW) * blend);
        pre[ci + 2] = Math.round(cb * (1 - blend) + (sumB / sumW) * blend);
        pre[ci + 3] = src[ci + 3];
      }
    }
    cleanSrc = pre;
  }

  // Step 2: Catmull-Rom 4x4 Bicubic Super-Sampling
  const target = resolveTargetResolutionDimensions(srcW, srcH, opts.scale);
  const dstW = target.width;
  const dstH = target.height;
  const resampled = new Uint8ClampedArray(dstW * dstH * 4);

  if (dstW === srcW && dstH === srcH) {
    resampled.set(cleanSrc);
  } else {
    const scaleX = srcW / dstW;
    const scaleY = srcH / dstH;
    const wy = new Float32Array(4);
    const wx = new Float32Array(4);

    for (let y = 0; y < dstH; y++) {
      const fy = (y + 0.5) * scaleY - 0.5;
      const iy = Math.floor(fy);
      const dy = fy - iy;
      for (let m = 0; m < 4; m++) {
        wy[m] = catmullRomWeight(m - 1 - dy);
      }

      for (let x = 0; x < dstW; x++) {
        const fx = (x + 0.5) * scaleX - 0.5;
        const ix = Math.floor(fx);
        const dx = fx - ix;
        for (let n = 0; n < 4; n++) {
          wx[n] = catmullRomWeight(n - 1 - dx);
        }

        let r = 0;
        let g = 0;
        let b = 0;
        let a = 0;
        let wSum = 0;

        for (let m = 0; m < 4; m++) {
          const sy = Math.max(0, Math.min(srcH - 1, iy + m - 1));
          const wyVal = wy[m];
          for (let n = 0; n < 4; n++) {
            const sx = Math.max(0, Math.min(srcW - 1, ix + n - 1));
            const w = wyVal * wx[n];
            const si = (sy * srcW + sx) * 4;
            r += cleanSrc[si] * w;
            g += cleanSrc[si + 1] * w;
            b += cleanSrc[si + 2] * w;
            a += cleanSrc[si + 3] * w;
            wSum += w;
          }
        }

        const di = (y * dstW + x) * 4;
        const invW = wSum !== 0 ? 1 / wSum : 1;
        resampled[di] = Math.max(0, Math.min(255, Math.round(r * invW)));
        resampled[di + 1] = Math.max(0, Math.min(255, Math.round(g * invW)));
        resampled[di + 2] = Math.max(0, Math.min(255, Math.round(b * invW)));
        resampled[di + 3] = Math.max(0, Math.min(255, Math.round(a * invW)));
      }
    }
  }

  // Step 3: Anti-Ringing Unsharp Detail Synthesis & Micro-Contrast
  const detailGain = (opts.detailBoost / 100) * 1.15;
  const microGain = (opts.microContrast / 100) * 0.28;
  const clampFactor = Math.max(0.05, 1 - (opts.haloSuppression / 100) * 0.82);

  if (detailGain <= 0.01 && microGain <= 0.01) {
    return { data: resampled, width: dstW, height: dstH };
  }

  const out = new Uint8ClampedArray(resampled);
  for (let y = 1; y < dstH - 1; y++) {
    for (let x = 1; x < dstW - 1; x++) {
      const i = (y * dstW + x) * 4;
      for (let c = 0; c < 3; c++) {
        const center = resampled[i + c];
        const up = resampled[((y - 1) * dstW + x) * 4 + c];
        const down = resampled[((y + 1) * dstW + x) * 4 + c];
        const left = resampled[(y * dstW + x - 1) * 4 + c];
        const right = resampled[(y * dstW + x + 1) * 4 + c];
        const avg4 = (up + down + left + right) * 0.25;
        const diff = center - avg4;

        // Soft noise gate so flat sky gradients aren't over-sharpened
        const absDiff = Math.abs(diff);
        const gate = absDiff < 2.5 ? absDiff / 2.5 : 1;

        let nextVal = center + diff * detailGain * gate + (center - 128) * microGain * 0.35;

        // Anti-ringing neighborhood overshoot clamp
        const localMin = Math.min(center, up, down, left, right);
        const localMax = Math.max(center, up, down, left, right);
        const allowedMargin = (localMax - localMin) * clampFactor + 4;
        nextVal = Math.max(localMin - allowedMargin, Math.min(localMax + allowedMargin, nextVal));

        out[i + c] = nextVal < 0 ? 0 : nextVal > 255 ? 255 : Math.round(nextVal);
      }
    }
  }

  return { data: out, width: dstW, height: dstH };
}

/**
 * Full Super-Resolution Upscaler & Restoration entry point for canvas images (Worker-offloaded).
 */
export async function enhanceImageResolutionOffline(
  sourceDataUrl: string,
  options?: Partial<ResolutionEnhanceOptions>
): Promise<{ dataUrl: string; width: number; height: number }> {
  const img = await loadImageElement(sourceDataUrl);
  const srcW = img.naturalWidth || img.width;
  const srcH = img.naturalHeight || img.height;

  const srcCanvas = document.createElement('canvas');
  srcCanvas.width = srcW;
  srcCanvas.height = srcH;
  const sCtx = srcCanvas.getContext('2d', { willReadFrequently: true });
  if (!sCtx) throw new Error('Canvas 2D context unavailable');
  sCtx.drawImage(img, 0, 0, srcW, srcH);

  const srcData = sCtx.getImageData(0, 0, srcW, srcH);
  const { enhanceResolutionAsync } = await import('../preset-engine/workerClient');
  const enhanced = await enhanceResolutionAsync(srcData.data, srcW, srcH, options);

  const dstCanvas = document.createElement('canvas');
  dstCanvas.width = enhanced.width;
  dstCanvas.height = enhanced.height;
  const dCtx = dstCanvas.getContext('2d');
  if (!dCtx) throw new Error('Canvas 2D context unavailable');
  const outImg = new ImageData(new Uint8ClampedArray(enhanced.data), enhanced.width, enhanced.height);
  dCtx.putImageData(outImg, 0, 0);

  return {
    dataUrl: await canvasToDataUrlAsync(dstCanvas, 'image/png'),
    width: enhanced.width,
    height: enhanced.height,
  };
}

/**
 * Backward-compatible 2x Super-Resolution Upscale wrapper
 */
export async function upscaleImageOffline(sourceDataUrl: string): Promise<{ dataUrl: string; width: number; height: number }> {
  return enhanceImageResolutionOffline(sourceDataUrl, {
    scale: '2x',
    presetId: 'hd-clarity',
  });
}

/**
 * Computes a tolerance-based flood-fill mask (contiguous BFS or global color range)
 * and normalized bounding box. Used by Magic Wand selection and Paint Bucket fill tools.
 */
export function computeFloodFillRegion(
  pixels: Uint8ClampedArray,
  width: number,
  height: number,
  startX: number,
  startY: number,
  tolerance = 32,
  contiguous = true
): {
  mask: Uint8Array;
  pixelCount: number;
  bounds: { x: number; y: number; width: number; height: number };
} {
  const sx = Math.max(0, Math.min(width - 1, Math.floor(startX)));
  const sy = Math.max(0, Math.min(height - 1, Math.floor(startY)));
  const startIdx = (sy * width + sx) * 4;
  const sr = pixels[startIdx];
  const sg = pixels[startIdx + 1];
  const sb = pixels[startIdx + 2];

  const mask = new Uint8Array(width * height);
  let minX = sx;
  let maxX = sx;
  let minY = sy;
  let maxY = sy;
  let pixelCount = 0;

  const maxDistSq = tolerance * tolerance * 3;

  if (!contiguous) {
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const pos = y * width + x;
        const ni = pos * 4;
        const dr = pixels[ni] - sr;
        const dg = pixels[ni + 1] - sg;
        const db = pixels[ni + 2] - sb;
        if (dr * dr + dg * dg + db * db <= maxDistSq) {
          mask[pos] = 1;
          pixelCount++;
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
  } else {
    const queue = new Int32Array(width * height);
    let head = 0;
    let tail = 0;

    const startPos = sy * width + sx;
    mask[startPos] = 1;
    queue[tail++] = startPos;

    while (head < tail) {
      const pos = queue[head++];
      pixelCount++;
      const x = pos % width;
      const y = (pos - x) / width;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;

      const neighbors = [
        x > 0 ? pos - 1 : -1,
        x < width - 1 ? pos + 1 : -1,
        y > 0 ? pos - width : -1,
        y < height - 1 ? pos + width : -1,
      ];

      for (let k = 0; k < 4; k++) {
        const nPos = neighbors[k];
        if (nPos < 0 || mask[nPos]) continue;
        const ni = nPos * 4;
        const dr = pixels[ni] - sr;
        const dg = pixels[ni + 1] - sg;
        const db = pixels[ni + 2] - sb;
        if (dr * dr + dg * dg + db * db <= maxDistSq) {
          mask[nPos] = 1;
          queue[tail++] = nPos;
        }
      }
    }
  }

  return {
    mask,
    pixelCount,
    bounds: {
      x: minX / width,
      y: minY / height,
      width: Math.max(0.02, (maxX - minX + 1) / width),
      height: Math.max(0.02, (maxY - minY + 1) / height),
    },
  };
}

export function rgbToHexColor(r: number, g: number, b: number): string {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  return (
    '#' +
    [clamp(r), clamp(g), clamp(b)]
      .map((x) => x.toString(16).padStart(2, '0'))
      .join('')
  );
}

/**
 * Samples pixel color from a 2D canvas using Point (1x1), 3x3 Average, or 5x5 Average.
 */
export function sampleCanvasPixelColor(
  ctx: CanvasRenderingContext2D,
  px: number,
  py: number,
  sampleSize: 'point' | '3x3' | '5x5' = 'point'
): string {
  const w = ctx.canvas.width;
  const h = ctx.canvas.height;
  if (w <= 0 || h <= 0) return '#f59e0b';

  const rad = sampleSize === '5x5' ? 2 : sampleSize === '3x3' ? 1 : 0;
  const cx = Math.max(0, Math.min(w - 1, Math.floor(px)));
  const cy = Math.max(0, Math.min(h - 1, Math.floor(py)));

  const x0 = Math.max(0, cx - rad);
  const y0 = Math.max(0, cy - rad);
  const sw = Math.min(w - x0, cx + rad - x0 + 1);
  const sh = Math.min(h - y0, cy + rad - y0 + 1);
  const data = ctx.getImageData(x0, y0, sw, sh).data;

  let sr = 0;
  let sg = 0;
  let sb = 0;
  const count = sw * sh;
  for (let i = 0; i < data.length; i += 4) {
    sr += data[i];
    sg += data[i + 1];
    sb += data[i + 2];
  }
  return rgbToHexColor(sr / count, sg / count, sb / count);
}

/**
 * Applies smooth Gaussian/canvas alpha feathering to a raster canvas.
 */
export function applyFeatherToCanvas(
  srcCanvas: HTMLCanvasElement,
  featherPx: number
): HTMLCanvasElement {
  const radius = Math.max(0, Math.min(60, featherPx));
  if (radius <= 0.25) return srcCanvas;
  const w = srcCanvas.width;
  const h = srcCanvas.height;

  const alphaMask = document.createElement('canvas');
  alphaMask.width = w;
  alphaMask.height = h;
  const aCtx = alphaMask.getContext('2d');
  if (!aCtx) return srcCanvas;
  aCtx.filter = `blur(${radius.toFixed(1)}px)`;
  aCtx.drawImage(srcCanvas, 0, 0);
  aCtx.filter = 'none';

  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  const oCtx = out.getContext('2d');
  if (!oCtx) return srcCanvas;
  oCtx.drawImage(srcCanvas, 0, 0);
  oCtx.globalCompositeOperation = 'destination-in';
  oCtx.drawImage(alphaMask, 0, 0);
  oCtx.globalCompositeOperation = 'source-over';
  return out;
}

/**
 * Traces a cubic Bezier anchor sequence (normalized 0..1 coordinates) onto a 2D canvas context.
 */
export function drawBezierPathOnContext(
  ctx: CanvasRenderingContext2D,
  points: Array<{ x: number; y: number; inX?: number; inY?: number; outX?: number; outY?: number }>,
  width: number,
  height: number,
  closed = true
): void {
  if (points.length === 0) return;
  ctx.beginPath();
  ctx.moveTo(points[0].x * width, points[0].y * height);
  const len = points.length;
  const segCount = closed ? len : len - 1;
  for (let i = 0; i < segCount; i++) {
    const a = points[i];
    const b = points[(i + 1) % len];
    const hasCubic =
      a.outX !== undefined ||
      a.outY !== undefined ||
      b.inX !== undefined ||
      b.inY !== undefined;
    if (hasCubic) {
      const cp1x = (a.outX ?? a.x) * width;
      const cp1y = (a.outY ?? a.y) * height;
      const cp2x = (b.inX ?? b.x) * width;
      const cp2y = (b.inY ?? b.y) * height;
      ctx.bezierCurveTo(cp1x, cp1y, cp2x, cp2y, b.x * width, b.y * height);
    } else {
      ctx.lineTo(b.x * width, b.y * height);
    }
  }
  if (closed && len >= 3) ctx.closePath();
}

export function decontaminateEdgeColorsBuffer(
  pixels: Uint8ClampedArray,
  alphaBuffer: Uint8ClampedArray,
  width: number,
  height: number
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(pixels);
  const searchRad = 4;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = y * width + x;
      const a = alphaBuffer[idx];
      if (a <= 10 || a >= 238) continue;

      let bestWeight = 0;
      let sumR = 0;
      let sumG = 0;
      let sumB = 0;
      for (let ky = -searchRad; ky <= searchRad; ky++) {
        const sy = y + ky;
        if (sy < 0 || sy >= height) continue;
        for (let kx = -searchRad; kx <= searchRad; kx++) {
          const sx = x + kx;
          if (sx < 0 || sx >= width) continue;
          const nIdx = sy * width + sx;
          if (alphaBuffer[nIdx] < 240) continue;
          const distSq = kx * kx + ky * ky + 0.5;
          const w = 1 / distSq;
          const p4 = nIdx * 4;
          sumR += pixels[p4] * w;
          sumG += pixels[p4 + 1] * w;
          sumB += pixels[p4 + 2] * w;
          bestWeight += w;
        }
      }
      if (bestWeight > 0) {
        const blend = Math.min(0.82, 1 - a / 255);
        const p4 = idx * 4;
        out[p4] = Math.round(pixels[p4] * (1 - blend) + (sumR / bestWeight) * blend);
        out[p4 + 1] = Math.round(pixels[p4 + 1] * (1 - blend) + (sumG / bestWeight) * blend);
        out[p4 + 2] = Math.round(pixels[p4 + 2] * (1 - blend) + (sumB / bestWeight) * blend);
      }
    }
  }
  return out;
}

/**
 * Computes a refined grayscale/alpha matte buffer (0..255 per pixel) for Select & Mask
 * with Edge Radius, Smooth, Feather, Contrast, Shift Edge (-100..+100), and Hair/Fur Edge Boost.
 */
export function computeSelectAndMaskBuffer(
  pixels: Uint8ClampedArray,
  width: number,
  height: number,
  selection: SelectionRect,
  opts: {
    edgeRadius: number; // 0..25
    smooth: number; // 0..20
    feather: number; // 0..25
    contrast: number; // 0..100
    shiftEdge: number; // -100..100
    hairEdgeBoost?: number; // 0..100
    invert?: boolean;
  }
): {
  alphaBuffer: Uint8ClampedArray;
  rgbaOverlay: Uint8ClampedArray;
} {
  const n = width * height;
  let matte = new Float32Array(n);

  // 1. Seed base matte from selection shape
  for (let y = 0; y < height; y++) {
    const ny = (y + 0.5) / height;
    for (let x = 0; x < width; x++) {
      const nx = (x + 0.5) / width;
      matte[y * width + x] = isPointInSelection(nx, ny, selection) ? 1 : 0;
    }
  }

  // 2. Smooth & Edge-aware border snap + Hair/Fur wispy color-contrast matte refinement
  const smoothSteps = Math.max(0, Math.round(opts.smooth / 4));
  const edgeRad = Math.max(0, Math.round(opts.edgeRadius));
  const hairBoost = Math.max(0, Math.min(100, opts.hairEdgeBoost ?? 0)) / 100;
  if (smoothSteps > 0 || edgeRad > 0 || hairBoost > 0.01) {
    const blurRad = Math.max(
      1,
      Math.min(9, Math.round((opts.smooth + opts.edgeRadius + hairBoost * 8) * 0.35))
    );
    const next = new Float32Array(n);
    const sigmaSq = Math.max(220, 784 - hairBoost * 420);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const p = y * width + x;
        const centerVal = matte[p];
        let sum = 0;
        let wSum = 0;
        const idxC = p * 4;
        const lumC = 0.299 * pixels[idxC] + 0.587 * pixels[idxC + 1] + 0.114 * pixels[idxC + 2];

        for (let ky = -blurRad; ky <= blurRad; ky += Math.max(1, Math.floor(blurRad / 2))) {
          const sy = Math.max(0, Math.min(height - 1, y + ky));
          for (let kx = -blurRad; kx <= blurRad; kx += Math.max(1, Math.floor(blurRad / 2))) {
            const sx = Math.max(0, Math.min(width - 1, x + kx));
            const sp = sy * width + sx;
            let w = 1;
            if (edgeRad > 0 || hairBoost > 0.01) {
              const idxS = sp * 4;
              const lumS = 0.299 * pixels[idxS] + 0.587 * pixels[idxS + 1] + 0.114 * pixels[idxS + 2];
              const diff = Math.abs(lumS - lumC);
              w = Math.exp(-(diff * diff) / (2 * sigmaSq));
            }
            sum += matte[sp] * w;
            wSum += w;
          }
        }
        const blended = wSum > 0 ? sum / wSum : centerVal;
        next[p] = hairBoost > 0.01 ? blended * (1 - hairBoost * 0.18) + centerVal * (hairBoost * 0.18) : blended;
      }
    }
    matte = next;
  }

  // 3. Feather pass (separable box blur approximation)
  const featherRad = Math.max(0, Math.min(18, Math.round(opts.feather * 0.6)));
  if (featherRad > 0) {
    const horiz = new Float32Array(n);
    const vert = new Float32Array(n);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        let sum = 0;
        let cnt = 0;
        const x0 = Math.max(0, x - featherRad);
        const x1 = Math.min(width - 1, x + featherRad);
        for (let sx = x0; sx <= x1; sx++) {
          sum += matte[y * width + sx];
          cnt++;
        }
        horiz[y * width + x] = sum / cnt;
      }
    }
    for (let y = 0; y < height; y++) {
      const y0 = Math.max(0, y - featherRad);
      const y1 = Math.min(height - 1, y + featherRad);
      for (let x = 0; x < width; x++) {
        let sum = 0;
        let cnt = 0;
        for (let sy = y0; sy <= y1; sy++) {
          sum += horiz[sy * width + x];
          cnt++;
        }
        vert[y * width + x] = sum / cnt;
      }
    }
    matte = vert;
  }

  // 4. Shift Edge (-100..+100) + Contrast (0..100) + Optional Invert
  const shiftOffset = (opts.shiftEdge / 100) * 0.42;
  const contrastFactor = 1 + (opts.contrast / 100) * 5;
  const alphaBuffer = new Uint8ClampedArray(n);
  const rgbaOverlay = new Uint8ClampedArray(n * 4);

  for (let i = 0; i < n; i++) {
    let v = matte[i] + shiftOffset;
    v = (v - 0.5) * contrastFactor + 0.5;
    v = Math.max(0, Math.min(1, v));
    if (opts.invert) v = 1 - v;
    const a = Math.round(v * 255);
    alphaBuffer[i] = a;
    const p4 = i * 4;
    // White-on-alpha RGBA image suitable directly as layer maskDataUrl (destination-in uses alpha)
    rgbaOverlay[p4] = 255;
    rgbaOverlay[p4 + 1] = 255;
    rgbaOverlay[p4 + 2] = 255;
    rgbaOverlay[p4 + 3] = a;
  }

  return { alphaBuffer, rgbaOverlay };
}

export interface ColorSpaceReadout {
  r: number;
  g: number;
  b: number;
  h: number; // 0-360
  s: number; // 0-100
  br: number; // 0-100 (HSB Brightness)
  c: number; // 0-100
  m: number; // 0-100
  y: number; // 0-100
  k: number; // 0-100
  outOfCmykGamut: boolean;
}

/**
 * Converts #RRGGBB hex to calibrated RGB, HSB, and CMYK percentages + print gamut warning flag.
 */
export function rgbToHsbCmyk(hex: string): ColorSpaceReadout {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((ch) => ch + ch)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const r = parseInt(full.slice(0, 2), 16) || 0;
  const g = parseInt(full.slice(2, 4), 16) || 0;
  const b = parseInt(full.slice(4, 6), 16) || 0;

  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const d = max - min;

  let h = 0;
  if (d > 1e-6) {
    if (max === rn) h = ((gn - bn) / d) % 6;
    else if (max === gn) h = (bn - rn) / d + 2;
    else h = (rn - gn) / d + 4;
    h = Math.round(h * 60);
    if (h < 0) h += 360;
  }
  const s = max === 0 ? 0 : Math.round((d / max) * 100);
  const br = Math.round(max * 100);

  const kF = 1 - max;
  let cF = 0;
  let mF = 0;
  let yF = 0;
  if (kF < 0.9999) {
    cF = (1 - rn - kF) / (1 - kF);
    mF = (1 - gn - kF) / (1 - kF);
    yF = (1 - bn - kF) / (1 - kF);
  }

  // Classic neon/electric blues, saturated cyans, and neon greens sit outside coated CMYK gamut
  const outOfCmykGamut = s >= 78 && br >= 65 && (h >= 100 && h <= 290);

  return {
    r,
    g,
    b,
    h,
    s,
    br,
    c: Math.round(cF * 100),
    m: Math.round(mF * 100),
    y: Math.round(yF * 100),
    k: Math.round(kF * 100),
    outOfCmykGamut,
  };
}

export interface WaveformParadeData {
  cols: number;
  rows: number;
  lumaBins: Uint16Array;
  paradeR: Uint16Array;
  paradeG: Uint16Array;
  paradeB: Uint16Array;
  maxLuma: number;
  maxParade: number;
}

/**
 * Aggregates horizontal image columns into Luma Waveform & RGB Parade scope trace density grids.
 */
export function computeWaveformAndParade(
  pixels: Uint8ClampedArray,
  width: number,
  height: number,
  cols = 96,
  rows = 64
): WaveformParadeData {
  const lumaBins = new Uint16Array(cols * rows);
  const paradeR = new Uint16Array(cols * rows);
  const paradeG = new Uint16Array(cols * rows);
  const paradeB = new Uint16Array(cols * rows);
  let maxLuma = 1;
  let maxParade = 1;

  const stepX = Math.max(1, Math.floor(width / 160));
  const stepY = Math.max(1, Math.floor(height / 120));

  for (let y = 0; y < height; y += stepY) {
    for (let x = 0; x < width; x += stepX) {
      const i = (y * width + x) * 4;
      const r = pixels[i];
      const g = pixels[i + 1];
      const b = pixels[i + 2];
      const luma = 0.299 * r + 0.587 * g + 0.114 * b;

      const col = Math.min(cols - 1, Math.floor((x / width) * cols));
      const rowL = Math.min(rows - 1, rows - 1 - Math.floor((luma / 255) * (rows - 1)));
      const rowR = Math.min(rows - 1, rows - 1 - Math.floor((r / 255) * (rows - 1)));
      const rowG = Math.min(rows - 1, rows - 1 - Math.floor((g / 255) * (rows - 1)));
      const rowB = Math.min(rows - 1, rows - 1 - Math.floor((b / 255) * (rows - 1)));

      const lVal = ++lumaBins[rowL * cols + col];
      if (lVal > maxLuma) maxLuma = lVal;
      const rVal = ++paradeR[rowR * cols + col];
      const gVal = ++paradeG[rowG * cols + col];
      const bVal = ++paradeB[rowB * cols + col];
      maxParade = Math.max(maxParade, rVal, gVal, bVal);
    }
  }

  return { cols, rows, lumaBins, paradeR, paradeG, paradeB, maxLuma, maxParade };
}

/**
 * Rasterizes a SelectionRect (rect, ellipse, lasso, or wand) into a feathered white-alpha HTMLCanvasElement mask
 * suitable for universal `destination-in` clipping across paint, fill, healing, gradient, and copy/cut ops.
 */
export function buildSelectionMaskCanvas(
  selection: SelectionRect | null,
  width: number,
  height: number,
  featherPx = 0
): HTMLCanvasElement | null {
  if (!selection || width <= 0 || height <= 0) return null;
  const c = document.createElement('canvas');
  c.width = width;
  c.height = height;
  const ctx = c.getContext('2d');
  if (!ctx) return null;

  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = '#ffffff';

  if (selection.shape === 'rect') {
    ctx.fillRect(
      selection.x * width,
      selection.y * height,
      selection.width * width,
      selection.height * height
    );
  } else if (selection.shape === 'ellipse') {
    const cx = (selection.x + selection.width * 0.5) * width;
    const cy = (selection.y + selection.height * 0.5) * height;
    const rx = Math.max(1, selection.width * 0.5 * width);
    const ry = Math.max(1, selection.height * 0.5 * height);
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (selection.shape === 'lasso' && selection.points && selection.points.length >= 3) {
    ctx.beginPath();
    ctx.moveTo(selection.points[0].x * width, selection.points[0].y * height);
    for (let i = 1; i < selection.points.length; i++) {
      ctx.lineTo(selection.points[i].x * width, selection.points[i].y * height);
    }
    ctx.closePath();
    ctx.fill();
  } else if (selection.alphaMask) {
    const mw = selection.alphaMask.width;
    const mh = selection.alphaMask.height;
    const tmp = document.createElement('canvas');
    tmp.width = mw;
    tmp.height = mh;
    const tCtx = tmp.getContext('2d');
    if (tCtx) {
      const imgData = tCtx.createImageData(mw, mh);
      const d = imgData.data;
      const alpha = selection.alphaMask.alpha;
      for (let i = 0; i < alpha.length; i++) {
        const a = alpha[i];
        if (a > 0) {
          const p = i * 4;
          d[p] = 255;
          d[p + 1] = 255;
          d[p + 2] = 255;
          d[p + 3] = a;
        }
      }
      tCtx.putImageData(imgData, 0, 0);
      ctx.drawImage(
        tmp,
        (selection.maskOffsetX ?? 0) * width,
        (selection.maskOffsetY ?? 0) * height,
        width,
        height
      );
    }
  } else if (selection.shape === 'wand' && selection.wandMask) {
    const mw = selection.wandMask.width;
    const mh = selection.wandMask.height;
    const tmp = document.createElement('canvas');
    tmp.width = mw;
    tmp.height = mh;
    const tCtx = tmp.getContext('2d');
    if (tCtx) {
      const imgData = tCtx.createImageData(mw, mh);
      const d = imgData.data;
      const mask = selection.wandMask.mask;
      for (let i = 0; i < mask.length; i++) {
        if (mask[i]) {
          const p = i * 4;
          d[p] = 255;
          d[p + 1] = 255;
          d[p + 2] = 255;
          d[p + 3] = 255;
        }
      }
      tCtx.putImageData(imgData, 0, 0);
      ctx.drawImage(
        tmp,
        (selection.maskOffsetX ?? 0) * width,
        (selection.maskOffsetY ?? 0) * height,
        width,
        height
      );
    }
  } else {
    ctx.fillRect(
      selection.x * width,
      selection.y * height,
      selection.width * width,
      selection.height * height
    );
  }

  const rad = Math.max(0, Math.min(48, featherPx));
  if (rad > 0.25) {
    const blurred = document.createElement('canvas');
    blurred.width = width;
    blurred.height = height;
    const bCtx = blurred.getContext('2d');
    if (bCtx) {
      bCtx.filter = `blur(${rad.toFixed(1)}px)`;
      bCtx.drawImage(c, 0, 0);
      bCtx.filter = 'none';
      return blurred;
    }
  }

  return c;
}

/**
 * Evaluates a cubic Bezier path at sample steps to build a binary Uint8Array mask cleanly
 * (works in both browser Canvas2D and headless JS environments via polygonal subdivision fallback).
 */
export function rasterizeBezierSelectionMask(
  points: BezierAnchor[],
  closed: boolean,
  width = 160,
  height = 160
): Uint8Array {
  const mask = new Uint8Array(width * height);
  if (points.length < 3) return mask;

  // Subdivide Bezier segments into a high-resolution polygon so rasterization is 100% deterministic everywhere
  const poly: Array<{ x: number; y: number }> = [];
  const steps = 16;
  const len = points.length;
  const segCount = closed ? len : len - 1;
  for (let i = 0; i < segCount; i++) {
    const a = points[i];
    const b = points[(i + 1) % len];
    const hasCubic =
      a.outX !== undefined || a.outY !== undefined || b.inX !== undefined || b.inY !== undefined;
    if (!hasCubic) {
      poly.push({ x: a.x, y: a.y });
    } else {
      const p0x = a.x;
      const p0y = a.y;
      const p1x = a.outX ?? a.x;
      const p1y = a.outY ?? a.y;
      const p2x = b.inX ?? b.x;
      const p2y = b.inY ?? b.y;
      const p3x = b.x;
      const p3y = b.y;
      for (let s = 0; s < steps; s++) {
        const t = s / steps;
        const u = 1 - t;
        const x =
          u * u * u * p0x + 3 * u * u * t * p1x + 3 * u * t * t * p2x + t * t * t * p3x;
        const y =
          u * u * u * p0y + 3 * u * u * t * p1y + 3 * u * t * t * p2y + t * t * t * p3y;
        poly.push({ x, y });
      }
    }
  }
  if (!closed) {
    poly.push({ x: points[len - 1].x, y: points[len - 1].y });
  }

  for (let y = 0; y < height; y++) {
    const ny = (y + 0.5) / height;
    for (let x = 0; x < width; x++) {
      const nx = (x + 0.5) / width;
      if (isPointInPolygon(nx, ny, poly)) {
        mask[y * width + x] = 1;
      }
    }
  }
  return mask;
}

/**
 * Paint Bucket flood fill with 1px soft anti-aliased boundary feathering and universal SelectionRect clipping.
 */
export function applyAntiAliasedFloodFillRgba(
  pixels: Uint8ClampedArray,
  width: number,
  height: number,
  startX: number,
  startY: number,
  fillRgb: [number, number, number],
  tolerance: number,
  contiguous: boolean,
  selection: SelectionRect | null = null,
  fillAlpha = 255
): { data: Uint8ClampedArray; filledCount: number } {
  const { mask } = computeFloodFillRegion(pixels, width, height, startX, startY, tolerance, contiguous);
  const out = new Uint8ClampedArray(width * height * 4);
  let filledCount = 0;

  // Apply selection gate first
  if (selection) {
    for (let y = 0; y < height; y++) {
      const ny = (y + 0.5) / height;
      for (let x = 0; x < width; x++) {
        const p = y * width + x;
        if (mask[p] && !isPointInSelection((x + 0.5) / width, ny, selection)) {
          mask[p] = 0;
        }
      }
    }
  }

  // Write filled interior + soft 1px anti-aliased boundary fringe
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const p = y * width + x;
      if (mask[p]) {
        let edgeCount = 0;
        if (x > 0 && !mask[p - 1]) edgeCount++;
        if (x < width - 1 && !mask[p + 1]) edgeCount++;
        if (y > 0 && !mask[p - width]) edgeCount++;
        if (y < height - 1 && !mask[p + width]) edgeCount++;
        const cov = edgeCount > 0 ? Math.max(0.55, 1 - edgeCount * 0.11) : 1;
        const i = p * 4;
        out[i] = fillRgb[0];
        out[i + 1] = fillRgb[1];
        out[i + 2] = fillRgb[2];
        out[i + 3] = Math.round(fillAlpha * cov);
        filledCount++;
      } else {
        // 1px outer anti-aliasing fringe on direct neighbors
        let adj = 0;
        if (x > 0 && mask[p - 1]) adj++;
        if (x < width - 1 && mask[p + 1]) adj++;
        if (y > 0 && mask[p - width]) adj++;
        if (y < height - 1 && mask[p + width]) adj++;
        if (adj > 0 && (!selection || isPointInSelection((x + 0.5) / width, (y + 0.5) / height, selection))) {
          const i = p * 4;
          out[i] = fillRgb[0];
          out[i + 1] = fillRgb[1];
          out[i + 2] = fillRgb[2];
          out[i + 3] = Math.round(fillAlpha * Math.min(0.45, adj * 0.14));
        }
      }
    }
  }

  return { data: out, filledCount };
}

function parseHexRgba(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  return [
    parseInt(full.slice(0, 2), 16) || 0,
    parseInt(full.slice(2, 4), 16) || 0,
    parseInt(full.slice(4, 6), 16) || 0,
  ];
}

/**
 * Renders all 5 Photoshop gradient types (Linear, Radial, Angle, Reflected, Diamond)
 * and 3 color modes (FG->Transparent, FG->BG, Black->White) onto any Canvas2D context.
 */
export function renderGradientOnContext(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  p0: { x: number; y: number }, // normalized 0..1
  p1: { x: number; y: number }, // normalized 0..1
  gradientType: GradientType,
  colorMode: GradientColorMode,
  fgHex: string,
  bgHex: string
): void {
  const x0 = p0.x * width;
  const y0 = p0.y * height;
  const x1 = p1.x * width;
  const y1 = p1.y * height;

  const startRgba: [number, number, number, number] =
    colorMode === 'bw'
      ? [0, 0, 0, 255]
      : [...parseHexRgba(fgHex), 255];
  const endRgba: [number, number, number, number] =
    colorMode === 'bw'
      ? [255, 255, 255, 255]
      : colorMode === 'fg-bg'
      ? [...parseHexRgba(bgHex), 255]
      : [startRgba[0], startRgba[1], startRgba[2], 0];

  const startCss = `rgba(${startRgba[0]},${startRgba[1]},${startRgba[2]},${startRgba[3] / 255})`;
  const endCss = `rgba(${endRgba[0]},${endRgba[1]},${endRgba[2]},${endRgba[3] / 255})`;

  if (gradientType === 'linear') {
    const grad = ctx.createLinearGradient(x0, y0, x1, y1);
    grad.addColorStop(0, startCss);
    grad.addColorStop(1, endCss);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
    return;
  }

  if (gradientType === 'radial') {
    const r = Math.max(12, Math.hypot(x1 - x0, y1 - y0));
    const grad = ctx.createRadialGradient(x0, y0, 0, x0, y0, r);
    grad.addColorStop(0, startCss);
    grad.addColorStop(1, endCss);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
    return;
  }

  if (gradientType === 'reflected') {
    const dx = x1 - x0;
    const dy = y1 - y0;
    const grad = ctx.createLinearGradient(x0 - dx, y0 - dy, x0 + dx, y0 + dy);
    grad.addColorStop(0, endCss);
    grad.addColorStop(0.5, startCss);
    grad.addColorStop(1, endCss);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
    return;
  }

  // Angle (conic) or Diamond: deterministic pixel shader using getImageData/createImageData
  const dx = x1 - x0;
  const dy = y1 - y0;
  const span = Math.max(12, Math.hypot(dx, dy));
  const baseAngle = Math.atan2(dy, dx);
  const cosA = Math.cos(-baseAngle);
  const sinA = Math.sin(-baseAngle);

  const imgData = ctx.createImageData(width, height);
  const d = imgData.data;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const vx = x - x0;
      const vy = y - y0;
      let t = 0;
      if (gradientType === 'angle') {
        let ang = Math.atan2(vy, vx) - baseAngle;
        while (ang < 0) ang += Math.PI * 2;
        while (ang >= Math.PI * 2) ang -= Math.PI * 2;
        t = ang / (Math.PI * 2);
      } else {
        // Diamond (rotated L1 Manhattan distance along drag axis)
        const rx = Math.abs(vx * cosA - vy * sinA);
        const ry = Math.abs(vx * sinA + vy * cosA);
        t = Math.max(0, Math.min(1, (rx + ry) / span));
      }
      const p = (y * width + x) * 4;
      d[p] = Math.round(startRgba[0] + (endRgba[0] - startRgba[0]) * t);
      d[p + 1] = Math.round(startRgba[1] + (endRgba[1] - startRgba[1]) * t);
      d[p + 2] = Math.round(startRgba[2] + (endRgba[2] - startRgba[2]) * t);
      d[p + 3] = Math.round(startRgba[3] + (endRgba[3] - startRgba[3]) * t);
    }
  }
  ctx.putImageData(imgData, 0, 0);
}

/**
 * Solves an 8x8 linear system (Gaussian elimination with partial pivoting) for a 3x3 planar homography matrix
 * mapping normalized destination points [(0,0), (1,0), (1,1), (0,1)] -> source quadrilateral corners (tl, tr, br, bl).
 */
export function solveHomographyMatrix(
  dstPts: Array<{ x: number; y: number }>,
  srcPts: Array<{ x: number; y: number }>
): number[] {
  const A: number[][] = [];
  const b: number[] = [];

  for (let i = 0; i < 4; i++) {
    const x = dstPts[i].x;
    const y = dstPts[i].y;
    const u = srcPts[i].x;
    const v = srcPts[i].y;
    A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]);
    b.push(u);
    A.push([0, 0, 0, x, y, 1, -v * x, -v * y]);
    b.push(v);
  }

  const n = 8;
  for (let col = 0; col < n; col++) {
    let pivotRow = col;
    let maxVal = Math.abs(A[col][col]);
    for (let row = col + 1; row < n; row++) {
      const val = Math.abs(A[row][col]);
      if (val > maxVal) {
        maxVal = val;
        pivotRow = row;
      }
    }
    if (pivotRow !== col) {
      [A[col], A[pivotRow]] = [A[pivotRow], A[col]];
      [b[col], b[pivotRow]] = [b[pivotRow], b[col]];
    }
    const diag = Math.abs(A[col][col]) < 1e-12 ? 1e-12 : A[col][col];
    for (let row = col + 1; row < n; row++) {
      const factor = A[row][col] / diag;
      for (let k = col; k < n; k++) {
        A[row][k] -= factor * A[col][k];
      }
      b[row] -= factor * b[col];
    }
  }

  const h = new Array<number>(9).fill(0);
  h[8] = 1;
  for (let row = n - 1; row >= 0; row--) {
    let sum = b[row];
    for (let k = row + 1; k < n; k++) {
      sum -= A[row][k] * h[k];
    }
    h[row] = sum / (Math.abs(A[row][row]) < 1e-12 ? 1e-12 : A[row][row]);
  }
  return h;
}

/**
 * Performs 4-corner bilinear homography perspective rectification on an RGBA pixel buffer.
 * Maps the quad (tl, tr, br, bl) inside the source buffer to fill the full (width x height) output frame.
 */
export function warpPerspectiveBuffer(
  srcPixels: Uint8ClampedArray,
  width: number,
  height: number,
  quad: PerspectiveQuad
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(width * height * 4);
  const dstQuad = [
    { x: 0, y: 0 },
    { x: width - 1, y: 0 },
    { x: width - 1, y: height - 1 },
    { x: 0, y: height - 1 },
  ];
  const srcQuad = [
    { x: quad.tl.x * (width - 1), y: quad.tl.y * (height - 1) },
    { x: quad.tr.x * (width - 1), y: quad.tr.y * (height - 1) },
    { x: quad.br.x * (width - 1), y: quad.br.y * (height - 1) },
    { x: quad.bl.x * (width - 1), y: quad.bl.y * (height - 1) },
  ];
  const H = solveHomographyMatrix(dstQuad, srcQuad);

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const denom = H[6] * x + H[7] * y + H[8];
      if (Math.abs(denom) < 1e-8) continue;
      const sx = (H[0] * x + H[1] * y + H[2]) / denom;
      const sy = (H[3] * x + H[4] * y + H[5]) / denom;

      if (sx < 0 || sx > width - 1 || sy < 0 || sy > height - 1) continue;

      const x0 = Math.floor(sx);
      const y0 = Math.floor(sy);
      const x1 = Math.min(width - 1, x0 + 1);
      const y1 = Math.min(height - 1, y0 + 1);
      const tx = sx - x0;
      const ty = sy - y0;

      const i00 = (y0 * width + x0) * 4;
      const i10 = (y0 * width + x1) * 4;
      const i01 = (y1 * width + x0) * 4;
      const i11 = (y1 * width + x1) * 4;
      const oi = (y * width + x) * 4;

      for (let c = 0; c < 4; c++) {
        const v =
          srcPixels[i00 + c] * (1 - tx) * (1 - ty) +
          srcPixels[i10 + c] * tx * (1 - ty) +
          srcPixels[i01 + c] * (1 - tx) * ty +
          srcPixels[i11 + c] * tx * ty;
        out[oi + c] = Math.max(0, Math.min(255, Math.round(v)));
      }
    }
  }
  return out;
}

/**
 * Canvas wrapper for 4-corner planar homography perspective rectification.
 */
export function warpPerspectiveCanvas(
  srcCanvas: HTMLCanvasElement,
  quad: PerspectiveQuad
): HTMLCanvasElement {
  const w = srcCanvas.width;
  const h = srcCanvas.height;
  const sCtx = srcCanvas.getContext('2d', { willReadFrequently: true });
  if (!sCtx || w < 2 || h < 2) return srcCanvas;
  const srcData = sCtx.getImageData(0, 0, w, h).data;
  const warped = warpPerspectiveBuffer(srcData, w, h, quad);

  const dst = document.createElement('canvas');
  dst.width = w;
  dst.height = h;
  const dCtx = dst.getContext('2d');
  if (!dCtx) return srcCanvas;
  dCtx.putImageData(new ImageData(new Uint8ClampedArray(warped), w, h), 0, 0);
  return dst;
}

/**
 * Pure RGBA buffer unsharp sharpening pass (shared between export pipeline and background worker).
 */
export function applyOutputSharpenBuffer(
  src: Uint8ClampedArray,
  w: number,
  h: number,
  amount = 0.28
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(src);
  if (w < 3 || h < 3) return out;
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = (y * w + x) * 4;
      for (let c = 0; c < 3; c++) {
        const blur =
          (src[((y - 1) * w + x) * 4 + c] +
            src[((y + 1) * w + x) * 4 + c] +
            src[(y * w + x - 1) * 4 + c] +
            src[(y * w + x + 1) * 4 + c]) *
          0.25;
        const val = src[i + c] + (src[i + c] - blur) * amount;
        out[i + c] = val < 0 ? 0 : val > 255 ? 255 : Math.round(val);
      }
    }
  }
  return out;
}

let measureCtxCache: CanvasRenderingContext2D | null | undefined;
function getMeasureCtx(): CanvasRenderingContext2D | null {
  if (measureCtxCache !== undefined) return measureCtxCache;
  if (typeof document === 'undefined') {
    measureCtxCache = null;
    return null;
  }
  try {
    const c = document.createElement('canvas');
    measureCtxCache = c.getContext('2d');
  } catch {
    measureCtxCache = null;
  }
  return measureCtxCache;
}

/**
 * Accurately measures any layer's normalized bounding box (0..1) using real Canvas2D text metrics for text layers.
 */
export function measureLayerBoundingBox(
  layer: LayerItem,
  docWidth: number,
  docHeight: number
): { x: number; y: number; width: number; height: number } {
  const safeW = Math.max(1, docWidth);
  const safeH = Math.max(1, docHeight);

  if (layer.type === 'text') {
    const rawText = layer.textContent || 'TEXT';
    const text = layer.textTransform === 'uppercase' ? rawText.toUpperCase() : rawText;
    const lines = text.split('\n');
    const fontPx = Math.max(10, layer.fontSize ?? 44);
    const fontStyle = layer.fontStyle ?? 'normal';
    const fontWeight = layer.fontWeight ?? 'bold';
    const fontFamily = layer.fontFamily ?? 'Plus Jakarta Sans, sans-serif';
    const lineHeight = fontPx * (layer.lineHeight ?? 1.15);
    const letterSpacing = layer.letterSpacing ?? 0;

    const ctx = getMeasureCtx();
    let maxLinePx = 0;
    for (const line of lines) {
      let measured = 0;
      if (ctx) {
        ctx.font = `${fontStyle} ${fontWeight} ${fontPx}px ${fontFamily}`;
        measured = ctx.measureText(line).width;
      } else {
        measured = line.length * fontPx * 0.62;
      }
      if (letterSpacing !== 0 && line.length > 1) {
        measured += (line.length - 1) * letterSpacing;
      }
      if (measured > maxLinePx) maxLinePx = measured;
    }

    const wNorm = Math.max(0.06, Math.min(0.95, (maxLinePx + fontPx * 0.45) / safeW));
    const hNorm = Math.max(0.04, Math.min(0.92, (lines.length * lineHeight + fontPx * 0.35) / safeH));
    const align = layer.textAlign ?? 'center';
    const anchorX = layer.x ?? 0.5;
    const anchorY = layer.y ?? 0.5;
    const leftX =
      align === 'left'
        ? anchorX
        : align === 'right'
        ? anchorX - wNorm
        : anchorX - wNorm / 2;

    return {
      x: leftX,
      y: anchorY - hNorm / 2,
      width: wNorm,
      height: hNorm,
    };
  }

  return {
    x: layer.x ?? 0,
    y: layer.y ?? 0,
    width: layer.width ?? 1,
    height: layer.height ?? 1,
  };
}

function rgbToHslUnit(r: number, g: number, b: number): [number, number, number] {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) * 0.5;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === rn) h = (gn - bn) / d + (gn < bn ? 6 : 0);
  else if (max === gn) h = (bn - rn) / d + 2;
  else h = (rn - gn) / d + 4;
  return [h / 6, s, l];
}

function hueToRgbChannel(p: number, q: number, t: number): number {
  let tt = t;
  if (tt < 0) tt += 1;
  if (tt > 1) tt -= 1;
  if (tt < 1 / 6) return p + (q - p) * 6 * tt;
  if (tt < 0.5) return q;
  if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
  return p;
}

function hslUnitToRgb(h: number, s: number, l: number): [number, number, number] {
  if (s <= 0.0001) {
    const v = Math.round(l * 255);
    return [v, v, v];
  }
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  return [
    Math.round(hueToRgbChannel(p, q, h + 1 / 3) * 255),
    Math.round(hueToRgbChannel(p, q, h) * 255),
    Math.round(hueToRgbChannel(p, q, h - 1 / 3) * 255),
  ];
}

function computeStrokeBbox(
  points: Array<{ x: number; y: number }>,
  width: number,
  height: number,
  radius: number
) {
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
  return {
    pxPts,
    minX: Math.max(0, minX),
    maxX: Math.min(width - 1, maxX),
    minY: Math.max(0, minY),
    maxY: Math.min(height - 1, maxY),
  };
}

function minDistanceToPolyline(x: number, y: number, pxPts: Array<{ x: number; y: number }>): number {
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
  return Math.sqrt(minDistSq);
}

/**
 * Smart Background Eraser kernel: samples initial clicked background RGB and outputs
 * a white RGBA erase-cutout mask buffer ONLY for pixels within color tolerance,
 * preserving distinct foreground edges.
 */
export function eraseBackgroundStrokeBuffer(
  sourcePixels: Uint8ClampedArray,
  width: number,
  height: number,
  points: Array<{ x: number; y: number }>,
  brushSizePx: number,
  tolerance = 32,
  targetRgb?: [number, number, number] | null
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(width * height * 4);
  if (points.length === 0 || width <= 0 || height <= 0) return out;

  const sx0 = Math.max(0, Math.min(width - 1, Math.round(points[0].x * (width - 1))));
  const sy0 = Math.max(0, Math.min(height - 1, Math.round(points[0].y * (height - 1))));
  const sIdx0 = (sy0 * width + sx0) * 4;
  const tr = targetRgb ? targetRgb[0] : sourcePixels[sIdx0];
  const tg = targetRgb ? targetRgb[1] : sourcePixels[sIdx0 + 1];
  const tb = targetRgb ? targetRgb[2] : sourcePixels[sIdx0 + 2];

  const radius = Math.max(3, brushSizePx * 0.55);
  const { pxPts, minX, maxX, minY, maxY } = computeStrokeBbox(points, width, height, radius);
  const innerTol = Math.max(8, tolerance * 1.15);
  const outerTol = Math.max(innerTol + 12, tolerance * 1.75);

  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const dist = minDistanceToPolyline(x, y, pxPts);
      if (dist > radius) continue;

      const idx = (y * width + x) * 4;
      const dr = sourcePixels[idx] - tr;
      const dg = sourcePixels[idx + 1] - tg;
      const db = sourcePixels[idx + 2] - tb;
      const colorDist = Math.sqrt(dr * dr + dg * dg + db * db);
      if (colorDist > outerTol) continue;

      const colorMatch =
        colorDist <= innerTol ? 1 : Math.max(0, 1 - (colorDist - innerTol) / (outerTol - innerTol));
      const brushFalloff = Math.pow(Math.max(0, 1 - dist / radius), 0.55);

      out[idx] = 255;
      out[idx + 1] = 255;
      out[idx + 2] = 255;
      out[idx + 3] = Math.round(255 * colorMatch * brushFalloff);
    }
  }
  return out;
}

/**
 * Luminance-preserving Color Replacement brush kernel: samples clicked target color,
 * shifts matched pixels toward replacementRgb Hue & Chroma while preserving original surface luminance.
 */
export function synthesizeColorReplacementBuffer(
  sourcePixels: Uint8ClampedArray,
  width: number,
  height: number,
  points: Array<{ x: number; y: number }>,
  brushSizePx: number,
  opacity: number,
  replacementRgb: [number, number, number],
  tolerance = 36
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(width * height * 4);
  if (points.length === 0 || width <= 0 || height <= 0) return out;

  const sx0 = Math.max(0, Math.min(width - 1, Math.round(points[0].x * (width - 1))));
  const sy0 = Math.max(0, Math.min(height - 1, Math.round(points[0].y * (height - 1))));
  const sIdx0 = (sy0 * width + sx0) * 4;
  const tr = sourcePixels[sIdx0];
  const tg = sourcePixels[sIdx0 + 1];
  const tb = sourcePixels[sIdx0 + 2];

  const [repH, repS] = rgbToHslUnit(replacementRgb[0], replacementRgb[1], replacementRgb[2]);
  const radius = Math.max(3, brushSizePx * 0.55);
  const alphaScale = Math.max(0.1, Math.min(1, opacity / 100));
  const { pxPts, minX, maxX, minY, maxY } = computeStrokeBbox(points, width, height, radius);
  const innerTol = Math.max(10, tolerance * 1.25);
  const outerTol = Math.max(innerTol + 14, tolerance * 1.85);

  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const dist = minDistanceToPolyline(x, y, pxPts);
      if (dist > radius) continue;

      const idx = (y * width + x) * 4;
      const sr = sourcePixels[idx];
      const sg = sourcePixels[idx + 1];
      const sb = sourcePixels[idx + 2];
      const dr = sr - tr;
      const dg = sg - tg;
      const db = sb - tb;
      const colorDist = Math.sqrt(dr * dr + dg * dg + db * db);
      if (colorDist > outerTol) continue;

      const colorMatch =
        colorDist <= innerTol ? 1 : Math.max(0, 1 - (colorDist - innerTol) / (outerTol - innerTol));
      const brushFalloff = Math.pow(Math.max(0, 1 - dist / radius), 0.7) * alphaScale * colorMatch;
      const [, origS, origL] = rgbToHslUnit(sr, sg, sb);
      const outS = repS * 0.72 + Math.min(1, origS * 1.1) * 0.28;
      const [nr, ng, nb] = hslUnitToRgb(repH, outS, origL);

      out[idx] = nr;
      out[idx + 1] = ng;
      out[idx + 2] = nb;
      out[idx + 3] = Math.round(255 * brushFalloff);
    }
  }
  return out;
}

/**
 * Wet Mixer Brush kernel: continuously picks up underlying canvas colors along the stroke
 * into a wet pigment reservoir, blending smoothly with brushColorRgb.
 */
export function synthesizeMixerBrushBuffer(
  sourcePixels: Uint8ClampedArray,
  width: number,
  height: number,
  points: Array<{ x: number; y: number }>,
  brushSizePx: number,
  opacity: number,
  flow: number,
  brushColorRgb: [number, number, number]
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(width * height * 4);
  if (points.length === 0 || width <= 0 || height <= 0) return out;

  const radius = Math.max(4, brushSizePx * 0.55);
  const alphaScale = Math.max(0.15, Math.min(1, opacity / 100));
  const pickupRate = Math.max(0.1, Math.min(0.65, (flow / 100) * 0.48));

  const sx0 = Math.max(0, Math.min(width - 1, Math.round(points[0].x * (width - 1))));
  const sy0 = Math.max(0, Math.min(height - 1, Math.round(points[0].y * (height - 1))));
  const i0 = (sy0 * width + sx0) * 4;
  let mixR = sourcePixels[i0 + 3] > 20 ? brushColorRgb[0] * 0.6 + sourcePixels[i0] * 0.4 : brushColorRgb[0];
  let mixG = sourcePixels[i0 + 3] > 20 ? brushColorRgb[1] * 0.6 + sourcePixels[i0 + 1] * 0.4 : brushColorRgb[1];
  let mixB = sourcePixels[i0 + 3] > 20 ? brushColorRgb[2] * 0.6 + sourcePixels[i0 + 2] * 0.4 : brushColorRgb[2];

  const stampDab = (cx: number, cy: number, rCol: number, gCol: number, bCol: number) => {
    const x0 = Math.max(0, Math.floor(cx - radius));
    const x1 = Math.min(width - 1, Math.ceil(cx + radius));
    const y0 = Math.max(0, Math.floor(cy - radius));
    const y1 = Math.min(height - 1, Math.ceil(cy + radius));
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const dist = Math.hypot(x - cx, y - cy);
        if (dist > radius) continue;
        const falloff = Math.pow(Math.max(0, 1 - dist / radius), 0.95) * alphaScale;
        const aNew = Math.round(255 * falloff);
        const idx = (y * width + x) * 4;
        if (aNew >= out[idx + 3]) {
          out[idx] = Math.round(rCol * 0.85 + sourcePixels[idx] * 0.15);
          out[idx + 1] = Math.round(gCol * 0.85 + sourcePixels[idx + 1] * 0.15);
          out[idx + 2] = Math.round(bCol * 0.85 + sourcePixels[idx + 2] * 0.15);
          out[idx + 3] = aNew;
        }
      }
    }
  };

  stampDab(points[0].x * width, points[0].y * height, mixR, mixG, mixB);

  for (let k = 1; k < points.length; k++) {
    const p0x = points[k - 1].x * width;
    const p0y = points[k - 1].y * height;
    const p1x = points[k].x * width;
    const p1y = points[k].y * height;
    const segLen = Math.hypot(p1x - p0x, p1y - p0y);
    const steps = Math.max(1, Math.ceil(segLen / Math.max(2, radius * 0.35)));
    for (let s = 1; s <= steps; s++) {
      const cx = p0x + ((p1x - p0x) * s) / steps;
      const cy = p0y + ((p1y - p0y) * s) / steps;
      const sx = Math.max(0, Math.min(width - 1, Math.round(cx)));
      const sy = Math.max(0, Math.min(height - 1, Math.round(cy)));
      const si = (sy * width + sx) * 4;
      if (sourcePixels[si + 3] > 20) {
        mixR = mixR * (1 - pickupRate) + sourcePixels[si] * pickupRate;
        mixG = mixG * (1 - pickupRate) + sourcePixels[si + 1] * pickupRate;
        mixB = mixB * (1 - pickupRate) + sourcePixels[si + 2] * pickupRate;
      }
      stampDab(cx, cy, mixR, mixG, mixB);
    }
  }

  return out;
}

/**
 * Generates seamless tile canvases for Pattern Stamp and Pattern Fill tools.
 */
export function renderPatternTileCanvas(
  fgHex: string,
  bgHex: string,
  preset: PatternStampPreset = 'crosshatch',
  tileSize = 18
): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const size = Math.max(8, Math.min(96, Math.round(tileSize)));
  const tile = document.createElement('canvas');
  tile.width = size;
  tile.height = size;
  const ctx = tile.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, size, size);
  ctx.strokeStyle = fgHex;
  ctx.fillStyle = fgHex;

  if (preset === 'checker') {
    const half = size / 2;
    ctx.fillRect(0, 0, half, half);
    ctx.fillRect(half, half, half, half);
  } else if (preset === 'stripes') {
    ctx.lineWidth = Math.max(2, size * 0.24);
    ctx.beginPath();
    ctx.moveTo(-size * 0.25, size * 1.25);
    ctx.lineTo(size * 1.25, -size * 0.25);
    ctx.stroke();
  } else if (preset === 'dots') {
    ctx.beginPath();
    ctx.arc(size * 0.5, size * 0.5, Math.max(1.5, size * 0.2), 0, Math.PI * 2);
    ctx.fill();
  } else if (preset === 'grid') {
    ctx.lineWidth = Math.max(1.5, size * 0.14);
    ctx.beginPath();
    ctx.moveTo(0, size * 0.5);
    ctx.lineTo(size, size * 0.5);
    ctx.moveTo(size * 0.5, 0);
    ctx.lineTo(size * 0.5, size);
    ctx.stroke();
  } else if (preset === 'carbon') {
    const q = size * 0.25;
    ctx.fillRect(0, 0, q * 2, q);
    ctx.fillRect(q * 2, q * 2, q * 2, q);
    ctx.globalAlpha = 0.45;
    ctx.fillRect(q * 2, 0, q * 2, q);
    ctx.fillRect(0, q * 2, q * 2, q);
    ctx.globalAlpha = 1;
  } else {
    // crosshatch
    ctx.lineWidth = Math.max(1.5, size * 0.12);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(size, size);
    ctx.moveTo(size, 0);
    ctx.lineTo(0, size);
    ctx.stroke();
  }

  return tile;
}

function srgbToLab(r: number, g: number, b: number): [number, number, number] {
  const lin = (c: number) => {
    const v = c / 255;
    return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  };
  const lr = lin(r);
  const lg = lin(g);
  const lb = lin(b);
  const x = (0.4124564 * lr + 0.3575761 * lg + 0.1804375 * lb) / 0.95047;
  const y = 0.2126729 * lr + 0.7151522 * lg + 0.072175 * lb;
  const z = (0.0193339 * lr + 0.119192 * lg + 0.9503041 * lb) / 1.08883;
  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const fx = f(x);
  const fy = f(y);
  const fz = f(z);
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}

/**
 * Perceptual CIELAB (Delta E) Select -> Color Range engine.
 * Returns a binary SelectionRect (`shape: 'wand'`) + preview RGBA matte + pixel coverage ratio.
 */
export function computeColorRangeMaskBuffer(
  pixels: Uint8ClampedArray,
  width: number,
  height: number,
  targetRgb: [number, number, number],
  fuzziness = 48,
  invert = false
): {
  mask: Uint8Array;
  matteRgba: Uint8ClampedArray;
  selection: SelectionRect;
  selectedCount: number;
} {
  const n = width * height;
  const mask = new Uint8Array(n);
  const matteRgba = new Uint8ClampedArray(n * 4);
  const [tL, ta, tb] = srgbToLab(targetRgb[0], targetRgb[1], targetRgb[2]);
  const maxDeltaE = Math.max(4, fuzziness * 0.85);
  let minX = width;
  let maxX = -1;
  let minY = height;
  let maxY = -1;
  let selectedCount = 0;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = y * width + x;
      const p4 = idx * 4;
      const [pL, pa, pb] = srgbToLab(pixels[p4], pixels[p4 + 1], pixels[p4 + 2]);
      const dE = Math.hypot(pL - tL, pa - ta, pb - tb);
      let weight = Math.max(0, Math.min(1, 1 - Math.max(0, dE - maxDeltaE * 0.4) / (maxDeltaE * 0.6)));
      if (invert) weight = 1 - weight;
      const isSelected = weight >= 0.45 ? 1 : 0;
      mask[idx] = isSelected;
      if (isSelected) {
        selectedCount++;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
      const shade = Math.round(weight * 255);
      matteRgba[p4] = shade;
      matteRgba[p4 + 1] = shade;
      matteRgba[p4 + 2] = shade;
      matteRgba[p4 + 3] = 255;
    }
  }

  const selection: SelectionRect =
    maxX >= minX && maxY >= minY
      ? {
          x: minX / width,
          y: minY / height,
          width: Math.max(0.02, (maxX - minX + 1) / width),
          height: Math.max(0.02, (maxY - minY + 1) / height),
          shape: 'wand',
          wandMask: { width, height, mask },
        }
      : { x: 0.2, y: 0.2, width: 0.6, height: 0.6, shape: 'wand', wandMask: { width, height, mask } };

  return { mask, matteRgba, selection, selectedCount };
}

/**
 * Edge-aware Quick Selection brush kernel: uses local Sobel gradient magnitude barriers
 * combined with color similarity around the painted cursor coordinate so selections snap cleanly
 * to object contours without spilling over strong edges.
 */
export function computeEdgeAwareQuickSelectionMask(
  pixels: Uint8ClampedArray,
  width: number,
  height: number,
  seedX: number,
  seedY: number,
  brushRadiusPx = 28,
  tolerance = 36
): {
  mask: Uint8Array;
  bounds: { x: number; y: number; width: number; height: number };
  pixelCount: number;
} {
  const n = width * height;
  const mask = new Uint8Array(n);
  if (width <= 2 || height <= 2) {
    return { mask, bounds: { x: 0, y: 0, width: 1, height: 1 }, pixelCount: 0 };
  }

  const cx = Math.max(0, Math.min(width - 1, Math.round(seedX)));
  const cy = Math.max(0, Math.min(height - 1, Math.round(seedY)));
  const c4 = (cy * width + cx) * 4;
  const refR = pixels[c4];
  const refG = pixels[c4 + 1];
  const refB = pixels[c4 + 2];

  const maxSearchR = Math.max(12, Math.min(Math.max(width, height), Math.round(brushRadiusPx * 3.5)));
  const tolDist = Math.max(12, tolerance * 1.45);
  const visited = new Uint8Array(n);
  const queue = new Int32Array(n);
  let head = 0;
  let tail = 0;

  const startIdx = cy * width + cx;
  queue[tail++] = startIdx;
  visited[startIdx] = 1;
  mask[startIdx] = 1;

  let minX = cx;
  let maxX = cx;
  let minY = cy;
  let maxY = cy;
  let pixelCount = 1;

  const lumaAt = (x: number, y: number) => {
    const sx = Math.max(0, Math.min(width - 1, x));
    const sy = Math.max(0, Math.min(height - 1, y));
    const p = (sy * width + sx) * 4;
    return 0.299 * pixels[p] + 0.587 * pixels[p + 1] + 0.114 * pixels[p + 2];
  };

  while (head < tail) {
    const cur = queue[head++];
    const x = cur % width;
    const y = (cur - x) / width;

    const neighbors = [
      x > 0 ? cur - 1 : -1,
      x < width - 1 ? cur + 1 : -1,
      y > 0 ? cur - width : -1,
      y < height - 1 ? cur + width : -1,
    ];

    for (const nb of neighbors) {
      if (nb < 0 || visited[nb]) continue;
      visited[nb] = 1;
      const nx = nb % width;
      const ny = (nb - nx) / width;
      if (Math.hypot(nx - cx, ny - cy) > maxSearchR) continue;

      const p4 = nb * 4;
      const colorDiff = Math.hypot(pixels[p4] - refR, pixels[p4 + 1] - refG, pixels[p4 + 2] - refB);
      // Local Sobel gradient barrier across strong high-contrast contours
      const gx = Math.abs(lumaAt(nx + 1, ny) - lumaAt(nx - 1, ny));
      const gy = Math.abs(lumaAt(nx, ny + 1) - lumaAt(nx, ny - 1));
      const edgeCost = (gx + gy) * 0.42;

      if (colorDiff + edgeCost <= tolDist) {
        mask[nb] = 1;
        queue[tail++] = nb;
        pixelCount++;
        if (nx < minX) minX = nx;
        if (nx > maxX) maxX = nx;
        if (ny < minY) minY = ny;
        if (ny > maxY) maxY = ny;
      }
    }
  }

  return {
    mask,
    pixelCount,
    bounds: {
      x: minX / width,
      y: minY / height,
      width: Math.max(0.01, (maxX - minX + 1) / width),
      height: Math.max(0.01, (maxY - minY + 1) / height),
    },
  };
}

/**
 * Median-cut 8-color palette extractor for dropping images onto ColorPanel swatches.
 */
export function extractPaletteFromRgbaBuffer(
  pixels: Uint8ClampedArray,
  width: number,
  height: number,
  colorCount = 8
): string[] {
  const samples: Array<[number, number, number]> = [];
  const step = Math.max(1, Math.floor((width * height) / 4096));
  for (let i = 0; i < pixels.length; i += 4 * step) {
    if (pixels[i + 3] < 40) continue;
    samples.push([pixels[i], pixels[i + 1], pixels[i + 2]]);
  }
  if (samples.length === 0) {
    return ['#18181b', '#f59e0b', '#38bdf8', '#f43f5e', '#10b981', '#a855f7', '#e4e4e7', '#09090b'];
  }

  let buckets: Array<Array<[number, number, number]>> = [samples];
  while (buckets.length < colorCount) {
    buckets.sort((a, b) => b.length - a.length);
    const largest = buckets[0];
    if (!largest || largest.length < 2) break;
    buckets.shift();

    let minR = 255, maxR = 0, minG = 255, maxG = 0, minB = 255, maxB = 0;
    for (const [r, g, b] of largest) {
      if (r < minR) minR = r; if (r > maxR) maxR = r;
      if (g < minG) minG = g; if (g > maxG) maxG = g;
      if (b < minB) minB = b; if (b > maxB) maxB = b;
    }
    const rRange = maxR - minR;
    const gRange = maxG - minG;
    const bRange = maxB - minB;
    const ch = rRange >= gRange && rRange >= bRange ? 0 : gRange >= bRange ? 1 : 2;
    largest.sort((a, b) => a[ch] - b[ch]);
    const mid = Math.floor(largest.length / 2);
    buckets.push(largest.slice(0, mid), largest.slice(mid));
  }

  return buckets.slice(0, colorCount).map((bucket) => {
    let sr = 0, sg = 0, sb = 0;
    for (const [r, g, b] of bucket) {
      sr += r;
      sg += g;
      sb += b;
    }
    const len = Math.max(1, bucket.length);
    const toHex = (v: number) => Math.max(0, Math.min(255, Math.round(v / len))).toString(16).padStart(2, '0');
    return `#${toHex(sr)}${toHex(sg)}${toHex(sb)}`;
  });
}
