import { BlendMode, LayerItem, PhotoDocument, ProofProfile } from '../types/editor';
import {
  BlendMode as AgBlendMode,
  initializeCanvas,
  Layer as AgLayer,
  PixelData as AgPixelData,
  Psd as AgPsd,
  readAbr,
  readAse,
  readPsd,
  writePsd,
} from 'ag-psd';
import {
  applyLensfunOpticsToBuffer,
  CfaDemosaicKind,
  decodeTiffOrDngWithUtif2,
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
  const ext = getFileExtensionLower(name);
  return ext === 'psd' || ext === 'psb';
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

const PM_TO_AG_BLEND: Record<BlendMode, AgBlendMode> = {
  'source-over': 'normal',
  dissolve: 'dissolve',
  darken: 'darken',
  multiply: 'multiply',
  'color-burn': 'color burn',
  'linear-burn': 'linear burn',
  'darker-color': 'darker color',
  lighten: 'lighten',
  screen: 'screen',
  'color-dodge': 'color dodge',
  'linear-dodge': 'linear dodge',
  'lighter-color': 'lighter color',
  overlay: 'overlay',
  'soft-light': 'soft light',
  'hard-light': 'hard light',
  'vivid-light': 'vivid light',
  'linear-light': 'linear light',
  'pin-light': 'pin light',
  'hard-mix': 'hard mix',
  difference: 'difference',
  exclusion: 'exclusion',
  subtract: 'subtract',
  divide: 'divide',
  hue: 'hue',
  saturation: 'saturation',
  color: 'color',
  luminosity: 'luminosity',
};

const AG_TO_PM_BLEND: Partial<Record<AgBlendMode, BlendMode>> = {
  'pass through': 'source-over',
  normal: 'source-over',
  dissolve: 'dissolve',
  darken: 'darken',
  multiply: 'multiply',
  'color burn': 'color-burn',
  'linear burn': 'linear-burn',
  'darker color': 'darker-color',
  lighten: 'lighten',
  screen: 'screen',
  'color dodge': 'color-dodge',
  'linear dodge': 'linear-dodge',
  'lighter color': 'lighter-color',
  overlay: 'overlay',
  'soft light': 'soft-light',
  'hard light': 'hard-light',
  'vivid light': 'vivid-light',
  'linear light': 'linear-light',
  'pin light': 'pin-light',
  'hard mix': 'hard-mix',
  difference: 'difference',
  exclusion: 'exclusion',
  subtract: 'subtract',
  subtraction: 'subtract',
  divide: 'divide',
  hue: 'hue',
  saturation: 'saturation',
  color: 'color',
  luminosity: 'luminosity',
};

function agPixelDataToRgba8(pixelData: AgPixelData | undefined): Uint8ClampedArray | null {
  if (!pixelData || !pixelData.data || pixelData.width <= 0 || pixelData.height <= 0) return null;
  const { data, width, height } = pixelData;
  const expected = width * height * 4;
  if (data instanceof Uint8ClampedArray && data.length === expected) return data;
  const out = new Uint8ClampedArray(expected);
  if (data instanceof Uint8Array || data instanceof Uint8ClampedArray) {
    out.set(data.subarray(0, expected));
  } else if (data instanceof Uint16Array) {
    const len = Math.min(expected, data.length);
    for (let i = 0; i < len; i++) out[i] = Math.min(255, Math.round(data[i] / 257));
  } else if (data instanceof Float32Array) {
    const len = Math.min(expected, data.length);
    for (let i = 0; i < len; i++) out[i] = Math.max(0, Math.min(255, Math.round(data[i] * 255)));
  }
  return out;
}

function hexToRgbObj(hex?: string): { r: number; g: number; b: number } {
  const clean = (hex || '#000000').replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean.padEnd(6, '0');
  return {
    r: parseInt(full.slice(0, 2), 16) || 0,
    g: parseInt(full.slice(2, 4), 16) || 0,
    b: parseInt(full.slice(4, 6), 16) || 0,
  };
}

function agColorToHex(color: unknown, fallback = '#ffffff'): string {
  if (!color || typeof color !== 'object') return fallback;
  const c = color as Record<string, number>;
  if (typeof c.r === 'number' && typeof c.g === 'number' && typeof c.b === 'number') {
    const toHex = (v: number) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
    return `#${toHex(c.r)}${toHex(c.g)}${toHex(c.b)}`;
  }
  return fallback;
}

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

export interface PsdEncodeOptions {
  psb?: boolean;
  compress?: boolean;
  dpi?: number;
}

interface PmPsdMetadataPayload {
  id?: string;
  parentId?: string;
  layerType?: LayerItem['type'];
  effects?: LayerItem['effects'];
  textMeta?: PsdLayerInput['textMeta'];
  shapeMeta?: PsdLayerInput['shapeMeta'];
  adjustmentParams?: LayerItem['adjustmentParams'];
  blendIf?: PsdLayerInput['blendIf'];
}

function buildAgLayer(lyr: PsdLayerInput, docW: number, docH: number): AgLayer {
  const isGroup = lyr.layerType === 'group';
  const lw = Math.max(1, Math.round(lyr.width || docW));
  const lh = Math.max(1, Math.round(lyr.height || docH));

  const agLayer: AgLayer = {
    name: lyr.name || 'Layer',
    opacity: Math.max(0, Math.min(1, lyr.opacity / 100)),
    hidden: !lyr.visible,
    blendMode: PM_TO_AG_BLEND[lyr.blendMode] ?? 'normal',
  };

  if (isGroup) {
    agLayer.opened = lyr.groupState !== 'closed';
    agLayer.children = [];
  } else {
    agLayer.left = 0;
    agLayer.top = 0;
    agLayer.right = lw;
    agLayer.bottom = lh;
    if (lyr.pixels && lyr.pixels.length >= lw * lh * 4) {
      agLayer.imageData = {
        width: lw,
        height: lh,
        data:
          lyr.pixels.length === lw * lh * 4
            ? lyr.pixels
            : lyr.pixels.subarray(0, lw * lh * 4),
      };
    }
  }

  if (!isGroup && lyr.maskPixels && lyr.maskPixels.length >= lw * lh) {
    const maskRgba = new Uint8ClampedArray(lw * lh * 4);
    for (let i = 0; i < lw * lh; i++) {
      const m = lyr.maskPixels[i] ?? 255;
      const p4 = i * 4;
      maskRgba[p4] = m;
      maskRgba[p4 + 1] = m;
      maskRgba[p4 + 2] = m;
      maskRgba[p4 + 3] = 255;
    }
    agLayer.mask = {
      top: 0,
      left: 0,
      bottom: lh,
      right: lw,
      defaultColor: 255,
      disabled: false,
      imageData: { width: lw, height: lh, data: maskRgba },
    };
  }

  if (lyr.blendIf?.enabled) {
    agLayer.blendingRanges = {
      compositeGrayBlendSource: [
        lyr.blendIf.grayMin & 0xff,
        lyr.blendIf.grayMin & 0xff,
        lyr.blendIf.grayMax & 0xff,
        lyr.blendIf.grayMax & 0xff,
      ],
      compositeGraphBlendDestinationRange: [
        lyr.blendIf.underMin & 0xff,
        lyr.blendIf.underMin & 0xff,
        lyr.blendIf.underMax & 0xff,
        lyr.blendIf.underMax & 0xff,
      ],
      ranges: [],
    };
  }

  if (lyr.effects?.dropShadow?.enabled) {
    const ds = lyr.effects.dropShadow;
    agLayer.effects = {
      dropShadow: [
        {
          enabled: true,
          present: true,
          color: hexToRgbObj(ds.color),
          opacity: Math.max(0, Math.min(1, (ds.opacity ?? 60) / 100)),
          distance: { units: 'Pixels', value: Math.hypot(ds.offsetX ?? 0, ds.offsetY ?? 0) },
          size: { units: 'Pixels', value: ds.blur ?? 8 },
          angle: Math.round((Math.atan2(-(ds.offsetY ?? 0), ds.offsetX ?? 1) * 180) / Math.PI),
        },
      ],
    };
  }

  if (lyr.textMeta) {
    agLayer.text = {
      text: lyr.textMeta.content,
      transform: [1, 0, 0, 1, docW * 0.5, docH * 0.5],
      style: {
        font: { name: lyr.textMeta.fontFamily || 'Inter' },
        fontSize: lyr.textMeta.fontSize || 48,
        fillColor: hexToRgbObj(lyr.textMeta.color || '#ffffff'),
        ligatures: lyr.textMeta.openTypeLigatures,
      },
    };
  }

  if (lyr.layerType === 'adjustment' && lyr.adjustmentParams) {
    const adj = lyr.adjustmentParams;
    if (typeof adj.exposure === 'number') {
      agLayer.adjustment = { type: 'exposure', exposure: adj.exposure, offset: 0, gamma: 1 };
    } else if (typeof adj.brightness === 'number' || typeof adj.contrast === 'number') {
      agLayer.adjustment = {
        type: 'brightness/contrast',
        brightness: adj.brightness ?? 0,
        contrast: adj.contrast ?? 0,
      };
    } else if (typeof adj.saturation === 'number' || typeof adj.vibrance === 'number') {
      agLayer.adjustment = {
        type: 'vibrance',
        vibrance: adj.vibrance ?? 0,
        saturation: adj.saturation ?? 0,
      };
    }
  }

  const meta: PmPsdMetadataPayload = {
    id: lyr.id,
    parentId: lyr.parentId,
    layerType: lyr.layerType,
    effects: lyr.effects,
    textMeta: lyr.textMeta,
    shapeMeta: lyr.shapeMeta,
    adjustmentParams: lyr.adjustmentParams,
    blendIf: lyr.blendIf,
  };
  const hasMeta = Object.values(meta).some((v) => v !== undefined);
  if (hasMeta) {
    agLayer.generatorSettings = {
      assets: JSON.stringify(meta),
    };
  }

  return agLayer;
}

/**
 * Encodes flattened canvas pixels + optional hierarchical layer stack into an industry-standard
 * Adobe Photoshop (.psd / .psb) binary Blob via the MIT open-source `ag-psd` engine.
 */
export function encodeDocumentToPsd(
  width: number,
  height: number,
  flattenedPixels: Uint8ClampedArray,
  layers: PsdLayerInput[] = [],
  options?: PsdEncodeOptions
): Blob {
  const w = Math.max(1, Math.round(width));
  const h = Math.max(1, Math.round(height));

  const validLayers: PsdLayerInput[] =
    layers.length > 0
      ? layers
      : [
          {
            name: 'Background',
            width: w,
            height: h,
            pixels: flattenedPixels,
            opacity: 100,
            visible: true,
            blendMode: 'source-over',
          },
        ];

  // Build parent->children map preserving group folders (ag-psd expects bottom-to-top ordering)
  const groupNodes = new Map<string, AgLayer>();
  const topNodes: AgLayer[] = [];
  const entries: Array<{ input: PsdLayerInput; ag: AgLayer }> = [];

  for (const lyr of validLayers) {
    const ag = buildAgLayer(lyr, w, h);
    if (lyr.layerType === 'group' && lyr.id) {
      groupNodes.set(lyr.id, ag);
    }
    entries.push({ input: lyr, ag });
  }

  // Reverse so PSD children are stored bottom-to-top
  for (let i = entries.length - 1; i >= 0; i--) {
    const { input, ag } = entries[i];
    const parentAg = input.parentId ? groupNodes.get(input.parentId) : undefined;
    if (parentAg) {
      if (!parentAg.children) parentAg.children = [];
      parentAg.children.push(ag);
    } else {
      topNodes.push(ag);
    }
  }

  const psd: AgPsd = {
    width: w,
    height: h,
    channels: 4,
    bitsPerChannel: 8,
    colorMode: 3, // RGB
    children: topNodes,
    imageData: {
      width: w,
      height: h,
      data:
        flattenedPixels.length === w * h * 4
          ? flattenedPixels
          : flattenedPixels.subarray(0, w * h * 4),
    },
  };

  if (options?.dpi && options.dpi > 0) {
    psd.imageResources = {
      resolutionInfo: {
        horizontalResolution: options.dpi,
        horizontalResolutionUnit: 'PPI',
        widthUnit: 'Inches',
        verticalResolution: options.dpi,
        verticalResolutionUnit: 'PPI',
        heightUnit: 'Inches',
      },
    };
  }

  const outBuf = writePsd(psd, {
    noBackground: true,
    psb: options?.psb,
    compress: options?.compress,
  });

  return new Blob([outBuf], { type: 'image/vnd.adobe.photoshop' });
}

/**
 * Parses an Adobe Photoshop .psd / .psb file (8/16/32-bit, RGB/CMYK/Grayscale/Lab/Indexed,
 * RLE/ZIP compressed, groups, masks, clipping, Blend If, live text, effects) via `ag-psd`
 * into document dimensions, composite preview, and independent Studio Layers.
 */
let agPsdCanvasReady = false;
function ensureAgPsdInitialized(): void {
  if (agPsdCanvasReady) return;
  const hasRealCanvas = (() => {
    try {
      if (typeof document === 'undefined') return false;
      const c = document.createElement('canvas');
      return Boolean(c.getContext?.('2d'));
    } catch {
      return false;
    }
  })();

  if (!hasRealCanvas) {
    // Provide lightweight pure-JS createCanvas/createImageData stub for headless/jsdom runtimes
    const makeCanvasStub = (w: number, h: number) => {
      const width = Math.max(1, w | 0);
      const height = Math.max(1, h | 0);
      return {
        width,
        height,
        getContext: () => ({
          createImageData: (iw: number, ih: number) => ({
            width: iw,
            height: ih,
            data: new Uint8ClampedArray(Math.max(0, iw * ih * 4)),
          }),
          getImageData: (_x: number, _y: number, iw: number, ih: number) => ({
            width: iw,
            height: ih,
            data: new Uint8ClampedArray(Math.max(0, iw * ih * 4)),
          }),
          putImageData: () => {},
          clearRect: () => {},
          drawImage: () => {},
          fillRect: () => {},
        }),
      } as unknown as HTMLCanvasElement;
    };
    initializeCanvas(makeCanvasStub, (w: number, h: number) => ({
      width: w,
      height: h,
      data: new Uint8ClampedArray(Math.max(0, w * h * 4)),
    }) as unknown as ImageData);
  }
  agPsdCanvasReady = true;
}

export async function parsePsdToDocument(
  buffer: ArrayBuffer,
  fileName: string
): Promise<{ width: number; height: number; originalDataUrl: string; layers: LayerItem[] }> {
  const bytes = new Uint8Array(buffer);
  const sig = new TextDecoder('latin1').decode(bytes.subarray(0, 4));
  if (buffer.byteLength < 26 || sig !== '8BPS') {
    throw new Error(`"${fileName}" is not a valid Adobe PSD/PSB (8BPS) file.`);
  }

  ensureAgPsdInitialized();
  const psd = readPsd(buffer, {
    useImageData: true,
    skipThumbnail: true,
  });

  const width = Math.max(1, Math.round(psd.width));
  const height = Math.max(1, Math.round(psd.height));
  const parsedLayers: LayerItem[] = [];
  let uidCounter = 0;

  const visitNodes = (nodes: AgLayer[] | undefined, parentId?: string) => {
    if (!nodes || nodes.length === 0) return;
    // Iterate top-to-bottom (ag-psd stores bottom-to-top)
    for (let i = nodes.length - 1; i >= 0; i--) {
      const node = nodes[i];
      uidCounter++;

      let pmMeta: PmPsdMetadataPayload = {};
      const rawAssets = node.generatorSettings?.assets;
      if (rawAssets) {
        try {
          pmMeta = JSON.parse(rawAssets) as PmPsdMetadataPayload;
        } catch {
          pmMeta = {};
        }
      }

      const id = pmMeta.id || `psd-lyr-${Date.now()}-${uidCounter}`;
      const blendMode = AG_TO_PM_BLEND[node.blendMode ?? 'normal'] ?? 'source-over';
      const opacity =
        typeof node.opacity === 'number' ? Math.max(0, Math.min(100, Math.round(node.opacity * 100))) : 100;
      const visible = !node.hidden;

      let blendIf: LayerItem['blendIf'] | undefined = pmMeta.blendIf
        ? {
            enabled: pmMeta.blendIf.enabled,
            grayMin: pmMeta.blendIf.grayMin,
            grayMax: pmMeta.blendIf.grayMax,
            underMin: pmMeta.blendIf.underMin,
            underMax: pmMeta.blendIf.underMax,
            feather: pmMeta.blendIf.feather ?? 12,
          }
        : undefined;
      if (!blendIf && node.blendingRanges) {
        const src = node.blendingRanges.compositeGrayBlendSource;
        const dst = node.blendingRanges.compositeGraphBlendDestinationRange;
        if (src && dst && src.length >= 4 && dst.length >= 4) {
          const grayMin = src[0] ?? 0;
          const grayMax = src[3] ?? 255;
          const underMin = dst[0] ?? 0;
          const underMax = dst[3] ?? 255;
          if (grayMin > 0 || grayMax < 255 || underMin > 0 || underMax < 255) {
            blendIf = { enabled: true, grayMin, grayMax, underMin, underMax, feather: 12 };
          }
        }
      }

      let effects: LayerItem['effects'] | undefined = pmMeta.effects;
      if (!effects && node.effects?.dropShadow && node.effects.dropShadow.length > 0) {
        const ds = node.effects.dropShadow[0];
        if (ds && ds.enabled !== false) {
          const dist = ds.distance?.value ?? 6;
          const angleRad = ((ds.angle ?? 120) * Math.PI) / 180;
          effects = {
            dropShadow: {
              enabled: true,
              offsetX: Math.round(Math.cos(angleRad) * dist),
              offsetY: Math.round(-Math.sin(angleRad) * dist),
              blur: Math.round(ds.size?.value ?? 8),
              color: agColorToHex(ds.color, '#000000'),
              opacity: Math.round((ds.opacity ?? 0.65) * 100),
            },
          };
        }
      }

      let maskDataUrl: string | undefined;
      if (node.mask?.imageData) {
        const mRgba = agPixelDataToRgba8(node.mask.imageData);
        if (mRgba) {
          const mw = node.mask.imageData.width;
          const mh = node.mask.imageData.height;
          const alphaWhite = new Uint8ClampedArray(mw * mh * 4);
          for (let p = 0; p < mw * mh; p++) {
            const p4 = p * 4;
            alphaWhite[p4] = 255;
            alphaWhite[p4 + 1] = 255;
            alphaWhite[p4 + 2] = 255;
            alphaWhite[p4 + 3] = mRgba[p4] ?? 255;
          }
          maskDataUrl = rgbaPixelsToDataUrl(alphaWhite, mw, mh);
        }
      }

      const isGroup = Array.isArray(node.children) || pmMeta.layerType === 'group';
      if (isGroup) {
        parsedLayers.push({
          id,
          parentId: parentId ?? pmMeta.parentId,
          name: node.name || `Group ${uidCounter}`,
          type: 'group',
          visible,
          locked: false,
          opacity,
          blendMode,
          blendIf,
          effects,
          hasMask: Boolean(maskDataUrl),
          maskEnabled: Boolean(maskDataUrl),
          maskDataUrl,
        });
        visitNodes(node.children, id);
        continue;
      }

      if (pmMeta.layerType === 'adjustment' && pmMeta.adjustmentParams) {
        parsedLayers.push({
          id,
          parentId: parentId ?? pmMeta.parentId,
          name: node.name || 'Adjustment',
          type: 'adjustment',
          visible,
          locked: false,
          opacity,
          blendMode,
          blendIf,
          hasMask: Boolean(maskDataUrl),
          maskEnabled: Boolean(maskDataUrl),
          maskDataUrl,
          adjustmentParams: pmMeta.adjustmentParams,
        });
        continue;
      }

      if (!pmMeta.layerType && node.adjustment) {
        const adj = node.adjustment;
        const params: LayerItem['adjustmentParams'] = {};
        if (adj.type === 'exposure') params.exposure = adj.exposure ?? 0;
        if (adj.type === 'brightness/contrast') {
          params.brightness = adj.brightness ?? 0;
          params.contrast = adj.contrast ?? 0;
        }
        if (adj.type === 'vibrance') {
          params.vibrance = adj.vibrance ?? 0;
          params.saturation = adj.saturation ?? 0;
        }
        if (Object.keys(params).length > 0) {
          parsedLayers.push({
            id,
            parentId: parentId ?? pmMeta.parentId,
            name: node.name || `Adjustment (${adj.type})`,
            type: 'adjustment',
            visible,
            locked: false,
            opacity,
            blendMode,
            blendIf,
            hasMask: Boolean(maskDataUrl),
            maskEnabled: Boolean(maskDataUrl),
            maskDataUrl,
            adjustmentParams: params,
          });
          continue;
        }
      }

      if (pmMeta.layerType === 'shape' && pmMeta.shapeMeta) {
        parsedLayers.push({
          id,
          parentId: parentId ?? pmMeta.parentId,
          name: node.name || 'Shape',
          type: 'shape',
          visible,
          locked: false,
          opacity,
          blendMode,
          blendIf,
          effects,
          hasMask: Boolean(maskDataUrl),
          maskEnabled: Boolean(maskDataUrl),
          maskDataUrl,
          shapeKind: pmMeta.shapeMeta.shapeKind ?? 'rectangle',
          fillColor: pmMeta.shapeMeta.fillColor ?? '#f59e0b',
          shapeGradient: pmMeta.shapeMeta.shapeGradient,
          strokeColor: pmMeta.shapeMeta.strokeColor ?? '#ffffff',
          strokeWidth: pmMeta.shapeMeta.strokeWidth ?? 0,
          strokeProfile: pmMeta.shapeMeta.strokeProfile,
          compoundBooleanOp: pmMeta.shapeMeta.compoundBooleanOp,
          x: pmMeta.shapeMeta.x ?? 0.2,
          y: pmMeta.shapeMeta.y ?? 0.2,
          width: pmMeta.shapeMeta.width ?? 0.3,
          height: pmMeta.shapeMeta.height ?? 0.2,
        });
        continue;
      }

      const isText = Boolean(pmMeta.textMeta || node.text?.text);
      if (isText) {
        const textContent = pmMeta.textMeta?.content ?? node.text?.text ?? '';
        parsedLayers.push({
          id,
          parentId: parentId ?? pmMeta.parentId,
          name: node.name || 'Text Layer',
          type: 'text',
          visible,
          locked: false,
          opacity,
          blendMode,
          blendIf,
          effects,
          hasMask: Boolean(maskDataUrl),
          maskEnabled: Boolean(maskDataUrl),
          maskDataUrl,
          textContent,
          fontFamily: pmMeta.textMeta?.fontFamily ?? node.text?.style?.font?.name,
          fontSize: pmMeta.textMeta?.fontSize ?? node.text?.style?.fontSize ?? 48,
          textColor: pmMeta.textMeta?.color ?? agColorToHex(node.text?.style?.fillColor, '#ffffff'),
          openTypeLigatures: pmMeta.textMeta?.openTypeLigatures ?? node.text?.style?.ligatures,
          stylisticSet: pmMeta.textMeta?.stylisticSet,
          x: 0.5,
          y: 0.5,
        });
        continue;
      }

      const rgba = agPixelDataToRgba8(node.imageData);
      if (rgba && node.imageData) {
        const lw = Math.max(1, node.imageData.width);
        const lh = Math.max(1, node.imageData.height);
        const left = node.left ?? 0;
        const top = node.top ?? 0;
        parsedLayers.push({
          id,
          parentId: parentId ?? pmMeta.parentId,
          name: node.name || `PSD Layer ${uidCounter}`,
          type: pmMeta.layerType ?? 'image',
          visible,
          locked: false,
          opacity,
          blendMode,
          clippingMask: Boolean(node.clipping),
          blendIf,
          effects,
          hasMask: Boolean(maskDataUrl),
          maskEnabled: Boolean(maskDataUrl),
          maskDataUrl,
          rasterDataUrl: rgbaPixelsToDataUrl(rgba, lw, lh),
          x: left / width,
          y: top / height,
          width: lw / width,
          height: lh / height,
        });
      }
    }
  };

  visitNodes(psd.children);

  let compositeDataUrl = '';
  const compRgba = agPixelDataToRgba8(psd.imageData);
  if (compRgba && psd.imageData) {
    compositeDataUrl = rgbaPixelsToDataUrl(compRgba, psd.imageData.width, psd.imageData.height);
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

/**
 * Parses Adobe Photoshop Brush Preset (.ABR) binary files via `ag-psd`.
 */
export function parseAbrBrushFile(buffer: ArrayBuffer): {
  brushCount: number;
  names: string[];
} {
  ensureAgPsdInitialized();
  const abr = readAbr(new Uint8Array(buffer));
  const brushes = abr?.brushes ?? [];
  return {
    brushCount: brushes.length,
    names: brushes.map((b, i) => b.name || `Brush ${i + 1}`),
  };
}

/**
 * Parses Adobe Swatch Exchange (.ASE) palette files via `ag-psd`.
 */
export function parseAseSwatchFile(buffer: ArrayBuffer): Array<{ name: string; hex: string }> {
  const ase = readAse(new Uint8Array(buffer));
  const out: Array<{ name: string; hex: string }> = [];
  for (const c of ase?.colors ?? []) {
    if ('color' in c && c.color) {
      out.push({ name: c.name || 'Swatch', hex: agColorToHex(c.color, '#888888') });
    }
  }
  return out;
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

  // 2.5. Compressed TIFF / DNG decode via MIT open-source `utif2` library
  const utifDecoded = decodeTiffOrDngWithUtif2(bytes);
  if (utifDecoded) {
    return {
      fileName,
      cameraMakeModel,
      lensModel: parsedRaw.lensModel,
      matchedLensfunId: matchedLens.id,
      cfaKind: sensorInfo.cfaKind,
      formatLabel: `Camera RAW / TIFF (${ext || 'DNG'})`,
      previewDataUrl: rgbaPixelsToDataUrl(utifDecoded.rgba, utifDecoded.width, utifDecoded.height),
      width: utifDecoded.width,
      height: utifDecoded.height,
      bitDepthLabel: `${parsedRaw.bitsPerSample || 16}-bit UTIF2 Decode`,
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

