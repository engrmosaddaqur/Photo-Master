import { describe, expect, it } from 'vitest';
import {
  clearBinaryHistoryForDoc,
  computeRgbaDirtyPatch,
  getBinaryHistorySnapshot,
  getBinaryHistoryStats,
  putBinaryHistoryDelta,
  reconstructBinarySnapshot,
} from '../services/binaryHistoryStore';
import { mergeDirtyRects, RenderScheduler } from '../layers/renderScheduler';
import {
  computeSyncChecksum,
  mergeWorkspaceSyncPackages,
  parseWorkspaceSyncPackage,
  serializeWorkspaceSyncPackage,
} from '../services/workspaceSync';
import {
  formatHudAngle,
  formatHudDelta,
  formatHudPixels,
  hexToRgbTuple,
  shiftHexHue,
} from '../components/canvas/canvasColorUtils';
import {
  getPrimaryDisplayInfo,
  popOutPanelToSecondaryWindow,
} from '../services/multiWindowManager';
import {
  decodeRadianceHdrBuffer,
  encodeRgbaToRadianceHdr,
} from '../services/proFormats';
import {
  useDocumentSlice,
  useHistoryAndUiSlice,
  useToolSettingsSlice,
  useToolSlice,
  useUiSlice,
  useViewportSlice,
} from '../state/workspaceSelectors';
import UTIF from 'utif2';
import type { PhotoDocument, PresetDefinition } from '../types/editor';

describe('Binary Delta History, Render Scheduler, Sync & Multi-Window Architecture', () => {
  it('computes minimal RGBA dirty patches, stores deltas compactly, and reconstructs exact bytes', async () => {
    const width = 40;
    const height = 40;
    const base = new Uint8ClampedArray(width * height * 4);
    for (let i = 0; i < base.length; i += 4) {
      base[i] = 20;
      base[i + 1] = 40;
      base[i + 2] = 60;
      base[i + 3] = 255;
    }

    // Identical frames produce null patch
    expect(computeRgbaDirtyPatch(base, new Uint8ClampedArray(base), width, height)).toBeNull();

    // Modify only a 4x4 region in the center
    const next = new Uint8ClampedArray(base);
    for (let y = 12; y < 16; y++) {
      for (let x = 18; x < 22; x++) {
        const idx = (y * width + x) * 4;
        next[idx] = 255;
        next[idx + 1] = 128;
        next[idx + 2] = 0;
        next[idx + 3] = 255;
      }
    }

    const patch = computeRgbaDirtyPatch(base, next, width, height);
    expect(patch).not.toBeNull();
    expect(patch!.x).toBe(18);
    expect(patch!.y).toBe(12);
    expect(patch!.width).toBe(4);
    expect(patch!.height).toBe(4);
    expect(patch!.compressionRatio).toBeCloseTo(16 / 1600, 4);

    // Byte-for-byte exact reconstruction
    const rebuilt = reconstructBinarySnapshot(base, patch!);
    expect(Array.from(rebuilt)).toEqual(Array.from(next));

    // Store via putBinaryHistoryDelta and confirm delta storage was chosen
    const stored = await putBinaryHistoryDelta(
      'delta-step-1',
      'doc-delta-test',
      'Brush Stroke',
      width,
      height,
      base,
      next
    );
    expect(stored.storedAsDelta).toBe(true);
    expect(stored.meta.byteLength).toBe(4 * 4 * 4);

    const retrieved = await getBinaryHistorySnapshot('delta-step-1');
    expect(retrieved).not.toBeNull();
    expect(Array.from(retrieved!)).toEqual(Array.from(patch!.patchBytes));

    await clearBinaryHistoryForDoc('doc-delta-test');
    expect(getBinaryHistoryStats().snapshotCount).toBe(0);
  });

  it('coalesces rapid RenderScheduler requests, merges dirty rects, and cancels superseded frames', async () => {
    expect(
      mergeDirtyRects(
        { x: 10, y: 10, width: 20, height: 20 },
        { x: 25, y: 5, width: 15, height: 30 }
      )
    ).toEqual({ x: 10, y: 5, width: 30, height: 30 });

    const scheduler = new RenderScheduler();
    const seen: number[] = [];

    scheduler.schedule(
      () => {
        seen.push(1);
      },
      { x: 0, y: 0, width: 10, height: 10 }
    );
    scheduler.schedule(
      ({ dirtyRect }) => {
        seen.push(2);
        expect(dirtyRect).toEqual({ x: 0, y: 0, width: 50, height: 25 });
      },
      { x: 30, y: 10, width: 20, height: 15 }
    );

    await scheduler.flush();
    expect(seen).toEqual([2]);

    const stats = scheduler.getStats();
    expect(stats.completedFrames).toBe(1);
    expect(stats.coalescedRequests).toBe(1);
  });

  it('round-trips .pmsync packages with deterministic checksum and conflict-safe merge', () => {
    const presetA = {
      id: 'preset-a',
      name: 'Warm Film',
      category: 'film',
      updatedAt: 100,
    } as unknown as PresetDefinition;
    const presetANewer = {
      id: 'preset-a',
      name: 'Warm Film v2',
      category: 'film',
      updatedAt: 200,
    } as unknown as PresetDefinition;
    const presetB = {
      id: 'preset-b',
      name: 'Cool Matte',
      category: 'matte',
      updatedAt: 150,
    } as unknown as PresetDefinition;

    const doc1 = {
      id: 'doc-1',
      name: 'Portrait.pmd',
      updatedAt: 500,
      layers: [{ id: 'l1', name: 'Base', type: 'image', blendMode: 'multiply', opacity: 0.8 }],
    } as unknown as PhotoDocument;

    const localRaw = serializeWorkspaceSyncPackage({
      deviceLabel: 'Desktop A',
      settings: {
        theme: 'dark',
        language: 'en',
        gpuAccelerationEnabled: true,
        pressureCurve: 'linear',
        showRulers: true,
      },
      customPresets: [presetA],
      customBrushes: [],
      customActionMacros: [],
      projects: [doc1],
    });

    const incomingRaw = serializeWorkspaceSyncPackage({
      deviceLabel: 'Laptop B',
      settings: {
        theme: 'light',
        language: 'en',
        gpuAccelerationEnabled: true,
        pressureCurve: 'soft',
        showRulers: false,
      },
      customPresets: [presetANewer, presetB],
      customBrushes: [],
      customActionMacros: [],
      projects: [],
    });

    expect(computeSyncChecksum(localRaw)).toBe(computeSyncChecksum(localRaw));
    expect(computeSyncChecksum(localRaw)).not.toBe(computeSyncChecksum(incomingRaw));

    const localPkg = parseWorkspaceSyncPackage(localRaw);
    const incomingPkg = parseWorkspaceSyncPackage(incomingRaw);
    const merged = mergeWorkspaceSyncPackages(localPkg, incomingPkg);

    // Preserves unique doc from local and newer preset + extra preset from incoming
    expect(merged.projects).toHaveLength(1);
    expect(merged.projects[0].layers[0].blendMode).toBe('multiply');
    expect(merged.customPresets).toHaveLength(2);
    expect(merged.customPresets.find((p) => p.id === 'preset-a')?.name).toBe('Warm Film v2');
  });

  it('formats canvas colors/HUD readouts and safely falls back to in-app floating windows on web', async () => {
    expect(hexToRgbTuple('#f80')).toEqual([255, 136, 0]);
    expect(shiftHexHue('#ff0000', 120)).toBe('#00ff00');
    expect(formatHudPixels(123.6)).toBe('124 px');
    expect(formatHudAngle(-90)).toBe('270.0°');
    expect(formatHudDelta(12, -5)).toBe('Δ +12, -5 px');

    const disp = getPrimaryDisplayInfo();
    expect(disp.width).toBeGreaterThan(0);

    const result = await popOutPanelToSecondaryWindow({
      panelId: 'layers',
      title: 'Layers',
    });
    expect(result).toBe('in-app-floating');
  });

  it('round-trips Radiance HDR and TIFF pixel buffers and exports unified selector aliases', async () => {
    const w = 4;
    const h = 4;
    const rgba = new Uint8ClampedArray(w * h * 4);
    for (let i = 0; i < w * h; i++) {
      rgba[i * 4] = 200;
      rgba[i * 4 + 1] = 100;
      rgba[i * 4 + 2] = 50;
      rgba[i * 4 + 3] = 255;
    }

    // Radiance HDR round-trip
    const hdrBlob = encodeRgbaToRadianceHdr(rgba, w, h);
    const hdrBuffer = await hdrBlob.arrayBuffer();
    const hdrDecoded = decodeRadianceHdrBuffer(hdrBuffer);
    expect(hdrDecoded.width).toBe(w);
    expect(hdrDecoded.height).toBe(h);
    expect(hdrDecoded.previewDataUrl.startsWith('data:image/')).toBe(true);

    // TIFF (utif2) round-trip
    const tiffAb = UTIF.encodeImage(new Uint8Array(rgba.buffer), w, h);
    const ifds = UTIF.decode(tiffAb);
    expect(ifds.length).toBe(1);
    UTIF.decodeImage(tiffAb, ifds[0]);
    const tiffRgba = UTIF.toRGBA8(ifds[0]);
    expect(tiffRgba[0]).toBe(200);
    expect(tiffRgba[1]).toBe(100);
    expect(tiffRgba[2]).toBe(50);
    expect(tiffRgba[3]).toBe(255);

    // Unified domain selector hooks & backwards-compatible aliases
    expect(typeof useDocumentSlice).toBe('function');
    expect(typeof useViewportSlice).toBe('function');
    expect(useToolSlice).toBe(useToolSettingsSlice);
    expect(useUiSlice).toBe(useHistoryAndUiSlice);
  });
});
