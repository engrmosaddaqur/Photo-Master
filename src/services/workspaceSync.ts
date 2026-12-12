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
