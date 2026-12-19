export type FilterCategory =
  | 'Blur'
  | 'Sharpen'
  | 'Noise'
  | 'Distort'
  | 'Render'
  | 'Stylize'
  | 'Other'
  | 'Camera Raw';

export type FilterId =
  | 'gaussian-blur'
  | 'box-blur'
  | 'motion-blur'
  | 'radial-blur'
  | 'surface-blur'
  | 'lens-blur'
  | 'unsharp-mask'
  | 'smart-sharpen'
  | 'high-pass'
  | 'add-noise'
  | 'reduce-noise'
  | 'dust-scratches'
  | 'median'
  | 'pinch-spherize'
  | 'wave'
  | 'twirl'
  | 'lens-correction'
  | 'clouds'
  | 'fibers'
  | 'lighting-effects'
  | 'lens-flare'
  | 'emboss'
  | 'find-edges'
  | 'oil-paint'
  | 'solarize'
  | 'wind'
  | 'custom-convolution'
  | 'minimum'
  | 'maximum'
  | 'offset'
  | 'camera-raw';

export interface FilterParamSchema {
  key: string;
  label: string;
  min: number;
  max: number;
  step: number;
  defaultValue: number;
  unit?: string;
}

export interface FilterCatalogEntry {
  id: FilterId;
  name: string;
  category: FilterCategory;
  algorithmNote: string;
  params: FilterParamSchema[];
}

export interface FilterNodeConfig {
  filterId: FilterId;
  params: Record<string, number>;
  kernel3x3?: number[]; // length 9 for custom-convolution
  kernelDivisor?: number;
  kernelBias?: number;
  opacity: number; // 0..100
  linearRgb: boolean;
}

export const FILTER_CATEGORIES: FilterCategory[] = [
  'Blur',
  'Sharpen',
  'Noise',
  'Distort',
  'Render',
  'Stylize',
  'Other',
  'Camera Raw',
];

export const DEFAULT_KERNEL_3X3 = [0, -1, 0, -1, 5, -1, 0, -1, 0];

export const FILTER_CATALOG: FilterCatalogEntry[] = [
  // BLUR
  {
    id: 'gaussian-blur',
    name: 'Gaussian Blur',
    category: 'Blur',
    algorithmNote: 'Separable 1D horizontal + vertical Gaussian pass',
    params: [{ key: 'radius', label: 'Radius', min: 1, max: 16, step: 1, defaultValue: 4, unit: 'px' }],
  },
  {
    id: 'box-blur',
    name: 'Box Blur',
    category: 'Blur',
    algorithmNote: 'Fast separable uniform kernel averaging',
    params: [{ key: 'radius', label: 'Radius', min: 1, max: 12, step: 1, defaultValue: 3, unit: 'px' }],
  },
  {
    id: 'motion-blur',
    name: 'Motion Blur',
    category: 'Blur',
    algorithmNote: 'Directional vector tap sampling along angle',
    params: [
      { key: 'distance', label: 'Distance', min: 2, max: 28, step: 1, defaultValue: 10, unit: 'px' },
      { key: 'angle', label: 'Angle', min: 0, max: 180, step: 5, defaultValue: 25, unit: '°' },
    ],
  },
  {
    id: 'radial-blur',
    name: 'Radial / Spin Blur',
    category: 'Blur',
    algorithmNote: 'Polar rotation sampling around canvas center',
    params: [{ key: 'amount', label: 'Spin Amount', min: 1, max: 30, step: 1, defaultValue: 10, unit: '°' }],
  },
  {
    id: 'surface-blur',
    name: 'Surface Blur',
    category: 'Blur',
    algorithmNote: 'Edge-preserving bilateral smoothing filter',
    params: [
      { key: 'radius', label: 'Radius', min: 1, max: 6, step: 1, defaultValue: 2, unit: 'px' },
      { key: 'threshold', label: 'Edge Threshold', min: 5, max: 80, step: 1, defaultValue: 28 },
    ],
  },
  {
    id: 'lens-blur',
    name: 'Lens Blur (Bokeh)',
    category: 'Blur',
    algorithmNote: 'Circular aperture kernel with highlight boost',
    params: [
      { key: 'radius', label: 'Aperture Radius', min: 1, max: 8, step: 1, defaultValue: 3, unit: 'px' },
      { key: 'specular', label: 'Bokeh Boost', min: 0, max: 100, step: 5, defaultValue: 35, unit: '%' },
    ],
  },

  // SHARPEN
  {
    id: 'unsharp-mask',
    name: 'Unsharp Mask',
    category: 'Sharpen',
    algorithmNote: 'High-frequency residual extraction with threshold',
    params: [
      { key: 'amount', label: 'Amount', min: 10, max: 250, step: 5, defaultValue: 120, unit: '%' },
      { key: 'radius', label: 'Radius', min: 1, max: 6, step: 1, defaultValue: 2, unit: 'px' },
      { key: 'threshold', label: 'Threshold', min: 0, max: 40, step: 1, defaultValue: 4 },
    ],
  },
  {
    id: 'smart-sharpen',
    name: 'Smart Sharpen',
    category: 'Sharpen',
    algorithmNote: 'Edge-weighted multi-pass deconvolution sharpening',
    params: [
      { key: 'amount', label: 'Amount', min: 10, max: 220, step: 5, defaultValue: 110, unit: '%' },
      { key: 'radius', label: 'Radius', min: 1, max: 4, step: 1, defaultValue: 1, unit: 'px' },
    ],
  },
  {
    id: 'high-pass',
    name: 'High Pass',
    category: 'Sharpen',
    algorithmNote: 'Detail isolation centered at neutral 50% gray',
    params: [{ key: 'radius', label: 'Radius', min: 1, max: 12, step: 1, defaultValue: 3, unit: 'px' }],
  },

  // NOISE
  {
    id: 'add-noise',
    name: 'Add Noise',
    category: 'Noise',
    algorithmNote: 'Deterministic PRNG monochromatic or RGB grain',
    params: [
      { key: 'amount', label: 'Amount', min: 1, max: 60, step: 1, defaultValue: 18, unit: '%' },
      { key: 'mono', label: 'Monochromatic (0/1)', min: 0, max: 1, step: 1, defaultValue: 1 },
    ],
  },
  {
    id: 'reduce-noise',
    name: 'Reduce Noise',
    category: 'Noise',
    algorithmNote: 'Edge-aware bilateral denoising pass',
    params: [
      { key: 'strength', label: 'Strength', min: 10, max: 100, step: 5, defaultValue: 55, unit: '%' },
      { key: 'preserveEdges', label: 'Preserve Edges', min: 10, max: 80, step: 5, defaultValue: 32 },
    ],
  },
  {
    id: 'dust-scratches',
    name: 'Dust & Scratches',
    category: 'Noise',
    algorithmNote: 'Thresholded median outlier impulse suppressor',
    params: [
      { key: 'radius', label: 'Radius', min: 1, max: 3, step: 1, defaultValue: 1, unit: 'px' },
      { key: 'threshold', label: 'Threshold', min: 0, max: 60, step: 2, defaultValue: 16 },
    ],
  },
  {
    id: 'median',
    name: 'Median',
    category: 'Noise',
    algorithmNote: 'Windowed luminance-sorted rank filter',
    params: [{ key: 'radius', label: 'Radius', min: 1, max: 3, step: 1, defaultValue: 1, unit: 'px' }],
  },

  // DISTORT
  {
    id: 'pinch-spherize',
    name: 'Pinch / Spherize',
    category: 'Distort',
    algorithmNote: 'Radial power-law UV displacement resampling',
    params: [{ key: 'amount', label: 'Amount (-Pinch/+Sphere)', min: -80, max: 80, step: 5, defaultValue: 40 }],
  },
  {
    id: 'wave',
    name: 'Wave',
    category: 'Distort',
    algorithmNote: 'Sinusoidal UV coordinate ripple displacement',
    params: [
      { key: 'amplitude', label: 'Amplitude', min: 1, max: 24, step: 1, defaultValue: 6, unit: 'px' },
      { key: 'wavelength', label: 'Wavelength', min: 8, max: 80, step: 2, defaultValue: 28, unit: 'px' },
    ],
  },
  {
    id: 'twirl',
    name: 'Twirl',
    category: 'Distort',
    algorithmNote: 'Angular vortex UV twist around center',
    params: [{ key: 'angle', label: 'Twist Angle', min: -180, max: 180, step: 5, defaultValue: 65, unit: '°' }],
  },
  {
    id: 'lens-correction',
    name: 'Lens Correction',
    category: 'Distort',
    algorithmNote: 'Barrel/pincushion radial model + vignette lift',
    params: [
      { key: 'distortion', label: 'Distortion', min: -40, max: 40, step: 1, defaultValue: -12 },
      { key: 'vignette', label: 'Vignette Fix', min: -50, max: 50, step: 2, defaultValue: 18 },
    ],
  },

  // RENDER
  {
    id: 'clouds',
    name: 'Clouds',
    category: 'Render',
    algorithmNote: 'Multi-octave procedural fractal noise blend',
    params: [
      { key: 'scale', label: 'Scale', min: 8, max: 64, step: 4, defaultValue: 24 },
      { key: 'mix', label: 'Blend Mix', min: 10, max: 100, step: 5, defaultValue: 45, unit: '%' },
    ],
  },
  {
    id: 'fibers',
    name: 'Fibers',
    category: 'Render',
    algorithmNote: 'Directional vertical harmonic fiber texture pass',
    params: [
      { key: 'variance', label: 'Variance', min: 5, max: 60, step: 5, defaultValue: 25 },
      { key: 'mix', label: 'Blend Mix', min: 10, max: 100, step: 5, defaultValue: 40, unit: '%' },
    ],
  },
  {
    id: 'lighting-effects',
    name: 'Lighting Effects',
    category: 'Render',
    algorithmNote: 'Radial spotlight normal-shaded illumination',
    params: [
      { key: 'intensity', label: 'Spotlight', min: 10, max: 100, step: 5, defaultValue: 55, unit: '%' },
      { key: 'spread', label: 'Spread', min: 20, max: 100, step: 5, defaultValue: 60, unit: '%' },
    ],
  },
  {
    id: 'lens-flare',
    name: 'Lens Flare',
    category: 'Render',
    algorithmNote: 'Additive chromatic bokeh flare sprite overlay',
    params: [
      { key: 'brightness', label: 'Brightness', min: 20, max: 100, step: 5, defaultValue: 65, unit: '%' },
      { key: 'posX', label: 'Center X', min: 10, max: 90, step: 2, defaultValue: 72, unit: '%' },
      { key: 'posY', label: 'Center Y', min: 10, max: 90, step: 2, defaultValue: 24, unit: '%' },
    ],
  },

  // STYLIZE
  {
    id: 'emboss',
    name: 'Emboss',
    category: 'Stylize',
    algorithmNote: 'Directional relief 3×3 convolution kernel',
    params: [{ key: 'strength', label: 'Strength', min: 1, max: 5, step: 0.5, defaultValue: 2 }],
  },
  {
    id: 'find-edges',
    name: 'Find Edges',
    category: 'Stylize',
    algorithmNote: 'Sobel horizontal/vertical gradient magnitude',
    params: [{ key: 'gain', label: 'Edge Gain', min: 1, max: 4, step: 0.25, defaultValue: 1.5 }],
  },
  {
    id: 'oil-paint',
    name: 'Oil Paint',
    category: 'Stylize',
    algorithmNote: 'Simplified Kuwahara-style quantized brush pass',
    params: [
      { key: 'radius', label: 'Brush Radius', min: 1, max: 4, step: 1, defaultValue: 2, unit: 'px' },
      { key: 'levels', label: 'Tone Levels', min: 4, max: 20, step: 2, defaultValue: 8 },
    ],
  },
  {
    id: 'solarize',
    name: 'Solarize',
    category: 'Stylize',
    algorithmNote: 'Sabattier partial luminance inversion curve',
    params: [{ key: 'threshold', label: 'Threshold', min: 64, max: 220, step: 4, defaultValue: 128 }],
  },
  {
    id: 'wind',
    name: 'Wind',
    category: 'Stylize',
    algorithmNote: 'Horizontal directional smear streak attenuation',
    params: [{ key: 'strength', label: 'Streak Length', min: 2, max: 20, step: 1, defaultValue: 8, unit: 'px' }],
  },

  // OTHER
  {
    id: 'custom-convolution',
    name: 'Custom Convolution Matrix',
    category: 'Other',
    algorithmNote: 'Editable 3×3 kernel with divisor and bias',
    params: [
      { key: 'divisor', label: 'Divisor', min: 1, max: 16, step: 1, defaultValue: 1 },
      { key: 'bias', label: 'Bias', min: -128, max: 128, step: 4, defaultValue: 0 },
    ],
  },
  {
    id: 'minimum',
    name: 'Minimum (Erode)',
    category: 'Other',
    algorithmNote: 'Morphological local-minimum dark dilation',
    params: [{ key: 'radius', label: 'Radius', min: 1, max: 3, step: 1, defaultValue: 1, unit: 'px' }],
  },
  {
    id: 'maximum',
    name: 'Maximum (Dilate)',
    category: 'Other',
    algorithmNote: 'Morphological local-maximum bright dilation',
    params: [{ key: 'radius', label: 'Radius', min: 1, max: 3, step: 1, defaultValue: 1, unit: 'px' }],
  },
  {
    id: 'offset',
    name: 'Offset (Wrap Tile)',
    category: 'Other',
    algorithmNote: 'Seamless toroidal wrap shift for game/UI textures',
    params: [
      { key: 'shiftX', label: 'Horizontal %', min: -100, max: 100, step: 5, defaultValue: 50, unit: '%' },
      { key: 'shiftY', label: 'Vertical %', min: -100, max: 100, step: 5, defaultValue: 50, unit: '%' },
    ],
  },

  // CAMERA RAW
  {
    id: 'camera-raw',
    name: 'Camera Raw / Develop',
    category: 'Camera Raw',
    algorithmNote: 'Scene-referred exposure, contrast, WB & clarity pass',
    params: [
      { key: 'exposure', label: 'Exposure', min: -50, max: 50, step: 1, defaultValue: 8 },
      { key: 'contrast', label: 'Contrast', min: -50, max: 50, step: 1, defaultValue: 12 },
      { key: 'temperature', label: 'White Balance', min: -40, max: 40, step: 1, defaultValue: 5 },
      { key: 'clarity', label: 'Clarity', min: 0, max: 60, step: 2, defaultValue: 16 },
    ],
  },
];

export function getDefaultFilterConfig(filterId: FilterId): FilterNodeConfig {
  const entry = FILTER_CATALOG.find((f) => f.id === filterId) ?? FILTER_CATALOG[0];
  const params: Record<string, number> = {};
  for (const p of entry.params) {
    params[p.key] = p.defaultValue;
  }
  return {
    filterId: entry.id,
    params,
    kernel3x3: entry.id === 'custom-convolution' ? [...DEFAULT_KERNEL_3X3] : undefined,
    kernelDivisor: 1,
    kernelBias: 0,
    opacity: 100,
    linearRgb: true,
  };
}

export function srgbToLinear(c: number): number {
  const s = Math.max(0, Math.min(255, c)) / 255;
  return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
}

export function linearToSrgb(lin: number): number {
  const cl = Math.max(0, Math.min(1, lin));
  const s = cl <= 0.0031308 ? cl * 12.92 : 1.055 * Math.pow(cl, 1 / 2.4) - 0.055;
  return Math.max(0, Math.min(255, Math.round(s * 255)));
}

function clampByte(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : Math.round(v);
}

function hash2(x: number, y: number, seed = 1337): number {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) * 1274126177;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function valueNoise2d(x: number, y: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const u = fx * fx * (3 - 2 * fx);
  const v = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy);
  const b = hash2(ix + 1, iy);
  const c = hash2(ix, iy + 1);
  const d = hash2(ix + 1, iy + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

function sampleBilinear(
  buf: Float32Array,
  w: number,
  h: number,
  x: number,
  y: number,
  out: [number, number, number, number]
) {
  const cx = Math.max(0, Math.min(w - 1.001, x));
  const cy = Math.max(0, Math.min(h - 1.001, y));
  const x0 = Math.floor(cx);
  const y0 = Math.floor(cy);
  const x1 = Math.min(w - 1, x0 + 1);
  const y1 = Math.min(h - 1, y0 + 1);
  const fx = cx - x0;
  const fy = cy - y0;
  const i00 = (y0 * w + x0) * 4;
  const i10 = (y0 * w + x1) * 4;
  const i01 = (y1 * w + x0) * 4;
  const i11 = (y1 * w + x1) * 4;
  for (let c = 0; c < 4; c++) {
    const top = buf[i00 + c] + (buf[i10 + c] - buf[i00 + c]) * fx;
    const bot = buf[i01 + c] + (buf[i11 + c] - buf[i01 + c]) * fx;
    out[c] = top + (bot - top) * fy;
  }
}

function separableGaussianFloat(
  src: Float32Array,
  w: number,
  h: number,
  radius: number
): Float32Array<ArrayBuffer> {
  const r = Math.max(1, Math.min(18, Math.round(radius)));
  const sigma = Math.max(0.8, r * 0.5);
  const weights = new Float32Array(r * 2 + 1);
  let sumW = 0;
  for (let i = -r; i <= r; i++) {
    const wt = Math.exp(-(i * i) / (2 * sigma * sigma));
    weights[i + r] = wt;
    sumW += wt;
  }
  for (let i = 0; i < weights.length; i++) weights[i] /= sumW;

  const tmp = new Float32Array(src.length);
  const dst = new Float32Array(src.length);

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let sr = 0, sg = 0, sb = 0, sa = 0;
      for (let k = -r; k <= r; k++) {
        const sx = Math.max(0, Math.min(w - 1, x + k));
        const idx = (y * w + sx) * 4;
        const wt = weights[k + r];
        sr += src[idx] * wt;
        sg += src[idx + 1] * wt;
        sb += src[idx + 2] * wt;
        sa += src[idx + 3] * wt;
      }
      const di = (y * w + x) * 4;
      tmp[di] = sr;
      tmp[di + 1] = sg;
      tmp[di + 2] = sb;
      tmp[di + 3] = sa;
    }
  }

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let sr = 0, sg = 0, sb = 0, sa = 0;
      for (let k = -r; k <= r; k++) {
        const sy = Math.max(0, Math.min(h - 1, y + k));
        const idx = (sy * w + x) * 4;
        const wt = weights[k + r];
        sr += tmp[idx] * wt;
        sg += tmp[idx + 1] * wt;
        sb += tmp[idx + 2] * wt;
        sa += tmp[idx + 3] * wt;
      }
      const di = (y * w + x) * 4;
      dst[di] = sr;
      dst[di + 1] = sg;
      dst[di + 2] = sb;
      dst[di + 3] = sa;
    }
  }

  return dst;
}

/**
 * Core non-destructive Image Processing Pipeline:
 * Input Buffer -> (optional Linear RGB) -> Kernel / Shader Pass -> (sRGB) -> Blend Opacity -> Output Buffer.
 */
export function runFilterPipeline(
  src: Uint8ClampedArray,
  width: number,
  height: number,
  config: FilterNodeConfig
): Uint8ClampedArray {
  const linear = Boolean(config.linearRgb);
  const work = new Float32Array(src.length);
  for (let i = 0; i < src.length; i += 4) {
    if (linear) {
      work[i] = srgbToLinear(src[i]) * 255;
      work[i + 1] = srgbToLinear(src[i + 1]) * 255;
      work[i + 2] = srgbToLinear(src[i + 2]) * 255;
    } else {
      work[i] = src[i];
      work[i + 1] = src[i + 1];
      work[i + 2] = src[i + 2];
    }
    work[i + 3] = src[i + 3];
  }

  let res = new Float32Array(work);
  const p = config.params;
  const cx = width * 0.5;
  const cy = height * 0.5;
  const maxR = Math.hypot(cx, cy) || 1;
  const sampleOut: [number, number, number, number] = [0, 0, 0, 255];

  switch (config.filterId) {
    case 'gaussian-blur': {
      res = separableGaussianFloat(work, width, height, p.radius ?? 4);
      break;
    }
    case 'box-blur': {
      const r = Math.max(1, Math.min(12, Math.round(p.radius ?? 3)));
      const tmp = new Float32Array(work.length);
      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          let sr = 0, sg = 0, sb = 0, cnt = 0;
          for (let k = -r; k <= r; k++) {
            const sx = Math.max(0, Math.min(width - 1, x + k));
            const i = (y * width + sx) * 4;
            sr += work[i]; sg += work[i + 1]; sb += work[i + 2]; cnt++;
          }
          const di = (y * width + x) * 4;
          tmp[di] = sr / cnt; tmp[di + 1] = sg / cnt; tmp[di + 2] = sb / cnt; tmp[di + 3] = work[di + 3];
        }
      }
      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          let sr = 0, sg = 0, sb = 0, cnt = 0;
          for (let k = -r; k <= r; k++) {
            const sy = Math.max(0, Math.min(height - 1, y + k));
            const i = (sy * width + x) * 4;
            sr += tmp[i]; sg += tmp[i + 1]; sb += tmp[i + 2]; cnt++;
          }
          const di = (y * width + x) * 4;
          res[di] = sr / cnt; res[di + 1] = sg / cnt; res[di + 2] = sb / cnt; res[di + 3] = tmp[di + 3];
        }
      }
      break;
    }
    case 'motion-blur': {
      const dist = Math.max(2, Math.min(28, Math.round(p.distance ?? 10)));
      const rad = ((p.angle ?? 25) * Math.PI) / 180;
      const dx = Math.cos(rad);
      const dy = Math.sin(rad);
      const taps = Math.min(13, Math.max(5, Math.round(dist * 0.6)));
      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          let sr = 0, sg = 0, sb = 0;
          for (let t = 0; t < taps; t++) {
            const frac = (t / (taps - 1) - 0.5) * dist;
            sampleBilinear(work, width, height, x + dx * frac, y + dy * frac, sampleOut);
            sr += sampleOut[0]; sg += sampleOut[1]; sb += sampleOut[2];
          }
          const di = (y * width + x) * 4;
          res[di] = sr / taps; res[di + 1] = sg / taps; res[di + 2] = sb / taps;
        }
      }
      break;
    }
    case 'radial-blur': {
      const maxAngle = ((p.amount ?? 10) * Math.PI) / 180;
      const taps = 9;
      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          const rx = x - cx;
          const ry = y - cy;
          let sr = 0, sg = 0, sb = 0;
          for (let t = 0; t < taps; t++) {
            const ang = (t / (taps - 1) - 0.5) * maxAngle;
            const c = Math.cos(ang), s = Math.sin(ang);
            sampleBilinear(work, width, height, cx + rx * c - ry * s, cy + rx * s + ry * c, sampleOut);
            sr += sampleOut[0]; sg += sampleOut[1]; sb += sampleOut[2];
          }
          const di = (y * width + x) * 4;
          res[di] = sr / taps; res[di + 1] = sg / taps; res[di + 2] = sb / taps;
        }
      }
      break;
    }
    case 'surface-blur':
    case 'reduce-noise': {
      const r = config.filterId === 'reduce-noise' ? 2 : Math.max(1, Math.min(4, Math.round(p.radius ?? 2)));
      const thresh = config.filterId === 'reduce-noise' ? (p.preserveEdges ?? 32) : (p.threshold ?? 28);
      const strength = config.filterId === 'reduce-noise' ? (p.strength ?? 55) / 100 : 1;
      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          const ci = (y * width + x) * 4;
          const r0 = work[ci], g0 = work[ci + 1], b0 = work[ci + 2];
          let sr = 0, sg = 0, sb = 0, sw = 0;
          for (let dy = -r; dy <= r; dy++) {
            const sy = Math.max(0, Math.min(height - 1, y + dy));
            for (let dx = -r; dx <= r; dx++) {
              const sx = Math.max(0, Math.min(width - 1, x + dx));
              const si = (sy * width + sx) * 4;
              const diff = Math.abs(work[si] - r0) + Math.abs(work[si + 1] - g0) + Math.abs(work[si + 2] - b0);
              const wt = diff < thresh * 3 ? 1 - diff / (thresh * 3 + 0.01) : 0;
              sr += work[si] * wt; sg += work[si + 1] * wt; sb += work[si + 2] * wt; sw += wt;
            }
          }
          if (sw > 0) {
            res[ci] = r0 + (sr / sw - r0) * strength;
            res[ci + 1] = g0 + (sg / sw - g0) * strength;
            res[ci + 2] = b0 + (sb / sw - b0) * strength;
          }
        }
      }
      break;
    }
    case 'lens-blur': {
      const r = Math.max(1, Math.min(6, Math.round(p.radius ?? 3)));
      const spec = (p.specular ?? 35) / 100;
      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          let sr = 0, sg = 0, sb = 0, sw = 0;
          for (let dy = -r; dy <= r; dy++) {
            const sy = Math.max(0, Math.min(height - 1, y + dy));
            for (let dx = -r; dx <= r; dx++) {
              if (dx * dx + dy * dy > r * r + 0.5) continue;
              const sx = Math.max(0, Math.min(width - 1, x + dx));
              const i = (sy * width + sx) * 4;
              const lum = (work[i] + work[i + 1] + work[i + 2]) / 765;
              const wt = 1 + lum * lum * spec * 2.5;
              sr += work[i] * wt; sg += work[i + 1] * wt; sb += work[i + 2] * wt; sw += wt;
            }
          }
          const di = (y * width + x) * 4;
          res[di] = sr / sw; res[di + 1] = sg / sw; res[di + 2] = sb / sw;
        }
      }
      break;
    }
    case 'unsharp-mask':
    case 'smart-sharpen': {
      const blurred = separableGaussianFloat(work, width, height, p.radius ?? 2);
      const amt = (p.amount ?? 120) / 100;
      const th = config.filterId === 'unsharp-mask' ? (p.threshold ?? 4) : 1;
      for (let i = 0; i < work.length; i += 4) {
        const dr = work[i] - blurred[i];
        const dg = work[i + 1] - blurred[i + 1];
        const db = work[i + 2] - blurred[i + 2];
        if (Math.abs(dr) + Math.abs(dg) + Math.abs(db) >= th * 3) {
          res[i] = work[i] + dr * amt;
          res[i + 1] = work[i + 1] + dg * amt;
          res[i + 2] = work[i + 2] + db * amt;
        }
      }
      break;
    }
    case 'high-pass': {
      const blurred = separableGaussianFloat(work, width, height, p.radius ?? 3);
      for (let i = 0; i < work.length; i += 4) {
        res[i] = 128 + (work[i] - blurred[i]) * 1.4;
        res[i + 1] = 128 + (work[i + 1] - blurred[i + 1]) * 1.4;
        res[i + 2] = 128 + (work[i + 2] - blurred[i + 2]) * 1.4;
      }
      break;
    }
    case 'add-noise': {
      const amp = (p.amount ?? 18) * 1.8;
      const mono = (p.mono ?? 1) >= 0.5;
      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          const i = (y * width + x) * 4;
          if (mono) {
            const n = (hash2(x, y, 7) - 0.5) * amp;
            res[i] = work[i] + n; res[i + 1] = work[i + 1] + n; res[i + 2] = work[i + 2] + n;
          } else {
            res[i] = work[i] + (hash2(x, y, 11) - 0.5) * amp;
            res[i + 1] = work[i + 1] + (hash2(x, y, 23) - 0.5) * amp;
            res[i + 2] = work[i + 2] + (hash2(x, y, 37) - 0.5) * amp;
          }
        }
      }
      break;
    }
    case 'median':
    case 'dust-scratches': {
      const r = Math.max(1, Math.min(2, Math.round(p.radius ?? 1)));
      const th = config.filterId === 'dust-scratches' ? (p.threshold ?? 16) : 0;
      const rs: number[] = [];
      const gs: number[] = [];
      const bs: number[] = [];
      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          rs.length = 0; gs.length = 0; bs.length = 0;
          for (let dy = -r; dy <= r; dy++) {
            const sy = Math.max(0, Math.min(height - 1, y + dy));
            for (let dx = -r; dx <= r; dx++) {
              const sx = Math.max(0, Math.min(width - 1, x + dx));
              const si = (sy * width + sx) * 4;
              rs.push(work[si]); gs.push(work[si + 1]); bs.push(work[si + 2]);
            }
          }
          rs.sort((a, b) => a - b); gs.sort((a, b) => a - b); bs.sort((a, b) => a - b);
          const mid = rs.length >> 1;
          const ci = (y * width + x) * 4;
          const diff = Math.abs(work[ci] - rs[mid]) + Math.abs(work[ci + 1] - gs[mid]) + Math.abs(work[ci + 2] - bs[mid]);
          if (th === 0 || diff >= th * 3) {
            res[ci] = rs[mid]; res[ci + 1] = gs[mid]; res[ci + 2] = bs[mid];
          }
        }
      }
      break;
    }
    case 'pinch-spherize': {
      const amt = (p.amount ?? 40) / 100;
      const rad = Math.min(cx, cy);
      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          const dx = x - cx, dy = y - cy;
          const d = Math.hypot(dx, dy);
          if (d < rad && d > 0) {
            const norm = d / rad;
            const factor = amt >= 0 ? Math.pow(norm, 1 - amt * 0.65) : Math.pow(norm, 1 + Math.abs(amt) * 1.4);
            sampleBilinear(work, width, height, cx + (dx / norm) * factor, cy + (dy / norm) * factor, sampleOut);
            const di = (y * width + x) * 4;
            res[di] = sampleOut[0]; res[di + 1] = sampleOut[1]; res[di + 2] = sampleOut[2];
          }
        }
      }
      break;
    }
    case 'wave': {
      const amp = p.amplitude ?? 6;
      const wl = Math.max(8, p.wavelength ?? 28);
      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          const sx = x + Math.sin((y / wl) * Math.PI * 2) * amp;
          const sy = y + Math.cos((x / wl) * Math.PI * 2) * amp * 0.5;
          sampleBilinear(work, width, height, sx, sy, sampleOut);
          const di = (y * width + x) * 4;
          res[di] = sampleOut[0]; res[di + 1] = sampleOut[1]; res[di + 2] = sampleOut[2];
        }
      }
      break;
    }
    case 'twirl': {
      const maxAng = ((p.angle ?? 65) * Math.PI) / 180;
      const rad = Math.min(cx, cy);
      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          const dx = x - cx, dy = y - cy;
          const d = Math.hypot(dx, dy);
          if (d < rad) {
            const frac = 1 - d / rad;
            const a = frac * frac * maxAng;
            const c = Math.cos(a), s = Math.sin(a);
            sampleBilinear(work, width, height, cx + dx * c - dy * s, cy + dx * s + dy * c, sampleOut);
            const di = (y * width + x) * 4;
            res[di] = sampleOut[0]; res[di + 1] = sampleOut[1]; res[di + 2] = sampleOut[2];
          }
        }
      }
      break;
    }
    case 'lens-correction': {
      const k = (p.distortion ?? -12) * 0.01;
      const vig = (p.vignette ?? 18) * 0.01;
      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          const nx = (x - cx) / maxR;
          const ny = (y - cy) / maxR;
          const r2 = nx * nx + ny * ny;
          const scale = 1 + k * r2;
          sampleBilinear(work, width, height, cx + nx * scale * maxR, cy + ny * scale * maxR, sampleOut);
          const vigGain = 1 + vig * r2 * 1.4;
          const di = (y * width + x) * 4;
          res[di] = sampleOut[0] * vigGain;
          res[di + 1] = sampleOut[1] * vigGain;
          res[di + 2] = sampleOut[2] * vigGain;
        }
      }
      break;
    }
    case 'clouds': {
      const sc = Math.max(8, p.scale ?? 24);
      const mix = (p.mix ?? 45) / 100;
      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          const n =
            valueNoise2d(x / sc, y / sc) * 0.55 +
            valueNoise2d((x * 2) / sc, (y * 2) / sc) * 0.3 +
            valueNoise2d((x * 4) / sc, (y * 4) / sc) * 0.15;
          const v = n * 255;
          const i = (y * width + x) * 4;
          res[i] = work[i] * (1 - mix) + v * mix;
          res[i + 1] = work[i + 1] * (1 - mix) + v * mix;
          res[i + 2] = work[i + 2] * (1 - mix) + v * mix;
        }
      }
      break;
    }
    case 'fibers': {
      const varAmp = (p.variance ?? 25) * 0.12;
      const mix = (p.mix ?? 40) / 100;
      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          const f = valueNoise2d(x * 0.45, y * 0.04 * (1 + varAmp * 0.25)) * 255;
          const i = (y * width + x) * 4;
          res[i] = work[i] * (1 - mix) + f * mix;
          res[i + 1] = work[i + 1] * (1 - mix) + f * mix;
          res[i + 2] = work[i + 2] * (1 - mix) + f * mix;
        }
      }
      break;
    }
    case 'lighting-effects': {
      const inten = (p.intensity ?? 55) / 100;
      const spr = Math.max(0.2, (p.spread ?? 60) / 100);
      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          const d = Math.hypot(x - cx, y - cy) / (maxR * spr);
          const spot = Math.max(0, 1 - d * d);
          const gain = 0.6 + spot * inten * 0.95;
          const i = (y * width + x) * 4;
          res[i] = work[i] * gain;
          res[i + 1] = work[i + 1] * gain;
          res[i + 2] = work[i + 2] * gain;
        }
      }
      break;
    }
    case 'lens-flare': {
      const br = (p.brightness ?? 65) / 100;
      const fx = ((p.posX ?? 72) / 100) * width;
      const fy = ((p.posY ?? 24) / 100) * height;
      const gx = width - fx;
      const gy = height - fy;
      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          const d1 = Math.hypot(x - fx, y - fy) / (maxR * 0.35);
          const core = Math.max(0, 1 - d1);
          const d2 = Math.hypot(x - gx, y - gy) / (maxR * 0.16);
          const ghost = Math.max(0, 1 - d2);
          const i = (y * width + x) * 4;
          res[i] = work[i] + (core * core * 240 + ghost * 75) * br;
          res[i + 1] = work[i + 1] + (core * core * 205 + ghost * 120) * br;
          res[i + 2] = work[i + 2] + (core * core * 145 + ghost * 185) * br;
        }
      }
      break;
    }
    case 'emboss': {
      const s = p.strength ?? 2;
      const kernel = [-s, -s, 0, -s, 0, s, 0, s, s];
      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          let sr = 0, sg = 0, sb = 0, ki = 0;
          for (let dy = -1; dy <= 1; dy++) {
            const sy = Math.max(0, Math.min(height - 1, y + dy));
            for (let dx = -1; dx <= 1; dx++) {
              const sx = Math.max(0, Math.min(width - 1, x + dx));
              const si = (sy * width + sx) * 4;
              const kw = kernel[ki++];
              sr += work[si] * kw; sg += work[si + 1] * kw; sb += work[si + 2] * kw;
            }
          }
          const di = (y * width + x) * 4;
          const lum = (sr + sg + sb) / 3 + 128;
          res[di] = lum; res[di + 1] = lum; res[di + 2] = lum;
        }
      }
      break;
    }
    case 'find-edges': {
      const gain = p.gain ?? 1.5;
      const gxK = [-1, 0, 1, -2, 0, 2, -1, 0, 1];
      const gyK = [-1, -2, -1, 0, 0, 0, 1, 2, 1];
      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          let gxr = 0, gyr = 0, gxg = 0, gyg = 0, gxb = 0, gyb = 0, ki = 0;
          for (let dy = -1; dy <= 1; dy++) {
            const sy = Math.max(0, Math.min(height - 1, y + dy));
            for (let dx = -1; dx <= 1; dx++) {
              const sx = Math.max(0, Math.min(width - 1, x + dx));
              const si = (sy * width + sx) * 4;
              const kx = gxK[ki], ky = gyK[ki++];
              gxr += work[si] * kx; gyr += work[si] * ky;
              gxg += work[si + 1] * kx; gyg += work[si + 1] * ky;
              gxb += work[si + 2] * kx; gyb += work[si + 2] * ky;
            }
          }
          const di = (y * width + x) * 4;
          res[di] = 255 - Math.min(255, Math.hypot(gxr, gyr) * gain);
          res[di + 1] = 255 - Math.min(255, Math.hypot(gxg, gyg) * gain);
          res[di + 2] = 255 - Math.min(255, Math.hypot(gxb, gyb) * gain);
        }
      }
      break;
    }
    case 'oil-paint': {
      const r = Math.max(1, Math.min(3, Math.round(p.radius ?? 2)));
      const levels = Math.max(4, Math.min(20, Math.round(p.levels ?? 8)));
      const step = 255 / levels;
      const blur = separableGaussianFloat(work, width, height, r);
      for (let i = 0; i < work.length; i += 4) {
        res[i] = Math.round(blur[i] / step) * step;
        res[i + 1] = Math.round(blur[i + 1] / step) * step;
        res[i + 2] = Math.round(blur[i + 2] / step) * step;
      }
      break;
    }
    case 'solarize': {
      const th = p.threshold ?? 128;
      for (let i = 0; i < work.length; i += 4) {
        res[i] = work[i] > th ? 255 - work[i] : work[i];
        res[i + 1] = work[i + 1] > th ? 255 - work[i + 1] : work[i + 1];
        res[i + 2] = work[i + 2] > th ? 255 - work[i + 2] : work[i + 2];
      }
      break;
    }
    case 'wind': {
      const len = Math.max(2, Math.min(18, Math.round(p.strength ?? 8)));
      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          let sr = 0, sg = 0, sb = 0, sw = 0;
          for (let k = 0; k < len; k++) {
            const sx = Math.max(0, x - k);
            const wt = 1 - k / len;
            const si = (y * width + sx) * 4;
            sr += work[si] * wt; sg += work[si + 1] * wt; sb += work[si + 2] * wt; sw += wt;
          }
          const di = (y * width + x) * 4;
          res[di] = sr / sw; res[di + 1] = sg / sw; res[di + 2] = sb / sw;
        }
      }
      break;
    }
    case 'custom-convolution': {
      const k = config.kernel3x3 && config.kernel3x3.length === 9 ? config.kernel3x3 : DEFAULT_KERNEL_3X3;
      const div = Math.max(1, config.kernelDivisor ?? p.divisor ?? 1);
      const bias = config.kernelBias ?? p.bias ?? 0;
      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          let sr = 0, sg = 0, sb = 0, ki = 0;
          for (let dy = -1; dy <= 1; dy++) {
            const sy = Math.max(0, Math.min(height - 1, y + dy));
            for (let dx = -1; dx <= 1; dx++) {
              const sx = Math.max(0, Math.min(width - 1, x + dx));
              const si = (sy * width + sx) * 4;
              const kw = k[ki++];
              sr += work[si] * kw; sg += work[si + 1] * kw; sb += work[si + 2] * kw;
            }
          }
          const di = (y * width + x) * 4;
          res[di] = sr / div + bias; res[di + 1] = sg / div + bias; res[di + 2] = sb / div + bias;
        }
      }
      break;
    }
    case 'minimum':
    case 'maximum': {
      const r = Math.max(1, Math.min(3, Math.round(p.radius ?? 1)));
      const isMin = config.filterId === 'minimum';
      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          let br = isMin ? 255 : 0;
          let bg = isMin ? 255 : 0;
          let bb = isMin ? 255 : 0;
          for (let dy = -r; dy <= r; dy++) {
            const sy = Math.max(0, Math.min(height - 1, y + dy));
            for (let dx = -r; dx <= r; dx++) {
              const sx = Math.max(0, Math.min(width - 1, x + dx));
              const si = (sy * width + sx) * 4;
              if (isMin) {
                if (work[si] < br) br = work[si];
                if (work[si + 1] < bg) bg = work[si + 1];
                if (work[si + 2] < bb) bb = work[si + 2];
              } else {
                if (work[si] > br) br = work[si];
                if (work[si + 1] > bg) bg = work[si + 1];
                if (work[si + 2] > bb) bb = work[si + 2];
              }
            }
          }
          const di = (y * width + x) * 4;
          res[di] = br; res[di + 1] = bg; res[di + 2] = bb;
        }
      }
      break;
    }
    case 'offset': {
      const ox = Math.round(((p.shiftX ?? 50) / 100) * width);
      const oy = Math.round(((p.shiftY ?? 50) / 100) * height);
      for (let y = 0; y < height; y++) {
        const sy = ((y - oy) % height + height) % height;
        for (let x = 0; x < width; x++) {
          const sx = ((x - ox) % width + width) % width;
          const si = (sy * width + sx) * 4;
          const di = (y * width + x) * 4;
          res[di] = work[si]; res[di + 1] = work[si + 1]; res[di + 2] = work[si + 2]; res[di + 3] = work[si + 3];
        }
      }
      break;
    }
    case 'camera-raw': {
      const expGain = Math.pow(2, (p.exposure ?? 8) / 45);
      const conFactor = 1 + (p.contrast ?? 12) / 100;
      const wbShift = (p.temperature ?? 5) * 0.9;
      const clarityAmt = (p.clarity ?? 16) / 100;
      const blurred = clarityAmt > 0 ? separableGaussianFloat(work, width, height, 3) : null;
      for (let i = 0; i < work.length; i += 4) {
        let r = work[i] * expGain + wbShift;
        let g = work[i + 1] * expGain;
        let b = work[i + 2] * expGain - wbShift;
        if (blurred) {
          r += (work[i] - blurred[i]) * clarityAmt;
          g += (work[i + 1] - blurred[i + 1]) * clarityAmt;
          b += (work[i + 2] - blurred[i + 2]) * clarityAmt;
        }
        res[i] = (r - 128) * conFactor + 128;
        res[i + 1] = (g - 128) * conFactor + 128;
        res[i + 2] = (b - 128) * conFactor + 128;
      }
      break;
    }
  }

  const out = new Uint8ClampedArray(src.length);
  const op = Math.max(0, Math.min(1, config.opacity / 100));
  for (let i = 0; i < src.length; i += 4) {
    const rProc = linear ? linearToSrgb(res[i] / 255) : clampByte(res[i]);
    const gProc = linear ? linearToSrgb(res[i + 1] / 255) : clampByte(res[i + 1]);
    const bProc = linear ? linearToSrgb(res[i + 2] / 255) : clampByte(res[i + 2]);
    out[i] = clampByte(src[i] * (1 - op) + rProc * op);
    out[i + 1] = clampByte(src[i + 1] * (1 - op) + gProc * op);
    out[i + 2] = clampByte(src[i + 2] * (1 - op) + bProc * op);
    out[i + 3] = src[i + 3];
  }
  return out;
}

export function serializeFilterPresetJson(config: FilterNodeConfig): string {
  return JSON.stringify(
    {
      format: 'photomaster-filter-preset-v1',
      ...config,
    },
    null,
    2
  );
}

export function parseFilterPresetJson(text: string): FilterNodeConfig {
  const parsed = JSON.parse(text) as Partial<FilterNodeConfig> & { format?: string };
  if (!parsed || typeof parsed.filterId !== 'string') {
    throw new Error('Invalid filter preset JSON');
  }
  const exists = FILTER_CATALOG.some((f) => f.id === parsed.filterId);
  if (!exists) {
    throw new Error(`Unknown filter id: ${parsed.filterId}`);
  }
  const base = getDefaultFilterConfig(parsed.filterId as FilterId);
  return {
    ...base,
    params: { ...base.params, ...(parsed.params ?? {}) },
    kernel3x3:
      Array.isArray(parsed.kernel3x3) && parsed.kernel3x3.length === 9
        ? parsed.kernel3x3.map(Number)
        : base.kernel3x3,
    kernelDivisor: typeof parsed.kernelDivisor === 'number' ? parsed.kernelDivisor : base.kernelDivisor,
    kernelBias: typeof parsed.kernelBias === 'number' ? parsed.kernelBias : base.kernelBias,
    opacity: typeof parsed.opacity === 'number' ? Math.max(0, Math.min(100, parsed.opacity)) : 100,
    linearRgb: typeof parsed.linearRgb === 'boolean' ? parsed.linearRgb : true,
  };
}
