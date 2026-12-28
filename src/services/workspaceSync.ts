import {
  ActionMacro,
  AppLanguage,
  BrushPresetItem,
  PhotoDocument,
  PresetDefinition,
  PressureCurveMode,
  ThemeMode,
} from '../types/editor';

export interface WorkspaceSyncPackage {
  format: 'PHOTO_MASTER_SYNC';
  version: '1.0';
  exportedAt: string;
  deviceLabel: string;
  settings: {
    theme: ThemeMode;
    language: AppLanguage;
    gpuAccelerationEnabled: boolean;
    pressureCurve: PressureCurveMode;
    showRulers: boolean;
  };
  customPresets: PresetDefinition[];
  customBrushes: BrushPresetItem[];
  customActionMacros: ActionMacro[];
  projects: PhotoDocument[];
}

export function serializeWorkspaceSyncPackage(payload: {
  deviceLabel?: string;
  settings: WorkspaceSyncPackage['settings'];
  customPresets: PresetDefinition[];
  customBrushes: BrushPresetItem[];
  customActionMacros: ActionMacro[];
  projects: PhotoDocument[];
}): string {
  const pkg: WorkspaceSyncPackage = {
    format: 'PHOTO_MASTER_SYNC',
    version: '1.0',
    exportedAt: new Date().toISOString(),
    deviceLabel:
      payload.deviceLabel ||
      (typeof navigator !== 'undefined' ? navigator.platform || 'Web Studio' : 'Web Studio'),
    settings: payload.settings,
    customPresets: payload.customPresets,
    customBrushes: payload.customBrushes,
    customActionMacros: payload.customActionMacros.filter((m) => !m.isBuiltin),
    projects: payload.projects,
  };
  return JSON.stringify(pkg, null, 2);
}

export function parseWorkspaceSyncPackage(rawJson: string): WorkspaceSyncPackage {
  const parsed = JSON.parse(rawJson) as Partial<WorkspaceSyncPackage>;
  if (parsed?.format !== 'PHOTO_MASTER_SYNC' || !parsed?.settings) {
    throw new Error('Invalid .pmsync workspace backup package.');
  }
  return {
    format: 'PHOTO_MASTER_SYNC',
    version: '1.0',
    exportedAt: String(parsed.exportedAt || new Date().toISOString()),
    deviceLabel: String(parsed.deviceLabel || 'External Device'),
    settings: {
      theme: parsed.settings.theme || 'system',
      language: parsed.settings.language || 'en',
      gpuAccelerationEnabled: Boolean(parsed.settings.gpuAccelerationEnabled ?? true),
      pressureCurve: parsed.settings.pressureCurve || 'linear',
      showRulers: Boolean(parsed.settings.showRulers),
    },
    customPresets: Array.isArray(parsed.customPresets) ? parsed.customPresets : [],
    customBrushes: Array.isArray(parsed.customBrushes) ? parsed.customBrushes : [],
    customActionMacros: Array.isArray(parsed.customActionMacros) ? parsed.customActionMacros : [],
    projects: Array.isArray(parsed.projects) ? parsed.projects : [],
  };
}

/**
 * Lightweight deterministic FNV-1a checksum for verifying backup/sync integrity.
 */
export function computeSyncChecksum(serialized: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < serialized.length; i++) {
    hash ^= serialized.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

function mergeByIdWithTimestamp<T extends { id: string; updatedAt?: number }>(
  local: T[],
  incoming: T[]
): T[] {
  const map = new Map<string, T>();
  for (const item of local) map.set(item.id, item);
  for (const item of incoming) {
    const existing = map.get(item.id);
    if (!existing) {
      map.set(item.id, item);
    } else if ((item.updatedAt ?? 0) >= (existing.updatedAt ?? 0)) {
      map.set(item.id, item);
    }
  }
  return Array.from(map.values());
}

/**
 * Conflict-safe merge for combining a local workspace state with an imported
 * `.pmsync` or future cloud-synced package without losing custom items or newer documents.
 */
export function mergeWorkspaceSyncPackages(
  local: WorkspaceSyncPackage,
  incoming: WorkspaceSyncPackage
): WorkspaceSyncPackage {
  const localTs = Date.parse(local.exportedAt) || 0;
  const incomingTs = Date.parse(incoming.exportedAt) || 0;
  return {
    format: 'PHOTO_MASTER_SYNC',
    version: '1.0',
    exportedAt: new Date(Math.max(localTs, incomingTs, Date.now())).toISOString(),
    deviceLabel: incomingTs >= localTs ? incoming.deviceLabel : local.deviceLabel,
    settings: incomingTs >= localTs ? incoming.settings : local.settings,
    customPresets: mergeByIdWithTimestamp(local.customPresets, incoming.customPresets),
    customBrushes: mergeByIdWithTimestamp(local.customBrushes, incoming.customBrushes),
    customActionMacros: mergeByIdWithTimestamp(
      local.customActionMacros,
      incoming.customActionMacros
    ),
    projects: mergeByIdWithTimestamp(local.projects, incoming.projects),
  };
}

