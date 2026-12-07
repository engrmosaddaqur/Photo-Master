import { loadImageElement } from './samplePhotos';

/**
 * Edge-seeded foreground/background segmentation producing an alpha-cutout PNG data URL.
 * Works 100% offline on high-res photos.
 */
export async function removeBackgroundOffline(
  sourceDataUrl: string,
  tolerance = 36
): Promise<string> {
  const img = await loadImageElement(sourceDataUrl);
  const w = img.naturalWidth || img.width;
  const h = img.naturalHeight || img.height;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Canvas 2D context unavailable');
  ctx.drawImage(img, 0, 0, w, h);

  const imgData = ctx.getImageData(0, 0, w, h);
  const d = imgData.data;

  // Sample average border background color from 4 corners & edges
  const samples: Array<[number, number, number]> = [];
  const step = Math.max(4, Math.floor(Math.min(w, h) / 24));
  for (let x = 0; x < w; x += step) {
    const topIdx = x * 4;
    const botIdx = ((h - 1) * w + x) * 4;
    samples.push([d[topIdx], d[topIdx + 1], d[topIdx + 2]]);
    samples.push([d[botIdx], d[botIdx + 1], d[botIdx + 2]]);
  }
  for (let y = 0; y < h; y += step) {
    const leftIdx = (y * w) * 4;
    const rightIdx = (y * w + (w - 1)) * 4;
    samples.push([d[leftIdx], d[leftIdx + 1], d[leftIdx + 2]]);
    samples.push([d[rightIdx], d[rightIdx + 1], d[rightIdx + 2]]);
  }

  // BFS flood fill from all 4 image edges against nearest border sample color
  const visited = new Uint8Array(w * h);
  const queue = new Int32Array(w * h);
  let head = 0;
  let tail = 0;

  const pushIfBg = (x: number, y: number) => {
    if (x < 0 || x >= w || y < 0 || y >= h) return;
    const p = y * w + x;
    if (visited[p]) return;
    const i = p * 4;
    const r = d[i], g = d[i + 1], b = d[i + 2];

    let minDist = 9999;
    for (let s = 0; s < samples.length; s += 3) {
      const dr = r - samples[s][0];
      const dg = g - samples[s][1];
      const db = b - samples[s][2];
      const dist = Math.sqrt(dr * dr + dg * dg + db * db);
      if (dist < minDist) minDist = dist;
      if (minDist < tolerance) break;
    }

    // Center subject protection bias
    const nx = (x / w) - 0.5;
    const ny = (y / h) - 0.5;
    const centerDist = Math.sqrt(nx * nx + ny * ny);
    const adaptiveTol = centerDist < 0.28 ? tolerance * 0.68 : tolerance * 1.15;

    if (minDist <= adaptiveTol) {
      visited[p] = 1;
      queue[tail++] = p;
    }
  };

  for (let x = 0; x < w; x++) {
    pushIfBg(x, 0);
    pushIfBg(x, h - 1);
  }
  for (let y = 0; y < h; y++) {
    pushIfBg(0, y);
    pushIfBg(w - 1, y);
  }

  while (head < tail) {
    const p = queue[head++];
    const x = p % w;
    const y = (p - x) / w;
    pushIfBg(x + 1, y);
    pushIfBg(x - 1, y);
    pushIfBg(x, y + 1);
    pushIfBg(x, y - 1);
  }

  // Soft edge feathering for natural cutout edges
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const p = y * w + x;
      if (visited[p] === 1) {
        d[p * 4 + 3] = 0;
      } else {
        let bgNeighbors = 0;
        if (x > 0 && visited[p - 1]) bgNeighbors++;
        if (x < w - 1 && visited[p + 1]) bgNeighbors++;
        if (y > 0 && visited[p - w]) bgNeighbors++;
        if (y < h - 1 && visited[p + w]) bgNeighbors++;
        if (bgNeighbors > 0) {
          d[p * 4 + 3] = Math.round(255 * (1 - bgNeighbors * 0.18));
        }
      }
    }
  }

  ctx.putImageData(imgData, 0, 0);
  return canvas.toDataURL('image/png');
}

/**
 * Replaces the background behind a transparent subject or replaces top sky gradient
 */
export async function applyBackgroundBackdrop(
  foregroundDataUrl: string,
  backdropType: 'studio-white' | 'obsidian-dark' | 'sunset-gradient' | 'ocean-slate'
): Promise<string> {
  const img = await loadImageElement(foregroundDataUrl);
  const w = img.naturalWidth || img.width;
  const h = img.naturalHeight || img.height;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable');

  if (backdropType === 'studio-white') {
    const grad = ctx.createRadialGradient(w * 0.5, h * 0.45, w * 0.1, w * 0.5, h * 0.5, w * 0.8);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(1, '#e4e4e7');
    ctx.fillStyle = grad;
  } else if (backdropType === 'obsidian-dark') {
    const grad = ctx.createRadialGradient(w * 0.5, h * 0.4, w * 0.08, w * 0.5, h * 0.5, w * 0.8);
    grad.addColorStop(0, '#27272a');
    grad.addColorStop(1, '#09090b');
    ctx.fillStyle = grad;
  } else if (backdropType === 'sunset-gradient') {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#1e1b4b');
    grad.addColorStop(0.55, '#b45309');
    grad.addColorStop(1, '#fcd34d');
    ctx.fillStyle = grad;
  } else {
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, '#0f172a');
    grad.addColorStop(1, '#164e63');
    ctx.fillStyle = grad;
  }

  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(img, 0, 0, w, h);
  return canvas.toDataURL('image/png');
}

/**
 * Sky replacement in top bright region with natural horizon feathering
 */
export async function replaceSkyOffline(
  sourceDataUrl: string,
  skyPreset: 'golden-sunset' | 'azure-day' | 'dramatic-dusk'
): Promise<string> {
  const img = await loadImageElement(sourceDataUrl);
  const w = img.naturalWidth || img.width;
  const h = img.naturalHeight || img.height;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Canvas 2D context unavailable');
  ctx.drawImage(img, 0, 0, w, h);

  const skyCanvas = document.createElement('canvas');
  skyCanvas.width = w;
  skyCanvas.height = h;
  const sCtx = skyCanvas.getContext('2d');
  if (!sCtx) return sourceDataUrl;

  const grad = sCtx.createLinearGradient(0, 0, 0, h * 0.65);
  if (skyPreset === 'golden-sunset') {
    grad.addColorStop(0, '#1e293b');
    grad.addColorStop(0.45, '#c2410c');
    grad.addColorStop(1, '#fde68a');
  } else if (skyPreset === 'azure-day') {
    grad.addColorStop(0, '#0369a1');
    grad.addColorStop(0.55, '#38bdf8');
    grad.addColorStop(1, '#e0f2fe');
  } else {
    grad.addColorStop(0, '#0f172a');
    grad.addColorStop(0.5, '#4338ca');
    grad.addColorStop(1, '#f472b6');
  }
  sCtx.fillStyle = grad;
  sCtx.fillRect(0, 0, w, h);

  const baseData = ctx.getImageData(0, 0, w, h);
  const skyData = sCtx.getImageData(0, 0, w, h).data;
  const d = baseData.data;

  for (let y = 0; y < Math.floor(h * 0.62); y++) {
    const verticalFalloff = 1 - y / (h * 0.62);
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const lum = (0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]) / 255;
      // Blend sky where pixels are bright or sky-blue
      const isSkyLike = lum > 0.52 || (d[i + 2] > d[i] + 10 && lum > 0.35);
      if (isSkyLike) {
        const blend = Math.min(0.88, (lum - 0.3) * 1.35 * verticalFalloff);
        if (blend > 0) {
          d[i] = Math.round(d[i] * (1 - blend) + skyData[i] * blend);
          d[i + 1] = Math.round(d[i + 1] * (1 - blend) + skyData[i + 1] * blend);
          d[i + 2] = Math.round(d[i + 2] * (1 - blend) + skyData[i + 2] * blend);
        }
      }
    }
  }

  ctx.putImageData(baseData, 0, 0);
  return canvas.toDataURL('image/png');
}

/**
 * Content-aware object removal / healing inpainting inside a normalized rectangle
 */
export async function removeObjectInpaintOffline(
  sourceDataUrl: string,
  normRect: { x: number; y: number; width: number; height: number }
): Promise<string> {
  const img = await loadImageElement(sourceDataUrl);
  const w = img.naturalWidth || img.width;
  const h = img.naturalHeight || img.height;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Canvas 2D context unavailable');
  ctx.drawImage(img, 0, 0, w, h);

  const imgData = ctx.getImageData(0, 0, w, h);
  const d = imgData.data;

  const rx = Math.max(1, Math.round(normRect.x * w));
  const ry = Math.max(1, Math.round(normRect.y * h));
  const rw = Math.max(4, Math.min(w - rx - 1, Math.round(normRect.width * w)));
  const rh = Math.max(4, Math.min(h - ry - 1, Math.round(normRect.height * h)));

  // Iterative boundary-diffusion inpainting (smoothly propagates surrounding texture inward)
  for (let pass = 0; pass < 18; pass++) {
    for (let y = ry; y < ry + rh; y++) {
      for (let x = rx; x < rx + rw; x++) {
        const i = (y * w + x) * 4;
        const left = (y * w + Math.max(0, x - 1)) * 4;
        const right = (y * w + Math.min(w - 1, x + 1)) * 4;
        const up = (Math.max(0, y - 1) * w + x) * 4;
        const down = (Math.min(h - 1, y + 1) * w + x) * 4;
        // Sample also from outside patch edges on early passes
        const extX = x < rx + rw / 2 ? Math.max(0, rx - 2) : Math.min(w - 1, rx + rw + 1);
        const ext = (y * w + extX) * 4;
        const wExt = pass === 0 ? 0.35 : 0.05;
        const wNeigh = (1 - wExt) / 4;

        d[i] = Math.round(
          (d[left] + d[right] + d[up] + d[down]) * wNeigh + d[ext] * wExt
        );
        d[i + 1] = Math.round(
          (d[left + 1] + d[right + 1] + d[up + 1] + d[down + 1]) * wNeigh + d[ext + 1] * wExt
        );
        d[i + 2] = Math.round(
          (d[left + 2] + d[right + 2] + d[up + 2] + d[down + 2]) * wNeigh + d[ext + 2] * wExt
        );
      }
    }
  }

  ctx.putImageData(imgData, 0, 0);
  return canvas.toDataURL('image/png');
}

/**
 * 2x Super-Resolution Upscale with edge-sharpening detail synthesis
 */
export async function upscaleImageOffline(sourceDataUrl: string): Promise<{ dataUrl: string; width: number; height: number }> {
  const img = await loadImageElement(sourceDataUrl);
  const srcW = img.naturalWidth || img.width;
  const srcH = img.naturalHeight || img.height;
  // Cap at 3840px to prevent browser OOM
  const scale = Math.max(srcW, srcH) * 2 > 3840 ? 3840 / Math.max(srcW, srcH) : 2;
  const dstW = Math.round(srcW * scale);
  const dstH = Math.round(srcH * scale);

  const canvas = document.createElement('canvas');
  canvas.width = dstW;
  canvas.height = dstH;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Canvas 2D context unavailable');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, dstW, dstH);

  // Subtle unsharp detail pass
  const imgData = ctx.getImageData(0, 0, dstW, dstH);
  const src = new Uint8ClampedArray(imgData.data);
  const out = imgData.data;
  for (let y = 1; y < dstH - 1; y++) {
    for (let x = 1; x < dstW - 1; x++) {
      const i = (y * dstW + x) * 4;
      for (let c = 0; c < 3; c++) {
        const avg =
          (src[((y - 1) * dstW + x) * 4 + c] +
            src[((y + 1) * dstW + x) * 4 + c] +
            src[(y * dstW + x - 1) * 4 + c] +
            src[(y * dstW + x + 1) * 4 + c]) *
          0.25;
        const val = src[i + c] + (src[i + c] - avg) * 0.42;
        out[i + c] = val < 0 ? 0 : val > 255 ? 255 : Math.round(val);
      }
    }
  }
  ctx.putImageData(imgData, 0, 0);
  return {
    dataUrl: canvas.toDataURL('image/png'),
    width: dstW,
    height: dstH,
  };
}

/**
 * Computes a contiguous tolerance-based flood-fill mask and normalized bounding box
 * Used by both Magic Wand selection and Paint Bucket fill tools.
 */
export function computeFloodFillRegion(
  pixels: Uint8ClampedArray,
  width: number,
  height: number,
  startX: number,
  startY: number,
  tolerance = 32
): {
  mask: Uint8Array;
  pixelCount: number;
  bounds: { x: number; y: number; width: number; height: number };
} {
  const sx = Math.max(0, Math.min(width - 1, Math.floor(startX)));
  const sy = Math.max(0, Math.min(height - 1, Math.floor(startY)));
  const startIdx = (sy * width + sx) * 4;
  const sr = pixels[startIdx];
  const sg = pixels[startIdx + 1];
  const sb = pixels[startIdx + 2];

  const mask = new Uint8Array(width * height);
  const queue = new Int32Array(width * height);
  let head = 0;
  let tail = 0;

  const startPos = sy * width + sx;
  mask[startPos] = 1;
  queue[tail++] = startPos;

  let minX = sx;
  let maxX = sx;
  let minY = sy;
  let maxY = sy;
  let pixelCount = 0;

  const maxDistSq = tolerance * tolerance * 3;

  while (head < tail) {
    const pos = queue[head++];
    pixelCount++;
    const x = pos % width;
    const y = (pos - x) / width;
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;

    const neighbors = [
      x > 0 ? pos - 1 : -1,
      x < width - 1 ? pos + 1 : -1,
      y > 0 ? pos - width : -1,
      y < height - 1 ? pos + width : -1,
    ];

    for (let k = 0; k < 4; k++) {
      const nPos = neighbors[k];
      if (nPos < 0 || mask[nPos]) continue;
      const ni = nPos * 4;
      const dr = pixels[ni] - sr;
      const dg = pixels[ni + 1] - sg;
      const db = pixels[ni + 2] - sb;
      if (dr * dr + dg * dg + db * db <= maxDistSq) {
        mask[nPos] = 1;
        queue[tail++] = nPos;
      }
    }
  }

  return {
    mask,
    pixelCount,
    bounds: {
      x: minX / width,
      y: minY / height,
      width: Math.max(0.02, (maxX - minX + 1) / width),
      height: Math.max(0.02, (maxY - minY + 1) / height),
    },
  };
}

