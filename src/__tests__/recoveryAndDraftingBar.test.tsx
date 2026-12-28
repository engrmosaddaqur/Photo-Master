// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { RecoveryBackupsSection } from '../components/RecoveryBackupsSection';
import { RecoveryBanner } from '../components/RecoveryBanner';
import { DraftingStatusBar } from '../components/DraftingStatusBar';
import {
  clampZoomLevel,
  computeFitZoomScale,
  estimateDocumentMemoryMb,
  formatCursorCoordinate,
  screenDeltaToDocDelta,
} from '../components/canvas/canvasViewportMath';
import {
  exportRecoveryBackupJson,
  importRecoveryCheckpoints,
  listRecoveryCheckpoints,
  parseRecoveryBackupJson,
  RECOVERY_STORAGE_KEY,
  saveRecoveryCheckpoint,
} from '../services/recoveryStore';
import { DEFAULT_SNAP_MODES } from '../services/snapEngine';
import { DEFAULT_TRANSFORM } from '../preset-engine/engine';
import { LayerItem } from '../types/editor';

afterEach(() => {
  cleanup();
  window.localStorage.clear();
});

beforeEach(() => {
  window.localStorage.clear();
});

const SAMPLE_LAYER: LayerItem = {
  id: 'layer-1',
  name: 'Base Photo',
  type: 'image',
  visible: true,
  locked: false,
  opacity: 90,
  blendMode: 'source-over',
};

describe('Offline Recovery Import/Restore, RecoveryBanner & DraftingStatusBar', () => {
  it('validates and imports recovery backup JSON cleanly without crashing on invalid data', () => {
    expect(parseRecoveryBackupJson('not json')).toBeNull();
    expect(parseRecoveryBackupJson(JSON.stringify({ format: 'wrong', checkpoints: [] }))).toBeNull();
    expect(importRecoveryCheckpoints('{"bad":true}').error).toMatch(/Invalid recovery backup/i);

    const saved = saveRecoveryCheckpoint({
      docId: 'doc-imp-1',
      docName: 'Studio_Shot.pmd',
      width: 2048,
      height: 1365,
      activePresetId: 'preset-a',
      presetIntensity: 75,
      manualAdjustments: { exposure: 0.4 },
      crop: null,
      transform: { ...DEFAULT_TRANSFORM },
      layers: [SAMPLE_LAYER],
    });
    expect(saved).not.toBeNull();

    const exported = exportRecoveryBackupJson();
    window.localStorage.clear();
    expect(listRecoveryCheckpoints()).toHaveLength(0);

    const result = importRecoveryCheckpoints(exported);
    expect(result.error).toBeUndefined();
    expect(result.importedCount).toBe(1);
    expect(listRecoveryCheckpoints()[0]?.docName).toBe('Studio_Shot.pmd');

    // Empty bundle rejected gracefully
    const emptyJson = JSON.stringify({
      format: 'photomaster-recovery-backup-v1',
      exportedAt: new Date().toISOString(),
      checkpoints: [],
    });
    expect(importRecoveryCheckpoints(emptyJson).error).toMatch(/no checkpoints/i);
  });

  it('supports Restore action and JSON file import inside RecoveryBackupsSection', async () => {
    const saved = saveRecoveryCheckpoint({
      docId: 'doc-restore',
      docName: 'Blueprint_Sheet.pmd',
      width: 1920,
      height: 1080,
      activePresetId: null,
      presetIntensity: 100,
      manualAdjustments: {},
      crop: null,
      transform: { ...DEFAULT_TRANSFORM },
      layers: [SAMPLE_LAYER],
    });
    const backupJson = exportRecoveryBackupJson();
    window.localStorage.clear();

    const onRestore = vi.fn((_cp: { docId: string }) => true);
    render(<RecoveryBackupsSection onRestoreCheckpoint={onRestore} />);

    // Import valid JSON file via hidden file input
    const fileInput = screen.getByLabelText('Import Recovery Backup JSON File') as HTMLInputElement;
    const validFile = {
      name: 'backup.json',
      text: async () => backupJson,
    } as unknown as File;
    Object.defineProperty(fileInput, 'files', { value: [validFile], configurable: true });
    fireEvent.change(fileInput);

    await waitFor(() => {
      expect(screen.getByText('Blueprint_Sheet.pmd')).toBeTruthy();
    });

    fireEvent.click(screen.getByLabelText('Restore recovery checkpoint for Blueprint_Sheet.pmd'));
    expect(onRestore).toHaveBeenCalledTimes(1);
    expect(onRestore).toHaveBeenCalledWith(expect.objectContaining({ docId: saved?.docId }));
    expect(window.localStorage.getItem(RECOVERY_STORAGE_KEY)).toBeTruthy();
  });

  it('renders RecoveryBanner and wires Restore Latest, Manage, and Dismiss', () => {
    const cp = saveRecoveryCheckpoint({
      docId: 'doc-banner',
      docName: 'Site_Plan.pmd',
      width: 1600,
      height: 900,
      activePresetId: null,
      presetIntensity: 100,
      manualAdjustments: {},
      crop: null,
      transform: { ...DEFAULT_TRANSFORM },
      layers: [SAMPLE_LAYER],
    })!;

    const onRestore = vi.fn();
    const onOpenBackups = vi.fn();
    const onDismiss = vi.fn();

    render(
      <RecoveryBanner
        checkpoint={cp}
        totalCount={2}
        onRestore={onRestore}
        onOpenBackups={onOpenBackups}
        onDismiss={onDismiss}
      />
    );

    expect(screen.getByTestId('recovery-banner')).toBeTruthy();
    expect(screen.getByText('Site_Plan.pmd')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Restore Latest/i }));
    fireEvent.click(screen.getByRole('button', { name: /Manage/i }));
    fireEvent.click(screen.getByLabelText('Dismiss Recovery Banner'));

    expect(onRestore).toHaveBeenCalledWith(cp);
    expect(onOpenBackups).toHaveBeenCalledTimes(1);
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it('renders DraftingStatusBar with Polar/OSNAP toggles and zoom actions', () => {
    const onTogglePolar = vi.fn();
    const onToggleOsnap = vi.fn();
    const onZoomChange = vi.fn();
    const onResetZoom = vi.fn();

    render(
      <DraftingStatusBar
        activeTool="brush-tool"
        docWidth={1920}
        docHeight={1080}
        dpi={300}
        bitDepth={16}
        layerCount={4}
        estDocSizeMb="63.3"
        cursorCoords={{ x: 420.4, y: 127.8 }}
        showRulers={true}
        onToggleRulers={vi.fn()}
        showGrid={false}
        onToggleGrid={vi.fn()}
        snapToGuides={true}
        onToggleSnapToGuides={vi.fn()}
        snapModes={{ ...DEFAULT_SNAP_MODES, polar: true, endpoint: false }}
        onTogglePolar={onTogglePolar}
        onToggleOsnap={onToggleOsnap}
        theme="midnight"
        onCycleTheme={vi.fn()}
        zoom={1}
        hasActiveDoc={true}
        onZoomChange={onZoomChange}
        onResetZoom={onResetZoom}
      />
    );

    expect(screen.getByTestId('drafting-status-bar')).toBeTruthy();
    expect(screen.getByText('X:420 Y:128')).toBeTruthy();
    expect(screen.getByText('RGB/16')).toBeTruthy();

    const polarBtn = screen.getByLabelText('Toggle Polar Tracking');
    const osnapBtn = screen.getByLabelText('Toggle Object Snap');
    expect(polarBtn.getAttribute('aria-pressed')).toBe('true');
    expect(osnapBtn.getAttribute('aria-pressed')).toBe('false');

    fireEvent.click(polarBtn);
    fireEvent.click(osnapBtn);
    fireEvent.click(screen.getByLabelText('Zoom In'));
    fireEvent.click(screen.getByText('100%'));

    expect(onTogglePolar).toHaveBeenCalledTimes(1);
    expect(onToggleOsnap).toHaveBeenCalledTimes(1);
    expect(onZoomChange).toHaveBeenCalledWith(1.25);
    expect(onResetZoom).toHaveBeenCalledTimes(1);
  });

  it('computes viewport zoom, pan delta, memory estimate, and coordinate formatting accurately', () => {
    expect(clampZoomLevel(0.01)).toBe(0.1);
    expect(clampZoomLevel(20)).toBe(8);
    expect(clampZoomLevel(NaN)).toBe(1);
    expect(computeFitZoomScale(2000, 1000, 1096, 696, 48)).toBe(0.5);
    expect(screenDeltaToDocDelta(100, -50, 2)).toEqual({ dx: 50, dy: -25 });
    expect(Number(estimateDocumentMemoryMb(1024, 1024, 8, 2))).toBeCloseTo(8, 1);
    expect(formatCursorCoordinate(null)).toBe('—');
    expect(formatCursorCoordinate(99.6)).toBe('100');
  });
});
