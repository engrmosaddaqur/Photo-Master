import {
  HslChannelKey,
  HslMixerParams,
  LocalAdjustmentMask,
  Lut3dData,
  PresetDefinition,
  PresetParameters,
  ToneCurveParams,
  ToneCurvePoint,
  TransformParams,
} from '../types/editor';

export const DEFAULT_TRANSFORM: TransformParams = {
  rotation90: 0,
  straighten: 0,
  flipH: false,
  flipV: false,
  perspectiveV: 0,
  perspectiveH: 0,
};

export const DEFAULT_HSL_MIXER: HslMixerParams = {
  reds: { hue: 0, saturation: 0, luminance: 0 },
  oranges: { hue: 0, saturation: 0, luminance: 0 },
  yellows: { hue: 0, saturation: 0, luminance: 0 },
  greens: { hue: 0, saturation: 0, luminance: 0 },
  blues: { hue: 0, saturation: 0, luminance: 0 },
  purples: { hue: 0, saturation: 0, luminance: 0 },
};

export const DEFAULT_TONE_CURVE: ToneCurveParams = {
  rgb: [{ x: 0, y: 0 }, { x: 1, y: 1 }],
  r: [{ x: 0, y: 0 }, { x: 1, y: 1 }],
  g: [{ x: 0, y: 0 }, { x: 1, y: 1 }],
  b: [{ x: 0, y: 0 }, { x: 1, y: 1 }],
};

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
  lensCorrection: {
    enabled: false,
    distortion: 0,
    chromaticAberration: 0,
    vignetteCorrection: 0,
    profileLabel: '',
  },
  hsl: structuredClone(DEFAULT_HSL_MIXER),
  toneCurve: structuredClone(DEFAULT_TONE_CURVE),
  localMasks: [],
  lut3d: null,
};

function clamp(val: number, min: number, max: number): number {
  return val < min ? min : val > max ? max : val;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function normalizeHsl(partial?: Partial<HslMixerParams>): HslMixerParams {
  const keys: HslChannelKey[] = ['reds', 'oranges', 'yellows', 'greens', 'blues', 'purples'];
  const out = structuredClone(DEFAULT_HSL_MIXER);
  if (!partial) return out;
  for (const k of keys) {
    if (partial[k]) {
      out[k] = {
        hue: clamp(partial[k].hue ?? 0, -45, 45),
        saturation: clamp(partial[k].saturation ?? 0, -80, 80),
        luminance: clamp(partial[k].luminance ?? 0, -60, 60),
      };
    }
  }
  return out;
}

function normalizeToneCurve(partial?: Partial<ToneCurveParams>): ToneCurveParams {
  return {
    rgb: partial?.rgb?.length ? structuredClone(partial.rgb) : structuredClone(DEFAULT_TONE_CURVE.rgb),
    r: partial?.r?.length ? structuredClone(partial.r) : structuredClone(DEFAULT_TONE_CURVE.r),
    g: partial?.g?.length ? structuredClone(partial.g) : structuredClone(DEFAULT_TONE_CURVE.g),
    b: partial?.b?.length ? structuredClone(partial.b) : structuredClone(DEFAULT_TONE_CURVE.b),
  };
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
    lensCorrection: {
      ...DEFAULT_PARAMETERS.lensCorrection,
      ...(partial.lensCorrection ?? {}),
    },
    hsl: normalizeHsl(partial.hsl),
    toneCurve: normalizeToneCurve(partial.toneCurve),
    localMasks: partial.localMasks ? structuredClone(partial.localMasks) : [],
    lut3d: partial.lut3d ?? null,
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
    lensCorrection: {
      enabled: target.lensCorrection.enabled && t > 0.1,
      distortion: lerp(0, target.lensCorrection.distortion, t),
      chromaticAberration: lerp(0, target.lensCorrection.chromaticAberration, t),
      vignetteCorrection: lerp(0, target.lensCorrection.vignetteCorrection, t),
      profileLabel: target.lensCorrection.profileLabel ?? '',
    },
    hsl: (() => {
      const keys: HslChannelKey[] = ['reds', 'oranges', 'yellows', 'greens', 'blues', 'purples'];
      const out = structuredClone(DEFAULT_HSL_MIXER);
      for (const k of keys) {
        out[k] = {
          hue: lerp(0, target.hsl[k].hue, t),
          saturation: lerp(0, target.hsl[k].saturation, t),
          luminance: lerp(0, target.hsl[k].luminance, t),
        };
      }
      return out;
    })(),
    toneCurve: t > 0.05 ? structuredClone(target.toneCurve) : structuredClone(DEFAULT_TONE_CURVE),
    localMasks: t > 0.1 ? structuredClone(target.localMasks) : [],
    lut3d: t > 0.1 ? target.lut3d : null,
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
    lensCorrection: {
      enabled: m.lensCorrection?.enabled !== undefined ? m.lensCorrection.enabled : base.lensCorrection.enabled,
      distortion: clamp(base.lensCorrection.distortion + (m.lensCorrection?.distortion ?? 0), -50, 50),
      chromaticAberration: clamp(
        base.lensCorrection.chromaticAberration + (m.lensCorrection?.chromaticAberration ?? 0),
        0,
        100
      ),
      vignetteCorrection: clamp(
        base.lensCorrection.vignetteCorrection + (m.lensCorrection?.vignetteCorrection ?? 0),
        0,
        100
      ),
      profileLabel: m.lensCorrection?.profileLabel ?? base.lensCorrection.profileLabel,
    },
    hsl: (() => {
      const keys: HslChannelKey[] = ['reds', 'oranges', 'yellows', 'greens', 'blues', 'purples'];
      const out = structuredClone(base.hsl);
      if (!m.hsl) return out;
      for (const k of keys) {
        if (m.hsl[k]) {
          out[k] = {
            hue: clamp(out[k].hue + (m.hsl[k].hue ?? 0), -45, 45),
            saturation: clamp(out[k].saturation + (m.hsl[k].saturation ?? 0), -80, 80),
            luminance: clamp(out[k].luminance + (m.hsl[k].luminance ?? 0), -60, 60),
          };
        }
      }
      return out;
    })(),
    toneCurve: m.toneCurve ? normalizeToneCurve(m.toneCurve) : base.toneCurve,
    localMasks: m.localMasks !== undefined ? structuredClone(m.localMasks) : base.localMasks,
    lut3d: m.lut3d !== undefined ? m.lut3d : base.lut3d,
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

function rgbToHslFloat(r: number, g: number, b: number): [number, number, number] {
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
  return [h * 60, s, l];
}

function hslFloatToRgb(hDeg: number, s: number, l: number): [number, number, number] {
  const hue = (((hDeg % 360) + 360) % 360) / 360;
  if (s <= 0.0001) {
    const v = clamp(l * 255, 0, 255);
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
  return [hue2rgb(hue + 1 / 3) * 255, hue2rgb(hue) * 255, hue2rgb(hue - 1 / 3) * 255];
}

const HSL_BAND_CENTERS: Array<{ key: HslChannelKey; centerDeg: number; halfWidth: number }> = [
  { key: 'reds', centerDeg: 0, halfWidth: 32 },
  { key: 'oranges', centerDeg: 30, halfWidth: 28 },
  { key: 'yellows', centerDeg: 60, halfWidth: 32 },
  { key: 'greens', centerDeg: 125, halfWidth: 55 },
  { key: 'blues', centerDeg: 215, halfWidth: 55 },
  { key: 'purples', centerDeg: 288, halfWidth: 48 },
];

export function hasActiveHsl(hsl: HslMixerParams): boolean {
  return Object.values(hsl).some(
    (c) => Math.abs(c.hue) > 0.2 || Math.abs(c.saturation) > 0.2 || Math.abs(c.luminance) > 0.2
  );
}

/**
 * Evaluates a monotone piecewise cubic Hermite spline (Fritsch-Carlson) for a list of
 * normalized [0..1] tone curve points into a 256-entry 0..255 Float32Array LUT.
 */
export function evaluateToneCurveLut(rawPoints?: ToneCurvePoint[]): Float32Array {
  const lut = new Float32Array(256);
  const pts = (rawPoints && rawPoints.length >= 2 ? [...rawPoints] : [{ x: 0, y: 0 }, { x: 1, y: 1 }])
    .map((p) => ({ x: clamp(p.x, 0, 1), y: clamp(p.y, 0, 1) }))
    .sort((a, b) => a.x - b.x);

  const isIdentity =
    pts.length === 2 &&
    Math.abs(pts[0].x) < 0.001 &&
    Math.abs(pts[0].y) < 0.001 &&
    Math.abs(pts[1].x - 1) < 0.001 &&
    Math.abs(pts[1].y - 1) < 0.001;
  if (isIdentity) {
    for (let i = 0; i < 256; i++) lut[i] = i;
    return lut;
  }

  const n = pts.length;
  const dxs: number[] = [];
  const dys: number[] = [];
  const ms: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    const dx = Math.max(0.0001, pts[i + 1].x - pts[i].x);
    const dy = pts[i + 1].y - pts[i].y;
    dxs.push(dx);
    dys.push(dy);
    ms.push(dy / dx);
  }

  const tangents = new Array<number>(n).fill(0);
  tangents[0] = ms[0];
  tangents[n - 1] = ms[n - 2];
  for (let i = 1; i < n - 1; i++) {
    if (ms[i - 1] * ms[i] <= 0) {
      tangents[i] = 0;
    } else {
      const common = dxs[i - 1] + dxs[i];
      tangents[i] = (3 * common) / ((common + dxs[i]) / ms[i - 1] + (common + dxs[i - 1]) / ms[i]);
    }
  }

  for (let i = 0; i < n - 1; i++) {
    if (Math.abs(ms[i]) < 1e-6) {
      tangents[i] = 0;
      tangents[i + 1] = 0;
    }
  }

  let seg = 0;
  for (let v = 0; v < 256; v++) {
    const x = v / 255;
    if (x <= pts[0].x) {
      lut[v] = pts[0].y * 255;
      continue;
    }
    if (x >= pts[n - 1].x) {
      lut[v] = pts[n - 1].y * 255;
      continue;
    }
    while (seg < n - 2 && x > pts[seg + 1].x) seg++;
    const dx = dxs[seg];
    const t = (x - pts[seg].x) / dx;
    const t2 = t * t;
    const t3 = t2 * t;
    const h00 = 2 * t3 - 3 * t2 + 1;
    const h10 = t3 - 2 * t2 + t;
    const h01 = -2 * t3 + 3 * t2;
    const h11 = t3 - t2;
    const y = h00 * pts[seg].y + h10 * dx * tangents[seg] + h01 * pts[seg + 1].y + h11 * dx * tangents[seg + 1];
    lut[v] = clamp(y * 255, 0, 255);
  }
  return lut;
}

/**
 * Evaluates spatial influence weight [0..1] for a Radial or Linear Gradient Local Adjustment Mask.
 */
export function sampleLocalMaskWeight(
  mask: LocalAdjustmentMask,
  nx: number,
  ny: number
): number {
  if (!mask.enabled) return 0;
  const featherNorm = clamp(mask.feather / 100, 0.05, 0.95);
  let w = 0;

  if (mask.kind === 'radial') {
    const rx = Math.max(0.04, Math.abs(mask.radiusX));
    const ry = Math.max(0.04, Math.abs(mask.radiusY));
    const dx = (nx - mask.x) / rx;
    const dy = (ny - mask.y) / ry;
    const dist = Math.sqrt(dx * dx + dy * dy);
    const inner = Math.max(0, 1 - featherNorm);
    if (dist <= inner) {
      w = 1;
    } else if (dist >= 1) {
      w = 0;
    } else {
      const t = (dist - inner) / Math.max(0.01, 1 - inner);
      w = 1 - t * t * (3 - 2 * t);
    }
  } else {
    // Linear gradient from (mask.x, mask.y) along (mask.radiusX, mask.radiusY)
    const vx = mask.radiusX;
    const vy = mask.radiusY;
    const lenSq = vx * vx + vy * vy || 0.04;
    const proj = ((nx - mask.x) * vx + (ny - mask.y) * vy) / lenSq;
    const halfSpan = 0.5 * featherNorm;
    const start = 0.5 - halfSpan;
    const end = 0.5 + halfSpan;
    if (proj <= start) {
      w = 1;
    } else if (proj >= end) {
      w = 0;
    } else {
      const t = (proj - start) / Math.max(0.01, end - start);
      w = 1 - t * t * (3 - 2 * t);
    }
  }

  return mask.invert ? 1 - w : w;
}

function sampleLut3d(r: number, g: number, b: number, lut: Lut3dData): [number, number, number] {
  const s = lut.size;
  const maxIdx = s - 1;
  const rf = clamp(r / 255, 0, 1) * maxIdx;
  const gf = clamp(g / 255, 0, 1) * maxIdx;
  const bf = clamp(b / 255, 0, 1) * maxIdx;

  const r0 = Math.floor(rf);
  const g0 = Math.floor(gf);
  const b0 = Math.floor(bf);
  const r1 = Math.min(maxIdx, r0 + 1);
  const g1 = Math.min(maxIdx, g0 + 1);
  const b1 = Math.min(maxIdx, b0 + 1);

  const dr = rf - r0;
  const dg = gf - g0;
  const db = bf - b0;

  const fetch = (ri: number, gi: number, bi: number, ch: number) => {
    const idx = (bi * s * s + gi * s + ri) * 3 + ch;
    return lut.data[idx] ?? 0;
  };

  const out: [number, number, number] = [0, 0, 0];
  for (let ch = 0; ch < 3; ch++) {
    const c000 = fetch(r0, g0, b0, ch);
    const c100 = fetch(r1, g0, b0, ch);
    const c010 = fetch(r0, g1, b0, ch);
    const c110 = fetch(r1, g1, b0, ch);
    const c001 = fetch(r0, g0, b1, ch);
    const c101 = fetch(r1, g0, b1, ch);
    const c011 = fetch(r0, g1, b1, ch);
    const c111 = fetch(r1, g1, b1, ch);

    const c00 = lerp(c000, c100, dr);
    const c10 = lerp(c010, c110, dr);
    const c01 = lerp(c001, c101, dr);
    const c11 = lerp(c011, c111, dr);

    const c0 = lerp(c00, c10, dg);
    const c1 = lerp(c01, c11, dg);
    out[ch] = clamp(lerp(c0, c1, db) * 255, 0, 255);
  }
  return out;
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
 * Bilinear channel sampler helper for optical lens geometry & lateral CA correction
 */
function sampleChannelBilinear(
  src: Uint8ClampedArray,
  w: number,
  h: number,
  fx: number,
  fy: number,
  channelOffset: number
): number {
  const cx = clamp(fx, 0, w - 1);
  const cy = clamp(fy, 0, h - 1);
  const x0 = Math.floor(cx);
  const y0 = Math.floor(cy);
  const x1 = Math.min(w - 1, x0 + 1);
  const y1 = Math.min(h - 1, y0 + 1);
  const tx = cx - x0;
  const ty = cy - y0;

  const v00 = src[(y0 * w + x0) * 4 + channelOffset];
  const v10 = src[(y0 * w + x1) * 4 + channelOffset];
  const v01 = src[(y1 * w + x0) * 4 + channelOffset];
  const v11 = src[(y1 * w + x1) * 4 + channelOffset];

  const top = v00 + (v10 - v00) * tx;
  const bot = v01 + (v11 - v01) * tx;
  return top + (bot - top) * ty;
}

/**
 * Optical Lens Correction Pass:
 * 1) Radial Brown-Conrady geometric distortion fix (barrel <-> pincushion)
 * 2) Lateral Chromatic Aberration (radial R/B sub-pixel alignment + edge purple/cyan defringing)
 * 3) Radial corner vignette illumination recovery
 */
function applyLensCorrectionPass(
  src: Uint8ClampedArray,
  w: number,
  h: number,
  lens: PresetParameters['lensCorrection']
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(src.length);
  const cx = (w - 1) * 0.5;
  const cy = (h - 1) * 0.5;
  const halfDiag = Math.sqrt(cx * cx + cy * cy) || 1;
  const invRx = cx > 0 ? 1 / cx : 1;
  const invRy = cy > 0 ? 1 / cy : 1;

  // Positive distortion fixes barrel bow by sampling slightly closer to center at corners;
  // negative distortion fixes pincushion by sampling slightly outward.
  const k1 = (lens.distortion / 50) * 0.24;
  // Auto-fit keeps edges populated cleanly when correcting barrel distortion
  const fitScale = k1 < 0 ? 1 / (1 + Math.abs(k1) * 0.65) : 1 / (1 + k1 * 0.28);
  const caNorm = clamp(lens.chromaticAberration / 100, 0, 1);
  const caShift = caNorm * 0.014;
  const vigRecovery = clamp(lens.vignetteCorrection / 100, 0, 1);

  for (let y = 0; y < h; y++) {
    const dy = y - cy;
    const ny = dy * invRy;
    for (let x = 0; x < w; x++) {
      const dx = x - cx;
      const nx = dx * invRx;
      const r2 = nx * nx + ny * ny;
      const rNorm = clamp(Math.sqrt(dx * dx + dy * dy) / halfDiag, 0, 1);

      const geomScale = (1 + k1 * r2 * 0.5) * fitScale;
      const gx = cx + dx * geomScale;
      const gy = cy + dy * geomScale;

      let g = sampleChannelBilinear(src, w, h, gx, gy, 1);
      let r: number;
      let b: number;

      if (caNorm > 0.01) {
        // Shift red slightly inward and blue slightly outward radially to realign color channels
        const rScale = geomScale * (1 - caShift * rNorm);
        const bScale = geomScale * (1 + caShift * rNorm);
        r = sampleChannelBilinear(src, w, h, cx + dx * rScale, cy + dy * rScale, 0);
        b = sampleChannelBilinear(src, w, h, cx + dx * bScale, cy + dy * bScale, 2);

        // Radial edge fringe attenuation: detect high-contrast edges near frame periphery
        const gx0 = Math.max(0, Math.min(w - 1, Math.round(gx)));
        const gy0 = Math.max(0, Math.min(h - 1, Math.round(gy)));
        const leftIdx = (gy0 * w + Math.max(0, gx0 - 1)) * 4;
        const rightIdx = (gy0 * w + Math.min(w - 1, gx0 + 1)) * 4;
        const upIdx = (Math.max(0, gy0 - 1) * w + gx0) * 4;
        const downIdx = (Math.min(h - 1, gy0 + 1) * w + gx0) * 4;
        const edgeStrength = clamp(
          (Math.abs(src[rightIdx + 1] - src[leftIdx + 1]) +
            Math.abs(src[downIdx + 1] - src[upIdx + 1])) /
            80,
          0,
          1
        );

        const defringeWeight = clamp(
          caNorm * edgeStrength * (0.45 + 0.55 * rNorm),
          0,
          0.9
        );
        if (defringeWeight > 0.02) {
          const isPurpleFringe = r > g + 18 && b > g + 18;
          const isCyanFringe = b > r + 20 && g > r + 14;
          if (isPurpleFringe) {
            const keepRatio = 1 - defringeWeight * 0.82;
            r = g + (r - g) * keepRatio;
            b = g + (b - g) * keepRatio;
          } else if (isCyanFringe) {
            const keepRatio = 1 - defringeWeight * 0.72;
            b = g + (b - g) * keepRatio;
            r = g + (r - g) * keepRatio;
          }
        }
      } else {
        r = sampleChannelBilinear(src, w, h, gx, gy, 0);
        b = sampleChannelBilinear(src, w, h, gx, gy, 2);
      }

      if (vigRecovery > 0.01) {
        // Cosine-fourth / radial light falloff recovery toward corners
        const cornerGain = 1 + vigRecovery * 0.72 * Math.pow(rNorm, 1.35);
        r *= cornerGain;
        g *= cornerGain;
        b *= cornerGain;
      }

      const outIdx = (y * w + x) * 4;
      out[outIdx] = clamp(Math.round(r), 0, 255);
      out[outIdx + 1] = clamp(Math.round(g), 0, 255);
      out[outIdx + 2] = clamp(Math.round(b), 0, 255);
      out[outIdx + 3] = src[outIdx + 3];
    }
  }

  return out;
}

/**
 * Edge-preserving bilateral chroma + luminance denoiser for low-light sensor noise.
 * Smooths color speckle strongly in Cb/Cr while stopping luminance smoothing across edges.
 */
function applyEdgePreservingDenoise(
  src: Uint8ClampedArray,
  w: number,
  h: number,
  strength: number
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(src.length);
  const norm = clamp(strength / 100, 0, 1);
  // Larger neighborhood radius for heavy low-light noise reduction
  const radius = norm > 0.55 ? 2 : 1;
  // Tighter luminance range sigma preserves sharp detail edges; dark regions get slightly higher tolerance
  const baseSigmaY = 12 + norm * 30;
  const baseSigmaC = 22 + norm * 52;
  const invTwoSigmaCSq = 1 / (2 * baseSigmaC * baseSigmaC);
  const lumaBlend = norm * 0.82;
  const chromaBlend = Math.min(0.96, norm * 1.05);

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const cIdx = (y * w + x) * 4;
      const rc = src[cIdx];
      const gc = src[cIdx + 1];
      const bc = src[cIdx + 2];
      const yc = 0.299 * rc + 0.587 * gc + 0.114 * bc;
      const cbc = bc - yc;
      const crc = rc - yc;

      // Boost noise tolerance slightly in deep shadows where sensor noise is strongest
      const shadowBoost = yc < 90 ? 1 + (90 - yc) / 140 : 1;
      const sigmaY = baseSigmaY * shadowBoost;
      const invTwoSigmaYSq = 1 / (2 * sigmaY * sigmaY);

      let sumY = 0;
      let sumWY = 0;
      let sumCb = 0;
      let sumCr = 0;
      let sumWC = 0;

      for (let ky = -radius; ky <= radius; ky++) {
        const ny = clamp(y + ky, 0, h - 1);
        for (let kx = -radius; kx <= radius; kx++) {
          const nx = clamp(x + kx, 0, w - 1);
          const nIdx = (ny * w + nx) * 4;
          const rn = src[nIdx];
          const gn = src[nIdx + 1];
          const bn = src[nIdx + 2];
          const yn = 0.299 * rn + 0.587 * gn + 0.114 * bn;
          const cbn = bn - yn;
          const crn = rn - yn;

          const dY = yn - yc;
          const spatial = kx === 0 && ky === 0 ? 1 : Math.exp(-(kx * kx + ky * ky) / (radius === 2 ? 4.5 : 2.2));
          const wY = spatial * Math.exp(-(dY * dY) * invTwoSigmaYSq);

          const dC = (cbn - cbc) * (cbn - cbc) + (crn - crc) * (crn - crc);
          // Chrominance filter stops only at strong luminance boundaries so color doesn't bleed across edges
          const wC = spatial * Math.exp(-(dY * dY) * (invTwoSigmaYSq * 0.45) - dC * invTwoSigmaCSq);

          sumY += yn * wY;
          sumWY += wY;
          sumCb += cbn * wC;
          sumCr += crn * wC;
          sumWC += wC;
        }
      }

      const filteredY = sumWY > 0 ? sumY / sumWY : yc;
      const filteredCb = sumWC > 0 ? sumCb / sumWC : cbc;
      const filteredCr = sumWC > 0 ? sumCr / sumWC : crc;

      const finalY = lerp(yc, filteredY, lumaBlend);
      const finalCb = lerp(cbc, filteredCb, chromaBlend);
      const finalCr = lerp(crc, filteredCr, chromaBlend);

      const finalR = finalY + finalCr;
      const finalB = finalY + finalCb;
      const finalG = (finalY - 0.299 * finalR - 0.114 * finalB) / 0.587;

      out[cIdx] = clamp(Math.round(finalR), 0, 255);
      out[cIdx + 1] = clamp(Math.round(finalG), 0, 255);
      out[cIdx + 2] = clamp(Math.round(finalB), 0, 255);
      out[cIdx + 3] = src[cIdx + 3];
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

  // 0. Optical Lens Correction (Distortion, Chromatic Aberration, Vignette Recovery)
  if (
    params.lensCorrection.enabled &&
    (Math.abs(params.lensCorrection.distortion) > 0.5 ||
      params.lensCorrection.chromaticAberration > 0.5 ||
      params.lensCorrection.vignetteCorrection > 0.5)
  ) {
    data = applyLensCorrectionPass(data, width, height, params.lensCorrection);
  }

  // 1. Optional Blur or Edge-Preserving AI-Powered Denoise pre-pass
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
  } else if (params.denoise > 0.5) {
    data = applyEdgePreservingDenoise(data, width, height, params.denoise);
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

  // Build 256-entry tone curve LUT + per-channel spline LUTs
  const rgbSplineLut = evaluateToneCurveLut(params.toneCurve?.rgb);
  const rSplineLut = evaluateToneCurveLut(params.toneCurve?.r);
  const gSplineLut = evaluateToneCurveLut(params.toneCurve?.g);
  const bSplineLut = evaluateToneCurveLut(params.toneCurve?.b);
  const hslActive = hasActiveHsl(params.hsl);
  const activeLocalMasks = (params.localMasks ?? []).filter((m) => m.enabled);
  const activeLut3d = params.lut3d && params.lut3d.size >= 2 ? params.lut3d : null;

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
    const baseOut = clamp(Math.round(x * 255), 0, 255);
    toneLut[v] = rgbSplineLut[baseOut];
  }

  for (let y = 0; y < height; y++) {
    const ny = height > 1 ? y / (height - 1) : 0.5;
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

      // Apply composite RGB Tone Curve + per-channel RGB spline curves
      r = rSplineLut[clamp(Math.round(toneLut[clamp(Math.round(r), 0, 255)]), 0, 255)];
      g = gSplineLut[clamp(Math.round(toneLut[clamp(Math.round(g), 0, 255)]), 0, 255)];
      b = bSplineLut[clamp(Math.round(toneLut[clamp(Math.round(b), 0, 255)]), 0, 255)];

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

      // Selective 6-Band HSL Color Mixer
      if (hslActive) {
        const [ph, ps, pl] = rgbToHslFloat(clamp(r, 0, 255), clamp(g, 0, 255), clamp(b, 0, 255));
        if (ps > 0.02) {
          let hueDelta = 0;
          let satShift = 0;
          let lumShift = 0;
          for (const band of HSL_BAND_CENTERS) {
            const adj = params.hsl[band.key];
            if (adj.hue === 0 && adj.saturation === 0 && adj.luminance === 0) continue;
            let dist = Math.abs(ph - band.centerDeg);
            if (dist > 180) dist = 360 - dist;
            if (dist < band.halfWidth) {
              const weight = 0.5 * (1 + Math.cos((Math.PI * dist) / band.halfWidth));
              hueDelta += adj.hue * weight;
              satShift += (adj.saturation / 100) * weight;
              lumShift += (adj.luminance / 160) * weight * Math.min(1, ps * 2.2);
            }
          }
          const nextH = ph + hueDelta;
          const nextS = clamp(ps * (1 + satShift), 0, 1);
          const nextL = clamp(pl + lumShift, 0, 1);
          [r, g, b] = hslFloatToRgb(nextH, nextS, nextL);
        }
      }

      // Optional 3D .cube LUT color transform
      if (activeLut3d) {
        [r, g, b] = sampleLut3d(r, g, b, activeLut3d);
      }

      // Local Radial & Linear Gradient Adjustment Masks
      if (activeLocalMasks.length > 0) {
        const nx = width > 1 ? x / (width - 1) : 0.5;
        for (const mask of activeLocalMasks) {
          const mw = sampleLocalMaskWeight(mask, nx, ny);
          if (mw <= 0.005) continue;
          if (mask.exposure !== 0) {
            const localExp = Math.pow(2, (mask.exposure * mw) / 36);
            r *= localExp;
            g *= localExp;
            b *= localExp;
          }
          if (mask.temperature !== 0) {
            const localTemp = mask.temperature * 0.9 * mw;
            r += localTemp;
            b -= localTemp;
          }
          if (mask.contrast !== 0) {
            const lc = clamp((mask.contrast * mw) / 55, -0.7, 1.2);
            const lf = (1 + lc) / (1 - lc * 0.4);
            r = (r - 127.5) * lf + 127.5;
            g = (g - 127.5) * lf + 127.5;
            b = (b - 127.5) * lf + 127.5;
          }
          if (mask.saturation !== 0) {
            const mGray = 0.299 * r + 0.587 * g + 0.114 * b;
            const ms = clamp(1 + (mask.saturation / 100) * mw, 0, 2.2);
            r = mGray + (r - mGray) * ms;
            g = mGray + (g - mGray) * ms;
            b = mGray + (b - mGray) * ms;
          }
        }
      }

      // Split toning
      const postGray = 0.299 * r + 0.587 * g + 0.114 * b;
      const normLum = clamp(postGray / 255, 0, 1);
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

  // Clarity, Sharpen, High Pass, Watercolor, Glow, Sketch, Halftone spatial passes
  if (Math.abs(params.clarity) > 3 || params.sharpen > 3) {
    const blurred = boxBlur(data, width, height, 1);
    const amount = params.clarity * 0.012 + params.sharpen * 0.015;
    for (let i = 0; i < len; i += 4) {
      data[i] = clamp(Math.round(data[i] + (data[i] - blurred[i]) * amount), 0, 255);
      data[i + 1] = clamp(Math.round(data[i + 1] + (data[i + 1] - blurred[i + 1]) * amount), 0, 255);
      data[i + 2] = clamp(Math.round(data[i + 2] + (data[i + 2] - blurred[i + 2]) * amount), 0, 255);
    }
  }

  if (params.creative.highPass > 0.5) {
    const hpRadius = Math.max(1, Math.min(6, Math.round(params.creative.highPass / 14)));
    const lowFreq = boxBlur(data, width, height, hpRadius);
    const hpGain = (params.creative.highPass / 100) * 1.85;
    for (let i = 0; i < len; i += 4) {
      data[i] = clamp(Math.round(data[i] + (data[i] - lowFreq[i]) * hpGain), 0, 255);
      data[i + 1] = clamp(Math.round(data[i + 1] + (data[i + 1] - lowFreq[i + 1]) * hpGain), 0, 255);
      data[i + 2] = clamp(Math.round(data[i + 2] + (data[i + 2] - lowFreq[i + 2]) * hpGain), 0, 255);
    }
  }

  if (params.creative.watercolor > 0.5) {
    const wcBlend = clamp(params.creative.watercolor / 100, 0, 1);
    const bleedRadius = Math.max(2, Math.min(5, Math.round(params.creative.watercolor / 22)));
    const pigment = boxBlur(data, width, height, bleedRadius);
    const levels = Math.max(5, 14 - Math.round(wcBlend * 8));
    const step = 255 / (levels - 1);
    const satBoost = 1 + 0.16 * wcBlend;

    for (let i = 0; i < len; i += 4) {
      const origR = data[i];
      const origG = data[i + 1];
      const origB = data[i + 2];
      const pigR = pigment[i];
      const pigG = pigment[i + 1];
      const pigB = pigment[i + 2];

      // Pooled pigment wash via soft stepped quantization + gentle vibrance lift
      const qR = Math.round(pigR / step) * step;
      const qG = Math.round(pigG / step) * step;
      const qB = Math.round(pigB / step) * step;
      let wR = lerp(pigR, qR, 0.52);
      let wG = lerp(pigG, qG, 0.52);
      let wB = lerp(pigB, qB, 0.52);

      const washLum = 0.299 * wR + 0.587 * wG + 0.114 * wB;
      wR = washLum + (wR - washLum) * satBoost;
      wG = washLum + (wG - washLum) * satBoost;
      wB = washLum + (wB - washLum) * satBoost;

      // Wet-edge contour pooling where original detail contrasts against blurred bleed
      const lOrig = 0.299 * origR + 0.587 * origG + 0.114 * origB;
      const lBleed = 0.299 * pigR + 0.587 * pigG + 0.114 * pigB;
      const edgePool = 1 - clamp(Math.abs(lOrig - lBleed) / 48, 0, 0.55) * wcBlend;

      data[i] = clamp(Math.round(lerp(origR, wR * edgePool, wcBlend)), 0, 255);
      data[i + 1] = clamp(Math.round(lerp(origG, wG * edgePool, wcBlend)), 0, 255);
      data[i + 2] = clamp(Math.round(lerp(origB, wB * edgePool, wcBlend)), 0, 255);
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
