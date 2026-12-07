import { PresetDefinition, PresetParameters } from '../types/editor';

export const DEFAULT_PARAMETERS: PresetParameters = {
  exposure: 0,
  brightness: 0,
  contrast: 0,
  highlights: 0,
  shadows: 0,
  whites: 0,
  blacks: 0,
  temperature: 0,
  tint: 0,
  vibrance: 0,
  saturation: 0,
  hue: 0,
  clarity: 0,
  sharpen: 0,
  denoise: 0,
  grain: 0,
  vignette: 0,
  fade: 0,
  curveShadows: 0,
  curveMidtones: 0,
  curveHighlights: 0,
  splitToning: {
    shadowHue: 210,
    shadowSaturation: 0,
    highlightHue: 40,
    highlightSaturation: 0,
    balance: 0,
  },
  creative: {
    blur: 0,
    blurType: 'gaussian',
    glow: 0,
    halftone: 0,
    duotone: false,
    duotoneShadow: '#0f172a',
    duotoneHighlight: '#f59e0b',
    posterize: 0,
    sketch: 0,
    watercolor: 0,
    highPass: 0,
  },
};

function clamp(val: number, min: number, max: number): number {
  return val < min ? min : val > max ? max : val;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function normalizeParameters(partial?: Partial<PresetParameters>): PresetParameters {
  if (!partial) return structuredClone(DEFAULT_PARAMETERS);
  return {
    ...DEFAULT_PARAMETERS,
    ...partial,
    splitToning: {
      ...DEFAULT_PARAMETERS.splitToning,
      ...(partial.splitToning ?? {}),
    },
    creative: {
      ...DEFAULT_PARAMETERS.creative,
      ...(partial.creative ?? {}),
    },
  };
}

/**
 * Interpolates a preset from 0% (original) to 100% (full preset strength)
 */
export function interpolateParameters(
  presetParams: Partial<PresetParameters> | undefined,
  intensityPercent: number
): PresetParameters {
  const t = clamp(intensityPercent / 100, 0, 1);
  if (!presetParams || t === 0) {
    return structuredClone(DEFAULT_PARAMETERS);
  }
  const target = normalizeParameters(presetParams);
  return {
    exposure: lerp(0, target.exposure, t),
    brightness: lerp(0, target.brightness, t),
    contrast: lerp(0, target.contrast, t),
    highlights: lerp(0, target.highlights, t),
    shadows: lerp(0, target.shadows, t),
    whites: lerp(0, target.whites, t),
    blacks: lerp(0, target.blacks, t),
    temperature: lerp(0, target.temperature, t),
    tint: lerp(0, target.tint, t),
    vibrance: lerp(0, target.vibrance, t),
    saturation: lerp(0, target.saturation, t),
    hue: lerp(0, target.hue, t),
    clarity: lerp(0, target.clarity, t),
    sharpen: lerp(0, target.sharpen, t),
    denoise: lerp(0, target.denoise, t),
    grain: lerp(0, target.grain, t),
    vignette: lerp(0, target.vignette, t),
    fade: lerp(0, target.fade, t),
    curveShadows: lerp(0, target.curveShadows, t),
    curveMidtones: lerp(0, target.curveMidtones, t),
    curveHighlights: lerp(0, target.curveHighlights, t),
    splitToning: {
      shadowHue: target.splitToning.shadowHue,
      shadowSaturation: lerp(0, target.splitToning.shadowSaturation, t),
      highlightHue: target.splitToning.highlightHue,
      highlightSaturation: lerp(0, target.splitToning.highlightSaturation, t),
      balance: target.splitToning.balance,
    },
    creative: {
      blur: lerp(0, target.creative.blur, t),
      blurType: target.creative.blurType,
      glow: lerp(0, target.creative.glow, t),
      halftone: lerp(0, target.creative.halftone, t),
      duotone: t > 0.15 ? target.creative.duotone : false,
      duotoneShadow: target.creative.duotoneShadow,
      duotoneHighlight: target.creative.duotoneHighlight,
      posterize: target.creative.posterize > 1 && t > 0.15
        ? Math.round(lerp(24, target.creative.posterize, t))
        : 0,
      sketch: lerp(0, target.creative.sketch, t),
      watercolor: lerp(0, target.creative.watercolor, t),
      highPass: lerp(0, target.creative.highPass, t),
    },
  };
}

/**
 * Combines preset + intensity + manual non-destructive overrides
 */
export function combineParameters(
  presetParams: Partial<PresetParameters> | undefined,
  intensityPercent: number,
  manualOffsets?: Partial<PresetParameters>
): PresetParameters {
  const base = interpolateParameters(presetParams, intensityPercent);
  if (!manualOffsets) return base;
  const m = manualOffsets;
  return {
    exposure: clamp(base.exposure + (m.exposure ?? 0), -60, 60),
    brightness: clamp(base.brightness + (m.brightness ?? 0), -60, 60),
    contrast: clamp(base.contrast + (m.contrast ?? 0), -60, 60),
    highlights: clamp(base.highlights + (m.highlights ?? 0), -80, 80),
    shadows: clamp(base.shadows + (m.shadows ?? 0), -80, 80),
    whites: clamp(base.whites + (m.whites ?? 0), -60, 60),
    blacks: clamp(base.blacks + (m.blacks ?? 0), -60, 60),
    temperature: clamp(base.temperature + (m.temperature ?? 0), -60, 60),
    tint: clamp(base.tint + (m.tint ?? 0), -50, 50),
    vibrance: clamp(base.vibrance + (m.vibrance ?? 0), -80, 80),
    saturation: clamp(base.saturation + (m.saturation ?? 0), -100, 80),
    hue: clamp(base.hue + (m.hue ?? 0), -180, 180),
    clarity: clamp(base.clarity + (m.clarity ?? 0), -40, 70),
    sharpen: clamp(base.sharpen + (m.sharpen ?? 0), 0, 100),
    denoise: clamp(base.denoise + (m.denoise ?? 0), 0, 100),
    grain: clamp(base.grain + (m.grain ?? 0), 0, 60),
    vignette: clamp(base.vignette + (m.vignette ?? 0), 0, 80),
    fade: clamp(base.fade + (m.fade ?? 0), 0, 60),
    curveShadows: clamp(base.curveShadows + (m.curveShadows ?? 0), -40, 40),
    curveMidtones: clamp(base.curveMidtones + (m.curveMidtones ?? 0), -40, 40),
    curveHighlights: clamp(base.curveHighlights + (m.curveHighlights ?? 0), -40, 40),
    splitToning: {
      shadowHue: m.splitToning?.shadowHue ?? base.splitToning.shadowHue,
      shadowSaturation: clamp(
        base.splitToning.shadowSaturation + (m.splitToning?.shadowSaturation ?? 0),
        0,
        100
      ),
      highlightHue: m.splitToning?.highlightHue ?? base.splitToning.highlightHue,
      highlightSaturation: clamp(
        base.splitToning.highlightSaturation + (m.splitToning?.highlightSaturation ?? 0),
        0,
        100
      ),
      balance: clamp(base.splitToning.balance + (m.splitToning?.balance ?? 0), -50, 50),
    },
    creative: {
      blur: clamp(base.creative.blur + (m.creative?.blur ?? 0), 0, 25),
      blurType: m.creative?.blurType ?? base.creative.blurType,
      glow: clamp(base.creative.glow + (m.creative?.glow ?? 0), 0, 100),
      halftone: clamp(base.creative.halftone + (m.creative?.halftone ?? 0), 0, 100),
      duotone: m.creative?.duotone !== undefined ? m.creative.duotone : base.creative.duotone,
      duotoneShadow: m.creative?.duotoneShadow ?? base.creative.duotoneShadow,
      duotoneHighlight: m.creative?.duotoneHighlight ?? base.creative.duotoneHighlight,
      posterize: m.creative?.posterize ? m.creative.posterize : base.creative.posterize,
      sketch: clamp(base.creative.sketch + (m.creative?.sketch ?? 0), 0, 100),
      watercolor: clamp(base.creative.watercolor + (m.creative?.watercolor ?? 0), 0, 100),
      highPass: clamp(base.creative.highPass + (m.creative?.highPass ?? 0), 0, 100),
    },
  };
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const num = parseInt(clean.length === 3 ? clean.replace(/(.)/g, '$1$1') : clean, 16);
  if (Number.isNaN(num)) return [0, 0, 0];
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  const hue = ((h % 360) + 360) % 360 / 360;
  if (s === 0) {
    const v = Math.round(l * 255);
    return [v, v, v];
  }
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const hue2rgb = (t: number) => {
    let tt = t;
    if (tt < 0) tt += 1;
    if (tt > 1) tt -= 1;
    if (tt < 1 / 6) return p + (q - p) * 6 * tt;
    if (tt < 1 / 2) return q;
    if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
    return p;
  };
  return [
    Math.round(hue2rgb(hue + 1 / 3) * 255),
    Math.round(hue2rgb(hue) * 255),
    Math.round(hue2rgb(hue - 1 / 3) * 255),
  ];
}

function rotateHueRgb(r: number, g: number, b: number, deg: number): [number, number, number] {
  if (Math.abs(deg) < 0.5) return [r, g, b];
  const rad = (deg * Math.PI) / 180;
  const cosA = Math.cos(rad);
  const sinA = Math.sin(rad);
  const k = 1 / 3;
  const sqrtK = Math.sqrt(k);
  const m00 = cosA + (1 - cosA) / 3;
  const m01 = k * (1 - cosA) - sqrtK * sinA;
  const m02 = k * (1 - cosA) + sqrtK * sinA;
  const m10 = k * (1 - cosA) + sqrtK * sinA;
  const m11 = cosA + k * (1 - cosA);
  const m12 = k * (1 - cosA) - sqrtK * sinA;
  const m20 = k * (1 - cosA) - sqrtK * sinA;
  const m21 = k * (1 - cosA) + sqrtK * sinA;
  const m22 = cosA + k * (1 - cosA);

  return [
    clamp(r * m00 + g * m01 + b * m02, 0, 255),
    clamp(r * m10 + g * m11 + b * m12, 0, 255),
    clamp(r * m20 + g * m21 + b * m22, 0, 255),
  ];
}

/**
 * Separable fast blur on Uint8ClampedArray (used for denoise, blur, glow, clarity, watercolor)
 */
function boxBlur(src: Uint8ClampedArray, w: number, h: number, radius: number): Uint8ClampedArray {
  const r = Math.max(1, Math.min(12, Math.round(radius)));
  const temp = new Uint8ClampedArray(src.length);
  const out = new Uint8ClampedArray(src.length);
  const div = r * 2 + 1;

  for (let y = 0; y < h; y++) {
    const rowOffset = y * w * 4;
    for (let x = 0; x < w; x++) {
      let sr = 0;
      let sg = 0;
      let sb = 0;
      for (let k = -r; k <= r; k++) {
        const nx = clamp(x + k, 0, w - 1);
        const idx = rowOffset + nx * 4;
        sr += src[idx];
        sg += src[idx + 1];
        sb += src[idx + 2];
      }
      const oIdx = rowOffset + x * 4;
      temp[oIdx] = sr / div;
      temp[oIdx + 1] = sg / div;
      temp[oIdx + 2] = sb / div;
      temp[oIdx + 3] = src[oIdx + 3];
    }
  }

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let sr = 0;
      let sg = 0;
      let sb = 0;
      for (let k = -r; k <= r; k++) {
        const ny = clamp(y + k, 0, h - 1);
        const idx = (ny * w + x) * 4;
        sr += temp[idx];
        sg += temp[idx + 1];
        sb += temp[idx + 2];
      }
      const oIdx = (y * w + x) * 4;
      out[oIdx] = sr / div;
      out[oIdx + 1] = sg / div;
      out[oIdx + 2] = sb / div;
      out[oIdx + 3] = temp[oIdx + 3];
    }
  }
  return out;
}

/**
 * Core non-destructive pixel pipeline. Mutates a cloned pixel buffer cleanly.
 */
export function applyPixelPipeline(
  sourceData: Uint8ClampedArray,
  width: number,
  height: number,
  params: PresetParameters
): Uint8ClampedArray {
  const len = sourceData.length;
  let data: Uint8ClampedArray = new Uint8ClampedArray(len);
  data.set(sourceData);

  // 1. Optional Denoise / Blur / Watercolor pre-pass
  if (params.creative.blur > 0.5) {
    if (params.creative.blurType === 'motion') {
      const r = Math.max(1, Math.round(params.creative.blur * 0.7));
      const out = new Uint8ClampedArray(len);
      const div = r * 2 + 1;
      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          let sr = 0, sg = 0, sb = 0;
          for (let k = -r; k <= r; k++) {
            const nx = clamp(x + k, 0, width - 1);
            const idx = (y * width + nx) * 4;
            sr += data[idx];
            sg += data[idx + 1];
            sb += data[idx + 2];
          }
          const o = (y * width + x) * 4;
          out[o] = sr / div;
          out[o + 1] = sg / div;
          out[o + 2] = sb / div;
          out[o + 3] = data[o + 3];
        }
      }
      data = out;
    } else if (params.creative.blurType === 'radial' || params.creative.blurType === 'lens') {
      const blurred = boxBlur(data, width, height, Math.max(1, Math.round(params.creative.blur * 0.5)));
      const cx = width / 2;
      const cy = height / 2;
      const maxD = Math.sqrt(cx * cx + cy * cy) || 1;
      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          const dx = x - cx;
          const dy = y - cy;
          const factor = params.creative.blurType === 'radial'
            ? clamp(Math.sqrt(dx * dx + dy * dy) / maxD, 0, 1)
            : clamp((Math.sqrt(dx * dx + dy * dy) / maxD - 0.25) * 1.4, 0, 1);
          const i = (y * width + x) * 4;
          data[i] = lerp(data[i], blurred[i], factor);
          data[i + 1] = lerp(data[i + 1], blurred[i + 1], factor);
          data[i + 2] = lerp(data[i + 2], blurred[i + 2], factor);
        }
      }
    } else {
      data = boxBlur(data, width, height, Math.max(1, Math.round(params.creative.blur * 0.45)));
    }
  } else if (params.denoise > 8) {
    const smooth = boxBlur(data, width, height, 1);
    const blend = clamp(params.denoise / 100, 0, 0.75);
    for (let i = 0; i < len; i += 4) {
      const diff =
        (Math.abs(data[i] - smooth[i]) +
          Math.abs(data[i + 1] - smooth[i + 1]) +
          Math.abs(data[i + 2] - smooth[i + 2])) /
        3;
      // Edge-preserving bilateral approximation
      const edgeWeight = diff < 24 ? blend : blend * 0.15;
      data[i] = lerp(data[i], smooth[i], edgeWeight);
      data[i + 1] = lerp(data[i + 1], smooth[i + 1], edgeWeight);
      data[i + 2] = lerp(data[i + 2], smooth[i + 2], edgeWeight);
    }
  }

  // Precompute tone & color constants
  const expFactor = Math.pow(2, params.exposure / 36);
  const brightOffset = params.brightness * 1.6;
  const contrastNorm = clamp(params.contrast / 50, -0.95, 1.8);
  const contrastFactor = (1 + contrastNorm) / (1 - contrastNorm * 0.45);
  const tempShift = params.temperature * 0.9;
  const tintShift = params.tint * 0.75;
  const satMult = clamp(1 + params.saturation / 100, 0, 2.2);
  const vibAmount = params.vibrance / 100;
  const fadeFloor = params.fade * 1.15;

  const shadowToneRgb =
    params.splitToning.shadowSaturation > 0
      ? hslToRgb(params.splitToning.shadowHue, 0.7, 0.5)
      : null;
  const shadowToneStr = params.splitToning.shadowSaturation / 260;

  const highlightToneRgb =
    params.splitToning.highlightSaturation > 0
      ? hslToRgb(params.splitToning.highlightHue, 0.7, 0.5)
      : null;
  const highlightToneStr = params.splitToning.highlightSaturation / 260;

  const duoShadow = params.creative.duotone ? hexToRgb(params.creative.duotoneShadow) : null;
  const duoHighlight = params.creative.duotone ? hexToRgb(params.creative.duotoneHighlight) : null;

  const cx = width * 0.5;
  const cy = height * 0.5;
  const maxDistSq = cx * cx + cy * cy || 1;
  const vignetteStr = params.vignette / 100;
  const grainAmp = params.grain * 0.7;

  // Build 256-entry tone curve LUT for speed & accuracy
  const toneLut = new Float32Array(256);
  for (let v = 0; v < 256; v++) {
    let x = v / 255;
    // Whites / blacks
    if (params.blacks !== 0) {
      const bShift = params.blacks / 160;
      x = x < 0.35 ? x + bShift * (1 - x / 0.35) : x;
    }
    if (params.whites !== 0) {
      const wShift = params.whites / 160;
      x = x > 0.65 ? x + wShift * ((x - 0.65) / 0.35) : x;
    }
    // Curves (shadows, midtones, highlights)
    if (params.curveShadows !== 0) {
      x += (params.curveShadows / 180) * Math.exp(-Math.pow((x - 0.2) * 4, 2));
    }
    if (params.curveMidtones !== 0) {
      x += (params.curveMidtones / 160) * Math.exp(-Math.pow((x - 0.5) * 3.2, 2));
    }
    if (params.curveHighlights !== 0) {
      x += (params.curveHighlights / 180) * Math.exp(-Math.pow((x - 0.8) * 4, 2));
    }
    // Contrast pivot at 0.5
    x = (x - 0.5) * contrastFactor + 0.5;
    // Fade lift
    if (fadeFloor > 0) {
      x = x * (1 - fadeFloor / 255) + fadeFloor / 255;
    }
    toneLut[v] = clamp(x * 255, 0, 255);
  }

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      if (data[i + 3] === 0) continue;

      let r = data[i];
      let g = data[i + 1];
      let b = data[i + 2];

      // Exposure & brightness
      r = r * expFactor + brightOffset;
      g = g * expFactor + brightOffset;
      b = b * expFactor + brightOffset;

      // Shadow & highlight recovery based on pixel luminance
      const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
      if (params.shadows !== 0 && lum < 0.55) {
        const w = Math.pow(1 - lum / 0.55, 1.4);
        const delta = params.shadows * 1.15 * w;
        r += delta;
        g += delta;
        b += delta;
      }
      if (params.highlights !== 0 && lum > 0.45) {
        const w = Math.pow((lum - 0.45) / 0.55, 1.3);
        const delta = params.highlights * 1.15 * w;
        r += delta;
        g += delta;
        b += delta;
      }

      // Temperature & tint
      r += tempShift + tintShift * 0.45;
      g -= tintShift * 0.7;
      b -= tempShift - tintShift * 0.45;

      // Apply LUT
      r = toneLut[clamp(Math.round(r), 0, 255)];
      g = toneLut[clamp(Math.round(g), 0, 255)];
      b = toneLut[clamp(Math.round(b), 0, 255)];

      // Hue rotation
      if (Math.abs(params.hue) > 0.5) {
        [r, g, b] = rotateHueRgb(r, g, b, params.hue);
      }

      // Saturation & Smart Vibrance (protects warm skin tones)
      const gray = 0.299 * r + 0.587 * g + 0.114 * b;
      const maxC = Math.max(r, g, b);
      const minC = Math.min(r, g, b);
      const curSat = maxC > 0 ? (maxC - minC) / maxC : 0;

      // Skin protection: warm oranges/peaches get moderated vibrance
      const isSkinLike = r > g && g > b && r - b > 18;
      const vibBoost = vibAmount * (1 - curSat) * (isSkinLike ? 0.38 : 1.0);
      const totalSat = clamp(satMult + vibBoost, 0, 2.4);
      r = gray + (r - gray) * totalSat;
      g = gray + (g - gray) * totalSat;
      b = gray + (b - gray) * totalSat;

      // Split toning
      const normLum = clamp(gray / 255, 0, 1);
      const balancePivot = 0.5 + params.splitToning.balance / 120;
      if (shadowToneRgb && normLum < balancePivot) {
        const sw = (1 - normLum / Math.max(0.05, balancePivot)) * shadowToneStr;
        r = lerp(r, shadowToneRgb[0], sw);
        g = lerp(g, shadowToneRgb[1], sw);
        b = lerp(b, shadowToneRgb[2], sw);
      }
      if (highlightToneRgb && normLum > balancePivot) {
        const hw = ((normLum - balancePivot) / Math.max(0.05, 1 - balancePivot)) * highlightToneStr;
        r = lerp(r, highlightToneRgb[0], hw);
        g = lerp(g, highlightToneRgb[1], hw);
        b = lerp(b, highlightToneRgb[2], hw);
      }

      // Duotone
      if (duoShadow && duoHighlight) {
        const dl = clamp((0.299 * r + 0.587 * g + 0.114 * b) / 255, 0, 1);
        r = lerp(duoShadow[0], duoHighlight[0], dl);
        g = lerp(duoShadow[1], duoHighlight[1], dl);
        b = lerp(duoShadow[2], duoHighlight[2], dl);
      }

      // Posterize
      if (params.creative.posterize > 1 && params.creative.posterize < 22) {
        const levels = params.creative.posterize;
        const step = 255 / (levels - 1);
        r = Math.round(r / step) * step;
        g = Math.round(g / step) * step;
        b = Math.round(b / step) * step;
      }

      // Vignette
      if (vignetteStr > 0.01) {
        const dx = x - cx;
        const dy = y - cy;
        const distNorm = (dx * dx + dy * dy) / maxDistSq;
        const vig = clamp(1 - vignetteStr * 0.85 * Math.pow(distNorm, 1.15), 0.15, 1);
        r *= vig;
        g *= vig;
        b *= vig;
      }

      // Deterministic film grain
      if (grainAmp > 0.5) {
        const hash = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
        const noise = (hash - Math.floor(hash) - 0.5) * 2 * grainAmp;
        r += noise;
        g += noise;
        b += noise;
      }

      data[i] = clamp(Math.round(r), 0, 255);
      data[i + 1] = clamp(Math.round(g), 0, 255);
      data[i + 2] = clamp(Math.round(b), 0, 255);
    }
  }

  // Clarity, Sharpen, Glow, Sketch, Halftone spatial passes
  if (Math.abs(params.clarity) > 3 || params.sharpen > 3) {
    const blurred = boxBlur(data, width, height, 1);
    const amount = params.clarity * 0.012 + params.sharpen * 0.015;
    for (let i = 0; i < len; i += 4) {
      data[i] = clamp(Math.round(data[i] + (data[i] - blurred[i]) * amount), 0, 255);
      data[i + 1] = clamp(Math.round(data[i + 1] + (data[i + 1] - blurred[i + 1]) * amount), 0, 255);
      data[i + 2] = clamp(Math.round(data[i + 2] + (data[i + 2] - blurred[i + 2]) * amount), 0, 255);
    }
  }

  if (params.creative.glow > 3) {
    const soft = boxBlur(data, width, height, 4);
    const gStr = clamp(params.creative.glow / 100, 0, 0.75);
    for (let i = 0; i < len; i += 4) {
      // Screen-like highlight bloom
      const sr = 255 - ((255 - data[i]) * (255 - soft[i])) / 255;
      const sg = 255 - ((255 - data[i + 1]) * (255 - soft[i + 1])) / 255;
      const sb = 255 - ((255 - data[i + 2]) * (255 - soft[i + 2])) / 255;
      data[i] = clamp(Math.round(lerp(data[i], sr, gStr)), 0, 255);
      data[i + 1] = clamp(Math.round(lerp(data[i + 1], sg, gStr)), 0, 255);
      data[i + 2] = clamp(Math.round(lerp(data[i + 2], sb, gStr)), 0, 255);
    }
  }

  if (params.creative.sketch > 5) {
    const soft = boxBlur(data, width, height, 2);
    const sBlend = clamp(params.creative.sketch / 100, 0, 1);
    for (let i = 0; i < len; i += 4) {
      const l1 = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
      const l2 = 0.299 * soft[i] + 0.587 * soft[i + 1] + 0.114 * soft[i + 2];
      const edge = clamp(255 - Math.abs(l1 - l2) * 5.2, 0, 255);
      data[i] = clamp(Math.round(lerp(data[i], edge, sBlend)), 0, 255);
      data[i + 1] = clamp(Math.round(lerp(data[i + 1], edge, sBlend)), 0, 255);
      data[i + 2] = clamp(Math.round(lerp(data[i + 2], edge, sBlend)), 0, 255);
    }
  }

  if (params.creative.halftone > 5) {
    const hBlend = clamp(params.creative.halftone / 100, 0, 1);
    const period = 6;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const i = (y * width + x) * 4;
        const l = (0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]) / 255;
        const px = ((x % period) / period) - 0.5;
        const py = ((y % period) / period) - 0.5;
        const dist = Math.sqrt(px * px + py * py) * 1.414;
        const dot = l > dist ? 245 : 22;
        data[i] = clamp(Math.round(lerp(data[i], dot, hBlend * 0.75)), 0, 255);
        data[i + 1] = clamp(Math.round(lerp(data[i + 1], dot, hBlend * 0.75)), 0, 255);
        data[i + 2] = clamp(Math.round(lerp(data[i + 2], dot, hBlend * 0.75)), 0, 255);
      }
    }
  }

  return data;
}

/**
 * Generates a live thumbnail data URL from a tiny base buffer for a preset
 */
export function renderPresetThumbnailDataUrl(
  baseImageData: ImageData,
  preset: PresetDefinition
): string {
  const canvas = document.createElement('canvas');
  canvas.width = baseImageData.width;
  canvas.height = baseImageData.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  const params = interpolateParameters(preset.parameters, 100);
  const processed = applyPixelPipeline(baseImageData.data, baseImageData.width, baseImageData.height, params);
  const out = new ImageData(new Uint8ClampedArray(processed), baseImageData.width, baseImageData.height);
  ctx.putImageData(out, 0, 0);
  return canvas.toDataURL('image/jpeg', 0.82);
}
