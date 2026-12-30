// @vitest-environment jsdom
import React, { useEffect } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { EditorProvider, useEditor } from '../state/EditorContext';
import {
  CommandPaletteModal,
  filterPaletteCommands,
  PaletteCommand,
} from '../components/CommandPaletteModal';
import {
  ColorGradingWheels,
  colorWheelsToAdjustments,
} from '../components/ColorGradingWheels';
import { ComparisonLabModal } from '../components/ComparisonLabModal';
import {
  evaluateWcagContrast,
  getWcagContrastRatio,
  suggestAccessibleTextColor,
} from '../services/colorContrast';
import { buildProofingReportHtml } from '../services/proofingReport';
import { ColorPanel } from '../panels/ColorPanel';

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
    void openCapturedPhoto('data:image/png;base64,iVBORw0KGgo=', 800, 600, 'Studio Test');
  }, [openCapturedPhoto]);
  return <>{children}</>;
};

describe('Five New Offline-First Studio Features', () => {
  it('ranks and filters Command Palette commands accurately', () => {
    const sample: PaletteCommand[] = [
      { id: '1', label: 'Export Photograph', category: 'Modals', keywords: 'png webp', run: () => {} },
      { id: '2', label: 'Show Layers Panel', category: 'Panels', keywords: 'layer stack', run: () => {} },
      { id: '3', label: 'Export Client Proofing Review Sheet', category: 'Actions', keywords: 'html proof', run: () => {} },
    ];
    expect(filterPaletteCommands(sample, '')).toHaveLength(3);
    const res = filterPaletteCommands(sample, 'export proof');
    expect(res).toHaveLength(1);
    expect(res[0].id).toBe('3');
    expect(filterPaletteCommands(sample, 'zzzz')).toHaveLength(0);
  });

  it('opens CommandPaletteModal, navigates via keyboard, and closes on Escape', () => {
    const onClose = vi.fn();
    const onOpenLab = vi.fn();
    render(
      <EditorProvider>
        <CommandPaletteModal open onClose={onClose} onOpenComparisonLab={onOpenLab} />
      </EditorProvider>
    );

    const search = screen.getByLabelText('Command search');
    fireEvent.change(search, { target: { value: 'Comparison Lab' } });
    fireEvent.keyDown(search, { key: 'Enter' });

    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onOpenLab).toHaveBeenCalledTimes(1);

    fireEvent.keyDown(search, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it('maps 3-way color grading wheels onto PresetParameters and supports reset', () => {
    const mapped = colorWheelsToAdjustments({
      shadows: { hue: 205, sat: 45, lum: -12 },
      midtones: { hue: 15, sat: 50, lum: 6 },
      highlights: { hue: 42, sat: 30, lum: 10 },
      balance: -15,
    });
    expect(mapped.curveShadows).toBe(-12);
    expect(mapped.curveMidtones).toBe(6);
    expect(mapped.curveHighlights).toBe(10);
    expect(mapped.splitToning.shadowHue).toBe(205);
    expect(mapped.splitToning.shadowSaturation).toBe(45);
    expect(mapped.splitToning.highlightHue).toBe(42);
    expect(mapped.splitToning.balance).toBe(-15);
    expect(mapped.temperature).toBeGreaterThan(0);

    const onUpdate = vi.fn();
    const onCommit = vi.fn();
    render(<ColorGradingWheels manualAdjustments={{}} onUpdate={onUpdate} onCommit={onCommit} />);
    fireEvent.click(screen.getByRole('button', { name: /3-Way Color Wheels/i }));
    expect(screen.getByLabelText('Shadows color wheel')).toBeTruthy();
    expect(screen.getByLabelText('Midtones color wheel')).toBeTruthy();
    expect(screen.getByLabelText('Highlights color wheel')).toBeTruthy();

    fireEvent.change(screen.getByLabelText('Shadows luminance'), { target: { value: '-10' } });
    expect(onUpdate).toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Reset All' }));
    expect(onCommit).toHaveBeenCalledWith('Reset Color Wheels');
  });

  it('computes WCAG 2.1 contrast ratios, grades, and renders Auto AA fix inside ColorPanel', () => {
    expect(getWcagContrastRatio('#000000', '#ffffff')).toBeCloseTo(21, 1);
    const pass = evaluateWcagContrast('#ffffff', '#0b1623');
    expect(pass.aaaNormal).toBe(true);
    expect(pass.grade).toBe('AAA');

    const fail = evaluateWcagContrast('#64748b', '#475569');
    expect(fail.aaNormal).toBe(false);
    expect(fail.grade).toBe('Fail');

    expect(suggestAccessibleTextColor('#050b12')).toBe('#ffffff');
    expect(suggestAccessibleTextColor('#f8fafc')).toBe('#0b1623');

    render(
      <EditorProvider>
        <ColorPanel />
      </EditorProvider>
    );
    expect(screen.getByTestId('wcag-contrast-checker')).toBeTruthy();
  });

  it('switches ComparisonLabModal between 2-Up and 4-Up layouts with synced zoom controls', async () => {
    const onClose = vi.fn();
    render(
      <EditorProvider>
        <DocSeeder>
          <ComparisonLabModal open onClose={onClose} />
        </DocSeeder>
      </EditorProvider>
    );

    await waitFor(() => {
      expect(screen.getByRole('dialog', { name: 'Multi-View Comparison Lab' })).toBeTruthy();
    });
    expect(screen.getByLabelText('Comparison slot 1 source')).toBeTruthy();
    expect(screen.getByLabelText('Comparison slot 2 source')).toBeTruthy();
    expect(screen.queryByLabelText('Comparison slot 3 source')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /4-Up/i }));
    expect(screen.getByLabelText('Comparison slot 3 source')).toBeTruthy();
    expect(screen.getByLabelText('Comparison slot 4 source')).toBeTruthy();

    fireEvent.click(screen.getByLabelText('Zoom in synced views'));
    expect(screen.getByText(/Zoom 125%/i)).toBeTruthy();

    fireEvent.click(screen.getByLabelText('Close Comparison Lab'));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('generates XSS-escaped printable HTML client proofing review sheet', () => {
    const html = buildProofingReportHtml({
      documentName: 'Campaign <Final>.psd',
      author: 'Alex "Lead"',
      noteColor: '#38bdf8',
      width: 1200,
      height: 800,
      previewDataUrl: 'data:image/png;base64,iVBORw0KGgo=',
      notes: [
        { id: 'n1', x: 600, y: 400, text: 'Brighten sky <script>alert(1)</script>' },
      ],
      generatedAt: new Date('2026-12-30T10:00:00Z'),
    });
    expect(html).toContain('Campaign &lt;Final&gt;.psd');
    expect(html).toContain('Alex &quot;Lead&quot;');
    expect(html).not.toContain('<script>alert(1)</script>');
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(html).toContain('@media print');
    expect(html).toContain('left:50%;top:50%');
    expect(html).toContain('Client Signature');
  });
});
