import { SelectionAlgebraMode, SelectionRect } from '../types/editor';
import { isPointInSelection } from './pixelTools';
import {
  clusterBackgroundPaletteLab,
  fastGuidedFilterGray,
  labDeltaE,
  srgbToLab,
} from './highSpeedEngine';

export interface SoftSelectionBuffer {
  width: number;
  height: number;
  /** Normalized soft alpha values in [0.0, 1.0] */
  alpha: Float32Array<ArrayBuffer>;
}

export type SelectionColorSpace = 'lab' | 'hsv' | 'rgb';

export type ColorRangePreset =
  | 'sampled'
  | 'highlights'
  | 'midtones'
  | 'shadows'
  | 'reds'
  | 'greens'
  | 'blues';

export interface ColorRangeConfig {
  preset: ColorRangePreset;
  colorSpace: SelectionColorSpace;
  sampleRgb: [number, number, number];
  /** 0..100 soft transition width */
  fuzziness: number;
  /** 0..100 range clamp */
  range: number;
  invert?: boolean;
}

export interface FocusAreaConfig {
  /** 0..100 sharpness cutoff */
  inFocusRange: number;
  /** 0..100 edge energy sensitivity */
  sensitivity: number;
  /** 0..8 morphological cleanup radius */
  noiseCleanup: number;
  /** 0..16 soft edge feather */
  softness: number;
}

export interface TransformSelectionConfig {
  scaleX: number; // 0.1..3.0
  scaleY: number;
  rotateDeg: number; // -180..180
  translateX: number; // normalized -0.5..0.5
  translateY: number;
  skewX: number; // -0.8..0.8
}

export interface MattingPipelineConfig {
  /** Unknown band half-width in pixels around the silhouette edge (1..24) */
  edgeRadius: number;
  /** Smooth alpha transition (0..10) */
  smooth: number;
  /** Shift edge inward/outward (-100..100) */
  shiftEdge: number;
  /** Contrast boost on matte (0..100) */
  contrast: number;
  /** Color decontamination spill removal strength (0..100) */
  decontaminate: number;
  /** Optional feather after matting (0..16) */
  feather: number;
}

export interface MattingPipelineResult {
  trimap: Float32Array<ArrayBuffer>; // 0 = BG, 0.5 = Unknown, 1 = FG
  alpha: SoftSelectionBuffer;
  decontaminatedRgba: Uint8ClampedArray<ArrayBuffer>;
  coveragePct: number;
  durationMs: number;
}

const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
const clamp255 = (v: number): number => (v < 0 ? 0 : v > 255 ? 255 : Math.round(v));

function makeFloatBuffer(len: number): Float32Array<ArrayBuffer> {
  return new Float32Array(new ArrayBuffer(len * 4));
}

export function createSoftMask(width: number, height: number, fill = 0): SoftSelectionBuffer {
  const alpha = makeFloatBuffer(width * height);
  if (fill !== 0) alpha.fill(clamp01(fill));
  return { width, height, alpha };
}

export function toUint8Alpha(buf: SoftSelectionBuffer): Uint8Array {
  const out = new Uint8Array(buf.alpha.length);
  for (let i = 0; i < buf.alpha.length; i++) {
    out[i] = clamp255(buf.alpha[i] * 255);
  }
  return out;
}

export function fromUint8Alpha(alpha: Uint8Array, width: number, height: number): SoftSelectionBuffer {
  const out = makeFloatBuffer(width * height);
  const len = Math.min(out.length, alpha.length);
  for (let i = 0; i < len; i++) out[i] = alpha[i] / 255;
  return { width, height, alpha: out };
}

/**
 * Resolution-independent bilinear resampler for soft alpha masks.
 */
export function resampleSoftMask(
  src: SoftSelectionBuffer,
  newWidth: number,
  newHeight: number
): SoftSelectionBuffer {
  const nw = Math.max(1, Math.round(newWidth));
  const nh = Math.max(1, Math.round(newHeight));
  if (src.width === nw && src.height === nh) {
    const copy = makeFloatBuffer(src.alpha.length);
    copy.set(src.alpha);
    return { width: nw, height: nh, alpha: copy };
  }
  const out = makeFloatBuffer(nw * nh);
  const sxRatio = src.width / nw;
  const syRatio = src.height / nh;
  for (let y = 0; y < nh; y++) {
    const sy = Math.max(0, Math.min(src.height - 1, (y + 0.5) * syRatio - 0.5));
    const y0 = Math.floor(sy);
    const y1 = Math.min(src.height - 1, y0 + 1);
    const fy = sy - y0;
    for (let x = 0; x < nw; x++) {
      const sx = Math.max(0, Math.min(src.width - 1, (x + 0.5) * sxRatio - 0.5));
      const x0 = Math.floor(sx);
      const x1 = Math.min(src.width - 1, x0 + 1);
      const fx = sx - x0;
      const top =
        src.alpha[y0 * src.width + x0] * (1 - fx) + src.alpha[y0 * src.width + x1] * fx;
      const bot =
        src.alpha[y1 * src.width + x0] * (1 - fx) + src.alpha[y1 * src.width + x1] * fx;
      out[y * nw + x] = top * (1 - fy) + bot * fy;
    }
  }
  return { width: nw, height: nh, alpha: out };
}

/**
 * Selection Algebra: Replace, Add (Union), Subtract (Difference), Intersect.
 */
export function combineSoftMasks(
  existing: SoftSelectionBuffer | null,
  incoming: SoftSelectionBuffer,
  mode: SelectionAlgebraMode
): SoftSelectionBuffer {
  if (!existing || mode === 'replace') {
    const copy = makeFloatBuffer(incoming.alpha.length);
    copy.set(incoming.alpha);
    return { width: incoming.width, height: incoming.height, alpha: copy };
  }
  const b =
    incoming.width === existing.width && incoming.height === existing.height
      ? incoming
      : resampleSoftMask(incoming, existing.width, existing.height);
  const out = makeFloatBuffer(existing.alpha.length);
  for (let i = 0; i < out.length; i++) {
    const av = existing.alpha[i];
    const bv = b.alpha[i];
    if (mode === 'add') out[i] = Math.max(av, bv);
    else if (mode === 'subtract') out[i] = clamp01(av - bv);
    else if (mode === 'intersect') out[i] = Math.min(av, bv);
    else out[i] = bv;
  }
  return { width: existing.width, height: existing.height, alpha: out };
}

export function invertSoftMask(src: SoftSelectionBuffer): SoftSelectionBuffer {
  const out = makeFloatBuffer(src.alpha.length);
  for (let i = 0; i < out.length; i++) out[i] = clamp01(1 - src.alpha[i]);
  return { width: src.width, height: src.height, alpha: out };
}

export function selectionRectToSoftMask(
  selection: SelectionRect | null,
  width = 192,
  height = 192
): SoftSelectionBuffer {
  if (!selection) return createSoftMask(width, height, 0);
  if (selection.alphaMask) {
    return resampleSoftMask(
      fromUint8Alpha(selection.alphaMask.alpha, selection.alphaMask.width, selection.alphaMask.height),
      width,
      height
    );
  }
  const out = makeFloatBuffer(width * height);
  for (let y = 0; y < height; y++) {
    const ny = (y + 0.5) / height;
    for (let x = 0; x < width; x++) {
      const nx = (x + 0.5) / width;
      out[y * width + x] = isPointInSelection(nx, ny, selection) ? 1 : 0;
    }
  }
  return { width, height, alpha: out };
}

export function computeMaskCoveragePct(buf: SoftSelectionBuffer): number {
  if (buf.alpha.length === 0) return 0;
  let sum = 0;
  for (let i = 0; i < buf.alpha.length; i++) sum += buf.alpha[i];
  return Math.round((sum / buf.alpha.length) * 1000) / 10;
}

export function createSoftMaskHighlightDataUrl(
  buf: SoftSelectionBuffer,
  mode: 'overlay' | 'rubylith' | 'grayscale' = 'overlay'
): string {
  if (typeof document === 'undefined') return '';
  const c = document.createElement('canvas');
  c.width = buf.width;
  c.height = buf.height;
  const ctx = c.getContext('2d');
  if (!ctx) return '';
  const img = ctx.createImageData(buf.width, buf.height);
  const d = img.data;
  const { width, height, alpha } = buf;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const p = y * width + x;
      const a = alpha[p];
      const i = p * 4;
      if (mode === 'grayscale') {
        const g = clamp255(a * 255);
        d[i] = g;
        d[i + 1] = g;
        d[i + 2] = g;
        d[i + 3] = 255;
      } else if (mode === 'rubylith') {
        // Photoshop Quick Mask: unselected area tinted translucent rose red
        const maskOpacity = clamp255((1 - a) * 155);
        d[i] = 225;
        d[i + 1] = 29;
        d[i + 2] = 72;
        d[i + 3] = maskOpacity;
      } else {
        if (a <= 0.01) continue;
        const isEdge =
          a >= 0.45 &&
          (x === 0 ||
            x === width - 1 ||
            y === 0 ||
            y === height - 1 ||
            alpha[p - 1] < 0.45 ||
            alpha[p + 1] < 0.45 ||
            alpha[p - width] < 0.45 ||
            alpha[p + width] < 0.45);
        if (isEdge) {
          d[i] = 56;
          d[i + 1] = 189;
          d[i + 2] = 248;
          d[i + 3] = 235;
        } else {
          d[i] = 14;
          d[i + 1] = 165;
          d[i + 2] = 233;
          d[i + 3] = clamp255(a * 52);
        }
      }
    }
  }
  ctx.putImageData(img, 0, 0);
  return c.toDataURL('image/png');
}

export function softMaskToSelectionRect(
  buf: SoftSelectionBuffer,
  featherPx?: number
): SelectionRect | null {
  const { width, height, alpha } = buf;
  let minX = width;
  let maxX = -1;
  let minY = height;
  let maxY = -1;
  let nonZero = 0;

  const u8Alpha = new Uint8Array(width * height);
  const binMask = new Uint8Array(width * height);

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const p = y * width + x;
      const a = clamp01(alpha[p]);
      const q = clamp255(a * 255);
      u8Alpha[p] = q;
      if (q >= 12) {
        nonZero++;
        binMask[p] = q >= 115 ? 1 : 0;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (nonZero === 0 || maxX < minX || maxY < minY) return null;

  return {
    x: minX / width,
    y: minY / height,
    width: Math.max(0.01, (maxX - minX + 1) / width),
    height: Math.max(0.01, (maxY - minY + 1) / height),
    shape: 'wand',
    wandMask: { width, height, mask: binMask },
    alphaMask: { width, height, alpha: u8Alpha },
    featherPx,
    maskDataUrl: createSoftMaskHighlightDataUrl(buf, 'overlay'),
  };
}

/**
 * Edge-clamped separable 1D Gaussian blur on soft alpha buffer (Modify > Feather).
 * Edge-clamping prevents dark border falloff along canvas edges.
 */
export function modifyFeather(src: SoftSelectionBuffer, radiusPx: number): SoftSelectionBuffer {
  const r = Math.max(0, Math.min(28, Math.round(radiusPx)));
  if (r <= 0) {
    const copy = makeFloatBuffer(src.alpha.length);
    copy.set(src.alpha);
    return { width: src.width, height: src.height, alpha: copy };
  }
  const sigma = Math.max(0.6, r * 0.5);
  const kLen = r * 2 + 1;
  const kernel = makeFloatBuffer(kLen);
  let sum = 0;
  for (let i = -r; i <= r; i++) {
    const w = Math.exp(-(i * i) / (2 * sigma * sigma));
    kernel[i + r] = w;
    sum += w;
  }
  for (let i = 0; i < kLen; i++) kernel[i] /= sum;

  const { width, height, alpha } = src;
  const tmp = makeFloatBuffer(alpha.length);
  const dst = makeFloatBuffer(alpha.length);

  for (let y = 0; y < height; y++) {
    const row = y * width;
    for (let x = 0; x < width; x++) {
      let acc = 0;
      for (let k = -r; k <= r; k++) {
        const sx = Math.max(0, Math.min(width - 1, x + k));
        acc += alpha[row + sx] * kernel[k + r];
      }
      tmp[row + x] = acc;
    }
  }
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let acc = 0;
      for (let k = -r; k <= r; k++) {
        const sy = Math.max(0, Math.min(height - 1, y + k));
        acc += tmp[sy * width + x] * kernel[k + r];
      }
      dst[y * width + x] = clamp01(acc);
    }
  }
  return { width, height, alpha: dst };
}

/**
 * Circular-kernel morphological dilation (deltaPx > 0) or erosion (deltaPx < 0)
 * for Modify > Expand / Contract.
 */
export function modifyExpandContract(
  src: SoftSelectionBuffer,
  deltaPx: number
): SoftSelectionBuffer {
  const rad = Math.max(0, Math.min(20, Math.round(Math.abs(deltaPx))));
  if (rad === 0) {
    const copy = makeFloatBuffer(src.alpha.length);
    copy.set(src.alpha);
    return { width: src.width, height: src.height, alpha: copy };
  }
  const dilate = deltaPx > 0;
  const { width, height, alpha } = src;
  const out = makeFloatBuffer(alpha.length);
  const offsets: Array<[number, number]> = [];
  const r2 = rad * rad + 0.25;
  for (let ky = -rad; ky <= rad; ky++) {
    for (let kx = -rad; kx <= rad; kx++) {
      if (kx * kx + ky * ky <= r2) offsets.push([kx, ky]);
    }
  }
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let best = dilate ? 0 : 1;
      for (let o = 0; o < offsets.length; o++) {
        const sx = x + offsets[o][0];
        const sy = y + offsets[o][1];
        const v =
          sx < 0 || sx >= width || sy < 0 || sy >= height
            ? dilate
              ? 0
              : 1
            : alpha[sy * width + sx];
        if (dilate ? v > best : v < best) best = v;
      }
      out[y * width + x] = best;
    }
  }
  return { width, height, alpha: out };
}

/**
 * Modify > Border: computes a soft ring band around the current selection contour.
 */
export function modifyBorder(src: SoftSelectionBuffer, widthPx: number): SoftSelectionBuffer {
  const half = Math.max(1, Math.min(18, Math.round(widthPx * 0.5)));
  const outer = modifyExpandContract(src, half);
  const inner = modifyExpandContract(src, -half);
  const out = makeFloatBuffer(src.alpha.length);
  for (let i = 0; i < out.length; i++) {
    out[i] = clamp01(outer.alpha[i] - inner.alpha[i]);
  }
  return { width: src.width, height: src.height, alpha: out };
}

/**
 * Modify > Smooth: blurs the silhouette contour and softly re-sharpens to remove jagged pixels.
 */
export function modifySmooth(src: SoftSelectionBuffer, radiusPx: number): SoftSelectionBuffer {
  const blurred = modifyFeather(src, Math.max(1, radiusPx));
  const out = makeFloatBuffer(blurred.alpha.length);
  for (let i = 0; i < out.length; i++) {
    const v = blurred.alpha[i];
    // Smooth S-curve around 0.5 to round corners cleanly
    out[i] = clamp01((v - 0.5) * 2.4 + 0.5);
  }
  return { width: src.width, height: src.height, alpha: out };
}

// ---------------------------------------------------------------------------
// Color space conversions (RGB <-> HSV / CIELAB)
// ---------------------------------------------------------------------------

function rgbToHsv(r: number, g: number, b: number): [number, number, number] {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const d = max - min;
  let h = 0;
  if (d !== 0) {
    if (max === rn) h = ((gn - bn) / d) % 6;
    else if (max === gn) h = (bn - rn) / d + 2;
    else h = (rn - gn) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  const s = max === 0 ? 0 : d / max;
  return [h, s, max];
}

function rgbToLab(r: number, g: number, b: number): [number, number, number] {
  const lin = (c: number) => {
    const v = c / 255;
    return v > 0.04045 ? Math.pow((v + 0.055) / 1.055, 2.4) : v / 12.92;
  };
  const rl = lin(r);
  const gl = lin(g);
  const bl = lin(b);
  const x = (rl * 0.4124 + gl * 0.3576 + bl * 0.1805) / 0.95047;
  const y = rl * 0.2126 + gl * 0.7152 + bl * 0.0722;
  const z = (rl * 0.0193 + gl * 0.1192 + bl * 0.9505) / 1.08883;
  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  return [116 * f(y) - 16, 500 * (f(x) - f(y)), 200 * (f(y) - f(z))];
}

function normalizedColorDistance(
  r1: number,
  g1: number,
  b1: number,
  r2: number,
  g2: number,
  b2: number,
  space: SelectionColorSpace
): number {
  if (space === 'rgb') {
    return Math.hypot(r1 - r2, g1 - g2, b1 - b2) / 441.67;
  }
  if (space === 'hsv') {
    const [h1, s1, v1] = rgbToHsv(r1, g1, b1);
    const [h2, s2, v2] = rgbToHsv(r2, g2, b2);
    const dh = Math.min(Math.abs(h1 - h2), 360 - Math.abs(h1 - h2)) / 180;
    const ds = Math.abs(s1 - s2);
    const dv = Math.abs(v1 - v2);
    return Math.hypot(dh * 0.75 * Math.max(s1, s2), ds * 0.85, dv * 0.7) / 1.4;
  }
  // CIELAB Delta E normalized to [0..1]
  const [l1, a1, bb1] = rgbToLab(r1, g1, b1);
  const [l2, a2, bb2] = rgbToLab(r2, g2, b2);
  return Math.min(1, Math.hypot(l1 - l2, a1 - a2, bb1 - bb2) / 100);
}

/**
 * Select > Color Range supporting Lab / HSV / RGB + Tonal Presets + Fuzziness + Range clamp.
 */
export function computeColorRangeSoftMask(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  config: ColorRangeConfig
): SoftSelectionBuffer {
  const out = makeFloatBuffer(width * height);
  const fuzz = Math.max(0.02, config.fuzziness / 100);
  const rangeNorm = Math.max(0.05, config.range / 100);
  const [sr, sg, sb] = config.sampleRgb;

  for (let i = 0; i < width * height; i++) {
    const p = i * 4;
    const r = rgba[p];
    const g = rgba[p + 1];
    const b = rgba[p + 2];
    const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;

    let score = 0;
    if (config.preset === 'highlights') {
      const thresh = 1 - rangeNorm * 0.75;
      score = clamp01((lum - thresh + fuzz * 0.35) / Math.max(0.05, fuzz * 0.7));
    } else if (config.preset === 'shadows') {
      const thresh = rangeNorm * 0.75;
      score = clamp01((thresh - lum + fuzz * 0.35) / Math.max(0.05, fuzz * 0.7));
    } else if (config.preset === 'midtones') {
      const dist = Math.abs(lum - 0.5);
      const span = 0.18 + rangeNorm * 0.25;
      score = clamp01(1 - Math.max(0, dist - span * 0.5) / Math.max(0.05, fuzz * 0.5));
    } else if (config.preset === 'reds' || config.preset === 'greens' || config.preset === 'blues') {
      const [h, s] = rgbToHsv(r, g, b);
      const targetHue = config.preset === 'reds' ? 0 : config.preset === 'greens' ? 120 : 230;
      const dh = Math.min(Math.abs(h - targetHue), 360 - Math.abs(h - targetHue)) / 180;
      const hueMatch = clamp01(1 - Math.max(0, dh - rangeNorm * 0.22) / Math.max(0.05, fuzz * 0.45));
      score = hueMatch * clamp01((s - 0.08) / 0.25);
    } else {
      const d = normalizedColorDistance(r, g, b, sr, sg, sb, config.colorSpace);
      const inner = rangeNorm * 0.28;
      const outer = inner + fuzz * 0.55;
      if (d <= inner) score = 1;
      else if (d >= outer) score = 0;
      else score = 1 - (d - inner) / Math.max(0.01, outer - inner);
    }

    out[i] = config.invert ? 1 - score : score;
  }
  return { width, height, alpha: out };
}

/**
 * Select > Grow: BFS flood-fill expanding from the existing selection mask within tolerance.
 */
export function computeGrowSelection(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  seedMask: SoftSelectionBuffer,
  tolerance: number,
  colorSpace: SelectionColorSpace = 'lab'
): SoftSelectionBuffer {
  const n = width * height;
  const out = makeFloatBuffer(n);
  const visited = new Uint8Array(n);
  const queue = new Int32Array(n);
  let head = 0;
  let tail = 0;

  let sr = 0;
  let sg = 0;
  let sb = 0;
  let count = 0;

  const aligned =
    seedMask.width === width && seedMask.height === height
      ? seedMask
      : resampleSoftMask(seedMask, width, height);

  for (let i = 0; i < n; i++) {
    if (aligned.alpha[i] >= 0.4) {
      out[i] = aligned.alpha[i];
      visited[i] = 1;
      queue[tail++] = i;
      const p = i * 4;
      sr += rgba[p];
      sg += rgba[p + 1];
      sb += rgba[p + 2];
      count++;
    }
  }
  if (count === 0) {
    // Seed from center if no selection exists
    const c = Math.floor(height / 2) * width + Math.floor(width / 2);
    visited[c] = 1;
    out[c] = 1;
    queue[tail++] = c;
    sr = rgba[c * 4];
    sg = rgba[c * 4 + 1];
    sb = rgba[c * 4 + 2];
    count = 1;
  }
  const avgR = sr / count;
  const avgG = sg / count;
  const avgB = sb / count;
  const tol = Math.max(0.03, tolerance / 100) * 0.72;

  while (head < tail) {
    const idx = queue[head++];
    const x = idx % width;
    const y = (idx - x) / width;
    const neighbors = [
      x > 0 ? idx - 1 : -1,
      x < width - 1 ? idx + 1 : -1,
      y > 0 ? idx - width : -1,
      y < height - 1 ? idx + width : -1,
    ];
    for (let k = 0; k < 4; k++) {
      const ni = neighbors[k];
      if (ni < 0 || visited[ni]) continue;
      visited[ni] = 1;
      const p = ni * 4;
      const d = normalizedColorDistance(
        rgba[p],
        rgba[p + 1],
        rgba[p + 2],
        avgR,
        avgG,
        avgB,
        colorSpace
      );
      if (d <= tol) {
        out[ni] = d < tol * 0.7 ? 1 : clamp01(1 - (d - tol * 0.7) / (tol * 0.3));
        queue[tail++] = ni;
      }
    }
  }
  return { width, height, alpha: out };
}

/**
 * Select > Similar: global color-distance match across the entire image.
 */
export function computeSimilarSelection(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  seedMask: SoftSelectionBuffer,
  tolerance: number,
  colorSpace: SelectionColorSpace = 'lab'
): SoftSelectionBuffer {
  const n = width * height;
  const aligned =
    seedMask.width === width && seedMask.height === height
      ? seedMask
      : resampleSoftMask(seedMask, width, height);

  let sr = 0;
  let sg = 0;
  let sb = 0;
  let count = 0;
  for (let i = 0; i < n; i++) {
    if (aligned.alpha[i] >= 0.4) {
      const p = i * 4;
      sr += rgba[p];
      sg += rgba[p + 1];
      sb += rgba[p + 2];
      count++;
    }
  }
  if (count === 0) {
    const c = (Math.floor(height / 2) * width + Math.floor(width / 2)) * 4;
    sr = rgba[c];
    sg = rgba[c + 1];
    sb = rgba[c + 2];
    count = 1;
  }
  const avgR = sr / count;
  const avgG = sg / count;
  const avgB = sb / count;
  const tol = Math.max(0.03, tolerance / 100) * 0.75;
  const out = makeFloatBuffer(n);
  for (let i = 0; i < n; i++) {
    const p = i * 4;
    const d = normalizedColorDistance(rgba[p], rgba[p + 1], rgba[p + 2], avgR, avgG, avgB, colorSpace);
    if (d <= tol) {
      out[i] = Math.max(aligned.alpha[i], d < tol * 0.65 ? 1 : clamp01(1 - (d - tol * 0.65) / (tol * 0.35)));
    } else {
      out[i] = aligned.alpha[i];
    }
  }
  return { width, height, alpha: out };
}

/**
 * Select > Focus Area: Laplacian + Sobel edge energy map + morphological cleanup.
 */
export function computeFocusAreaMask(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  config: FocusAreaConfig
): SoftSelectionBuffer {
  const n = width * height;
  const lum = makeFloatBuffer(n);
  for (let i = 0; i < n; i++) {
    const p = i * 4;
    lum[i] = (0.299 * rgba[p] + 0.587 * rgba[p + 1] + 0.114 * rgba[p + 2]) / 255;
  }
  const energy = makeFloatBuffer(n);
  let maxE = 0.001;
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const i = y * width + x;
      // Laplacian sharpness response
      const lap = Math.abs(
        lum[i - 1] + lum[i + 1] + lum[i - width] + lum[i + width] - 4 * lum[i]
      );
      // Sobel gradient magnitude
      const gx =
        -lum[i - width - 1] +
        lum[i - width + 1] -
        2 * lum[i - 1] +
        2 * lum[i + 1] -
        lum[i + width - 1] +
        lum[i + width + 1];
      const gy =
        -lum[i - width - 1] -
        2 * lum[i - width] -
        lum[i - width + 1] +
        lum[i + width - 1] +
        2 * lum[i + width] +
        lum[i + width + 1];
      const e = lap * 1.4 + Math.hypot(gx, gy) * 0.45;
      energy[i] = e;
      if (e > maxE) maxE = e;
    }
  }
  // Smooth edge energy density into cohesive focus regions
  const smoothEnergy = modifyFeather({ width, height, alpha: energy }, 3);
  const gain = 1 + (config.sensitivity / 100) * 5.0;
  const thresh = Math.max(0.03, (100 - config.inFocusRange) / 100) * 0.42;
  const mask = makeFloatBuffer(n);
  for (let i = 0; i < n; i++) {
    const val = (smoothEnergy.alpha[i] / maxE) * gain;
    mask[i] = clamp01((val - thresh) / 0.18);
  }
  let res: SoftSelectionBuffer = { width, height, alpha: mask };
  if (config.noiseCleanup > 0) {
    // Opening: erode then dilate to drop tiny speckles
    const r = Math.min(4, Math.max(1, Math.round(config.noiseCleanup / 2)));
    res = modifyExpandContract(modifyExpandContract(res, -r), r);
  }
  if (config.softness > 0) {
    res = modifyFeather(res, config.softness);
  }
  return res;
}

/**
 * Offline multi-cue Subject segmentation (multi-cluster CIE Lab background contrast
 * + local edge saliency + center prior + Fast Guided Filter edge-snapping refinement).
 */
export function computeSubjectSegmentationMask(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  refineRadius = 4
): SoftSelectionBuffer {
  const n = width * height;
  const palette = clusterBackgroundPaletteLab(rgba, width, height, 5);
  const guideLum = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const p = i * 4;
    guideLum[i] = (0.299 * rgba[p] + 0.587 * rgba[p + 1] + 0.114 * rgba[p + 2]) / 255;
  }

  const score = makeFloatBuffer(n);
  for (let y = 0; y < height; y++) {
    const ny = (y / Math.max(1, height - 1) - 0.52) * 2;
    for (let x = 0; x < width; x++) {
      const nx = (x / Math.max(1, width - 1) - 0.5) * 2;
      const centerPrior = Math.exp(-(nx * nx * 1.15 + ny * ny * 0.95));
      const i = y * width + x;
      const p = i * 4;
      const lab = srgbToLab(rgba[p], rgba[p + 1], rgba[p + 2]);
      let minDeltaE = Infinity;
      for (let c = 0; c < palette.length; c++) {
        const d = labDeltaE(lab, palette[c]);
        if (d < minDeltaE) minDeltaE = d;
      }
      const colorDiff = Math.min(1, minDeltaE / 55);
      // Local edge energy boost so sharp foreground silhouettes hold cleanly
      const grad =
        x > 0 && y > 0
          ? Math.abs(guideLum[i] - guideLum[i - 1]) + Math.abs(guideLum[i] - guideLum[i - width])
          : 0;
      const raw = colorDiff * 0.92 + centerPrior * 0.4 + Math.min(0.18, grad * 0.65);
      score[i] = clamp01((raw - 0.40) / 0.24);
    }
  }

  // Edge-preserving Fast Guided Filter snaps the soft mask onto real contours
  const gRadius = Math.max(1, Math.min(6, Math.round(refineRadius)));
  const guided =
    width >= 6 && height >= 6
      ? fastGuidedFilterGray(guideLum, score, width, height, gRadius, 0.005)
      : score;
  const outAlpha = makeFloatBuffer(n);
  outAlpha.set(guided);
  return { width, height, alpha: outAlpha };
}

/**
 * Offline Horizon-Aware Sky segmentation (upper vertical prior + sky chroma + low texture variance).
 */
export function computeSkySegmentationMask(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  threshold = 50
): SoftSelectionBuffer {
  const n = width * height;
  const lum = makeFloatBuffer(n);
  for (let i = 0; i < n; i++) {
    const p = i * 4;
    lum[i] = (0.299 * rgba[p] + 0.587 * rgba[p + 1] + 0.114 * rgba[p + 2]) / 255;
  }

  const score = makeFloatBuffer(n);
  const cutoff = 0.28 + ((100 - threshold) / 100) * 0.34;
  for (let y = 0; y < height; y++) {
    const vNorm = y / Math.max(1, height - 1);
    const horizonPrior = clamp01(1 - Math.max(0, vNorm - 0.18) / 0.65);
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      const p = i * 4;
      const r = rgba[p];
      const g = rgba[p + 1];
      const b = rgba[p + 2];
      const [h, s, v] = rgbToHsv(r, g, b);
      // Blue/cyan sky or bright neutral overcast / warm sunset sky
      const isBlueCyan = h >= 175 && h <= 255 ? 1 : 0;
      const isSunset = (h <= 45 || h >= 320) && v >= 0.55 ? 0.75 : 0;
      const isOvercast = s <= 0.18 && v >= 0.68 ? 0.85 : 0;
      const skyColorScore = Math.max(isBlueCyan * (0.4 + s * 0.6), isSunset, isOvercast);

      // Local gradient penalty (sky is usually smoother than trees/buildings)
      const grad =
        x > 0 && y > 0
          ? Math.abs(lum[i] - lum[i - 1]) + Math.abs(lum[i] - lum[i - width])
          : 0;
      const smoothness = clamp01(1 - grad * 7);

      const combined = horizonPrior * 0.45 + skyColorScore * 0.4 + smoothness * 0.22;
      score[i] = clamp01((combined - cutoff) / 0.22);
    }
  }
  return modifyFeather(modifySmooth({ width, height, alpha: score }, 2), 2);
}

/**
 * Select > Transform Selection: affine transform directly on the soft alpha buffer
 * without altering any underlying image pixels.
 */
export function transformSelectionMask(
  src: SoftSelectionBuffer,
  cfg: TransformSelectionConfig
): SoftSelectionBuffer {
  const { width, height, alpha } = src;
  const out = makeFloatBuffer(width * height);
  const cx = width * 0.5;
  const cy = height * 0.5;
  const rad = (-cfg.rotateDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const invSx = 1 / Math.max(0.05, cfg.scaleX);
  const invSy = 1 / Math.max(0.05, cfg.scaleY);
  const tx = cfg.translateX * width;
  const ty = cfg.translateY * height;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let dx = x - cx - tx;
      let dy = y - cy - ty;
      // Inverse rotate
      const rx = dx * cos - dy * sin;
      const ry = dx * sin + dy * cos;
      // Inverse skew
      const sxPre = rx - cfg.skewX * ry;
      // Inverse scale
      const sx = sxPre * invSx + cx;
      const sy = ry * invSy + cy;

      if (sx < 0 || sx > width - 1 || sy < 0 || sy > height - 1) {
        out[y * width + x] = 0;
        continue;
      }
      const x0 = Math.floor(sx);
      const y0 = Math.floor(sy);
      const x1 = Math.min(width - 1, x0 + 1);
      const y1 = Math.min(height - 1, y0 + 1);
      const fx = sx - x0;
      const fy = sy - y0;
      const top = alpha[y0 * width + x0] * (1 - fx) + alpha[y0 * width + x1] * fx;
      const bot = alpha[y1 * width + x0] * (1 - fx) + alpha[y1 * width + x1] * fx;
      out[y * width + x] = clamp01(top * (1 - fy) + bot * fy);
    }
  }
  return { width, height, alpha: out };
}

/**
 * 3-Stage Pro Hair & Fine-Edge Matting Pipeline:
 * 1) Trimap Generation (FG=1.0, Unknown=0.5, BG=0.0)
 * 2) Local Color-Line / KNN Alpha Matting inside the Unknown band
 * 3) Foreground Color Decontamination (removes green/blue/BG halo spill)
 */
export function runAlphaMattingPipeline(
  rgba: Uint8ClampedArray,
  initialMask: SoftSelectionBuffer,
  cfg: MattingPipelineConfig
): MattingPipelineResult {
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const width = initialMask.width;
  const height = initialMask.height;
  const n = width * height;
  const band = Math.max(1, Math.min(18, Math.round(cfg.edgeRadius)));

  // Stage 1: Trimap generation via circular morphological erode / dilate
  const fgCore = modifyExpandContract(initialMask, -band);
  const bgOuter = modifyExpandContract(initialMask, band);
  const trimap = makeFloatBuffer(n);
  for (let i = 0; i < n; i++) {
    if (fgCore.alpha[i] >= 0.85) trimap[i] = 1.0;
    else if (bgOuter.alpha[i] <= 0.15) trimap[i] = 0.0;
    else trimap[i] = 0.5;
  }

  // Stage 2: Local Color-Line Alpha Matting inside Unknown band
  const refined = makeFloatBuffer(n);
  const fgColor = new Float32Array(n * 3);
  const bgColor = new Float32Array(n * 3);
  const searchR = Math.max(2, Math.min(10, band + 2));

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      const p = i * 4;
      const r = rgba[p];
      const g = rgba[p + 1];
      const b = rgba[p + 2];

      if (trimap[i] === 1.0) {
        refined[i] = 1.0;
        fgColor[i * 3] = r;
        fgColor[i * 3 + 1] = g;
        fgColor[i * 3 + 2] = b;
        bgColor[i * 3] = r;
        bgColor[i * 3 + 1] = g;
        bgColor[i * 3 + 2] = b;
        continue;
      }
      if (trimap[i] === 0.0) {
        refined[i] = 0.0;
        bgColor[i * 3] = r;
        bgColor[i * 3 + 1] = g;
        bgColor[i * 3 + 2] = b;
        continue;
      }

      // Weighted sampling of nearest known FG & BG pixels
      let fr = 0, fg = 0, fb = 0, fw = 0;
      let br = 0, bg = 0, bb = 0, bw = 0;
      const step = searchR > 5 ? 2 : 1;
      for (let ky = -searchR; ky <= searchR; ky += step) {
        const sy = y + ky;
        if (sy < 0 || sy >= height) continue;
        for (let kx = -searchR; kx <= searchR; kx += step) {
          const sx = x + kx;
          if (sx < 0 || sx >= width) continue;
          const ni = sy * width + sx;
          const tm = trimap[ni];
          if (tm === 0.5) continue;
          const dist2 = kx * kx + ky * ky + 0.5;
          const wt = 1 / dist2;
          const np = ni * 4;
          if (tm === 1.0) {
            fr += rgba[np] * wt;
            fg += rgba[np + 1] * wt;
            fb += rgba[np + 2] * wt;
            fw += wt;
          } else {
            br += rgba[np] * wt;
            bg += rgba[np + 1] * wt;
            bb += rgba[np + 2] * wt;
            bw += wt;
          }
        }
      }

      if (fw > 0 && bw > 0) {
        const mrF = fr / fw;
        const mgF = fg / fw;
        const mbF = fb / fw;
        const mrB = br / bw;
        const mgB = bg / bw;
        const mbB = bb / bw;
        fgColor[i * 3] = mrF;
        fgColor[i * 3 + 1] = mgF;
        fgColor[i * 3 + 2] = mbF;
        bgColor[i * 3] = mrB;
        bgColor[i * 3 + 1] = mgB;
        bgColor[i * 3 + 2] = mbB;

        // Closed-form projection along color line (F - B)
        const dfR = mrF - mrB;
        const dfG = mgF - mgB;
        const dfB = mbF - mbB;
        const denom = dfR * dfR + dfG * dfG + dfB * dfB;
        if (denom > 64) {
          const num = (r - mrB) * dfR + (g - mgB) * dfG + (b - mbB) * dfB;
          refined[i] = clamp01(num / denom * 0.8 + initialMask.alpha[i] * 0.2);
        } else {
          refined[i] = initialMask.alpha[i];
        }
      } else {
        refined[i] = initialMask.alpha[i];
        fgColor[i * 3] = r;
        fgColor[i * 3 + 1] = g;
        fgColor[i * 3 + 2] = b;
      }
    }
  }

  let alphaBuf: SoftSelectionBuffer = { width, height, alpha: refined };
  if (cfg.smooth > 0) {
    alphaBuf = modifyFeather(alphaBuf, Math.max(1, Math.round(cfg.smooth)));
  }

  // Shift edge & contrast curve
  const shift = (cfg.shiftEdge / 100) * 0.35;
  const contrastFactor = 1 + (cfg.contrast / 100) * 2.5;
  for (let i = 0; i < n; i++) {
    let a = alphaBuf.alpha[i] + shift;
    a = (a - 0.5) * contrastFactor + 0.5;
    alphaBuf.alpha[i] = clamp01(a);
  }
  if (cfg.feather > 0) {
    alphaBuf = modifyFeather(alphaBuf, cfg.feather);
  }

  // Stage 3: Color Decontamination along semi-transparent edges
  const decontaminated = new Uint8ClampedArray(new ArrayBuffer(rgba.length));
  const decontamStrength = clamp01(cfg.decontaminate / 100);
  for (let i = 0; i < n; i++) {
    const p = i * 4;
    const a = alphaBuf.alpha[i];
    if (decontamStrength > 0 && a > 0.04 && a < 0.96 && trimap[i] === 0.5) {
      const fr = fgColor[i * 3];
      const fg = fgColor[i * 3 + 1];
      const fb = fgColor[i * 3 + 2];
      // Blend edge RGB toward pure foreground model to strip BG color spill
      const edgeMix = decontamStrength * (1 - a * 0.65);
      decontaminated[p] = clamp255(rgba[p] * (1 - edgeMix) + fr * edgeMix);
      decontaminated[p + 1] = clamp255(rgba[p + 1] * (1 - edgeMix) + fg * edgeMix);
      decontaminated[p + 2] = clamp255(rgba[p + 2] * (1 - edgeMix) + fb * edgeMix);
    } else {
      decontaminated[p] = rgba[p];
      decontaminated[p + 1] = rgba[p + 1];
      decontaminated[p + 2] = rgba[p + 2];
    }
    decontaminated[p + 3] = clamp255(a * 255);
  }

  const t1 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  return {
    trimap,
    alpha: alphaBuf,
    decontaminatedRgba: decontaminated,
    coveragePct: computeMaskCoveragePct(alphaBuf),
    durationMs: Math.max(0.1, Math.round((t1 - t0) * 10) / 10),
  };
}

/**
 * Paint a soft circular dab directly onto a Quick Mask alpha buffer.
 * value = 1 reveals selection, value = 0 hides selection.
 */
export function paintQuickMaskStroke(
  buf: SoftSelectionBuffer,
  cxNorm: number,
  cyNorm: number,
  radiusNorm: number,
  hardness = 0.7,
  value = 1,
  opacity = 1
): SoftSelectionBuffer {
  const { width, height, alpha } = buf;
  const out = makeFloatBuffer(alpha.length);
  out.set(alpha);
  const cx = cxNorm * width;
  const cy = cyNorm * height;
  const r = Math.max(1.5, radiusNorm * Math.min(width, height));
  const minX = Math.max(0, Math.floor(cx - r));
  const maxX = Math.min(width - 1, Math.ceil(cx + r));
  const minY = Math.max(0, Math.floor(cy - r));
  const maxY = Math.min(height - 1, Math.ceil(cy + r));
  const hard = Math.max(0.05, Math.min(0.99, hardness));

  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const dist = Math.hypot(x - cx, y - cy) / r;
      if (dist > 1) continue;
      const falloff = dist <= hard ? 1 : 1 - (dist - hard) / (1 - hard);
      const t = clamp01(falloff * opacity);
      const i = y * width + x;
      out[i] = clamp01(out[i] * (1 - t) + value * t);
    }
  }
  return { width, height, alpha: out };
}
