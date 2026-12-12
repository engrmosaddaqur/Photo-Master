import { applyPixelPipeline } from './engine';
import { applyWebGL2Grading } from './webglEngine';
import { PresetParameters, SelectionRect } from '../types/editor';
import type { PipelineWorkerResponse, WorkerOpRequest } from '../workers/pipeline.worker';
import {
  applyOutputSharpenBuffer,
  computeSelectAndMaskBuffer,
  synthesizeHealingLayerBuffer,
  synthesizeRetouchLayerBuffer,
  synthesizeSharpenLayerBuffer,
  synthesizeSmudgeLayerBuffer,
} from '../services/pixelTools';
import {
  applyDodgeBurnStrokeBuffer,
  applyLiquifyWarpBuffer,
  LiquifyWarpOp,
} from '../services/photoshopOps';

let workerInstance: Worker | null = null;
let workerFailed = false;
let nextJobId = 1;

const pendingJobs = new Map<
  number,
  {
    resolve: (res: { buffer: Uint8ClampedArray; extraBuffer?: Uint8ClampedArray }) => void;
    reject: (err: unknown) => void;
  }
>();

function getWorker(): Worker | null {
  if (workerFailed || typeof Worker === 'undefined') return null;
  if (workerInstance) return workerInstance;
  try {
    workerInstance = new Worker(new URL('../workers/pipeline.worker.ts', import.meta.url), {
      type: 'module',
    });
    workerInstance.onmessage = (event: MessageEvent<PipelineWorkerResponse>) => {
      const { jobId, buffer, extraBuffer } = event.data;
      const entry = pendingJobs.get(jobId);
      if (!entry) return;
      pendingJobs.delete(jobId);
      entry.resolve({
        buffer: new Uint8ClampedArray(buffer),
        extraBuffer: extraBuffer ? new Uint8ClampedArray(extraBuffer) : undefined,
      });
    };
    workerInstance.onerror = (err) => {
      workerFailed = true;
      for (const [, entry] of pendingJobs) {
        entry.reject(err);
      }
      pendingJobs.clear();
      workerInstance = null;
    };
    return workerInstance;
  } catch {
    workerFailed = true;
    return null;
  }
}

async function runWorkerOp(
  buildPayload: (jobId: number, transferBuf: ArrayBuffer) => WorkerOpRequest,
  sourceData: Uint8ClampedArray,
  fallbackSync: () => { buffer: Uint8ClampedArray; extraBuffer?: Uint8ClampedArray }
): Promise<{ buffer: Uint8ClampedArray; extraBuffer?: Uint8ClampedArray }> {
  const worker = getWorker();
  if (!worker) {
    return fallbackSync();
  }

  const jobId = nextJobId++;
  const copy = new Uint8ClampedArray(sourceData);
  const transferBuf = copy.buffer;

  return new Promise((resolve) => {
    pendingJobs.set(jobId, {
      resolve,
      reject: () => resolve(fallbackSync()),
    });
    try {
      const msg = buildPayload(jobId, transferBuf);
      worker.postMessage(msg, [transferBuf]);
    } catch {
      pendingJobs.delete(jobId);
      resolve(fallbackSync());
    }
  });
}

/**
 * Executes applyPixelPipeline asynchronously on a background Web Worker when supported,
 * seamlessly falling back to synchronous execution in headless/test environments.
 */
export async function applyPixelPipelineAsync(
  sourceData: Uint8ClampedArray,
  width: number,
  height: number,
  params: PresetParameters
): Promise<Uint8ClampedArray> {
  const gpuOut = applyWebGL2Grading(sourceData, width, height, params);
  if (gpuOut) {
    return gpuOut;
  }
  const res = await runWorkerOp(
    (jobId, buffer) => ({ type: 'pipeline', jobId, buffer, width, height, params }),
    sourceData,
    () => ({ buffer: applyPixelPipeline(sourceData, width, height, params) })
  );
  return res.buffer;
}

export async function synthesizeHealingAsync(
  sourcePixels: Uint8ClampedArray,
  width: number,
  height: number,
  points: Array<{ x: number; y: number }>,
  brushSizePx: number,
  opacity: number,
  customSource?: { x: number; y: number } | null
): Promise<Uint8ClampedArray> {
  const res = await runWorkerOp(
    (jobId, buffer) => ({
      type: 'healing',
      jobId,
      buffer,
      width,
      height,
      points,
      brushSizePx,
      opacity,
      customSource,
    }),
    sourcePixels,
    () => ({
      buffer: synthesizeHealingLayerBuffer(
        sourcePixels,
        width,
        height,
        points,
        brushSizePx,
        opacity,
        customSource
      ),
    })
  );
  return res.buffer;
}

export async function synthesizeRetouchAsync(
  sourcePixels: Uint8ClampedArray,
  width: number,
  height: number,
  points: Array<{ x: number; y: number }>,
  brushSizePx: number,
  opacity: number
): Promise<Uint8ClampedArray> {
  const res = await runWorkerOp(
    (jobId, buffer) => ({
      type: 'retouch',
      jobId,
      buffer,
      width,
      height,
      points,
      brushSizePx,
      opacity,
    }),
    sourcePixels,
    () => ({
      buffer: synthesizeRetouchLayerBuffer(sourcePixels, width, height, points, brushSizePx, opacity),
    })
  );
  return res.buffer;
}

export async function synthesizeSharpenAsync(
  sourcePixels: Uint8ClampedArray,
  width: number,
  height: number,
  points: Array<{ x: number; y: number }>,
  brushSizePx: number,
  opacity: number
): Promise<Uint8ClampedArray> {
  const res = await runWorkerOp(
    (jobId, buffer) => ({
      type: 'sharpen',
      jobId,
      buffer,
      width,
      height,
      points,
      brushSizePx,
      opacity,
    }),
    sourcePixels,
    () => ({
      buffer: synthesizeSharpenLayerBuffer(sourcePixels, width, height, points, brushSizePx, opacity),
    })
  );
  return res.buffer;
}

export async function synthesizeSmudgeAsync(
  sourcePixels: Uint8ClampedArray,
  width: number,
  height: number,
  points: Array<{ x: number; y: number }>,
  brushSizePx: number,
  opacity: number
): Promise<Uint8ClampedArray> {
  const res = await runWorkerOp(
    (jobId, buffer) => ({
      type: 'smudge',
      jobId,
      buffer,
      width,
      height,
      points,
      brushSizePx,
      opacity,
    }),
    sourcePixels,
    () => ({
      buffer: synthesizeSmudgeLayerBuffer(sourcePixels, width, height, points, brushSizePx, opacity),
    })
  );
  return res.buffer;
}

export async function applyDodgeBurnAsync(
  sourcePixels: Uint8ClampedArray,
  width: number,
  height: number,
  points: Array<{ x: number; y: number }>,
  brushSizePx: number,
  opacity: number,
  mode: 'dodge' | 'burn' | 'sponge'
): Promise<Uint8ClampedArray> {
  const res = await runWorkerOp(
    (jobId, buffer) => ({
      type: 'dodge-burn',
      jobId,
      buffer,
      width,
      height,
      points,
      brushSizePx,
      opacity,
      mode,
    }),
    sourcePixels,
    () => ({
      buffer: applyDodgeBurnStrokeBuffer(sourcePixels, width, height, points, brushSizePx, opacity, mode),
    })
  );
  return res.buffer;
}

export async function applyLiquifyWarpAsync(
  sourcePixels: Uint8ClampedArray,
  width: number,
  height: number,
  ops: LiquifyWarpOp[]
): Promise<Uint8ClampedArray> {
  const res = await runWorkerOp(
    (jobId, buffer) => ({ type: 'liquify', jobId, buffer, width, height, ops }),
    sourcePixels,
    () => ({ buffer: applyLiquifyWarpBuffer(sourcePixels, width, height, ops) })
  );
  return res.buffer;
}

export async function computeSelectAndMaskAsync(
  pixels: Uint8ClampedArray,
  width: number,
  height: number,
  selection: SelectionRect,
  opts: {
    edgeRadius: number;
    smooth: number;
    feather: number;
    contrast: number;
    shiftEdge: number;
    invert?: boolean;
    hairEdgeBoost?: number;
    decontaminateColors?: boolean;
  }
): Promise<{ alphaBuffer: Uint8ClampedArray; rgbaOverlay: Uint8ClampedArray }> {
  const res = await runWorkerOp(
    (jobId, buffer) => ({ type: 'select-and-mask', jobId, buffer, width, height, selection, opts }),
    pixels,
    () => {
      const r = computeSelectAndMaskBuffer(pixels, width, height, selection, opts);
      return { buffer: r.rgbaOverlay, extraBuffer: r.alphaBuffer };
    }
  );
  return {
    rgbaOverlay: res.buffer,
    alphaBuffer: res.extraBuffer ?? new Uint8ClampedArray(width * height),
  };
}

export async function applyOutputSharpenAsync(
  pixels: Uint8ClampedArray,
  width: number,
  height: number,
  amount = 0.28
): Promise<Uint8ClampedArray> {
  const res = await runWorkerOp(
    (jobId, buffer) => ({ type: 'output-sharpen', jobId, buffer, width, height, amount }),
    pixels,
    () => ({ buffer: applyOutputSharpenBuffer(pixels, width, height, amount) })
  );
  return res.buffer;
}
