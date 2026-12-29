// @vitest-environment jsdom
import React, { useEffect } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { EditorProvider, useEditor } from '../state/EditorContext';
import { ExportModal } from '../components/ExportModal';
import { ShortcutsModal } from '../components/ShortcutsModal';
import { HistoryPanel } from '../panels/HistoryPanel';
import { readPwaShareTargetFiles } from '../services/nativeBridge';
import * as cheatSheetMod from '../services/shortcutsCheatSheet';
import { getLanguageDir, translate, TranslationKey } from '../i18n/translations';
import { loadWorkspaceState, saveWorkspaceState } from '../workspace/workspaceEngine';
import { loadVirtualFs, saveVirtualFs } from '../services/universalFileSystem';
import {
  loadPersistedSlotSelections,
  savePersistedSlotSelections,
} from '../workspace/photoshopToolCatalog';

beforeEach(() => {
  window.localStorage.clear();
  window.history.replaceState({}, '', '/');
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const ModalDriver: React.FC<{
  openExport?: boolean;
  openShortcuts?: boolean;
  seedDoc?: boolean;
  lang?: 'en' | 'bn' | 'es' | 'ar';
  children: React.ReactNode;
}> = ({ openExport, openShortcuts, seedDoc, lang, children }) => {
  const { setExportModalOpen, setShortcutsModalOpen, setLanguage, openCapturedPhoto } = useEditor();
  useEffect(() => {
    if (lang) setLanguage(lang);
    if (seedDoc) {
      void openCapturedPhoto('data:image/png;base64,iVBORw0KGgo=', 800, 600, 'Test Photo');
    }
    if (openExport) setExportModalOpen(true);
    if (openShortcuts) setShortcutsModalOpen(true);
  }, [lang, seedDoc, openExport, openShortcuts, setExportModalOpen, setShortcutsModalOpen, setLanguage, openCapturedPhoto]);
  return <>{children}</>;
};

describe('Share Target Receiver, Export/Shortcuts UI, Localization & SafeStorage', () => {
  it('ingests cached Web Share Target files with X-Share-Filename and cleans query params', async () => {
    window.history.replaceState({}, '', '/?share-target=1&title=Sunset&text=Shared');
    const fakeReq = new Request('http://localhost/__share-target__/abc-0-fallback.png');
    const fakeBlob = new Blob([new Uint8Array([137, 80, 78, 71])], { type: 'image/png' });
    const fakeResp = {
      blob: async () => fakeBlob,
      headers: new Headers({
        'Content-Type': 'image/png',
        'X-Share-Filename': encodeURIComponent('sunset photo.png'),
      }),
    };
    const deleteFn = vi.fn().mockResolvedValue(true);
    const mockCache = {
      keys: vi.fn().mockResolvedValue([fakeReq]),
      match: vi.fn().mockResolvedValue(fakeResp),
      delete: deleteFn,
    };
    const origCaches = (globalThis as { caches?: unknown }).caches;
    Object.defineProperty(globalThis, 'caches', {
      configurable: true,
      value: { open: vi.fn().mockResolvedValue(mockCache) },
    });

    try {
      const files = await readPwaShareTargetFiles();
      expect(files).toHaveLength(1);
      expect(files[0].name).toBe('sunset photo.png');
      expect(files[0].type).toBe('image/png');
      expect(deleteFn).toHaveBeenCalledWith(fakeReq);
      expect(window.location.search).toBe('');
    } finally {
      Object.defineProperty(globalThis, 'caches', { configurable: true, value: origCaches });
    }
  });

  it('clears share-empty and share-error status query params cleanly', async () => {
    window.history.replaceState({}, '', '/?share-empty=1');
    const files = await readPwaShareTargetFiles();
    expect(files).toEqual([]);
    expect(window.location.search).toBe('');
  });

  it('supports saving, applying, and deleting custom Export Presets inside ExportModal', async () => {
    render(
      <EditorProvider>
        <ModalDriver openExport seedDoc>
          <ExportModal />
        </ModalDriver>
      </EditorProvider>
    );

    await waitFor(() => {
      expect(screen.getByRole('dialog', { name: 'Export Photograph' })).toBeTruthy();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Save Current' }));
    const nameInput = screen.getByLabelText('Export Preset Name');
    fireEvent.change(nameInput, { target: { value: 'Client Proof' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Client Proof' })).toBeTruthy();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Client Proof' }));
    fireEvent.click(screen.getByRole('button', { name: 'Delete export preset Client Proof' }));

    await waitFor(() => {
      expect(screen.queryByRole('button', { name: 'Client Proof' })).toBeNull();
    });
  });

  it('searches shortcuts and triggers printable cheat-sheet download in ShortcutsModal', async () => {
    const dlSpy = vi.spyOn(cheatSheetMod, 'downloadShortcutsCheatSheet').mockImplementation(() => {});

    render(
      <EditorProvider>
        <ModalDriver openShortcuts>
          <ShortcutsModal />
        </ModalDriver>
      </EditorProvider>
    );

    await waitFor(() => {
      expect(screen.getByRole('dialog', { name: 'Keyboard Shortcuts' })).toBeTruthy();
    });

    const search = screen.getByPlaceholderText(/Search shortcuts/i);
    fireEvent.change(search, { target: { value: 'Undo' } });
    expect(screen.getAllByText(/Undo/i).length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole('button', { name: /Download Printable Shortcuts Cheat Sheet/i }));
    expect(dlSpy).toHaveBeenCalledTimes(1);
  });

  it('renders localized ExportModal and HistoryPanel strings across bn/es/ar with RTL direction', async () => {
    const requiredKeys: TranslationKey[] = [
      'export.title',
      'export.presets',
      'shortcuts.title',
      'shortcuts.cheatSheet',
      'history.title',
      'history.back',
      'layers.kindPixel',
      'adjustments.lightTone',
    ];
    for (const lang of ['en', 'bn', 'es', 'ar'] as const) {
      for (const key of requiredKeys) {
        expect(translate(lang, key).trim().length).toBeGreaterThan(0);
      }
    }
    expect(getLanguageDir('ar')).toBe('rtl');
    expect(getLanguageDir('bn')).toBe('ltr');

    render(
      <EditorProvider>
        <ModalDriver openExport seedDoc lang="ar">
          <ExportModal />
          <HistoryPanel />
        </ModalDriver>
      </EditorProvider>
    );

    await waitFor(() => {
      expect(document.documentElement.dir).toBe('rtl');
      expect(document.documentElement.lang).toBe('ar');
      expect(screen.getByRole('dialog', { name: translate('ar', 'export.title') })).toBeTruthy();
      expect(screen.getByText(translate('ar', 'history.title'))).toBeTruthy();
    });
  });

  it('keeps workspace, virtual FS, and tool catalog safe when localStorage throws QuotaExceededError', () => {
    const quotaErr = Object.assign(new Error('Quota exceeded'), { name: 'QuotaExceededError' });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw quotaErr;
    });

    const ws = loadWorkspaceState();
    expect(() => saveWorkspaceState(ws)).not.toThrow();

    const vfs = loadVirtualFs();
    expect(() => saveVirtualFs(vfs)).not.toThrow();

    const slots = loadPersistedSlotSelections();
    expect(() => savePersistedSlotSelections(slots)).not.toThrow();
  });
});
