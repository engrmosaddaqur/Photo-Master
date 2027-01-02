// @vitest-environment jsdom
import React, { useEffect } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { EditorProvider, useEditor } from '../state/EditorContext';
import {
  VISION_SIM_PRESETS,
  getVisionSimFilterCss,
  getVisionSimPreset,
} from '../services/visionSim';
import {
  SOCIAL_SAFE_ZONE_PRESETS,
  getSocialSafeZonePreset,
} from '../services/socialSafeZones';
import {
  BUILTIN_TEXT_STYLES,
  deleteCustomTextStyle,
  loadCustomTextStyles,
  saveCustomTextStyle,
} from '../services/textStylesStore';
import { auditDocumentMetadata } from '../services/metadataAudit';
import {
  SWATCHES_STORAGE_KEY,
  exportStudioToolkitPackJson,
  importStudioToolkitPackJson,
} from '../services/studioToolkitPack';
import { saveCustomExportPreset } from '../services/exportPresetsStore';
import { CanvasProofingOverlay } from '../components/CanvasProofingOverlay';
import { TextStylePresetsCard } from '../components/TextStylePresetsCard';
import { InfoPanel } from '../panels/VideoPanels';
import { LayerItem, PhotoDocument } from '../types/editor';

beforeEach(() => {
  window.localStorage.clear();
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const DocSeeder: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { openCapturedPhoto } = useEditor();
  useEffect(() => {
    void openCapturedPhoto('data:image/png;base64,iVBORw0KGgo=', 1200, 800, 'Audit Test.jpg');
  }, [openCapturedPhoto]);
  return <>{children}</>;
};

describe('Color-Blindness Proofing, Safe-Zones, Text Styles, Metadata Audit & Toolkit Pack', () => {
  it('provides valid LMS vision simulation matrices and toggles CanvasProofingOverlay filter cleanly', () => {
    expect(getVisionSimFilterCss('none')).toBe('none');
    expect(getVisionSimFilterCss('achromatopsia')).toBe('grayscale(100%)');
    expect(getVisionSimFilterCss('protanopia')).toBe('url(#pm-vision-protanopia)');
    expect(getVisionSimPreset('deuteranopia').matrix?.trim().split(/\s+/)).toHaveLength(20);
    expect(VISION_SIM_PRESETS.filter((p) => p.matrix)).toHaveLength(4);

    render(
      <div>
        <canvas data-testid="editor-canvas" />
        <CanvasProofingOverlay />
      </div>
    );

    const canvas = screen.getByTestId('editor-canvas');
    act(() => {
      window.dispatchEvent(new CustomEvent('photomaster-set-vision-sim', { detail: 'protanopia' }));
    });
    expect(canvas.style.filter).toContain('pm-vision-protanopia');
    expect(screen.getByTestId('canvas-proofing-bar')).toBeTruthy();

    fireEvent.click(screen.getByLabelText('Turn off color-blindness preview'));
    expect(canvas.style.filter).toBe('');
    expect(screen.queryByTestId('canvas-proofing-bar')).toBeNull();
  });

  it('keeps social media safe-zone presets within 0..100% bounds and renders/dismisses overlays', () => {
    for (const preset of SOCIAL_SAFE_ZONE_PRESETS) {
      expect(preset.safeBox.left).toBeGreaterThanOrEqual(0);
      expect(preset.safeBox.top).toBeGreaterThanOrEqual(0);
      expect(preset.safeBox.left + preset.safeBox.width).toBeLessThanOrEqual(100);
      expect(preset.safeBox.top + preset.safeBox.height).toBeLessThanOrEqual(100);
      for (const rect of preset.blocked) {
        expect(rect.left).toBeGreaterThanOrEqual(0);
        expect(rect.top).toBeGreaterThanOrEqual(0);
        expect(rect.left + rect.width).toBeLessThanOrEqual(100);
        expect(rect.top + rect.height).toBeLessThanOrEqual(100);
      }
    }
    expect(getSocialSafeZonePreset('tiktok').aspectRatio).toBe('9:16');

    render(<CanvasProofingOverlay />);
    act(() => {
      window.dispatchEvent(new CustomEvent('photomaster-set-safe-zone', { detail: 'ig-reels' }));
    });
    expect(screen.getByTestId('social-safe-zone-overlay')).toBeTruthy();
    expect(screen.getByText(/Safe Zone · Instagram Reels/i)).toBeTruthy();

    fireEvent.click(screen.getByLabelText('Hide social safe-zone overlay'));
    expect(screen.queryByTestId('social-safe-zone-overlay')).toBeNull();
  });

  it('saves, updates, deletes custom text styles and applies presets & pairings via TextStylePresetsCard', () => {
    const emptyErr = saveCustomTextStyle({
      name: '   ',
      role: 'heading',
      fontFamily: 'Inter, sans-serif',
      fontSize: 40,
      fontWeight: 700,
      letterSpacing: 0,
      color: '#ffffff',
      shadow: false,
    });
    expect(emptyErr.error).toBeTruthy();

    const first = saveCustomTextStyle({
      name: 'Poster Title',
      role: 'heading',
      fontFamily: 'Outfit, sans-serif',
      fontSize: 64,
      fontWeight: 700,
      letterSpacing: 1,
      color: '#38bdf8',
      shadow: true,
    });
    expect(first.saved?.id).toBeTruthy();
    // Same-name update deduplicates instead of duplicating entry
    saveCustomTextStyle({
      name: 'poster title',
      role: 'heading',
      fontFamily: 'Outfit, sans-serif',
      fontSize: 70,
      fontWeight: 800,
      letterSpacing: 1,
      color: '#0ea5e9',
      shadow: true,
    });
    expect(loadCustomTextStyles()).toHaveLength(1);
    expect(loadCustomTextStyles()[0].fontSize).toBe(70);

    deleteCustomTextStyle(first.saved!.id);
    expect(loadCustomTextStyles()).toHaveLength(0);

    const onApply = vi.fn();
    const layer: LayerItem = {
      id: 'txt-1',
      name: 'Headline',
      type: 'text',
      visible: true,
      locked: false,
      opacity: 100,
      blendMode: 'source-over',
      textContent: 'Hello',
      textColor: '#ffffff',
      fontFamily: 'Inter, sans-serif',
      fontSize: 48,
      fontWeight: 700,
      letterSpacing: 0,
    };

    render(<TextStylePresetsCard layer={layer} onApply={onApply} />);
    fireEvent.click(screen.getByRole('button', { name: new RegExp(BUILTIN_TEXT_STYLES[0].name) }));
    expect(onApply).toHaveBeenCalledWith(
      expect.objectContaining({
        fontFamily: BUILTIN_TEXT_STYLES[0].fontFamily,
        fontSize: BUILTIN_TEXT_STYLES[0].fontSize,
        textColor: BUILTIN_TEXT_STYLES[0].color,
      }),
      true
    );

    fireEvent.change(screen.getByLabelText('New text style name'), { target: { value: 'Hero Saved' } });
    fireEvent.click(screen.getByLabelText('Save text style'));
    expect(screen.getByText('Hero Saved')).toBeTruthy();

    fireEvent.click(screen.getByLabelText('Apply heading font from Modern Studio'));
    expect(onApply).toHaveBeenLastCalledWith(
      expect.objectContaining({ fontFamily: 'Bricolage Grotesque, sans-serif', fontWeight: 700 }),
      true
    );

    fireEvent.click(screen.getByLabelText('Delete text style Hero Saved'));
    expect(screen.queryByText('Hero Saved')).toBeNull();
  });

  it('scores clean, info, and sensitive metadata risks and renders the audit card in InfoPanel', async () => {
    const baseDoc = {
      id: 'd1',
      name: 'Studio.jpg',
      width: 1920,
      height: 1080,
      dpi: 300,
      bitDepth: 16 as const,
      originalDataUrl: '',
      layers: [],
      selectedLayerId: '',
      history: [],
      historyIndex: 0,
      adjustments: {},
    } as unknown as PhotoDocument;

    expect(auditDocumentMetadata(null).riskLevel).toBe('clean');
    expect(auditDocumentMetadata(baseDoc).riskLevel).toBe('clean');

    const infoAudit = auditDocumentMetadata({
      ...baseDoc,
      exif: { cameraMakeModel: 'Canon EOS R5', captureDate: '2026-12-01' },
    });
    expect(infoAudit.riskLevel).toBe('info');
    expect(infoAudit.sensitiveCount).toBe(2);

    const sensitiveAudit = auditDocumentMetadata({
      ...baseDoc,
      exif: { location: '23.8103, 90.4125', cameraMakeModel: 'iPhone 16 Pro' },
    });
    expect(sensitiveAudit.riskLevel).toBe('sensitive');
    expect(sensitiveAudit.summaryText).toContain('[sensitive]');

    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });

    render(
      <EditorProvider>
        <DocSeeder>
          <InfoPanel />
        </DocSeeder>
      </EditorProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId('metadata-audit-card')).toBeTruthy();
    });
    expect(screen.getByTestId('metadata-audit-risk').textContent).toBe('Info (2)');

    fireEvent.click(screen.getByRole('button', { name: /Copy Audit Summary/i }));
    await waitFor(() => {
      expect(writeText).toHaveBeenCalledTimes(1);
    });
    expect(writeText.mock.calls[0][0]).toContain('Audit Test.jpg');
  });

  it('exports and imports Studio Toolkit Pack JSON across swatches, export presets, and text styles', () => {
    window.localStorage.setItem(SWATCHES_STORAGE_KEY, JSON.stringify(['#0ea5e9', '#38bdf8']));
    saveCustomExportPreset({
      name: 'IG Carousel',
      format: 'webp',
      quality: 90,
      dimPresetId: 'original',
      filenameTemplate: '{name}-ig',
      dpi: 72,
      transparentBg: false,
      outputSharpen: true,
    });
    saveCustomTextStyle({
      name: 'Caption Mono',
      role: 'caption',
      fontFamily: 'JetBrains Mono, monospace',
      fontSize: 18,
      fontWeight: 500,
      letterSpacing: 1,
      color: '#cbd5e1',
      shadow: false,
    });

    const json = exportStudioToolkitPackJson();
    expect(json).toContain('photomaster-toolkit-pack');

    window.localStorage.clear();
    const res = importStudioToolkitPackJson(json);
    expect(res).toEqual({
      ok: true,
      importedSwatches: 2,
      importedExportPresets: 1,
      importedTextStyles: 1,
      importedWorkspaceProfiles: 0,
    });

    // Re-importing the exact same swatches deduplicates cleanly
    const reimport = importStudioToolkitPackJson(json);
    expect(reimport.ok).toBe(true);
    expect(reimport.importedSwatches).toBe(0);

    // Rejects invalid JSON and unrecognized pack format
    expect(importStudioToolkitPackJson('{bad').ok).toBe(false);
    expect(importStudioToolkitPackJson(JSON.stringify({ format: 'other', version: 1 })).ok).toBe(false);
  });
});
