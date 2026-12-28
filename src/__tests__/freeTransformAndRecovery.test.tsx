// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import React from 'react';
import { FreeTransformOverlay } from '../components/canvas/FreeTransformOverlay';
import {
  clearRecoveryCheckpoint,
  exportRecoveryBackupJson,
  hasPendingRecovery,
  listRecoveryCheckpoints,
  MAX_RECOVERY_CHECKPOINTS,
  saveRecoveryCheckpoint,
} from '../services/recoveryStore';
import { planVisibleTiles } from '../layers/tiledPyramid';
import { compositeTileBatchAsync } from '../layers/compositorWorkerClient';
import { LayerItem } from '../types/editor';

function makeMockStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear: () => map.clear(),
    getItem: (k: string) => map.get(k) ?? null,
    key: (i: number) => Array.from(map.keys())[i] ?? null,
    removeItem: (k: string) => {
      map.delete(k);
    },
    setItem: (k: string, v: string) => {
      map.set(k, v);
    },
  };
}

describe('Interactive Free Transform, Crash-Recovery Checkpoints & 4K Guardrails', () => {
  afterEach(() => {
    cleanup();
  });

  const sampleLayer = {
    id: 'layer-ft-1',
    name: 'Hero Photo',
    type: 'image',
    visible: true,
    opacity: 100,
    blendMode: 'source-over',
    x: 0.2,
    y: 0.2,
    width: 0.5,
    height: 0.4,
    rotation: 0,
  } as LayerItem;

  it('renders 8 resize handles, rotate handle, and supports Enter commit / Esc cancel', () => {
    const onUpdate = vi.fn();
    const onCommit = vi.fn();
    const onCancel = vi.fn();

    render(
      <FreeTransformOverlay
        layer={sampleLayer}
        docWidth={1000}
        docHeight={800}
        onUpdate={onUpdate}
        onCommit={onCommit}
        onCancel={onCancel}
      />
    );

    const overlay = screen.getByTestId('free-transform-overlay');
    expect(overlay).toBeTruthy();
    for (const h of ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w', 'rotate']) {
      expect(screen.getByTestId(`transform-handle-${h}`)).toBeTruthy();
    }

    fireEvent.keyDown(window, { key: 'Enter' });
    expect(onCommit).toHaveBeenCalledTimes(1);

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onCancel).toHaveBeenCalledWith({
      x: 0.2,
      y: 0.2,
      width: 0.5,
      height: 0.4,
      rotation: 0,
    });
  });

  it('hides interactive handles cleanly when a layer is position-locked', () => {
    render(
      <FreeTransformOverlay
        layer={{ ...sampleLayer, locked: true }}
        docWidth={1000}
        docHeight={800}
        onUpdate={vi.fn()}
        onCommit={vi.fn()}
        onCancel={vi.fn()}
      />
    );

    expect(screen.getByTestId('free-transform-overlay')).toBeTruthy();
    expect(screen.queryByTestId('transform-handle-se')).toBeNull();
    expect(screen.queryByTestId('transform-handle-rotate')).toBeNull();
  });

  it('maintains rolling crash-recovery checkpoints capped at max and strips heavy dataUrls', () => {
    const storage = makeMockStorage();
    expect(hasPendingRecovery(storage)).toBe(false);

    for (let i = 0; i < MAX_RECOVERY_CHECKPOINTS + 3; i++) {
      saveRecoveryCheckpoint(
        {
          docId: `doc-${i}`,
          docName: `Project-${i}.pmd`,
          width: 1920,
          height: 1080,
          activePresetId: null,
          presetIntensity: 100,
          manualAdjustments: {},
          crop: null,
          transform: { rotation90: 0, straighten: 0, flipH: false, flipV: false, perspectiveV: 0, perspectiveH: 0 },
          layers: [
            {
              ...sampleLayer,
              id: `l-${i}`,
              dataUrl: 'data:image/png;base64,' + 'A'.repeat(2000),
            } as LayerItem,
          ],
        },
        storage
      );
    }

    const list = listRecoveryCheckpoints(storage);
    expect(list).toHaveLength(MAX_RECOVERY_CHECKPOINTS);
    expect(list[0].docId).toBe(`doc-${MAX_RECOVERY_CHECKPOINTS + 2}`);

    const backupJson = exportRecoveryBackupJson(storage);
    expect(backupJson).not.toContain('data:image/png;base64,');
    expect(JSON.parse(backupJson).format).toBe('photomaster-recovery-backup-v1');

    clearRecoveryCheckpoint(`doc-${MAX_RECOVERY_CHECKPOINTS + 2}`, storage);
    expect(listRecoveryCheckpoints(storage)).toHaveLength(MAX_RECOVERY_CHECKPOINTS - 1);

    clearRecoveryCheckpoint(undefined, storage);
    expect(hasPendingRecovery(storage)).toBe(false);
  });

  it('plans 4K visible tiles cleanly and composites strip batches well inside budget', async () => {
    const plan = planVisibleTiles(3840, 2160, 1, 0, 0, 1280, 720);
    expect(plan.visibleTiles.length).toBeGreaterThan(0);
    expect(plan.visibleTiles.length).toBeLessThanOrEqual(40);

    const w = 128;
    const h = 32;
    const base = new Uint8ClampedArray(w * h * 4).fill(120);
    const top = new Uint8ClampedArray(w * h * 4).fill(200);
    const res = await compositeTileBatchAsync([
      { id: 't0', baseRgba: base, topRgba: top, width: w, height: h, blendMode: 'multiply', opacity01: 0.7 },
      { id: 't1', baseRgba: base, topRgba: top, width: w, height: h, blendMode: 'screen', opacity01: 0.5 },
    ]);
    expect(res.results).toHaveLength(2);
    expect(res.durationMs).toBeLessThan(2000);
  });
});
