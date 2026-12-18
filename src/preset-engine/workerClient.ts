import { applyPixelPipeline } from './engine';
import { applyWebGL2MultiPassGrading } from './webglEngine';
import { PresetParameters, ResolutionEnhanceOptions, SelectionRect } from '../types/editor';
import type { PipelineWorkerResponse, WorkerOpRequest } from '../workers/pipeline.worker';
import {
  applyOutputSharpenBuffer,
  applyPoissonSeamlessBlendBuffer,
  computeEdgeAwareQuickSelectionMask,
  computeSelectAndMaskBuffer,
  enhanceResolutionBuffer,
  eraseBackgroundStrokeBuffer,
  removeBackgroundBuffer,
  removeObjectInpaintBuffer,
  replaceSkyBuffer,
  synthesizeColorReplacementBuffer,
  synthesizeHealingLayerBuffer,
  synthesizeMixerBrushBuffer,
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

interface WorkerResult {
  buffer: Uint8ClampedArray;
  extraBuffer?: Uint8ClampedArray;
  width?: number;
  height?: number;
}

const pendingJobs = new Map<
  number,
  {
    resolve: (res: WorkerResult) => void;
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
      const { jobId, buffer, extraBuffer, width, height } = event.data;
      const entry = pendingJobs.get(jobId);
      if (!entry) return;
      pendingJobs.delete(jobId);
      entry.resolve({
        buffer: new Uint8ClampedArray(buffer),
        extraBuffer: extraBuffer ? new Uint8ClampedArray(extraBuffer) : undefined,
        width,
        height,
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
  fallbackSync: () => WorkerResult
): Promise<WorkerResult> {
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

const latestJobByScope = new Map<string, number>();

export function supersedeWorkerScope(scope: string): number {
  const token = (latestJobByScope.get(scope) ?? 0) + 1;
  latestJobByScope.set(scope, token);
  return token;
}

/**
 * Executes applyPixelPipeline on multi-pass WebGL2 GPU when supported, otherwise background Web Worker
 * with cancellation support and transparent synchronous fallback in headless/test environments.
 */
export async function applyPixelPipelineAsync(
  sourceData: Uint8ClampedArray,
  width: number,
  height: number,
  params: PresetParameters,
  cancelSignal?: { cancelled: boolean }
): Promise<Uint8ClampedArray> {
  if (cancelSignal?.cancelled) return sourceData;

  const gpuOut = applyWebGL2MultiPassGrading(sourceData, width, height, params);
  if (gpuOut) {
    return gpuOut;
  }

  const scopeToken = supersedeWorkerScope('pipeline');
  const res = await runWorkerOp(
    (jobId, buffer) => ({ type: 'pipeline', jobId, buffer, width, height, params }),
    sourceData,
    () => {
      if (cancelSignal?.cancelled || latestJobByScope.get('pipeline') !== scopeToken) {
        return { buffer: sourceData };
      }
      return { buffer: applyPixelPipeline(sourceData, width, height, params) };
    }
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

export async function enhanceResolutionAsync(
  src: Uint8ClampedArray,
  srcW: number,
  srcH: number,
  options?: Partial<ResolutionEnhanceOptions>
): Promise<{ data: Uint8ClampedArray; width: number; height: number }> {
  const res = await runWorkerOp(
    (jobId, buffer) => ({ type: 'resolution-enhance', jobId, buffer, width: srcW, height: srcH, options }),
    src,
    () => {
      const r = enhanceResolutionBuffer(src, srcW, srcH, options);
      return { buffer: r.data, width: r.width, height: r.height };
    }
  );
  return {
    data: res.buffer,
    width: res.width ?? srcW,
    height: res.height ?? srcH,
  };
}

export async function removeBackgroundAsync(
  pixels: Uint8ClampedArray,
  width: number,
  height: number,
  tolerance = 36
): Promise<Uint8ClampedArray> {
  const res = await runWorkerOp(
    (jobId, buffer) => ({ type: 'bg-remove', jobId, buffer, width, height, tolerance }),
    pixels,
    () => ({ buffer: removeBackgroundBuffer(pixels, width, height, tolerance) })
  );
  return res.buffer;
}

export async function replaceSkyAsync(
  pixels: Uint8ClampedArray,
  width: number,
  height: number,
  skyPreset: 'golden-sunset' | 'azure-day' | 'dramatic-dusk'
): Promise<Uint8ClampedArray> {
  const res = await runWorkerOp(
    (jobId, buffer) => ({ type: 'sky-replace', jobId, buffer, width, height, skyPreset }),
    pixels,
    () => ({ buffer: replaceSkyBuffer(pixels, width, height, skyPreset) })
  );
  return res.buffer;
}

export async function removeObjectInpaintAsync(
  pixels: Uint8ClampedArray,
  width: number,
  height: number,
  selection: { x: number; y: number; width: number; height: number } | SelectionRect
): Promise<Uint8ClampedArray> {
  const res = await runWorkerOp(
    (jobId, buffer) => ({ type: 'object-inpaint', jobId, buffer, width, height, selection }),
    pixels,
    () => ({ buffer: removeObjectInpaintBuffer(pixels, width, height, selection) })
  );
  return res.buffer;
}

export async function eraseBackgroundStrokeAsync(
  sourcePixels: Uint8ClampedArray,
  width: number,
  height: number,
  points: Array<{ x: number; y: number }>,
  brushSizePx: number,
  tolerance = 32,
  targetRgb?: [number, number, number] | null
): Promise<Uint8ClampedArray> {
  const res = await runWorkerOp(
    (jobId, buffer) => ({
      type: 'background-eraser',
      jobId,
      buffer,
      width,
      height,
      points,
      brushSizePx,
      tolerance,
      targetRgb,
    }),
    sourcePixels,
    () => ({
      buffer: eraseBackgroundStrokeBuffer(
        sourcePixels,
        width,
        height,
        points,
        brushSizePx,
        tolerance,
        targetRgb
      ),
    })
  );
  return res.buffer;
}

export async function synthesizeColorReplacementAsync(
  sourcePixels: Uint8ClampedArray,
  width: number,
  height: number,
  points: Array<{ x: number; y: number }>,
  brushSizePx: number,
  opacity: number,
  replacementRgb: [number, number, number],
  tolerance = 36
): Promise<Uint8ClampedArray> {
  const res = await runWorkerOp(
    (jobId, buffer) => ({
      type: 'color-replacement',
      jobId,
      buffer,
      width,
      height,
      points,
      brushSizePx,
      opacity,
      replacementRgb,
      tolerance,
    }),
    sourcePixels,
    () => ({
      buffer: synthesizeColorReplacementBuffer(
        sourcePixels,
        width,
        height,
        points,
        brushSizePx,
        opacity,
        replacementRgb,
        tolerance
      ),
    })
  );
  return res.buffer;
}

export async function synthesizeMixerBrushAsync(
  sourcePixels: Uint8ClampedArray,
  width: number,
  height: number,
  points: Array<{ x: number; y: number }>,
  brushSizePx: number,
  opacity: number,
  flow: number,
  brushColorRgb: [number, number, number]
): Promise<Uint8ClampedArray> {
  const res = await runWorkerOp(
    (jobId, buffer) => ({
      type: 'mixer-brush',
      jobId,
      buffer,
      width,
      height,
      points,
      brushSizePx,
      opacity,
      flow,
      brushColorRgb,
    }),
    sourcePixels,
    () => ({
      buffer: synthesizeMixerBrushBuffer(
        sourcePixels,
        width,
        height,
        points,
        brushSizePx,
        opacity,
        flow,
        brushColorRgb
      ),
    })
  );
  return res.buffer;
}

export async function applyPoissonHealAsync(
  sourcePixels: Uint8ClampedArray,
  targetPixels: Uint8ClampedArray,
  mask: Uint8Array,
  width: number,
  height: number,
  iterations = 18
): Promise<Uint8ClampedArray> {
  const res = await runWorkerOp(
    (jobId, buffer) => ({
      type: 'poisson-heal',
      jobId,
      buffer,
      targetPixels: new Uint8ClampedArray(targetPixels).buffer,
      mask: new Uint8Array(mask).buffer,
      width,
      height,
      iterations,
    }),
    sourcePixels,
    () => ({
      buffer: applyPoissonSeamlessBlendBuffer(
        sourcePixels,
        targetPixels,
        width,
        height,
        { iterations }
      ),
    })
  );
  return res.buffer;
}

export async function computeQuickSelectAsync(
  pixels: Uint8ClampedArray,
  width: number,
  height: number,
  seedX: number,
  seedY: number,
  tolerance = 32,
  edgeWeight = 0.65
): Promise<Uint8Array> {
  const res = await runWorkerOp(
    (jobId, buffer) => ({
      type: 'quick-select',
      jobId,
      buffer,
      width,
      height,
      seedX,
      seedY,
      tolerance,
      edgeWeight,
    }),
    pixels,
    () => {
      const m = computeEdgeAwareQuickSelectionMask(
        pixels,
        width,
        height,
        seedX,
        seedY,
        tolerance,
        edgeWeight
      );
      return { buffer: new Uint8ClampedArray(m.mask) };
    }
  );
  return new Uint8Array(res.buffer.buffer, res.buffer.byteOffset, res.buffer.byteLength);
}

