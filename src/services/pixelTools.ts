import { loadImageElement } from './samplePhotos';
import { CropRect, SelectionRect, TransformParams } from '../types/editor';

/**
 * Edge-seeded foreground/background segmentation producing an alpha-cutout PNG data URL.
 * Works 100% offline on high-res photos.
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
  const d = imgData.data;

  // Sample average border background color from 4 corners & edges
  const samples: Array<[number, number, number]> = [];
  const step = Math.max(4, Math.floor(Math.min(w, h) / 24));
  for (let x = 0; x < w; x += step) {
    const topIdx = x * 4;
    const botIdx = ((h - 1) * w + x) * 4;
    samples.push([d[topIdx], d[topIdx + 1], d[topIdx + 2]]);
    samples.push([d[botIdx], d[botIdx + 1], d[botIdx + 2]]);
  }
  for (let y = 0; y < h; y += step) {
    const leftIdx = (y * w) * 4;
    const rightIdx = (y * w + (w - 1)) * 4;
    samples.push([d[leftIdx], d[leftIdx + 1], d[leftIdx + 2]]);
    samples.push([d[rightIdx], d[rightIdx + 1], d[rightIdx + 2]]);
  }

  // BFS flood fill from all 4 image edges against nearest border sample color
  const visited = new Uint8Array(w * h);
  const queue = new Int32Array(w * h);
  let head = 0;
  let tail = 0;

  const pushIfBg = (x: number, y: number) => {
    if (x < 0 || x >= w || y < 0 || y >= h) return;
    const p = y * w + x;
    if (visited[p]) return;
    const i = p * 4;
    const r = d[i], g = d[i + 1], b = d[i + 2];

    let minDist = 9999;
    for (let s = 0; s < samples.length; s += 3) {
      const dr = r - samples[s][0];
      const dg = g - samples[s][1];
      const db = b - samples[s][2];
      const dist = Math.sqrt(dr * dr + dg * dg + db * db);
      if (dist < minDist) minDist = dist;
      if (minDist < tolerance) break;
    }

    // Center subject protection bias
    const nx = (x / w) - 0.5;
    const ny = (y / h) - 0.5;
    const centerDist = Math.sqrt(nx * nx + ny * ny);
    const adaptiveTol = centerDist < 0.28 ? tolerance * 0.68 : tolerance * 1.15;

    if (minDist <= adaptiveTol) {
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

  // Soft edge feathering for natural cutout edges
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const p = y * w + x;
      if (visited[p] === 1) {
        d[p * 4 + 3] = 0;
      } else {
        let bgNeighbors = 0;
        if (x > 0 && visited[p - 1]) bgNeighbors++;
        if (x < w - 1 && visited[p + 1]) bgNeighbors++;
        if (y > 0 && visited[p - w]) bgNeighbors++;
        if (y < h - 1 && visited[p + w]) bgNeighbors++;
        if (bgNeighbors > 0) {
          d[p * 4 + 3] = Math.round(255 * (1 - bgNeighbors * 0.18));
        }
      }
    }
  }

  ctx.putImageData(imgData, 0, 0);
  return canvas.toDataURL('image/png');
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
  return canvas.toDataURL('image/png');
}

/**
 * Sky replacement in top bright region with natural horizon feathering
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

  const skyCanvas = document.createElement('canvas');
  skyCanvas.width = w;
  skyCanvas.height = h;
  const sCtx = skyCanvas.getContext('2d');
  if (!sCtx) return sourceDataUrl;

  const grad = sCtx.createLinearGradient(0, 0, 0, h * 0.65);
  if (skyPreset === 'golden-sunset') {
    grad.addColorStop(0, '#1e293b');
    grad.addColorStop(0.45, '#c2410c');
    grad.addColorStop(1, '#fde68a');
  } else if (skyPreset === 'azure-day') {
    grad.addColorStop(0, '#0369a1');
    grad.addColorStop(0.55, '#38bdf8');
    grad.addColorStop(1, '#e0f2fe');
  } else {
    grad.addColorStop(0, '#0f172a');
    grad.addColorStop(0.5, '#4338ca');
    grad.addColorStop(1, '#f472b6');
  }
  sCtx.fillStyle = grad;
  sCtx.fillRect(0, 0, w, h);

  const baseData = ctx.getImageData(0, 0, w, h);
  const skyData = sCtx.getImageData(0, 0, w, h).data;
  const d = baseData.data;

  for (let y = 0; y < Math.floor(h * 0.62); y++) {
    const verticalFalloff = 1 - y / (h * 0.62);
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const lum = (0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]) / 255;
      // Blend sky where pixels are bright or sky-blue
      const isSkyLike = lum > 0.52 || (d[i + 2] > d[i] + 10 && lum > 0.35);
      if (isSkyLike) {
        const blend = Math.min(0.88, (lum - 0.3) * 1.35 * verticalFalloff);
        if (blend > 0) {
          d[i] = Math.round(d[i] * (1 - blend) + skyData[i] * blend);
          d[i + 1] = Math.round(d[i + 1] * (1 - blend) + skyData[i + 1] * blend);
          d[i + 2] = Math.round(d[i + 2] * (1 - blend) + skyData[i + 2] * blend);
        }
      }
    }
  }

  ctx.putImageData(baseData, 0, 0);
  return canvas.toDataURL('image/png');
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
  if (selection.shape === 'wand' && selection.wandMask) {
    const { width, height, mask } = selection.wandMask;
    const px = Math.max(0, Math.min(width - 1, Math.floor(nx * width)));
    const py = Math.max(0, Math.min(height - 1, Math.floor(ny * height)));
    return mask[py * width + px] === 1;
  }
  return true;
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
 * Content-aware object removal / healing inpainting inside a selection (rect, lasso polygon, or wand mask)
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
  const d = imgData.data;

  const rx = Math.max(1, Math.round(selection.x * w));
  const ry = Math.max(1, Math.round(selection.y * h));
  const rw = Math.max(4, Math.min(w - rx - 1, Math.round(selection.width * w)));
  const rh = Math.max(4, Math.min(h - ry - 1, Math.round(selection.height * h)));

  const fullSel = 'shape' in selection ? selection : null;
  const activeMask = new Uint8Array(rw * rh);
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
      }
    }
  }

  // Seed masked pixels initially with directional edge interpolation from bounding neighbors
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
      const horizR = d[leftIdx] * (1 - tx) + d[rightIdx] * tx;
      const horizG = d[leftIdx + 1] * (1 - tx) + d[rightIdx + 1] * tx;
      const horizB = d[leftIdx + 2] * (1 - tx) + d[rightIdx + 2] * tx;
      const vertR = d[topIdx] * (1 - ty) + d[botIdx] * ty;
      const vertG = d[topIdx + 1] * (1 - ty) + d[botIdx + 1] * ty;
      const vertB = d[topIdx + 2] * (1 - ty) + d[botIdx + 2] * ty;
      d[i] = Math.round((horizR + vertR) * 0.5);
      d[i + 1] = Math.round((horizG + vertG) * 0.5);
      d[i + 2] = Math.round((horizB + vertB) * 0.5);
    }
  }

  // Iterative isotropic boundary-diffusion inpainting over masked region
  for (let pass = 0; pass < 20; pass++) {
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

  ctx.putImageData(imgData, 0, 0);
  return canvas.toDataURL('image/png');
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
        // Blend source texture luminance toward target local ring luminance
        const curIdx = (y * width + x) * 4;
        const curLum = (sourcePixels[curIdx] + sourcePixels[curIdx + 1] + sourcePixels[curIdx + 2]) / 3;
        const srcLum = (sourcePixels[sIdx] + sourcePixels[sIdx + 1] + sourcePixels[sIdx + 2]) / 3;
        const lumDelta = (curLum - srcLum) * 0.25;
        out[outIdx] = Math.max(0, Math.min(255, Math.round(sourcePixels[sIdx] + lumDelta)));
        out[outIdx + 1] = Math.max(0, Math.min(255, Math.round(sourcePixels[sIdx + 1] + lumDelta)));
        out[outIdx + 2] = Math.max(0, Math.min(255, Math.round(sourcePixels[sIdx + 2] + lumDelta)));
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
  const strength = Math.max(0.18, Math.min(0.95, opacity / 100));
  const touched = new Uint8Array(width * height);

  for (let k = 1; k < points.length; k++) {
    const p0x = points[k - 1].x * width;
    const p0y = points[k - 1].y * height;
    const p1x = points[k].x * width;
    const p1y = points[k].y * height;
    const segDx = p1x - p0x;
    const segDy = p1y - p0y;
    const segLen = Math.hypot(segDx, segDy);
    if (segLen < 0.5) continue;

    const steps = Math.max(1, Math.ceil(segLen / Math.max(2, radius * 0.35)));
    for (let s = 1; s <= steps; s++) {
      const cx = p0x + (segDx * s) / steps;
      const cy = p0y + (segDy * s) / steps;
      const pullX = (segDx / segLen) * Math.min(radius * 0.65, Math.max(2.5, segLen * 0.45));
      const pullY = (segDy / segLen) * Math.min(radius * 0.65, Math.max(2.5, segLen * 0.45));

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
          touched[y * width + x] = Math.max(touched[y * width + x], Math.round(255 * Math.min(1, falloff * 1.35)));
        }
      }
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

/**
 * 2x Super-Resolution Upscale with edge-sharpening detail synthesis
 */
export async function upscaleImageOffline(sourceDataUrl: string): Promise<{ dataUrl: string; width: number; height: number }> {
  const img = await loadImageElement(sourceDataUrl);
  const srcW = img.naturalWidth || img.width;
  const srcH = img.naturalHeight || img.height;
  // Cap at 3840px to prevent browser OOM
  const scale = Math.max(srcW, srcH) * 2 > 3840 ? 3840 / Math.max(srcW, srcH) : 2;
  const dstW = Math.round(srcW * scale);
  const dstH = Math.round(srcH * scale);

  const canvas = document.createElement('canvas');
  canvas.width = dstW;
  canvas.height = dstH;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Canvas 2D context unavailable');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, dstW, dstH);

  // Subtle unsharp detail pass
  const imgData = ctx.getImageData(0, 0, dstW, dstH);
  const src = new Uint8ClampedArray(imgData.data);
  const out = imgData.data;
  for (let y = 1; y < dstH - 1; y++) {
    for (let x = 1; x < dstW - 1; x++) {
      const i = (y * dstW + x) * 4;
      for (let c = 0; c < 3; c++) {
        const avg =
          (src[((y - 1) * dstW + x) * 4 + c] +
            src[((y + 1) * dstW + x) * 4 + c] +
            src[(y * dstW + x - 1) * 4 + c] +
            src[(y * dstW + x + 1) * 4 + c]) *
          0.25;
        const val = src[i + c] + (src[i + c] - avg) * 0.42;
        out[i + c] = val < 0 ? 0 : val > 255 ? 255 : Math.round(val);
      }
    }
  }
  ctx.putImageData(imgData, 0, 0);
  return {
    dataUrl: canvas.toDataURL('image/png'),
    width: dstW,
    height: dstH,
  };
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

/**
 * Computes a refined grayscale/alpha matte buffer (0..255 per pixel) for Select & Mask
 * with Edge Radius, Smooth, Feather, Contrast, and Shift Edge (-100..+100).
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

  // 2. Smooth & Edge-aware border snap (uses image luminance gradient around edge band)
  const smoothSteps = Math.max(0, Math.round(opts.smooth / 4));
  const edgeRad = Math.max(0, Math.round(opts.edgeRadius));
  if (smoothSteps > 0 || edgeRad > 0) {
    const blurRad = Math.max(1, Math.min(8, Math.round((opts.smooth + opts.edgeRadius) * 0.35)));
    const next = new Float32Array(n);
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
            if (edgeRad > 0) {
              const idxS = sp * 4;
              const lumS = 0.299 * pixels[idxS] + 0.587 * pixels[idxS + 1] + 0.114 * pixels[idxS + 2];
              const diff = Math.abs(lumS - lumC);
              w = Math.exp(-(diff * diff) / (2 * 28 * 28));
            }
            sum += matte[sp] * w;
            wSum += w;
          }
        }
        const blended = wSum > 0 ? sum / wSum : centerVal;
        next[p] = blended;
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



