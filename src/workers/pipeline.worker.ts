import { applyPixelPipeline } from '../preset-engine/engine';
import { PresetParameters, SelectionRect } from '../types/editor';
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

export type WorkerOpRequest =
  | {
      type?: 'pipeline';
      jobId: number;
      buffer: ArrayBuffer;
      width: number;
      height: number;
      params: PresetParameters;
    }
  | {
      type: 'healing';
      jobId: number;
      buffer: ArrayBuffer;
      width: number;
      height: number;
      points: Array<{ x: number; y: number }>;
      brushSizePx: number;
      opacity: number;
      customSource?: { x: number; y: number } | null;
    }
  | {
      type: 'retouch';
      jobId: number;
      buffer: ArrayBuffer;
      width: number;
      height: number;
      points: Array<{ x: number; y: number }>;
      brushSizePx: number;
      opacity: number;
    }
  | {
      type: 'sharpen';
      jobId: number;
      buffer: ArrayBuffer;
      width: number;
      height: number;
      points: Array<{ x: number; y: number }>;
      brushSizePx: number;
      opacity: number;
    }
  | {
      type: 'smudge';
      jobId: number;
      buffer: ArrayBuffer;
      width: number;
      height: number;
      points: Array<{ x: number; y: number }>;
      brushSizePx: number;
      opacity: number;
    }
  | {
      type: 'dodge-burn';
      jobId: number;
      buffer: ArrayBuffer;
      width: number;
      height: number;
      points: Array<{ x: number; y: number }>;
      brushSizePx: number;
      opacity: number;
      mode: 'dodge' | 'burn' | 'sponge';
    }
  | {
      type: 'liquify';
      jobId: number;
      buffer: ArrayBuffer;
      width: number;
      height: number;
      ops: LiquifyWarpOp[];
    }
  | {
      type: 'select-and-mask';
      jobId: number;
      buffer: ArrayBuffer;
      width: number;
      height: number;
      selection: SelectionRect;
      opts: {
        edgeRadius: number;
        smooth: number;
        feather: number;
        contrast: number;
        shiftEdge: number;
        invert?: boolean;
        hairEdgeBoost?: number;
        decontaminateColors?: boolean;
      };
    }
  | {
      type: 'output-sharpen';
      jobId: number;
      buffer: ArrayBuffer;
      width: number;
      height: number;
      amount?: number;
    };

export interface PipelineWorkerResponse {
  jobId: number;
  buffer: ArrayBuffer;
  extraBuffer?: ArrayBuffer;
}

self.onmessage = (event: MessageEvent<WorkerOpRequest>) => {
  const req = event.data;
  const src = new Uint8ClampedArray(req.buffer);

  if (req.type === 'healing') {
    const processed = synthesizeHealingLayerBuffer(
      src,
      req.width,
      req.height,
      req.points,
      req.brushSizePx,
      req.opacity,
      req.customSource
    );
    const outBuf = new Uint8ClampedArray(processed).buffer;
    (self as unknown as { postMessage: (msg: PipelineWorkerResponse, transfer: Transferable[]) => void }).postMessage(
      { jobId: req.jobId, buffer: outBuf },
      [outBuf]
    );
    return;
  }

  if (req.type === 'retouch') {
    const processed = synthesizeRetouchLayerBuffer(
      src,
      req.width,
      req.height,
      req.points,
      req.brushSizePx,
      req.opacity
    );
    const outBuf = new Uint8ClampedArray(processed).buffer;
    (self as unknown as { postMessage: (msg: PipelineWorkerResponse, transfer: Transferable[]) => void }).postMessage(
      { jobId: req.jobId, buffer: outBuf },
      [outBuf]
    );
    return;
  }

  if (req.type === 'sharpen') {
    const processed = synthesizeSharpenLayerBuffer(
      src,
      req.width,
      req.height,
      req.points,
      req.brushSizePx,
      req.opacity
    );
    const outBuf = new Uint8ClampedArray(processed).buffer;
    (self as unknown as { postMessage: (msg: PipelineWorkerResponse, transfer: Transferable[]) => void }).postMessage(
      { jobId: req.jobId, buffer: outBuf },
      [outBuf]
    );
    return;
  }

  if (req.type === 'smudge') {
    const processed = synthesizeSmudgeLayerBuffer(
      src,
      req.width,
      req.height,
      req.points,
      req.brushSizePx,
      req.opacity
    );
    const outBuf = new Uint8ClampedArray(processed).buffer;
    (self as unknown as { postMessage: (msg: PipelineWorkerResponse, transfer: Transferable[]) => void }).postMessage(
      { jobId: req.jobId, buffer: outBuf },
      [outBuf]
    );
    return;
  }

  if (req.type === 'dodge-burn') {
    const processed = applyDodgeBurnStrokeBuffer(
      src,
      req.width,
      req.height,
      req.points,
      req.brushSizePx,
      req.opacity,
      req.mode
    );
    const outBuf = new Uint8ClampedArray(processed).buffer;
    (self as unknown as { postMessage: (msg: PipelineWorkerResponse, transfer: Transferable[]) => void }).postMessage(
      { jobId: req.jobId, buffer: outBuf },
      [outBuf]
    );
    return;
  }

  if (req.type === 'liquify') {
    const processed = applyLiquifyWarpBuffer(src, req.width, req.height, req.ops);
    const outBuf = new Uint8ClampedArray(processed).buffer;
    (self as unknown as { postMessage: (msg: PipelineWorkerResponse, transfer: Transferable[]) => void }).postMessage(
      { jobId: req.jobId, buffer: outBuf },
      [outBuf]
    );
    return;
  }

  if (req.type === 'select-and-mask') {
    const { alphaBuffer, rgbaOverlay } = computeSelectAndMaskBuffer(
      src,
      req.width,
      req.height,
      req.selection,
      req.opts
    );
    const alphaBuf = new Uint8ClampedArray(alphaBuffer).buffer;
    const rgbaBuf = new Uint8ClampedArray(rgbaOverlay).buffer;
    (self as unknown as { postMessage: (msg: PipelineWorkerResponse, transfer: Transferable[]) => void }).postMessage(
      { jobId: req.jobId, buffer: rgbaBuf, extraBuffer: alphaBuf },
      [rgbaBuf, alphaBuf]
    );
    return;
  }

  if (req.type === 'output-sharpen') {
    const processed = applyOutputSharpenBuffer(src, req.width, req.height, req.amount);
    const outBuf = new Uint8ClampedArray(processed).buffer;
    (self as unknown as { postMessage: (msg: PipelineWorkerResponse, transfer: Transferable[]) => void }).postMessage(
      { jobId: req.jobId, buffer: outBuf },
      [outBuf]
    );
    return;
  }

  const processed = applyPixelPipeline(src, req.width, req.height, req.params);
  const outBuf = new Uint8ClampedArray(processed).buffer;
  (self as unknown as { postMessage: (msg: PipelineWorkerResponse, transfer: Transferable[]) => void }).postMessage(
    { jobId: req.jobId, buffer: outBuf },
    [outBuf]
  );
};
