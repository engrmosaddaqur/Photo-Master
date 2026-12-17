import { SelectionRect } from '../types/editor';

export interface FrequencySeparationOptions {
  /** Radius in px for low-frequency skin tone smoothing (default 5) */
  lowPassRadius?: number;
  /** Smoothing strength 0..100 (default 60) */
  smoothStrength?: number;
  /** Pore & micro-texture preservation strength 0..150 (default 100) */
  texturePreserve?: number;
  /** Only process inside selection if provided */
  selection?: SelectionRect | null;
}

export interface PortraitNeuralOptions {
  /** Skin frequency-separation smoothness 0..100 */
  skinSmooth?: number;
  /** Iris / eye clarity & catchlight boost 0..100 */
  eyeClarity?: number;
  /** Teeth & sclera desaturation/brightening 0..100 */
  teethWhiten?: number;
  /** Specular forehead/cheek shine suppression 0..100 */
  glareReduce?: number;
}

export interface OldPhotoRestoreOptions {
  /** Scratch & dust impulse removal sensitivity 0..100 */
  scratchRemoval?: number;
  /** Paper crease & contrast fade recovery 0..100 */
  creaseHeal?: number;
  /** Faded silver-halide color cast neutralization 0..100 */
  toneRestore?: number;
}

export interface GenerativePatchOptions {
  selection: SelectionRect;
  prompt?: string;
  featherPx?: number;
  seed?: number;
  mode?: 'fill' | 'remove' | 'sky' | 'texture';
}

export interface GenerativeExpandResult {
  pixels: Uint8ClampedArray;
  width: number;
  height: number;
}

function isInSelection(x: number, y: number, sel?: SelectionRect | null): boolean {
  if (!sel || sel.width <= 0 || sel.height <= 0) return true;
  if (sel.wandMask && sel.wandMask.width > 0 && sel.wandMask.height > 0) {
    const xi = Math.round(x);
    const yi = Math.round(y);
    if (xi < 0 || yi < 0 || xi >= sel.wandMask.width || yi >= sel.wandMask.height) return false;
    return (sel.wandMask.mask[yi * sel.wandMask.width + xi] ?? 0) > 127;
  }
  return x >= sel.x && y >= sel.y && x < sel.x + sel.width && y < sel.y + sel.height;
}

function clampByte(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : Math.round(v);
}

/**
 * Separable edge-aware box/bilateral approximation returning Low-Frequency base buffer
 */
function computeLowFrequencyBuffer(
  src: Uint8ClampedArray,
  width: number,
  height: number,
  radius: number,
  edgeSigma: number
): Float32Array {
  const r = Math.max(1, Math.min(18, Math.round(radius)));
  const n = width * height * 4;
  const horiz = new Float32Array(n);
  const out = new Float32Array(n);
  const invSigmaSq = 1 / Math.max(1, 2 * edgeSigma * edgeSigma);

  for (let y = 0; y < height; y++) {
    const rowOff = y * width * 4;
    for (let x = 0; x < width; x++) {
      const ci = rowOff + x * 4;
      const cr = src[ci];
      const cg = src[ci + 1];
      const cb = src[ci + 2];
      let sr = 0;
      let sg = 0;
      let sb = 0;
      let sw = 0;
      const x0 = Math.max(0, x - r);
      const x1 = Math.min(width - 1, x + r);
      for (let kx = x0; kx <= x1; kx++) {
        const ki = rowOff + kx * 4;
        const dr = src[ki] - cr;
        const dg = src[ki + 1] - cg;
        const db = src[ki + 2] - cb;
        const dist2 = dr * dr + dg * dg + db * db;
        const w = Math.exp(-dist2 * invSigmaSq);
        sr += src[ki] * w;
        sg += src[ki + 1] * w;
        sb += src[ki + 2] * w;
        sw += w;
      }
      horiz[ci] = sr / sw;
      horiz[ci + 1] = sg / sw;
      horiz[ci + 2] = sb / sw;
      horiz[ci + 3] = src[ci + 3];
    }
  }

  for (let y = 0; y < height; y++) {
    const y0 = Math.max(0, y - r);
    const y1 = Math.min(height - 1, y + r);
    for (let x = 0; x < width; x++) {
      const ci = (y * width + x) * 4;
      const cr = horiz[ci];
      const cg = horiz[ci + 1];
      const cb = horiz[ci + 2];
      let sr = 0;
      let sg = 0;
      let sb = 0;
      let sw = 0;
      for (let ky = y0; ky <= y1; ky++) {
        const ki = (ky * width + x) * 4;
        const dr = horiz[ki] - cr;
        const dg = horiz[ki + 1] - cg;
        const db = horiz[ki + 2] - cb;
        const w = Math.exp(-(dr * dr + dg * dg + db * db) * invSigmaSq);
        sr += horiz[ki] * w;
        sg += horiz[ki + 1] * w;
        sb += horiz[ki + 2] * w;
        sw += w;
      }
      out[ci] = sr / sw;
      out[ci + 1] = sg / sw;
      out[ci + 2] = sb / sw;
      out[ci + 3] = src[ci + 3];
    }
  }

  return out;
}

/**
 * High-Frequency + Low-Frequency Separation Retouching:
 * Smooths broad tonal blotches in skin/surfaces while keeping crisp pores and fine hairs intact.
 */
export function applyFrequencySeparationBuffer(
  src: Uint8ClampedArray,
  width: number,
  height: number,
  opts: FrequencySeparationOptions = {}
): Uint8ClampedArray {
  const radius = opts.lowPassRadius ?? 5;
  const smooth = Math.max(0, Math.min(100, opts.smoothStrength ?? 60)) / 100;
  const texture = Math.max(0, Math.min(150, opts.texturePreserve ?? 100)) / 100;
  const low1 = computeLowFrequencyBuffer(src, width, height, radius, 26);
  const low2 = computeLowFrequencyBuffer(src, width, height, Math.max(2, Math.round(radius * 1.6)), 38);
  const out = new Uint8ClampedArray(src.length);

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      if (!isInSelection(x, y, opts.selection)) {
        out[i] = src[i];
        out[i + 1] = src[i + 1];
        out[i + 2] = src[i + 2];
        out[i + 3] = src[i + 3];
        continue;
      }
      for (let c = 0; c < 3; c++) {
        const high = src[i + c] - low1[i + c];
        const smoothedLow = low1[i + c] * (1 - smooth) + low2[i + c] * smooth;
        out[i + c] = clampByte(smoothedLow + high * texture);
      }
      out[i + 3] = src[i + 3];
    }
  }

  return out;
}

/**
 * Portrait Neural-Style Algorithmic Retouch:
 * - Skin-hue selective frequency separation smoothing
 * - Specular forehead/cheek shine suppression
 * - Teeth / sclera yellow neutralization + brightness lift
 * - Eye/iris micro-contrast & clarity boost
 */
export function applyPortraitNeuralRetouchBuffer(
  src: Uint8ClampedArray,
  width: number,
  height: number,
  opts: PortraitNeuralOptions = {}
): Uint8ClampedArray {
  const skinSmooth = Math.max(0, Math.min(100, opts.skinSmooth ?? 55));
  const eyeClarity = Math.max(0, Math.min(100, opts.eyeClarity ?? 45)) / 100;
  const teethWhiten = Math.max(0, Math.min(100, opts.teethWhiten ?? 40)) / 100;
  const glareReduce = Math.max(0, Math.min(100, opts.glareReduce ?? 35)) / 100;

  const freqSmoothed =
    skinSmooth > 0
      ? applyFrequencySeparationBuffer(src, width, height, {
          lowPassRadius: 4,
          smoothStrength: skinSmooth,
          texturePreserve: 92,
        })
      : new Uint8ClampedArray(src);

  const out = new Uint8ClampedArray(src.length);

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      let r = src[i];
      let g = src[i + 1];
      let b = src[i + 2];

      // Skin likelihood weight in YCbCr-inspired space
      const cb = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b;
      const cr = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;
      const isSkin = cb >= 77 && cb <= 130 && cr >= 132 && cr <= 176;
      const luma = 0.299 * r + 0.587 * g + 0.114 * b;

      if (isSkin && skinSmooth > 0) {
        const w = 0.78;
        r = r * (1 - w) + freqSmoothed[i] * w;
        g = g * (1 - w) + freqSmoothed[i + 1] * w;
        b = b * (1 - w) + freqSmoothed[i + 2] * w;
      }

      // Forehead / cheek specular glare suppression on skin highlights
      if (isSkin && glareReduce > 0 && luma > 205) {
        const excess = ((luma - 205) / 50) * glareReduce;
        const scale = Math.max(0.76, 1 - excess * 0.22);
        r *= scale;
        g *= scale;
        b *= scale;
      }

      // Teeth & sclera whitening: bright low-to-mid yellow cast neutralization
      if (teethWhiten > 0 && luma > 135 && r >= g && g > b && r - b > 10 && r - b < 75 && cb < 126) {
        const whitenW = teethWhiten * 0.65;
        const avg = (r + g + b) / 3;
        const lift = Math.min(248, avg + 18 * teethWhiten);
        r = r * (1 - whitenW) + lift * whitenW;
        g = g * (1 - whitenW) + lift * whitenW;
        b = b * (1 - whitenW * 0.85) + Math.min(252, lift + 4) * (whitenW * 0.85);
      }

      // Local iris/eye edge acuity via unsharp sample when clarity requested
      if (eyeClarity > 0 && x > 0 && y > 0 && x < width - 1 && y < height - 1 && luma < 170) {
        const up = (y - 1) * width * 4 + x * 4;
        const dn = (y + 1) * width * 4 + x * 4;
        const lf = y * width * 4 + (x - 1) * 4;
        const rt = y * width * 4 + (x + 1) * 4;
        const neighR = (src[up] + src[dn] + src[lf] + src[rt]) * 0.25;
        const neighG = (src[up + 1] + src[dn + 1] + src[lf + 1] + src[rt + 1]) * 0.25;
        const neighB = (src[up + 2] + src[dn + 2] + src[lf + 2] + src[rt + 2]) * 0.25;
        const edge = Math.abs(r - neighR) + Math.abs(g - neighG) + Math.abs(b - neighB);
        if (edge > 18) {
          const boost = eyeClarity * 0.65;
          r += (r - neighR) * boost;
          g += (g - neighG) * boost;
          b += (b - neighB) * boost;
        }
      }

      out[i] = clampByte(r);
      out[i + 1] = clampByte(g);
      out[i + 2] = clampByte(b);
      out[i + 3] = src[i + 3];
    }
  }

  return out;
}

/**
 * Old-Photo Scratch, Dust & Faded Contrast Restoration:
 * Adaptive impulse outlier suppression (dust/scratches) + crease smoothing + faded histogram auto-stretch.
 */
export function restoreOldPhotoBuffer(
  src: Uint8ClampedArray,
  width: number,
  height: number,
  opts: OldPhotoRestoreOptions = {}
): Uint8ClampedArray {
  const scratchStrength = Math.max(0, Math.min(100, opts.scratchRemoval ?? 75)) / 100;
  const creaseHeal = Math.max(0, Math.min(100, opts.creaseHeal ?? 50)) / 100;
  const toneRestore = Math.max(0, Math.min(100, opts.toneRestore ?? 60)) / 100;

  const out = new Uint8ClampedArray(src);
  const threshold = Math.max(14, 58 - scratchStrength * 40);

  if (scratchStrength > 0) {
    const winR: number[] = new Array(9);
    const winG: number[] = new Array(9);
    const winB: number[] = new Array(9);
    for (let y = 1; y < height - 1; y++) {
      for (let x = 1; x < width - 1; x++) {
        let idx = 0;
        for (let ky = -1; ky <= 1; ky++) {
          for (let kx = -1; kx <= 1; kx++) {
            const p = ((y + ky) * width + (x + kx)) * 4;
            winR[idx] = src[p];
            winG[idx] = src[p + 1];
            winB[idx] = src[p + 2];
            idx++;
          }
        }
        const sortedR = [...winR].sort((a, b) => a - b);
        const sortedG = [...winG].sort((a, b) => a - b);
        const sortedB = [...winB].sort((a, b) => a - b);
        const medR = sortedR[4];
        const medG = sortedG[4];
        const medB = sortedB[4];
        const ci = (y * width + x) * 4;
        const diff =
          Math.abs(src[ci] - medR) + Math.abs(src[ci + 1] - medG) + Math.abs(src[ci + 2] - medB);
        if (diff > threshold * 2.4) {
          out[ci] = clampByte(src[ci] * (1 - scratchStrength) + medR * scratchStrength);
          out[ci + 1] = clampByte(src[ci + 1] * (1 - scratchStrength) + medG * scratchStrength);
          out[ci + 2] = clampByte(src[ci + 2] * (1 - scratchStrength) + medB * scratchStrength);
        }
      }
    }
  }

  if (creaseHeal > 0) {
    const healed = applyFrequencySeparationBuffer(out, width, height, {
      lowPassRadius: 3,
      smoothStrength: creaseHeal * 48,
      texturePreserve: 105,
    });
    out.set(healed);
  }

  if (toneRestore > 0) {
    let minL = 255;
    let maxL = 0;
    for (let i = 0; i < out.length; i += 4) {
      if (out[i + 3] < 20) continue;
      const l = 0.299 * out[i] + 0.587 * out[i + 1] + 0.114 * out[i + 2];
      if (l < minL) minL = l;
      if (l > maxL) maxL = l;
    }
    const span = Math.max(24, maxL - minL);
    if (span < 235) {
      for (let i = 0; i < out.length; i += 4) {
        for (let c = 0; c < 3; c++) {
          const stretched = ((out[i + c] - minL) / span) * 255;
          out[i + c] = clampByte(out[i + c] * (1 - toneRestore * 0.7) + stretched * (toneRestore * 0.7));
        }
      }
    }
  }

  return out;
}

/**
 * Prompt-Guided Local Exemplar Patch Synthesis & Seamless Blending:
 * Synthesizes natural surrounding texture, directional sky/water/backdrop fills,
 * or semantic tint bias inside a selection mask with feathered borders.
 */
export function generativeFillPatchBuffer(
  src: Uint8ClampedArray,
  width: number,
  height: number,
  opts: GenerativePatchOptions
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(src);
  const sel = opts.selection;
  const sx0 = Math.max(0, Math.floor(sel.x));
  const sy0 = Math.max(0, Math.floor(sel.y));
  const sx1 = Math.min(width, Math.ceil(sel.x + sel.width));
  const sy1 = Math.min(height, Math.ceil(sel.y + sel.height));
  if (sx1 <= sx0 || sy1 <= sy0) return out;

  const prompt = (opts.prompt ?? '').toLowerCase();
  const isWarm = /sunset|gold|warm|amber|fire|sun/.test(prompt);
  const isCoolSky = /sky|cloud|blue|ocean|water|mist/.test(prompt);
  const isDark = /night|shadow|dark|noir|black/.test(prompt);
  const isGreen = /forest|grass|foliage|leaf|nature/.test(prompt);

  const feather = Math.max(2, Math.min(24, Math.round(opts.featherPx ?? 6)));
  let seed = (opts.seed ?? 0x9e3779b9) | 0;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) | 0;
    return ((seed >>> 0) & 0xffff) / 65535;
  };

  // Sample border perimeter ring outside selection for exemplar synthesis
  const samples: Array<[number, number, number]> = [];
  const ring = 6;
  for (let y = Math.max(0, sy0 - ring); y < Math.min(height, sy1 + ring); y++) {
    for (let x = Math.max(0, sx0 - ring); x < Math.min(width, sx1 + ring); x++) {
      if (x >= sx0 && x < sx1 && y >= sy0 && y < sy1) continue;
      const idx = (y * width + x) * 4;
      if (src[idx + 3] > 20) {
        samples.push([src[idx], src[idx + 1], src[idx + 2]]);
      }
    }
  }
  const fallbackRgb: [number, number, number] = samples[0] ?? [128, 128, 128];

  const sw = sx1 - sx0;
  const sh = sy1 - sy0;

  for (let y = sy0; y < sy1; y++) {
    const ty = (y - sy0) / Math.max(1, sh - 1);
    for (let x = sx0; x < sx1; x++) {
      const tx = (x - sx0) / Math.max(1, sw - 1);
      const i = (y * width + x) * 4;

      // Mirror / distance-weighted boundary interpolation + stochastic exemplar grain
      const left = src[(y * width + Math.max(0, sx0 - 1)) * 4 + 0];
      const leftG = src[(y * width + Math.max(0, sx0 - 1)) * 4 + 1];
      const leftB = src[(y * width + Math.max(0, sx0 - 1)) * 4 + 2];

      const right = src[(y * width + Math.min(width - 1, sx1)) * 4 + 0];
      const rightG = src[(y * width + Math.min(width - 1, sx1)) * 4 + 1];
      const rightB = src[(y * width + Math.min(width - 1, sx1)) * 4 + 2];

      const topIdx = (Math.max(0, sy0 - 1) * width + x) * 4;
      const botIdx = (Math.min(height - 1, sy1) * width + x) * 4;

      const hrR = left * (1 - tx) + right * tx;
      const hrG = leftG * (1 - tx) + rightG * tx;
      const hrB = leftB * (1 - tx) + rightB * tx;

      const vtR = src[topIdx] * (1 - ty) + src[botIdx] * ty;
      const vtG = src[topIdx + 1] * (1 - ty) + src[botIdx + 1] * ty;
      const vtB = src[topIdx + 2] * (1 - ty) + src[botIdx + 2] * ty;

      const pick = samples.length > 0 ? samples[Math.floor(rand() * samples.length)] : fallbackRgb;
      let nr = hrR * 0.42 + vtR * 0.42 + pick[0] * 0.16;
      let ng = hrG * 0.42 + vtG * 0.42 + pick[1] * 0.16;
      let nb = hrB * 0.42 + vtB * 0.42 + pick[2] * 0.16;

      if (isWarm) {
        nr = Math.min(255, nr * 1.16 + 24);
        ng = Math.min(255, ng * 1.04 + 10);
        nb = nb * 0.82;
      } else if (isCoolSky) {
        nr = nr * 0.78 + 20 * (1 - ty);
        ng = Math.min(255, ng * 0.96 + 38 * (1 - ty));
        nb = Math.min(255, nb * 1.18 + 52 * (1 - ty));
      } else if (isGreen) {
        nr = nr * 0.84;
        ng = Math.min(255, ng * 1.14 + 16);
        nb = nb * 0.86;
      } else if (isDark) {
        nr *= 0.62;
        ng *= 0.64;
        nb *= 0.72;
      }

      const dEdge = Math.min(x - sx0, sx1 - 1 - x, y - sy0, sy1 - 1 - y);
      const alphaBlend = Math.min(1, (dEdge + 1) / feather);
      out[i] = clampByte(src[i] * (1 - alphaBlend) + nr * alphaBlend);
      out[i + 1] = clampByte(src[i + 1] * (1 - alphaBlend) + ng * alphaBlend);
      out[i + 2] = clampByte(src[i + 2] * (1 - alphaBlend) + nb * alphaBlend);
      out[i + 3] = Math.max(src[i + 3], 255);
    }
  }

  return out;
}

/**
 * Local Content-Aware Outpaint Canvas Expand:
 * Extends canvas borders by (padTop, padRight, padBottom, padLeft) with mirrored/feathered
 * boundary continuation and subtle organic texture grain.
 */
export function generativeExpandCanvasBuffer(
  src: Uint8ClampedArray,
  width: number,
  height: number,
  pads: { top: number; right: number; bottom: number; left: number; prompt?: string }
): GenerativeExpandResult {
  const padT = Math.max(0, Math.round(pads.top));
  const padR = Math.max(0, Math.round(pads.right));
  const padB = Math.max(0, Math.round(pads.bottom));
  const padL = Math.max(0, Math.round(pads.left));
  const newW = width + padL + padR;
  const newH = height + padT + padB;
  const out = new Uint8ClampedArray(newW * newH * 4);

  const prompt = (pads.prompt ?? '').toLowerCase();
  const skyHint = /sky|cloud|sunset|horizon/.test(prompt);
  let seed = 0x517cc1b7;
  const jitter = () => {
    seed = (seed * 1664525 + 1013904223) | 0;
    return (((seed >>> 0) & 0xff) / 255 - 0.5) * 8;
  };

  for (let y = 0; y < newH; y++) {
    for (let x = 0; x < newW; x++) {
      const dstIdx = (y * newW + x) * 4;
      const insideX = x >= padL && x < padL + width;
      const insideY = y >= padT && y < padT + height;
      if (insideX && insideY) {
        const srcIdx = ((y - padT) * width + (x - padL)) * 4;
        out[dstIdx] = src[srcIdx];
        out[dstIdx + 1] = src[srcIdx + 1];
        out[dstIdx + 2] = src[srcIdx + 2];
        out[dstIdx + 3] = src[srcIdx + 3];
        continue;
      }

      // Reflected mirror coordinate inside source image for natural border extension
      let rx = x - padL;
      if (rx < 0) rx = Math.min(width - 1, Math.abs(rx + 1));
      else if (rx >= width) rx = Math.max(0, width - 1 - (rx - width));

      let ry = y - padT;
      if (ry < 0) ry = Math.min(height - 1, Math.abs(ry + 1));
      else if (ry >= height) ry = Math.max(0, height - 1 - (ry - height));

      // Anchor edge pixel blended with mirrored texture
      const ax = Math.max(0, Math.min(width - 1, x - padL));
      const ay = Math.max(0, Math.min(height - 1, y - padT));
      const anchorIdx = (ay * width + ax) * 4;
      const mirrorIdx = (ry * width + rx) * 4;
      const distOut = Math.hypot(
        x < padL ? padL - x : x >= padL + width ? x - (padL + width - 1) : 0,
        y < padT ? padT - y : y >= padT + height ? y - (padT + height - 1) : 0
      );
      const mirrorWeight = Math.min(0.45, distOut / 64);
      const n = jitter();

      let r = src[anchorIdx] * (1 - mirrorWeight) + src[mirrorIdx] * mirrorWeight + n;
      let g = src[anchorIdx + 1] * (1 - mirrorWeight) + src[mirrorIdx + 1] * mirrorWeight + n;
      let b = src[anchorIdx + 2] * (1 - mirrorWeight) + src[mirrorIdx + 2] * mirrorWeight + n;

      if (skyHint && y < padT) {
        const skyBlend = Math.min(0.35, (padT - y) / Math.max(1, padT));
        r = r * (1 - skyBlend) + 125 * skyBlend;
        g = g * (1 - skyBlend) + 168 * skyBlend;
        b = b * (1 - skyBlend) + 225 * skyBlend;
      }

      out[dstIdx] = clampByte(r);
      out[dstIdx + 1] = clampByte(g);
      out[dstIdx + 2] = clampByte(b);
      out[dstIdx + 3] = 255;
    }
  }

  return { pixels: out, width: newW, height: newH };
}
