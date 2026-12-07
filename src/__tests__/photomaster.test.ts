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
  computeAutoEnhance,
  recommendPresetsOffline,
} from '../preset-engine/analyzer';
import {
  parsePmasterProject,
  parsePresetPackage,
  serializePmasterProject,
  serializePresetPackage,
} from '../export/exporter';
import { PhotoDocument } from '../types/editor';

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
