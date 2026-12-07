// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { ToneCurveEditor } from '../components/ToneCurveEditor';
import { DEFAULT_TONE_CURVE } from '../preset-engine/engine';
import { EditorProvider, useEditor } from '../state/EditorContext';
import { AdjustmentsPanel } from '../panels/AdjustmentsPanel';
import { LayersPanel } from '../panels/LayersPanel';
import { PresetsPanel } from '../panels/PresetsPanel';

afterEach(() => {
  cleanup();
});

if (typeof window !== 'undefined' && !window.matchMedia) {
  window.matchMedia = vi.fn().mockImplementation((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  }));
}

const OpenDocHarness: React.FC = () => {
  const { openCapturedPhoto, activeDoc } = useEditor();
  return (
    <div>
      <button
        type="button"
        onClick={() => openCapturedPhoto('data:image/png;base64,iVBORw0KGgo=', 800, 600, 'studio-test.jpg')}
      >
        Open Test Doc
      </button>
      <span data-testid="active-doc-name">{activeDoc?.name ?? 'none'}</span>
    </div>
  );
};

describe('UI Components Integration', () => {
  it('renders ToneCurveEditor channels and invokes reset callback cleanly', () => {
    const handleChange = vi.fn();
    const handleCommit = vi.fn();

    render(
      <ToneCurveEditor
        value={{
          ...DEFAULT_TONE_CURVE,
          r: [
            { x: 0, y: 0 },
            { x: 0.5, y: 0.7 },
            { x: 1, y: 1 },
          ],
        }}
        onChange={handleChange}
        onCommit={handleCommit}
      />
    );

    fireEvent.click(screen.getByText('Red'));
    expect(screen.getByRole('img', { name: 'Red Tone Curve' })).toBeTruthy();

    fireEvent.click(screen.getByText('Reset'));
    expect(handleChange).toHaveBeenCalledTimes(1);
    expect(handleCommit).toHaveBeenCalledWith('Reset Red Curve');
  });

  it('mounts AdjustmentsPanel, LayersPanel, and PresetsPanel with HSL, Local Masks, Paint Mask, and .cube LUT actions', async () => {
    render(
      <EditorProvider>
        <OpenDocHarness />
        <AdjustmentsPanel />
        <LayersPanel />
        <PresetsPanel />
      </EditorProvider>
    );

    fireEvent.click(screen.getByRole('button', { name: 'Open Test Doc' }));
    await screen.findByText('studio-test.jpg');

    // HSL bands
    expect(screen.getByText('HSL Color Mixer')).toBeTruthy();
    fireEvent.click(screen.getByTitle('Blue'));
    expect(screen.getByLabelText('HSL blues Hue')).toBeTruthy();

    // Local Radial & Linear masks
    fireEvent.click(screen.getByRole('button', { name: /Radial/i }));
    expect(await screen.findByText('Radial Mask 1')).toBeTruthy();
    expect(screen.getByLabelText('Mask Exposure')).toBeTruthy();

    // Paint Layer Mask toggle & Reveal/Hide mode
    const paintMaskBtn = screen.getByRole('button', { name: /Paint Mask/i });
    fireEvent.click(paintMaskBtn);
    expect(screen.getByRole('button', { name: 'Reveal' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Hide' })).toBeTruthy();

    // 3D LUT (.cube) Import/Export controls
    expect(screen.getByRole('button', { name: /Import \.cube LUT/i })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Export \.cube LUT/i })).toBeTruthy();
  });
});
