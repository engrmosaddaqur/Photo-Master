import { describe, expect, it } from 'vitest';
import { BUILTIN_PRESETS, PRESET_CATEGORIES } from '../presets/library';
import {
  DEFAULT_PARAMETERS,
  applyPixelPipeline,
  combineParameters,
  interpolateParameters,
} from '../preset-engine/engine';
import {
  analyzeImageMetrics,
  computeAutoCropSuggestions,
  computeAutoEnhance,
  extractImageMetadata,
  recommendPresetsOffline,
} from '../preset-engine/analyzer';
import {
  parsePmasterProject,
  parsePresetPackage,
  sanitizeLayerExportFilename,
  serializePmasterProject,
  serializePresetPackage,
} from '../export/exporter';
import { LayerItem, PhotoDocument } from '../types/editor';
import { resolveKeyboardShortcut } from '../components/GlobalShortcuts';
import { filterShortcuts } from '../components/ShortcutsModal';
import { computeFloodFillRegion } from '../services/pixelTools';
import { buildBatchDocument } from '../services/batchProcessor';
import { formatExifSummary, injectExifIntoJpegBytes } from '../services/exif';
import { summarizeHistoryEntry } from '../panels/HistoryPanel';
import { computeRgbHistogram } from '../components/RgbHistogram';
import { autoBlendLayerStack, computeLayerPixelStats } from '../layers/autoBlend';
import { collectLayerSubtreeIds } from '../layers/compositor';

function makeSyntheticBuffer(
  width: number,
  height: number,
  fill: [number, number, number, number]
): Uint8ClampedArray {
  const buf = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < buf.length; i += 4) {
    buf[i] = fill[0];
    buf[i + 1] = fill[1];
    buf[i + 2] = fill[2];
    buf[i + 3] = fill[3];
  }
  return buf;
}

describe('PHOTO MASTER Preset Engine & Library', () => {
  it('contains at least 100 distinct built-in offline presets across all categories', () => {
    expect(BUILTIN_PRESETS.length).toBeGreaterThanOrEqual(100);
    const ids = new Set(BUILTIN_PRESETS.map((p) => p.id));
    expect(ids.size).toBe(BUILTIN_PRESETS.length);
    for (const cat of PRESET_CATEGORIES) {
      expect(BUILTIN_PRESETS.some((p) => p.category === cat)).toBe(true);
    }
  });

  it('interpolates preset intensity from 0% (original) to 100% cleanly', () => {
    const preset = BUILTIN_PRESETS.find((p) => p.id === 'cinema-teal-orange')!;
    const p0 = interpolateParameters(preset.parameters, 0);
    const p50 = interpolateParameters(preset.parameters, 50);
    const p100 = interpolateParameters(preset.parameters, 100);

    expect(p0.contrast).toBe(DEFAULT_PARAMETERS.contrast);
    expect(p0.splitToning.shadowSaturation).toBe(0);
    expect(p50.contrast).toBeCloseTo((preset.parameters.contrast ?? 0) * 0.5, 4);
    expect(p100.contrast).toBe(preset.parameters.contrast);
  });

  it('applies presets non-destructively without mutating original image buffer', () => {
    const src = makeSyntheticBuffer(32, 32, [180, 120, 80, 255]);
    const snapshot = new Uint8ClampedArray(src);

    const bw = BUILTIN_PRESETS.find((p) => p.id === 'bw-classic')!;
    const bwParams = interpolateParameters(bw.parameters, 100);
    const out = applyPixelPipeline(src, 32, 32, bwParams);

    // Original buffer untouched
    expect(src).toEqual(snapshot);
    // B&W desaturates R=G=B
    expect(Math.abs(out[0] - out[1])).toBeLessThanOrEqual(2);
    expect(Math.abs(out[1] - out[2])).toBeLessThanOrEqual(2);

    // Intensity 0% preserves original pixels identically
    const zeroParams = interpolateParameters(bw.parameters, 0);
    const outZero = applyPixelPipeline(src, 32, 32, zeroParams);
    expect(outZero).toEqual(snapshot);
  });

  it('switches cleanly between presets without stacking previous preset edits', () => {
    const src = makeSyntheticBuffer(24, 24, [130, 130, 130, 255]);
    const warm = BUILTIN_PRESETS.find((p) => p.id === 'wc-amber')!;
    const cool = BUILTIN_PRESETS.find((p) => p.id === 'wc-nordic')!;

    const warmOut = applyPixelPipeline(src, 24, 24, combineParameters(warm.parameters, 100));
    const coolOut = applyPixelPipeline(src, 24, 24, combineParameters(cool.parameters, 100));

    expect(warmOut[0]).toBeGreaterThan(warmOut[2]); // Red > Blue
    expect(coolOut[2]).toBeGreaterThan(coolOut[0]); // Blue > Red
  });

  it('handles large high-resolution pixel buffers smoothly', () => {
    const w = 1200;
    const h = 900;
    const large = makeSyntheticBuffer(w, h, [110, 140, 160, 255]);
    const preset = BUILTIN_PRESETS.find((p) => p.id === 'land-nature-vibrance')!;
    const start = Date.now();
    const out = applyPixelPipeline(large, w, h, interpolateParameters(preset.parameters, 85));
    const elapsed = Date.now() - start;
    expect(out.length).toBe(w * h * 4);
    expect(elapsed).toBeLessThan(5000);
  });
});

describe('Smart Auto-Enhance & Recommend a Preset for My Photo', () => {
  it('analyzes portrait skin-tone image and recommends 5 suitable presets', () => {
    const skinBuf = makeSyntheticBuffer(64, 64, [205, 145, 115, 255]);
    const metrics = analyzeImageMetrics(skinBuf, 64, 64);
    expect(metrics.skinToneRatio).toBeGreaterThan(0.5);

    const rec = recommendPresetsOffline(metrics, BUILTIN_PRESETS);
    expect(rec.detectedSubject).toContain('Portrait');
    expect(rec.recommendations).toHaveLength(5);
    expect(rec.recommendations[0].suggestedIntensity).toBeGreaterThanOrEqual(40);
  });

  it('analyzes blue/green landscape buffer and generates balanced auto-enhance parameters', () => {
    const landscapeBuf = new Uint8ClampedArray(64 * 64 * 4);
    for (let y = 0; y < 64; y++) {
      for (let x = 0; x < 64; x++) {
        const i = (y * 64 + x) * 4;
        if (y < 32) {
          landscapeBuf[i] = 80;
          landscapeBuf[i + 1] = 140;
          landscapeBuf[i + 2] = 220;
        } else {
          landscapeBuf[i] = 45;
          landscapeBuf[i + 1] = 135;
          landscapeBuf[i + 2] = 55;
        }
        landscapeBuf[i + 3] = 255;
      }
    }
    const metrics = analyzeImageMetrics(landscapeBuf, 64, 64);
    const rec = recommendPresetsOffline(metrics, BUILTIN_PRESETS);
    expect(rec.detectedSubject).toContain('Landscape');
    expect(rec.recommendations).toHaveLength(5);

    const natural = computeAutoEnhance(metrics, 'natural');
    const vibrant = computeAutoEnhance(metrics, 'vibrant');
    expect(Math.abs(vibrant.vibrance ?? 0)).toBeGreaterThanOrEqual(Math.abs(natural.vibrance ?? 0));
  });
});

describe('.pmaster Project & Custom Preset Serialization', () => {
  it('saves and reopens a .pmaster project preserving layers, preset, and original image', () => {
    const doc: PhotoDocument = {
      id: 'doc-1',
      name: 'alpine-test.jpg',
      originalDataUrl: 'data:image/png;base64,iVBORw0KGgo=',
      width: 1408,
      height: 792,
      activePresetId: 'cinema-hollywood',
      presetIntensity: 78,
      manualAdjustments: { exposure: 6, clarity: 10 },
      layers: [
        {
          id: 'l-text',
          name: 'Title',
          type: 'text',
          visible: true,
          locked: false,
          opacity: 90,
          blendMode: 'source-over',
          textContent: 'GOLDEN HOUR',
          textColor: '#ffffff',
          fontSize: 64,
        },
        {
          id: 'l-base',
          name: 'Original Photo',
          type: 'image',
          visible: true,
          locked: false,
          opacity: 100,
          blendMode: 'source-over',
        },
      ],
      selectedLayerId: 'l-text',
      crop: { x: 0.05, y: 0.05, width: 0.9, height: 0.9 },
      history: [],
      historyIndex: 0,
      createdAt: 1000,
      updatedAt: 2000,
    };

    const json = serializePmasterProject(doc, [BUILTIN_PRESETS[0]]);
    const restored = parsePmasterProject(json);

    expect(restored.format).toBe('PHOTO_MASTER_PROJECT');
    expect(restored.document.activePresetId).toBe('cinema-hollywood');
    expect(restored.document.presetIntensity).toBe(78);
    expect(restored.document.layers).toHaveLength(2);
    expect(restored.document.layers[0].textContent).toBe('GOLDEN HOUR');
    expect(restored.document.crop?.width).toBe(0.9);
  });

  it('exports and imports custom preset packages cleanly', () => {
    const pkg = serializePresetPackage([BUILTIN_PRESETS[0], BUILTIN_PRESETS[1]]);
    const parsed = parsePresetPackage(pkg);
    expect(parsed).toHaveLength(2);
    expect(parsed[0].isCustom).toBe(true);
    expect(parsed[0].name).toBe(BUILTIN_PRESETS[0].name);
  });
});

describe('Global Keyboard Shortcuts & Toolbar Pixel Tools', () => {
  it('resolves Ctrl/Cmd+Z, Ctrl/Cmd+Shift+Z, Ctrl+Y, Ctrl/Cmd+E, Ctrl/Cmd+S, and tool keys', () => {
    expect(
      resolveKeyboardShortcut({ key: 'z', ctrlKey: true, metaKey: false, shiftKey: false, altKey: false })
    ).toEqual({ handled: true, action: 'undo' });

    expect(
      resolveKeyboardShortcut({ key: 'z', ctrlKey: false, metaKey: true, shiftKey: false, altKey: false })
    ).toEqual({ handled: true, action: 'undo' });

    expect(
      resolveKeyboardShortcut({ key: 'Z', ctrlKey: true, metaKey: false, shiftKey: true, altKey: false })
    ).toEqual({ handled: true, action: 'redo' });

    expect(
      resolveKeyboardShortcut({ key: 'z', ctrlKey: false, metaKey: true, shiftKey: true, altKey: false })
    ).toEqual({ handled: true, action: 'redo' });

    expect(
      resolveKeyboardShortcut({ key: 'y', ctrlKey: true, metaKey: false, shiftKey: false, altKey: false })
    ).toEqual({ handled: true, action: 'redo' });

    expect(
      resolveKeyboardShortcut({ key: 'e', ctrlKey: true, metaKey: false, shiftKey: false, altKey: false })
    ).toEqual({ handled: true, action: 'export' });

    expect(
      resolveKeyboardShortcut({ key: 'e', ctrlKey: false, metaKey: true, shiftKey: false, altKey: false })
    ).toEqual({ handled: true, action: 'export' });

    expect(
      resolveKeyboardShortcut({ key: 's', ctrlKey: true, metaKey: false, shiftKey: false, altKey: false })
    ).toEqual({ handled: true, action: 'save' });

    expect(
      resolveKeyboardShortcut({ key: 'C', ctrlKey: false, metaKey: false, shiftKey: true, altKey: false })
    ).toEqual({ handled: true, action: 'tool', tool: 'perspective-crop' });

    expect(
      resolveKeyboardShortcut({ key: 'w', ctrlKey: false, metaKey: false, shiftKey: false, altKey: false })
    ).toEqual({ handled: true, action: 'tool', tool: 'magic-wand' });

    expect(
      resolveKeyboardShortcut({ key: 'k', ctrlKey: false, metaKey: false, shiftKey: false, altKey: false })
    ).toEqual({ handled: true, action: 'tool', tool: 'paint-bucket' });

    expect(
      resolveKeyboardShortcut({ key: 'Escape', ctrlKey: false, metaKey: false, shiftKey: false, altKey: false })
    ).toEqual({ handled: true, action: 'escape' });
  });

  it('computes contiguous flood-fill regions accurately for Magic Wand and Paint Bucket', () => {
    const w = 10;
    const h = 10;
    const pixels = makeSyntheticBuffer(w, h, [20, 40, 80, 255]);
    // Paint a bright 4x4 square in center (x: 3..6, y: 3..6)
    for (let y = 3; y <= 6; y++) {
      for (let x = 3; x <= 6; x++) {
        const i = (y * w + x) * 4;
        pixels[i] = 240;
        pixels[i + 1] = 230;
        pixels[i + 2] = 210;
      }
    }

    const region = computeFloodFillRegion(pixels, w, h, 4, 4, 25);
    expect(region.pixelCount).toBe(16);
    expect(region.bounds.x).toBeCloseTo(0.3, 4);
    expect(region.bounds.y).toBeCloseTo(0.3, 4);
    expect(region.bounds.width).toBeCloseTo(0.4, 4);
    expect(region.bounds.height).toBeCloseTo(0.4, 4);
    expect(region.mask[0]).toBe(0);
    expect(region.mask[4 * w + 4]).toBe(1);
  });
});

describe('Batch Processing & Favorites Presets', () => {
  it('builds non-destructive batch documents with preset intensity and AI enhancement adjustments', () => {
    const cinemaPreset = BUILTIN_PRESETS.find((p) => p.category === 'Cinematic')!;
    const doc = buildBatchDocument({
      name: 'batch-sample.jpg',
      originalDataUrl: 'data:image/png;base64,iVBORw0KGgo=',
      width: 1408,
      height: 792,
      preset: cinemaPreset,
      presetIntensity: 85,
      autoEnhanceParams: { exposure: 8, contrast: 12 },
      autoEnhanceMode: 'balanced',
    });

    expect(doc.activePresetId).toBe(cinemaPreset.id);
    expect(doc.presetIntensity).toBe(85);
    expect(doc.manualAdjustments.exposure).toBe(8);
    expect(doc.manualAdjustments.contrast).toBe(12);
    expect(doc.layers).toHaveLength(1);
    expect(doc.history[0].label).toContain('Batch:');
    expect(doc.history[0].label).toContain(cinemaPreset.name);
  });

  it('supports pinning and filtering Cinematic and Portrait favorites', () => {
    const cinema = BUILTIN_PRESETS.find((p) => p.category === 'Cinematic')!;
    const portrait = BUILTIN_PRESETS.find((p) => p.category === 'Portrait')!;
    const pinnedIds = [cinema.id, portrait.id];

    const pinned = pinnedIds
      .map((id) => BUILTIN_PRESETS.find((p) => p.id === id))
      .filter((p): p is (typeof BUILTIN_PRESETS)[number] => Boolean(p));

    expect(pinned.filter((p) => p.category === 'Cinematic')).toHaveLength(1);
    expect(pinned.filter((p) => p.category === 'Portrait')).toHaveLength(1);
  });
});

describe('Metadata-Aware Preset Recommendation & History Timeline', () => {
  it('incorporates image metadata, orientation, and brightness/contrast into top 5 recommendations', () => {
    const darkNight = makeSyntheticBuffer(48, 32, [28, 34, 52, 255]);
    const meta = extractImageMetadata('night-street-rain.jpg', 1920, 1080);
    expect(meta.orientation).toBe('landscape');
    expect(meta.megapixels).toBeCloseTo(2.07, 2);

    const metrics = analyzeImageMetrics(darkNight, 48, 32);
    const rec = recommendPresetsOffline(metrics, BUILTIN_PRESETS, meta);
    expect(rec.brightnessLabel).toBe('Low-Key / Dark');
    expect(rec.contrastLabel).toBe('Soft / Flat Contrast');
    expect(rec.detectedSubject).toContain('Night');
    expect(rec.recommendations).toHaveLength(5);
  });

  it('summarizes individual History steps with preset, adjustments, layer count, and crop state', () => {
    const summary = summarizeHistoryEntry(
      {
        id: 'h-1',
        label: 'Apply Look',
        timestamp: Date.now(),
        presetId: 'cinema-teal-orange',
        presetIntensity: 80,
        manualAdjustments: { exposure: 10, contrast: 15 },
        layers: [
          {
            id: 'l-1',
            name: 'Base',
            type: 'image',
            visible: true,
            locked: false,
            opacity: 100,
            blendMode: 'source-over',
          },
          {
            id: 'l-2',
            name: 'Title',
            type: 'text',
            visible: true,
            locked: false,
            opacity: 100,
            blendMode: 'source-over',
          },
        ],
        crop: { x: 0.1, y: 0.1, width: 0.8, height: 0.8 },
      },
      'Teal & Orange'
    );

    expect(summary).toContain('Teal & Orange (80%)');
    expect(summary).toContain('2 adjustments');
    expect(summary).toContain('2 layers');
    expect(summary).toContain('Cropped');
  });
});

describe('Composition Auto-Crop & Real-Time RGB Histogram', () => {
  it('detects subject composition center and ranks 4:5 portrait and 16:9 cinematic crops accurately', () => {
    // Portrait subject positioned slightly off-center right
    const w = 60;
    const h = 80;
    const buf = makeSyntheticBuffer(w, h, [30, 35, 45, 255]);
    for (let y = 16; y < 56; y++) {
      for (let x = 28; x < 52; x++) {
        const i = (y * w + x) * 4;
        buf[i] = 205;
        buf[i + 1] = 148;
        buf[i + 2] = 118;
      }
    }

    const analysis = computeAutoCropSuggestions(buf, w, h, 960, 1280);
    expect(analysis.subjectType).toContain('Portrait');
    expect(analysis.subjectCenter.x).toBeGreaterThan(0.5);
    expect(analysis.suggestions[0].aspectRatio).toBe('4:5');
    expect(analysis.suggestions.some((s) => s.aspectRatio === '16:9')).toBe(true);
    expect(analysis.suggestions.every((s) => s.crop.x >= 0 && s.crop.x + s.crop.width <= 1.0001)).toBe(true);
  });

  it('computes 256-bin RGB histogram averages and shadow/highlight clipping telemetry', () => {
    const w = 10;
    const h = 10;
    const buf = makeSyntheticBuffer(w, h, [200, 100, 50, 255]);
    // Set 10 pixels to pure black (shadow clip) and 10 pixels to pure white (highlight clip)
    for (let p = 0; p < 10; p++) {
      const i = p * 4;
      buf[i] = 0;
      buf[i + 1] = 0;
      buf[i + 2] = 0;
    }
    for (let p = 10; p < 20; p++) {
      const i = p * 4;
      buf[i] = 255;
      buf[i + 1] = 255;
      buf[i + 2] = 255;
    }

    const hist = computeRgbHistogram(buf);
    expect(hist.r[200]).toBe(80);
    expect(hist.g[100]).toBe(80);
    expect(hist.b[50]).toBe(80);
    expect(hist.shadowClipPct).toBeCloseTo(10, 1);
    expect(hist.highlightClipPct).toBeCloseTo(10, 1);
  });
});

describe('Keyboard Shortcuts Overlay & Batch EXIF Metadata Sync', () => {
  it("triggers shortcuts help modal on '?' key press and filters shortcuts by search query", () => {
    expect(
      resolveKeyboardShortcut({ key: '?', ctrlKey: false, metaKey: false, shiftKey: true, altKey: false })
    ).toEqual({ handled: true, action: 'shortcuts-help' });

    expect(
      resolveKeyboardShortcut({ key: '/', ctrlKey: false, metaKey: false, shiftKey: true, altKey: false })
    ).toEqual({ handled: true, action: 'shortcuts-help' });

    const cropMatches = filterShortcuts('crop');
    expect(cropMatches.some((s) => s.action.includes('Crop'))).toBe(true);

    const shortcutKeyMatches = filterShortcuts('Ctrl+E');
    expect(shortcutKeyMatches.some((s) => s.action === 'Export Photograph')).toBe(true);
  });

  it('embeds synced EXIF APP1 metadata into JPEG bytes and attaches synced EXIF to batch documents', () => {
    const syncedExif = {
      captureDate: '2026-12-07 18:15',
      location: 'Kyoto Bamboo Trail, Japan',
      cameraMakeModel: 'Sony A7R V',
      lens: 'FE 35mm f/1.4 GM',
      focalLength: '35mm',
      aperture: 'f/2.0',
      shutterSpeed: '1/400s',
      iso: 'ISO 125',
      syncedAt: '2026-12-07T18:15:00.000Z',
    };

    const summary = formatExifSummary(syncedExif);
    expect(summary).toContain('2026-12-07 18:15');
    expect(summary).toContain('Sony A7R V');
    expect(summary).toContain('Kyoto Bamboo Trail, Japan');

    // Minimal valid JPEG SOI + EOI bytes
    const minimalJpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xd9]);
    const withExif = injectExifIntoJpegBytes(minimalJpeg, syncedExif);
    expect(withExif.length).toBeGreaterThan(minimalJpeg.length);
    // APP1 marker 0xFFE1 + "Exif\0\0"
    expect(withExif[2]).toBe(0xff);
    expect(withExif[3]).toBe(0xe1);
    const headerAscii = new TextDecoder().decode(withExif.subarray(6, 10));
    expect(headerAscii).toBe('Exif');
    const payloadAscii = new TextDecoder().decode(withExif);
    expect(payloadAscii).toContain('Sony A7R V');
    expect(payloadAscii).toContain('2026:12:07 18:15');

    const batchDoc = buildBatchDocument({
      name: 'kyoto-01.jpg',
      originalDataUrl: 'data:image/jpeg;base64,/9j/',
      width: 1408,
      height: 792,
      preset: BUILTIN_PRESETS[0],
      presetIntensity: 80,
      exif: syncedExif,
      exifSynced: true,
    });
    expect(batchDoc.exif?.cameraMakeModel).toBe('Sony A7R V');
    expect(batchDoc.exif?.location).toBe('Kyoto Bamboo Trail, Japan');
    expect(batchDoc.history[0].label).toContain('EXIF Sync');
  });
});

describe('Layer Auto-Blend & Flatten/Export Transparent Layer PNG', () => {
  it('optimizes blend modes and opacity based on source layer pixel content while anchoring base layer', () => {
    const w = 16;
    const h = 16;
    const baseStats = computeLayerPixelStats(makeSyntheticBuffer(w, h, [120, 125, 130, 255]), w, h);
    const darkOverlayStats = computeLayerPixelStats(makeSyntheticBuffer(w, h, [32, 36, 44, 255]), w, h);
    const brightOverlayStats = computeLayerPixelStats(makeSyntheticBuffer(w, h, [235, 232, 226, 255]), w, h);

    // Cutout with >50% transparent alpha
    const cutoutBuf = makeSyntheticBuffer(w, h, [0, 0, 0, 0]);
    for (let y = 4; y < 12; y++) {
      for (let x = 4; x < 12; x++) {
        const i = (y * w + x) * 4;
        cutoutBuf[i] = 190;
        cutoutBuf[i + 1] = 140;
        cutoutBuf[i + 2] = 115;
        cutoutBuf[i + 3] = 255;
      }
    }
    const cutoutStats = computeLayerPixelStats(cutoutBuf, w, h);

    const layers: LayerItem[] = [
      { id: 'l-bright', name: 'Paper Texture', type: 'image', visible: true, locked: false, opacity: 100, blendMode: 'source-over' },
      { id: 'l-dark', name: 'Light Leak', type: 'image', visible: true, locked: false, opacity: 100, blendMode: 'source-over' },
      { id: 'l-cutout', name: 'Subject Cutout', type: 'image', visible: true, locked: false, opacity: 100, blendMode: 'source-over' },
      { id: 'l-base', name: 'Original Photo', type: 'image', visible: true, locked: false, opacity: 100, blendMode: 'source-over' },
    ];

    const result = autoBlendLayerStack(
      layers,
      {
        'l-bright': brightOverlayStats,
        'l-dark': darkOverlayStats,
        'l-cutout': cutoutStats,
        'l-base': baseStats,
      },
      baseStats
    );

    const bright = result.layers.find((l) => l.id === 'l-bright')!;
    const dark = result.layers.find((l) => l.id === 'l-dark')!;
    const cutout = result.layers.find((l) => l.id === 'l-cutout')!;
    const base = result.layers.find((l) => l.id === 'l-base')!;

    expect(bright.blendMode).toBe('multiply');
    expect(bright.opacity).toBeLessThan(90);
    expect(dark.blendMode).toBe('screen');
    expect(dark.opacity).toBeLessThan(90);
    expect(cutout.blendMode).toBe('source-over');
    expect(cutout.opacity).toBeGreaterThanOrEqual(84);
    expect(base.blendMode).toBe('source-over');
    expect(base.opacity).toBe(100);
  });

  it('collects group descendant subtrees cleanly and sanitizes transparent PNG layer filenames', () => {
    const layers: LayerItem[] = [
      { id: 'grp-1', name: 'Badge Group', type: 'group', visible: true, locked: false, opacity: 90, blendMode: 'source-over' },
      { id: 'txt-1', name: 'Headline', type: 'text', visible: true, locked: false, opacity: 100, blendMode: 'source-over', parentId: 'grp-1' },
      { id: 'shp-1', name: 'Pill Bg', type: 'shape', visible: true, locked: false, opacity: 80, blendMode: 'source-over', parentId: 'grp-1' },
      { id: 'base', name: 'Original Photo', type: 'image', visible: true, locked: false, opacity: 100, blendMode: 'source-over' },
    ];

    const groupSubtree = collectLayerSubtreeIds('grp-1', layers);
    expect(Array.from(groupSubtree).sort()).toEqual(['grp-1', 'shp-1', 'txt-1']);
    expect(groupSubtree.has('base')).toBe(false);

    const singleSubtree = collectLayerSubtreeIds('txt-1', layers);
    expect(Array.from(singleSubtree)).toEqual(['txt-1']);

    expect(sanitizeLayerExportFilename('North Window Portrait.jpg', 'Badge Group')).toBe(
      'north-window-portrait-badge-group.png'
    );
  });
});


