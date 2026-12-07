import { applyPixelPipeline } from '../preset-engine/engine';
import { PresetParameters } from '../types/editor';

export interface PipelineWorkerRequest {
  jobId: number;
  buffer: ArrayBuffer;
  width: number;
  height: number;
  params: PresetParameters;
}

export interface PipelineWorkerResponse {
  jobId: number;
  buffer: ArrayBuffer;
}

self.onmessage = (event: MessageEvent<PipelineWorkerRequest>) => {
  const { jobId, buffer, width, height, params } = event.data;
  const src = new Uint8ClampedArray(buffer);
  const processed = applyPixelPipeline(src, width, height, params);
  const outBuf = new Uint8ClampedArray(processed).buffer;
  (self as unknown as { postMessage: (msg: PipelineWorkerResponse, transfer: Transferable[]) => void }).postMessage(
    { jobId, buffer: outBuf },
    [outBuf]
  );
};
