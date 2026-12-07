import {
  AutoEnhanceMode,
  ExifMetadata,
  LayerItem,
  PhotoDocument,
  PresetDefinition,
  PresetParameters,
} from '../types/editor';
import { analyzeImageMetrics, computeAutoEnhance } from '../preset-engine/analyzer';
import { ExportFormat, exportDocumentBlob } from '../export/exporter';
import { renderDocumentToCanvas } from '../layers/compositor';
import { loadImageElement, urlToDataUrl } from './samplePhotos';
import { embedExifInJpegBlob, formatExifSummary } from './exif';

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

export type BatchOperationMode = 'preset' | 'auto-enhance' | 'both';

export interface BatchProcessConfig {
  mode: BatchOperationMode;
  presetId: string | null;
  presetIntensity: number;
  autoEnhanceMode: AutoEnhanceMode;
  exportFormat: ExportFormat;
  exportQuality: number;
  syncExif?: boolean;
  exifMetadata?: ExifMetadata;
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
  appliedSummary: string;
  exif?: ExifMetadata;
  exifSummary?: string;
}

function makeBatchId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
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
  baseLayers?: LayerItem[];
  exif?: ExifMetadata;
  exifSynced?: boolean;
}): PhotoDocument {
  const baseLayerId = makeBatchId('layer');
  const layers: LayerItem[] = params.baseLayers?.length
    ? structuredClone(params.baseLayers)
    : [
        {
          id: baseLayerId,
          name: 'Original Photo',
          type: 'image',
          visible: true,
          locked: false,
          opacity: 100,
          blendMode: 'source-over',
        },
      ];

  const labelParts: string[] = [];
  if (params.autoEnhanceParams && params.autoEnhanceMode) {
    labelParts.push(`AI Enhance (${params.autoEnhanceMode})`);
  }
  if (params.preset) {
    labelParts.push(`${params.preset.name} (${params.presetIntensity}%)`);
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
    manualAdjustments: params.autoEnhanceParams ? structuredClone(params.autoEnhanceParams) : {},
    layers,
    selectedLayerId: layers[0].id,
    crop: null,
    exif: params.exif ? structuredClone(params.exif) : undefined,
    history: [
      {
        id: makeBatchId('hist'),
        label: historyLabel,
        timestamp: now,
        presetId: params.preset?.id ?? null,
        presetIntensity: Math.max(0, Math.min(100, params.presetIntensity)),
        manualAdjustments: params.autoEnhanceParams ? structuredClone(params.autoEnhanceParams) : {},
        layers: structuredClone(layers),
        crop: null,
      },
    ],
    historyIndex: 0,
    createdAt: now,
    updatedAt: now,
  };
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
 * Executes non-destructive batch preset / AI enhancement across a list of Gallery photos.
 */
export async function runBatchQueue(params: {
  items: BatchSourceItem[];
  config: BatchProcessConfig;
  allPresets: PresetDefinition[];
  onProgress?: (completed: number, total: number, currentName: string) => void;
  shouldCancel?: () => boolean;
}): Promise<BatchProcessedResult[]> {
  const { items, config, allPresets, onProgress, shouldCancel } = params;
  const preset =
    (config.mode === 'preset' || config.mode === 'both') && config.presetId
      ? allPresets.find((p) => p.id === config.presetId) ?? null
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

    let enhanceParams: Partial<PresetParameters> | undefined;
    if (config.mode === 'auto-enhance' || config.mode === 'both') {
      enhanceParams = await computeEnhanceForDataUrl(dataUrl, config.autoEnhanceMode);
    }

    const resolvedExif: ExifMetadata | undefined =
      config.syncExif && config.exifMetadata
        ? {
            ...config.exifMetadata,
            syncedAt: new Date().toISOString(),
          }
        : item.exif ?? item.existingDoc?.exif;

    const doc = buildBatchDocument({
      name: item.name,
      originalDataUrl: dataUrl,
      width,
      height,
      preset,
      presetIntensity: config.presetIntensity,
      autoEnhanceParams: enhanceParams,
      autoEnhanceMode:
        config.mode === 'auto-enhance' || config.mode === 'both'
          ? config.autoEnhanceMode
          : undefined,
      baseLayers: item.existingDoc?.layers,
      exif: resolvedExif,
      exifSynced: Boolean(config.syncExif && config.exifMetadata),
    });

    // Render crisp preview thumbnail for the results review grid
    const previewCanvas = document.createElement('canvas');
    await renderDocumentToCanvas(previewCanvas, {
      originalDataUrl: doc.originalDataUrl,
      width: doc.width,
      height: doc.height,
      activePreset: preset,
      presetIntensity: doc.presetIntensity,
      manualAdjustments: doc.manualAdjustments,
      layers: doc.layers,
      crop: doc.crop,
      maxPreviewDim: 480,
      applyEdits: true,
    });
    const previewDataUrl = previewCanvas.toDataURL('image/jpeg', 0.88);

    const exported = await exportDocumentBlob(doc, preset, {
      format: config.exportFormat,
      quality: config.exportQuality,
    });

    let finalBlob = exported.blob;
    if (config.exportFormat === 'jpeg' && resolvedExif) {
      finalBlob = await embedExifInJpegBlob(exported.blob, resolvedExif);
    }

    const summaryParts: string[] = [];
    if (enhanceParams) summaryParts.push(`AI ${config.autoEnhanceMode}`);
    if (preset) summaryParts.push(`${preset.name} (${config.presetIntensity}%)`);
    if (config.syncExif && resolvedExif) summaryParts.push('EXIF Synced');

    results.push({
      id: makeBatchId('batch-res'),
      sourceId: item.id,
      name: item.name,
      originalDataUrl: dataUrl,
      previewDataUrl,
      document: doc,
      blob: finalBlob,
      filename: exported.filename,
      width: exported.width,
      height: exported.height,
      appliedSummary: summaryParts.join(' + ') || 'Original',
      exif: resolvedExif,
      exifSummary: formatExifSummary(resolvedExif),
    });

    onProgress?.(i + 1, total, item.name);
    // Yield briefly so React UI & progress bar remain responsive
    await new Promise((r) => setTimeout(r, 15));
  }

  return results;
}
