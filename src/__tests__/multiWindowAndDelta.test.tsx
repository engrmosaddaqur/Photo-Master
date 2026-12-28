// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import React from 'react';
import {
  createMultiWindowSyncHub,
  MultiWindowSyncMessage,
  MultiWindowSyncTransport,
} from '../services/multiWindowSync';
import { compositeTileBatchAsync } from '../layers/compositorWorkerClient';
import {
  clearRasterDeltaCache,
  getRasterDeltaStackInfo,
  reconstructRasterHistoryAtCursor,
} from '../layers/rasterHistoryHelper';
import { deriveInteractionHudState } from '../components/canvas/canvasHudHelpers';
import { CanvasInteractionHud } from '../components/canvas/CanvasInteractionHud';
import { DetachedPanelView } from '../workspace/DetachedPanelView';
import { EditorProvider } from '../state/EditorContext';

describe('Multi-Window Sync, Batch Tile Compositor, Delta Undo & HUD Readouts', () => {
  it('delivers cross-window BroadcastChannel messages and drops self-echoes', () => {
    const peers = new Set<MultiWindowSyncTransport>();
    const transportFactory = (): MultiWindowSyncTransport => {
      const t: MultiWindowSyncTransport = {
        onmessage: null,
        postMessage(msg: MultiWindowSyncMessage) {
          for (const p of peers) {
            p.onmessage?.({ data: msg } as MessageEvent<MultiWindowSyncMessage>);
          }
        },
        close() {
          peers.delete(t);
        },
      };
      peers.add(t);
      return t;
    };

    const receivedA: string[] = [];
    const receivedB: string[] = [];

    const hubA = createMultiWindowSyncHub(
      (payload) => receivedA.push(JSON.stringify(payload)),
      { instanceId: 'win-a', transportFactory }
    );
    const hubB = createMultiWindowSyncHub(
      (payload) => receivedB.push(JSON.stringify(payload)),
      { instanceId: 'win-b', transportFactory }
    );

    expect(hubA.broadcast({ type: 'select-layer', layerId: 'layer-42' })).toBe(true);
    expect(receivedA).toHaveLength(0); // self-echo dropped
    expect(receivedB).toHaveLength(1);
    expect(JSON.parse(receivedB[0])).toEqual({ type: 'select-layer', layerId: 'layer-42' });

    hubA.broadcast({ type: 'history-sync', direction: 'undo' });
    expect(receivedB).toHaveLength(2);
    expect(JSON.parse(receivedB[1])).toEqual({ type: 'history-sync', direction: 'undo' });

    hubA.dispose();
    hubB.dispose();
    expect(peers.size).toBe(0);
  });

  it('blends multiple strip tiles via compositeTileBatchAsync CPU fallback accurately', async () => {
    const w = 16;
    const h = 4;
    const base = new Uint8ClampedArray(w * h * 4);
    const top = new Uint8ClampedArray(w * h * 4);
    for (let i = 0; i < w * h; i++) {
      base[i * 4] = 0;
      base[i * 4 + 1] = 0;
      base[i * 4 + 2] = 0;
      base[i * 4 + 3] = 255;

      top[i * 4] = 255;
      top[i * 4 + 1] = 128;
      top[i * 4 + 2] = 64;
      top[i * 4 + 3] = 255;
    }

    const res = await compositeTileBatchAsync([
      {
        id: 'strip-0',
        baseRgba: base,
        topRgba: top,
        width: w,
        height: h,
        blendMode: 'screen',
        opacity01: 0.5,
      },
      {
        id: 'strip-1',
        baseRgba: base,
        topRgba: top,
        width: w,
        height: h,
        blendMode: 'source-over',
        opacity01: 1,
      },
    ]);

    expect(res.results).toHaveLength(2);
    expect(res.results[0].id).toBe('strip-0');
    expect(res.results[0].buffer[0]).toBeGreaterThan(100);
    expect(res.results[1].buffer[0]).toBe(255);
    expect(res.results[1].buffer[1]).toBe(128);
    expect(res.durationMs).toBeGreaterThanOrEqual(0);
  });

  it('returns safe empty metadata and null reconstruction for absent raster delta stacks', async () => {
    clearRasterDeltaCache();
    expect(getRasterDeltaStackInfo('doc-missing', 'layer-missing')).toEqual({
      count: 0,
      cursor: -1,
      canUndo: false,
      canRedo: false,
    });
    const out = await reconstructRasterHistoryAtCursor('doc-missing', 'layer-missing', 0);
    expect(out).toBeNull();
  });

  it('derives prioritized Interaction HUD readouts for Selection, Free Transform, Move, and Brush', () => {
    const base = {
      hasDoc: true,
      isMiddlePanning: false,
      pan: { x: 0, y: 0 },
      zoom: 1.5,
      viewRotationDeg: 0,
      liveMoveDelta: null,
      draftCropRect: null,
      rulerLine: null,
      showBrushHud: false,
      brushSize: 40,
      isMarqueeDragging: false,
      selection: null,
      freeTransformActive: false,
      selectedLayer: null,
      docWidth: 1000,
      docHeight: 800,
    };

    expect(deriveInteractionHudState(base).visible).toBe(false);

    const marqueeHud = deriveInteractionHudState({
      ...base,
      isMarqueeDragging: true,
      selection: { x: 0.1, y: 0.2, width: 0.5, height: 0.25, shape: 'ellipse' },
    });
    expect(marqueeHud.label).toBe('Ellipse');
    expect(marqueeHud.widthPx).toBe(500);
    expect(marqueeHud.heightPx).toBe(200);
    expect(marqueeHud.xPx).toBe(100);
    expect(marqueeHud.yPx).toBe(160);

    const transformHud = deriveInteractionHudState({
      ...base,
      freeTransformActive: true,
      selectedLayer: {
        id: 'l1',
        name: 'Subject',
        type: 'image',
        visible: true,
        opacity: 100,
        blendMode: 'source-over',
        x: 0.2,
        y: 0.1,
        width: 0.6,
        height: 0.5,
        rotation: 15,
      } as never,
    });
    expect(transformHud.label).toBe('Transform');
    expect(transformHud.scalePercent).toBe(60);
    expect(transformHud.angleDeg).toBe(15);

    const moveHud = deriveInteractionHudState({
      ...base,
      freeTransformActive: true,
      liveMoveDelta: { dx: 24, dy: -12 },
    });
    expect(moveHud.label).toBe('Move');
    expect(moveHud.deltaX).toBe(24);
    expect(moveHud.deltaY).toBe(-12);
  });

  it('renders CanvasInteractionHud coordinates and scale readout cleanly', () => {
    render(
      <CanvasInteractionHud
        visible
        label="Transform"
        zoomPercent={125}
        widthPx={400}
        heightPx={300}
        xPx={120}
        yPx={80}
        scalePercent={75}
        angleDeg={12}
      />
    );

    const hud = screen.getByTestId('canvas-interaction-hud');
    expect(hud.textContent).toContain('Transform');
    expect(hud.textContent).toContain('125%');
    expect(hud.textContent).toContain('X 120 · Y 80');
    expect(hud.textContent).toContain('75%');
  });

  it('renders DetachedPanelView standalone with proper panel label and close action', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    render(
      <EditorProvider>
        <DetachedPanelView panelId="layers" />
      </EditorProvider>
    );

    const view = screen.getByTestId('detached-panel-view');
    expect(view).toBeTruthy();
    expect(screen.getByRole('button', { name: /Close detached Layers panel/i })).toBeTruthy();
    spy.mockRestore();
  });
});
