import { applyPixelPipeline } from './engine';
import { PresetParameters } from '../types/editor';
import type { PipelineWorkerResponse } from '../workers/pipeline.worker';

let workerInstance: Worker | null = null;
let workerFailed = false;
let nextJobId = 1;

const pendingJobs = new Map<
  number,
  { resolve: (data: Uint8ClampedArray) => void; reject: (err: unknown) => void }
>();

function getWorker(): Worker | null {
  if (workerFailed || typeof Worker === 'undefined') return null;
  if (workerInstance) return workerInstance;
  try {
    workerInstance = new Worker(new URL('../workers/pipeline.worker.ts', import.meta.url), {
      type: 'module',
    });
    workerInstance.onmessage = (event: MessageEvent<PipelineWorkerResponse>) => {
      const { jobId, buffer } = event.data;
      const entry = pendingJobs.get(jobId);
      if (!entry) return;
      pendingJobs.delete(jobId);
      entry.resolve(new Uint8ClampedArray(buffer));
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
  const worker = getWorker();
  if (!worker) {
    return applyPixelPipeline(sourceData, width, height, params);
  }

  const jobId = nextJobId++;
  const copy = new Uint8ClampedArray(sourceData);
  const transferBuf = copy.buffer;

  return new Promise<Uint8ClampedArray>((resolve) => {
    pendingJobs.set(jobId, {
      resolve,
      reject: () => resolve(applyPixelPipeline(sourceData, width, height, params)),
    });
    try {
      worker.postMessage({ jobId, buffer: transferBuf, width, height, params }, [transferBuf]);
    } catch {
      pendingJobs.delete(jobId);
      resolve(applyPixelPipeline(sourceData, width, height, params));
    }
  });
}
