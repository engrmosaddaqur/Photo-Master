import { applyPixelPipeline } from '../preset-engine/engine';
import { PresetParameters, ResolutionEnhanceOptions, SelectionRect } from '../types/editor';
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
    }
  | {
      type: 'resolution-enhance';
      jobId: number;
      buffer: ArrayBuffer;
      width: number;
      height: number;
      options?: Partial<ResolutionEnhanceOptions>;
    }
  | {
      type: 'bg-remove';
      jobId: number;
      buffer: ArrayBuffer;
      width: number;
      height: number;
      tolerance?: number;
    }
  | {
      type: 'sky-replace';
      jobId: number;
      buffer: ArrayBuffer;
      width: number;
      height: number;
      skyPreset: 'golden-sunset' | 'azure-day' | 'dramatic-dusk';
    }
  | {
      type: 'object-inpaint';
      jobId: number;
      buffer: ArrayBuffer;
      width: number;
      height: number;
      selection: { x: number; y: number; width: number; height: number } | SelectionRect;
    }
  | {
      type: 'background-eraser';
      jobId: number;
      buffer: ArrayBuffer;
      width: number;
      height: number;
      points: Array<{ x: number; y: number }>;
      brushSizePx: number;
      tolerance: number;
      targetRgb?: [number, number, number] | null;
    }
  | {
      type: 'color-replacement';
      jobId: number;
      buffer: ArrayBuffer;
      width: number;
      height: number;
      points: Array<{ x: number; y: number }>;
      brushSizePx: number;
      opacity: number;
      replacementRgb: [number, number, number];
      tolerance: number;
    }
  | {
      type: 'mixer-brush';
      jobId: number;
      buffer: ArrayBuffer;
      width: number;
      height: number;
      points: Array<{ x: number; y: number }>;
      brushSizePx: number;
      opacity: number;
      flow: number;
      brushColorRgb: [number, number, number];
    }
  | {
      type: 'poisson-heal';
      jobId: number;
      buffer: ArrayBuffer;
      targetPixels: ArrayBuffer;
      mask: ArrayBuffer;
      width: number;
      height: number;
      iterations?: number;
    }
  | {
      type: 'quick-select';
      jobId: number;
      buffer: ArrayBuffer;
      width: number;
      height: number;
      seedX: number;
      seedY: number;
      tolerance?: number;
      edgeWeight?: number;
    };

export interface PipelineWorkerResponse {
  jobId: number;
  buffer: ArrayBuffer;
  extraBuffer?: ArrayBuffer;
  width?: number;
  height?: number;
}

const postWorkerResponse = (msg: PipelineWorkerResponse, transfer: Transferable[]) => {
  (self as unknown as { postMessage: (msg: PipelineWorkerResponse, transfer: Transferable[]) => void }).postMessage(
    msg,
    transfer
  );
};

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
    postWorkerResponse({ jobId: req.jobId, buffer: outBuf }, [outBuf]);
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
    postWorkerResponse({ jobId: req.jobId, buffer: outBuf }, [outBuf]);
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
    postWorkerResponse({ jobId: req.jobId, buffer: outBuf }, [outBuf]);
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
    postWorkerResponse({ jobId: req.jobId, buffer: outBuf }, [outBuf]);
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
    postWorkerResponse({ jobId: req.jobId, buffer: outBuf }, [outBuf]);
    return;
  }

  if (req.type === 'liquify') {
    const processed = applyLiquifyWarpBuffer(src, req.width, req.height, req.ops);
    const outBuf = new Uint8ClampedArray(processed).buffer;
    postWorkerResponse({ jobId: req.jobId, buffer: outBuf }, [outBuf]);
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
    postWorkerResponse({ jobId: req.jobId, buffer: rgbaBuf, extraBuffer: alphaBuf }, [rgbaBuf, alphaBuf]);
    return;
  }

  if (req.type === 'output-sharpen') {
    const processed = applyOutputSharpenBuffer(src, req.width, req.height, req.amount);
    const outBuf = new Uint8ClampedArray(processed).buffer;
    postWorkerResponse({ jobId: req.jobId, buffer: outBuf }, [outBuf]);
    return;
  }

  if (req.type === 'resolution-enhance') {
    const res = enhanceResolutionBuffer(src, req.width, req.height, req.options);
    const outBuf = new Uint8ClampedArray(res.data).buffer;
    postWorkerResponse({ jobId: req.jobId, buffer: outBuf, width: res.width, height: res.height }, [outBuf]);
    return;
  }

  if (req.type === 'bg-remove') {
    const processed = removeBackgroundBuffer(src, req.width, req.height, req.tolerance);
    const outBuf = new Uint8ClampedArray(processed).buffer;
    postWorkerResponse({ jobId: req.jobId, buffer: outBuf }, [outBuf]);
    return;
  }

  if (req.type === 'sky-replace') {
    const processed = replaceSkyBuffer(src, req.width, req.height, req.skyPreset);
    const outBuf = new Uint8ClampedArray(processed).buffer;
    postWorkerResponse({ jobId: req.jobId, buffer: outBuf }, [outBuf]);
    return;
  }

  if (req.type === 'object-inpaint') {
    const processed = removeObjectInpaintBuffer(src, req.width, req.height, req.selection);
    const outBuf = new Uint8ClampedArray(processed).buffer;
    postWorkerResponse({ jobId: req.jobId, buffer: outBuf }, [outBuf]);
    return;
  }

  if (req.type === 'background-eraser') {
    const processed = eraseBackgroundStrokeBuffer(
      src,
      req.width,
      req.height,
      req.points,
      req.brushSizePx,
      req.tolerance,
      req.targetRgb
    );
    const outBuf = new Uint8ClampedArray(processed).buffer;
    postWorkerResponse({ jobId: req.jobId, buffer: outBuf }, [outBuf]);
    return;
  }

  if (req.type === 'color-replacement') {
    const processed = synthesizeColorReplacementBuffer(
      src,
      req.width,
      req.height,
      req.points,
      req.brushSizePx,
      req.opacity,
      req.replacementRgb,
      req.tolerance
    );
    const outBuf = new Uint8ClampedArray(processed).buffer;
    postWorkerResponse({ jobId: req.jobId, buffer: outBuf }, [outBuf]);
    return;
  }

  if (req.type === 'mixer-brush') {
    const processed = synthesizeMixerBrushBuffer(
      src,
      req.width,
      req.height,
      req.points,
      req.brushSizePx,
      req.opacity,
      req.flow,
      req.brushColorRgb
    );
    const outBuf = new Uint8ClampedArray(processed).buffer;
    postWorkerResponse({ jobId: req.jobId, buffer: outBuf }, [outBuf]);
    return;
  }

  if (req.type === 'poisson-heal') {
    const processed = applyPoissonSeamlessBlendBuffer(
      src,
      new Uint8ClampedArray(req.targetPixels),
      req.width,
      req.height,
      { iterations: req.iterations }
    );
    const outBuf = new Uint8ClampedArray(processed).buffer;
    postWorkerResponse({ jobId: req.jobId, buffer: outBuf }, [outBuf]);
    return;
  }

  if (req.type === 'quick-select') {
    const result = computeEdgeAwareQuickSelectionMask(
      src,
      req.width,
      req.height,
      req.seedX,
      req.seedY,
      req.tolerance,
      req.edgeWeight
    );
    const outBuf = new Uint8Array(result.mask).buffer;
    postWorkerResponse({ jobId: req.jobId, buffer: outBuf }, [outBuf]);
    return;
  }

  const processed = applyPixelPipeline(src, req.width, req.height, req.params);
  const outBuf = new Uint8ClampedArray(processed).buffer;
  postWorkerResponse({ jobId: req.jobId, buffer: outBuf }, [outBuf]);
};
