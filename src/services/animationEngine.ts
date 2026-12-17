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

export function solveCubicBezierEasing(
  t: number,
  x1 = 0.25,
  y1 = 0.1,
  x2 = 0.25,
  y2 = 1.0
): number {
  const target = Math.max(0, Math.min(1, t));
  if (target === 0 || target === 1) return target;
  const cx = 3 * x1;
  const bx = 3 * (x2 - x1) - cx;
  const ax = 1 - cx - bx;
  const cy = 3 * y1;
  const by = 3 * (y2 - y1) - cy;
  const ay = 1 - cy - by;
  let u = target;
  for (let i = 0; i < 6; i++) {
    const xEst = ((ax * u + bx) * u + cx) * u - target;
    const dx = (3 * ax * u + 2 * bx) * u + cx;
    if (Math.abs(xEst) < 1e-5 || Math.abs(dx) < 1e-6) break;
    u = Math.max(0, Math.min(1, u - xEst / dx));
  }
  return Math.max(-0.35, Math.min(1.35, ((ay * u + by) * u + cy) * u));
}

export function applyEasing(
  t: number,
  mode: AnimationEasing = 'ease-in-out',
  bezier?: [number, number, number, number]
): number {
  const c = Math.max(0, Math.min(1, t));
  if (mode === 'linear') return c;
  if (mode === 'bezier') {
    const [x1, y1, x2, y2] = bezier ?? [0.16, 1, 0.3, 1];
    return solveCubicBezierEasing(c, x1, y1, x2, y2);
  }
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

function applyAnimatedSmartFilters(layer: LayerItem, blurAmount?: number): LayerItem {
  if (blurAmount === undefined || blurAmount <= 0.1) return layer;
  const existing = layer.smartFilters ?? [];
  const other = existing.filter((sf) => sf.kind !== 'gaussian-blur');
  return {
    ...layer,
    smartFilters: [
      ...other,
      {
        id: `${layer.id}_anim_blur`,
        kind: 'gaussian-blur',
        name: 'Gaussian Blur',
        enabled: true,
        amount: Math.max(0, Math.min(25, Number(blurAmount.toFixed(2)))),
      },
    ],
  };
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
    return applyAnimatedSmartFilters(
      applyScaleToLayer(
        {
          ...layer,
          x: k.x ?? layer.x,
          y: k.y ?? layer.y,
          opacity: k.opacity ?? layer.opacity,
          rotation: k.rotation ?? layer.rotation,
          visible: k.visible ?? layer.visible,
        },
        k.scale ?? 1
      ),
      k.blurAmount
    );
  }

  const last = sorted[sorted.length - 1];
  if (f >= last.frame) {
    return applyAnimatedSmartFilters(
      applyScaleToLayer(
        {
          ...layer,
          x: last.x ?? layer.x,
          y: last.y ?? layer.y,
          opacity: last.opacity ?? layer.opacity,
          rotation: last.rotation ?? layer.rotation,
          visible: last.visible ?? layer.visible,
        },
        last.scale ?? 1
      ),
      last.blurAmount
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
  const t = applyEasing(rawT, next.easing ?? prev.easing ?? 'ease-in-out', next.bezier ?? prev.bezier);

  const lerp = (a: number | undefined, b: number | undefined, fallback: number) => {
    const v0 = a ?? fallback;
    const v1 = b ?? v0;
    return v0 + (v1 - v0) * t;
  };

  const scaleVal = lerp(prev.scale, next.scale, 1);
  const blurVal =
    prev.blurAmount !== undefined || next.blurAmount !== undefined
      ? lerp(prev.blurAmount, next.blurAmount, 0)
      : undefined;
  return applyAnimatedSmartFilters(
    applyScaleToLayer(
      {
        ...layer,
        x: lerp(prev.x, next.x, layer.x ?? 0),
        y: lerp(prev.y, next.y, layer.y ?? 0),
        opacity: Math.max(0, Math.min(100, Math.round(lerp(prev.opacity, next.opacity, layer.opacity)))),
        rotation: lerp(prev.rotation, next.rotation, layer.rotation ?? 0),
        visible: prev.visible ?? layer.visible,
      },
      scaleVal
    ),
    blurVal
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

// ---------- PURE-TS BINARY FULL-COLOR ANIMATED PNG (APNG) & VIDEO ENCODER ----------

const CRC32_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32Bytes(buf: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC32_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function adler32Bytes(buf: Uint8Array): number {
  let a = 1;
  let b = 0;
  for (let i = 0; i < buf.length; i++) {
    a = (a + buf[i]) % 65521;
    b = (b + a) % 65521;
  }
  return ((b << 16) | a) >>> 0;
}

function makePngChunk(type: string, data: Uint8Array): Uint8Array {
  const chunk = new Uint8Array(12 + data.length);
  const view = new DataView(chunk.buffer);
  view.setUint32(0, data.length, false);
  chunk[4] = type.charCodeAt(0);
  chunk[5] = type.charCodeAt(1);
  chunk[6] = type.charCodeAt(2);
  chunk[7] = type.charCodeAt(3);
  chunk.set(data, 8);
  const crc = crc32Bytes(chunk.subarray(4, 8 + data.length));
  view.setUint32(8 + data.length, crc, false);
  return chunk;
}

function encodeRawRgbaToZlibStored(rgba: Uint8ClampedArray, w: number, h: number): Uint8Array {
  const rowStride = w * 4;
  const rawScanlines = new Uint8Array((rowStride + 1) * h);
  for (let y = 0; y < h; y++) {
    const dstOff = y * (rowStride + 1);
    rawScanlines[dstOff] = 0; // Filter type 0 (None)
    const srcOff = y * rowStride;
    rawScanlines.set(rgba.subarray(srcOff, srcOff + rowStride), dstOff + 1);
  }

  const maxBlock = 65535;
  const blockCount = Math.max(1, Math.ceil(rawScanlines.length / maxBlock));
  const out = new Uint8Array(2 + rawScanlines.length + blockCount * 5 + 4);
  out[0] = 0x78; // CMF
  out[1] = 0x01; // FLG (no compression)
  let pos = 2;
  let offset = 0;
  for (let bi = 0; bi < blockCount; bi++) {
    const len = Math.min(maxBlock, rawScanlines.length - offset);
    const isFinal = offset + len >= rawScanlines.length ? 1 : 0;
    out[pos++] = isFinal;
    out[pos++] = len & 0xff;
    out[pos++] = (len >>> 8) & 0xff;
    const nlen = (~len) & 0xffff;
    out[pos++] = nlen & 0xff;
    out[pos++] = (nlen >>> 8) & 0xff;
    out.set(rawScanlines.subarray(offset, offset + len), pos);
    pos += len;
    offset += len;
  }
  const adler = adler32Bytes(rawScanlines);
  const view = new DataView(out.buffer);
  view.setUint32(pos, adler, false);
  return out;
}

/**
 * Encodes 32-bit RGBA frames into a true lossless full-color Animated PNG (APNG) Blob.
 */
export function encodeFramesToApng(
  frames: Array<{ rgba: Uint8ClampedArray; delayMs?: number }>,
  width: number,
  height: number,
  loop = true
): Blob {
  const w = Math.max(1, Math.min(4096, Math.round(width)));
  const h = Math.max(1, Math.min(4096, Math.round(height)));
  const sig = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);

  const ihdr = new Uint8Array(13);
  const ihdrView = new DataView(ihdr.buffer);
  ihdrView.setUint32(0, w, false);
  ihdrView.setUint32(4, h, false);
  ihdr[8] = 8; // Bit depth
  ihdr[9] = 6; // RGBA color type
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const actl = new Uint8Array(8);
  const actlView = new DataView(actl.buffer);
  actlView.setUint32(0, Math.max(1, frames.length), false);
  actlView.setUint32(4, loop ? 0 : 1, false); // 0 = infinite loop

  const chunks: Uint8Array[] = [sig, makePngChunk('IHDR', ihdr), makePngChunk('acTL', actl)];
  let seq = 0;

  frames.forEach((frame, idx) => {
    const fctl = new Uint8Array(26);
    const fv = new DataView(fctl.buffer);
    fv.setUint32(0, seq++, false);
    fv.setUint32(4, w, false);
    fv.setUint32(8, h, false);
    fv.setUint32(12, 0, false);
    fv.setUint32(16, 0, false);
    const delayMs = Math.max(16, Math.min(5000, Math.round(frame.delayMs ?? 42)));
    fv.setUint16(20, delayMs, false);
    fv.setUint16(22, 1000, false);
    fctl[24] = 0; // dispose_op none
    fctl[25] = 0; // blend_op source
    chunks.push(makePngChunk('fcTL', fctl));

    const zlibPayload = encodeRawRgbaToZlibStored(frame.rgba, w, h);
    if (idx === 0) {
      chunks.push(makePngChunk('IDAT', zlibPayload));
    } else {
      const fdat = new Uint8Array(4 + zlibPayload.length);
      new DataView(fdat.buffer).setUint32(0, seq++, false);
      fdat.set(zlibPayload, 4);
      chunks.push(makePngChunk('fdAT', fdat));
    }
  });

  chunks.push(makePngChunk('IEND', new Uint8Array(0)));
  const totalLen = chunks.reduce((acc, c) => acc + c.length, 0);
  const out = new Uint8Array(totalLen);
  let cursor = 0;
  for (const c of chunks) {
    out.set(c, cursor);
    cursor += c.length;
  }
  return new Blob([out.buffer], { type: 'image/png' });
}

/**
 * Encodes 24-bit full-color animation frames into WebM/MP4 via browser MediaRecorder
 * when available, cleanly falling back to lossless APNG in headless runtimes.
 */
export async function encodeFramesToVideoBlob(
  frames: Array<{ rgba: Uint8ClampedArray; delayMs?: number }>,
  width: number,
  height: number,
  preferredFormat: 'webm' | 'mp4' = 'webm',
  fps = 24
): Promise<{ blob: Blob; actualMime: string }> {
  if (
    typeof document === 'undefined' ||
    typeof MediaRecorder === 'undefined' ||
    typeof HTMLCanvasElement.prototype.captureStream !== 'function'
  ) {
    const fallback = encodeFramesToApng(
      frames.map((f) => ({ rgba: f.rgba, delayMs: Math.round(1000 / Math.max(1, fps)) })),
      width,
      height,
      true
    );
    return { blob: fallback, actualMime: 'image/png' };
  }

  const mimeCandidates =
    preferredFormat === 'mp4'
      ? ['video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm']
      : ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm', 'video/mp4'];
  const mime = mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m)) ?? 'video/webm';

  const canvas = document.createElement('canvas');
  canvas.width = Math.max(16, Math.round(width));
  canvas.height = Math.max(16, Math.round(height));
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    const fallback = encodeFramesToApng(frames, canvas.width, canvas.height, true);
    return { blob: fallback, actualMime: 'image/png' };
  }

  const stream = canvas.captureStream(Math.max(1, Math.min(60, fps)));
  const recorder = new MediaRecorder(stream, {
    mimeType: mime,
    videoBitsPerSecond: 6_000_000,
  });
  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) chunks.push(ev.data);
  };

  const donePromise = new Promise<Blob>((resolve) => {
    recorder.onstop = () => resolve(new Blob(chunks, { type: mime }));
  });

  recorder.start();
  const frameIntervalMs = Math.max(16, Math.round(1000 / Math.max(1, fps)));
  for (const frame of frames) {
    const imgData = new ImageData(new Uint8ClampedArray(frame.rgba), canvas.width, canvas.height);
    ctx.putImageData(imgData, 0, 0);
    await new Promise((r) => setTimeout(r, frame.delayMs ?? frameIntervalMs));
  }
  recorder.stop();
  const blob = await donePromise;
  return { blob, actualMime: mime };
}
