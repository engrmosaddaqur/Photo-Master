import { ExportFormat } from '../export/exporter';
import { readSafeStorageJson, writeSafeStorageJson } from './safeStorage';

export const EXPORT_PRESETS_STORAGE_KEY = 'photomaster_export_presets_v1';
const MAX_CUSTOM_EXPORT_PRESETS = 20;

export interface SavedExportPreset {
  id: string;
  name: string;
  format: ExportFormat;
  quality: number;
  dimPresetId: string;
  filenameTemplate: string;
  dpi: number;
  transparentBg: boolean;
  outputSharpen: boolean;
  builtIn?: boolean;
}

export const BUILTIN_EXPORT_PRESETS: SavedExportPreset[] = [
  {
    id: 'builtin-web-webp',
    name: 'Web Fast (WebP 85%)',
    format: 'webp',
    quality: 85,
    dimPresetId: 'original',
    filenameTemplate: '{name}-web',
    dpi: 72,
    transparentBg: false,
    outputSharpen: true,
    builtIn: true,
  },
  {
    id: 'builtin-print-png',
    name: 'Lossless PNG (300 DPI)',
    format: 'png',
    quality: 100,
    dimPresetId: 'original',
    filenameTemplate: '{name}-print',
    dpi: 300,
    transparentBg: true,
    outputSharpen: false,
    builtIn: true,
  },
  {
    id: 'builtin-archive-jpg',
    name: 'High-Quality JPG (94%)',
    format: 'jpeg',
    quality: 94,
    dimPresetId: 'original',
    filenameTemplate: '{name}-master',
    dpi: 300,
    transparentBg: false,
    outputSharpen: false,
    builtIn: true,
  },
];

function isValidPreset(item: unknown): item is SavedExportPreset {
  if (!item || typeof item !== 'object') return false;
  const p = item as Partial<SavedExportPreset>;
  return (
    typeof p.id === 'string' &&
    p.id.length > 0 &&
    typeof p.name === 'string' &&
    p.name.trim().length > 0 &&
    typeof p.format === 'string' &&
    typeof p.quality === 'number' &&
    typeof p.dimPresetId === 'string' &&
    typeof p.filenameTemplate === 'string'
  );
}

export function loadCustomExportPresets(storage?: Storage | null): SavedExportPreset[] {
  const raw = readSafeStorageJson<unknown>(EXPORT_PRESETS_STORAGE_KEY, [], storage);
  if (!Array.isArray(raw)) return [];
  return raw.filter(isValidPreset).slice(0, MAX_CUSTOM_EXPORT_PRESETS);
}

export function saveCustomExportPreset(
  input: Omit<SavedExportPreset, 'id' | 'builtIn'>,
  storage?: Storage | null
): { presets: SavedExportPreset[]; saved: SavedExportPreset | null; error?: string } {
  const cleanName = input.name.trim();
  if (!cleanName) {
    return {
      presets: loadCustomExportPresets(storage),
      saved: null,
      error: 'Enter a preset name first',
    };
  }

  const current = loadCustomExportPresets(storage);
  const existingIdx = current.findIndex(
    (p) => p.name.toLowerCase() === cleanName.toLowerCase()
  );
  const preset: SavedExportPreset = {
    id:
      existingIdx >= 0
        ? current[existingIdx].id
        : `exp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: cleanName.slice(0, 48),
    format: input.format,
    quality: Math.max(10, Math.min(100, Math.round(input.quality))),
    dimPresetId: input.dimPresetId || 'original',
    filenameTemplate: input.filenameTemplate.trim() || '{name}-photomaster',
    dpi: Math.max(72, Math.min(1200, Math.round(input.dpi || 300))),
    transparentBg: Boolean(input.transparentBg),
    outputSharpen: Boolean(input.outputSharpen),
  };

  const next =
    existingIdx >= 0
      ? current.map((p, i) => (i === existingIdx ? preset : p))
      : [preset, ...current].slice(0, MAX_CUSTOM_EXPORT_PRESETS);

  const writeRes = writeSafeStorageJson(EXPORT_PRESETS_STORAGE_KEY, next, storage);
  if (!writeRes.ok) {
    return { presets: current, saved: null, error: writeRes.error };
  }
  return { presets: next, saved: preset };
}

export function deleteCustomExportPreset(
  id: string,
  storage?: Storage | null
): SavedExportPreset[] {
  const current = loadCustomExportPresets(storage);
  const next = current.filter((p) => p.id !== id);
  writeSafeStorageJson(EXPORT_PRESETS_STORAGE_KEY, next, storage);
  return next;
}
