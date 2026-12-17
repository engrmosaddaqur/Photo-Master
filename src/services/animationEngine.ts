import {
  AnimationEasing,
  AnimationKeyframe,
  DocumentAnimationConfig,
  LayerItem,
  MotionPresetId,
} from '../types/editor';

export const DEFAULT_ANIMATION_CONFIG: DocumentAnimationConfig = {
  fps: 24,
  totalFrames: 24,
  loop: true,
  onionSkin: false,
  tracks: [],
};

export const MOTION_PRESETS: Array<{ id: MotionPresetId; label: string; hint: string }> = [
  { id: 'fade-in', label: 'Fade In', hint: 'Opacity 0% -> 100%' },
  { id: 'slide-in-left', label: 'Slide Left', hint: 'Enters smoothly from left' },
  { id: 'slide-up', label: 'Slide Up', hint: 'Rises cleanly into frame' },
  { id: 'ken-burns', label: 'Ken Burns', hint: 'Cinema zoom + slow drift' },
  { id: 'pulse-breathe', label: 'Pulse', hint: 'Looping subtle scale breath' },
  { id: 'float-hover', label: 'Float', hint: 'Gentle vertical hover loop' },
  { id: 'spin-360', label: 'Spin 360°', hint: 'Full continuous rotation' },
];

export function applyEasing(t: number, mode: AnimationEasing = 'ease-in-out'): number {
  const c = Math.max(0, Math.min(1, t));
  if (mode === 'linear') return c;
  if (mode === 'ease-in') return c * c * c;
  if (mode === 'ease-out') return 1 - Math.pow(1 - c, 3);
  if (mode === 'bounce') {
    const n1 = 7.5625;
    const d1 = 2.75;
    if (c < 1 / d1) return n1 * c * c;
    if (c < 2 / d1) {
      const k = c - 1.5 / d1;
      return n1 * k * k + 0.75;
    }
    if (c < 2.5 / d1) {
      const k = c - 2.25 / d1;
      return n1 * k * k + 0.9375;
    }
    const k = c - 2.625 / d1;
    return n1 * k * k + 0.984375;
  }
  return c < 0.5 ? 2 * c * c : 1 - Math.pow(-2 * c + 2, 2) / 2;
}

function applyScaleToLayer(layer: LayerItem, scaleFactor: number): LayerItem {
  if (Math.abs(scaleFactor - 1) < 0.0005) return layer;
  const s = Math.max(0.05, Math.min(4, scaleFactor));
  const baseW = layer.width ?? (layer.type === 'image' ? 1 : undefined);
  const baseH = layer.height ?? (layer.type === 'image' ? 1 : undefined);
  const nextW = baseW !== undefined ? baseW * s : undefined;
  const nextH = baseH !== undefined ? baseH * s : undefined;
  const dx = baseW !== undefined && nextW !== undefined ? (nextW - baseW) / 2 : 0;
  const dy = baseH !== undefined && nextH !== undefined ? (nextH - baseH) / 2 : 0;
  return {
    ...layer,
    x: layer.x !== undefined ? layer.x - dx : dx !== 0 ? -dx : undefined,
    y: layer.y !== undefined ? layer.y - dy : dy !== 0 ? -dy : undefined,
    width: nextW,
    height: nextH,
    fontSize:
      layer.fontSize !== undefined ? Math.max(6, Math.round(layer.fontSize * s)) : layer.fontSize,
  };
}

/**
 * Evaluates a single layer's animated transform/visibility/opacity/scale properties at a specific frame.
 */
export function evaluateLayerAtFrame(
  layer: LayerItem,
  keyframes: AnimationKeyframe[],
  frameIndex: number
): LayerItem {
  if (!keyframes.length) return layer;
  const sorted = [...keyframes].sort((a, b) => a.frame - b.frame);
  const f = Math.max(0, frameIndex);

  if (f <= sorted[0].frame) {
    const k = sorted[0];
    return applyScaleToLayer(
      {
        ...layer,
        x: k.x ?? layer.x,
        y: k.y ?? layer.y,
        opacity: k.opacity ?? layer.opacity,
        rotation: k.rotation ?? layer.rotation,
        visible: k.visible ?? layer.visible,
      },
      k.scale ?? 1
    );
  }

  const last = sorted[sorted.length - 1];
  if (f >= last.frame) {
    return applyScaleToLayer(
      {
        ...layer,
        x: last.x ?? layer.x,
        y: last.y ?? layer.y,
        opacity: last.opacity ?? layer.opacity,
        rotation: last.rotation ?? layer.rotation,
        visible: last.visible ?? layer.visible,
      },
      last.scale ?? 1
    );
  }

  let prev = sorted[0];
  let next = last;
  for (let i = 0; i < sorted.length - 1; i++) {
    if (f >= sorted[i].frame && f <= sorted[i + 1].frame) {
      prev = sorted[i];
      next = sorted[i + 1];
      break;
    }
  }

  const span = Math.max(1, next.frame - prev.frame);
  const rawT = (f - prev.frame) / span;
  const t = applyEasing(rawT, next.easing ?? prev.easing ?? 'ease-in-out');

  const lerp = (a: number | undefined, b: number | undefined, fallback: number) => {
    const v0 = a ?? fallback;
    const v1 = b ?? v0;
    return v0 + (v1 - v0) * t;
  };

  const scaleVal = lerp(prev.scale, next.scale, 1);
  return applyScaleToLayer(
    {
      ...layer,
      x: lerp(prev.x, next.x, layer.x ?? 0),
      y: lerp(prev.y, next.y, layer.y ?? 0),
      opacity: Math.max(0, Math.min(100, Math.round(lerp(prev.opacity, next.opacity, layer.opacity)))),
      rotation: lerp(prev.rotation, next.rotation, layer.rotation ?? 0),
      visible: prev.visible ?? layer.visible,
    },
    scaleVal
  );
}

/**
 * Generates clean, looping or entrance keyframe choreography for any layer.
 */
export function buildMotionPresetKeyframes(
  layer: LayerItem,
  presetId: MotionPresetId,
  totalFrames: number
): AnimationKeyframe[] {
  const end = Math.max(2, Math.round(totalFrames) - 1);
  const mid = Math.max(1, Math.round(end * 0.5));
  const settle = Math.max(2, Math.round(end * 0.65));
  const bx = layer.x ?? 0;
  const by = layer.y ?? 0;
  const br = layer.rotation ?? 0;
  const bo = layer.opacity ?? 100;

  switch (presetId) {
    case 'fade-in':
      return [
        { frame: 0, x: bx, y: by, scale: 1, rotation: br, opacity: 0, visible: true, easing: 'ease-out' },
        { frame: settle, x: bx, y: by, scale: 1, rotation: br, opacity: bo, visible: true, easing: 'ease-out' },
      ];
    case 'slide-in-left':
      return [
        { frame: 0, x: bx - 0.18, y: by, scale: 1, rotation: br, opacity: 0, visible: true, easing: 'ease-out' },
        { frame: settle, x: bx, y: by, scale: 1, rotation: br, opacity: bo, visible: true, easing: 'ease-out' },
      ];
    case 'slide-up':
      return [
        { frame: 0, x: bx, y: by + 0.14, scale: 0.94, rotation: br, opacity: 0, visible: true, easing: 'ease-out' },
        { frame: settle, x: bx, y: by, scale: 1, rotation: br, opacity: bo, visible: true, easing: 'ease-out' },
      ];
    case 'ken-burns':
      return [
        { frame: 0, x: bx, y: by, scale: 1, rotation: br, opacity: bo, visible: true, easing: 'linear' },
        { frame: end, x: bx - 0.025, y: by - 0.015, scale: 1.14, rotation: br, opacity: bo, visible: true, easing: 'ease-in-out' },
      ];
    case 'pulse-breathe':
      return [
        { frame: 0, x: bx, y: by, scale: 1, rotation: br, opacity: bo, visible: true, easing: 'ease-in-out' },
        { frame: mid, x: bx, y: by, scale: 1.09, rotation: br, opacity: Math.max(60, Math.round(bo * 0.92)), visible: true, easing: 'ease-in-out' },
        { frame: end, x: bx, y: by, scale: 1, rotation: br, opacity: bo, visible: true, easing: 'ease-in-out' },
      ];
    case 'float-hover':
      return [
        { frame: 0, x: bx, y: by, scale: 1, rotation: br, opacity: bo, visible: true, easing: 'ease-in-out' },
        { frame: mid, x: bx, y: by - 0.035, scale: 1, rotation: br + 1.5, opacity: bo, visible: true, easing: 'ease-in-out' },
        { frame: end, x: bx, y: by, scale: 1, rotation: br, opacity: bo, visible: true, easing: 'ease-in-out' },
      ];
    case 'spin-360':
      return [
        { frame: 0, x: bx, y: by, scale: 1, rotation: br, opacity: bo, visible: true, easing: 'linear' },
        { frame: end, x: bx, y: by, scale: 1, rotation: br + 360, opacity: bo, visible: true, easing: 'linear' },
      ];
  }
}

/**
 * Evaluates all document layers at a given timeline frame.
 */
export function evaluateLayersAtFrame(
  layers: LayerItem[],
  animation: DocumentAnimationConfig | undefined,
  frameIndex: number
): LayerItem[] {
  if (!animation || !animation.tracks.length) return layers;
  const trackMap = new Map(animation.tracks.map((tr) => [tr.layerId, tr.keyframes]));
  return layers.map((layer) => {
    const kfs = trackMap.get(layer.id);
    if (!kfs || kfs.length === 0) return layer;
    return evaluateLayerAtFrame(layer, kfs, frameIndex);
  });
}

/**
 * Produces semi-transparent onion-skin ghost layers for prev/next frames on animated tracks.
 */
export function buildOnionSkinLayers(
  layers: LayerItem[],
  animation: DocumentAnimationConfig | undefined,
  frameIndex: number
): LayerItem[] {
  if (!animation || !animation.onionSkin || !animation.tracks.length) {
    return evaluateLayersAtFrame(layers, animation, frameIndex);
  }
  const animatedIds = new Set(
    animation.tracks.filter((t) => t.keyframes.length > 0).map((t) => t.layerId)
  );
  if (animatedIds.size === 0) return layers;

  const current = evaluateLayersAtFrame(layers, animation, frameIndex);
  const prevMap = new Map<string, LayerItem>();
  if (frameIndex > 0) {
    for (const l of evaluateLayersAtFrame(layers, animation, frameIndex - 1)) {
      if (animatedIds.has(l.id) && l.visible) prevMap.set(l.id, l);
    }
  }
  const nextMap = new Map<string, LayerItem>();
  const total = Math.max(2, animation.totalFrames);
  if (frameIndex + 1 < total) {
    for (const l of evaluateLayersAtFrame(layers, animation, frameIndex + 1)) {
      if (animatedIds.has(l.id) && l.visible) nextMap.set(l.id, l);
    }
  }

  const out: LayerItem[] = [];
  for (const layer of current) {
    out.push(layer);
    const prevGhost = prevMap.get(layer.id);
    if (prevGhost) {
      out.push({
        ...prevGhost,
        id: `${layer.id}__onion_prev`,
        opacity: Math.max(8, Math.round(prevGhost.opacity * 0.25)),
      });
    }
    const nextGhost = nextMap.get(layer.id);
    if (nextGhost) {
      out.push({
        ...nextGhost,
        id: `${layer.id}__onion_next`,
        opacity: Math.max(6, Math.round(nextGhost.opacity * 0.14)),
      });
    }
  }
  return out;
}

// ---------- PURE-TS BINARY ANIMATED GIF89a ENCODER ----------

/**
 * Builds a uniform perceptual 256-color RGB palette (6x7x6 RGB cube = 252 + 4 neutral steps)
 * and maps RGBA pixels directly into palette indices for fast browser/Node GIF encoding.
 */
function quantizeFrameToUniform256(
  rgba: Uint8ClampedArray,
  pixelCount: number
): { palette: Uint8Array; indices: Uint8Array } {
  const palette = new Uint8Array(256 * 3);
  let p = 0;
  for (let r = 0; r < 6; r++) {
    for (let g = 0; g < 7; g++) {
      for (let b = 0; b < 6; b++) {
        palette[p++] = Math.round((r / 5) * 255);
        palette[p++] = Math.round((g / 6) * 255);
        palette[p++] = Math.round((b / 5) * 255);
      }
    }
  }
  // Remaining 4 slots: pure white, dark zinc, mid gray, amber accent
  palette.set([255, 255, 255, 24, 24, 27, 128, 128, 128, 245, 158, 11], 252 * 3);

  const indices = new Uint8Array(pixelCount);
  for (let i = 0; i < pixelCount; i++) {
    const s = i * 4;
    if (rgba[s + 3] < 20) {
      indices[i] = 253;
      continue;
    }
    const r = Math.min(5, Math.round((rgba[s] / 255) * 5));
    const g = Math.min(6, Math.round((rgba[s + 1] / 255) * 6));
    const b = Math.min(5, Math.round((rgba[s + 2] / 255) * 5));
    indices[i] = r * 42 + g * 6 + b;
  }

  return { palette, indices };
}

/**
 * Variable-code-width GIF LZW compressor (minCodeSize = 8, clear=256, EOI=257).
 */
function compressLzwGif89a(indices: Uint8Array): Uint8Array {
  const minCodeSize = 8;
  const clearCode = 1 << minCodeSize; // 256
  const eoiCode = clearCode + 1; // 257

  const outBytes: number[] = [minCodeSize];
  const subBlock: number[] = [];
  let bitBuf = 0;
  let bitLen = 0;

  const flushSubBlock = () => {
    if (subBlock.length === 0) return;
    outBytes.push(subBlock.length);
    for (let i = 0; i < subBlock.length; i++) outBytes.push(subBlock[i]);
    subBlock.length = 0;
  };

  const emitBits = (code: number, width: number) => {
    bitBuf |= code << bitLen;
    bitLen += width;
    while (bitLen >= 8) {
      subBlock.push(bitBuf & 0xff);
      if (subBlock.length === 255) flushSubBlock();
      bitBuf >>>= 8;
      bitLen -= 8;
    }
  };

  let dict = new Map<number, number>();
  let nextCode = eoiCode + 1;
  let codeSize = minCodeSize + 1;

  const resetDict = () => {
    dict = new Map<number, number>();
    nextCode = eoiCode + 1;
    codeSize = minCodeSize + 1;
  };

  emitBits(clearCode, codeSize);
  resetDict();

  if (indices.length > 0) {
    let prefix = indices[0];
    for (let i = 1; i < indices.length; i++) {
      const k = indices[i];
      const key = (prefix << 12) | k;
      const found = dict.get(key);
      if (found !== undefined) {
        prefix = found;
      } else {
        emitBits(prefix, codeSize);
        if (nextCode < 4096) {
          dict.set(key, nextCode++);
          if (nextCode > 1 << codeSize && codeSize < 12) {
            codeSize++;
          }
        } else {
          emitBits(clearCode, codeSize);
          resetDict();
        }
        prefix = k;
      }
    }
    emitBits(prefix, codeSize);
  }

  emitBits(eoiCode, codeSize);
  if (bitLen > 0) {
    subBlock.push(bitBuf & 0xff);
  }
  flushSubBlock();
  outBytes.push(0); // Block terminator
  return new Uint8Array(outBytes);
}

/**
 * Encodes one or more RGBA animation frames into a true binary Animated GIF89a Blob.
 */
export function encodeFramesToGif89a(
  frames: Array<{ rgba: Uint8ClampedArray; delayCs?: number }>,
  width: number,
  height: number,
  loop = true
): Blob {
  const w = Math.max(1, Math.min(2048, Math.round(width)));
  const h = Math.max(1, Math.min(2048, Math.round(height)));
  const pxCount = w * h;
  const parts: Uint8Array[] = [];

  // Header + Logical Screen Descriptor (no GCT, per-frame LCT)
  const header = new Uint8Array(13);
  header.set([0x47, 0x49, 0x46, 0x38, 0x39, 0x61]); // 'GIF89a'
  const hView = new DataView(header.buffer);
  hView.setUint16(6, w, true);
  hView.setUint16(8, h, true);
  header[10] = 0x70; // 8-bit color resolution, no global color table
  header[11] = 0;
  header[12] = 0;
  parts.push(header);

  // NETSCAPE2.0 looping application extension
  if (loop && frames.length > 1) {
    parts.push(
      new Uint8Array([
        0x21, 0xff, 0x0b,
        0x4e, 0x45, 0x54, 0x53, 0x43, 0x41, 0x50, 0x45, 0x32, 0x2e, 0x30,
        0x03, 0x01, 0x00, 0x00, 0x00,
      ])
    );
  }

  for (const frame of frames) {
    const delayCs = Math.max(2, Math.min(600, Math.round(frame.delayCs ?? 8)));
    const { palette, indices } = quantizeFrameToUniform256(frame.rgba, pxCount);

    // Graphic Control Extension
    const gce = new Uint8Array(8);
    gce.set([0x21, 0xf9, 0x04, 0x04]); // Disposal method 1
    new DataView(gce.buffer).setUint16(4, delayCs, true);
    gce[6] = 0;
    gce[7] = 0;
    parts.push(gce);

    // Image Descriptor + Local Color Table (256 * 3 = 768 bytes)
    const desc = new Uint8Array(10);
    desc[0] = 0x2c;
    const dView = new DataView(desc.buffer);
    dView.setUint16(1, 0, true);
    dView.setUint16(3, 0, true);
    dView.setUint16(5, w, true);
    dView.setUint16(7, h, true);
    desc[9] = 0x87; // Local Color Table flag + size 7 (2^(7+1) = 256 colors)
    parts.push(desc);
    parts.push(palette);
    parts.push(compressLzwGif89a(indices));
  }

  parts.push(new Uint8Array([0x3b])); // GIF Trailer
  const totalLen = parts.reduce((acc, p) => acc + p.length, 0);
  const out = new Uint8Array(totalLen);
  let cursor = 0;
  for (const p of parts) {
    out.set(p, cursor);
    cursor += p.length;
  }

  return new Blob([out.buffer], { type: 'image/gif' });
}
