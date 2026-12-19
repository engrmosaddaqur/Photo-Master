import {
  ArtboardItem,
  BlendIfConfig,
  BlendMode,
  SmartFilterItem,
} from '../types/editor';
import { applySmartFiltersBuffer, blendRgbaBuffersWithBlendIf } from '../services/blendEngine';
import type {
  CompositorWorkerRequest,
  CompositorWorkerResponse,
} from '../workers/compositor.worker';

let compWorker: Worker | null = null;
let compWorkerFailed = false;
let nextCompJobId = 1;

const pendingCompJobs = new Map<
  number,
  {
    resolve: (res: { buffer: Uint8ClampedArray; usedOffscreenCanvas: boolean }) => void;
    reject: () => void;
  }
>();

function getCompositorWorker(): Worker | null {
  if (compWorkerFailed || typeof Worker === 'undefined') return null;
  if (compWorker) return compWorker;
  try {
    compWorker = new Worker(new URL('../workers/compositor.worker.ts', import.meta.url), {
      type: 'module',
    });
    compWorker.onmessage = (event: MessageEvent<CompositorWorkerResponse>) => {
      const entry = pendingCompJobs.get(event.data.jobId);
      if (!entry) return;
      pendingCompJobs.delete(event.data.jobId);
      entry.resolve({
        buffer: new Uint8ClampedArray(event.data.buffer),
        usedOffscreenCanvas: event.data.usedOffscreenCanvas,
      });
    };
    compWorker.onerror = () => {
      compWorkerFailed = true;
      for (const [, e] of pendingCompJobs) e.reject();
      pendingCompJobs.clear();
      compWorker = null;
    };
    return compWorker;
  } catch {
    compWorkerFailed = true;
    return null;
  }
}

export function isOffscreenCompositorSupported(): boolean {
  return typeof OffscreenCanvas !== 'undefined' && typeof Worker !== 'undefined';
}

export async function blendTileInWorkerAsync(
  baseRgba: Uint8ClampedArray,
  topRgba: Uint8ClampedArray,
  width: number,
  height: number,
  blendMode: BlendMode,
  opacity01: number,
  blendIf?: BlendIfConfig
): Promise<{ buffer: Uint8ClampedArray; backend: 'offscreen-worker' | 'cpu' }> {
  const worker = getCompositorWorker();
  if (!worker) {
    return {
      buffer: blendRgbaBuffersWithBlendIf(baseRgba, topRgba, width, height, blendMode, opacity01, blendIf),
      backend: 'cpu',
    };
  }

  const jobId = nextCompJobId++;
  const baseCopy = new Uint8ClampedArray(baseRgba);
  const topCopy = new Uint8ClampedArray(topRgba);

  return new Promise((resolve) => {
    pendingCompJobs.set(jobId, {
      resolve: ({ buffer, usedOffscreenCanvas }) =>
        resolve({ buffer, backend: usedOffscreenCanvas ? 'offscreen-worker' : 'cpu' }),
      reject: () =>
        resolve({
          buffer: blendRgbaBuffersWithBlendIf(baseRgba, topRgba, width, height, blendMode, opacity01, blendIf),
          backend: 'cpu',
        }),
    });
    try {
      const msg: CompositorWorkerRequest = {
        type: 'blend-tile',
        jobId,
        baseBuffer: baseCopy.buffer,
        topBuffer: topCopy.buffer,
        width,
        height,
        blendMode,
        opacity01,
        blendIf,
      };
      worker.postMessage(msg, [baseCopy.buffer, topCopy.buffer]);
    } catch {
      pendingCompJobs.delete(jobId);
      resolve({
        buffer: blendRgbaBuffersWithBlendIf(baseRgba, topRgba, width, height, blendMode, opacity01, blendIf),
        backend: 'cpu',
      });
    }
  });
}

export async function applySmartFiltersInWorkerAsync(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  filters: SmartFilterItem[]
): Promise<{ buffer: Uint8ClampedArray; backend: 'offscreen-worker' | 'cpu' }> {
  const worker = getCompositorWorker();
  if (!worker) {
    return {
      buffer: applySmartFiltersBuffer(rgba, width, height, filters),
      backend: 'cpu',
    };
  }

  const jobId = nextCompJobId++;
  const copy = new Uint8ClampedArray(rgba);
  return new Promise((resolve) => {
    pendingCompJobs.set(jobId, {
      resolve: ({ buffer, usedOffscreenCanvas }) =>
        resolve({ buffer, backend: usedOffscreenCanvas ? 'offscreen-worker' : 'cpu' }),
      reject: () =>
        resolve({
          buffer: applySmartFiltersBuffer(rgba, width, height, filters),
          backend: 'cpu',
        }),
    });
    try {
      const msg: CompositorWorkerRequest = {
        type: 'smart-filters',
        jobId,
        buffer: copy.buffer,
        width,
        height,
        filters,
      };
      worker.postMessage(msg, [copy.buffer]);
    } catch {
      pendingCompJobs.delete(jobId);
      resolve({
        buffer: applySmartFiltersBuffer(rgba, width, height, filters),
        backend: 'cpu',
      });
    }
  });
}

/**
 * Crops a rendered full-document canvas to an individual Artboard region for standalone artboard PNG export.
 */
export function extractArtboardRegionCanvas(
  fullDocCanvas: HTMLCanvasElement,
  artboard: ArtboardItem,
  docWidth: number,
  docHeight: number
): HTMLCanvasElement {
  const scaleX = fullDocCanvas.width / Math.max(1, docWidth);
  const scaleY = fullDocCanvas.height / Math.max(1, docHeight);
  const sx = Math.max(0, Math.round(artboard.x * scaleX));
  const sy = Math.max(0, Math.round(artboard.y * scaleY));
  const sw = Math.max(1, Math.round(artboard.width * scaleX));
  const sh = Math.max(1, Math.round(artboard.height * scaleY));

  const out = document.createElement('canvas');
  out.width = sw;
  out.height = sh;
  const ctx = out.getContext('2d');
  if (ctx) {
    if (artboard.backgroundColor) {
      ctx.fillStyle = artboard.backgroundColor;
      ctx.fillRect(0, 0, sw, sh);
    }
    ctx.drawImage(fullDocCanvas, sx, sy, sw, sh, 0, 0, sw, sh);
  }
  return out;
}

export function cancelCompositorJob(jobId: number): boolean {
  const entry = pendingCompJobs.get(jobId);
  if (!entry) return false;
  pendingCompJobs.delete(jobId);
  entry.reject();
  return true;
}

export function cancelAllCompositorJobs(): number {
  const count = pendingCompJobs.size;
  for (const [, entry] of pendingCompJobs) {
    entry.reject();
  }
  pendingCompJobs.clear();
  return count;
}

export function getCompositorWorkerStats(): {
  active: boolean;
  failed: boolean;
  pendingJobs: number;
  offscreenSupported: boolean;
} {
  return {
    active: Boolean(compWorker),
    failed: compWorkerFailed,
    pendingJobs: pendingCompJobs.size,
    offscreenSupported: isOffscreenCompositorSupported(),
  };
}

export interface TileBlendJob {
  id: string;
  baseRgba: Uint8ClampedArray;
  topRgba: Uint8ClampedArray;
  width: number;
  height: number;
  blendMode: BlendMode;
  opacity01: number;
  blendIf?: BlendIfConfig;
}

/**
 * Composites a batch of visible viewport tiles off the main thread when available,
 * falling back seamlessly to synchronous CPU blending in headless/legacy runtimes.
 */
export async function compositeTileBatchAsync(
  jobs: TileBlendJob[]
): Promise<{
  results: Array<{ id: string; buffer: Uint8ClampedArray; backend: 'offscreen-worker' | 'cpu' }>;
  durationMs: number;
}> {
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const results = await Promise.all(
    jobs.map(async (j) => {
      const res = await blendTileInWorkerAsync(
        j.baseRgba,
        j.topRgba,
        j.width,
        j.height,
        j.blendMode,
        j.opacity01,
        j.blendIf
      );
      return { id: j.id, buffer: res.buffer, backend: res.backend };
    })
  );
  const t1 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  return { results, durationMs: Math.max(0, t1 - t0) };
}

