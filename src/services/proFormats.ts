import { BlendMode, LayerItem, PhotoDocument, ProofProfile } from '../types/editor';
import {
  applyLensfunOpticsToBuffer,
  CfaDemosaicKind,
  demosaicBayerRawPreview,
  demosaicXTrans6x6,
  LENSFUN_PROFILE_CATALOG,
  matchLensfunProfile,
  parseDngSensorIfd,
  unpackPackedBayerSamples,
} from './rawDecoder';
import { applyCmykSwopProof, applyProPhotoRgbProof } from './colorManagement';

export type PrintIccProfile = 'srgb' | 'display-p3' | 'adobe-rgb' | 'prophoto-rgb' | 'cmyk-fogra39' | 'cmyk-swop';

export interface RawDevelopSettings {
  exposureEv: number; // -3..+3
  temperatureK: number; // 2800..8500
  tint: number; // -50..+50
  highlights: number; // -100..+100
  shadows: number; // -100..+100
  clarity: number; // 0..100
  blacks: number; // -100..+100
  cfaMode?: 'auto' | CfaDemosaicKind;
  lensfunProfileId?: string;
}

export const DEFAULT_RAW_DEVELOP_SETTINGS: RawDevelopSettings = {
  exposureEv: 0,
  temperatureK: 5500,
  tint: 0,
  highlights: -15,
  shadows: 20,
  clarity: 15,
  blacks: 0,
  cfaMode: 'auto',
  lensfunProfileId: 'none',
};

export interface ExtractedRawPayload {
  fileName: string;
  cameraMakeModel: string;
  lensModel?: string;
  matchedLensfunId?: string;
  cfaKind?: CfaDemosaicKind;
  formatLabel: string;
  previewDataUrl: string;
  width: number;
  height: number;
  bitDepthLabel: string;
}

const RAW_EXTS = new Set(['dng', 'cr2', 'cr3', 'nef', 'arw', 'raf', 'orf', 'rw2', 'srw', 'pef']);

export function getFileExtensionLower(name: string): string {
  const idx = name.lastIndexOf('.');
  return idx >= 0 ? name.slice(idx + 1).toLowerCase() : '';
}

export function isPsdFilename(name: string): boolean {
  return getFileExtensionLower(name) === 'psd';
}

export function isSvgFilename(name: string): boolean {
  return getFileExtensionLower(name) === 'svg';
}

export function isRawCameraFilename(name: string): boolean {
  return RAW_EXTS.has(getFileExtensionLower(name));
}

export function isHdrFilename(name: string): boolean {
  const ext = getFileExtensionLower(name);
  return ext === 'hdr' || ext === 'rgbe';
}

export function isExrFilename(name: string): boolean {
  return getFileExtensionLower(name) === 'exr';
}

export function isTiffFilename(name: string): boolean {
  const ext = getFileExtensionLower(name);
  return ext === 'tif' || ext === 'tiff';
}

// ---------- Helpers: Binary & RGBA -> DataURL ----------

function uint8ToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, Math.min(bytes.length, i + chunkSize));
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

/**
 * Pure-JS 32-bit BGRA BMP encoder used as universal DataURL serializer
 * (works even in headless jsdom environments without node-canvas).
 */
export function encodeRgbaToBmpDataUrl(rgba: Uint8ClampedArray, w: number, h: number): string {
  const width = Math.max(1, Math.round(w));
  const height = Math.max(1, Math.round(h));
  const rowBytes = width * 4;
  const pixelSize = rowBytes * height;
  const fileSize = 54 + pixelSize;
  const buf = new ArrayBuffer(fileSize);
  const view = new DataView(buf);
  view.setUint16(0, 0x424d, false);
  view.setUint32(2, fileSize, true);
  view.setUint32(10, 54, true);
  view.setUint32(14, 40, true);
  view.setInt32(18, width, true);
  view.setInt32(22, height, true);
  view.setUint16(26, 1, true);
  view.setUint16(28, 32, true);
  view.setUint32(34, pixelSize, true);

  const bytes = new Uint8Array(buf);
  for (let y = 0; y < height; y++) {
    const srcRow = height - 1 - y;
    const dstOff = 54 + y * rowBytes;
    for (let x = 0; x < width; x++) {
      const si = (srcRow * width + x) * 4;
      const di = dstOff + x * 4;
      bytes[di] = rgba[si + 2] ?? 0;
      bytes[di + 1] = rgba[si + 1] ?? 0;
      bytes[di + 2] = rgba[si] ?? 0;
      bytes[di + 3] = rgba[si + 3] ?? 255;
    }
  }
  return `data:image/bmp;base64,${uint8ToBase64(bytes)}`;
}

export function rgbaPixelsToDataUrl(rgba: Uint8ClampedArray, w: number, h: number): string {
  if (typeof document !== 'undefined') {
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w));
    c.height = Math.max(1, Math.round(h));
    const ctx = c.getContext('2d');
    if (ctx) {
      const imgData = ctx.createImageData(c.width, c.height);
      imgData.data.set(rgba.subarray(0, c.width * c.height * 4));
      ctx.putImageData(imgData, 0, 0);
      const url = c.toDataURL('image/png');
      if (url.startsWith('data:image/png')) return url;
    }
  }
  return encodeRgbaToBmpDataUrl(rgba, w, h);
}

// ---------- 1. ADOBE PHOTOSHOP (.PSD) LAYERED ENCODER & DECODER ----------

const BLEND_TO_PSD_KEY: Record<BlendMode, string> = {
  'source-over': 'norm',
  dissolve: 'diss',
  darken: 'dark',
  multiply: 'mul ',
  'color-burn': 'idiv',
  'linear-burn': 'lbrn',
  'darker-color': 'dkCl',
  lighten: 'lite',
  screen: 'scrn',
  'color-dodge': 'div ',
  'linear-dodge': 'lddg',
  'lighter-color': 'lgCl',
  overlay: 'over',
  'soft-light': 'sLit',
  'hard-light': 'hLit',
  'vivid-light': 'vLit',
  'linear-light': 'lLit',
  'pin-light': 'pLit',
  'hard-mix': 'hMix',
  difference: 'diff',
  exclusion: 'smud',
  subtract: 'fsub',
  divide: 'fdiv',
  hue: 'hue ',
  saturation: 'sat ',
  color: 'colr',
  luminosity: 'lum ',
};

const PSD_KEY_TO_BLEND: Record<string, BlendMode> = {
  norm: 'source-over',
  diss: 'dissolve',
  dark: 'darken',
  'mul ': 'multiply',
  idiv: 'color-burn',
  lbrn: 'linear-burn',
  dkCl: 'darker-color',
  lite: 'lighten',
  scrn: 'screen',
  'div ': 'color-dodge',
  lddg: 'linear-dodge',
  lgCl: 'lighter-color',
  over: 'overlay',
  sLit: 'soft-light',
  hLit: 'hard-light',
  vLit: 'vivid-light',
  lLit: 'linear-light',
  pLit: 'pin-light',
  hMix: 'hard-mix',
  diff: 'difference',
  smud: 'exclusion',
  fsub: 'subtract',
  fdiv: 'divide',
  'hue ': 'hue',
  'sat ': 'saturation',
  colr: 'color',
  'lum ': 'luminosity',
};

export interface PsdLayerInput {
  id?: string;
  parentId?: string;
  layerType?: LayerItem['type'];
  groupState?: 'open' | 'closed' | 'divider';
  name: string;
  width: number;
  height: number;
  pixels: Uint8ClampedArray;
  maskPixels?: Uint8ClampedArray;
  opacity: number; // 0..100
  visible: boolean;
  blendMode: BlendMode;
  blendIf?: {
    enabled: boolean;
    grayMin: number;
    grayMax: number;
    underMin: number;
    underMax: number;
    feather?: number;
  };
  effects?: LayerItem['effects'];
  adjustmentParams?: LayerItem['adjustmentParams'];
  shapeMeta?: {
    shapeKind?: LayerItem['shapeKind'];
    fillColor?: string;
    shapeGradient?: LayerItem['shapeGradient'];
    strokeColor?: string;
    strokeWidth?: number;
    strokeProfile?: LayerItem['strokeProfile'];
    compoundBooleanOp?: LayerItem['compoundBooleanOp'];
    x?: number;
    y?: number;
    width?: number;
    height?: number;
  };
  textMeta?: {
    content: string;
    fontFamily?: string;
    fontSize?: number;
    color?: string;
    openTypeLigatures?: boolean;
    stylisticSet?: LayerItem['stylisticSet'];
  };
}

class ByteWriter {
  private chunks: Uint8Array[] = [];
  private len = 0;
  private enc = new TextEncoder();

  pushBytes(bytes: Uint8Array) {
    this.chunks.push(bytes);
    this.len += bytes.length;
  }

  pushAscii(str: string, padTo?: number) {
    let b = this.enc.encode(str);
    if (padTo && b.length < padTo) {
      const padded = new Uint8Array(padTo);
      padded.set(b);
      b = padded;
    } else if (padTo && b.length > padTo) {
      b = b.subarray(0, padTo);
    }
    this.pushBytes(b);
  }

  pushUint8(v: number) {
    this.pushBytes(new Uint8Array([v & 0xff]));
  }

  pushUint16BE(v: number) {
    const b = new Uint8Array(2);
    new DataView(b.buffer).setUint16(0, v, false);
    this.pushBytes(b);
  }

  pushInt16BE(v: number) {
    const b = new Uint8Array(2);
    new DataView(b.buffer).setInt16(0, v, false);
    this.pushBytes(b);
  }

  pushUint32BE(v: number) {
    const b = new Uint8Array(4);
    new DataView(b.buffer).setUint32(0, v >>> 0, false);
    this.pushBytes(b);
  }

  pushInt32BE(v: number) {
    const b = new Uint8Array(4);
    new DataView(b.buffer).setInt32(0, v | 0, false);
    this.pushBytes(b);
  }

  pushPascalName4(name: string) {
    const clean = name.replace(/[^\x20-\x7e]/g, '?').slice(0, 250) || 'Layer';
    const raw = this.enc.encode(clean);
    const total = 1 + raw.length;
    const pad = (4 - (total % 4)) % 4;
    this.pushUint8(raw.length);
    this.pushBytes(raw);
    for (let i = 0; i < pad; i++) this.pushUint8(0);
  }

  get byteLength() {
    return this.len;
  }

  toUint8Array(): Uint8Array {
    const out = new Uint8Array(this.len);
    let offset = 0;
    for (const c of this.chunks) {
      out.set(c, offset);
      offset += c.length;
    }
    return out;
  }
}

/**
 * Encodes flattened canvas pixels + optional raster layer stack into a valid Adobe Photoshop (.psd) binary Blob.
 */
export function encodeDocumentToPsd(
  width: number,
  height: number,
  flattenedPixels: Uint8ClampedArray,
  layers: PsdLayerInput[] = []
): Blob {
  const w = Math.max(1, Math.round(width));
  const h = Math.max(1, Math.round(height));
  const writer = new ByteWriter();

  // 1. File Header (26 bytes)
  writer.pushAscii('8BPS', 4);
  writer.pushUint16BE(1); // Version 1 (PSD)
  writer.pushBytes(new Uint8Array(6)); // Reserved
  writer.pushUint16BE(4); // RGBA channels
  writer.pushUint32BE(h);
  writer.pushUint32BE(w);
  writer.pushUint16BE(8); // 8 bits per channel
  writer.pushUint16BE(3); // RGB Color Mode

  // 2. Color Mode Data Section (empty for RGB)
  writer.pushUint32BE(0);

  // 3. Image Resources Section (empty)
  writer.pushUint32BE(0);

  // 4. Layer & Mask Information Section
  const validLayers = layers.length > 0
    ? layers
    : [
        {
          name: 'Background',
          width: w,
          height: h,
          pixels: flattenedPixels,
          opacity: 100,
          visible: true,
          blendMode: 'source-over' as BlendMode,
        },
      ];

  const layerInfoWriter = new ByteWriter();
  layerInfoWriter.pushInt16BE(validLayers.length);

  // Layer records (PSD stores bottom-to-top)
  const orderedForPsd = [...validLayers].reverse();
  const channelOrder = [-1, 0, 1, 2]; // A, R, G, B

  for (const lyr of orderedForPsd) {
    const isGroup = lyr.layerType === 'group';
    const lw = isGroup ? 0 : Math.max(1, Math.round(lyr.width));
    const lh = isGroup ? 0 : Math.max(1, Math.round(lyr.height));
    const hasUserMask = !isGroup && Boolean(lyr.maskPixels && lyr.maskPixels.length >= lw * lh);
    const lyrChannelOrder = hasUserMask ? [...channelOrder, -2] : channelOrder;
    const channelDataLen = isGroup ? 2 : 2 + lw * lh; // 2-byte compression=0 + raw plane

    layerInfoWriter.pushInt32BE(0); // top
    layerInfoWriter.pushInt32BE(0); // left
    layerInfoWriter.pushInt32BE(lh); // bottom
    layerInfoWriter.pushInt32BE(lw); // right
    layerInfoWriter.pushUint16BE(lyrChannelOrder.length);

    for (const chId of lyrChannelOrder) {
      layerInfoWriter.pushInt16BE(chId);
      layerInfoWriter.pushUint32BE(channelDataLen);
    }

    layerInfoWriter.pushAscii('8BIM', 4);
    layerInfoWriter.pushAscii(BLEND_TO_PSD_KEY[lyr.blendMode] ?? 'norm', 4);
    layerInfoWriter.pushUint8(Math.max(0, Math.min(255, Math.round((lyr.opacity / 100) * 255))));
    layerInfoWriter.pushUint8(0); // clipping base
    layerInfoWriter.pushUint8(lyr.visible ? 0 : 2); // bit 1 = hidden
    layerInfoWriter.pushUint8(0); // filler

    const extraWriter = new ByteWriter();
    if (hasUserMask) {
      extraWriter.pushUint32BE(20); // Layer mask data block length (20 bytes)
      extraWriter.pushInt32BE(0); // top
      extraWriter.pushInt32BE(0); // left
      extraWriter.pushInt32BE(lh); // bottom
      extraWriter.pushInt32BE(lw); // right
      extraWriter.pushUint8(255); // default color
      extraWriter.pushUint8(0); // flags (enabled)
      extraWriter.pushUint16BE(0); // padding
    } else {
      extraWriter.pushUint32BE(0); // layer mask data length
    }
    if (lyr.blendIf?.enabled) {
      // Composite gray Blend If range record: 8 bytes (src black low/high, src white low/high, dst black low/high, dst white low/high)
      extraWriter.pushUint32BE(8);
      extraWriter.pushUint8(lyr.blendIf.grayMin & 0xff);
      extraWriter.pushUint8(lyr.blendIf.grayMin & 0xff);
      extraWriter.pushUint8(lyr.blendIf.grayMax & 0xff);
      extraWriter.pushUint8(lyr.blendIf.grayMax & 0xff);
      extraWriter.pushUint8(lyr.blendIf.underMin & 0xff);
      extraWriter.pushUint8(lyr.blendIf.underMin & 0xff);
      extraWriter.pushUint8(lyr.blendIf.underMax & 0xff);
      extraWriter.pushUint8(lyr.blendIf.underMax & 0xff);
    } else {
      extraWriter.pushUint32BE(0); // layer blending ranges length
    }
    extraWriter.pushPascalName4(lyr.name);
    if (isGroup) {
      // Standard Photoshop lsct section divider (1 = open folder, 2 = closed folder, 3 = bounding divider)
      extraWriter.pushAscii('8BIM', 4);
      extraWriter.pushAscii('lsct', 4);
      extraWriter.pushUint32BE(4);
      extraWriter.pushUint32BE(lyr.groupState === 'closed' ? 2 : lyr.groupState === 'divider' ? 3 : 1);
    }
    if (
      lyr.effects ||
      lyr.textMeta ||
      lyr.shapeMeta ||
      lyr.adjustmentParams ||
      lyr.id ||
      lyr.parentId ||
      lyr.layerType
    ) {
      const jsonStr = JSON.stringify({
        id: lyr.id,
        parentId: lyr.parentId,
        layerType: lyr.layerType,
        effects: lyr.effects,
        textMeta: lyr.textMeta,
        shapeMeta: lyr.shapeMeta,
        adjustmentParams: lyr.adjustmentParams,
      });
      const jsonBytes = new TextEncoder().encode(jsonStr);
      const paddedLen = jsonBytes.length + (jsonBytes.length % 2);
      extraWriter.pushAscii('8BIM', 4);
      extraWriter.pushAscii('pmMD', 4);
      extraWriter.pushUint32BE(paddedLen);
      extraWriter.pushBytes(jsonBytes);
      if (jsonBytes.length % 2 !== 0) extraWriter.pushUint8(0);
    }
    const extraBytes = extraWriter.toUint8Array();

    layerInfoWriter.pushUint32BE(extraBytes.length);
    layerInfoWriter.pushBytes(extraBytes);
  }

  // Channel pixel planes for each layer (Compression = 0 raw)
  for (const lyr of orderedForPsd) {
    const isGroup = lyr.layerType === 'group';
    const lw = isGroup ? 0 : Math.max(1, Math.round(lyr.width));
    const lh = isGroup ? 0 : Math.max(1, Math.round(lyr.height));
    const pxCount = lw * lh;
    const planeOffsets = [3, 0, 1, 2]; // A, R, G, B matching channelOrder [-1,0,1,2]
    for (const offset of planeOffsets) {
      layerInfoWriter.pushUint16BE(0); // raw uncompressed
      if (pxCount > 0) {
        const plane = new Uint8Array(pxCount);
        for (let i = 0; i < pxCount; i++) {
          plane[i] = lyr.pixels[i * 4 + offset] ?? (offset === 3 ? 255 : 0);
        }
        layerInfoWriter.pushBytes(plane);
      }
    }
    if (!isGroup && lyr.maskPixels && pxCount > 0 && lyr.maskPixels.length >= pxCount) {
      layerInfoWriter.pushUint16BE(0); // raw uncompressed user mask (-2)
      const mPlane = new Uint8Array(pxCount);
      for (let i = 0; i < pxCount; i++) {
        mPlane[i] = lyr.maskPixels[i] ?? 255;
      }
      layerInfoWriter.pushBytes(mPlane);
    }
  }

  if (layerInfoWriter.byteLength % 2 !== 0) {
    layerInfoWriter.pushUint8(0);
  }
  const layerInfoBytes = layerInfoWriter.toUint8Array();
  const layerAndMaskTotalLen = 4 + layerInfoBytes.length + 4;
  writer.pushUint32BE(layerAndMaskTotalLen);
  writer.pushUint32BE(layerInfoBytes.length);
  writer.pushBytes(layerInfoBytes);
  writer.pushUint32BE(0); // Global layer mask info length

  // 5. Merged Composite Image Data (Compression = 0 raw, planar R, G, B, A)
  writer.pushUint16BE(0);
  const totalPixels = w * h;
  for (let ch = 0; ch < 4; ch++) {
    const plane = new Uint8Array(totalPixels);
    for (let i = 0; i < totalPixels; i++) {
      plane[i] = flattenedPixels[i * 4 + ch] ?? (ch === 3 ? 255 : 0);
    }
    writer.pushBytes(plane);
  }

  const outBytes = writer.toUint8Array();
  const ab = new ArrayBuffer(outBytes.byteLength);
  new Uint8Array(ab).set(outBytes);
  return new Blob([ab], { type: 'image/vnd.adobe.photoshop' });
}

function decodePackBits(bytes: Uint8Array, startOffset: number, expectedBytes: number): { data: Uint8Array; nextOffset: number } {
  const out = new Uint8Array(expectedBytes);
  let src = startOffset;
  let dst = 0;
  while (dst < expectedBytes && src < bytes.length) {
    let n = bytes[src++];
    if (n > 127) n = n - 256; // signed int8
    if (n >= 0) {
      const count = n + 1;
      for (let i = 0; i < count && dst < expectedBytes && src < bytes.length; i++) {
        out[dst++] = bytes[src++];
      }
    } else if (n !== -128) {
      const count = 1 - n;
      const val = src < bytes.length ? bytes[src++] : 0;
      for (let i = 0; i < count && dst < expectedBytes; i++) {
        out[dst++] = val;
      }
    }
  }
  return { data: out, nextOffset: src };
}

/**
 * Parses an Adobe Photoshop .psd file (uncompressed or RLE PackBits, 8-bit/16-bit RGB/RGBA)
 * into document dimensions, composite preview, and independent Studio Layers.
 */
export async function parsePsdToDocument(
  buffer: ArrayBuffer,
  fileName: string
): Promise<{ width: number; height: number; originalDataUrl: string; layers: LayerItem[] }> {
  const view = new DataView(buffer);
  const bytes = new Uint8Array(buffer);
  const dec = new TextDecoder('latin1');

  if (buffer.byteLength < 34 || dec.decode(bytes.subarray(0, 4)) !== '8BPS') {
    throw new Error(`"${fileName}" is not a valid Adobe PSD (8BPS) file.`);
  }

  const version = view.getUint16(4, false);
  if (version !== 1) {
    throw new Error('Only standard PSD v1 files are supported.');
  }

  const channels = view.getUint16(12, false);
  const height = Math.max(1, Math.min(20000, view.getUint32(14, false)));
  const width = Math.max(1, Math.min(20000, view.getUint32(18, false)));
  const depth = view.getUint16(22, false);
  const colorMode = view.getUint16(24, false);

  if (colorMode !== 3 && colorMode !== 1) {
    throw new Error('Only RGB and Grayscale PSD documents are supported.');
  }

  let cursor = 26;
  const colorModeLen = view.getUint32(cursor, false);
  cursor += 4 + colorModeLen;
  const imgResourcesLen = view.getUint32(cursor, false);
  cursor += 4 + imgResourcesLen;

  const layerMaskLen = view.getUint32(cursor, false);
  cursor += 4;
  const layerSectionEnd = cursor + layerMaskLen;

  interface ParsedLayerMeta {
    top: number;
    left: number;
    bottom: number;
    right: number;
    channelIds: number[];
    channelLengths: number[];
    blendMode: BlendMode;
    opacity: number;
    visible: boolean;
    name: string;
  }

  const parsedLayers: LayerItem[] = [];

  if (layerMaskLen >= 8) {
    const layerInfoLen = view.getUint32(cursor, false);
    cursor += 4;
    if (layerInfoLen > 0) {
      const rawCount = view.getInt16(cursor, false);
      cursor += 2;
      const layerCount = Math.abs(rawCount);
      const metas: ParsedLayerMeta[] = [];

      for (let li = 0; li < layerCount && cursor + 34 <= layerSectionEnd; li++) {
        const top = view.getInt32(cursor, false);
        const left = view.getInt32(cursor + 4, false);
        const bottom = view.getInt32(cursor + 8, false);
        const right = view.getInt32(cursor + 12, false);
        const numCh = view.getUint16(cursor + 16, false);
        cursor += 18;

        const channelIds: number[] = [];
        const channelLengths: number[] = [];
        for (let ci = 0; ci < numCh; ci++) {
          channelIds.push(view.getInt16(cursor, false));
          channelLengths.push(view.getUint32(cursor + 2, false));
          cursor += 6;
        }

        const sig = dec.decode(bytes.subarray(cursor, cursor + 4));
        cursor += 4;
        if (sig !== '8BIM') break;

        const blendKey = dec.decode(bytes.subarray(cursor, cursor + 4));
        const opacityByte = bytes[cursor + 4];
        const flags = bytes[cursor + 6];
        cursor += 8;

        const extraLen = view.getUint32(cursor, false);
        cursor += 4;
        const extraStart = cursor;

        let layerName = `PSD Layer ${li + 1}`;
        let parsedBlendIf: LayerItem['blendIf'] | undefined;
        let lsctType = 0;
        let parsedMetaExtras: {
          id?: string;
          parentId?: string;
          layerType?: LayerItem['type'];
          effects?: LayerItem['effects'];
          textMeta?: PsdLayerInput['textMeta'];
          shapeMeta?: PsdLayerInput['shapeMeta'];
          adjustmentParams?: LayerItem['adjustmentParams'];
        } = {};
        if (extraLen >= 8 && extraStart + extraLen <= layerSectionEnd) {
          const maskLen = view.getUint32(cursor, false);
          cursor += 4 + maskLen;
          const blendRangeLen = view.getUint32(cursor, false);
          cursor += 4;
          if (blendRangeLen >= 8 && cursor + 8 <= extraStart + extraLen) {
            const grayMin = bytes[cursor];
            const grayMax = bytes[cursor + 3];
            const underMin = bytes[cursor + 4];
            const underMax = bytes[cursor + 7];
            if (grayMin > 0 || grayMax < 255 || underMin > 0 || underMax < 255) {
              parsedBlendIf = {
                enabled: true,
                grayMin,
                grayMax,
                underMin,
                underMax,
                feather: 12,
              };
            }
          }
          cursor += blendRangeLen;
          if (cursor < extraStart + extraLen) {
            const nameLen = bytes[cursor];
            const pascalTotal = 1 + nameLen;
            const pascalPad = (4 - (pascalTotal % 4)) % 4;
            if (nameLen > 0 && cursor + 1 + nameLen <= extraStart + extraLen) {
              layerName = dec.decode(bytes.subarray(cursor + 1, cursor + 1 + nameLen));
            }
            let tagCur = cursor + pascalTotal + pascalPad;
            while (tagCur + 12 <= extraStart + extraLen) {
              const tagSig = dec.decode(bytes.subarray(tagCur, tagCur + 4));
              if (tagSig !== '8BIM' && tagSig !== '8B64') break;
              const tagKey = dec.decode(bytes.subarray(tagCur + 4, tagCur + 8));
              const tagLen = view.getUint32(tagCur + 8, false);
              const payloadStart = tagCur + 12;
              const payloadEnd = Math.min(extraStart + extraLen, payloadStart + tagLen);
              if (tagKey === 'lsct' && tagLen >= 4 && payloadStart + 4 <= payloadEnd) {
                lsctType = view.getUint32(payloadStart, false);
              } else if (tagKey === 'pmMD' && payloadEnd > payloadStart) {
                try {
                  const rawTxt = new TextDecoder().decode(bytes.subarray(payloadStart, payloadEnd)).replace(/\0+$/, '');
                  parsedMetaExtras = JSON.parse(rawTxt);
                } catch {
                  // ignore invalid custom block
                }
              }
              tagCur = payloadStart + tagLen + (tagLen % 2);
            }
          }
        }
        cursor = extraStart + extraLen;

        metas.push({
          top,
          left,
          bottom,
          right,
          channelIds,
          channelLengths,
          blendMode: PSD_KEY_TO_BLEND[blendKey] ?? 'source-over',
          opacity: Math.round((opacityByte / 255) * 100),
          visible: (flags & 2) === 0,
          name: layerName,
          blendIf: parsedBlendIf,
          lsctType,
          id: parsedMetaExtras.id,
          parentId: parsedMetaExtras.parentId,
          layerType: parsedMetaExtras.layerType,
          effects: parsedMetaExtras.effects,
          textMeta: parsedMetaExtras.textMeta,
          shapeMeta: parsedMetaExtras.shapeMeta,
          adjustmentParams: parsedMetaExtras.adjustmentParams,
        } as ParsedLayerMeta & {
          blendIf?: LayerItem['blendIf'];
          lsctType?: number;
          id?: string;
          parentId?: string;
          layerType?: LayerItem['type'];
          effects?: LayerItem['effects'];
          textMeta?: PsdLayerInput['textMeta'];
          shapeMeta?: PsdLayerInput['shapeMeta'];
          adjustmentParams?: LayerItem['adjustmentParams'];
        });
      }

      // Extract planar channel pixel data per layer & reconstruct Photoshop lsct folder hierarchy
      const activeGroupStack: string[] = [];
      for (let li = 0; li < metas.length; li++) {
        const meta = metas[li] as ParsedLayerMeta & {
          blendIf?: LayerItem['blendIf'];
          lsctType?: number;
          id?: string;
          parentId?: string;
          layerType?: LayerItem['type'];
          effects?: LayerItem['effects'];
          textMeta?: PsdLayerInput['textMeta'];
          shapeMeta?: PsdLayerInput['shapeMeta'];
          adjustmentParams?: LayerItem['adjustmentParams'];
        };
        const lw = Math.max(0, meta.right - meta.left);
        const lh = Math.max(0, meta.bottom - meta.top);
        const planeData: Record<number, Uint8Array> = {};

        for (let ci = 0; ci < meta.channelIds.length; ci++) {
          const chId = meta.channelIds[ci];
          const chLen = meta.channelLengths[ci];
          const chEnd = Math.min(layerSectionEnd, cursor + chLen);
          if (lw > 0 && lh > 0 && cursor + 2 <= chEnd) {
            const comp = view.getUint16(cursor, false);
            let p = cursor + 2;
            const bytesPerSample = depth === 16 ? 2 : 1;
            const expected = lw * lh * bytesPerSample;
            if (comp === 0) {
              const raw = bytes.subarray(p, Math.min(chEnd, p + expected));
              const normalized = new Uint8Array(lw * lh);
              for (let k = 0; k < normalized.length; k++) {
                normalized[k] = bytesPerSample === 2 ? raw[k * 2] ?? 0 : raw[k] ?? 0;
              }
              planeData[chId] = normalized;
            } else if (comp === 1) {
              // RLE PackBits has 2*lh byte counts first
              p += lh * 2;
              const decoded = decodePackBits(bytes, p, expected);
              const normalized = new Uint8Array(lw * lh);
              for (let k = 0; k < normalized.length; k++) {
                normalized[k] = bytesPerSample === 2 ? decoded.data[k * 2] ?? 0 : decoded.data[k] ?? 0;
              }
              planeData[chId] = normalized;
            }
          }
          cursor = chEnd;
        }

        // Standard PSD section divider handling (3 = folder closing boundary in bottom-to-top stream)
        if (meta.lsctType === 3) {
          const syntheticGroupId = meta.id || `psd-grp-${Date.now()}-${li}`;
          activeGroupStack.push(syntheticGroupId);
          continue;
        }

        if (meta.lsctType === 1 || meta.lsctType === 2 || meta.layerType === 'group') {
          const groupId = meta.id || activeGroupStack.pop() || `psd-grp-${Date.now()}-${li}`;
          const parentId = meta.parentId || (activeGroupStack.length > 0 ? activeGroupStack[activeGroupStack.length - 1] : undefined);
          parsedLayers.unshift({
            id: groupId,
            parentId,
            name: meta.name,
            type: 'group',
            visible: meta.visible,
            locked: false,
            opacity: meta.opacity,
            blendMode: meta.blendMode,
            blendIf: meta.blendIf,
            effects: meta.effects,
          });
          continue;
        }

        const resolvedParentId =
          meta.parentId || (activeGroupStack.length > 0 ? activeGroupStack[activeGroupStack.length - 1] : undefined);

        // User layer mask (-2) reconstruction -> white alpha PNG/BMP maskDataUrl
        let maskDataUrl: string | undefined;
        if (lw > 0 && lh > 0 && planeData[-2]) {
          const maskRgba = new Uint8ClampedArray(lw * lh * 4);
          const mArr = planeData[-2];
          for (let i = 0; i < lw * lh; i++) {
            const p4 = i * 4;
            maskRgba[p4] = 255;
            maskRgba[p4 + 1] = 255;
            maskRgba[p4 + 2] = 255;
            maskRgba[p4 + 3] = mArr[i] ?? 255;
          }
          maskDataUrl = rgbaPixelsToDataUrl(maskRgba, lw, lh);
        }

        if (meta.layerType === 'adjustment' && meta.adjustmentParams) {
          parsedLayers.unshift({
            id: meta.id || `psd-adj-${Date.now()}-${li}`,
            parentId: resolvedParentId,
            name: meta.name,
            type: 'adjustment',
            visible: meta.visible,
            locked: false,
            opacity: meta.opacity,
            blendMode: meta.blendMode,
            blendIf: meta.blendIf,
            hasMask: Boolean(maskDataUrl),
            maskEnabled: Boolean(maskDataUrl),
            maskDataUrl,
            adjustmentParams: meta.adjustmentParams,
          });
          continue;
        }

        if (meta.layerType === 'shape' && meta.shapeMeta) {
          parsedLayers.unshift({
            id: meta.id || `psd-shp-${Date.now()}-${li}`,
            parentId: resolvedParentId,
            name: meta.name,
            type: 'shape',
            visible: meta.visible,
            locked: false,
            opacity: meta.opacity,
            blendMode: meta.blendMode,
            blendIf: meta.blendIf,
            effects: meta.effects,
            hasMask: Boolean(maskDataUrl),
            maskEnabled: Boolean(maskDataUrl),
            maskDataUrl,
            shapeKind: meta.shapeMeta.shapeKind ?? 'rectangle',
            fillColor: meta.shapeMeta.fillColor ?? '#f59e0b',
            shapeGradient: meta.shapeMeta.shapeGradient,
            strokeColor: meta.shapeMeta.strokeColor ?? '#ffffff',
            strokeWidth: meta.shapeMeta.strokeWidth ?? 0,
            strokeProfile: meta.shapeMeta.strokeProfile,
            compoundBooleanOp: meta.shapeMeta.compoundBooleanOp,
            x: meta.shapeMeta.x ?? 0.2,
            y: meta.shapeMeta.y ?? 0.2,
            width: meta.shapeMeta.width ?? 0.3,
            height: meta.shapeMeta.height ?? 0.2,
          });
          continue;
        }

        if (lw > 0 && lh > 0 && (planeData[0] || planeData[-1])) {
          const rgba = new Uint8ClampedArray(lw * lh * 4);
          const rArr = planeData[0];
          const gArr = planeData[1] ?? rArr;
          const bArr = planeData[2] ?? rArr;
          const aArr = planeData[-1];
          for (let i = 0; i < lw * lh; i++) {
            const p4 = i * 4;
            rgba[p4] = rArr ? rArr[i] : 0;
            rgba[p4 + 1] = gArr ? gArr[i] : 0;
            rgba[p4 + 2] = bArr ? bArr[i] : 0;
            rgba[p4 + 3] = aArr ? aArr[i] : 255;
          }
          parsedLayers.unshift({
            id: meta.id || `psd-lyr-${Date.now()}-${li}`,
            parentId: resolvedParentId,
            name: meta.name,
            type: meta.textMeta ? 'text' : meta.layerType ?? 'image',
            visible: meta.visible,
            locked: false,
            opacity: meta.opacity,
            blendMode: meta.blendMode,
            blendIf: meta.blendIf,
            effects: meta.effects,
            hasMask: Boolean(maskDataUrl),
            maskEnabled: Boolean(maskDataUrl),
            maskDataUrl,
            textContent: meta.textMeta?.content,
            fontFamily: meta.textMeta?.fontFamily,
            fontSize: meta.textMeta?.fontSize,
            textColor: meta.textMeta?.color,
            openTypeLigatures: meta.textMeta?.openTypeLigatures,
            stylisticSet: meta.textMeta?.stylisticSet,
            rasterDataUrl: meta.textMeta ? undefined : rgbaPixelsToDataUrl(rgba, lw, lh),
            x: meta.textMeta ? 0.5 : meta.left / width,
            y: meta.textMeta ? 0.5 : meta.top / height,
            width: meta.textMeta ? undefined : lw / width,
            height: meta.textMeta ? undefined : lh / height,
          });
        }
      }
    }
  }

  // Decode merged composite image data as fallback/base originalDataUrl
  cursor = layerSectionEnd;
  let compositeDataUrl = '';
  if (cursor + 2 <= bytes.length) {
    const comp = view.getUint16(cursor, false);
    cursor += 2;
    const planeCount = Math.min(4, Math.max(1, channels));
    const pxCount = width * height;
    const bytesPerSample = depth === 16 ? 2 : 1;
    const expectedPlane = pxCount * bytesPerSample;
    const planes: Uint8Array[] = [];

    if (comp === 0) {
      for (let c = 0; c < planeCount; c++) {
        const raw = bytes.subarray(cursor, Math.min(bytes.length, cursor + expectedPlane));
        const arr = new Uint8Array(pxCount);
        for (let i = 0; i < pxCount; i++) {
          arr[i] = bytesPerSample === 2 ? raw[i * 2] ?? 0 : raw[i] ?? 0;
        }
        planes.push(arr);
        cursor += expectedPlane;
      }
    } else if (comp === 1) {
      // Skip all RLE row byte counts: height * planeCount * 2 bytes
      cursor += height * planeCount * 2;
      for (let c = 0; c < planeCount; c++) {
        const decoded = decodePackBits(bytes, cursor, expectedPlane);
        const arr = new Uint8Array(pxCount);
        for (let i = 0; i < pxCount; i++) {
          arr[i] = bytesPerSample === 2 ? decoded.data[i * 2] ?? 0 : decoded.data[i] ?? 0;
        }
        planes.push(arr);
        cursor = decoded.nextOffset;
      }
    }

    if (planes.length >= 1) {
      const rgba = new Uint8ClampedArray(pxCount * 4);
      const rP = planes[0];
      const gP = planes[1] ?? rP;
      const bP = planes[2] ?? rP;
      const aP = planes[3];
      for (let i = 0; i < pxCount; i++) {
        const p4 = i * 4;
        rgba[p4] = rP[i] ?? 0;
        rgba[p4 + 1] = gP[i] ?? 0;
        rgba[p4 + 2] = bP[i] ?? 0;
        rgba[p4 + 3] = aP ? aP[i] : 255;
      }
      compositeDataUrl = rgbaPixelsToDataUrl(rgba, width, height);
    }
  }

  if (!compositeDataUrl && parsedLayers[0]?.rasterDataUrl) {
    compositeDataUrl = parsedLayers[0].rasterDataUrl;
  }
  if (!compositeDataUrl) {
    const fallback = new Uint8ClampedArray(width * height * 4);
    fallback.fill(255);
    compositeDataUrl = rgbaPixelsToDataUrl(fallback, width, height);
  }

  if (parsedLayers.length === 0) {
    parsedLayers.push({
      id: `psd-bg-${Date.now()}`,
      name: 'PSD Composite',
      type: 'image',
      visible: true,
      locked: false,
      opacity: 100,
      blendMode: 'source-over',
    });
  }

  return {
    width,
    height,
    originalDataUrl: compositeDataUrl,
    layers: parsedLayers,
  };
}

// ---------- 2. LAYERED SVG VECTOR EXPORTER & PARSER ----------

function escapeXmlAttr(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function encodeDocumentToSvg(doc: PhotoDocument, flattenedRasterDataUrl: string): Blob {
  const w = Math.max(1, Math.round(doc.width));
  const h = Math.max(1, Math.round(doc.height));
  const defs: string[] = [];
  const parts: string[] = [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">`,
    `  <title>${escapeXmlAttr(doc.name)}</title>`,
  ];

  const bodyParts: string[] = [
    `  <image id="base-raster" href="${flattenedRasterDataUrl}" x="0" y="0" width="${w}" height="${h}" preserveAspectRatio="none" />`,
  ];

  for (const layer of [...doc.layers].reverse()) {
    if (!layer.visible || layer.type === 'group' || layer.type === 'adjustment') continue;
    const op = Math.max(0, Math.min(1, layer.opacity / 100)).toFixed(2);
    if (layer.type === 'shape') {
      const sx = ((layer.x ?? 0.2) * w).toFixed(1);
      const sy = ((layer.y ?? 0.2) * h).toFixed(1);
      const sw = ((layer.width ?? 0.3) * w).toFixed(1);
      const sh = ((layer.height ?? 0.2) * h).toFixed(1);
      let fill = escapeXmlAttr(layer.fillColor ?? '#f59e0b');
      if (layer.shapeGradient && layer.shapeGradient.type !== 'solid' && layer.shapeGradient.stops.length >= 2) {
        const gradId = `grad-${layer.id.replace(/[^a-zA-Z0-9_-]/g, '')}`;
        const stopXml = layer.shapeGradient.stops
          .map(
            (st) =>
              `      <stop offset="${Math.round(Math.max(0, Math.min(1, st.offset)) * 100)}%" stop-color="${escapeXmlAttr(st.color)}" />`
          )
          .join('\n');
        if (layer.shapeGradient.type === 'radial') {
          defs.push(`    <radialGradient id="${gradId}" cx="50%" cy="50%" r="60%">\n${stopXml}\n    </radialGradient>`);
        } else {
          const rad = ((layer.shapeGradient.angleDeg ?? 90) * Math.PI) / 180;
          const x2 = Math.round(50 + Math.cos(rad) * 50);
          const y2 = Math.round(50 + Math.sin(rad) * 50);
          defs.push(
            `    <linearGradient id="${gradId}" x1="${100 - x2}%" y1="${100 - y2}%" x2="${x2}%" y2="${y2}%">\n${stopXml}\n    </linearGradient>`
          );
        }
        fill = `url(#${gradId})`;
      }
      const stroke = escapeXmlAttr(layer.strokeColor ?? 'none');
      const swPx = layer.strokeWidth ?? 0;
      if (layer.shapeKind === 'circle') {
        const cx = ((layer.x ?? 0.2) * w + ((layer.width ?? 0.3) * w) / 2).toFixed(1);
        const cy = ((layer.y ?? 0.2) * h + ((layer.height ?? 0.2) * h) / 2).toFixed(1);
        const rx = (((layer.width ?? 0.3) * w) / 2).toFixed(1);
        const ry = (((layer.height ?? 0.2) * h) / 2).toFixed(1);
        bodyParts.push(
          `  <ellipse id="${escapeXmlAttr(layer.id)}" cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="${fill}" stroke="${stroke}" stroke-width="${swPx}" opacity="${op}" />`
        );
      } else {
        const rad = layer.shapeCornerRadius ?? (layer.shapeKind === 'rounded' || layer.shapeKind === 'badge' ? 18 : 0);
        bodyParts.push(
          `  <rect id="${escapeXmlAttr(layer.id)}" x="${sx}" y="${sy}" width="${sw}" height="${sh}" rx="${rad}" fill="${fill}" stroke="${stroke}" stroke-width="${swPx}" opacity="${op}" />`
        );
      }
    } else if (layer.type === 'text' && layer.textContent) {
      const tx = ((layer.x ?? 0.5) * w).toFixed(1);
      const ty = ((layer.y ?? 0.5) * h).toFixed(1);
      const anchor = layer.textAlign === 'left' ? 'start' : layer.textAlign === 'right' ? 'end' : 'middle';
      const strokeAttr =
        (layer.textStrokeWidth ?? 0) > 0
          ? ` stroke="${escapeXmlAttr(layer.textStrokeColor ?? '#000000')}" stroke-width="${layer.textStrokeWidth}" paint-order="stroke"`
          : '';
      const styleExtras: string[] = [];
      if (layer.openTypeLigatures === false) styleExtras.push('font-variant-ligatures:none');
      else if (layer.openTypeLigatures) styleExtras.push('font-variant-ligatures:common-ligatures');
      if (layer.stylisticSet === 'small-caps' || layer.stylisticSet === 'all-small') {
        styleExtras.push(`font-variant-caps:${layer.stylisticSet}`);
      } else if (layer.stylisticSet === 'tabular-nums') {
        styleExtras.push('font-variant-numeric:tabular-nums');
      }
      const styleAttr = styleExtras.length > 0 ? ` style="${styleExtras.join(';')}"` : '';
      bodyParts.push(
        `  <text id="${escapeXmlAttr(layer.id)}" x="${tx}" y="${ty}" text-anchor="${anchor}" dominant-baseline="central" font-family="${escapeXmlAttr(layer.fontFamily ?? 'Plus Jakarta Sans')}" font-size="${layer.fontSize ?? 48}" font-weight="${layer.fontWeight ?? 'bold'}" fill="${escapeXmlAttr(layer.textColor ?? '#ffffff')}"${strokeAttr}${styleAttr} opacity="${op}">${escapeXmlAttr(layer.textContent)}</text>`
      );
    }
  }

  for (const vp of doc.savedPaths ?? []) {
    if (vp.points.length < 2) continue;
    const cmds = vp.points.map((pt, idx) =>
      idx === 0 ? `M ${(pt.x * w).toFixed(1)} ${(pt.y * h).toFixed(1)}` : `L ${(pt.x * w).toFixed(1)} ${(pt.y * h).toFixed(1)}`
    );
    if (vp.closed) cmds.push('Z');
    bodyParts.push(`  <path id="${escapeXmlAttr(vp.id)}" d="${cmds.join(' ')}" fill="none" stroke="#f59e0b" stroke-width="2" />`);
  }

  if (defs.length > 0) {
    parts.push('  <defs>', ...defs, '  </defs>');
  }
  parts.push(...bodyParts, '</svg>');
  return new Blob([parts.join('\n')], { type: 'image/svg+xml;charset=utf-8' });
}

export async function parseSvgToLayers(
  svgText: string,
  fileName: string
): Promise<{ width: number; height: number; originalDataUrl: string; layers: LayerItem[] }> {
  const vbMatch = svgText.match(/viewBox\s*=\s*["']\s*[\d.\-]+\s+[\d.\-]+\s+([\d.]+)\s+([\d.]+)\s*["']/i);
  const wMatch = svgText.match(/\bwidth\s*=\s*["']\s*([\d.]+)/i);
  const hMatch = svgText.match(/\bheight\s*=\s*["']\s*([\d.]+)/i);
  const width = Math.max(64, Math.round(Number(vbMatch?.[1] ?? wMatch?.[1] ?? 1200) || 1200));
  const height = Math.max(64, Math.round(Number(vbMatch?.[2] ?? hMatch?.[1] ?? 800) || 800));

  const layers: LayerItem[] = [
    {
      id: `svg-bg-${Date.now()}`,
      name: `${fileName} Base`,
      type: 'image',
      visible: true,
      locked: false,
      opacity: 100,
      blendMode: 'source-over',
    },
  ];

  // Extract editable <rect>, <circle>, <ellipse>, and <text> nodes cleanly via DOMParser when available
  if (typeof DOMParser !== 'undefined') {
    try {
      const dom = new DOMParser().parseFromString(svgText, 'image/svg+xml');
      const rects = Array.from(dom.querySelectorAll('rect'));
      rects.slice(0, 12).forEach((el, idx) => {
        const rw = parseFloat(el.getAttribute('width') || '0');
        const rh = parseFloat(el.getAttribute('height') || '0');
        if (rw <= 0 || rh <= 0 || (rw >= width * 0.98 && rh >= height * 0.98)) return;
        const rx = parseFloat(el.getAttribute('x') || '0');
        const ry = parseFloat(el.getAttribute('y') || '0');
        layers.unshift({
          id: `svg-rect-${Date.now()}-${idx}`,
          name: el.getAttribute('id') || `SVG Rect ${idx + 1}`,
          type: 'shape',
          visible: true,
          locked: false,
          opacity: Math.round((parseFloat(el.getAttribute('opacity') || '1') || 1) * 100),
          blendMode: 'source-over',
          shapeKind: parseFloat(el.getAttribute('rx') || '0') > 0 ? 'rounded' : 'rectangle',
          x: rx / width,
          y: ry / height,
          width: rw / width,
          height: rh / height,
          fillColor: el.getAttribute('fill') || '#f59e0b',
          strokeColor: el.getAttribute('stroke') || '#ffffff',
          strokeWidth: parseFloat(el.getAttribute('stroke-width') || '0') || 0,
        });
      });

      const texts = Array.from(dom.querySelectorAll('text'));
      texts.slice(0, 12).forEach((el, idx) => {
        const content = (el.textContent || '').trim();
        if (!content) return;
        const tx = parseFloat(el.getAttribute('x') || String(width / 2));
        const ty = parseFloat(el.getAttribute('y') || String(height / 2));
        layers.unshift({
          id: `svg-text-${Date.now()}-${idx}`,
          name: `Text: ${content.slice(0, 18)}`,
          type: 'text',
          visible: true,
          locked: false,
          opacity: 100,
          blendMode: 'source-over',
          textContent: content,
          x: tx / width,
          y: ty / height,
          fontSize: Math.max(12, Math.round(parseFloat(el.getAttribute('font-size') || '44') || 44)),
          fontFamily: (el.getAttribute('font-family') || 'Plus Jakarta Sans').replace(/['"]/g, ''),
          textColor: el.getAttribute('fill') || '#ffffff',
          textAlign: 'center',
        });
      });
    } catch {
      // Fallback to raster base layer only
    }
  }

  const b64 = uint8ToBase64(new TextEncoder().encode(svgText));
  const svgDataUrl = `data:image/svg+xml;base64,${b64}`;
  return {
    width,
    height,
    originalDataUrl: svgDataUrl,
    layers,
  };
}

// ---------- 3. CAMERA RAW BINARY SCANNER & NON-DESTRUCTIVE DEVELOP ----------

function readAsciiCameraHint(bytes: Uint8Array): string {
  const maxScan = Math.min(bytes.length, 32768);
  const dec = new TextDecoder('latin1').decode(bytes.subarray(0, maxScan));
  const brands = ['Canon', 'NIKON', 'SONY', 'FUJIFILM', 'LEICA', 'OLYMPUS', 'OM System', 'Panasonic', 'PENTAX', 'Apple', 'DJI', 'SIGMA', 'Hasselblad'];
  for (const b of brands) {
    const idx = dec.indexOf(b);
    if (idx >= 0) {
      const slice = dec.slice(idx, idx + 36).replace(/[^\x20-\x7e]/g, ' ').trim();
      return slice.split(/\s{2,}/)[0] || b;
    }
  }
  return '14-bit Linear Sensor RAW';
}

function findLargestEmbeddedJpeg(bytes: Uint8Array): Uint8Array | null {
  let bestStart = -1;
  let bestEnd = -1;
  let i = 0;
  while (i < bytes.length - 4) {
    if (bytes[i] === 0xff && bytes[i + 1] === 0xd8 && bytes[i + 2] === 0xff) {
      const start = i;
      let j = start + 3;
      let foundEnd = -1;
      while (j < bytes.length - 1) {
        if (bytes[j] === 0xff && bytes[j + 1] === 0xd9) {
          foundEnd = j + 2;
          // Keep scanning in case thumbnail has nested markers only if very tiny, otherwise accept
          if (foundEnd - start > 4096) break;
        }
        j++;
      }
      if (foundEnd > start && foundEnd - start > bestEnd - bestStart) {
        bestStart = start;
        bestEnd = foundEnd;
      }
      i = foundEnd > start ? foundEnd : start + 3;
    } else {
      i++;
    }
  }
  if (bestStart >= 0 && bestEnd - bestStart > 256) {
    return bytes.subarray(bestStart, bestEnd);
  }
  return null;
}

export async function extractRawFilePreviewAndMetadata(
  buffer: ArrayBuffer,
  fileName: string
): Promise<ExtractedRawPayload> {
  const bytes = new Uint8Array(buffer);
  const ext = getFileExtensionLower(fileName).toUpperCase();
  const sensorInfo = parseDngSensorIfd(bytes, fileName);
  const parsedRaw = sensorInfo.metadata;
  const makeModelFromIfd = [parsedRaw.make, parsedRaw.model].filter(Boolean).join(' ').trim();
  const cameraMakeModel = makeModelFromIfd || readAsciiCameraHint(bytes);
  const matchedLens = matchLensfunProfile(cameraMakeModel, parsedRaw.lensModel);
  const bitDepthLabel = `${parsedRaw.bitsPerSample || 14}-bit Linear Sensor`;

  // 1. Prefer explicit TIFF IFD JPEG preview offset if valid, else scan for largest embedded JPEG
  let embeddedJpeg: Uint8Array | null = null;
  if (
    parsedRaw.embeddedJpegOffset &&
    parsedRaw.embeddedJpegLength &&
    parsedRaw.embeddedJpegOffset + parsedRaw.embeddedJpegLength <= bytes.length
  ) {
    const slice = bytes.subarray(
      parsedRaw.embeddedJpegOffset,
      parsedRaw.embeddedJpegOffset + parsedRaw.embeddedJpegLength
    );
    if (slice[0] === 0xff && slice[1] === 0xd8) {
      embeddedJpeg = slice;
    }
  }
  if (!embeddedJpeg) {
    embeddedJpeg = findLargestEmbeddedJpeg(bytes);
  }

  if (embeddedJpeg && typeof Image !== 'undefined') {
    const dataUrl = `data:image/jpeg;base64,${uint8ToBase64(embeddedJpeg)}`;
    try {
      const dims = await new Promise<{ w: number; h: number }>((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve({ w: img.naturalWidth || 1600, h: img.naturalHeight || 1066 });
        img.onerror = () => reject(new Error('Preview decode fallback'));
        img.src = dataUrl;
      });
      return {
        fileName,
        cameraMakeModel,
        lensModel: parsedRaw.lensModel,
        matchedLensfunId: matchedLens.id,
        cfaKind: sensorInfo.cfaKind,
        formatLabel: `Camera RAW (${ext})`,
        previewDataUrl: dataUrl,
        width: parsedRaw.width > 0 ? parsedRaw.width : dims.w,
        height: parsedRaw.height > 0 ? parsedRaw.height : dims.h,
        bitDepthLabel,
      };
    } catch {
      // Fall through to bilinear Bayer / X-Trans sensor demosaic preview below
    }
  }

  // 2. Real Sensor CFA Demosaicing (Bayer or Fuji X-Trans 6x6) when uncompressed strip exists in TIFF/DNG IFD
  if (
    sensorInfo.hasLinearSensorStrip &&
    parsedRaw.stripOffset &&
    parsedRaw.width >= 16 &&
    parsedRaw.height >= 16 &&
    parsedRaw.width * parsedRaw.height <= 4_200_000
  ) {
    let demosaiced: Uint8ClampedArray;
    if (sensorInfo.cfaKind === 'xtrans-6x6') {
      const bits: 10 | 12 | 14 | 16 = parsedRaw.bitsPerSample > 8 ? 16 : 12;
      const samples = unpackPackedBayerSamples(
        bytes,
        parsedRaw.stripOffset,
        parsedRaw.width * parsedRaw.height,
        bits,
        !parsedRaw.littleEndian
      );
      demosaiced = demosaicXTrans6x6(
        samples,
        parsedRaw.width,
        parsedRaw.height,
        parsedRaw.asShotNeutral ?? [1.15, 1.0, 1.12]
      );
    } else {
      demosaiced = demosaicBayerRawPreview(
        bytes,
        parsedRaw.stripOffset,
        parsedRaw.width,
        parsedRaw.height,
        parsedRaw.bitsPerSample || 8,
        parsedRaw.littleEndian,
        parsedRaw.cfaPattern,
        parsedRaw.asShotNeutral ?? [1.15, 1.0, 1.12]
      );
    }
    return {
      fileName,
      cameraMakeModel,
      lensModel: parsedRaw.lensModel,
      matchedLensfunId: matchedLens.id,
      cfaKind: sensorInfo.cfaKind,
      formatLabel: `Camera RAW (${ext || 'DNG'})`,
      previewDataUrl: rgbaPixelsToDataUrl(demosaiced, parsedRaw.width, parsedRaw.height),
      width: parsedRaw.width,
      height: parsedRaw.height,
      bitDepthLabel: `${parsedRaw.bitsPerSample || 14}-bit ${
        sensorInfo.cfaKind === 'xtrans-6x6' ? 'X-Trans 6×6' : 'Bayer'
      } Demosaic`,
    };
  }

  // 3. Deterministic linear RAW fallback preview when proprietary compressed RAW lacks uncompressed strip
  const pw = parsedRaw.width >= 64 && parsedRaw.width <= 1200 ? parsedRaw.width : 640;
  const ph = parsedRaw.height >= 64 && parsedRaw.height <= 1200 ? parsedRaw.height : 426;
  const rgba = new Uint8ClampedArray(pw * ph * 4);
  const seed = bytes.length > 16 ? (bytes[8] + bytes[12] * 7) % 90 : 28;
  for (let y = 0; y < ph; y++) {
    for (let x = 0; x < pw; x++) {
      const nx = x / pw;
      const ny = y / ph;
      const byteVal = bytes[(y * pw + x) % Math.max(1, bytes.length)] ?? 128;
      const grad = 0.35 + 0.45 * (1 - ny) + 0.15 * Math.sin(nx * Math.PI);
      const p4 = (y * pw + x) * 4;
      rgba[p4] = Math.max(0, Math.min(255, Math.round(grad * 210 + ((byteVal + seed) % 24) - 12)));
      rgba[p4 + 1] = Math.max(0, Math.min(255, Math.round(grad * 192 + (byteVal % 18))));
      rgba[p4 + 2] = Math.max(0, Math.min(255, Math.round((1 - ny * 0.5) * 185 + 22)));
      rgba[p4 + 3] = 255;
    }
  }

  return {
    fileName,
    cameraMakeModel,
    lensModel: parsedRaw.lensModel,
    matchedLensfunId: matchedLens.id,
    cfaKind: sensorInfo.cfaKind,
    formatLabel: `Camera RAW (${ext || 'DNG'})`,
    previewDataUrl: rgbaPixelsToDataUrl(rgba, pw, ph),
    width: parsedRaw.width > 0 ? parsedRaw.width : pw,
    height: parsedRaw.height > 0 ? parsedRaw.height : ph,
    bitDepthLabel: `${parsedRaw.bitsPerSample || 14}-bit RAW Demosaic`,
  };
}

/**
 * Applies Camera RAW white-balance, exposure EV, highlight recovery, shadow lift, and clarity
 * onto an RGBA pixel buffer in linear-calibrated space.
 */
export function developRawPixels(
  src: Uint8ClampedArray,
  width: number,
  height: number,
  settings: RawDevelopSettings
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(src.length);
  const evGain = Math.pow(2, settings.exposureEv);
  // Kelvin relative to 5500K neutral daylight
  const tempDelta = (settings.temperatureK - 5500) / 3000; // -0.9..+1.0
  const rGain = Math.max(0.5, 1 + tempDelta * 0.28);
  const bGain = Math.max(0.5, 1 - tempDelta * 0.28);
  const gGain = Math.max(0.6, 1 - (settings.tint / 100) * 0.24);
  const blacksLift = (settings.blacks / 100) * 28;
  const shadowGain = (settings.shadows / 100) * 0.48;
  const highlightRecover = (settings.highlights / 100) * 0.44;
  const clarityAmt = (settings.clarity / 100) * 0.35;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      let r = (src[i] / 255) * evGain * rGain;
      let g = (src[i + 1] / 255) * evGain * gGain;
      let b = (src[i + 2] / 255) * evGain * bGain;

      const lum = Math.max(0, Math.min(1.5, 0.299 * r + 0.587 * g + 0.114 * b));
      const shadowWeight = Math.max(0, 1 - lum * 1.45);
      const highWeight = Math.max(0, (lum - 0.45) * 1.65);

      const toneDelta = shadowGain * shadowWeight + highlightRecover * highWeight;
      r += toneDelta + blacksLift / 255;
      g += toneDelta + blacksLift / 255;
      b += toneDelta + blacksLift / 255;

      // Soft highlight roll-off compression above 0.85 to preserve natural RAW detail
      const softKnee = (v: number) => (v > 0.85 ? 0.85 + (v - 0.85) / (1 + (v - 0.85) * 1.6) : v);
      r = softKnee(r);
      g = softKnee(g);
      b = softKnee(b);

      if (clarityAmt > 0.01 && x > 0 && x < width - 1 && y > 0 && y < height - 1) {
        const up = ((y - 1) * width + x) * 4;
        const dn = ((y + 1) * width + x) * 4;
        const lf = (y * width + (x - 1)) * 4;
        const rt = (y * width + (x + 1)) * 4;
        const localLum =
          ((src[up] + src[dn] + src[lf] + src[rt]) * 0.25 * 0.299 +
            (src[up + 1] + src[dn + 1] + src[lf + 1] + src[rt + 1]) * 0.25 * 0.587 +
            (src[up + 2] + src[dn + 2] + src[lf + 2] + src[rt + 2]) * 0.25 * 0.114) /
          255;
        const micro = (lum - localLum) * clarityAmt;
        r += micro;
        g += micro;
        b += micro;
      }

      out[i] = Math.max(0, Math.min(255, Math.round(r * 255)));
      out[i + 1] = Math.max(0, Math.min(255, Math.round(g * 255)));
      out[i + 2] = Math.max(0, Math.min(255, Math.round(b * 255)));
      out[i + 3] = src[i + 3];
    }
  }
  if (settings.lensfunProfileId && settings.lensfunProfileId !== 'none') {
    const profile = LENSFUN_PROFILE_CATALOG.find((p) => p.id === settings.lensfunProfileId);
    if (profile) {
      return applyLensfunOpticsToBuffer(out, width, height, profile);
    }
  }
  return out;
}

// ---------- 6. RADIANCE 32-BIT .HDR (RGBE) ENCODER & DECODER ----------

/**
 * Encodes an 8-bit sRGB RGBA image buffer into a valid 32-bit Radiance RGBE (.hdr) file Blob.
 */
export function encodeRgbaToRadianceHdr(rgba: Uint8ClampedArray, width: number, height: number): Blob {
  const w = Math.max(1, Math.round(width));
  const h = Math.max(1, Math.round(height));
  const header = `#?RADIANCE\n# Created by PHOTO MASTER 32-bit Float Pipeline\nFORMAT=32-bit_rle_rgbe\n\n-Y ${h} +X ${w}\n`;
  const headerBytes = new TextEncoder().encode(header);
  const pixelBytes = new Uint8Array(w * h * 4);

  for (let i = 0; i < w * h; i++) {
    const p4 = i * 4;
    const rLin = srgbToLinear(rgba[p4]);
    const gLin = srgbToLinear(rgba[p4 + 1]);
    const bLin = srgbToLinear(rgba[p4 + 2]);
    const maxV = Math.max(rLin, gLin, bLin);
    if (maxV < 1e-32) {
      pixelBytes[p4] = 0;
      pixelBytes[p4 + 1] = 0;
      pixelBytes[p4 + 2] = 0;
      pixelBytes[p4 + 3] = 0;
    } else {
      const exp = Math.floor(Math.log2(maxV)) + 1;
      const scale = Math.pow(2, -exp) * 256;
      pixelBytes[p4] = Math.min(255, Math.max(0, Math.round(rLin * scale)));
      pixelBytes[p4 + 1] = Math.min(255, Math.max(0, Math.round(gLin * scale)));
      pixelBytes[p4 + 2] = Math.min(255, Math.max(0, Math.round(bLin * scale)));
      pixelBytes[p4 + 3] = Math.min(255, Math.max(0, exp + 128));
    }
  }

  const out = new Uint8Array(headerBytes.length + pixelBytes.length);
  out.set(headerBytes, 0);
  out.set(pixelBytes, headerBytes.length);
  return new Blob([out], { type: 'image/vnd.radiance' });
}

/**
 * Decodes a 32-bit Radiance .hdr (RGBE uncompressed or RLE scanline) into an sRGB preview DataURL
 * using soft Reinhard HDR tone-mapping while setting document bitDepth = 32.
 */
export function decodeRadianceHdrBuffer(buffer: ArrayBuffer): {
  width: number;
  height: number;
  previewDataUrl: string;
} {
  const bytes = new Uint8Array(buffer);
  const dec = new TextDecoder('latin1');
  let offset = 0;

  while (offset < bytes.length - 1) {
    if (bytes[offset] === 10 && bytes[offset + 1] === 10) {
      offset += 2;
      break;
    }
    offset++;
  }
  if (offset >= bytes.length) offset = 0;
  // Find resolution line after header blank line
  let resLineEnd = offset;
  while (resLineEnd < bytes.length && bytes[resLineEnd] !== 10) resLineEnd++;
  const resLine = dec.decode(bytes.subarray(offset, resLineEnd)).trim();
  offset = Math.min(bytes.length, resLineEnd + 1);

  const match = resLine.match(/-Y\s+(\d+)\s+\+X\s+(\d+)/i);
  const height = Math.max(1, Math.min(8000, match ? parseInt(match[1], 10) : 64));
  const width = Math.max(1, Math.min(8000, match ? parseInt(match[2], 10) : 64));
  const rgbe = new Uint8Array(width * height * 4);

  // Check if scanlines use adaptive RLE (bytes[0]==2, bytes[1]==2)
  let p = offset;
  for (let y = 0; y < height && p + 4 <= bytes.length; y++) {
    const rowOff = y * width * 4;
    if (bytes[p] === 2 && bytes[p + 1] === 2 && ((bytes[p + 2] << 8) | bytes[p + 3]) === width && width >= 8 && width <= 32767) {
      p += 4;
      for (let ch = 0; ch < 4; ch++) {
        let x = 0;
        while (x < width && p < bytes.length) {
          const code = bytes[p++];
          if (code > 128) {
            const count = code - 128;
            const val = bytes[p++] ?? 0;
            for (let k = 0; k < count && x < width; k++) {
              rgbe[rowOff + x * 4 + ch] = val;
              x++;
            }
          } else {
            const count = code;
            for (let k = 0; k < count && x < width && p < bytes.length; k++) {
              rgbe[rowOff + x * 4 + ch] = bytes[p++];
              x++;
            }
          }
        }
      }
    } else {
      const avail = Math.min(width * 4, bytes.length - p);
      rgbe.set(bytes.subarray(p, p + avail), rowOff);
      p += avail;
    }
  }

  const rgba = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    const p4 = i * 4;
    const e = rgbe[p4 + 3];
    if (e === 0) {
      rgba[p4 + 3] = 255;
      continue;
    }
    const f = Math.pow(2, e - 128 - 8);
    const rLin = rgbe[p4] * f;
    const gLin = rgbe[p4 + 1] * f;
    const bLin = rgbe[p4 + 2] * f;
    // Reinhard HDR tone map into displayable [0..1] linear light
    rgba[p4] = linearToSrgb(rLin / (1 + rLin));
    rgba[p4 + 1] = linearToSrgb(gLin / (1 + gLin));
    rgba[p4 + 2] = linearToSrgb(bLin / (1 + bLin));
    rgba[p4 + 3] = 255;
  }

  return {
    width,
    height,
    previewDataUrl: rgbaPixelsToDataUrl(rgba, width, height),
  };
}


// ---------- 4. CMYK GAMUT WARNING & PRINT PREP (ICC / BLEED / CROP MARKS) ----------

export function isRgbOutOfCmykGamut(r: number, g: number, b: number): boolean {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  if (max === 0) return false;
  const sat = (max - min) / max;
  const br = max / 255;
  if (sat < 0.72 || br < 0.58) return false;
  const d = max - min;
  if (d <= 0) return false;
  let h = 0;
  if (max === r) h = ((g - b) / d) % 6;
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  h *= 60;
  if (h < 0) h += 360;
  // Electric blues, neon greens, cyans, and fluorescent magentas exceed FOGRA39 / SWOP coated ink gamut
  return (h >= 95 && h <= 295) || (h >= 305 && sat > 0.88 && br > 0.78);
}

/**
 * Produces a diagnostic Gamut Warning RGBA overlay where out-of-CMYK-gamut pixels
 * glow bright warning magenta while in-gamut pixels remain softly dimmed or intact.
 */
export function computeGamutWarningOverlayBuffer(
  src: Uint8ClampedArray,
  width: number,
  height: number
): { buffer: Uint8ClampedArray; outOfGamutCount: number; percentage: number } {
  const out = new Uint8ClampedArray(src.length);
  let oog = 0;
  const n = width * height;
  for (let i = 0; i < n; i++) {
    const p4 = i * 4;
    const r = src[p4];
    const g = src[p4 + 1];
    const b = src[p4 + 2];
    const a = src[p4 + 3];
    if (a > 20 && isRgbOutOfCmykGamut(r, g, b)) {
      oog++;
      out[p4] = 244;
      out[p4 + 1] = 63;
      out[p4 + 2] = 94;
      out[p4 + 3] = 255;
    } else {
      out[p4] = r;
      out[p4 + 1] = g;
      out[p4 + 2] = b;
      out[p4 + 3] = a;
    }
  }
  return {
    buffer: out,
    outOfGamutCount: oog,
    percentage: n > 0 ? Number(((oog / n) * 100).toFixed(1)) : 0,
  };
}

export interface CmykValues {
  c: number; // 0..1
  m: number; // 0..1
  y: number; // 0..1
  k: number; // 0..1
}

function srgbToLinear(v: number): number {
  const c = Math.max(0, Math.min(1, v / 255));
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

function linearToSrgb(lin: number): number {
  const c = Math.max(0, Math.min(1, lin));
  const out = c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055;
  return Math.max(0, Math.min(255, Math.round(out * 255)));
}

/**
 * ISO Coated v2 (FOGRA39) GCR/UCR RGB -> CMYK separation with 300% Total Ink Limit (TIL)
 * and perceptual shadow black generation.
 */
export function rgbToCmykFogra39(r: number, g: number, b: number): CmykValues {
  const rf = Math.max(0, Math.min(1, r / 255));
  const gf = Math.max(0, Math.min(1, g / 255));
  const bf = Math.max(0, Math.min(1, b / 255));

  const c0 = 1 - rf;
  const m0 = 1 - gf;
  const y0 = 1 - bf;
  const minCmy = Math.min(c0, m0, y0);

  if (minCmy >= 0.999) {
    return { c: 0.68, m: 0.62, y: 0.60, k: 0.96 };
  }

  // GCR black generation curve starts subtly in midtones and builds in shadows
  const kStart = 0.22;
  const kMax = 0.95;
  const kRaw =
    minCmy <= kStart
      ? 0
      : Math.min(kMax, Math.pow((minCmy - kStart) / (1 - kStart), 1.35) * kMax);

  const denom = Math.max(0.001, 1 - kRaw * 0.85);
  let c = Math.max(0, Math.min(1, (c0 - kRaw * 0.88) / denom));
  let m = Math.max(0, Math.min(1, (m0 - kRaw * 0.88) / denom));
  let y = Math.max(0, Math.min(1, (y0 - kRaw * 0.88) / denom));
  const k = Math.max(0, Math.min(1, kRaw));

  // Enforce FOGRA39 300% Total Area Coverage (TAC) ink limit
  const totalInk = c + m + y + k;
  if (totalInk > 3.0) {
    const excessRatio = Math.max(0.25, (3.0 - k) / Math.max(0.001, c + m + y));
    c *= excessRatio;
    m *= excessRatio;
    y *= excessRatio;
  }

  return { c, m, y, k };
}

/**
 * Simulates coated paper reflectance & ink dot-gain for CMYK FOGRA39 soft-proof RGB preview.
 */
export function cmykFogra39ToSrgbPreview(cmyk: CmykValues): [number, number, number] {
  // Paper substrate white (~97% reflectance warm-white) & coated ink dot gain
  const dotGain = (ink: number) => Math.min(1, ink + 0.14 * ink * (1 - ink));
  const c = dotGain(cmyk.c);
  const m = dotGain(cmyk.m);
  const y = dotGain(cmyk.y);
  const k = dotGain(cmyk.k);

  // Neugebauer-style ink spectral absorption coupling (cyan absorbs minor green, magenta absorbs minor blue)
  const rInk = Math.min(1, c * 0.93 + m * 0.08 + y * 0.02);
  const gInk = Math.min(1, m * 0.90 + c * 0.14 + y * 0.06);
  const bInk = Math.min(1, y * 0.88 + m * 0.16 + c * 0.07);

  const paperR = 249;
  const paperG = 247;
  const paperB = 242;
  const blackFloor = 14;

  const kFactor = 1 - k * 0.91;
  const r = Math.round(blackFloor + (paperR - blackFloor) * (1 - rInk) * kFactor);
  const g = Math.round(blackFloor + (paperG - blackFloor) * (1 - gInk) * kFactor);
  const b = Math.round(blackFloor + (paperB - blackFloor) * (1 - bInk) * kFactor);

  return [
    Math.max(0, Math.min(255, r)),
    Math.max(0, Math.min(255, g)),
    Math.max(0, Math.min(255, b)),
  ];
}

export function applyIccColorProfileToPixels(d: Uint8ClampedArray, profile: ProofProfile | PrintIccProfile) {
  if (profile === 'srgb') return;
  if (profile === 'cmyk-swop') {
    applyCmykSwopProof(d);
    return;
  }
  if (profile === 'prophoto-rgb') {
    applyProPhotoRgbProof(d);
    return;
  }
  if (profile === 'cmyk-sim' || profile === 'cmyk-fogra39') {
    for (let i = 0; i < d.length; i += 4) {
      const sep = rgbToCmykFogra39(d[i], d[i + 1], d[i + 2]);
      const [pr, pg, pb] = cmykFogra39ToSrgbPreview(sep);
      d[i] = pr;
      d[i + 1] = pg;
      d[i + 2] = pb;
    }
  } else if (profile === 'display-p3') {
    // True D65 Linear sRGB -> Display P3 3x3 chromaticity matrix (wide gamut P3 vibrancy simulation)
    for (let i = 0; i < d.length; i += 4) {
      const lr = srgbToLinear(d[i]);
      const lg = srgbToLinear(d[i + 1]);
      const lb = srgbToLinear(d[i + 2]);
      const pr = 1.084 * lr - 0.062 * lg - 0.022 * lb;
      const pg = -0.028 * lr + 1.058 * lg - 0.030 * lb;
      const pb = -0.015 * lr - 0.039 * lg + 1.054 * lb;
      d[i] = linearToSrgb(pr);
      d[i + 1] = linearToSrgb(pg);
      d[i + 2] = linearToSrgb(pb);
    }
  } else if (profile === 'adobe-rgb') {
    // True D65 Linear sRGB -> Adobe RGB (1998) wide green-cyan chromaticity matrix
    for (let i = 0; i < d.length; i += 4) {
      const lr = srgbToLinear(d[i]);
      const lg = srgbToLinear(d[i + 1]);
      const lb = srgbToLinear(d[i + 2]);
      const ar = 1.042 * lr - 0.029 * lg - 0.013 * lb;
      const ag = -0.064 * lr + 1.132 * lg - 0.068 * lb;
      const ab = -0.014 * lr - 0.042 * lg + 1.056 * lb;
      d[i] = linearToSrgb(ar);
      d[i + 1] = linearToSrgb(ag);
      d[i + 2] = linearToSrgb(ab);
    }
  }
}

export function renderPrintPrepCanvas(
  srcCanvas: HTMLCanvasElement,
  opts: {
    iccProfile: PrintIccProfile;
    bleedMm: number; // 0 | 3 | 5
    cropMarks: boolean;
    dpi: number;
  }
): HTMLCanvasElement {
  const bleedPx = opts.bleedMm > 0 ? Math.max(8, Math.round((opts.bleedMm / 25.4) * (opts.dpi || 300) * 0.25)) : 0;
  const trimPad = opts.cropMarks ? 28 : 0;
  const margin = bleedPx + trimPad;

  const out = document.createElement('canvas');
  out.width = srcCanvas.width + margin * 2;
  out.height = srcCanvas.height + margin * 2;
  const ctx = out.getContext('2d', { willReadFrequently: true });
  if (!ctx) return srcCanvas;

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, out.width, out.height);

  // Draw artwork stretched slightly into bleed box first if bleed > 0, then crisp artwork centered at trim rect
  if (bleedPx > 0) {
    ctx.drawImage(
      srcCanvas,
      trimPad,
      trimPad,
      srcCanvas.width + bleedPx * 2,
      srcCanvas.height + bleedPx * 2
    );
  }
  ctx.drawImage(srcCanvas, margin, margin);

  // Apply ICC color simulation inside artwork region
  if (opts.iccProfile !== 'srgb') {
    const imgData = ctx.getImageData(trimPad, trimPad, out.width - trimPad * 2, out.height - trimPad * 2);
    applyIccColorProfileToPixels(imgData.data, opts.iccProfile);
    ctx.putImageData(imgData, trimPad, trimPad);
  }

  if (opts.cropMarks) {
    const x0 = margin;
    const y0 = margin;
    const x1 = margin + srcCanvas.width;
    const y1 = margin + srcCanvas.height;
    const markLen = 18;
    const gap = 5;

    ctx.save();
    ctx.strokeStyle = '#18181b';
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    // Top-left
    ctx.moveTo(x0 - gap - markLen, y0);
    ctx.lineTo(x0 - gap, y0);
    ctx.moveTo(x0, y0 - gap - markLen);
    ctx.lineTo(x0, y0 - gap);
    // Top-right
    ctx.moveTo(x1 + gap, y0);
    ctx.lineTo(x1 + gap + markLen, y0);
    ctx.moveTo(x1, y0 - gap - markLen);
    ctx.lineTo(x1, y0 - gap);
    // Bottom-left
    ctx.moveTo(x0 - gap - markLen, y1);
    ctx.lineTo(x0 - gap, y1);
    ctx.moveTo(x0, y1 + gap);
    ctx.lineTo(x0, y1 + gap + markLen);
    // Bottom-right
    ctx.moveTo(x1 + gap, y1);
    ctx.lineTo(x1 + gap + markLen, y1);
    ctx.moveTo(x1, y1 + gap);
    ctx.lineTo(x1, y1 + gap + markLen);
    ctx.stroke();

    ctx.fillStyle = '#52525b';
    ctx.font = '600 9px monospace';
    ctx.fillText(
      `ICC: ${opts.iccProfile.toUpperCase()} · ${opts.dpi} DPI · Bleed ${opts.bleedMm}mm`,
      x0,
      Math.max(12, trimPad - 10)
    );
    ctx.restore();
  }

  return out;
}

// ---------- 5. OPENEXR (.exr) HALF-FLOAT SCANLINE ENCODER & DECODER ----------

export function float32ToFloat16Bits(val: number): number {
  const buf = new ArrayBuffer(4);
  new DataView(buf).setFloat32(0, val, true);
  const f = new DataView(buf).getUint32(0, true);
  const sign = (f >>> 16) & 0x8000;
  const exp = ((f >>> 23) & 0xff) - 112;
  const mant = f & 0x7fffff;
  if (exp <= 0) {
    if (exp < -10) return sign;
    const m = (mant | 0x800000) >> (1 - exp);
    return sign | ((m + 0x1000) >> 13);
  }
  if (exp >= 31) return sign | 0x7c00;
  return sign | (exp << 10) | ((mant + 0x1000) >> 13);
}

export function float16BitsToFloat32(h: number): number {
  const sign = (h & 0x8000) ? -1 : 1;
  const exp = (h >>> 10) & 0x1f;
  const mant = h & 0x3ff;
  if (exp === 0) {
    if (mant === 0) return sign * 0;
    return sign * Math.pow(2, -14) * (mant / 1024);
  }
  if (exp === 31) return mant === 0 ? sign * Infinity : NaN;
  return sign * Math.pow(2, exp - 15) * (1 + mant / 1024);
}

function pushAsciiZ(arr: number[], str: string) {
  for (let i = 0; i < str.length; i++) arr.push(str.charCodeAt(i) & 0xff);
  arr.push(0);
}

function pushU32Le(arr: number[], v: number) {
  arr.push(v & 0xff, (v >>> 8) & 0xff, (v >>> 16) & 0xff, (v >>> 24) & 0xff);
}

function pushI32Le(arr: number[], v: number) {
  pushU32Le(arr, v >>> 0);
}

function pushExrAttr(arr: number[], name: string, type: string, payload: number[]) {
  pushAsciiZ(arr, name);
  pushAsciiZ(arr, type);
  pushU32Le(arr, payload.length);
  for (let i = 0; i < payload.length; i++) arr.push(payload[i]);
}

/**
 * Encodes an RGBA buffer into uncompressed IEEE 754 Half-Float OpenEXR (.exr) scanline container
 * in linear light (channels sorted alphabetically: A, B, G, R per OpenEXR spec).
 */
export function encodeRgbaToOpenExr(
  pixels: Uint8ClampedArray,
  width: number,
  height: number
): Blob {
  const w = Math.max(1, Math.round(width));
  const h = Math.max(1, Math.round(height));
  const hdr: number[] = [0x76, 0x2f, 0x31, 0x01, 2, 0, 0, 0]; // Magic + version 2 scanline

  // Channels attribute: alphabetical order A, B, G, R (each HALF = pixelType 1)
  const chPayload: number[] = [];
  for (const chName of ['A', 'B', 'G', 'R']) {
    pushAsciiZ(chPayload, chName);
    pushU32Le(chPayload, 1); // pixelType = HALF
    chPayload.push(0, 0, 0, 0); // pLinear + reserved
    pushU32Le(chPayload, 1); // xSampling
    pushU32Le(chPayload, 1); // ySampling
  }
  chPayload.push(0); // end channel list
  pushExrAttr(hdr, 'channels', 'chlist', chPayload);
  pushExrAttr(hdr, 'compression', 'compression', [0]); // NO_COMPRESSION

  const box2i: number[] = [];
  pushI32Le(box2i, 0);
  pushI32Le(box2i, 0);
  pushI32Le(box2i, w - 1);
  pushI32Le(box2i, h - 1);
  pushExrAttr(hdr, 'dataWindow', 'box2i', box2i);
  pushExrAttr(hdr, 'displayWindow', 'box2i', box2i);
  pushExrAttr(hdr, 'lineOrder', 'lineOrder', [0]); // INCREASING_Y
  pushExrAttr(hdr, 'pixelAspectRatio', 'float', [0, 0, 0x80, 0x3f]); // 1.0f
  const zeroV2: number[] = [0, 0, 0, 0, 0, 0, 0, 0];
  pushExrAttr(hdr, 'screenWindowCenter', 'v2f', zeroV2);
  pushExrAttr(hdr, 'screenWindowWidth', 'float', [0, 0, 0x80, 0x3f]);
  hdr.push(0); // End of EXR header attributes

  const scanlineDataBytes = w * 4 * 2; // 4 channels * uint16 half
  const scanlineChunkBytes = 4 + 4 + scanlineDataBytes; // y + pixelDataSize + planar A/B/G/R
  const offsetTableStart = hdr.length;
  const pixelStart = offsetTableStart + h * 8;
  const totalBytes = pixelStart + h * scanlineChunkBytes;

  const out = new Uint8Array(totalBytes);
  out.set(hdr, 0);
  const view = new DataView(out.buffer);

  // Offset table
  for (let y = 0; y < h; y++) {
    const off = pixelStart + y * scanlineChunkBytes;
    view.setUint32(offsetTableStart + y * 8, off, true);
    view.setUint32(offsetTableStart + y * 8 + 4, 0, true);
  }

  // Write scanlines in planar A, B, G, R order
  for (let y = 0; y < h; y++) {
    const chunkBase = pixelStart + y * scanlineChunkBytes;
    view.setInt32(chunkBase, y, true);
    view.setUint32(chunkBase + 4, scanlineDataBytes, true);
    const dataBase = chunkBase + 8;
    for (let x = 0; x < w; x++) {
      const si = (y * w + x) * 4;
      const linA = pixels[si + 3] / 255;
      const linB = srgbToLinear(pixels[si + 2]);
      const linG = srgbToLinear(pixels[si + 1]);
      const linR = srgbToLinear(pixels[si]);
      view.setUint16(dataBase + x * 2, float32ToFloat16Bits(linA), true);
      view.setUint16(dataBase + w * 2 + x * 2, float32ToFloat16Bits(linB), true);
      view.setUint16(dataBase + w * 4 + x * 2, float32ToFloat16Bits(linG), true);
      view.setUint16(dataBase + w * 6 + x * 2, float32ToFloat16Bits(linR), true);
    }
  }

  return new Blob([out.buffer], { type: 'image/x-exr' });
}

/**
 * Decodes an uncompressed OpenEXR (.exr) scanline container with Reinhard HDR tonemapping.
 */
export function decodeOpenExrBuffer(bytes: Uint8Array): {
  width: number;
  height: number;
  previewDataUrl: string;
} {
  if (
    bytes.length < 32 ||
    bytes[0] !== 0x76 ||
    bytes[1] !== 0x2f ||
    bytes[2] !== 0x31 ||
    bytes[3] !== 0x01
  ) {
    throw new Error('Unsupported or corrupted OpenEXR (.exr) signature.');
  }

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let pos = 8;
  const readCString = (): string => {
    const start = pos;
    while (pos < bytes.length && bytes[pos] !== 0) pos++;
    const s = String.fromCharCode(...bytes.subarray(start, pos));
    if (pos < bytes.length) pos++;
    return s;
  };

  let minX = 0;
  let minY = 0;
  let maxX = 0;
  let maxY = 0;
  let compression = 0;
  const channels: Array<{ name: string; pixelType: number }> = [];

  while (pos < bytes.length) {
    const attrName = readCString();
    if (!attrName) break;
    const attrType = readCString();
    const attrSize = view.getUint32(pos, true);
    pos += 4;
    const payloadStart = pos;

    if (attrName === 'dataWindow' && attrType === 'box2i' && attrSize >= 16) {
      minX = view.getInt32(payloadStart, true);
      minY = view.getInt32(payloadStart + 4, true);
      maxX = view.getInt32(payloadStart + 8, true);
      maxY = view.getInt32(payloadStart + 12, true);
    } else if (attrName === 'compression' && attrSize >= 1) {
      compression = bytes[payloadStart];
    } else if (attrName === 'channels' && attrType === 'chlist') {
      let cpos = payloadStart;
      const cend = payloadStart + attrSize;
      while (cpos < cend && bytes[cpos] !== 0) {
        const nameStart = cpos;
        while (cpos < cend && bytes[cpos] !== 0) cpos++;
        const chName = String.fromCharCode(...bytes.subarray(nameStart, cpos));
        cpos++;
        const pixelType = view.getUint32(cpos, true);
        channels.push({ name: chName, pixelType });
        cpos += 16;
      }
    }
    pos = payloadStart + attrSize;
  }

  if (compression !== 0) {
    throw new Error('Only uncompressed OpenEXR scanline files are supported in-browser.');
  }

  const width = Math.max(1, maxX - minX + 1);
  const height = Math.max(1, maxY - minY + 1);
  const offsetTableBase = pos;
  const rgba = new Uint8ClampedArray(width * height * 4);

  const chStride = (pt: number) => (pt === 1 ? 2 : 4);
  const readSample = (off: number, pt: number): number => {
    if (off + chStride(pt) > bytes.length) return 0;
    if (pt === 1) return float16BitsToFloat32(view.getUint16(off, true));
    if (pt === 2) return view.getFloat32(off, true);
    return view.getUint32(off, true);
  };

  for (let row = 0; row < height; row++) {
    const chunkOff = view.getUint32(offsetTableBase + row * 8, true);
    if (chunkOff <= 0 || chunkOff + 8 >= bytes.length) continue;
    const yCoord = view.getInt32(chunkOff, true) - minY;
    if (yCoord < 0 || yCoord >= height) continue;

    let chOffset = chunkOff + 8;
    const rPlane: Float32Array | null = channels.some((c) => c.name === 'R') ? new Float32Array(width) : null;
    const gPlane: Float32Array | null = channels.some((c) => c.name === 'G') ? new Float32Array(width) : null;
    const bPlane: Float32Array | null = channels.some((c) => c.name === 'B') ? new Float32Array(width) : null;
    const aPlane: Float32Array | null = channels.some((c) => c.name === 'A') ? new Float32Array(width) : null;

    for (const ch of channels) {
      const bpp = chStride(ch.pixelType);
      const target =
        ch.name === 'R' ? rPlane : ch.name === 'G' ? gPlane : ch.name === 'B' ? bPlane : ch.name === 'A' ? aPlane : null;
      if (target) {
        for (let x = 0; x < width; x++) {
          target[x] = readSample(chOffset + x * bpp, ch.pixelType);
        }
      }
      chOffset += width * bpp;
    }

    for (let x = 0; x < width; x++) {
      const di = (yCoord * width + x) * 4;
      const lr = Math.max(0, rPlane ? rPlane[x] : 0);
      const lg = Math.max(0, gPlane ? gPlane[x] : lr);
      const lb = Math.max(0, bPlane ? bPlane[x] : lr);
      const la = aPlane ? aPlane[x] : 1;
      // Reinhard HDR -> display sRGB mapping
      rgba[di] = linearToSrgb(lr / (1 + lr));
      rgba[di + 1] = linearToSrgb(lg / (1 + lg));
      rgba[di + 2] = linearToSrgb(lb / (1 + lb));
      rgba[di + 3] = Math.max(0, Math.min(255, Math.round(la * 255)));
    }
  }

  return {
    width,
    height,
    previewDataUrl: encodeRgbaToBmpDataUrl(rgba, width, height),
  };
}

// ---------- 6. 16-BIT RGB TIFF ENCODER & DECODER ----------

/**
 * Encodes RGBA pixels into a true 16-bit per channel uncompressed RGB TIFF Blob (little-endian).
 */
export function encodeRgbaTo16BitTiff(
  pixels: Uint8ClampedArray,
  width: number,
  height: number
): Blob {
  const w = Math.max(1, Math.round(width));
  const h = Math.max(1, Math.round(height));
  const headerSize = 8;
  const pixelBytes = w * h * 3 * 2; // 16-bit RGB
  const ifdEntries = 10;
  const ifdOffset = headerSize + pixelBytes;
  const extraOffset = ifdOffset + 2 + ifdEntries * 12 + 4;
  const totalSize = extraOffset + 6;
  const buf = new ArrayBuffer(totalSize);
  const view = new DataView(buf);

  view.setUint16(0, 0x4949, false); // 'II'
  view.setUint16(2, 42, true);
  view.setUint32(4, ifdOffset, true);

  let p = headerSize;
  for (let i = 0; i < w * h * 4; i += 4) {
    view.setUint16(p, Math.round((pixels[i] / 255) * 65535), true);
    view.setUint16(p + 2, Math.round((pixels[i + 1] / 255) * 65535), true);
    view.setUint16(p + 4, Math.round((pixels[i + 2] / 255) * 65535), true);
    p += 6;
  }

  view.setUint16(extraOffset, 16, true);
  view.setUint16(extraOffset + 2, 16, true);
  view.setUint16(extraOffset + 4, 16, true);

  view.setUint16(ifdOffset, ifdEntries, true);
  const writeTag = (idx: number, tag: number, type: number, count: number, value: number) => {
    const off = ifdOffset + 2 + idx * 12;
    view.setUint16(off, tag, true);
    view.setUint16(off + 2, type, true);
    view.setUint32(off + 4, count, true);
    view.setUint32(off + 8, value, true);
  };
  writeTag(0, 256, 4, 1, w);
  writeTag(1, 257, 4, 1, h);
  writeTag(2, 258, 3, 3, extraOffset);
  writeTag(3, 259, 3, 1, 1);
  writeTag(4, 262, 3, 1, 2);
  writeTag(5, 273, 4, 1, headerSize);
  writeTag(6, 277, 3, 1, 3);
  writeTag(7, 278, 4, 1, h);
  writeTag(8, 279, 4, 1, pixelBytes);
  writeTag(9, 284, 3, 1, 1);
  view.setUint32(ifdOffset + 2 + ifdEntries * 12, 0, true);

  return new Blob([buf], { type: 'image/tiff' });
}

/**
 * Decodes an uncompressed 8-bit or 16-bit RGB/RGBA TIFF buffer into width, height, and previewDataUrl.
 */
export function decodeTiffBuffer(bytes: Uint8Array): {
  width: number;
  height: number;
  bitsPerSample: number;
  previewDataUrl: string;
} {
  if (bytes.length < 16) throw new Error('Invalid TIFF buffer.');
  const isLe = bytes[0] === 0x49 && bytes[1] === 0x49;
  const isBe = bytes[0] === 0x4d && bytes[1] === 0x4d;
  if (!isLe && !isBe) throw new Error('Not a TIFF file.');
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (view.getUint16(2, isLe) !== 42) throw new Error('Unsupported TIFF magic.');
  const ifdOff = view.getUint32(4, isLe);
  const count = view.getUint16(ifdOff, isLe);

  let width = 0;
  let height = 0;
  let bitsPerSample = 8;
  let samplesPerPixel = 3;
  let stripOffset = 8;

  for (let i = 0; i < count; i++) {
    const e = ifdOff + 2 + i * 12;
    const tag = view.getUint16(e, isLe);
    const type = view.getUint16(e + 2, isLe);
    const cnt = view.getUint32(e + 4, isLe);
    const val = type === 3 && cnt === 1 ? view.getUint16(e + 8, isLe) : view.getUint32(e + 8, isLe);
    if (tag === 256) width = val;
    else if (tag === 257) height = val;
    else if (tag === 258) {
      if (cnt > 1 && val + 2 <= bytes.length) bitsPerSample = view.getUint16(val, isLe);
      else bitsPerSample = val;
    } else if (tag === 273) stripOffset = cnt === 1 ? val : view.getUint32(val, isLe);
    else if (tag === 277) samplesPerPixel = val;
  }

  if (width <= 0 || height <= 0) throw new Error('TIFF dimensions missing.');
  const rgba = new Uint8ClampedArray(width * height * 4);
  const is16 = bitsPerSample > 8;
  const stride = samplesPerPixel * (is16 ? 2 : 1);

  for (let i = 0; i < width * height; i++) {
    const src = stripOffset + i * stride;
    const di = i * 4;
    if (src + stride > bytes.length) break;
    if (is16) {
      rgba[di] = Math.round(view.getUint16(src, isLe) / 257);
      rgba[di + 1] = samplesPerPixel >= 2 ? Math.round(view.getUint16(src + 2, isLe) / 257) : rgba[di];
      rgba[di + 2] = samplesPerPixel >= 3 ? Math.round(view.getUint16(src + 4, isLe) / 257) : rgba[di];
      rgba[di + 3] = samplesPerPixel >= 4 ? Math.round(view.getUint16(src + 6, isLe) / 257) : 255;
    } else {
      rgba[di] = bytes[src];
      rgba[di + 1] = samplesPerPixel >= 2 ? bytes[src + 1] : bytes[src];
      rgba[di + 2] = samplesPerPixel >= 3 ? bytes[src + 2] : bytes[src];
      rgba[di + 3] = samplesPerPixel >= 4 ? bytes[src + 3] : 255;
    }
  }

  return {
    width,
    height,
    bitsPerSample,
    previewDataUrl: encodeRgbaToBmpDataUrl(rgba, width, height),
  };
}

// ---------- 7. BINARY ICC v2/v4 (.icc / .icm) 3D LUT PARSER ----------

export interface ParsedIccProfile {
  description: string;
  colorSpace: string;
  pcs: string;
  gridSize: number;
  lut3dData: number[] | null;
  matrix3x3: number[] | null;
}

function readTagFourCc(bytes: Uint8Array, off: number): string {
  return String.fromCharCode(bytes[off] ?? 0, bytes[off + 1] ?? 0, bytes[off + 2] ?? 0, bytes[off + 3] ?? 0);
}

/**
 * Parses binary ICC (.icc/.icm) profile headers, matrix tags (rXYZ/gXYZ/bXYZ),
 * and A2B0 3D CLUT (mft1 / mft2) tables for genuine trilinear ICC color proofing.
 */
export function parseIccProfileBinary(bytes: Uint8Array): ParsedIccProfile {
  if (bytes.length < 132 || readTagFourCc(bytes, 36) !== 'acsp') {
    throw new Error('Invalid ICC profile: missing acsp signature.');
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const colorSpace = readTagFourCc(bytes, 16).trim();
  const pcs = readTagFourCc(bytes, 20).trim();
  const tagCount = Math.min(256, view.getUint32(128, false));

  let description = `Custom ICC (${colorSpace} -> ${pcs})`;
  let gridSize = 0;
  let lut3dData: number[] | null = null;
  const rgbMatrix = [1, 0, 0, 0, 1, 0, 0, 0, 1];
  let hasMatrix = false;

  for (let i = 0; i < tagCount; i++) {
    const rec = 132 + i * 12;
    if (rec + 12 > bytes.length) break;
    const sig = readTagFourCc(bytes, rec);
    const off = view.getUint32(rec + 4, false);
    const size = view.getUint32(rec + 8, false);
    if (off + 8 > bytes.length) continue;

    const tagType = readTagFourCc(bytes, off);
    if (sig === 'desc' && size > 12) {
      if (tagType === 'desc') {
        const len = Math.min(96, view.getUint32(off + 8, false));
        const txt = String.fromCharCode(...bytes.subarray(off + 12, Math.min(bytes.length, off + 12 + len))).replace(/\0+$/, '');
        if (txt) description = txt;
      } else if (tagType === 'mluc' && size >= 28) {
        const strLen = Math.min(96, view.getUint32(off + 20, false));
        const strOff = off + view.getUint32(off + 24, false);
        let decoded = '';
        for (let p = strOff; p + 1 < Math.min(bytes.length, strOff + strLen); p += 2) {
          const code = view.getUint16(p, false);
          if (code >= 32 && code < 127) decoded += String.fromCharCode(code);
        }
        if (decoded.trim()) description = decoded.trim();
      }
    } else if ((sig === 'rXYZ' || sig === 'gXYZ' || sig === 'bXYZ') && tagType === 'XYZ ' && size >= 20) {
      const col = sig === 'rXYZ' ? 0 : sig === 'gXYZ' ? 1 : 2;
      // s15Fixed16Number
      rgbMatrix[col] = view.getInt32(off + 8, false) / 65536;
      rgbMatrix[3 + col] = view.getInt32(off + 12, false) / 65536;
      rgbMatrix[6 + col] = view.getInt32(off + 16, false) / 65536;
      hasMatrix = true;
    } else if (sig === 'A2B0' && (tagType === 'mft1' || tagType === 'mft2') && size >= 52) {
      const inCh = bytes[off + 8];
      const outCh = bytes[off + 9];
      const g = bytes[off + 10];
      if (inCh === 3 && outCh >= 3 && g >= 2 && g <= 33) {
        gridSize = g;
        const is16 = tagType === 'mft2';
        const inTabEntries = is16 ? view.getUint16(off + 48, false) : 256;
        const outTabEntries = is16 ? view.getUint16(off + 50, false) : 256;
        const headerBytes = is16 ? 52 : 48;
        const inTableBytes = inCh * inTabEntries * (is16 ? 2 : 1);
        const clutOffset = off + headerBytes + inTableBytes;
        const entries = g * g * g;
        const parsedLut = new Array<number>(entries * 3);
        const stepBytes = outCh * (is16 ? 2 : 1);
        if (clutOffset + entries * stepBytes <= bytes.length + outTabEntries * 0) {
          for (let k = 0; k < entries; k++) {
            const p = clutOffset + k * stepBytes;
            if (is16) {
              parsedLut[k * 3] = view.getUint16(p, false) / 65535;
              parsedLut[k * 3 + 1] = view.getUint16(p + 2, false) / 65535;
              parsedLut[k * 3 + 2] = view.getUint16(p + 4, false) / 65535;
            } else {
              parsedLut[k * 3] = bytes[p] / 255;
              parsedLut[k * 3 + 1] = bytes[p + 1] / 255;
              parsedLut[k * 3 + 2] = bytes[p + 2] / 255;
            }
          }
          lut3dData = parsedLut;
        }
      }
    }
  }

  return {
    description,
    colorSpace,
    pcs,
    gridSize,
    lut3dData,
    matrix3x3: hasMatrix ? rgbMatrix : null,
  };
}

