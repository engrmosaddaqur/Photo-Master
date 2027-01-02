import { readSafeStorageJson, writeSafeStorageJson } from './safeStorage';
import {
  SavedExportPreset,
  loadCustomExportPresets,
  saveCustomExportPreset,
} from './exportPresetsStore';
import {
  TextStylePreset,
  loadCustomTextStyles,
  saveCustomTextStyle,
} from './textStylesStore';
import {
  WorkspaceProfile,
  loadCustomWorkspaceProfiles,
  saveCustomWorkspaceProfile,
} from './workspaceProfilesStore';

export const SWATCHES_STORAGE_KEY = 'photomaster_custom_swatches';

export interface StudioToolkitPack {
  format: 'photomaster-toolkit-pack';
  version: 1;
  exportedAt: string;
  swatches: string[];
  exportPresets: SavedExportPreset[];
  textStyles: TextStylePreset[];
  workspaceProfiles?: WorkspaceProfile[];
}

export interface StudioToolkitImportResult {
  ok: boolean;
  importedSwatches: number;
  importedExportPresets: number;
  importedTextStyles: number;
  importedWorkspaceProfiles?: number;
  error?: string;
}

export function buildStudioToolkitPack(storage?: Storage | null): StudioToolkitPack {
  const rawSwatches = readSafeStorageJson<unknown>(SWATCHES_STORAGE_KEY, [], storage);
  const swatches = Array.isArray(rawSwatches)
    ? rawSwatches.filter((s): s is string => typeof s === 'string' && /^#[0-9a-fA-F]{3,6}$/.test(s))
    : [];

  return {
    format: 'photomaster-toolkit-pack',
    version: 1,
    exportedAt: new Date().toISOString(),
    swatches,
    exportPresets: loadCustomExportPresets(storage),
    textStyles: loadCustomTextStyles(storage),
    workspaceProfiles: loadCustomWorkspaceProfiles(storage),
  };
}

export function exportStudioToolkitPackJson(storage?: Storage | null): string {
  return JSON.stringify(buildStudioToolkitPack(storage), null, 2);
}

export function importStudioToolkitPackJson(
  rawJson: string,
  storage?: Storage | null
): StudioToolkitImportResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return {
      ok: false,
      importedSwatches: 0,
      importedExportPresets: 0,
      importedTextStyles: 0,
      error: 'Invalid JSON file.',
    };
  }

  if (!parsed || typeof parsed !== 'object') {
    return {
      ok: false,
      importedSwatches: 0,
      importedExportPresets: 0,
      importedTextStyles: 0,
      error: 'Toolkit pack must be a JSON object.',
    };
  }

  const pack = parsed as Partial<StudioToolkitPack>;
  if (pack.format !== 'photomaster-toolkit-pack' || pack.version !== 1) {
    return {
      ok: false,
      importedSwatches: 0,
      importedExportPresets: 0,
      importedTextStyles: 0,
      error: 'Unrecognized toolkit pack format or version.',
    };
  }

  let importedSwatches = 0;
  if (Array.isArray(pack.swatches)) {
    const existing = readSafeStorageJson<unknown>(SWATCHES_STORAGE_KEY, [], storage);
    const base = Array.isArray(existing)
      ? existing.filter((s): s is string => typeof s === 'string')
      : [];
    const seen = new Set(base.map((s) => s.toLowerCase()));
    const validIncoming = pack.swatches.filter(
      (s): s is string => typeof s === 'string' && /^#[0-9a-fA-F]{3,6}$/.test(s)
    );
    const merged = [...base];
    for (const hex of validIncoming) {
      if (!seen.has(hex.toLowerCase())) {
        seen.add(hex.toLowerCase());
        merged.push(hex);
        importedSwatches++;
      }
    }
    writeSafeStorageJson(SWATCHES_STORAGE_KEY, merged.slice(0, 64), storage);
  }

  let importedExportPresets = 0;
  if (Array.isArray(pack.exportPresets)) {
    for (const preset of pack.exportPresets) {
      if (preset && typeof preset.name === 'string' && preset.name.trim()) {
        const res = saveCustomExportPreset(
          {
            name: preset.name,
            format: preset.format,
            quality: preset.quality,
            dimPresetId: preset.dimPresetId,
            filenameTemplate: preset.filenameTemplate,
            dpi: preset.dpi,
            transparentBg: preset.transparentBg,
            outputSharpen: preset.outputSharpen,
          },
          storage
        );
        if (res.saved) importedExportPresets++;
      }
    }
  }

  let importedTextStyles = 0;
  if (Array.isArray(pack.textStyles)) {
    for (const style of pack.textStyles) {
      if (style && typeof style.name === 'string' && style.name.trim()) {
        const res = saveCustomTextStyle(
          {
            name: style.name,
            role: style.role ?? 'heading',
            fontFamily: style.fontFamily,
            fontSize: style.fontSize,
            fontWeight: style.fontWeight ?? 600,
            letterSpacing: style.letterSpacing ?? 0,
            color: style.color,
            shadow: Boolean(style.shadow),
          },
          storage
        );
        if (res.saved) importedTextStyles++;
      }
    }
  }

  let importedWorkspaceProfiles = 0;
  if (Array.isArray(pack.workspaceProfiles)) {
    for (const profile of pack.workspaceProfiles) {
      if (profile && typeof profile.name === 'string' && profile.name.trim()) {
        const res = saveCustomWorkspaceProfile(
          {
            name: profile.name,
            description: profile.description ?? 'Imported layout',
            platformMode: profile.platformMode ?? 'desktop',
            showLeftToolbar: typeof profile.showLeftToolbar === 'boolean' ? profile.showLeftToolbar : true,
            showBottomFilmstrip:
              typeof profile.showBottomFilmstrip === 'boolean' ? profile.showBottomFilmstrip : true,
            rightPanelTab: profile.rightPanelTab ?? 'presets',
            visionMode: profile.visionMode ?? 'none',
            safeZoneId: profile.safeZoneId ?? 'none',
          },
          storage
        );
        if (res.saved) importedWorkspaceProfiles++;
      }
    }
  }

  return {
    ok: true,
    importedSwatches,
    importedExportPresets,
    importedTextStyles,
    importedWorkspaceProfiles,
  };
}

export function downloadStudioToolkitPack(): void {
  const json = exportStudioToolkitPackJson();
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `photomaster-toolkit-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
