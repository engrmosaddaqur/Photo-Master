// @vitest-environment jsdom
import React, { useEffect, useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { EditorProvider, useEditor } from '../state/EditorContext';
import { translate } from '../i18n/translations';
import { CanvasProofingOverlay } from '../components/CanvasProofingOverlay';
import { DevPipelineModal } from '../components/DevPipelineModal';
import { FilterGalleryModal } from '../components/FilterGalleryModal';
import { LayerEngineModal } from '../components/LayerEngineModal';
import { SelectStudioModal } from '../components/SelectStudioModal';
import { ExportModal } from '../components/ExportModal';
import { SettingsModal } from '../components/SettingsModal';
import { NavigatorPanel } from '../panels/NavigatorPanel';
import { ColorPanel } from '../panels/ColorPanel';
import { InfoPanel } from '../panels/VideoPanels';
import {
  exportStudioToolkitPackJson,
  SWATCHES_STORAGE_KEY,
} from '../services/studioToolkitPack';

beforeEach(() => {
  window.localStorage.clear();
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const StudioSeeder: React.FC<{
  openExport?: boolean;
  openSettings?: boolean;
  lang?: 'en' | 'bn' | 'es' | 'ar';
  children: React.ReactNode;
}> = ({ openExport, openSettings, lang, children }) => {
  const { openCapturedPhoto, setExportModalOpen, setSettingsModalOpen, setLanguage } = useEditor();
  useEffect(() => {
    if (lang) setLanguage(lang);
    void openCapturedPhoto('data:image/png;base64,iVBORw0KGgo=', 800, 600, 'Privacy Test.jpg');
    if (openExport) setExportModalOpen(true);
    if (openSettings) setSettingsModalOpen(true);
  }, [lang, openExport, openSettings, openCapturedPhoto, setExportModalOpen, setSettingsModalOpen, setLanguage]);
  return <>{children}</>;
};

describe('A11y Modals, 4-Language Panel Localization, Proofing Popover & Export Privacy Stripper', () => {
  it('closes DevPipelineModal, FilterGalleryModal, LayerEngineModal, and SelectStudioModal on Escape', () => {
    const closeDev = vi.fn();
    const closeFilter = vi.fn();
    const closeLayer = vi.fn();
    const closeSelect = vi.fn();

    const { rerender } = render(
      <EditorProvider>
        <DevPipelineModal open onClose={closeDev} />
      </EditorProvider>
    );
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(closeDev).toHaveBeenCalledTimes(1);

    rerender(
      <EditorProvider>
        <FilterGalleryModal open onClose={closeFilter} />
      </EditorProvider>
    );
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(closeFilter).toHaveBeenCalledTimes(1);

    rerender(
      <EditorProvider>
        <LayerEngineModal open onClose={closeLayer} />
      </EditorProvider>
    );
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(closeLayer).toHaveBeenCalledTimes(1);

    rerender(
      <EditorProvider>
        <SelectStudioModal open onClose={closeSelect} />
      </EditorProvider>
    );
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(closeSelect).toHaveBeenCalledTimes(1);
  });

  it('toggles Color-Blindness Sim and Social Safe-Zone Overlays from the one-click Proofing popover', () => {
    render(
      <div>
        <canvas data-testid="stage-canvas" />
        <CanvasProofingOverlay />
      </div>
    );

    const toggle = screen.getByLabelText('Toggle canvas proofing menu');
    fireEvent.click(toggle);
    expect(screen.getByTestId('canvas-proofing-popover')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Protan' }));
    expect(screen.getByTestId('stage-canvas').style.filter).toContain('pm-vision-protanopia');

    fireEvent.click(screen.getByRole('button', { name: /Instagram Reels/i }));
    expect(screen.getByTestId('social-safe-zone-overlay')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Reset All' }));
    expect(screen.queryByTestId('social-safe-zone-overlay')).toBeNull();
    expect(screen.getByTestId('stage-canvas').style.filter).toBe('');

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByTestId('canvas-proofing-popover')).toBeNull();
  });

  it('renders Arabic RTL localized labels across studio panels and verifies all 4 language dictionaries', async () => {
    for (const lang of ['en', 'bn', 'es', 'ar'] as const) {
      expect(translate(lang, 'panel.navigator').length).toBeGreaterThan(0);
      expect(translate(lang, 'panel.colorSwatches').length).toBeGreaterThan(0);
      expect(translate(lang, 'panel.metadataPrivacy').length).toBeGreaterThan(0);
      expect(translate(lang, 'panel.copyAuditSummary').length).toBeGreaterThan(0);
      expect(translate(lang, 'panel.channels').length).toBeGreaterThan(0);
      expect(translate(lang, 'panel.paths').length).toBeGreaterThan(0);
      expect(translate(lang, 'panel.actions').length).toBeGreaterThan(0);
    }

    render(
      <EditorProvider>
        <StudioSeeder lang="ar">
          <NavigatorPanel />
          <ColorPanel />
          <InfoPanel />
        </StudioSeeder>
      </EditorProvider>
    );

    await waitFor(() => {
      expect(screen.getByText('المستكشف')).toBeTruthy();
      expect(screen.getByText('اللون والعينات')).toBeTruthy();
      expect(screen.getByText('البيانات الوصفية والخصوصية')).toBeTruthy();
    });
  });

  it('shows Strip EXIF & GPS Metadata privacy control in ExportModal and toggles state', async () => {
    render(
      <EditorProvider>
        <StudioSeeder openExport>
          <ExportModal />
        </StudioSeeder>
      </EditorProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId('export-privacy-control')).toBeTruthy();
    });

    const checkbox = screen.getByLabelText('Strip EXIF and GPS Metadata') as HTMLInputElement;
    expect(checkbox.checked).toBe(false);
    expect(screen.getByText('Keeping')).toBeTruthy();

    fireEvent.click(checkbox);
    expect(checkbox.checked).toBe(true);
    expect(screen.getByText('Stripped')).toBeTruthy();
  });

  it('imports a Portable Studio Toolkit Pack .json file through SettingsModal UI', async () => {
    window.localStorage.setItem(SWATCHES_STORAGE_KEY, JSON.stringify(['#0ea5e9']));
    const packJson = exportStudioToolkitPackJson();
    window.localStorage.clear();

    const ToastProbe: React.FC = () => {
      const { toastMessage } = useEditor();
      return <div data-testid="toast-probe">{toastMessage ?? ''}</div>;
    };

    render(
      <EditorProvider>
        <StudioSeeder openSettings>
          <SettingsModal />
          <ToastProbe />
        </StudioSeeder>
      </EditorProvider>
    );

    await waitFor(() => {
      expect(screen.getByLabelText('Import Studio Toolkit Pack JSON')).toBeTruthy();
    });

    const input = screen.getByLabelText('Import Studio Toolkit Pack JSON') as HTMLInputElement;
    const mockFile = {
      name: 'pack.json',
      text: async () => packJson,
    } as unknown as File;
    fireEvent.change(input, { target: { files: [mockFile] } });

    await waitFor(() => {
      expect(screen.getByTestId('toast-probe').textContent).toContain('Imported 1 swatches');
    });
    expect(JSON.parse(window.localStorage.getItem(SWATCHES_STORAGE_KEY) ?? '[]')).toEqual(['#0ea5e9']);
  });
});
