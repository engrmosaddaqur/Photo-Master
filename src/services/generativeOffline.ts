import { SelectionRect } from '../types/editor';
import { removeObjectInpaintBuffer } from './pixelTools';

function clampByte(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : Math.round(v);
}

function hash2d(x: number, y: number, seed: number): number {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) * 1274126177;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

/**
 * Computes a refined foreground subject bounding box inside a user-dragged box
 * by measuring Euclidean RGB distance from the box border's average background color.
 */
export function applySmartObjectBoxSelect(
  src: Uint8ClampedArray,
  width: number,
  height: number,
  box: { x: number; y: number; width: number; height: number }
): SelectionRect {
  const bx0 = Math.max(0, Math.min(width - 2, Math.floor(box.x * width)));
  const by0 = Math.max(0, Math.min(height - 2, Math.floor(box.y * height)));
  const bx1 = Math.max(bx0 + 1, Math.min(width - 1, Math.ceil((box.x + box.width) * width)));
  const by1 = Math.max(by0 + 1, Math.min(height - 1, Math.ceil((box.y + box.height) * height)));

  let bgR = 0;
  let bgG = 0;
  let bgB = 0;
  let bgCount = 0;

  const sampleBorder = (px: number, py: number) => {
    const idx = (py * width + px) * 4;
    bgR += src[idx];
    bgG += src[idx + 1];
    bgB += src[idx + 2];
    bgCount++;
  };

  for (let x = bx0; x <= bx1; x += 2) {
    sampleBorder(x, by0);
    sampleBorder(x, by1);
  }
  for (let y = by0; y <= by1; y += 2) {
    sampleBorder(bx0, y);
    sampleBorder(bx1, y);
  }
  if (bgCount === 0) {
    return { x: box.x, y: box.y, width: box.width, height: box.height, shape: 'rect' };
  }
  bgR /= bgCount;
  bgG /= bgCount;
  bgB /= bgCount;

  // Measure adaptive threshold based on mean distance inside box
  let sumDist = 0;
  let cnt = 0;
  const step = Math.max(1, Math.floor(Math.min(bx1 - bx0, by1 - by0) / 48));
  for (let y = by0; y <= by1; y += step) {
    for (let x = bx0; x <= bx1; x += step) {
      const idx = (y * width + x) * 4;
      const d = Math.hypot(src[idx] - bgR, src[idx + 1] - bgG, src[idx + 2] - bgB);
      sumDist += d;
      cnt++;
    }
  }
  const threshold = Math.max(22, (cnt > 0 ? sumDist / cnt : 30) * 0.95);

  let minX = bx1;
  let minY = by1;
  let maxX = bx0;
  let maxY = by0;
  let hits = 0;

  for (let y = by0; y <= by1; y += step) {
    for (let x = bx0; x <= bx1; x += step) {
      const idx = (y * width + x) * 4;
      const d = Math.hypot(src[idx] - bgR, src[idx + 1] - bgG, src[idx + 2] - bgB);
      if (d >= threshold) {
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
        hits++;
      }
    }
  }

  if (hits < 4 || maxX - minX < 4 || maxY - minY < 4) {
    return {
      x: Math.max(0, Math.min(0.95, box.x)),
      y: Math.max(0, Math.min(0.95, box.y)),
      width: Math.max(0.05, Math.min(1 - box.x, box.width)),
      height: Math.max(0.05, Math.min(1 - box.y, box.height)),
      shape: 'ellipse',
    };
  }

  const pad = Math.max(2, step * 1.5);
  const rx0 = Math.max(0, minX - pad) / width;
  const ry0 = Math.max(0, minY - pad) / height;
  const rx1 = Math.min(width, maxX + pad) / width;
  const ry1 = Math.min(height, maxY + pad) / height;

  return {
    x: rx0,
    y: ry0,
    width: Math.max(0.04, rx1 - rx0),
    height: Math.max(0.04, ry1 - ry0),
    shape: 'ellipse',
  };
}

/**
 * 100% local/offline smart Generative Fill guided by user prompt keywords.
 * Zero external network requests or API keys required.
 */
export function applyOfflineGenerativeFill(
  src: Uint8ClampedArray,
  width: number,
  height: number,
  region: SelectionRect,
  prompt: string
): Uint8ClampedArray {
  const lower = prompt.trim().toLowerCase();

  // Base content-aware removal / reconstruction
  const out = removeObjectInpaintBuffer(src, width, height, region);

  const x0 = Math.max(0, Math.floor(region.x * width));
  const y0 = Math.max(0, Math.floor(region.y * height));
  const x1 = Math.min(width - 1, Math.ceil((region.x + region.width) * width));
  const y1 = Math.min(height - 1, Math.ceil((region.y + region.height) * height));
  const rw = Math.max(1, x1 - x0);
  const rh = Math.max(1, y1 - y0);
  const cx = x0 + rw * 0.5;
  const cy = y0 + rh * 0.5;

  const isSky = /sky|cloud|blue|sunset|dawn|horizon|ocean|sea/.test(lower);
  const isWarmLight = /sun|warm|glow|light|golden|flare|bright/.test(lower);
  const isDarkMood = /dark|shadow|night|mood|vignette|black|noir/.test(lower);
  const isBlur = /blur|bokeh|soft|smooth|dream|depth/.test(lower);
  const isTexture = /grain|grass|sand|texture|film|backdrop|studio/.test(lower);
  const isSunset = /sunset|orange|pink|amber|golden/.test(lower);

  const maskWeight = (px: number, py: number): number => {
    const nx = (px - cx) / Math.max(1, rw * 0.5);
    const ny = (py - cy) / Math.max(1, rh * 0.5);
    if (region.shape === 'ellipse') {
      const dist = Math.hypot(nx, ny);
      if (dist > 1) return 0;
      return dist > 0.72 ? (1 - dist) / 0.28 : 1;
    }
    const edgeDist = Math.min(px - x0, x1 - px, py - y0, y1 - py);
    const feather = Math.max(4, Math.min(rw, rh) * 0.12);
    return Math.max(0, Math.min(1, edgeDist / feather));
  };

  if (isSky) {
    for (let y = y0; y <= y1; y++) {
      const t = (y - y0) / rh;
      const topR = isSunset ? 236 : 96;
      const topG = isSunset ? 128 : 162;
      const topB = isSunset ? 92 : 228;
      const botR = isSunset ? 250 : 210;
      const botG = isSunset ? 202 : 228;
      const botB = isSunset ? 156 : 244;
      for (let x = x0; x <= x1; x++) {
        const w = maskWeight(x, y) * 0.65;
        if (w <= 0) continue;
        const cloud = (Math.sin(x * 0.045 + y * 0.02) * 0.5 + Math.cos(x * 0.02 - y * 0.05) * 0.5) * 18;
        const idx = (y * width + x) * 4;
        const tr = clampByte(topR + (botR - topR) * t + cloud);
        const tg = clampByte(topG + (botG - topG) * t + cloud * 0.9);
        const tb = clampByte(topB + (botB - topB) * t + cloud * 0.6);
        out[idx] = clampByte(out[idx] * (1 - w) + tr * w);
        out[idx + 1] = clampByte(out[idx + 1] * (1 - w) + tg * w);
        out[idx + 2] = clampByte(out[idx + 2] * (1 - w) + tb * w);
      }
    }
  } else if (isWarmLight) {
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const nx = (x - cx) / Math.max(1, rw * 0.55);
        const ny = (y - cy) / Math.max(1, rh * 0.55);
        const radial = Math.max(0, 1 - Math.hypot(nx, ny));
        const w = maskWeight(x, y) * radial * radial * 0.72;
        if (w <= 0) continue;
        const idx = (y * width + x) * 4;
        out[idx] = clampByte(out[idx] + 74 * w);
        out[idx + 1] = clampByte(out[idx + 1] + 52 * w);
        out[idx + 2] = clampByte(out[idx + 2] + 18 * w);
      }
    }
  } else if (isDarkMood) {
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const w = maskWeight(x, y) * 0.55;
        if (w <= 0) continue;
        const idx = (y * width + x) * 4;
        out[idx] = clampByte(out[idx] * (1 - w * 0.75));
        out[idx + 1] = clampByte(out[idx + 1] * (1 - w * 0.72));
        out[idx + 2] = clampByte(out[idx + 2] * (1 - w * 0.65));
      }
    }
  } else if (isBlur) {
    const rad = Math.max(2, Math.min(8, Math.round(Math.min(rw, rh) * 0.04)));
    const copy = new Uint8ClampedArray(src);
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const w = maskWeight(x, y);
        if (w <= 0) continue;
        let sr = 0;
        let sg = 0;
        let sb = 0;
        let sc = 0;
        for (let dy = -rad; dy <= rad; dy += 2) {
          const sy = Math.max(0, Math.min(height - 1, y + dy));
          for (let dx = -rad; dx <= rad; dx += 2) {
            const sx = Math.max(0, Math.min(width - 1, x + dx));
            const sIdx = (sy * width + sx) * 4;
            sr += copy[sIdx];
            sg += copy[sIdx + 1];
            sb += copy[sIdx + 2];
            sc++;
          }
        }
        const idx = (y * width + x) * 4;
        out[idx] = clampByte(src[idx] * (1 - w) + (sr / sc) * w);
        out[idx + 1] = clampByte(src[idx + 1] * (1 - w) + (sg / sc) * w);
        out[idx + 2] = clampByte(src[idx + 2] * (1 - w) + (sb / sc) * w);
      }
    }
  } else if (isTexture) {
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const w = maskWeight(x, y);
        if (w <= 0) continue;
        const n = (hash2d(x, y, 42) - 0.5) * 26;
        const idx = (y * width + x) * 4;
        out[idx] = clampByte(out[idx] + n * w);
        out[idx + 1] = clampByte(out[idx + 1] + n * w);
        out[idx + 2] = clampByte(out[idx + 2] + n * w);
      }
    }
  }

  return out;
}

/**
 * Expands canvas outward on all sides by mirroring & softly feathering edge textures
 * (100% offline Generative Expand equivalent).
 */
export function expandCanvasContentAware(
  src: Uint8ClampedArray,
  width: number,
  height: number,
  padX: number,
  padY: number
): { width: number; height: number; pixels: Uint8ClampedArray } {
  const px = Math.max(0, Math.round(padX));
  const py = Math.max(0, Math.round(padY));
  const outW = width + px * 2;
  const outH = height + py * 2;
  const out = new Uint8ClampedArray(outW * outH * 4);

  const mirrorCoord = (c: number, max: number): number => {
    if (c < 0) return Math.min(max - 1, -c - 1);
    if (c >= max) return Math.max(0, max - 1 - (c - max));
    return c;
  };

  for (let y = 0; y < outH; y++) {
    const syRaw = y - py;
    const isOuterY = syRaw < 0 || syRaw >= height;
    const sy = mirrorCoord(syRaw, height);
    for (let x = 0; x < outW; x++) {
      const sxRaw = x - px;
      const isOuterX = sxRaw < 0 || sxRaw >= width;
      const sx = mirrorCoord(sxRaw, width);
      const dstIdx = (y * outW + x) * 4;
      const srcIdx = (sy * width + sx) * 4;

      if (!isOuterX && !isOuterY) {
        out[dstIdx] = src[srcIdx];
        out[dstIdx + 1] = src[srcIdx + 1];
        out[dstIdx + 2] = src[srcIdx + 2];
        out[dstIdx + 3] = src[srcIdx + 3];
      } else {
        // Gentle average blur sample for seamless mirrored extension
        const rad = 2;
        let sr = 0;
        let sg = 0;
        let sb = 0;
        let cnt = 0;
        for (let dy = -rad; dy <= rad; dy += 2) {
          const my = Math.max(0, Math.min(height - 1, sy + dy));
          for (let dx = -rad; dx <= rad; dx += 2) {
            const mx = Math.max(0, Math.min(width - 1, sx + dx));
            const mi = (my * width + mx) * 4;
            sr += src[mi];
            sg += src[mi + 1];
            sb += src[mi + 2];
            cnt++;
          }
        }
        out[dstIdx] = clampByte(sr / cnt);
        out[dstIdx + 1] = clampByte(sg / cnt);
        out[dstIdx + 2] = clampByte(sb / cnt);
        out[dstIdx + 3] = 255;
      }
    }
  }

  return { width: outW, height: outH, pixels: out };
}

/**
 * Applies Unsharp Mask / Smart Sharpen, Noise Reduction, and/or Film Grain (Add Noise)
 * directly to an RGBA buffer.
 */
export function applyNoiseAndSharpenBuffer(
  src: Uint8ClampedArray,
  width: number,
  height: number,
  opts: {
    amount: number; // 0..200 (%)
    radius: number; // 1..5 px
    threshold: number; // 0..40
    noise: number; // 0..40
    denoise: number; // 0..100
    monochrome?: boolean;
  }
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(src.length);
  const rad = Math.max(1, Math.min(4, Math.round(opts.radius || 1)));
  const sharpAmt = Math.max(0, Math.min(2, opts.amount / 100));
  const denoiseMix = Math.max(0, Math.min(1, opts.denoise / 100));
  const noiseAmp = Math.max(0, Math.min(40, opts.noise)) * 1.6;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4;
      const r0 = src[idx];
      const g0 = src[idx + 1];
      const b0 = src[idx + 2];

      let r = r0;
      let g = g0;
      let b = b0;

      if (sharpAmt > 0 || denoiseMix > 0) {
        let sr = 0;
        let sg = 0;
        let sb = 0;
        let cnt = 0;
        for (let dy = -rad; dy <= rad; dy++) {
          const sy = Math.max(0, Math.min(height - 1, y + dy));
          for (let dx = -rad; dx <= rad; dx++) {
            const sx = Math.max(0, Math.min(width - 1, x + dx));
            const si = (sy * width + sx) * 4;
            sr += src[si];
            sg += src[si + 1];
            sb += src[si + 2];
            cnt++;
          }
        }
        const br = sr / cnt;
        const bg = sg / cnt;
        const bb = sb / cnt;

        if (denoiseMix > 0) {
          r = r * (1 - denoiseMix * 0.6) + br * (denoiseMix * 0.6);
          g = g * (1 - denoiseMix * 0.6) + bg * (denoiseMix * 0.6);
          b = b * (1 - denoiseMix * 0.6) + bb * (denoiseMix * 0.6);
        }

        if (sharpAmt > 0) {
          const dr = r0 - br;
          const dg = g0 - bg;
          const db = b0 - bb;
          if (Math.abs(dr) + Math.abs(dg) + Math.abs(db) >= opts.threshold * 3) {
            r += dr * sharpAmt;
            g += dg * sharpAmt;
            b += db * sharpAmt;
          }
        }
      }

      if (noiseAmp > 0) {
        if (opts.monochrome !== false) {
          const n = (hash2d(x, y, 91) - 0.5) * noiseAmp;
          r += n;
          g += n;
          b += n;
        } else {
          r += (hash2d(x, y, 17) - 0.5) * noiseAmp;
          g += (hash2d(x, y, 31) - 0.5) * noiseAmp;
          b += (hash2d(x, y, 59) - 0.5) * noiseAmp;
        }
      }

      out[idx] = clampByte(r);
      out[idx + 1] = clampByte(g);
      out[idx + 2] = clampByte(b);
      out[idx + 3] = src[idx + 3];
    }
  }
  return out;
}
