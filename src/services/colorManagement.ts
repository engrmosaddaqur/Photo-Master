import { ColorBitDepth, ProofProfile } from '../types/editor';

export interface FloatLinearBuffer {
  width: number;
  height: number;
  /** Interleaved RGBA Float32Array in linear light [0..∞) */
  data: Float32Array;
  bitDepth: ColorBitDepth;
}

export interface CmykSwopValues {
  c: number;
  m: number;
  y: number;
  k: number;
}

export function srgbChannelToLinear(u8: number): number {
  const c = Math.max(0, Math.min(1, u8 / 255));
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

export function linearChannelToSrgbFloat(lin: number): number {
  const c = Math.max(0, lin);
  // Soft HDR filmic highlight rolloff above 1.0 so 16/32-bit highlights retain smooth detail
  const rolled = c > 1 ? 1 + Math.log1p((c - 1) * 0.45) * 0.12 : c;
  const clamped = Math.max(0, Math.min(1, rolled));
  return clamped <= 0.0031308
    ? clamped * 12.92
    : 1.055 * Math.pow(clamped, 1 / 2.4) - 0.055;
}

/**
 * Promotes an 8-bit sRGB RGBA buffer into linear-light Float32Array precision (16/32-bit pipeline).
 */
export function promoteRgbaToLinearFloat32(
  src: Uint8ClampedArray,
  width: number,
  height: number,
  bitDepth: ColorBitDepth = 16
): FloatLinearBuffer {
  const n = width * height * 4;
  const out = new Float32Array(n);
  for (let i = 0; i < n; i += 4) {
    out[i] = srgbChannelToLinear(src[i]);
    out[i + 1] = srgbChannelToLinear(src[i + 1]);
    out[i + 2] = srgbChannelToLinear(src[i + 2]);
    out[i + 3] = src[i + 3] / 255;
  }
  return { width, height, data: out, bitDepth };
}

/**
 * Quantizes linear Float32 RGBA back to 8-bit display sRGB with triangular PDF dithering
 * in 16-bit / 32-bit modes to eliminate sky & gradient banding.
 */
export function quantizeLinearFloat32ToRgba(buf: FloatLinearBuffer): Uint8ClampedArray {
  const { width, height, data, bitDepth } = buf;
  const out = new Uint8ClampedArray(width * height * 4);
  const ditherAmp = bitDepth === 32 ? 0.85 : bitDepth === 16 ? 0.7 : 0;

  let seed = 0x13579bdf;
  const nextRand = () => {
    seed = (seed * 1664525 + 1013904223) | 0;
    return ((seed >>> 0) & 0xffff) / 65535;
  };

  for (let i = 0; i < data.length; i += 4) {
    const tpdf = ditherAmp > 0 ? (nextRand() + nextRand() - 1) * ditherAmp : 0;
    out[i] = Math.max(0, Math.min(255, Math.round(linearChannelToSrgbFloat(data[i]) * 255 + tpdf)));
    out[i + 1] = Math.max(0, Math.min(255, Math.round(linearChannelToSrgbFloat(data[i + 1]) * 255 + tpdf)));
    out[i + 2] = Math.max(0, Math.min(255, Math.round(linearChannelToSrgbFloat(data[i + 2]) * 255 + tpdf)));
    out[i + 3] = Math.max(0, Math.min(255, Math.round(data[i + 3] * 255)));
  }
  return out;
}

/**
 * True 16/32-bit Float Linear Grading Pass: executes exposure EV, highlight shoulder compression,
 * and shadow lift in unbounded linear light, then TPDF-dithers cleanly to display sRGB.
 */
export function applyFloatLinearGradingBuffer(
  src: Uint8ClampedArray,
  width: number,
  height: number,
  opts: {
    bitDepth: ColorBitDepth;
    exposureEv?: number;
    highlightCompress?: number;
    shadowLift?: number;
  }
): Uint8ClampedArray {
  if (opts.bitDepth === 8 && !opts.exposureEv && !opts.highlightCompress && !opts.shadowLift) {
    return new Uint8ClampedArray(src);
  }
  const lin = promoteRgbaToLinearFloat32(src, width, height, opts.bitDepth);
  const evMul = Math.pow(2, opts.exposureEv ?? 0);
  const hlComp = Math.max(0, Math.min(1, opts.highlightCompress ?? 0));
  const shLift = Math.max(-0.5, Math.min(0.5, opts.shadowLift ?? 0));
  const d = lin.data;

  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] <= 0.001) continue;
    for (let c = 0; c < 3; c++) {
      let v = d[i + c] * evMul;
      if (shLift !== 0 && v < 0.25) {
        const w = 1 - v / 0.25;
        v = Math.max(0, v + shLift * 0.08 * w * w);
      }
      if (hlComp > 0 && v > 0.65) {
        const over = v - 0.65;
        v = 0.65 + over / (1 + over * hlComp * 2.2);
      }
      d[i + c] = Math.max(0, v);
    }
  }
  return quantizeLinearFloat32ToRgba(lin);
}

/**
 * Bradford-adapted D65 Linear sRGB -> ProPhoto RGB (ROMM RGB, ultra-wide gamut) 3x3 simulation
 */
export function applyProPhotoRgbProof(d: Uint8ClampedArray): void {
  for (let i = 0; i < d.length; i += 4) {
    const lr = srgbChannelToLinear(d[i]);
    const lg = srgbChannelToLinear(d[i + 1]);
    const lb = srgbChannelToLinear(d[i + 2]);
    // ROMM/ProPhoto RGB wide chromaticity expansion mapped back into display preview gamut
    const pr = 1.132 * lr - 0.089 * lg - 0.043 * lb;
    const pg = -0.046 * lr + 1.094 * lg - 0.048 * lb;
    const pb = -0.021 * lr - 0.058 * lg + 1.079 * lb;
    d[i] = Math.max(0, Math.min(255, Math.round(linearChannelToSrgbFloat(pr) * 255)));
    d[i + 1] = Math.max(0, Math.min(255, Math.round(linearChannelToSrgbFloat(pg) * 255)));
    d[i + 2] = Math.max(0, Math.min(255, Math.round(linearChannelToSrgbFloat(pb) * 255)));
  }
}

/**
 * US Web Coated (SWOP v2) CMYK separation (280% TAC ink limit & warmer uncoated/newsprint paper point)
 */
export function rgbToCmykSwopV2(r: number, g: number, b: number): CmykSwopValues {
  const rf = Math.max(0, Math.min(1, r / 255));
  const gf = Math.max(0, Math.min(1, g / 255));
  const bf = Math.max(0, Math.min(1, b / 255));
  const c0 = 1 - rf;
  const m0 = 1 - gf;
  const y0 = 1 - bf;
  const minCmy = Math.min(c0, m0, y0);
  if (minCmy >= 0.999) return { c: 0.64, m: 0.56, y: 0.55, k: 0.92 };

  const kStart = 0.2;
  const kMax = 0.9;
  const k = minCmy <= kStart ? 0 : Math.min(kMax, Math.pow((minCmy - kStart) / (1 - kStart), 1.28) * kMax);
  const denom = Math.max(0.001, 1 - k * 0.84);
  let c = Math.max(0, Math.min(1, (c0 - k * 0.86) / denom));
  let m = Math.max(0, Math.min(1, (m0 - k * 0.86) / denom));
  let y = Math.max(0, Math.min(1, (y0 - k * 0.86) / denom));

  const total = c + m + y + k;
  if (total > 2.8) {
    const scale = Math.max(0.25, (2.8 - k) / Math.max(0.001, c + m + y));
    c *= scale;
    m *= scale;
    y *= scale;
  }
  return { c, m, y, k };
}

export function applyCmykSwopProof(d: Uint8ClampedArray): void {
  const dotGain = (ink: number) => Math.min(1, ink + 0.18 * ink * (1 - ink));
  for (let i = 0; i < d.length; i += 4) {
    const sep = rgbToCmykSwopV2(d[i], d[i + 1], d[i + 2]);
    const c = dotGain(sep.c);
    const m = dotGain(sep.m);
    const y = dotGain(sep.y);
    const k = dotGain(sep.k);
    const rInk = Math.min(1, c * 0.92 + m * 0.09 + y * 0.03);
    const gInk = Math.min(1, m * 0.89 + c * 0.15 + y * 0.07);
    const bInk = Math.min(1, y * 0.86 + m * 0.18 + c * 0.08);
    const kFactor = 1 - k * 0.88;
    d[i] = Math.max(0, Math.min(255, Math.round(18 + (246 - 18) * (1 - rInk) * kFactor)));
    d[i + 1] = Math.max(0, Math.min(255, Math.round(18 + (243 - 18) * (1 - gInk) * kFactor)));
    d[i + 2] = Math.max(0, Math.min(255, Math.round(18 + (236 - 18) * (1 - bInk) * kFactor)));
  }
}

export const ICC_PROOF_PROFILE_LABELS: Record<ProofProfile, string> = {
  srgb: 'sRGB IEC61966-2.1 (Standard)',
  'display-p3': 'Display P3 (Apple / Wide OLED)',
  'adobe-rgb': 'Adobe RGB (1998 Print Wide Gamut)',
  'prophoto-rgb': 'ProPhoto RGB (ROMM 16-bit Master)',
  'cmyk-sim': 'CMYK Coated FOGRA39 (ISO 12647)',
  'cmyk-swop': 'CMYK US Web Coated (SWOP v2)',
};

export const SOFT_PROOF_INTENT_LABELS: Record<
  'perceptual' | 'relative-colorimetric' | 'saturation' | 'absolute-colorimetric',
  string
> = {
  perceptual: 'Perceptual',
  'relative-colorimetric': 'Relative Colorimetric',
  saturation: 'Saturation',
  'absolute-colorimetric': 'Absolute Colorimetric',
};

/**
 * Applies ICC Soft-Proof Rendering Intent + Black Point Compensation (BPC)
 * over a pre-proofed RGBA pixel buffer.
 */
export function applySoftProofIntentAndBpc(
  d: Uint8ClampedArray,
  profile: ProofProfile,
  intent: 'perceptual' | 'relative-colorimetric' | 'saturation' | 'absolute-colorimetric' = 'relative-colorimetric',
  blackPointCompensation = true
): void {
  if (profile === 'srgb' && intent === 'relative-colorimetric' && blackPointCompensation) return;
  const isCmyk = profile === 'cmyk-sim' || profile === 'cmyk-swop';
  const bpcFloor = blackPointCompensation ? 0 : isCmyk ? 18 : 6;
  const bpcScale = (255 - bpcFloor) / 255;

  for (let i = 0; i < d.length; i += 4) {
    let r = d[i];
    let g = d[i + 1];
    let b = d[i + 2];

    // Black Point Compensation lifts crushed print shadows back to perceptual neutrality when enabled
    if (blackPointCompensation && isCmyk) {
      r = Math.max(0, Math.min(255, Math.round((r - 14) * (255 / 241))));
      g = Math.max(0, Math.min(255, Math.round((g - 14) * (255 / 241))));
      b = Math.max(0, Math.min(255, Math.round((b - 14) * (255 / 241))));
    } else if (!blackPointCompensation && bpcFloor > 0) {
      r = Math.round(bpcFloor + r * bpcScale);
      g = Math.round(bpcFloor + g * bpcScale);
      b = Math.round(bpcFloor + b * bpcScale);
    }

    if (intent === 'perceptual') {
      // Smoothly compress highlights and midtone contrast to preserve tonal gradations
      const lum = (r * 0.299 + g * 0.587 + b * 0.114) / 255;
      const shoulder = lum > 0.78 ? 1 - (lum - 0.78) * 0.16 : 1;
      r = Math.max(0, Math.min(255, Math.round(r * shoulder + (lum * 255 - r) * 0.05)));
      g = Math.max(0, Math.min(255, Math.round(g * shoulder + (lum * 255 - g) * 0.05)));
      b = Math.max(0, Math.min(255, Math.round(b * shoulder + (lum * 255 - b) * 0.05)));
    } else if (intent === 'saturation') {
      // Boost chroma purity for charts/illustrations at expense of strict colorimetric accuracy
      const avg = (r + g + b) / 3;
      r = Math.max(0, Math.min(255, Math.round(avg + (r - avg) * 1.18)));
      g = Math.max(0, Math.min(255, Math.round(avg + (g - avg) * 1.18)));
      b = Math.max(0, Math.min(255, Math.round(avg + (b - avg) * 1.18)));
    } else if (intent === 'absolute-colorimetric') {
      // Simulate unadapted warm press paper white point (~D50/newsprint tint)
      r = Math.max(0, Math.min(255, Math.round(r * 0.99)));
      g = Math.max(0, Math.min(255, Math.round(g * 0.975)));
      b = Math.max(0, Math.min(255, Math.round(b * 0.925)));
    }

    d[i] = r;
    d[i + 1] = g;
    d[i + 2] = b;
  }
}

/**
 * Evaluates a parsed ICC 3D CLUT (via trilinear interpolation) or 3x3 chromaticity matrix
 * directly over an RGBA pixel buffer.
 */
export function applyCustomIccProfileToBuffer(
  d: Uint8ClampedArray,
  profile: { gridSize: number; lut3dData: number[] | null; matrix3x3: number[] | null }
): void {
  const { gridSize, lut3dData, matrix3x3 } = profile;
  if (lut3dData && gridSize >= 2 && lut3dData.length >= gridSize * gridSize * gridSize * 3) {
    const maxIdx = gridSize - 1;
    const sample = (ir: number, ig: number, ib: number, ch: number) => {
      const idx = ((ir * gridSize + ig) * gridSize + ib) * 3 + ch;
      return lut3dData[idx] ?? 0;
    };
    for (let i = 0; i < d.length; i += 4) {
      const r = (d[i] / 255) * maxIdx;
      const g = (d[i + 1] / 255) * maxIdx;
      const b = (d[i + 2] / 255) * maxIdx;
      const r0 = Math.min(maxIdx - 1, Math.floor(r));
      const g0 = Math.min(maxIdx - 1, Math.floor(g));
      const b0 = Math.min(maxIdx - 1, Math.floor(b));
      const fr = r - r0;
      const fg = g - g0;
      const fb = b - b0;
      for (let ch = 0; ch < 3; ch++) {
        const c000 = sample(r0, g0, b0, ch);
        const c001 = sample(r0, g0, b0 + 1, ch);
        const c010 = sample(r0, g0 + 1, b0, ch);
        const c011 = sample(r0, g0 + 1, b0 + 1, ch);
        const c100 = sample(r0 + 1, g0, b0, ch);
        const c101 = sample(r0 + 1, g0, b0 + 1, ch);
        const c110 = sample(r0 + 1, g0 + 1, b0, ch);
        const c111 = sample(r0 + 1, g0 + 1, b0 + 1, ch);
        const c00 = c000 + (c001 - c000) * fb;
        const c01 = c010 + (c011 - c010) * fb;
        const c10 = c100 + (c101 - c100) * fb;
        const c11 = c110 + (c111 - c110) * fb;
        const c0 = c00 + (c01 - c00) * fg;
        const c1 = c10 + (c11 - c10) * fg;
        const val = c0 + (c1 - c0) * fr;
        d[i + ch] = Math.max(0, Math.min(255, Math.round(val * 255)));
      }
    }
    return;
  }

  if (matrix3x3 && matrix3x3.length === 9) {
    for (let i = 0; i < d.length; i += 4) {
      const lr = srgbChannelToLinear(d[i]);
      const lg = srgbChannelToLinear(d[i + 1]);
      const lb = srgbChannelToLinear(d[i + 2]);
      const pr = matrix3x3[0] * lr + matrix3x3[1] * lg + matrix3x3[2] * lb;
      const pg = matrix3x3[3] * lr + matrix3x3[4] * lg + matrix3x3[5] * lb;
      const pb = matrix3x3[6] * lr + matrix3x3[7] * lg + matrix3x3[8] * lb;
      d[i] = Math.max(0, Math.min(255, Math.round(linearChannelToSrgbFloat(pr) * 255)));
      d[i + 1] = Math.max(0, Math.min(255, Math.round(linearChannelToSrgbFloat(pg) * 255)));
      d[i + 2] = Math.max(0, Math.min(255, Math.round(linearChannelToSrgbFloat(pb) * 255)));
    }
  }
}

/**
 * Computes a Prepress Total Area Coverage (TAC) ink-limit warning heatmap overlay
 * flagging pixels exceeding the print ink threshold (e.g. 280%–300% CMYK TAC).
 */
export function computeTacHeatmapOverlayBuffer(
  src: Uint8ClampedArray,
  tacLimitPct = 280
): { overlay: Uint8ClampedArray; overLimitCount: number; maxTacPct: number } {
  const out = new Uint8ClampedArray(src.length);
  const limit = Math.max(200, Math.min(400, tacLimitPct));
  let overLimitCount = 0;
  let maxTacPct = 0;

  for (let i = 0; i < src.length; i += 4) {
    if (src[i + 3] < 20) continue;
    const sep = rgbToCmykSwopV2(src[i], src[i + 1], src[i + 2]);
    // Raw un-clamped CMYK sum indicator + separated density
    const rawC = 1 - src[i] / 255;
    const rawM = 1 - src[i + 1] / 255;
    const rawY = 1 - src[i + 2] / 255;
    const rawK = Math.min(rawC, rawM, rawY);
    const tacPct = Math.round(((sep.c + sep.m + sep.y + sep.k + rawK * 0.65) * 100));
    if (tacPct > maxTacPct) maxTacPct = tacPct;

    if (tacPct > limit) {
      overLimitCount++;
      // Vivid amber -> crimson heatmap warning for excessive press ink coverage
      const sev = Math.min(1, (tacPct - limit) / 60);
      out[i] = 255;
      out[i + 1] = Math.round(145 * (1 - sev));
      out[i + 2] = Math.round(35 * (1 - sev));
      out[i + 3] = Math.round(145 + sev * 75);
    } else {
      out[i] = src[i];
      out[i + 1] = src[i + 1];
      out[i + 2] = src[i + 2];
      out[i + 3] = 0;
    }
  }

  return { overlay: out, overLimitCount, maxTacPct };
}

/**
 * Simulates a metallic / Pantone Spot Color ink plate overlay onto an RGBA buffer.
 */
export function applySpotChannelOverlayBuffer(
  d: Uint8ClampedArray,
  spotHex = '#e11d48',
  solidityPct = 65
): void {
  const clean = spotHex.replace('#', '').padEnd(6, '0');
  const sr = parseInt(clean.slice(0, 2), 16) || 225;
  const sg = parseInt(clean.slice(2, 4), 16) || 29;
  const sb = parseInt(clean.slice(4, 6), 16) || 72;
  const sol = Math.max(0, Math.min(100, solidityPct)) / 100;

  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] < 10) continue;
    const luma = (0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]) / 255;
    const inkDensity = (1 - luma) * sol;
    d[i] = Math.max(0, Math.min(255, Math.round(d[i] * (1 - inkDensity) + sr * inkDensity)));
    d[i + 1] = Math.max(0, Math.min(255, Math.round(d[i + 1] * (1 - inkDensity) + sg * inkDensity)));
    d[i + 2] = Math.max(0, Math.min(255, Math.round(d[i + 2] * (1 - inkDensity) + sb * inkDensity)));
  }
}

export interface CieLabColor {
  l: number;
  a: number;
  b: number;
}

/**
 * Converts sRGB [0..255] to CIE L*a*b* (D65/2° standard illuminant) for ink & color densitometry.
 */
export function rgbToLab(r: number, g: number, b: number): CieLabColor {
  const lr = srgbChannelToLinear(r);
  const lg = srgbChannelToLinear(g);
  const lb = srgbChannelToLinear(b);

  const x = (0.4124564 * lr + 0.3575761 * lg + 0.1804375 * lb) / 0.95047;
  const y = 0.2126729 * lr + 0.7151522 * lg + 0.072175 * lb;
  const z = (0.0193339 * lr + 0.119192 * lg + 0.9503041 * lb) / 1.08883;

  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const fx = f(x);
  const fy = f(y);
  const fz = f(z);

  return {
    l: Math.round((116 * fy - 16) * 10) / 10,
    a: Math.round(500 * (fx - fy) * 10) / 10,
    b: Math.round(200 * (fy - fz) * 10) / 10,
  };
}

/**
 * Isolates a single CMYK separation ink plate ('c' | 'm' | 'y' | 'k') in-place on an RGBA buffer
 * using SWOP v2 UCR/GCR ink separation curves.
 */
export function isolateCmykPlateBuffer(
  d: Uint8ClampedArray,
  plate: 'c' | 'm' | 'y' | 'k',
  grayscalePlate = false
): void {
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] < 5) continue;
    const sep = rgbToCmykSwopV2(d[i], d[i + 1], d[i + 2]);
    const density = Math.max(0, Math.min(1, sep[plate]));
    if (grayscalePlate || plate === 'k') {
      const v = Math.round((1 - density) * 255);
      d[i] = v;
      d[i + 1] = v;
      d[i + 2] = v;
    } else if (plate === 'c') {
      d[i] = Math.round(255 * (1 - density * 0.92));
      d[i + 1] = Math.round(255 * (1 - density * 0.14));
      d[i + 2] = Math.round(255 * (1 - density * 0.04));
    } else if (plate === 'm') {
      d[i] = Math.round(255 * (1 - density * 0.08));
      d[i + 1] = Math.round(255 * (1 - density * 0.92));
      d[i + 2] = Math.round(255 * (1 - density * 0.2));
    } else {
      d[i] = Math.round(255 * (1 - density * 0.02));
      d[i + 1] = Math.round(255 * (1 - density * 0.08));
      d[i + 2] = Math.round(255 * (1 - density * 0.94));
    }
  }
}

/**
 * Simulates offset prepress rotated AM Halftone dot screens (C:15°, M:75°, Y:0°, K:45°)
 * at configurable LPI density on an RGBA buffer.
 */
export function applyAmHalftoneScreenBuffer(
  d: Uint8ClampedArray,
  width: number,
  height: number,
  lpi = 65
): void {
  const safeLpi = Math.max(20, Math.min(180, lpi));
  const cellPx = Math.max(3, 18 - (safeLpi - 20) * (13 / 160));
  const freq = (Math.PI * 2) / cellPx;

  const sampleSpot = (x: number, y: number, angleDeg: number) => {
    const rad = (angleDeg * Math.PI) / 180;
    const rx = x * Math.cos(rad) - y * Math.sin(rad);
    const ry = x * Math.sin(rad) + y * Math.cos(rad);
    return 0.5 + 0.25 * (Math.cos(rx * freq) + Math.cos(ry * freq));
  };

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      if (d[i + 3] < 10) continue;
      const sep = rgbToCmykSwopV2(d[i], d[i + 1], d[i + 2]);
      const cInk = sep.c > sampleSpot(x, y, 15) * 0.92 ? sep.c * 0.95 + 0.15 : sep.c * 0.2;
      const mInk = sep.m > sampleSpot(x, y, 75) * 0.92 ? sep.m * 0.95 + 0.15 : sep.m * 0.2;
      const yInk = sep.y > sampleSpot(x, y, 0) * 0.92 ? sep.y * 0.95 + 0.15 : sep.y * 0.2;
      const kInk = sep.k > sampleSpot(x, y, 45) * 0.92 ? sep.k * 0.95 + 0.15 : sep.k * 0.2;

      const rInk = Math.min(1, cInk * 0.9 + mInk * 0.08 + yInk * 0.02);
      const gInk = Math.min(1, mInk * 0.88 + cInk * 0.14 + yInk * 0.06);
      const bInk = Math.min(1, yInk * 0.86 + mInk * 0.16 + cInk * 0.08);
      const kMul = Math.max(0.06, 1 - Math.min(1, kInk) * 0.9);

      d[i] = Math.max(0, Math.min(255, Math.round(248 * (1 - rInk) * kMul)));
      d[i + 1] = Math.max(0, Math.min(255, Math.round(246 * (1 - gInk) * kMul)));
      d[i + 2] = Math.max(0, Math.min(255, Math.round(240 * (1 - bInk) * kMul)));
    }
  }
}

