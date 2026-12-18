import { BlendIfConfig, BlendMode, SmartFilterItem } from '../types/editor';
import { applySmartFiltersBuffer, blendRgbaBuffersWithBlendIf } from '../services/blendEngine';

export type CompositorWorkerRequest =
  | {
      type: 'blend-tile';
      jobId: number;
      baseBuffer: ArrayBuffer;
      topBuffer: ArrayBuffer;
      width: number;
      height: number;
      blendMode: BlendMode;
      opacity01: number;
      blendIf?: BlendIfConfig;
    }
  | {
      type: 'smart-filters';
      jobId: number;
      buffer: ArrayBuffer;
      width: number;
      height: number;
      filters: SmartFilterItem[];
    };

export interface CompositorWorkerResponse {
  jobId: number;
  buffer: ArrayBuffer;
  usedOffscreenCanvas: boolean;
}

const tileCache = new Map<string, Uint8ClampedArray>();
const MAX_WORKER_TILES = 24;

function putTileCache(key: string, buf: Uint8ClampedArray) {
  if (tileCache.has(key)) tileCache.delete(key);
  tileCache.set(key, buf);
  if (tileCache.size > MAX_WORKER_TILES) {
    const oldest = tileCache.keys().next().value;
    if (oldest) tileCache.delete(oldest);
  }
}

const postResp = (msg: CompositorWorkerResponse, transfer: Transferable[]) => {
  (self as unknown as { postMessage: (m: CompositorWorkerResponse, t: Transferable[]) => void }).postMessage(
    msg,
    transfer
  );
};

self.onmessage = (event: MessageEvent<CompositorWorkerRequest>) => {
  const req = event.data;
  const hasOffscreen = typeof OffscreenCanvas !== 'undefined';

  if (req.type === 'blend-tile') {
    const base = new Uint8ClampedArray(req.baseBuffer);
    const top = new Uint8ClampedArray(req.topBuffer);
    const out = blendRgbaBuffersWithBlendIf(
      base,
      top,
      req.width,
      req.height,
      req.blendMode,
      req.opacity01,
      req.blendIf
    );
    const key = `blend:${req.width}x${req.height}:${req.blendMode}:${req.opacity01.toFixed(2)}`;
    putTileCache(key, out);
    const copy = new Uint8ClampedArray(out).buffer;
    postResp({ jobId: req.jobId, buffer: copy, usedOffscreenCanvas: hasOffscreen }, [copy]);
    return;
  }

  if (req.type === 'smart-filters') {
    const src = new Uint8ClampedArray(req.buffer);
    const out = applySmartFiltersBuffer(src, req.width, req.height, req.filters);
    const copy = new Uint8ClampedArray(out).buffer;
    postResp({ jobId: req.jobId, buffer: copy, usedOffscreenCanvas: hasOffscreen }, [copy]);
  }
};
