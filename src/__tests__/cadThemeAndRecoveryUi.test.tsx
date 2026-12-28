// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { DraftingInspectorCards } from '../components/DraftingInspectorCards';
import { RecoveryBackupsSection } from '../components/RecoveryBackupsSection';
import { resolveThemeMode } from '../services/theme';
import { DEFAULT_SNAP_MODES } from '../services/snapEngine';
import { DEFAULT_TRANSFORM } from '../preset-engine/engine';
import {
  clearRecoveryCheckpoint,
  listRecoveryCheckpoints,
  saveRecoveryCheckpoint,
} from '../services/recoveryStore';
import { LayerItem } from '../types/editor';

afterEach(() => {
  cleanup();
  window.localStorage.clear();
});

beforeEach(() => {
  window.localStorage.clear();
});

const SAMPLE_LAYERS: LayerItem[] = [
  {
    id: 'layer-bg',
    name: 'Background',
    type: 'image',
    visible: true,
    locked: false,
    opacity: 100,
    blendMode: 'source-over',
  },
  {
    id: 'layer-fg',
    name: 'Blueprint Overlay',
    type: 'shape',
    visible: true,
    locked: false,
    opacity: 85,
    blendMode: 'screen',
  },
];

describe('CAD Blueprint Theme & Drafting Inspector UI', () => {
  it('resolves midnight CAD Blueprint theme mode to dark regardless of system preference', () => {
    expect(resolveThemeMode('midnight', false)).toBe('dark');
    expect(resolveThemeMode('midnight', true)).toBe('dark');
  });

  it('toggles accordions, changes active layer, and wires live Drafting Aids buttons', () => {
    const onToggleGrid = vi.fn();
    const onToggleRulers = vi.fn();
    const onToggleSnapMode = vi.fn();
    const onSelectLayer = vi.fn();

    render(
      <DraftingInspectorCards
        docName="elevation-plan.pmd"
        docWidth={1920}
        docHeight={1080}
        bitDepth={16}
        historyCount={7}
        layers={SAMPLE_LAYERS}
        selectedLayerId="layer-bg"
        selectedLayerName="Background"
        activePresetName="CAD Clean"
        tileSize={256}
        tileCols={8}
        tileRows={5}
        mipLevels={4}
        showGrid={true}
        onToggleGrid={onToggleGrid}
        showRulers={false}
        onToggleRulers={onToggleRulers}
        snapModes={{ ...DEFAULT_SNAP_MODES, enabled: true, polar: false, endpoint: true, grid: false }}
        onToggleSnapMode={onToggleSnapMode}
        onSelectLayer={onSelectLayer}
      />
    );

    // Selection summary strip and General card render properly
    expect(screen.getByText('2 layers')).toBeTruthy();
    expect(screen.getByText('elevation-plan.pmd')).toBeTruthy();
    expect(screen.getByText('16-bit')).toBeTruthy();

    // Active Layer selector fires callback
    fireEvent.change(screen.getByLabelText('Active Layer Selector'), {
      target: { value: 'layer-fg' },
    });
    expect(onSelectLayer).toHaveBeenCalledWith('layer-fg');

    // Drafting Aids buttons reflect aria-pressed state and trigger callbacks
    const gridBtn = screen.getByRole('button', { name: 'Grid' });
    const snapBtn = screen.getByRole('button', { name: 'Snap' });
    const rulersBtn = screen.getByRole('button', { name: 'Rulers' });
    const polarBtn = screen.getByRole('button', { name: 'Polar' });
    const osnapBtn = screen.getByRole('button', { name: 'OSNAP' });
    const gsnapBtn = screen.getByRole('button', { name: 'G-Snap' });

    expect(gridBtn.getAttribute('aria-pressed')).toBe('true');
    expect(rulersBtn.getAttribute('aria-pressed')).toBe('false');
    expect(osnapBtn.getAttribute('aria-pressed')).toBe('true');
    expect(gsnapBtn.getAttribute('aria-pressed')).toBe('false');

    fireEvent.click(gridBtn);
    fireEvent.click(snapBtn);
    fireEvent.click(rulersBtn);
    fireEvent.click(polarBtn);
    fireEvent.click(osnapBtn);
    fireEvent.click(gsnapBtn);

    expect(onToggleGrid).toHaveBeenCalledTimes(1);
    expect(onToggleRulers).toHaveBeenCalledTimes(1);
    expect(onToggleSnapMode).toHaveBeenCalledWith('enabled');
    expect(onToggleSnapMode).toHaveBeenCalledWith('polar');
    expect(onToggleSnapMode).toHaveBeenCalledWith('endpoint');
    expect(onToggleSnapMode).toHaveBeenCalledWith('grid');

    // Collapsing General hides its fields and updates aria-expanded
    const generalHeader = screen.getByRole('button', { name: 'General' });
    expect(generalHeader.getAttribute('aria-expanded')).toBe('true');
    fireEvent.click(generalHeader);
    expect(generalHeader.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByLabelText('Active Layer Selector')).toBeNull();
  });

  it('displays empty state, deletes a single recovery checkpoint, and clears all offline backups', () => {
    const { unmount } = render(<RecoveryBackupsSection />);
    expect(
      screen.getByText(/No rolling crash-recovery checkpoints saved yet/i)
    ).toBeTruthy();
    expect(screen.getByRole('button', { name: /Export JSON/i }).hasAttribute('disabled')).toBe(true);
    unmount();

    // Seed two offline checkpoints
    saveRecoveryCheckpoint({
      docId: 'doc-1',
      docName: 'Portrait_Edit.pmd',
      width: 2400,
      height: 1600,
      activePresetId: null,
      presetIntensity: 100,
      manualAdjustments: {},
      crop: null,
      transform: { ...DEFAULT_TRANSFORM },
      layers: SAMPLE_LAYERS,
    });
    saveRecoveryCheckpoint({
      docId: 'doc-2',
      docName: 'Floorplan_Rev2.pmd',
      width: 3200,
      height: 2000,
      activePresetId: null,
      presetIntensity: 100,
      manualAdjustments: {},
      crop: null,
      transform: { ...DEFAULT_TRANSFORM },
      layers: [SAMPLE_LAYERS[0]],
    });

    render(<RecoveryBackupsSection />);
    expect(screen.getAllByTestId('recovery-checkpoint-row')).toHaveLength(2);
    expect(screen.getByText('Portrait_Edit.pmd')).toBeTruthy();
    expect(screen.getByText('Floorplan_Rev2.pmd')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Export JSON/i }).hasAttribute('disabled')).toBe(false);

    // Delete single checkpoint
    fireEvent.click(screen.getByLabelText('Remove recovery checkpoint for Portrait_Edit.pmd'));
    expect(screen.getAllByTestId('recovery-checkpoint-row')).toHaveLength(1);
    expect(screen.queryByText('Portrait_Edit.pmd')).toBeNull();
    expect(listRecoveryCheckpoints()).toHaveLength(1);

    // Clear all checkpoints
    fireEvent.click(screen.getByRole('button', { name: 'Clear All' }));
    expect(screen.queryAllByTestId('recovery-checkpoint-row')).toHaveLength(0);
    expect(listRecoveryCheckpoints()).toHaveLength(0);
    expect(
      screen.getByText(/No rolling crash-recovery checkpoints saved yet/i)
    ).toBeTruthy();

    clearRecoveryCheckpoint();
  });
});
