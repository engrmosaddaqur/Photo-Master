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
import { formatStorageBytes, getLocalStorageHealth } from '../services/localStorageHealth';
import { useModalEscape } from '../hooks/useModalEscape';
import { useUnsavedChangesGuard } from '../hooks/useUnsavedChangesGuard';
import { OfflineIndicator } from '../components/PWAPrompts';
import {
  isQuotaExceededError,
  readSafeStorageJson,
  writeSafeStorageJson,
} from '../services/safeStorage';
import { buildShortcutsCheatSheetHtml } from '../services/shortcutsCheatSheet';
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
    expect(screen.getByTestId('recovery-restore-preview')).toBeTruthy();
    expect(onRestore).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: /Confirm Restore/i }));
    expect(onRestore).toHaveBeenCalledTimes(1);
    expect(onRestore).toHaveBeenCalledWith(expect.objectContaining({ docId: saved?.docId }));
    expect(window.localStorage.getItem(RECOVERY_STORAGE_KEY)).toBeTruthy();
  });

  it('syncs RecoveryBackupsSection live on cross-tab storage events and renders Bengali/Arabic translations', async () => {
    render(<RecoveryBackupsSection language="bn" />);
    expect(screen.getByText('রিকভারি ও লোকাল ব্যাকআপ')).toBeTruthy();

    saveRecoveryCheckpoint({
      docId: 'doc-sync',
      docName: 'CrossTab_Plan.pmd',
      width: 1920,
      height: 1080,
      activePresetId: null,
      presetIntensity: 100,
      manualAdjustments: {},
      crop: null,
      transform: { ...DEFAULT_TRANSFORM },
      layers: [SAMPLE_LAYER],
    });

    window.dispatchEvent(
      new StorageEvent('storage', {
        key: RECOVERY_STORAGE_KEY,
        newValue: window.localStorage.getItem(RECOVERY_STORAGE_KEY),
      })
    );

    await waitFor(() => {
      expect(screen.getByText('CrossTab_Plan.pmd')).toBeTruthy();
    });

    cleanup();
    render(
      <DraftingStatusBar
        activeTool="move"
        docWidth={1280}
        docHeight={720}
        estDocSizeMb="3.5"
        cursorCoords={null}
        showRulers={true}
        onToggleRulers={vi.fn()}
        showGrid={true}
        onToggleGrid={vi.fn()}
        snapToGuides={false}
        onToggleSnapToGuides={vi.fn()}
        snapModes={{ ...DEFAULT_SNAP_MODES }}
        onTogglePolar={vi.fn()}
        onToggleOsnap={vi.fn()}
        theme="midnight"
        onCycleTheme={vi.fn()}
        zoom={1}
        hasActiveDoc={true}
        onZoomChange={vi.fn()}
        onResetZoom={vi.fn()}
        language="ar"
      />
    );
    expect(screen.getByText('المساطر')).toBeTruthy();
    expect(screen.getByText('الشبكة')).toBeTruthy();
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

  it('measures offline localStorage usage accurately and closes dialogs via useModalEscape', () => {
    window.localStorage.setItem(RECOVERY_STORAGE_KEY, JSON.stringify([{ id: 'r1' }]));
    window.localStorage.setItem('photomaster_workspace_v1', '{}');
    window.localStorage.setItem('theme_v2', 'midnight');

    const health = getLocalStorageHealth();
    expect(health.keyCount).toBe(3);
    expect(health.categories.recoveryBytes).toBeGreaterThan(0);
    expect(health.categories.workspaceBytes).toBeGreaterThan(0);
    expect(health.categories.preferencesBytes).toBeGreaterThan(0);
    expect(formatStorageBytes(512)).toBe('512 B');
    expect(formatStorageBytes(2048)).toBe('2.0 KB');

    render(<RecoveryBackupsSection />);
    expect(screen.getByTestId('local-storage-meter')).toBeTruthy();

    const onClose = vi.fn();
    const EscHost: React.FC<{ open: boolean }> = ({ open }) => {
      useModalEscape(open, onClose);
      return <div>{open ? 'open' : 'closed'}</div>;
    };
    const { rerender } = render(<EscHost open={false} />);
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).not.toHaveBeenCalled();

    rerender(<EscHost open={true} />);
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('guards tab close with beforeunload only when unsaved edits exist and announces reconnect', async () => {
    const GuardHost: React.FC<{ dirty: boolean }> = ({ dirty }) => {
      useUnsavedChangesGuard(dirty);
      return null;
    };

    const { rerender } = render(<GuardHost dirty={false} />);
    const cleanEvt = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(cleanEvt);
    expect(cleanEvt.defaultPrevented).toBe(false);

    rerender(<GuardHost dirty={true} />);
    const dirtyEvt = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(dirtyEvt);
    expect(dirtyEvt.defaultPrevented).toBe(true);

    const origOnLine = Object.getOwnPropertyDescriptor(Navigator.prototype, 'onLine');
    Object.defineProperty(window.navigator, 'onLine', { configurable: true, value: false });
    try {
      render(<OfflineIndicator />);
      expect(screen.getByText(/Offline Mode/i)).toBeTruthy();

      Object.defineProperty(window.navigator, 'onLine', { configurable: true, value: true });
      fireEvent(window, new Event('online'));
      await waitFor(() => {
        expect(screen.getByText('Back online')).toBeTruthy();
      });
    } finally {
      if (origOnLine) {
        Object.defineProperty(Navigator.prototype, 'onLine', origOnLine);
      }
      delete (window.navigator as { onLine?: boolean }).onLine;
    }
  });

  it('handles storage quota errors safely, escapes shortcut cheat sheet HTML, and localizes OfflineIndicator', () => {
    const quotaError = Object.assign(new Error('Quota exceeded'), { name: 'QuotaExceededError' });
    expect(isQuotaExceededError(quotaError)).toBe(true);
    const mockQuotaStorage = {
      getItem: () => '{bad json',
      setItem: () => {
        throw quotaError;
      },
      removeItem: () => undefined,
      key: () => null,
      clear: () => undefined,
      length: 0,
    } as unknown as Storage;

    expect(readSafeStorageJson('broken', { ok: true }, mockQuotaStorage)).toEqual({ ok: true });
    const res = writeSafeStorageJson('k', { a: 1 }, mockQuotaStorage);
    expect(res.ok).toBe(false);
    expect(res.quotaExceeded).toBe(true);

    const html = buildShortcutsCheatSheetHtml(
      [
        {
          id: 't1',
          category: 'Editing & History',
          action: 'Undo <Edit>',
          description: 'Safe & fast',
          keys: ['Ctrl', 'Z'],
        },
      ],
      ['Editing & History']
    );
    expect(html).toContain('Undo &lt;Edit&gt;');
    expect(html).toContain('Safe &amp; fast');
    expect(html).not.toContain('Undo <Edit>');

    const origOnLine = Object.getOwnPropertyDescriptor(Navigator.prototype, 'onLine');
    Object.defineProperty(window.navigator, 'onLine', { configurable: true, value: false });
    try {
      render(<OfflineIndicator language="bn" />);
      expect(screen.getByText(/অফলাইন মোড/i)).toBeTruthy();
    } finally {
      if (origOnLine) {
        Object.defineProperty(Navigator.prototype, 'onLine', origOnLine);
      }
      delete (window.navigator as { onLine?: boolean }).onLine;
    }
  });
});
