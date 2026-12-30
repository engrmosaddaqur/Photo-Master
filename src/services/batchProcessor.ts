import {
  ActionMacro,
  AutoEnhanceMode,
  CropRect,
  ExifMetadata,
  LayerItem,
  PhotoDocument,
  PresetDefinition,
  PresetParameters,
  ResolutionEnhancePresetId,
  ResolutionScaleMode,
  TransformParams,
} from '../types/editor';
import { analyzeImageMetrics, computeAutoEnhance } from '../preset-engine/analyzer';
import { DEFAULT_TRANSFORM } from '../preset-engine/engine';
import {
  ExportFormat,
  ExportWatermarkOptions,
  SOCIAL_EXPORT_PRESETS,
  exportDocumentBlob,
  parsePmasterProject,
} from '../export/exporter';
import { renderDocumentToCanvas } from '../layers/compositor';
import { canvasToDataUrlAsync, fileToDataUrl, loadImageElement, urlToDataUrl } from './samplePhotos';
import { enhanceImageResolutionOffline, RESOLUTION_ENHANCE_PRESETS } from './pixelTools';
import { embedExifInJpegBlob, formatExifSummary } from './exif';
import {
  PrintIccProfile,
  extractRawFilePreviewAndMetadata,
  isPsdFilename,
  isRawCameraFilename,
  isSvgFilename,
  parsePsdToDocument,
  parseSvgToLayers,
} from './proFormats';
import { loadLocalMeta, saveMetaValue } from './storage';

export interface BatchSourceItem {
  id: string;
  name: string;
  thumbnailUrl: string;
  originalUrl: string;
  width: number;
  height: number;
  sourceType: 'gallery' | 'project' | 'upload';
  existingDoc?: PhotoDocument;
  exif?: ExifMetadata;
}

export type BatchOperationMode = 'preset' | 'auto-enhance' | 'both' | 'manual' | 'macro';

export type BatchAspectCrop = 'original' | '1:1' | '4:5' | '16:9' | '3:2' | '2:3';

export type BatchResizeMode = 'original' | 'preset' | 'max-edge' | 'custom';

export interface BatchRenameConfig {
  enabled: boolean;
  pattern: string; // e.g. 'IMG_DATE_INDEX', '{PREFIX}_{DATE}_{INDEX}', '{PREFIX}_{NAME}_{INDEX}'
  customPrefix: string;
  startIndex: number;
  zeroPad: number;
}

export interface BatchProcessConfig {
  mode: BatchOperationMode;
  presetId: string | null;
  presetIntensity: number;
  autoEnhanceMode: AutoEnhanceMode;
  manualAdjustments?: Partial<PresetParameters>;
  macroId?: string | null;
  actionMacros?: ActionMacro[];
  aspectCrop?: BatchAspectCrop;
  resizeMode?: BatchResizeMode;
  resizePresetId?: string;
  maxLongEdge?: number;
  targetWidth?: number;
  targetHeight?: number;
  resolutionScale?: 'none' | ResolutionScaleMode;
  resolutionPresetId?: ResolutionEnhancePresetId;
  rotation90?: 0 | 90 | 180 | 270;
  flipH?: boolean;
  flipV?: boolean;
  exportFormat: ExportFormat;
  exportQuality: number;
  outputSharpen?: boolean;
  transparentBackground?: boolean;
  iccProfile?: PrintIccProfile;
  bleedMm?: number;
  cropMarks?: boolean;
  dpi?: number;
  watermark?: ExportWatermarkOptions;
  syncExif?: boolean;
  stripMetadata?: boolean;
  exifMetadata?: ExifMetadata;
  renameConfig?: BatchRenameConfig;
}

export interface BatchProcessedResult {
  id: string;
  sourceId: string;
  name: string;
  originalDataUrl: string;
  previewDataUrl: string;
  document: PhotoDocument;
  blob: Blob;
  filename: string;
  width: number;
  height: number;
  byteSize: number;
  appliedSummary: string;
  exif?: ExifMetadata;
  exifSummary?: string;
}

export interface BatchRecipe {
  id: string;
  name: string;
  description: string;
  isBuiltin?: boolean;
  config: Partial<BatchProcessConfig>;
}

const BATCH_RECIPES_META_KEY = 'batch_custom_recipes';

export const BUILTIN_BATCH_RECIPES: BatchRecipe[] = [
  {
    id: 'recipe-social-45',
    name: 'Social 4:5 Feed',
    description: 'Balanced AI + Teal/Orange · 4:5 Portrait · 1080×1350 JPG',
    isBuiltin: true,
    config: {
      mode: 'both',
      presetId: 'cinema-teal-orange',
      presetIntensity: 75,
      autoEnhanceMode: 'balanced',
      aspectCrop: '4:5',
      resizeMode: 'preset',
      resizePresetId: 'ig-portrait',
      exportFormat: 'jpeg',
      exportQuality: 92,
      outputSharpen: true,
    },
  },
  {
    id: 'recipe-print-300',
    name: 'Print Ready 300 DPI',
    description: 'Vibrant crispness · 300 DPI · 3mm Bleed + Trim Marks TIFF',
    isBuiltin: true,
    config: {
      mode: 'auto-enhance',
      autoEnhanceMode: 'natural',
      aspectCrop: 'original',
      resizeMode: 'original',
      exportFormat: 'tiff',
      exportQuality: 100,
      outputSharpen: true,
      iccProfile: 'cmyk-fogra39',
      bleedMm: 3,
      cropMarks: true,
      dpi: 300,
    },
  },
  {
    id: 'recipe-client-proof',
    name: 'Client Proofing',
    description: '1600px max edge · Studio watermark · Renamed IMG_DATE_INDEX',
    isBuiltin: true,
    config: {
      mode: 'preset',
      presetId: 'portrait-natural',
      presetIntensity: 80,
      aspectCrop: 'original',
      resizeMode: 'max-edge',
      maxLongEdge: 1600,
      exportFormat: 'jpeg',
      exportQuality: 88,
      watermark: {
        enabled: true,
        text: '© PHOTO MASTER PROOF',
        opacity: 0.45,
        position: 'center',
      },
      renameConfig: {
        enabled: true,
        pattern: 'IMG_DATE_INDEX',
        customPrefix: 'PROOF',
        startIndex: 1,
        zeroPad: 3,
      },
    },
  },
  {
    id: 'recipe-web-4k',
    name: 'Web 4K Portfolio',
    description: '16:9 widescreen crop · Crisp WebP · High clarity',
    isBuiltin: true,
    config: {
      mode: 'manual',
      manualAdjustments: { contrast: 10, clarity: 16, vibrance: 14, sharpen: 18 },
      aspectCrop: '16:9',
      resizeMode: 'preset',
      resizePresetId: 'uhd-4k',
      exportFormat: 'webp',
      exportQuality: 92,
      outputSharpen: true,
    },
  },
  {
    id: 'recipe-hd-upscale',
    name: 'AI 2× HD Super-Res',
    description: '2× Catmull-Rom Super-Res · HD Clarity · Sharp PNG/JPG output',
    isBuiltin: true,
    config: {
      mode: 'auto-enhance',
      autoEnhanceMode: 'balanced',
      aspectCrop: 'original',
      resizeMode: 'original',
      resolutionScale: '2x',
      resolutionPresetId: 'hd-clarity',
      exportFormat: 'jpeg',
      exportQuality: 95,
      outputSharpen: true,
    },
  },
];

export function loadSavedBatchRecipes(): BatchRecipe[] {
  return loadLocalMeta<BatchRecipe[]>(BATCH_RECIPES_META_KEY, []);
}

export function saveCustomBatchRecipe(recipe: Omit<BatchRecipe, 'id' | 'isBuiltin'>): BatchRecipe {
  const existing = loadSavedBatchRecipes();
  const nextItem: BatchRecipe = {
    ...recipe,
    id: makeBatchId('recipe'),
    isBuiltin: false,
  };
  saveMetaValue(BATCH_RECIPES_META_KEY, [nextItem, ...existing].slice(0, 20));
  return nextItem;
}

export function deleteCustomBatchRecipe(id: string): BatchRecipe[] {
  const next = loadSavedBatchRecipes().filter((r) => r.id !== id);
  saveMetaValue(BATCH_RECIPES_META_KEY, next);
  return next;
}

function makeBatchId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

function sanitizeFilenameSegment(raw: string): string {
  return raw
    .trim()
    .replace(/[\\/:*?"<>|]+/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/**
 * Computes a centered normalized CropRect for universal aspect ratio reframing.
 */
export function computeBatchCropRect(
  imgWidth: number,
  imgHeight: number,
  aspect: BatchAspectCrop = 'original'
): CropRect | null {
  if (!aspect || aspect === 'original' || imgWidth <= 0 || imgHeight <= 0) {
    return null;
  }
  const ratioMap: Record<Exclude<BatchAspectCrop, 'original'>, number> = {
    '1:1': 1,
    '4:5': 4 / 5,
    '16:9': 16 / 9,
    '3:2': 3 / 2,
    '2:3': 2 / 3,
  };
  const targetRatio = ratioMap[aspect];
  const srcRatio = imgWidth / imgHeight;

  if (Math.abs(srcRatio - targetRatio) < 0.008) {
    return null;
  }

  let cropW = 1;
  let cropH = 1;
  if (srcRatio > targetRatio) {
    // Source is wider -> trim width
    cropW = (imgHeight * targetRatio) / imgWidth;
  } else {
    // Source is taller -> trim height
    cropH = imgWidth / targetRatio / imgHeight;
  }

  cropW = Math.max(0.05, Math.min(1, cropW));
  cropH = Math.max(0.05, Math.min(1, cropH));

  return {
    x: (1 - cropW) / 2,
    y: (1 - cropH) / 2,
    width: cropW,
    height: cropH,
  };
}

/**
 * Resolves final export pixel dimensions according to universal resize mode.
 */
export function resolveBatchTargetSize(
  srcW: number,
  srcH: number,
  config: Pick<
    BatchProcessConfig,
    'resizeMode' | 'resizePresetId' | 'maxLongEdge' | 'targetWidth' | 'targetHeight' | 'aspectCrop' | 'rotation90'
  >
): { targetWidth?: number; targetHeight?: number } {
  const rotated90 = config.rotation90 === 90 || config.rotation90 === 270;
  let effW = rotated90 ? srcH : srcW;
  let effH = rotated90 ? srcW : srcH;

  const crop = computeBatchCropRect(effW, effH, config.aspectCrop);
  if (crop) {
    effW = Math.max(16, Math.round(effW * crop.width));
    effH = Math.max(16, Math.round(effH * crop.height));
  }

  const mode = config.resizeMode ?? 'original';
  if (mode === 'original') {
    return {};
  }
  if (mode === 'preset' && config.resizePresetId) {
    const found = SOCIAL_EXPORT_PRESETS.find((p) => p.id === config.resizePresetId);
    if (found && found.width > 0 && found.height > 0) {
      return { targetWidth: found.width, targetHeight: found.height };
    }
    return {};
  }
  if (mode === 'max-edge') {
    const maxEdge = Math.max(64, Math.min(8192, Math.round(config.maxLongEdge || 1920)));
    const longest = Math.max(effW, effH);
    if (longest <= 0) return {};
    const scale = maxEdge / longest;
    return {
      targetWidth: Math.max(16, Math.round(effW * scale)),
      targetHeight: Math.max(16, Math.round(effH * scale)),
    };
  }
  if (mode === 'custom') {
    const w = config.targetWidth && config.targetWidth > 0 ? Math.max(16, Math.round(config.targetWidth)) : undefined;
    const h = config.targetHeight && config.targetHeight > 0 ? Math.max(16, Math.round(config.targetHeight)) : undefined;
    if (w && !h) {
      return { targetWidth: w, targetHeight: Math.max(16, Math.round((w * effH) / Math.max(1, effW))) };
    }
    if (h && !w) {
      return { targetWidth: Math.max(16, Math.round((h * effW) / Math.max(1, effH))), targetHeight: h };
    }
    return { targetWidth: w, targetHeight: h };
  }
  return {};
}

/**
 * Merges numeric scalar adjustment overrides cleanly without losing non-zero auto-enhance values.
 */
export function mergeBatchAdjustments(
  base?: Partial<PresetParameters>,
  override?: Partial<PresetParameters>
): Partial<PresetParameters> {
  const out: Partial<PresetParameters> = base ? structuredClone(base) : {};
  if (!override) return out;
  for (const [key, val] of Object.entries(override)) {
    if (typeof val === 'number' && val !== 0) {
      const prev = (out as Record<string, unknown>)[key];
      (out as Record<string, unknown>)[key] = typeof prev === 'number' ? prev + val : val;
    }
  }
  return out;
}

/**
 * Formats a batch output filename using pattern tokens (e.g. IMG_DATE_INDEX, {PREFIX}_{NAME}_{INDEX}).
 */
export function formatBatchFilename(params: {
  originalName: string;
  queueIndex: number; // 0-based
  exportFormat: ExportFormat;
  renameConfig: BatchRenameConfig;
  presetName?: string | null;
  exifDate?: string;
  now?: Date;
}): { stem: string; filename: string } {
  const {
    originalName,
    queueIndex,
    exportFormat,
    renameConfig,
    presetName,
    exifDate,
    now = new Date(),
  } = params;

  const ext = exportFormat === 'jpeg' ? 'jpg' : exportFormat;
  const origStem = sanitizeFilenameSegment(originalName.replace(/\.[^.]+$/, '')) || 'photo';

  if (!renameConfig.enabled) {
    return {
      stem: origStem,
      filename: `${origStem}-photomaster.${ext}`,
    };
  }

  let dateToken = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(
    now.getDate()
  ).padStart(2, '0')}`;
  let timeToken = `${String(now.getHours()).padStart(2, '0')}${String(
    now.getMinutes()
  ).padStart(2, '0')}${String(now.getSeconds()).padStart(2, '0')}`;

  if (exifDate) {
    const digits = exifDate.replace(/\D/g, '');
    if (digits.length >= 8) dateToken = digits.slice(0, 8);
    if (digits.length >= 12) timeToken = digits.slice(8, 14).padEnd(6, '0');
  }

  const start = Number.isFinite(renameConfig.startIndex) ? Math.max(0, Math.floor(renameConfig.startIndex)) : 1;
  const pad = Number.isFinite(renameConfig.zeroPad) ? Math.max(1, Math.min(6, Math.floor(renameConfig.zeroPad))) : 3;
  const indexToken = String(start + queueIndex).padStart(pad, '0');
  const prefixToken = sanitizeFilenameSegment(renameConfig.customPrefix || '');
  const presetToken = sanitizeFilenameSegment((presetName || 'original').toLowerCase()) || 'original';

  const rawPattern = (renameConfig.pattern || 'IMG_DATE_INDEX').trim() || 'IMG_DATE_INDEX';
  const hasExplicitPrefixToken = /\{PREFIX\}|(?<![A-Za-z0-9])PREFIX(?![A-Za-z0-9])/i.test(rawPattern);

  let stem = rawPattern
    .replace(/\{PREFIX\}|(?<![A-Za-z0-9])PREFIX(?![A-Za-z0-9])/g, prefixToken)
    .replace(/\{DATE\}|(?<![A-Za-z0-9])DATE(?![A-Za-z0-9])/g, dateToken)
    .replace(/\{TIME\}|(?<![A-Za-z0-9])TIME(?![A-Za-z0-9])/g, timeToken)
    .replace(/\{INDEX\}|(?<![A-Za-z0-9])INDEX(?![A-Za-z0-9])/g, indexToken)
    .replace(/\{(?:NAME|ORIG)\}|(?<![A-Za-z0-9])(?:NAME|ORIG)(?![A-Za-z0-9])/g, origStem)
    .replace(/\{PRESET\}|(?<![A-Za-z0-9])PRESET(?![A-Za-z0-9])/g, presetToken);

  if (prefixToken && !hasExplicitPrefixToken) {
    stem = `${prefixToken}_${stem}`;
  }

  stem = stem
    .replace(/[\\/:*?"<>|]+/g, '')
    .replace(/\s+/g, '_')
    .replace(/[_-]{2,}/g, (m) => m[0])
    .replace(/^[_-]+|[_-]+$/g, '');

  if (!stem) stem = `IMG_${dateToken}_${indexToken}`;

  return {
    stem,
    filename: `${stem}.${ext}`,
  };
}

/**
 * Pure non-destructive PhotoDocument builder for batch processing.
 */
export function buildBatchDocument(params: {
  name: string;
  originalDataUrl: string;
  width: number;
  height: number;
  preset: PresetDefinition | null;
  presetIntensity: number;
  autoEnhanceParams?: Partial<PresetParameters>;
  autoEnhanceMode?: AutoEnhanceMode;
  manualOverrides?: Partial<PresetParameters>;
  macroName?: string;
  baseLayers?: LayerItem[];
  crop?: CropRect | null;
  transform?: Partial<TransformParams>;
  exif?: ExifMetadata;
  exifSynced?: boolean;
}): PhotoDocument {
  const baseLayerId = makeBatchId('layer');
  const layers: LayerItem[] = params.baseLayers?.length
    ? structuredClone(params.baseLayers)
    : [
        {
          id: baseLayerId,
          name: 'Background',
          type: 'image',
          visible: true,
          locked: true,
          lockFlags: { all: true, position: true },
          opacity: 100,
          blendMode: 'source-over',
        },
      ];

  const mergedAdjustments = mergeBatchAdjustments(params.autoEnhanceParams, params.manualOverrides);
  const transform: TransformParams | undefined =
    params.transform &&
    (params.transform.rotation90 || params.transform.flipH || params.transform.flipV)
      ? {
          ...DEFAULT_TRANSFORM,
          ...params.transform,
        }
      : undefined;

  const labelParts: string[] = [];
  if (params.macroName) {
    labelParts.push(`Macro (${params.macroName})`);
  }
  if (params.autoEnhanceParams && params.autoEnhanceMode) {
    labelParts.push(`AI Enhance (${params.autoEnhanceMode})`);
  }
  if (params.preset) {
    labelParts.push(`${params.preset.name} (${params.presetIntensity}%)`);
  }
  if (params.manualOverrides && Object.values(params.manualOverrides).some((v) => typeof v === 'number' && v !== 0)) {
    labelParts.push('Custom Tone');
  }
  if (params.exifSynced && params.exif) {
    labelParts.push('EXIF Sync');
  }
  const historyLabel = `Batch: ${labelParts.join(' + ') || 'Original'}`;
  const now = Date.now();

  return {
    id: makeBatchId('doc'),
    name: params.name,
    originalDataUrl: params.originalDataUrl,
    width: params.width,
    height: params.height,
    activePresetId: params.preset?.id ?? null,
    presetIntensity: Math.max(0, Math.min(100, params.presetIntensity)),
    manualAdjustments: mergedAdjustments,
    layers,
    selectedLayerId: layers[0].id,
    crop: params.crop ? { ...params.crop } : null,
    transform,
    exif: params.exif ? structuredClone(params.exif) : undefined,
    history: [
      {
        id: makeBatchId('hist'),
        label: historyLabel,
        timestamp: now,
        presetId: params.preset?.id ?? null,
        presetIntensity: Math.max(0, Math.min(100, params.presetIntensity)),
        manualAdjustments: structuredClone(mergedAdjustments),
        layers: structuredClone(layers),
        crop: params.crop ? { ...params.crop } : null,
        transform: transform ? { ...transform } : undefined,
      },
    ],
    historyIndex: 0,
    createdAt: now,
    updatedAt: now,
  };
}

/**
 * Universal file importer for the Batch Studio (supports JPEG/PNG/WebP + RAW, PSD, SVG, .pmd, .pmaster).
 */
export async function ingestBatchFiles(files: File[]): Promise<BatchSourceItem[]> {
  const added: BatchSourceItem[] = [];
  for (const file of files) {
    try {
      const lower = file.name.toLowerCase();
      if (lower.endsWith('.pmd') || lower.endsWith('.pmaster')) {
        const parsed = parsePmasterProject(await file.text());
        const doc: PhotoDocument = {
          ...parsed.document,
          id: makeBatchId('doc'),
          history: parsed.document.history ?? [],
          historyIndex: Math.max(0, (parsed.document.history?.length ?? 1) - 1),
        };
        added.push({
          id: makeBatchId('upload'),
          name: doc.name,
          thumbnailUrl: doc.originalDataUrl,
          originalUrl: doc.originalDataUrl,
          width: doc.width,
          height: doc.height,
          sourceType: 'upload',
          existingDoc: doc,
          exif: doc.exif,
        });
        continue;
      }
      if (isPsdFilename(file.name)) {
        const parsed = await parsePsdToDocument(await file.arrayBuffer(), file.name);
        added.push({
          id: makeBatchId('upload'),
          name: file.name,
          thumbnailUrl: parsed.originalDataUrl,
          originalUrl: parsed.originalDataUrl,
          width: parsed.width,
          height: parsed.height,
          sourceType: 'upload',
        });
        continue;
      }
      if (isSvgFilename(file.name)) {
        const parsed = await parseSvgToLayers(await file.text(), file.name);
        added.push({
          id: makeBatchId('upload'),
          name: file.name,
          thumbnailUrl: parsed.originalDataUrl,
          originalUrl: parsed.originalDataUrl,
          width: parsed.width,
          height: parsed.height,
          sourceType: 'upload',
        });
        continue;
      }
      if (isRawCameraFilename(file.name)) {
        const extracted = await extractRawFilePreviewAndMetadata(await file.arrayBuffer(), file.name);
        added.push({
          id: makeBatchId('upload'),
          name: file.name,
          thumbnailUrl: extracted.previewDataUrl,
          originalUrl: extracted.previewDataUrl,
          width: extracted.width,
          height: extracted.height,
          sourceType: 'upload',
          exif: {
            cameraMakeModel: extracted.cameraMakeModel,
          },
        });
        continue;
      }
      const loaded = await fileToDataUrl(file, 2000);
      added.push({
        id: makeBatchId('upload'),
        name: loaded.name,
        thumbnailUrl: loaded.dataUrl,
        originalUrl: loaded.dataUrl,
        width: loaded.width,
        height: loaded.height,
        sourceType: 'upload',
        exif: loaded.exif,
      });
    } catch {
      // Skip unsupported or corrupt file
    }
  }
  return added;
}

async function computeEnhanceForDataUrl(
  dataUrl: string,
  mode: AutoEnhanceMode
): Promise<Partial<PresetParameters>> {
  const img = await loadImageElement(dataUrl);
  const c = document.createElement('canvas');
  const sw = 240;
  const sh = Math.max(120, Math.round((img.height / img.width) * sw));
  c.width = sw;
  c.height = sh;
  const ctx = c.getContext('2d');
  if (!ctx) return {};
  ctx.drawImage(img, 0, 0, sw, sh);
  const imgData = ctx.getImageData(0, 0, sw, sh);
  const metrics = analyzeImageMetrics(imgData.data, sw, sh);
  return computeAutoEnhance(metrics, mode);
}

/**
 * Resolves an ActionMacro's ordered steps into batch-compatible preset, adjustments, and transform.
 */
export async function resolveActionMacroForBatch(params: {
  macro: ActionMacro;
  allPresets: PresetDefinition[];
  dataUrl: string;
}): Promise<{
  preset: PresetDefinition | null;
  presetIntensity: number;
  autoEnhanceParams?: Partial<PresetParameters>;
  autoEnhanceMode?: AutoEnhanceMode;
  adjustments: Partial<PresetParameters>;
  rotation90?: 0 | 90 | 180 | 270;
}> {
  let preset: PresetDefinition | null = null;
  let presetIntensity = 100;
  let autoEnhanceParams: Partial<PresetParameters> | undefined;
  let autoEnhanceMode: AutoEnhanceMode | undefined;
  let adjustments: Partial<PresetParameters> = {};
  let rotation90: 0 | 90 | 180 | 270 | undefined;

  for (const step of params.macro.steps) {
    if (step.kind === 'preset' && typeof step.payload.presetId === 'string') {
      preset = params.allPresets.find((p) => p.id === step.payload.presetId) ?? preset;
      presetIntensity =
        typeof step.payload.intensity === 'number' ? step.payload.intensity : presetIntensity;
    } else if (step.kind === 'auto-enhance') {
      const m = (step.payload.mode as AutoEnhanceMode) || 'balanced';
      autoEnhanceMode = m;
      autoEnhanceParams = await computeEnhanceForDataUrl(params.dataUrl, m);
    } else if (step.kind === 'adjustment') {
      adjustments = mergeBatchAdjustments(adjustments, step.payload as Partial<PresetParameters>);
    } else if (step.kind === 'rotate' && typeof step.payload.rotation90 === 'number') {
      rotation90 = step.payload.rotation90 as 0 | 90 | 180 | 270;
    }
  }

  return {
    preset,
    presetIntensity,
    autoEnhanceParams,
    autoEnhanceMode,
    adjustments,
    rotation90,
  };
}

/**
 * Executes non-destructive batch preset / AI enhancement / custom grade / macro across a queue of photos.
 */
export async function runBatchQueue(params: {
  items: BatchSourceItem[];
  config: BatchProcessConfig;
  allPresets: PresetDefinition[];
  onProgress?: (completed: number, total: number, currentName: string) => void;
  shouldCancel?: () => boolean;
}): Promise<BatchProcessedResult[]> {
  const { items, config, allPresets, onProgress, shouldCancel } = params;
  const staticPreset =
    (config.mode === 'preset' || config.mode === 'both') && config.presetId
      ? allPresets.find((p) => p.id === config.presetId) ?? null
      : null;

  const selectedMacro =
    config.mode === 'macro' && config.macroId
      ? config.actionMacros?.find((m) => m.id === config.macroId) ?? null
      : null;

  const results: BatchProcessedResult[] = [];
  const total = items.length;

  for (let i = 0; i < total; i++) {
    if (shouldCancel?.()) break;
    const item = items[i];
    onProgress?.(i, total, item.name);

    let dataUrl = item.originalUrl;
    let width = item.width;
    let height = item.height;

    if (!dataUrl.startsWith('data:')) {
      const converted = await urlToDataUrl(dataUrl, 1800);
      dataUrl = converted.dataUrl;
      width = converted.width;
      height = converted.height;
    }

    let itemPreset = staticPreset;
    let itemPresetIntensity = config.presetIntensity;
    let enhanceParams: Partial<PresetParameters> | undefined;
    let enhanceMode: AutoEnhanceMode | undefined;
    let manualOverrides: Partial<PresetParameters> | undefined = config.manualAdjustments;
    let macroRotation: 0 | 90 | 180 | 270 | undefined;

    if (config.mode === 'auto-enhance' || config.mode === 'both') {
      enhanceMode = config.autoEnhanceMode;
      enhanceParams = await computeEnhanceForDataUrl(dataUrl, config.autoEnhanceMode);
    } else if (config.mode === 'macro' && selectedMacro) {
      const macroOut = await resolveActionMacroForBatch({
        macro: selectedMacro,
        allPresets,
        dataUrl,
      });
      itemPreset = macroOut.preset;
      itemPresetIntensity = macroOut.presetIntensity;
      enhanceParams = macroOut.autoEnhanceParams;
      enhanceMode = macroOut.autoEnhanceMode;
      manualOverrides = mergeBatchAdjustments(macroOut.adjustments, config.manualAdjustments);
      macroRotation = macroOut.rotation90;
    }

    const resolvedExif: ExifMetadata | undefined = config.stripMetadata
      ? undefined
      : config.syncExif && config.exifMetadata
        ? {
            ...config.exifMetadata,
            syncedAt: new Date().toISOString(),
          }
        : item.exif ?? item.existingDoc?.exif;

    const renamed = config.renameConfig?.enabled
      ? formatBatchFilename({
          originalName: item.name,
          queueIndex: i,
          exportFormat: config.exportFormat,
          renameConfig: config.renameConfig,
          presetName: itemPreset?.name ?? selectedMacro?.name ?? null,
          exifDate: resolvedExif?.captureDate,
        })
      : null;

    let resPresetName: string | null = null;
    if (config.resolutionScale && config.resolutionScale !== 'none') {
      const enhanced = await enhanceImageResolutionOffline(dataUrl, {
        scale: config.resolutionScale,
        presetId: config.resolutionPresetId ?? 'hd-clarity',
      });
      dataUrl = enhanced.dataUrl;
      width = enhanced.width;
      height = enhanced.height;
      const foundResPreset = RESOLUTION_ENHANCE_PRESETS.find(
        (p) => p.id === (config.resolutionPresetId ?? 'hd-clarity')
      );
      resPresetName = `${config.resolutionScale.toUpperCase()} ${foundResPreset?.name ?? 'HD Super Clarity'}`;
    }

    const outputDisplayName = renamed ? renamed.filename : item.name;
    const finalRotation = macroRotation ?? config.rotation90 ?? 0;
    const cropRect = computeBatchCropRect(
      finalRotation === 90 || finalRotation === 270 ? height : width,
      finalRotation === 90 || finalRotation === 270 ? width : height,
      config.aspectCrop
    );

    const adjustedBaseLayers = item.existingDoc?.layers
      ? item.existingDoc.layers.map((l) =>
          resPresetName && l.type === 'image' && l.visible && l.rasterDataUrl
            ? { ...l, rasterDataUrl: dataUrl, width, height }
            : l
        )
      : undefined;

    const doc = buildBatchDocument({
      name: outputDisplayName,
      originalDataUrl: dataUrl,
      width,
      height,
      preset: itemPreset,
      presetIntensity: itemPresetIntensity,
      autoEnhanceParams: enhanceParams,
      autoEnhanceMode: enhanceMode,
      manualOverrides,
      macroName: selectedMacro?.name,
      baseLayers: adjustedBaseLayers,
      crop: cropRect ?? item.existingDoc?.crop ?? null,
      transform: {
        rotation90: finalRotation,
        flipH: Boolean(config.flipH),
        flipV: Boolean(config.flipV),
      },
      exif: resolvedExif,
      exifSynced: Boolean(config.syncExif && config.exifMetadata),
    });

    // Render crisp preview thumbnail for the results review grid
    const previewCanvas = document.createElement('canvas');
    await renderDocumentToCanvas(previewCanvas, {
      originalDataUrl: doc.originalDataUrl,
      width: doc.width,
      height: doc.height,
      activePreset: itemPreset,
      presetIntensity: doc.presetIntensity,
      manualAdjustments: doc.manualAdjustments,
      layers: doc.layers,
      crop: doc.crop,
      transform: doc.transform,
      maxPreviewDim: 480,
      applyEdits: true,
    });
    const previewDataUrl = await canvasToDataUrlAsync(previewCanvas, 'image/jpeg', 0.88);

    const sizeResolved = resolveBatchTargetSize(width, height, {
      resizeMode: config.resizeMode,
      resizePresetId: config.resizePresetId,
      maxLongEdge: config.maxLongEdge,
      targetWidth: config.targetWidth,
      targetHeight: config.targetHeight,
      aspectCrop: config.aspectCrop,
      rotation90: finalRotation,
    });

    const exported = await exportDocumentBlob(doc, itemPreset, {
      format: config.exportFormat,
      quality: config.exportQuality,
      targetWidth: sizeResolved.targetWidth,
      targetHeight: sizeResolved.targetHeight,
      transparentBackground: config.transparentBackground,
      sharpen: config.outputSharpen,
      watermark: config.watermark,
      iccProfile: config.iccProfile,
      bleedMm: config.bleedMm,
      cropMarks: config.cropMarks,
      dpi: config.dpi,
    });

    let finalBlob = exported.blob;
    if (config.exportFormat === 'jpeg' && resolvedExif && !config.stripMetadata) {
      finalBlob = await embedExifInJpegBlob(exported.blob, resolvedExif);
    }

    const summaryParts: string[] = [];
    if (selectedMacro) summaryParts.push(`Macro: ${selectedMacro.name}`);
    if (resPresetName) summaryParts.push(resPresetName);
    if (enhanceParams && enhanceMode) summaryParts.push(`AI ${enhanceMode}`);
    if (itemPreset) summaryParts.push(`${itemPreset.name} (${itemPresetIntensity}%)`);
    if (manualOverrides && Object.values(manualOverrides).some((v) => typeof v === 'number' && v !== 0)) {
      summaryParts.push('Tone Override');
    }
    if (config.aspectCrop && config.aspectCrop !== 'original') summaryParts.push(config.aspectCrop);
    if (config.watermark?.enabled) summaryParts.push('Watermark');
    if (config.stripMetadata) summaryParts.push('Metadata Stripped');
    else if (config.syncExif && resolvedExif) summaryParts.push('EXIF Synced');
    if (renamed) summaryParts.push('Renamed');

    results.push({
      id: makeBatchId('batch-res'),
      sourceId: item.id,
      name: outputDisplayName,
      originalDataUrl: dataUrl,
      previewDataUrl,
      document: doc,
      blob: finalBlob,
      filename: renamed ? renamed.filename : exported.filename,
      width: exported.width,
      height: exported.height,
      byteSize: finalBlob.size,
      appliedSummary: summaryParts.join(' · ') || 'Original',
      exif: resolvedExif,
      exifSummary: formatExifSummary(resolvedExif),
    });

    onProgress?.(i + 1, total, item.name);
    await new Promise((r) => setTimeout(r, 12));
  }

  return results;
}
