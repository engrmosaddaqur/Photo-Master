// @vitest-environment jsdom
import React from 'react';
import { describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import {
  applyNoiseAndSharpenBuffer,
  applyOfflineGenerativeFill,
  applySmartObjectBoxSelect,
  expandCanvasContentAware,
} from '../services/generativeOffline';
import { resolveKeyboardShortcut } from '../components/GlobalShortcuts';
import { isPointInSelection, isSelectionTool, translateSelectionRect } from '../services/pixelTools';
import { UniversalDialogManager } from '../components/UniversalDialogManager';
import { UniversalFileDialog, openUniversalOpenDialog } from '../components/UniversalFileDialog';
import {
  applyDataSetToLayers,
  buildLayoutGuidePositions,
  buildSliceHtmlManifest,
  generateLayerCss,
  generateLayerSvg,
  parseCsvDataSets,
  parseLayerAssetSpecs,
  syncLinkedAssetLayers,
} from '../services/devAssetPipeline';
import {
  FILTER_CATALOG,
  getDefaultFilterConfig,
  linearToSrgb,
  parseFilterPresetJson,
  runFilterPipeline,
  serializeFilterPresetJson,
  srgbToLinear,
} from '../services/filterPipeline';
import {
  combineSoftMasks,
  computeColorRangeSoftMask,
  computeFocusAreaMask,
  computeGrowSelection,
  computeSimilarSelection,
  computeSkySegmentationMask,
  computeSubjectSegmentationMask,
  createSoftMask,
  invertSoftMask,
  modifyBorder,
  modifyExpandContract,
  modifyFeather,
  modifySmooth,
  paintQuickMaskStroke,
  resampleSoftMask,
  runAlphaMattingPipeline,
  toUint8Alpha,
  transformSelectionMask,
} from '../services/selectEngine';
import {
  CORE_BLEND_MODES,
  arrangeLayerOrder,
  buildLayerTree,
  canEditLayer,
  compositeLayerPairPremul,
  compositeSceneTree,
  computeInvalidatedTiles,
  duplicateLayerNodeCow,
  extractMaskFromTransparencyRgba,
  flattenLayerTree,
  premultiplyRgba,
  renderFillGeneratorRgba,
  unpremultiplyRgba,
} from '../layers/layerEngine';
import {
  clearBinaryHistoryForDoc,
  getBinaryHistorySnapshot,
  getBinaryHistoryStats,
  listBinaryHistorySnapshots,
  putBinaryHistorySnapshot,
  setBinaryHistoryMemoryBudget,
} from '../services/binaryHistoryStore';
import {
  cancelAllCompositorJobs,
  compositeTileBatchAsync,
  getCompositorWorkerStats,
} from '../layers/compositorWorkerClient';
import { planVisibleTiles } from '../layers/tiledPyramid';
import {
  computeAutoWhiteBalanceGains,
  decodeLinearRawToRgba,
} from '../services/rawDecoder';
import {
  buildIccProfileBytes,
  computeCrc32,
  embedIccProfile,
  injectIccIntoJpeg,
  injectIccIntoPng,
} from '../services/iccProfile';
import { decodeAbrPackBitsRle } from '../services/adobeAssetImporter';
import { encodeFramesOffline, probeVideoEncoderCapabilities } from '../services/videoEncoder';
import { computeSmartSnap, snapPointToGrid } from '../services/smartGuides';
import {
  createPmPackBundle,
  parsePmPackBundle,
  serializePmPackBundle,
} from '../services/bundlePackager';
import { runStudioPerfBenchmark } from '../services/perfBenchmark';
import { translate } from '../i18n/translations';
import { EditorProvider, useEditor } from '../state/EditorContext';
import { HomeScreen } from '../components/HomeScreen';
import { ColorPanel } from '../panels/PropertiesHistoryColorPanels';
import { SettingsModal } from '../components/SettingsModal';

describe('Completion Suite — All 6 Upgrade Groups', () => {
  it('stores and retrieves binary pixel snapshots in binaryHistoryStore with LRU budget eviction', async () => {
    setBinaryHistoryMemoryBudget(1024 * 1024);
    const bytes = new Uint8ClampedArray([10, 20, 30, 255, 40, 50, 60, 255]);
    const meta = await putBinaryHistorySnapshot('snap-1', 'doc-bin', 'Initial', 2, 1, bytes);
    expect(meta.byteLength).toBe(8);
    expect(meta.storage).toBe('memory');

    const loaded = await getBinaryHistorySnapshot('snap-1');
    expect(loaded).not.toBeNull();
    expect(Array.from(loaded!)).toEqual([10, 20, 30, 255, 40, 50, 60, 255]);
    expect(listBinaryHistorySnapshots('doc-bin').length).toBeGreaterThanOrEqual(1);
    expect(getBinaryHistoryStats().totalBytes).toBeGreaterThanOrEqual(8);

    await clearBinaryHistoryForDoc('doc-bin');
    expect(await getBinaryHistorySnapshot('snap-1')).toBeNull();
  });

  it('plans visible tiles for 20K canvases and composites tile batches via worker client fallback', async () => {
    const plan = planVisibleTiles(20000, 20000, 0.25, 0, 0, 1280, 720);
    expect(plan.visibleTiles.length).toBeGreaterThan(0);
    expect(plan.memoryReductionPct).toBeGreaterThan(0);
    expect(plan.fullResBytesEstimate).toBe(20000 * 20000 * 4);

    const base = new Uint8ClampedArray(4 * 4 * 4).fill(128);
    const top = new Uint8ClampedArray(4 * 4 * 4).fill(200);
    const batch = await compositeTileBatchAsync([
      { id: 't1', baseRgba: base, topRgba: top, width: 4, height: 4, blendMode: 'source-over', opacity01: 0.5 },
    ]);
    expect(batch.results).toHaveLength(1);
    expect(batch.results[0].buffer.length).toBe(64);
    expect(getCompositorWorkerStats().pendingJobs).toBe(0);
    expect(cancelAllCompositorJobs()).toBe(0);
  });

  it('estimates auto gray-world white balance and decodes minimal linear TIFF RAW strips', () => {
    const w = 8;
    const h = 8;
    const linear = new Float32Array(w * h);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const idx = y * w + x;
        const ch = [0, 1, 1, 2][((y & 1) << 1) | (x & 1)];
        linear[idx] = ch === 0 ? 0.4 : ch === 1 ? 0.6 : 0.3;
      }
    }
    const gains = computeAutoWhiteBalanceGains(linear, w, h);
    expect(gains[0]).toBeCloseTo(1.5, 2);
    expect(gains[1]).toBe(1);
    expect(gains[2]).toBeCloseTo(2.0, 2);

    // Build a minimal 8x8 16-bit Little-Endian TIFF/DNG with strip offset
    const headerLen = 8 + 2 + 5 * 12 + 4; // 74 bytes
    const stripBytes = w * h * 2;
    const buf = new Uint8Array(headerLen + stripBytes);
    const dv = new DataView(buf.buffer);
    buf[0] = 0x49;
    buf[1] = 0x49;
    dv.setUint16(2, 42, true);
    dv.setUint32(4, 8, true);
    dv.setUint16(8, 5, true);
    const writeEntry = (idx: number, tag: number, type: number, count: number, val: number) => {
      const o = 10 + idx * 12;
      dv.setUint16(o, tag, true);
      dv.setUint16(o + 2, type, true);
      dv.setUint32(o + 4, count, true);
      dv.setUint32(o + 8, val, true);
    };
    writeEntry(0, 0x0100, 4, 1, w);
    writeEntry(1, 0x0101, 4, 1, h);
    writeEntry(2, 0x0102, 3, 1, 16);
    writeEntry(3, 0x0103, 3, 1, 1); // uncompressed
    writeEntry(4, 0x0111, 4, 1, headerLen);
    for (let i = 0; i < w * h; i++) {
      dv.setUint16(headerLen + i * 2, 24000, true);
    }

    const decoded = decodeLinearRawToRgba(buf, 'sample.dng', { applyLensProfile: true });
    expect(decoded).not.toBeNull();
    expect(decoded!.width).toBe(w);
    expect(decoded!.height).toBe(h);
    expect(decoded!.rgba.length).toBe(w * h * 4);
    expect(decoded!.lensProfileLabel).toBeTruthy();
  });

  it('builds valid ICC profile binaries and injects iCCP into PNG and APP2 into JPEG', () => {
    const icc = buildIccProfileBytes('display-p3');
    const sig = String.fromCharCode(icc[36], icc[37], icc[38], icc[39]);
    expect(sig).toBe('acsp');
    expect(computeCrc32(new TextEncoder().encode('123456789'))).toBe(0xcbf43926);

    // Minimal PNG: sig (8) + IHDR chunk (4 len + 4 type + 13 data + 4 crc = 25) + IEND (12)
    const png = new Uint8Array(8 + 25 + 12);
    png.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 0);
    const pdv = new DataView(png.buffer);
    pdv.setUint32(8, 13, false);
    png.set([0x49, 0x48, 0x44, 0x52], 12);
    const pngWithIcc = injectIccIntoPng(png, 'srgb');
    expect(pngWithIcc.length).toBeGreaterThan(png.length);
    const chunkName = String.fromCharCode(pngWithIcc[37], pngWithIcc[38], pngWithIcc[39], pngWithIcc[40]);
    expect(chunkName).toBe('iCCP');

    // Minimal JPEG: SOI + EOI
    const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xd9]);
    const jpegWithIcc = embedIccProfile(jpeg, 'image/jpeg', 'adobe-rgb');
    expect(jpegWithIcc.length).toBeGreaterThan(jpeg.length);
    expect(jpegWithIcc[2]).toBe(0xff);
    expect(jpegWithIcc[3]).toBe(0xe2); // APP2
    expect(injectIccIntoJpeg(jpeg, 'cmyk-swop').length).toBeGreaterThan(jpeg.length);
  });

  it('decompresses Photoshop PackBits RLE scanlines for compressed .ABR brush stamps', () => {
    // 4x2 brush stamp: row 0 = repeat 200 four times (-3, 200); row 1 = literal [10, 20, 30, 40] (3, 10, 20, 30, 40)
    const bytes = new Uint8Array([
      0, 2, // row 0 byte length = 2
      0, 5, // row 1 byte length = 5
      253, 200, // int8(-3) -> repeat 4 times
      3, 10, 20, 30, 40, // literal 4 bytes
    ]);
    const decoded = decodeAbrPackBitsRle(bytes, 0, bytes.length, 4, 2);
    expect(decoded).not.toBeNull();
    expect(Array.from(decoded!)).toEqual([200, 200, 200, 200, 10, 20, 30, 40]);
  });

  it('probes WebCodecs capabilities and encodes offline animation frames gracefully via APNG fallback', async () => {
    const caps = await probeVideoEncoderCapabilities(320, 240, 24);
    expect(['webcodecs', 'mediarecorder', 'apng']).toContain(caps.preferredBackend);

    const frameA = new Uint8ClampedArray(8 * 8 * 4).fill(255);
    const frameB = new Uint8ClampedArray(8 * 8 * 4).fill(120);
    const out = await encodeFramesOffline(
      [
        { rgba: frameA, delayMs: 80 },
        { rgba: frameB, delayMs: 80 },
      ],
      8,
      8,
      12,
      true
    );
    expect(out.frameCount).toBe(2);
    expect(out.blob.size).toBeGreaterThan(0);
    expect(['webcodecs', 'mediarecorder', 'apng']).toContain(out.backend);
  });

  it('computes smart magnetic snap guides and uniform grid snapping', () => {
    const res = computeSmartSnap(0.495, 0.338, [{ id: 'sib-1', x: 0.75, y: 0.25 }], {
      enabled: true,
      thresholdNorm: 0.02,
      includeThirds: true,
    });
    expect(res.snappedX).toBe(true);
    expect(res.x).toBe(0.5);
    expect(res.snappedY).toBe(true);
    expect(res.y).toBeCloseTo(1 / 3, 4);
    expect(res.guides.length).toBe(2);

    const grid = snapPointToGrid(0.123, 0.478, 0.05);
    expect(grid.x).toBe(0.1);
    expect(grid.y).toBe(0.5);
  });

  it('packages, validates, and rejects malformed .pmpack offline bundles', () => {
    const bundle = createPmPackBundle({
      name: 'Wedding Starter Pack',
      author: 'Mosaddaq',
      customPresets: [{ id: 'p1', name: 'Warm Glow' }],
      customBrushes: [{ id: 'b1', name: 'Soft Chalk' }],
    });
    const parsed = parsePmPackBundle(serializePmPackBundle(bundle));
    expect(parsed.name).toBe('Wedding Starter Pack');
    expect(parsed.customPresets).toHaveLength(1);
    expect(parsed.customBrushes).toHaveLength(1);
    expect(() => parsePmPackBundle('{"bad":true}')).toThrow(/signature/i);
    expect(() => parsePmPackBundle('not-json')).toThrow(/JSON/i);
  });

  it('runs deterministic studio performance benchmark and translates all new i18n keys', () => {
    const report = runStudioPerfBenchmark(128, 128);
    expect(report.metrics).toHaveLength(3);
    expect(report.totalMs).toBeGreaterThanOrEqual(0);

    for (const lang of ['en', 'bn', 'es', 'ar'] as const) {
      expect(translate(lang, 'studio.vertexEditor').length).toBeGreaterThan(2);
      expect(translate(lang, 'studio.offlineBundle').length).toBeGreaterThan(2);
      expect(translate(lang, 'studio.guidedLessons').length).toBeGreaterThan(2);
      expect(translate(lang, 'studio.smartGuides').length).toBeGreaterThan(2);
    }
  });

  it('renders Guided Lessons modal and .pmpack controls cleanly inside HomeScreen', async () => {
    render(
      <EditorProvider>
        <HomeScreen onOpenFileDialog={() => {}} />
      </EditorProvider>
    );

    expect(screen.getByRole('button', { name: 'Export .pmpack' })).toBeTruthy();
    expect(screen.getByText('Import .pmpack')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Guided Lessons' }));
    const dialog = await waitFor(() =>
      screen.getByRole('dialog', { name: 'Interactive Guided Lessons' })
    );
    expect(dialog).toBeTruthy();
    expect(screen.getAllByText('Portrait Retouch & Smart Grade').length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText('Vector Crest & Vertex Editing')).toBeTruthy();

    fireEvent.click(screen.getByLabelText('Close Guided Lessons'));
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: 'Interactive Guided Lessons' })).toBeNull()
    );
  });

  it('renders live Color Harmonies swatches in ColorPanel and Diagnostics Benchmark in SettingsModal', async () => {
    const OpenSettings: React.FC = () => {
      const { setSettingsModalOpen } = useEditor();
      return (
        <button type="button" onClick={() => setSettingsModalOpen(true)}>
          Open Settings
        </button>
      );
    };

    render(
      <EditorProvider>
        <ColorPanel />
        <OpenSettings />
        <SettingsModal />
      </EditorProvider>
    );

    expect(screen.getByText('Color Harmonies')).toBeTruthy();
    const compBtn = screen.getByLabelText(/Harmony Comp/i);
    fireEvent.click(compBtn);

    fireEvent.click(screen.getByRole('button', { name: 'Open Settings' }));
    await waitFor(() => expect(screen.getByText('Engine Diagnostics & Benchmark')).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: 'Run Benchmark' }));
    await waitFor(() => expect(screen.getByText('Overlay Blend (Layer Pair)')).toBeTruthy());
    expect(screen.getByText('20K Tile Pyramid Planning (100x)')).toBeTruthy();
  });

  it('supports offline Object Selection, Generative Fill, Generative Expand, Unsharp/Noise, and Photoshop shortcuts', () => {
    // 1. Smart Object Selection detects high-contrast foreground object inside box
    const w = 32;
    const h = 32;
    const img = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const idx = (y * w + x) * 4;
        const isObj = x >= 10 && x <= 20 && y >= 10 && y <= 20;
        img[idx] = isObj ? 235 : 20;
        img[idx + 1] = isObj ? 45 : 30;
        img[idx + 2] = isObj ? 40 : 40;
        img[idx + 3] = 255;
      }
    }
    const sel = applySmartObjectBoxSelect(img, w, h, { x: 0.1, y: 0.1, width: 0.8, height: 0.8 });
    expect(sel.width).toBeGreaterThan(0.2);
    expect(sel.width).toBeLessThan(0.7);

    // 2. Offline Generative Fill executes deterministically for sky & warm glow prompts
    const filledSky = applyOfflineGenerativeFill(img, w, h, sel, 'Extend blue sky');
    expect(filledSky).toHaveLength(w * h * 4);
    const filledWarm = applyOfflineGenerativeFill(img, w, h, sel, 'Warm golden sunlight');
    expect(filledWarm).toHaveLength(w * h * 4);

    // 3. Offline Generative Expand mirrors & extends canvas borders cleanly
    const expanded = expandCanvasContentAware(img, w, h, 6, 4);
    expect(expanded.width).toBe(44);
    expect(expanded.height).toBe(40);
    expect(expanded.pixels).toHaveLength(44 * 40 * 4);

    // 4. Unsharp Mask / Denoise / Add Noise buffer processor
    const sharp = applyNoiseAndSharpenBuffer(img, w, h, {
      amount: 120,
      radius: 1,
      threshold: 2,
      noise: 10,
      denoise: 25,
      monochrome: true,
    });
    expect(sharp).toHaveLength(w * h * 4);

    // 5. All requested Photoshop workflow keyboard shortcuts resolve accurately
    expect(resolveKeyboardShortcut({ key: 'F7', ctrlKey: false, metaKey: false, shiftKey: false, altKey: false }).action).toBe('toggle-layers-panel');
    expect(resolveKeyboardShortcut({ key: 'l', ctrlKey: true, metaKey: false, shiftKey: false, altKey: false }).action).toBe('open-levels');
    expect(resolveKeyboardShortcut({ key: 'm', ctrlKey: true, metaKey: false, shiftKey: false, altKey: false }).action).toBe('open-curves');
    expect(resolveKeyboardShortcut({ key: 'u', ctrlKey: true, metaKey: false, shiftKey: false, altKey: false }).action).toBe('open-hue-sat');
    expect(resolveKeyboardShortcut({ key: 'A', ctrlKey: true, metaKey: false, shiftKey: true, altKey: false }).action).toBe('open-camera-raw');
    expect(resolveKeyboardShortcut({ key: 'X', ctrlKey: true, metaKey: false, shiftKey: true, altKey: false }).action).toBe('open-liquify');
    expect(resolveKeyboardShortcut({ key: 'S', ctrlKey: true, metaKey: false, shiftKey: true, altKey: false }).action).toBe('save-as-psd');
    expect(resolveKeyboardShortcut({ key: 'W', ctrlKey: true, metaKey: false, shiftKey: true, altKey: true }).action).toBe('export');
    expect(resolveKeyboardShortcut({ key: 'F9', ctrlKey: false, metaKey: false, shiftKey: false, altKey: true }).action).toBe('toggle-actions-panel');
  });

  it('supports Batch 1 dev pipeline: Asset Generator, Copy CSS/SVG, CSV Variables, Linked Assets, Layout Guides & Slices', () => {
    // 1. Asset Generator multi-scale parser
    const specs = parseLayerAssetSpecs('l1', 'hero.png, hero@2x.png, 50% thumb.jpg, logo.svg');
    expect(specs).toHaveLength(4);
    expect(specs[0]).toMatchObject({ outputName: 'hero.png', format: 'png', scale: 1 });
    expect(specs[1]).toMatchObject({ outputName: 'hero@2x.png', format: 'png', scale: 2 });
    expect(specs[2]).toMatchObject({ outputName: 'thumb.jpg', format: 'jpg', scale: 0.5 });
    expect(specs[3]).toMatchObject({ outputName: 'logo.svg', format: 'svg', scale: 1 });

    // 2. Copy CSS & Copy SVG
    const shapeLayer = {
      id: 's1',
      name: 'Primary Button',
      type: 'shape' as const,
      shapeKind: 'rounded' as const,
      visible: true,
      locked: false,
      opacity: 90,
      blendMode: 'source-over' as const,
      x: 0.2,
      y: 0.3,
      width: 0.25,
      height: 0.08,
      fillColor: '#38bdf8',
      strokeColor: '#0284c7',
      strokeWidth: 2,
      shapeCornerRadius: 10,
      linkedAssetId: 'cta-btn',
    };
    const css = generateLayerCss(shapeLayer, 1000, 800);
    expect(css).toContain('width: 250px;');
    expect(css).toContain('background-color: #38bdf8;');
    expect(css).toContain('border-radius: 10px;');
    expect(css).toContain('opacity: 0.90;');
    const svg = generateLayerSvg(shapeLayer, 1000, 800);
    expect(svg).toContain('<svg xmlns="http://www.w3.org/2000/svg"');
    expect(svg).toContain('rx="10"');

    // 3. Variables & Data Sets (CSV parsing + substitution)
    const table = parseCsvDataSets('headline,cta\n"Summer, 2026","Shop Now"\n"Launch Day","Buy"');
    expect(table.headers).toEqual(['headline', 'cta']);
    expect(table.rows).toHaveLength(2);
    expect(table.rows[0].headline).toBe('Summer, 2026');
    const boundLayers = applyDataSetToLayers(
      [
        {
          id: 't1',
          name: 'HeroTitle',
          type: 'text',
          textContent: '{{headline}} — {{cta}}',
          visible: true,
          locked: false,
          opacity: 100,
          blendMode: 'source-over',
        },
      ],
      table.rows[0]
    );
    expect(boundLayers[0].textContent).toBe('Summer, 2026 — Shop Now');

    // 4. Linked Assets propagation
    const synced = syncLinkedAssetLayers([shapeLayer, { ...shapeLayer, id: 's2' }], 'cta-btn', {
      fillColor: '#f59e0b',
    });
    expect(synced[0].fillColor).toBe('#f59e0b');
    expect(synced[1].fillColor).toBe('#f59e0b');

    // 5. Layout Guides & Slice HTML/JSON manifest
    expect(buildLayoutGuidePositions('cols-12')).toHaveLength(11);
    expect(buildLayoutGuidePositions('breakpoints')).toHaveLength(4);
    const sliceOut = buildSliceHtmlManifest(
      { name: 'email.psd', width: 600, height: 800 },
      [{ index: 1, name: 'slice-01.png', x: 0, y: 0, w: 1, h: 0.25 }]
    );
    expect(sliceOut.html).toContain('width="600"');
    expect(sliceOut.html).toContain('height="200"');
    expect(JSON.parse(sliceOut.json).slices[0].height).toBe(200);
  });

  it('executes the Linear-RGB Filter Pipeline across all 8 categories and validates JSON presets', () => {
    expect(FILTER_CATALOG.length).toBeGreaterThanOrEqual(30);
    expect(linearToSrgb(srgbToLinear(128))).toBeCloseTo(128, 0);

    const w = 16;
    const h = 16;
    const src = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        const edge = x > 8 ? 220 : 40;
        src[i] = edge;
        src[i + 1] = Math.min(255, edge + y * 2);
        src[i + 2] = 110;
        src[i + 3] = 255;
      }
    }

    // Smoke-verify representative filters from every category
    for (const id of [
      'gaussian-blur',
      'box-blur',
      'motion-blur',
      'radial-blur',
      'surface-blur',
      'lens-blur',
      'unsharp-mask',
      'smart-sharpen',
      'high-pass',
      'add-noise',
      'reduce-noise',
      'dust-scratches',
      'median',
      'pinch-spherize',
      'wave',
      'twirl',
      'lens-correction',
      'clouds',
      'fibers',
      'lighting-effects',
      'lens-flare',
      'emboss',
      'find-edges',
      'oil-paint',
      'solarize',
      'wind',
      'custom-convolution',
      'minimum',
      'maximum',
      'offset',
      'camera-raw',
    ] as const) {
      const cfg = getDefaultFilterConfig(id);
      const out = runFilterPipeline(src, w, h, cfg);
      expect(out).toHaveLength(w * h * 4);
    }

    // JSON preset round-trip + validation
    const customCfg = {
      ...getDefaultFilterConfig('custom-convolution'),
      kernel3x3: [0, -1, 0, -1, 5, -1, 0, -1, 0],
      opacity: 85,
      linearRgb: true,
    };
    const roundTrip = parseFilterPresetJson(serializeFilterPresetJson(customCfg));
    expect(roundTrip.filterId).toBe('custom-convolution');
    expect(roundTrip.opacity).toBe(85);
    expect(roundTrip.kernel3x3).toEqual([0, -1, 0, -1, 5, -1, 0, -1, 0]);
    expect(() => parseFilterPresetJson('{"filterId":"nope"}')).toThrow(/Unknown filter id/i);

    // Alt+Shift+F shortcut opens Filter Gallery
    expect(
      resolveKeyboardShortcut({ key: 'F', ctrlKey: false, metaKey: false, shiftKey: true, altKey: true }).action
    ).toBe('open-filter-gallery');
  });

  it('supports Soft-Mask Select Engine, Selection Algebra, Modify, Color Range, Focus Area, Subject/Sky, Transform & 3-Stage Matting', () => {
    const w = 32;
    const h = 32;
    const maskA = createSoftMask(w, h, 0);
    const maskB = createSoftMask(w, h, 0);
    for (let y = 8; y < 24; y++) {
      for (let x = 8; x < 24; x++) maskA.alpha[y * w + x] = 1;
    }
    for (let y = 14; y < 28; y++) {
      for (let x = 14; x < 28; x++) maskB.alpha[y * w + x] = 1;
    }

    // Selection Algebra
    const added = combineSoftMasks(maskA, maskB, 'add');
    expect(added.alpha[9 * w + 9]).toBe(1);
    expect(added.alpha[26 * w + 26]).toBe(1);
    const sub = combineSoftMasks(maskA, maskB, 'subtract');
    expect(sub.alpha[10 * w + 10]).toBe(1);
    expect(sub.alpha[18 * w + 18]).toBe(0);
    const inter = combineSoftMasks(maskA, maskB, 'intersect');
    expect(inter.alpha[10 * w + 10]).toBe(0);
    expect(inter.alpha[18 * w + 18]).toBe(1);
    const inv = invertSoftMask(maskA);
    expect(inv.alpha[0]).toBe(1);
    expect(inv.alpha[12 * w + 12]).toBe(0);

    // Resolution-independent resampling + uint8 round-trip
    const up = resampleSoftMask(maskA, 64, 64);
    expect(up.width).toBe(64);
    expect(up.alpha).toHaveLength(64 * 64);
    const u8 = toUint8Alpha(maskA);
    expect(u8[12 * w + 12]).toBe(255);
    expect(u8[0]).toBe(0);

    // Edge-clamped Feather preserves full-canvas borders at 1.0 (never darkens)
    const full = createSoftMask(w, h, 1);
    const featheredFull = modifyFeather(full, 5);
    expect(featheredFull.alpha[0]).toBeCloseTo(1, 3);
    const expanded = modifyExpandContract(maskA, 2);
    expect(expanded.alpha[6 * w + 12]).toBe(1);
    const contracted = modifyExpandContract(maskA, -2);
    expect(contracted.alpha[8 * w + 12]).toBe(0);
    const border = modifyBorder(maskA, 4);
    expect(border.alpha[8 * w + 12]).toBeGreaterThan(0.5);
    expect(border.alpha[16 * w + 16]).toBe(0);
    const smoothed = modifySmooth(maskA, 2);
    expect(smoothed.alpha).toHaveLength(w * h);

    // Synthetic sky + sharp foreground subject image
    const rgba = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const idx = (y * w + x) * 4;
        const isSubject = x >= 11 && x <= 20 && y >= 10 && y <= 24;
        const isSky = y < 12;
        if (isSubject) {
          rgba[idx] = (x + y) % 2 === 0 ? 220 : 180;
          rgba[idx + 1] = 45;
          rgba[idx + 2] = 40;
        } else if (isSky) {
          rgba[idx] = 110;
          rgba[idx + 1] = 175;
          rgba[idx + 2] = 240;
        } else {
          rgba[idx] = 60;
          rgba[idx + 1] = 110;
          rgba[idx + 2] = 65;
        }
        rgba[idx + 3] = 255;
      }
    }

    // Color Range (Lab / HSV / RGB)
    const crBlue = computeColorRangeSoftMask(rgba, w, h, {
      preset: 'blues',
      colorSpace: 'lab',
      sampleRgb: [110, 175, 240],
      fuzziness: 40,
      range: 50,
    });
    expect(crBlue.alpha[2 * w + 2]).toBeGreaterThan(0.5);

    // Grow & Similar
    const seed = createSoftMask(w, h, 0);
    seed.alpha[2 * w + 2] = 1;
    const grown = computeGrowSelection(rgba, w, h, seed, 25, 'lab');
    expect(grown.alpha[4 * w + 20]).toBeGreaterThan(0.5);
    const similar = computeSimilarSelection(rgba, w, h, seed, 25, 'rgb');
    expect(similar.alpha[4 * w + 20]).toBeGreaterThan(0.5);

    // Focus Area + Subject + Sky segmentation
    const focus = computeFocusAreaMask(rgba, w, h, {
      inFocusRange: 65,
      sensitivity: 70,
      noiseCleanup: 1,
      softness: 1,
    });
    expect(focus.alpha).toHaveLength(w * h);
    const subject = computeSubjectSegmentationMask(rgba, w, h, 2);
    expect(subject.alpha[16 * w + 16]).toBeGreaterThan(subject.alpha[2 * w + 2]);
    const sky = computeSkySegmentationMask(rgba, w, h, 55);
    expect(sky.alpha[2 * w + 2]).toBeGreaterThan(sky.alpha[28 * w + 2]);

    // Transform Selection shifts alpha without altering source rgba
    const shifted = transformSelectionMask(maskA, {
      scaleX: 1,
      scaleY: 1,
      rotateDeg: 0,
      translateX: 0.2,
      translateY: 0,
      skewX: 0,
    });
    expect(shifted.alpha[16 * w + 24]).toBeGreaterThan(0.5);

    // 3-Stage Matting Pipeline (Trimap + Color-Line Alpha + Color Decontamination)
    const matRes = runAlphaMattingPipeline(rgba, maskA, {
      edgeRadius: 3,
      smooth: 1,
      shiftEdge: 0,
      contrast: 15,
      decontaminate: 70,
      feather: 1,
    });
    expect(matRes.trimap).toContain(1);
    expect(matRes.trimap).toContain(0);
    expect(matRes.trimap).toContain(0.5);
    expect(matRes.decontaminatedRgba).toHaveLength(w * h * 4);

    // Quick Mask paint stroke
    const painted = paintQuickMaskStroke(createSoftMask(w, h, 0), 0.5, 0.5, 0.2, 0.8, 1, 1);
    expect(painted.alpha[16 * w + 16]).toBe(1);
    expect(painted.alpha[0]).toBe(0);

    // Reselect shortcut Ctrl+Shift+D
    expect(
      resolveKeyboardShortcut({ key: 'D', ctrlKey: true, metaKey: false, shiftKey: true, altKey: false }).action
    ).toBe('reselect');
  });

  it('supports Scene Graph Layer Engine, Premultiplied Alpha + 16 Blend Modes, Group Isolation, Dirty Tiles, Fill Generator, Locks, COW Duplicate & Shortcuts', () => {
    const baseLayers = [
      {
        id: 'bg',
        name: 'Background',
        type: 'image' as const,
        visible: true,
        locked: false,
        opacity: 100,
        fillOpacity: 100,
        blendMode: 'source-over' as const,
      },
      {
        id: 'grp1',
        name: 'Hero Group',
        type: 'group' as const,
        visible: true,
        locked: false,
        opacity: 100,
        blendMode: 'source-over' as const,
        groupIsolation: 'normal' as const,
      },
      {
        id: 'child1',
        name: 'Card',
        type: 'shape' as const,
        parentId: 'grp1',
        visible: true,
        locked: false,
        opacity: 100,
        fillOpacity: 60,
        blendMode: 'multiply' as const,
        x: 0.25,
        y: 0.25,
        width: 0.2,
        height: 0.2,
        lockFlags: { pixels: true, position: false },
      },
    ];

    // 1. Hierarchical Scene Graph tree
    const tree = buildLayerTree(baseLayers);
    expect(tree).toHaveLength(2);
    expect(tree[1].groupIsolation).toBe('normal');
    expect(tree[1].children).toHaveLength(1);
    expect(flattenLayerTree(tree).map((n) => n.id)).toEqual(['bg', 'grp1', 'child1']);

    // 2. Premultiplied alpha round-trip + all 16 blend modes
    const rawA = new Uint8ClampedArray([200, 120, 60, 128, 40, 200, 250, 255]);
    const rawB = new Uint8ClampedArray([100, 180, 240, 200, 220, 80, 90, 255]);
    const pA = premultiplyRgba(rawA);
    const pB = premultiplyRgba(rawB);
    const rt = unpremultiplyRgba(pA);
    expect(Math.abs(rt[0] - 200)).toBeLessThanOrEqual(2);
    expect(rt[3]).toBe(128);
    for (const mode of CORE_BLEND_MODES) {
      const comp = compositeLayerPairPremul(pA, pB, { mode, opacity: 90, fill: 80 });
      expect(comp).toHaveLength(pA.length);
    }

    // Clipping mask restricts source alpha to base alpha
    const zeroBase = premultiplyRgba(new Uint8ClampedArray([0, 0, 0, 0]));
    const solidSrc = premultiplyRgba(new Uint8ClampedArray([255, 0, 0, 255]));
    const clipped = compositeLayerPairPremul(zeroBase, solidSrc, {
      mode: 'source-over',
      clippingMask: true,
    });
    expect(clipped[3]).toBe(0);

    // 3. Pass-Through vs Normal group isolation compositing
    const bufs = new Map<string, Uint8ClampedArray>();
    bufs.set('bg', new Uint8ClampedArray([240, 240, 240, 255, 100, 100, 100, 255, 50, 80, 120, 255, 10, 20, 30, 255]));
    bufs.set('child1', new Uint8ClampedArray([128, 64, 32, 200, 128, 64, 32, 200, 128, 64, 32, 200, 128, 64, 32, 200]));
    const outNormal = compositeSceneTree(tree, bufs, 2, 2);
    expect(outNormal).toHaveLength(16);
    const passTree = buildLayerTree(baseLayers.map((l) => (l.id === 'grp1' ? { ...l, groupIsolation: 'pass-through' as const } : l)));
    const outPass = compositeSceneTree(passTree, bufs, 2, 2);
    expect(outPass).toHaveLength(16);

    // 4. Dirty Rect & Tile Invalidation
    const movedLayers = baseLayers.map((l) => (l.id === 'child1' ? { ...l, x: 0.35 } : l));
    const report = computeInvalidatedTiles(baseLayers, movedLayers, 1024, 1024, 256);
    expect(report.changedLayerIds).toContain('child1');
    expect(report.invalidatedTiles.length).toBeGreaterThan(0);
    expect(report.invalidatedTiles.length).toBeLessThan(report.totalTiles);

    // 5. Procedural Fill Generator (Solid / Gradient / Pattern)
    expect(renderFillGeneratorRgba({ kind: 'solid', color: '#ff0000' }, 8, 8)[0]).toBe(255);
    expect(renderFillGeneratorRgba({ kind: 'gradient', angleDeg: 0, gradientStops: [{ offset: 0, color: '#000000' }, { offset: 1, color: '#ffffff' }] }, 8, 8)).toHaveLength(256);
    expect(renderFillGeneratorRgba({ kind: 'pattern', patternKind: 'checker', scale: 4, color: '#38bdf8' }, 8, 8)).toHaveLength(256);

    // 6. Arrange Z-order, Lock Guards, COW Duplicate & Mask from Transparency
    expect(arrangeLayerOrder(baseLayers, 'bg', 'front').map((l) => l.id)[2]).toBe('bg');
    expect(arrangeLayerOrder(baseLayers, 'child1', 'back').map((l) => l.id)[0]).toBe('child1');
    expect(canEditLayer(baseLayers[2], 'paint')).toBe(false);
    expect(canEditLayer(baseLayers[2], 'transform')).toBe(true);
    let seq = 0;
    const dup = duplicateLayerNodeCow(baseLayers, 'grp1', (p) => `${p}_${++seq}`);
    expect(dup.layers.length).toBe(5);
    const alphaMask = extractMaskFromTransparencyRgba(new Uint8ClampedArray([255, 0, 0, 123]), 1, 1);
    expect(alphaMask[0]).toBe(123);
    expect(alphaMask[3]).toBe(255);

    // 7. Stamp Visible & Arrange shortcuts
    expect(resolveKeyboardShortcut({ key: 'E', ctrlKey: true, metaKey: false, shiftKey: true, altKey: true }).action).toBe('stamp-visible');
    expect(resolveKeyboardShortcut({ key: ']', ctrlKey: true, metaKey: false, shiftKey: false, altKey: false }).action).toBe('arrange-forward');
    expect(resolveKeyboardShortcut({ key: '[', ctrlKey: true, metaKey: false, shiftKey: false, altKey: false }).action).toBe('arrange-backward');
  });

  it('supports universal draggable dialogs with left-mouse hold, double-click reset, and UniversalFileDialog open flow', async () => {
    expect(
      resolveKeyboardShortcut({ key: 'o', ctrlKey: true, metaKey: false, shiftKey: false, altKey: false }).action
    ).toBe('open-file');

    render(
      <EditorProvider>
        <UniversalFileDialog />
        <UniversalDialogManager />
      </EditorProvider>
    );

    openUniversalOpenDialog('document');
    const dialog = await screen.findByTestId('universal-file-dialog');
    expect(dialog).toBeTruthy();
    expect(screen.getByText('Open from Device')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Projects (.pmd)' })).toBeTruthy();

    const header = dialog.querySelector('[data-dialog-drag-handle="true"]') as HTMLElement;
    expect(header).toBeTruthy();

    // Drag with left mouse button
    fireEvent.mouseDown(header, { button: 0, clientX: 200, clientY: 120 });
    fireEvent.mouseMove(window, { button: 0, clientX: 320, clientY: 200 });
    fireEvent.mouseUp(window, { button: 0, clientX: 320, clientY: 200 });

    expect(dialog.style.transform).toContain('translate3d(');
    expect(dialog.classList.contains('pm-dialog-dragged')).toBe(true);

    // Double-click header resets back to center
    fireEvent.doubleClick(header);
    expect(dialog.style.transform).toBe('');
    expect(dialog.classList.contains('pm-dialog-dragged')).toBe(false);

    // ESC closes dialog cleanly
    fireEvent.keyDown(window, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByTestId('universal-file-dialog')).toBeNull());
  });

  it('opens images as a locked Background layer that cannot be moved on canvas until unlocked', async () => {
    cleanup();
    const BgHarness: React.FC = () => {
      const { activeDoc, openCapturedPhoto, updateLayerProps, toggleLayerLock } = useEditor();
      const base = activeDoc?.layers[0];
      return (
        <div>
          <button
            type="button"
            onClick={() =>
              void openCapturedPhoto(
                'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
                100,
                100,
                'test-photo.png'
              )
            }
          >
            Open BG Photo
          </button>
          <button
            type="button"
            onClick={() => base && updateLayerProps(base.id, { x: 0.4, y: 0.3 })}
          >
            Try Move BG
          </button>
          <button
            type="button"
            onClick={() => base && toggleLayerLock(base.id)}
          >
            Toggle BG Lock
          </button>
          <span data-testid="bg-name">{base?.name ?? ''}</span>
          <span data-testid="bg-locked">{String(Boolean(base?.locked))}</span>
          <span data-testid="bg-pos-lock">{String(Boolean(base?.lockFlags?.position))}</span>
          <span data-testid="bg-pos">{`${base?.x ?? 0},${base?.y ?? 0}`}</span>
        </div>
      );
    };

    render(
      <EditorProvider>
        <BgHarness />
      </EditorProvider>
    );

    fireEvent.click(screen.getByRole('button', { name: 'Open BG Photo' }));
    await waitFor(() => expect(screen.getByTestId('bg-name').textContent).toBe('Background'));
    expect(screen.getByTestId('bg-locked').textContent).toBe('true');
    expect(screen.getByTestId('bg-pos-lock').textContent).toBe('true');

    // Attempt to move while locked -> stays at 0,0
    fireEvent.click(screen.getByRole('button', { name: 'Try Move BG' }));
    expect(screen.getByTestId('bg-pos').textContent).toBe('0,0');

    // Unlock -> now moves freely
    fireEvent.click(screen.getByRole('button', { name: 'Toggle BG Lock' }));
    await waitFor(() => expect(screen.getByTestId('bg-locked').textContent).toBe('false'));
    expect(screen.getByTestId('bg-pos-lock').textContent).toBe('false');
    fireEvent.click(screen.getByRole('button', { name: 'Try Move BG' }));
    await waitFor(() => expect(screen.getByTestId('bg-pos').textContent).toBe('0.4,0.3'));
  });

  it('moves active selections (rect, ellipse, lasso, and masked wand) accurately while clamping to canvas bounds', () => {
    expect(isSelectionTool('marquee')).toBe(true);
    expect(isSelectionTool('elliptical-marquee')).toBe(true);
    expect(isSelectionTool('lasso')).toBe(true);
    expect(isSelectionTool('polygonal-lasso')).toBe(true);
    expect(isSelectionTool('magnetic-lasso')).toBe(true);
    expect(isSelectionTool('quick-selection')).toBe(true);
    expect(isSelectionTool('object-select')).toBe(true);
    expect(isSelectionTool('magic-wand')).toBe(true);
    expect(isSelectionTool('move')).toBe(false);
    expect(isSelectionTool('brush')).toBe(false);

    // 1. Rectangular selection moves and clamps within [0, 1 - width/height]
    const rectSel = translateSelectionRect(
      { x: 0.2, y: 0.2, width: 0.3, height: 0.25, shape: 'rect' },
      0.7,
      -0.5
    );
    expect(rectSel.x).toBeCloseTo(0.7, 5);
    expect(rectSel.y).toBeCloseTo(0, 5);
    expect(rectSel.width).toBeCloseTo(0.3, 5);
    expect(rectSel.height).toBeCloseTo(0.25, 5);

    // 2. Lasso polygon shifts all vertices by exact clamped delta
    const lassoSel = translateSelectionRect(
      {
        x: 0.1,
        y: 0.1,
        width: 0.2,
        height: 0.2,
        shape: 'lasso',
        points: [
          { x: 0.1, y: 0.1 },
          { x: 0.3, y: 0.1 },
          { x: 0.2, y: 0.3 },
        ],
      },
      0.25,
      0.15
    );
    expect(lassoSel.x).toBeCloseTo(0.35, 5);
    expect(lassoSel.y).toBeCloseTo(0.25, 5);
    expect(lassoSel.points?.[0].x).toBeCloseTo(0.35, 5);
    expect(lassoSel.points?.[0].y).toBeCloseTo(0.25, 5);
    expect(lassoSel.points?.[2].x).toBeCloseTo(0.45, 5);
    expect(lassoSel.points?.[2].y).toBeCloseTo(0.45, 5);
    expect(isPointInSelection(0.45, 0.35, lassoSel)).toBe(true);
    expect(isPointInSelection(0.2, 0.2, lassoSel)).toBe(false);

    // 3. Masked wand selection preserves mask alignment via maskOffsetX/maskOffsetY
    const mask = new Uint8Array(100);
    // Mark a 2x2 block at (2..3, 2..3)
    mask[2 * 10 + 2] = 1;
    mask[2 * 10 + 3] = 1;
    mask[3 * 10 + 2] = 1;
    mask[3 * 10 + 3] = 1;
    const wandSel = {
      x: 0.2,
      y: 0.2,
      width: 0.2,
      height: 0.2,
      shape: 'wand' as const,
      wandMask: { width: 10, height: 10, mask },
    };
    expect(isPointInSelection(0.25, 0.25, wandSel)).toBe(true);
    const movedWand = translateSelectionRect(wandSel, 0.3, 0.4);
    expect(movedWand.maskOffsetX).toBeCloseTo(0.3, 5);
    expect(movedWand.maskOffsetY).toBeCloseTo(0.4, 5);
    expect(isPointInSelection(0.25, 0.25, movedWand)).toBe(false);
    expect(isPointInSelection(0.55, 0.65, movedWand)).toBe(true);
  });
});
