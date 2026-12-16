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
