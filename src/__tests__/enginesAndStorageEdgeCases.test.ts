// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import {
  isPointInPolygon,
  rgbToHexColor,
  rgbToHsbCmyk,
  translateSelectionRect,
} from '../services/pixelTools';
import {
  cmykFogra39ToSrgbPreview,
  getFileExtensionLower,
  isPsdFilename,
  isRawCameraFilename,
  isRgbOutOfCmykGamut,
  rgbToCmykFogra39,
} from '../services/proFormats';
import { compactOldRecoveryCheckpoints } from '../services/localStorageHealth';
import { RECOVERY_STORAGE_KEY } from '../services/recoveryStore';
import { filterLayers } from '../panels/layerFilter';
import { LayerItem } from '../types/editor';

beforeEach(() => {
  window.localStorage.clear();
});

describe('Core Engine Edge Cases, Layer Filtering & Storage Compaction', () => {
  it('handles pixelTools color conversion, polygon hit-testing, and selection translation', () => {
    expect(rgbToHexColor(0, 168, 255)).toBe('#00a8ff');
    expect(rgbToHexColor(-5, 300, 12.4)).toBe('#00ff0c');

    const hsbCmyk = rgbToHsbCmyk('#38bdf8');
    expect(hsbCmyk.h).toBeGreaterThanOrEqual(190);
    expect(hsbCmyk.h).toBeLessThanOrEqual(210);
    expect(hsbCmyk.c).toBeGreaterThan(0);

    const square = [
      { x: 0.2, y: 0.2 },
      { x: 0.8, y: 0.2 },
      { x: 0.8, y: 0.8 },
      { x: 0.2, y: 0.8 },
    ];
    expect(isPointInPolygon(0.5, 0.5, square)).toBe(true);
    expect(isPointInPolygon(0.05, 0.5, square)).toBe(false);

    const moved = translateSelectionRect(
      {
        shape: 'rect',
        x: 0.1,
        y: 0.2,
        width: 0.4,
        height: 0.3,
      },
      0.5,
      0.1
    );
    expect(moved.x).toBeCloseTo(0.6, 5);
    expect(moved.y).toBeCloseTo(0.3, 5);
  });

  it('handles proFormats extension detection and FOGRA39 CMYK round-trip safely', () => {
    expect(getFileExtensionLower('Portrait.FINAL.PSD')).toBe('psd');
    expect(getFileExtensionLower('README')).toBe('');
    expect(isPsdFilename('layout.PSB')).toBe(true);
    expect(isRawCameraFilename('IMG_0042.CR3')).toBe(true);
    expect(isRawCameraFilename('photo.jpg')).toBe(false);

    // Pure neon green is out of CMYK gamut; neutral mid-gray is in gamut
    expect(isRgbOutOfCmykGamut(0, 255, 0)).toBe(true);
    expect(isRgbOutOfCmykGamut(128, 128, 128)).toBe(false);

    const cmyk = rgbToCmykFogra39(120, 120, 120);
    const [r, g, b] = cmykFogra39ToSrgbPreview(cmyk);
    expect(Math.abs(r - 120)).toBeLessThanOrEqual(20);
    expect(Math.abs(g - 120)).toBeLessThanOrEqual(20);
    expect(Math.abs(b - 120)).toBeLessThanOrEqual(20);
  });

  it('compacts older recovery checkpoints down to keepNewest without touching preferences', () => {
    const cps = [1, 2, 3, 4].map((n) => ({
      id: `r-${n}`,
      docId: `doc-${n}`,
      docName: `Plan_${n}.pmd`,
      savedAt: new Date(1700000000000 + n * 10000).toISOString(),
    }));
    window.localStorage.setItem(RECOVERY_STORAGE_KEY, JSON.stringify(cps));
    window.localStorage.setItem('theme_v2', 'midnight');

    const removed = compactOldRecoveryCheckpoints(2);
    expect(removed).toBe(2);

    const remaining = JSON.parse(window.localStorage.getItem(RECOVERY_STORAGE_KEY) || '[]');
    expect(remaining.map((c: { id: string }) => c.id)).toEqual(['r-4', 'r-3']);
    expect(window.localStorage.getItem('theme_v2')).toBe('midnight');
  });

  it('filters layer stacks by search query, type, visibility, and lock flags', () => {
    const layers: LayerItem[] = [
      { id: '1', name: 'Background Photo', type: 'image', visible: true, locked: true, opacity: 100, blendMode: 'source-over' },
      { id: '2', name: 'Blueprint Grid', type: 'shape', visible: true, locked: false, opacity: 80, blendMode: 'screen' },
      { id: '3', name: 'Title Callout', type: 'text', visible: false, locked: false, opacity: 100, blendMode: 'source-over' },
    ];
    expect(filterLayers(layers, { query: 'grid' }).map((l) => l.id)).toEqual(['2']);
    expect(filterLayers(layers, { type: 'text' }).map((l) => l.id)).toEqual(['3']);
    expect(filterLayers(layers, { visibleOnly: true, lockedOnly: true }).map((l) => l.id)).toEqual(['1']);
    expect(filterLayers(layers, {})).toHaveLength(3);
  });
});
