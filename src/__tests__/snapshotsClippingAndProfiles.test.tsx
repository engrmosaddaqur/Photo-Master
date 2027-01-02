// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  copySnapshotToDocuments,
  deleteHistorySnapshot,
  loadHistorySnapshots,
  saveHistorySnapshot,
} from '../services/historySnapshotsStore';
import {
  float16BitsToFloat32,
  float32ToFloat16Bits,
} from '../services/exrTiffIccFormats';
import {
  applyClippingOverlayToImageData,
  computeClippingStats,
} from '../services/exposureClipping';
import {
  BUILTIN_WORKSPACE_PROFILES,
  deleteCustomWorkspaceProfile,
  loadCustomWorkspaceProfiles,
  saveCustomWorkspaceProfile,
} from '../services/workspaceProfilesStore';
import {
  exportStudioToolkitPackJson,
  importStudioToolkitPackJson,
} from '../services/studioToolkitPack';
import { translate, TranslationKey } from '../i18n/translations';
import { AppLanguage } from '../types/editor';

describe('Named History Snapshots, Exposure Clipping, Workspace Profiles & Modal i18n', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('saves, loads, scopes per document, and deletes named history snapshots', () => {
    const res1 = saveHistorySnapshot({
      docId: 'doc-a',
      name: 'Warm Golden Hour',
      presetId: 'preset-warm',
      presetIntensity: 78,
      manualAdjustments: { exposure: 12, temperature: 20 },
      layerCount: 3,
    });
    expect(res1.saved?.name).toBe('Warm Golden Hour');
    expect(loadHistorySnapshots('doc-a')).toHaveLength(1);
    expect(loadHistorySnapshots('doc-b')).toHaveLength(0);

    const res2 = saveHistorySnapshot({
      docId: 'doc-a',
      name: 'Moody Monochrome',
      presetId: null,
      presetIntensity: 100,
      manualAdjustments: { saturation: -100 },
      layerCount: 1,
    });
    expect(loadHistorySnapshots('doc-a')).toHaveLength(2);
    expect(loadHistorySnapshots('doc-a')[0].name).toBe('Moody Monochrome');

    const afterDelete = deleteHistorySnapshot('doc-a', res2.saved!.id);
    expect(afterDelete).toHaveLength(1);
    expect(afterDelete[0].name).toBe('Warm Golden Hour');
  });

  it('computes accurate shadow/highlight clipping stats and colors RGBA overlay', () => {
    // 4 pixels: pure black (shadow), mid-gray, pure white (highlight), transparent black
    const src = new Uint8ClampedArray([
      0, 0, 0, 255,
      128, 128, 128, 255,
      255, 255, 255, 255,
      0, 0, 0, 0,
    ]);
    const stats = computeClippingStats(src);
    expect(stats.shadowClipped).toBe(1);
    expect(stats.highlightClipped).toBe(1);
    expect(stats.shadowPct).toBe(25);
    expect(stats.highlightPct).toBe(25);

    const dst = new Uint8ClampedArray(src.length);
    applyClippingOverlayToImageData(src, dst, { shadows: true, highlights: true });
    // Shadow pixel -> electric sky-blue [56, 189, 248, 210]
    expect(Array.from(dst.slice(0, 4))).toEqual([56, 189, 248, 210]);
    // Midtone pixel -> transparent
    expect(Array.from(dst.slice(4, 8))).toEqual([0, 0, 0, 0]);
    // Highlight pixel -> vivid red [255, 45, 85, 210]
    expect(Array.from(dst.slice(8, 12))).toEqual([255, 45, 85, 210]);
    // Transparent source -> transparent output
    expect(Array.from(dst.slice(12, 16))).toEqual([0, 0, 0, 0]);
  });

  it('supports built-in and custom Workspace Profiles and round-trips through StudioToolkitPack', () => {
    expect(BUILTIN_WORKSPACE_PROFILES.length).toBeGreaterThanOrEqual(4);
    const ids = BUILTIN_WORKSPACE_PROFILES.map((p) => p.name);
    expect(ids).toContain('Photography');
    expect(ids).toContain('Retouching');
    expect(ids).toContain('Typography');

    const saved = saveCustomWorkspaceProfile({
      name: 'Client Delivery',
      description: 'Clean export desk',
      platformMode: 'desktop',
      showLeftToolbar: false,
      showBottomFilmstrip: true,
      rightPanelTab: 'info',
      visionMode: 'none',
      safeZoneId: 'none',
    });
    expect(saved.saved?.name).toBe('Client Delivery');
    expect(loadCustomWorkspaceProfiles()).toHaveLength(1);

    const exportedJson = exportStudioToolkitPackJson();
    expect(exportedJson).toContain('Client Delivery');

    window.localStorage.clear();
    expect(loadCustomWorkspaceProfiles()).toHaveLength(0);

    const imported = importStudioToolkitPackJson(exportedJson);
    expect(imported.ok).toBe(true);
    expect(imported.importedWorkspaceProfiles).toBe(1);
    expect(loadCustomWorkspaceProfiles()[0].name).toBe('Client Delivery');

    const afterDelete = deleteCustomWorkspaceProfile(loadCustomWorkspaceProfiles()[0].id);
    expect(afterDelete).toHaveLength(0);
  });

  it('provides non-empty localized modal.* keys across en, bn, es, and ar', () => {
    const languages: AppLanguage[] = ['en', 'bn', 'es', 'ar'];
    const keys: TranslationKey[] = [
      'modal.close',
      'modal.about',
      'modal.batch',
      'modal.beforeAfter',
      'modal.commandPalette',
      'modal.commandSearch',
      'modal.devPipeline',
      'modal.filterGallery',
      'modal.guidedTour',
      'modal.layerEngine',
      'modal.mockup3d',
      'modal.multiMerge',
      'modal.print',
      'modal.rawDevelop',
      'modal.resolution',
      'modal.selectMask',
      'modal.selectStudio',
      'modal.videoExtract',
      'modal.workflow',
      'proofing.button',
      'proofing.title',
      'proofing.resetAll',
      'proofing.visionSim',
      'proofing.safeZones',
      'proofing.matchDoc',
      'proofing.clipping',
      'proofing.shadowsBlue',
      'proofing.highlightsRed',
      'proofing.turnOffVision',
      'proofing.hideSafeZone',
      'proofing.turnOffClipping',
      'snapshots.saved',
      'snapshots.applyAll',
      'snapshots.preview',
      'snapshots.restore',
      'profiles.title',
      'profiles.description',
      'profiles.savePlaceholder',
    ];
    for (const lang of languages) {
      for (const key of keys) {
        const val = translate(lang, key);
        expect(val.trim().length).toBeGreaterThan(0);
        expect(val).not.toBe(key);
      }
    }
    vi.restoreAllMocks();
  });

  it('copies a named snapshot across multiple open documents and round-trips extracted float16 codec', () => {
    const res = saveHistorySnapshot({
      docId: 'doc-src',
      name: 'Editorial Matte',
      presetId: 'preset-matte',
      presetIntensity: 65,
      manualAdjustments: { contrast: -10, exposure: 5 },
      layerCount: 2,
    });
    const copied = copySnapshotToDocuments(res.saved!, ['doc-src', 'doc-2', 'doc-3']);
    expect(copied).toBe(2);
    expect(loadHistorySnapshots('doc-2')[0].name).toBe('Editorial Matte');
    expect(loadHistorySnapshots('doc-3')[0].manualAdjustments.contrast).toBe(-10);

    // Extracted exrTiffIccFormats half-float round-trip sanity check
    expect(float16BitsToFloat32(float32ToFloat16Bits(1.5))).toBeCloseTo(1.5, 3);
    expect(float16BitsToFloat32(float32ToFloat16Bits(0.25))).toBeCloseTo(0.25, 3);
  });
});
