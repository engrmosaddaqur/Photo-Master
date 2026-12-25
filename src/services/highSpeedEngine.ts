import pica from 'pica';

export type ResizeFilterMethod = 'box' | 'hamming' | 'lanczos2' | 'lanczos3' | 'mks2013';

let sharedPicaInstance: ReturnType<typeof pica> | null = null;

function getPica(): ReturnType<typeof pica> {
  if (!sharedPicaInstance) {
    sharedPicaInstance = pica({
      features: typeof Worker !== 'undefined' ? ['js', 'wasm', 'ww'] : ['js'],
    });
  }
  return sharedPicaInstance;
}

/**
 * High-quality Lanczos3/MKS2013 image buffer resize powered by Pica (with pure-JS fallback).
 * Works cleanly in both browser Web Workers and headless Node/jsdom environments.
 */
export async function resizeRgbaBufferHighQuality(
  src: Uint8ClampedArray,
  width: number,
  height: number,
  toWidth: number,
  toHeight: number,
  options?: {
    filter?: ResizeFilterMethod;
    unsharpAmount?: number; // 0..500
    unsharpRadius?: number; // 0.5..2.0
    unsharpThreshold?: number; // 0..255
  }
): Promise<Uint8ClampedArray> {
  const sw = Math.max(1, Math.round(width));
  const sh = Math.max(1, Math.round(height));
  const dw = Math.max(1, Math.round(toWidth));
  const dh = Math.max(1, Math.round(toHeight));
  if (sw === dw && sh === dh) return new Uint8ClampedArray(src);

  try {
    const out = await getPica().resizeBuffer({
      src,
      width: sw,
      height: sh,
      toWidth: dw,
      toHeight: dh,
      filter: options?.filter ?? 'lanczos3',
      unsharpAmount: options?.unsharpAmount ?? 0,
      unsharpRadius: options?.unsharpRadius ?? 0.6,
      unsharpThreshold: options?.unsharpThreshold ?? 2,
    });
    return new Uint8ClampedArray(out.buffer, out.byteOffset, out.byteLength);
  } catch {
    // Deterministic bilinear fallback when Pica worker/buffer path is unavailable
    const dst = new Uint8ClampedArray(dw * dh * 4);
    const xRatio = sw / dw;
    const yRatio = sh / dh;
    for (let y = 0; y < dh; y++) {
      const sy = Math.min(sh - 1, Math.max(0, (y + 0.5) * yRatio - 0.5));
      const y0 = Math.floor(sy);
      const y1 = Math.min(sh - 1, y0 + 1);
      const fy = sy - y0;
      for (let x = 0; x < dw; x++) {
        const sx = Math.min(sw - 1, Math.max(0, (x + 0.5) * xRatio - 0.5));
        const x0 = Math.floor(sx);
        const x1 = Math.min(sw - 1, x0 + 1);
        const fx = sx - x0;
        const i00 = (y0 * sw + x0) * 4;
        const i10 = (y0 * sw + x1) * 4;
        const i01 = (y1 * sw + x0) * 4;
        const i11 = (y1 * sw + x1) * 4;
        const di = (y * dw + x) * 4;
        for (let c = 0; c < 4; c++) {
          const top = src[i00 + c] * (1 - fx) + src[i10 + c] * fx;
          const bot = src[i01 + c] * (1 - fx) + src[i11 + c] * fx;
          dst[di + c] = Math.round(top * (1 - fy) + bot * fy);
        }
      }
    }
    return dst;
  }
}

/**
 * High-quality canvas-to-canvas resampling powered by Pica (Lanczos3 + optional unsharp mask).
 */
export async function resizeCanvasHighQuality(
  from: HTMLCanvasElement,
  to: HTMLCanvasElement,
  options?: {
    unsharpAmount?: number;
    unsharpRadius?: number;
    unsharpThreshold?: number;
    filter?: ResizeFilterMethod;
  }
): Promise<HTMLCanvasElement> {
  if (from.width === to.width && from.height === to.height) {
    const ctx = to.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, to.width, to.height);
      ctx.drawImage(from, 0, 0);
    }
    return to;
  }
  try {
    return await getPica().resize(from, to, {
      filter: options?.filter ?? 'lanczos3',
      unsharpAmount: options?.unsharpAmount ?? 0,
      unsharpRadius: options?.unsharpRadius ?? 0.6,
      unsharpThreshold: options?.unsharpThreshold ?? 2,
    });
  } catch {
    const ctx = to.getContext('2d');
    if (ctx) {
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.clearRect(0, 0, to.width, to.height);
      ctx.drawImage(from, 0, 0, to.width, to.height);
    }
    return to;
  }
}

// ---------- Perceptual CIE Lab Color Math & Multi-Cluster Background Palette ----------

export type LabTriplet = [number, number, number];

function srgbChannelToLinear(c: number): number {
  const s = c / 255;
  return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
}

function labF(t: number): number {
  return t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116;
}

export function srgbToLab(r: number, g: number, b: number): LabTriplet {
  const rl = srgbChannelToLinear(r);
  const gl = srgbChannelToLinear(g);
  const bl = srgbChannelToLinear(b);
  // D65 reference white
  const x = (rl * 0.4124564 + gl * 0.3575761 + bl * 0.1804375) / 0.95047;
  const y = rl * 0.2126729 + gl * 0.7151522 + bl * 0.072175;
  const z = (rl * 0.0193339 + gl * 0.119192 + bl * 0.9503041) / 1.08883;
  const fx = labF(x);
  const fy = labF(y);
  const fz = labF(z);
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}

export function labDeltaE(a: LabTriplet, b: LabTriplet): number {
  const dl = a[0] - b[0];
  const da = a[1] - b[1];
  const db = a[2] - b[2];
  return Math.sqrt(dl * dl + da * da + db * db);
}

/**
 * Extracts up to `maxClusters` dominant border background colors in CIE Lab space
 * using deterministic farthest-point seeding + k-means refinement.
 * Handles solid studio sweeps, gradients, and multi-tone backdrops accurately.
 */
export function clusterBackgroundPaletteLab(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  maxClusters = 5
): LabTriplet[] {
  const samples: LabTriplet[] = [];
  const step = Math.max(1, Math.floor(Math.min(width, height) / 32));
  const pushPixel = (x: number, y: number) => {
    const i = (y * width + x) * 4;
    if ((rgba[i + 3] ?? 255) < 40) return;
    samples.push(srgbToLab(rgba[i], rgba[i + 1], rgba[i + 2]));
  };

  for (let x = 0; x < width; x += step) {
    pushPixel(x, 0);
    if (height > 1) pushPixel(x, height - 1);
  }
  for (let y = step; y < height - step; y += step) {
    pushPixel(0, y);
    if (width > 1) pushPixel(width - 1, y);
  }

  if (samples.length === 0) return [[100, 0, 0]];
  if (samples.length <= maxClusters) return samples;

  // Deterministic farthest-point centroid initialization
  const k = Math.max(1, Math.min(maxClusters, samples.length));
  const centers: LabTriplet[] = [samples[0]];
  while (centers.length < k) {
    let bestIdx = 0;
    let bestDist = -1;
    for (let i = 0; i < samples.length; i++) {
      let minD = Infinity;
      for (let c = 0; c < centers.length; c++) {
        const d = labDeltaE(samples[i], centers[c]);
        if (d < minD) minD = d;
      }
      if (minD > bestDist) {
        bestDist = minD;
        bestIdx = i;
      }
    }
    if (bestDist < 4) break;
    centers.push(samples[bestIdx]);
  }

  // 4 k-means refinement iterations
  const sums = new Float64Array(centers.length * 3);
  const counts = new Int32Array(centers.length);
  for (let iter = 0; iter < 4; iter++) {
    sums.fill(0);
    counts.fill(0);
    for (let i = 0; i < samples.length; i++) {
      const s = samples[i];
      let bestC = 0;
      let bestD = Infinity;
      for (let c = 0; c < centers.length; c++) {
        const d = labDeltaE(s, centers[c]);
        if (d < bestD) {
          bestD = d;
          bestC = c;
        }
      }
      sums[bestC * 3] += s[0];
      sums[bestC * 3 + 1] += s[1];
      sums[bestC * 3 + 2] += s[2];
      counts[bestC]++;
    }
    for (let c = 0; c < centers.length; c++) {
      if (counts[c] > 0) {
        centers[c] = [
          sums[c * 3] / counts[c],
          sums[c * 3 + 1] / counts[c],
          sums[c * 3 + 2] / counts[c],
        ];
      }
    }
  }

  return centers;
}

// ---------- O(N) Fast Guided Filter (He et al.) for Crisp Hair & Edge Alpha Matting ----------

function boxFilterMean(src: Float32Array, width: number, height: number, radius: number): Float32Array {
  const n = width * height;
  const tmp = new Float32Array(n);
  const out = new Float32Array(n);
  const r = Math.max(1, Math.round(radius));

  // Horizontal sliding window sum
  for (let y = 0; y < height; y++) {
    const row = y * width;
    let sum = 0;
    let cnt = 0;
    for (let x = 0; x <= Math.min(width - 1, r); x++) {
      sum += src[row + x];
      cnt++;
    }
    for (let x = 0; x < width; x++) {
      tmp[row + x] = sum / Math.max(1, cnt);
      const leave = x - r;
      const enter = x + r + 1;
      if (leave >= 0) {
        sum -= src[row + leave];
        cnt--;
      }
      if (enter < width) {
        sum += src[row + enter];
        cnt++;
      }
    }
  }

  // Vertical sliding window sum
  for (let x = 0; x < width; x++) {
    let sum = 0;
    let cnt = 0;
    for (let y = 0; y <= Math.min(height - 1, r); y++) {
      sum += tmp[y * width + x];
      cnt++;
    }
    for (let y = 0; y < height; y++) {
      out[y * width + x] = sum / Math.max(1, cnt);
      const leave = y - r;
      const enter = y + r + 1;
      if (leave >= 0) {
        sum -= tmp[leave * width + x];
        cnt--;
      }
      if (enter < height) {
        sum += tmp[enter * width + x];
        cnt++;
      }
    }
  }

  return out;
}

/**
 * Edge-preserving Fast Guided Filter (linear-time O(N)) guided by normalized luminance [0..1].
 * Snaps soft segmentation/alpha masks precisely onto real hair, fur, and object silhouettes.
 */
export function fastGuidedFilterGray(
  guide: Float32Array,
  input: Float32Array,
  width: number,
  height: number,
  radius = 3,
  eps = 0.004
): Float32Array {
  const n = width * height;
  if (n < 4 || width < 2 || height < 2) return new Float32Array(input);

  const ii = new Float32Array(n);
  const ip = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const g = guide[i];
    ii[i] = g * g;
    ip[i] = g * input[i];
  }

  const meanI = boxFilterMean(guide, width, height, radius);
  const meanP = boxFilterMean(input, width, height, radius);
  const meanII = boxFilterMean(ii, width, height, radius);
  const meanIP = boxFilterMean(ip, width, height, radius);

  const a = new Float32Array(n);
  const b = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const covIP = meanIP[i] - meanI[i] * meanP[i];
    const varI = Math.max(0, meanII[i] - meanI[i] * meanI[i]);
    const ai = covIP / (varI + eps);
    a[i] = ai;
    b[i] = meanP[i] - ai * meanI[i];
  }

  const meanA = boxFilterMean(a, width, height, radius);
  const meanB = boxFilterMean(b, width, height, radius);

  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const v = meanA[i] * guide[i] + meanB[i];
    out[i] = v < 0 ? 0 : v > 1 ? 1 : v;
  }
  return out;
}

/**
 * Removes backdrop halo color bleed from semi-transparent edge pixels using local opaque core RGB.
 */
export function decontaminateAlphaEdges(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  strength = 0.72
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(rgba);
  const mix = Math.max(0, Math.min(1, strength));
  if (mix <= 0 || width < 3 || height < 3) return out;

  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const i = (y * width + x) * 4;
      const a = rgba[i + 3];
      if (a <= 4 || a >= 248) continue;

      let sumR = 0;
      let sumG = 0;
      let sumB = 0;
      let wSum = 0;
      for (let ky = -2; ky <= 2; ky++) {
        const sy = y + ky;
        if (sy < 0 || sy >= height) continue;
        for (let kx = -2; kx <= 2; kx++) {
          const sx = x + kx;
          if (sx < 0 || sx >= width) continue;
          const ni = (sy * width + sx) * 4;
          const na = rgba[ni + 3];
          if (na >= 220) {
            const w = na / 255;
            sumR += rgba[ni] * w;
            sumG += rgba[ni + 1] * w;
            sumB += rgba[ni + 2] * w;
            wSum += w;
          }
        }
      }
      if (wSum > 0) {
        const edgeWeight = mix * (1 - a / 255 * 0.55);
        out[i] = Math.round(rgba[i] * (1 - edgeWeight) + (sumR / wSum) * edgeWeight);
        out[i + 1] = Math.round(rgba[i + 1] * (1 - edgeWeight) + (sumG / wSum) * edgeWeight);
        out[i + 2] = Math.round(rgba[i + 2] * (1 - edgeWeight) + (sumB / wSum) * edgeWeight);
      }
    }
  }
  return out;
}

// ---------- Fast Separable Gaussian Blur & Bilateral Denoise ----------

export function buildGaussianKernel1D(radius: number): Float32Array {
  const r = Math.max(1, Math.min(24, Math.round(radius)));
  const sigma = Math.max(0.6, r * 0.5);
  const kernel = new Float32Array(r * 2 + 1);
  let sum = 0;
  for (let i = -r; i <= r; i++) {
    const v = Math.exp(-(i * i) / (2 * sigma * sigma));
    kernel[i + r] = v;
    sum += v;
  }
  for (let i = 0; i < kernel.length; i++) kernel[i] /= sum;
  return kernel;
}

/**
 * Separable O(W*H*r) Gaussian blur over RGB channels (preserves alpha).
 */
export function separableGaussianBlurRgba(
  src: Uint8ClampedArray,
  width: number,
  height: number,
  radius: number
): Float32Array {
  const r = Math.max(1, Math.min(16, Math.round(radius)));
  const kernel = buildGaussianKernel1D(r);
  const tmp = new Float32Array(width * height * 3);
  const out = new Float32Array(width * height * 3);

  // Horizontal pass
  for (let y = 0; y < height; y++) {
    const row = y * width;
    for (let x = 0; x < width; x++) {
      let ar = 0;
      let ag = 0;
      let ab = 0;
      for (let k = -r; k <= r; k++) {
        const sx = Math.max(0, Math.min(width - 1, x + k));
        const si = (row + sx) * 4;
        const w = kernel[k + r];
        ar += src[si] * w;
        ag += src[si + 1] * w;
        ab += src[si + 2] * w;
      }
      const ti = (row + x) * 3;
      tmp[ti] = ar;
      tmp[ti + 1] = ag;
      tmp[ti + 2] = ab;
    }
  }

  // Vertical pass
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let ar = 0;
      let ag = 0;
      let ab = 0;
      for (let k = -r; k <= r; k++) {
        const sy = Math.max(0, Math.min(height - 1, y + k));
        const ti = (sy * width + x) * 3;
        const w = kernel[k + r];
        ar += tmp[ti] * w;
        ag += tmp[ti + 1] * w;
        ab += tmp[ti + 2] * w;
      }
      const oi = (y * width + x) * 3;
      out[oi] = ar;
      out[oi + 1] = ag;
      out[oi + 2] = ab;
    }
  }

  return out;
}

/**
 * Edge-preserving bilateral denoise (preserves crisp contours while smoothing flat-area grain).
 */
export function fastBilateralDenoiseRgba(
  src: Uint8ClampedArray,
  width: number,
  height: number,
  radius = 2,
  sigmaColor = 26
): Float32Array {
  const r = Math.max(1, Math.min(4, Math.round(radius)));
  const inv2SigmaColor = 1 / Math.max(1, 2 * sigmaColor * sigmaColor);
  const inv2SigmaSpace = 1 / Math.max(1, 2 * r * r);
  const out = new Float32Array(width * height * 3);

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const ci = (y * width + x) * 4;
      const cr = src[ci];
      const cg = src[ci + 1];
      const cb = src[ci + 2];

      let ar = 0;
      let ag = 0;
      let ab = 0;
      let wSum = 0;
      for (let dy = -r; dy <= r; dy++) {
        const sy = Math.max(0, Math.min(height - 1, y + dy));
        for (let dx = -r; dx <= r; dx++) {
          const sx = Math.max(0, Math.min(width - 1, x + dx));
          const si = (sy * width + sx) * 4;
          const dr = src[si] - cr;
          const dg = src[si + 1] - cg;
          const db = src[si + 2] - cb;
          const colorDist2 = (dr * dr + dg * dg + db * db) * 0.3333;
          const spaceDist2 = dx * dx + dy * dy;
          const w = Math.exp(-colorDist2 * inv2SigmaColor - spaceDist2 * inv2SigmaSpace);
          ar += src[si] * w;
          ag += src[si + 1] * w;
          ab += src[si + 2] * w;
          wSum += w;
        }
      }
      const oi = (y * width + x) * 3;
      out[oi] = ar / Math.max(1e-6, wSum);
      out[oi + 1] = ag / Math.max(1e-6, wSum);
      out[oi + 2] = ab / Math.max(1e-6, wSum);
    }
  }
  return out;
}
