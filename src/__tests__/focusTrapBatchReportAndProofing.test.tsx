// @vitest-environment jsdom
import React, { useEffect, useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { EditorProvider, useEditor } from '../state/EditorContext';
import { translate } from '../i18n/translations';
import { useAccessibleDialog } from '../hooks/useAccessibleDialog';
import {
  CanvasProofingOverlay,
  PROOFING_PREFS_STORAGE_KEY,
} from '../components/CanvasProofingOverlay';
import { buildBatchReportHtml } from '../services/batchReport';
import { BatchProcessedResult } from '../services/batchProcessor';
import { AiAssistantPanel } from '../panels/AiAssistantPanel';
import { CloneSourcePanel } from '../panels/PanelChrome';

beforeEach(() => {
  window.localStorage.clear();
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const FocusTrapHarness: React.FC = () => {
  const [open, setOpen] = useState(false);
  const dialogRef = useAccessibleDialog<HTMLDivElement>(open, () => setOpen(false));
  return (
    <div>
      <button type="button" onClick={() => setOpen(true)}>
        Open Dialog
      </button>
      {open && (
        <div ref={dialogRef} role="dialog" aria-modal="true" aria-label="Test Dialog">
          <button type="button">First Action</button>
          <button type="button" onClick={() => setOpen(false)}>
            Last Action
          </button>
        </div>
      )}
    </div>
  );
};

const LanguageSeeder: React.FC<{ lang: 'en' | 'bn' | 'es' | 'ar'; children: React.ReactNode }> = ({
  lang,
  children,
}) => {
  const { setLanguage } = useEditor();
  useEffect(() => {
    setLanguage(lang);
  }, [lang, setLanguage]);
  return <>{children}</>;
};

describe('Focus Traps, Final Panel i18n, Persistent Proofing & Batch Privacy Report', () => {
  it('focuses first element, wraps Tab/Shift+Tab inside dialog, and restores trigger focus on Escape', () => {
    render(<FocusTrapHarness />);
    const trigger = screen.getByRole('button', { name: 'Open Dialog' });
    trigger.focus();
    fireEvent.click(trigger);

    const first = screen.getByRole('button', { name: 'First Action' });
    const last = screen.getByRole('button', { name: 'Last Action' });
    expect(document.activeElement).toBe(first);

    fireEvent.keyDown(window, { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(last);

    fireEvent.keyDown(window, { key: 'Tab' });
    expect(document.activeElement).toBe(first);

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: 'Test Dialog' })).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it('persists CanvasProofingOverlay preferences and aligns safe-zone overlay to canvas frame when Match Doc is enabled', () => {
    window.localStorage.setItem(
      PROOFING_PREFS_STORAGE_KEY,
      JSON.stringify({ visionMode: 'deuteranopia', safeZoneId: 'ig-reels', matchDocFrame: true })
    );

    const { container } = render(
      <div>
        <canvas data-testid="doc-canvas" width={400} height={600} />
        <CanvasProofingOverlay />
      </div>
    );

    const canvas = container.querySelector('canvas') as HTMLCanvasElement;
    vi.spyOn(canvas, 'getBoundingClientRect').mockReturnValue({
      left: 120,
      top: 80,
      width: 300,
      height: 500,
      right: 420,
      bottom: 580,
      x: 120,
      y: 80,
      toJSON: () => ({}),
    });

    // Trigger re-measurement via resize event
    fireEvent(window, new Event('resize'));

    expect(canvas.style.filter).toContain('pm-vision-deuteranopia');
    const overlay = screen.getByTestId('social-safe-zone-overlay');
    expect(overlay.getAttribute('data-match-doc')).toBe('true');
    expect(overlay.style.left).toBe('120px');
    expect(overlay.style.width).toBe('300px');

    fireEvent.click(screen.getByLabelText('Hide social safe-zone overlay'));
    const saved = JSON.parse(window.localStorage.getItem(PROOFING_PREFS_STORAGE_KEY) ?? '{}');
    expect(saved.safeZoneId).toBe('none');
    expect(saved.visionMode).toBe('deuteranopia');
  });

  it('localizes AiAssistantPanel and CloneSourcePanel across all 4 studio languages', async () => {
    for (const lang of ['en', 'bn', 'es', 'ar'] as const) {
      expect(translate(lang, 'panel.aiOfflineTools').length).toBeGreaterThan(0);
      expect(translate(lang, 'panel.removeBg').length).toBeGreaterThan(0);
      expect(translate(lang, 'panel.showOverlay').length).toBeGreaterThan(0);
      expect(translate(lang, 'panel.resetTransform').length).toBeGreaterThan(0);
    }

    render(
      <EditorProvider>
        <LanguageSeeder lang="es">
          <AiAssistantPanel />
          <CloneSourcePanel />
        </LanguageSeeder>
      </EditorProvider>
    );

    await waitFor(() => {
      expect(screen.getByText('Quitar fondo')).toBeTruthy();
      expect(screen.getByText('Mostrar superposición')).toBeTruthy();
      expect(screen.getByLabelText('Restablecer transformación')).toBeTruthy();
    });
  });

  it('generates XSS-escaped printable HTML Batch Processing & Privacy Summary Report', () => {
    const sampleResults: BatchProcessedResult[] = [
      {
        id: 'r1',
        sourceId: 's1',
        name: 'Client <Raw>.jpg',
        originalDataUrl: '',
        previewDataUrl: '',
        document: {} as BatchProcessedResult['document'],
        blob: new Blob(['abc']),
        filename: 'client-export-"01".jpg',
        width: 1920,
        height: 1080,
        byteSize: 204800,
        appliedSummary: 'Cinematic <script>alert(1)</script> · Metadata Stripped',
        exifSummary: 'Camera X',
      },
    ];

    const strippedHtml = buildBatchReportHtml({
      results: sampleResults,
      stripMetadata: true,
      exportFormat: 'jpeg',
      exportQuality: 92,
      generatedAt: new Date('2026-12-31T10:00:00Z'),
    });
    expect(strippedHtml).toContain('EXIF &amp; GPS Metadata Stripped (Privacy Safe)');
    expect(strippedHtml).toContain('Client &lt;Raw&gt;.jpg');
    expect(strippedHtml).toContain('client-export-&quot;01&quot;.jpg');
    expect(strippedHtml).not.toContain('<script>alert(1)</script>');
    expect(strippedHtml).toContain('200.0 KB');
    expect(strippedHtml).toContain('@media print');

    const retainedHtml = buildBatchReportHtml({
      results: sampleResults,
      stripMetadata: false,
      exportFormat: 'jpeg',
      exportQuality: 92,
      generatedAt: new Date('2026-12-31T10:00:00Z'),
    });
    expect(retainedHtml).toContain('Metadata Retained / Synced');
    expect(retainedHtml).toContain('Camera X');
  });
});
