import { BlendIfConfig, BlendMode, SmartFilterItem } from '../types/editor';

export interface BlendModeOption {
  value: BlendMode;
  label: string;
  group: 'Normal' | 'Darken' | 'Lighten' | 'Contrast' | 'Inversion' | 'Component';
}

export const PHOTOSHOP_BLEND_MODES: BlendModeOption[] = [
  { value: 'source-over', label: 'Normal', group: 'Normal' },
  { value: 'dissolve', label: 'Dissolve', group: 'Normal' },
  { value: 'darken', label: 'Darken', group: 'Darken' },
  { value: 'multiply', label: 'Multiply', group: 'Darken' },
  { value: 'color-burn', label: 'Color Burn', group: 'Darken' },
  { value: 'linear-burn', label: 'Linear Burn', group: 'Darken' },
  { value: 'darker-color', label: 'Darker Color', group: 'Darken' },
  { value: 'lighten', label: 'Lighten', group: 'Lighten' },
  { value: 'screen', label: 'Screen', group: 'Lighten' },
  { value: 'color-dodge', label: 'Color Dodge', group: 'Lighten' },
  { value: 'linear-dodge', label: 'Linear Dodge (Add)', group: 'Lighten' },
  { value: 'lighter-color', label: 'Lighter Color', group: 'Lighten' },
  { value: 'overlay', label: 'Overlay', group: 'Contrast' },
  { value: 'soft-light', label: 'Soft Light', group: 'Contrast' },
  { value: 'hard-light', label: 'Hard Light', group: 'Contrast' },
  { value: 'vivid-light', label: 'Vivid Light', group: 'Contrast' },
  { value: 'linear-light', label: 'Linear Light', group: 'Contrast' },
  { value: 'pin-light', label: 'Pin Light', group: 'Contrast' },
  { value: 'hard-mix', label: 'Hard Mix', group: 'Contrast' },
  { value: 'difference', label: 'Difference', group: 'Inversion' },
  { value: 'exclusion', label: 'Exclusion', group: 'Inversion' },
  { value: 'subtract', label: 'Subtract', group: 'Inversion' },
  { value: 'divide', label: 'Divide', group: 'Inversion' },
  { value: 'hue', label: 'Hue', group: 'Component' },
  { value: 'saturation', label: 'Saturation', group: 'Component' },
  { value: 'color', label: 'Color', group: 'Component' },
  { value: 'luminosity', label: 'Luminosity', group: 'Component' },
];

const NATIVE_CANVAS2D_MODES = new Set<BlendMode>([
  'source-over',
  'multiply',
  'screen',
  'overlay',
  'darken',
  'lighten',
  'color-dodge',
  'color-burn',
  'hard-light',
  'soft-light',
  'difference',
  'exclusion',
  'hue',
  'saturation',
  'color',
  'luminosity',
]);

export function isNativeCanvas2dBlendMode(mode: BlendMode): boolean {
  return NATIVE_CANVAS2D_MODES.has(mode);
}

/**
 * Maps any Photoshop BlendMode to the closest valid HTML Canvas2D GlobalCompositeOperation
 * for real-time interactive brush previews, while compositor uses exact pixel math.
 */
export function toCanvas2dBlendMode(mode: BlendMode): GlobalCompositeOperation {
  if (NATIVE_CANVAS2D_MODES.has(mode)) {
    return mode as GlobalCompositeOperation;
  }
  switch (mode) {
    case 'linear-dodge':
      return 'lighter';
    case 'linear-burn':
    case 'darker-color':
      return 'multiply';
    case 'lighter-color':
      return 'lighten';
    case 'vivid-light':
    case 'linear-light':
    case 'pin-light':
    case 'hard-mix':
      return 'hard-light';
    case 'subtract':
    case 'divide':
      return 'difference';
    case 'dissolve':
    default:
      return 'source-over';
  }
}

export function isBlendIfActive(blendIf?: BlendIfConfig): boolean {
  if (!blendIf || !blendIf.enabled) return false;
  return (
    blendIf.grayMin > 0 ||
    blendIf.grayMax < 255 ||
    blendIf.underMin > 0 ||
    blendIf.underMax < 255
  );
}

function clamp01(v: number): number {
  return v <= 0 ? 0 : v >= 1 ? 1 : v;
}

function luma601(r: number, g: number, b: number): number {
  return 0.299 * r + 0.587 * g + 0.114 * b;
}

function satOf(r: number, g: number, b: number): number {
  return Math.max(r, g, b) - Math.min(r, g, b);
}

function clipColor(r: number, g: number, b: number): [number, number, number] {
  const l = luma601(r, g, b);
  const n = Math.min(r, g, b);
  const x = Math.max(r, g, b);
  if (n < 0) {
    const denom = Math.max(1e-6, l - n);
    r = l + ((r - l) * l) / denom;
    g = l + ((g - l) * l) / denom;
    b = l + ((b - l) * l) / denom;
  }
  if (x > 1) {
    const denom = Math.max(1e-6, x - l);
    r = l + ((r - l) * (1 - l)) / denom;
    g = l + ((g - l) * (1 - l)) / denom;
    b = l + ((b - l) * (1 - l)) / denom;
  }
  return [clamp01(r), clamp01(g), clamp01(b)];
}

function setLum(r: number, g: number, b: number, l: number): [number, number, number] {
  const d = l - luma601(r, g, b);
  return clipColor(r + d, g + d, b + d);
}

function setSat(r: number, g: number, b: number, s: number): [number, number, number] {
  const arr = [
    { idx: 0, val: r },
    { idx: 1, val: g },
    { idx: 2, val: b },
  ].sort((a, c) => a.val - c.val);
  const minC = arr[0];
  const midC = arr[1];
  const maxC = arr[2];
  if (maxC.val > minC.val) {
    midC.val = ((midC.val - minC.val) * s) / (maxC.val - minC.val);
    maxC.val = s;
  } else {
    midC.val = 0;
    maxC.val = 0;
  }
  minC.val = 0;
  const out: [number, number, number] = [0, 0, 0];
  out[minC.idx] = minC.val;
  out[midC.idx] = midC.val;
  out[maxC.idx] = maxC.val;
  return out;
}

function blendChannelMath(b: number, s: number, mode: BlendMode): number {
  switch (mode) {
    case 'darken':
      return Math.min(b, s);
    case 'multiply':
      return b * s;
    case 'color-burn':
      return s <= 0 ? 0 : 1 - Math.min(1, (1 - b) / s);
    case 'linear-burn':
      return Math.max(0, b + s - 1);
    case 'lighten':
      return Math.max(b, s);
    case 'screen':
      return 1 - (1 - b) * (1 - s);
    case 'color-dodge':
      return s >= 1 ? 1 : Math.min(1, b / (1 - s));
    case 'linear-dodge':
      return Math.min(1, b + s);
    case 'overlay':
      return b <= 0.5 ? 2 * b * s : 1 - 2 * (1 - b) * (1 - s);
    case 'soft-light':
      return s <= 0.5
        ? b - (1 - 2 * s) * b * (1 - b)
        : b + (2 * s - 1) * ((b <= 0.25 ? ((16 * b - 12) * b + 4) * b : Math.sqrt(b)) - b);
    case 'hard-light':
      return s <= 0.5 ? 2 * b * s : 1 - 2 * (1 - b) * (1 - s);
    case 'vivid-light':
      return s <= 0.5
        ? s <= 0 ? 0 : 1 - Math.min(1, (1 - b) / (2 * s))
        : s >= 1 ? 1 : Math.min(1, b / (2 * (1 - s)));
    case 'linear-light':
      return clamp01(b + 2 * s - 1);
    case 'pin-light':
      return s <= 0.5 ? Math.min(b, 2 * s) : Math.max(b, 2 * s - 1);
    case 'hard-mix':
      return b + s >= 1 ? 1 : 0;
    case 'difference':
      return Math.abs(b - s);
    case 'exclusion':
      return b + s - 2 * b * s;
    case 'subtract':
      return Math.max(0, b - s);
    case 'divide':
      return s <= 0.0001 ? 1 : Math.min(1, b / s);
    default:
      return s;
  }
}

function blendRgbTriplet(
  br: number,
  bg: number,
  bb: number,
  sr: number,
  sg: number,
  sb: number,
  mode: BlendMode
): [number, number, number] {
  if (mode === 'source-over' || mode === 'dissolve') return [sr, sg, sb];
  if (mode === 'darker-color') {
    return luma601(sr, sg, sb) < luma601(br, bg, bb) ? [sr, sg, sb] : [br, bg, bb];
  }
  if (mode === 'lighter-color') {
    return luma601(sr, sg, sb) > luma601(br, bg, bb) ? [sr, sg, sb] : [br, bg, bb];
  }
  if (mode === 'hue') {
    const [r, g, b] = setSat(sr, sg, sb, satOf(br, bg, bb));
    return setLum(r, g, b, luma601(br, bg, bb));
  }
  if (mode === 'saturation') {
    const [r, g, b] = setSat(br, bg, bb, satOf(sr, sg, sb));
    return setLum(r, g, b, luma601(br, bg, bb));
  }
  if (mode === 'color') {
    return setLum(sr, sg, sb, luma601(br, bg, bb));
  }
  if (mode === 'luminosity') {
    return setLum(br, bg, bb, luma601(sr, sg, sb));
  }
  return [
    blendChannelMath(br, sr, mode),
    blendChannelMath(bg, sg, mode),
    blendChannelMath(bb, sb, mode),
  ];
}

function evalRangeFactor(val255: number, minClip: number, maxClip: number, feather: number): number {
  const f = Math.max(0.5, feather);
  let low = 1;
  if (minClip > 0) {
    if (val255 <= minClip - f) low = 0;
    else if (val255 < minClip + f) low = (val255 - (minClip - f)) / (2 * f);
  }
  let high = 1;
  if (maxClip < 255) {
    if (val255 >= maxClip + f) high = 0;
    else if (val255 > maxClip - f) high = (maxClip + f - val255) / (2 * f);
  }
  return Math.max(0, Math.min(1, Math.min(low, high)));
}

/**
 * Pure-TS Adobe Photoshop 27-mode pixel compositor + Blend If luminance range clipper.
 * Blends `topRgba` over `bottomRgba` and returns composited RGBA buffer.
 */
export function blendRgbaBuffersWithBlendIf(
  bottomRgba: Uint8ClampedArray,
  topRgba: Uint8ClampedArray,
  width: number,
  height: number,
  blendMode: BlendMode,
  opacity01: number,
  blendIf?: BlendIfConfig
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(bottomRgba.length);
  const useBlendIf = isBlendIfActive(blendIf);
  const gMin = blendIf?.grayMin ?? 0;
  const gMax = blendIf?.grayMax ?? 255;
  const uMin = blendIf?.underMin ?? 0;
  const uMax = blendIf?.underMax ?? 255;
  const feather = blendIf?.feather ?? 12;

  const pixelCount = Math.min(width * height, Math.floor(bottomRgba.length / 4), Math.floor(topRgba.length / 4));
  for (let i = 0; i < pixelCount; i++) {
    const p = i * 4;
    const ba = (bottomRgba[p + 3] ?? 0) / 255;
    let sa = ((topRgba[p + 3] ?? 0) / 255) * opacity01;

    const br = (bottomRgba[p] ?? 0) / 255;
    const bg = (bottomRgba[p + 1] ?? 0) / 255;
    const bb = (bottomRgba[p + 2] ?? 0) / 255;

    const sr = (topRgba[p] ?? 0) / 255;
    const sg = (topRgba[p + 1] ?? 0) / 255;
    const sb = (topRgba[p + 2] ?? 0) / 255;

    if (useBlendIf && sa > 0) {
      const topLum = 0.299 * (topRgba[p] ?? 0) + 0.587 * (topRgba[p + 1] ?? 0) + 0.114 * (topRgba[p + 2] ?? 0);
      const underLum = 0.299 * (bottomRgba[p] ?? 0) + 0.587 * (bottomRgba[p + 1] ?? 0) + 0.114 * (bottomRgba[p + 2] ?? 0);
      const tf = evalRangeFactor(topLum, gMin, gMax, feather);
      const uf = evalRangeFactor(underLum, uMin, uMax, feather);
      sa *= tf * uf;
    }

    if (blendMode === 'dissolve' && sa > 0 && sa < 0.999) {
      // Deterministic spatial hash noise matching Photoshop Dissolve dither
      const hash = Math.sin(i * 12.9898 + (i % Math.max(1, width)) * 78.233) * 43758.5453;
      const frac = hash - Math.floor(hash);
      sa = frac <= sa ? 1 : 0;
    }

    if (sa <= 0.0001) {
      out[p] = bottomRgba[p];
      out[p + 1] = bottomRgba[p + 1];
      out[p + 2] = bottomRgba[p + 2];
      out[p + 3] = bottomRgba[p + 3];
      continue;
    }

    const [mr, mg, mb] = ba > 0.001 ? blendRgbTriplet(br, bg, bb, sr, sg, sb, blendMode) : [sr, sg, sb];
    // Porter-Duff non-separable W3C compositing: C = (1 - as)*ab*Cb + as*(1 - ab)*Cs + as*ab*B(Cb, Cs)
    const oa = sa + ba * (1 - sa);
    if (oa <= 0.0001) {
      out[p] = out[p + 1] = out[p + 2] = out[p + 3] = 0;
      continue;
    }
    const r = ((1 - sa) * ba * br + sa * (1 - ba) * sr + sa * ba * mr) / oa;
    const g = ((1 - sa) * ba * bg + sa * (1 - ba) * sg + sa * ba * mg) / oa;
    const b = ((1 - sa) * ba * bb + sa * (1 - ba) * sb + sa * ba * mb) / oa;

    out[p] = Math.max(0, Math.min(255, Math.round(r * 255)));
    out[p + 1] = Math.max(0, Math.min(255, Math.round(g * 255)));
    out[p + 2] = Math.max(0, Math.min(255, Math.round(b * 255)));
    out[p + 3] = Math.max(0, Math.min(255, Math.round(oa * 255)));
  }

  return out;
}

function fastBoxBlurRgba(src: Uint8ClampedArray, w: number, h: number, radius: number): Uint8ClampedArray {
  const rad = Math.max(1, Math.min(24, Math.round(radius)));
  const temp = new Uint8ClampedArray(src.length);
  const out = new Uint8ClampedArray(src.length);
  const win = rad * 2 + 1;

  // Horizontal pass
  for (let y = 0; y < h; y++) {
    const row = y * w;
    for (let x = 0; x < w; x++) {
      let r = 0, g = 0, b = 0, a = 0;
      for (let k = -rad; k <= rad; k++) {
        const sx = Math.max(0, Math.min(w - 1, x + k));
        const p = (row + sx) * 4;
        r += src[p];
        g += src[p + 1];
        b += src[p + 2];
        a += src[p + 3];
      }
      const dp = (row + x) * 4;
      temp[dp] = Math.round(r / win);
      temp[dp + 1] = Math.round(g / win);
      temp[dp + 2] = Math.round(b / win);
      temp[dp + 3] = Math.round(a / win);
    }
  }

  // Vertical pass
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let r = 0, g = 0, b = 0, a = 0;
      for (let k = -rad; k <= rad; k++) {
        const sy = Math.max(0, Math.min(h - 1, y + k));
        const p = (sy * w + x) * 4;
        r += temp[p];
        g += temp[p + 1];
        b += temp[p + 2];
        a += temp[p + 3];
      }
      const dp = (y * w + x) * 4;
      out[dp] = Math.round(r / win);
      out[dp + 1] = Math.round(g / win);
      out[dp + 2] = Math.round(b / win);
      out[dp + 3] = Math.round(a / win);
    }
  }
  return out;
}

/**
 * Evaluates a stack of non-destructive Photoshop Smart Filters onto an RGBA buffer.
 */
export function applySmartFiltersBuffer(
  src: Uint8ClampedArray,
  width: number,
  height: number,
  filters: SmartFilterItem[]
): Uint8ClampedArray {
  let current = new Uint8ClampedArray(src);
  for (const f of filters) {
    if (!f.enabled || f.amount <= 0) continue;
    const amt = Math.max(0, Math.min(100, f.amount)) / 100;
    const rad = Math.max(1, Math.min(20, Math.round((f.radius ?? 4) * Math.min(1, Math.max(width, height) / 900 + 0.35))));

    if (f.kind === 'gaussian-blur') {
      const blurred = fastBoxBlurRgba(current, width, height, Math.max(1, Math.round((f.radius ?? 6) * amt)));
      for (let i = 0; i < current.length; i++) {
        current[i] = Math.round(current[i] * (1 - amt) + blurred[i] * amt);
      }
    } else if (f.kind === 'unsharp-mask') {
      const blurred = fastBoxBlurRgba(current, width, height, rad);
      const gain = amt * 1.85;
      for (let i = 0; i < current.length; i += 4) {
        current[i] = Math.max(0, Math.min(255, Math.round(current[i] + (current[i] - blurred[i]) * gain)));
        current[i + 1] = Math.max(0, Math.min(255, Math.round(current[i + 1] + (current[i + 1] - blurred[i + 1]) * gain)));
        current[i + 2] = Math.max(0, Math.min(255, Math.round(current[i + 2] + (current[i + 2] - blurred[i + 2]) * gain)));
      }
    } else if (f.kind === 'high-pass') {
      const blurred = fastBoxBlurRgba(current, width, height, rad);
      for (let i = 0; i < current.length; i += 4) {
        const hr = Math.max(0, Math.min(255, Math.round(128 + (current[i] - blurred[i]) * (0.8 + amt))));
        const hg = Math.max(0, Math.min(255, Math.round(128 + (current[i + 1] - blurred[i + 1]) * (0.8 + amt))));
        const hb = Math.max(0, Math.min(255, Math.round(128 + (current[i + 2] - blurred[i + 2]) * (0.8 + amt))));
        current[i] = Math.round(current[i] * (1 - amt) + hr * amt);
        current[i + 1] = Math.round(current[i + 1] * (1 - amt) + hg * amt);
        current[i + 2] = Math.round(current[i + 2] * (1 - amt) + hb * amt);
      }
    } else if (f.kind === 'denoise') {
      const next = new Uint8ClampedArray(current);
      const threshold = 18 + amt * 46;
      for (let y = 1; y < height - 1; y++) {
        for (let x = 1; x < width - 1; x++) {
          const p = (y * width + x) * 4;
          let sr = 0, sg = 0, sb = 0, wsum = 0;
          for (let ky = -1; ky <= 1; ky++) {
            for (let kx = -1; kx <= 1; kx++) {
              const np = ((y + ky) * width + (x + kx)) * 4;
              const diff = Math.abs(current[np] - current[p]) + Math.abs(current[np + 1] - current[p + 1]) + Math.abs(current[np + 2] - current[p + 2]);
              const w = Math.exp(-(diff * diff) / (2 * threshold * threshold));
              sr += current[np] * w;
              sg += current[np + 1] * w;
              sb += current[np + 2] * w;
              wsum += w;
            }
          }
          if (wsum > 0) {
            next[p] = Math.round(current[p] * (1 - amt) + (sr / wsum) * amt);
            next[p + 1] = Math.round(current[p + 1] * (1 - amt) + (sg / wsum) * amt);
            next[p + 2] = Math.round(current[p + 2] * (1 - amt) + (sb / wsum) * amt);
          }
        }
      }
      current = next;
    } else if (f.kind === 'radial-blur') {
      const next = new Uint8ClampedArray(current);
      const cx = width * 0.5;
      const cy = height * 0.5;
      const samples = 5;
      const zoomSpread = 0.08 * amt;
      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          const dx = x - cx;
          const dy = y - cy;
          let sr = 0, sg = 0, sb = 0;
          for (let s = 0; s < samples; s++) {
            const factor = 1 - (s / (samples - 1)) * zoomSpread;
            const sx = Math.max(0, Math.min(width - 1, Math.round(cx + dx * factor)));
            const sy = Math.max(0, Math.min(height - 1, Math.round(cy + dy * factor)));
            const sp = (sy * width + sx) * 4;
            sr += current[sp];
            sg += current[sp + 1];
            sb += current[sp + 2];
          }
          const dp = (y * width + x) * 4;
          next[dp] = Math.round(sr / samples);
          next[dp + 1] = Math.round(sg / samples);
          next[dp + 2] = Math.round(sb / samples);
        }
      }
      current = next;
    } else if (f.kind === 'oil-paint') {
      const next = new Uint8ClampedArray(current);
      const levels = Math.max(4, Math.round(14 - amt * 8));
      const blurred = fastBoxBlurRgba(current, width, height, Math.max(1, Math.round(1 + amt * 2)));
      for (let i = 0; i < current.length; i += 4) {
        const qr = Math.round((blurred[i] / 255) * levels) * (255 / levels);
        const qg = Math.round((blurred[i + 1] / 255) * levels) * (255 / levels);
        const qb = Math.round((blurred[i + 2] / 255) * levels) * (255 / levels);
        next[i] = Math.max(0, Math.min(255, Math.round(current[i] * (1 - amt) + qr * amt)));
        next[i + 1] = Math.max(0, Math.min(255, Math.round(current[i + 1] * (1 - amt) + qg * amt)));
        next[i + 2] = Math.max(0, Math.min(255, Math.round(current[i + 2] * (1 - amt) + qb * amt)));
      }
      current = next;
    }
  }
  return current;
}
