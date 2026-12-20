import { describe, expect, it } from 'vitest';
import { BUILTIN_PRESETS, PRESET_CATEGORIES } from '../presets/library';
import {
  DEFAULT_HSL_MIXER,
  DEFAULT_PARAMETERS,
  DEFAULT_TONE_CURVE,
  DEFAULT_TRANSFORM,
  applyPixelPipeline,
  combineParameters,
  evaluateToneCurveLut,
  interpolateParameters,
  sampleLocalMaskWeight,
} from '../preset-engine/engine';
import {
  applyPixelPipelineAsync,
  applyLiquifyWarpAsync,
  applyOutputSharpenAsync,
  computeSelectAndMaskAsync,
  enhanceResolutionAsync,
  eraseBackgroundStrokeAsync,
  removeBackgroundAsync,
  removeObjectInpaintAsync,
  replaceSkyAsync,
  synthesizeColorReplacementAsync,
  synthesizeHealingAsync,
  synthesizeMixerBrushAsync,
} from '../preset-engine/workerClient';
import { canUseFastWebGLPath, canUseMultiPassWebGLPath } from '../preset-engine/webglEngine';
import { supersedeWorkerScope } from '../preset-engine/workerClient';
import { TiledImagePyramid, computeVisibleTileWindow, selectOptimalLod } from '../layers/tiledPyramid';
import {
  BLOB_TOKEN_PREFIX,
  dehydrateDocumentWithOpfs,
  hashDataUrlContent,
  hydrateDocumentFromOpfs,
} from '../services/opfsStorage';
import {
  applyIccColorProfileToPixels,
  cmykFogra39ToSrgbPreview,
  decodeRadianceHdrBuffer,
  encodeDocumentToPsd,
  encodeRgbaToRadianceHdr,
  isHdrFilename,
  parsePsdToDocument,
  rgbToCmykFogra39,
} from '../services/proFormats';
import {
  applyCmykSwopProof,
  applyFloatLinearGradingBuffer,
  applyProPhotoRgbProof,
  rgbToCmykSwopV2,
} from '../services/colorManagement';
import { estimateTilePyramidGeometry, VirtualTilePyramid } from '../services/tileCanvasEngine';
import { exportDocumentToDxf, parseDxfEntities } from '../services/vectorCad';
import { demosaicBayerRawPreview, parseRawContainerMetadata } from '../services/rawDecoder';
import {
  applySmartFiltersBuffer,
  blendRgbaBuffersWithBlendIf,
  PHOTOSHOP_BLEND_MODES,
  toCanvas2dBlendMode,
} from '../services/blendEngine';
import {
  applyFaceAwareLiquifyBuffer,
  applyMeshWarpBuffer,
  applyPuppetWarpBuffer,
  contentAwareScaleBuffer,
  createDefaultMeshWarpGrid,
  isMeshWarpIdentity,
  reconstructLiquifyBuffer,
} from '../services/warpEngine';
import {
  detectUniversalRuntime,
  estimateDocumentFootprintMb,
  readStylusPointerTelemetry,
} from '../services/universalFileSystem';
import { BRAND_EMBLEM_URL, clearDecodedImageCache } from '../services/samplePhotos';
import { shouldRegisterServiceWorker } from '../hooks/usePWA';
import { exportPresetToCubeLut, parseCubeLutToPreset } from '../presets/cubeLut';
import {
  analyzeImageMetrics,
  analyzeResolutionLocally,
  computeAutoCropSuggestions,
  computeAutoEnhance,
  extractImageMetadata,
  recommendPresetsOffline,
} from '../preset-engine/analyzer';
import {
  DEFAULT_PROJECT_EXTENSION,
  encodeVectorPrintPdf,
  formatExportFilename,
  isPmdProjectFilename,
  parsePmasterProject,
  parsePmdProject,
  parsePresetPackage,
  sanitizeLayerExportFilename,
  serializePmasterProject,
  serializePmdProject,
  serializePresetPackage,
} from '../export/exporter';
import { LayerItem, PhotoDocument } from '../types/editor';
import { resolveKeyboardShortcut } from '../components/GlobalShortcuts';
import { filterShortcuts } from '../components/ShortcutsModal';
import {
  applyAntiAliasedFloodFillRgba,
  computeColorRangeMaskBuffer,
  computeFloodFillRegion,
  computeSelectAndMaskBuffer,
  computeWaveformAndParade,
  enhanceResolutionBuffer,
  eraseBackgroundStrokeBuffer,
  isPointInSelection,
  mapDisplayNormToDocNorm,
  measureLayerBoundingBox,
  rasterizeBezierSelectionMask,
  removeBackgroundBuffer,
  removeObjectInpaintBuffer,
  replaceSkyBuffer,
  RESOLUTION_ENHANCE_PRESETS,
  resolveTargetResolutionDimensions,
  rgbToHsbCmyk,
  solveHomographyMatrix,
  synthesizeColorReplacementBuffer,
  synthesizeHealingLayerBuffer,
  synthesizeMixerBrushBuffer,
  synthesizeRetouchLayerBuffer,
  synthesizeSharpenLayerBuffer,
  synthesizeSmudgeLayerBuffer,
  warpPerspectiveBuffer,
} from '../services/pixelTools';
import {
  computePrintLayoutCells,
  DEFAULT_PRINT_SETTINGS,
  evaluatePrintQuality,
  inchesToMm,
  mmToInches,
  PRINT_PAPER_PRESETS,
  resolvePrintSheetDimensions,
} from '../services/printEngine';
import {
  BUILTIN_BATCH_RECIPES,
  buildBatchDocument,
  computeBatchCropRect,
  deleteCustomBatchRecipe,
  formatBatchFilename,
  loadSavedBatchRecipes,
  mergeBatchAdjustments,
  resolveActionMacroForBatch,
  resolveBatchTargetSize,
  saveCustomBatchRecipe,
} from '../services/batchProcessor';
import { extractExifFromJpegBytes, formatExifSummary, injectExifIntoJpegBytes } from '../services/exif';
import { summarizeHistoryEntry } from '../panels/HistoryPanel';
import { computeRgbHistogram } from '../components/RgbHistogram';
import {
  clampBlankBackingDimensions,
  convertLengthUnit,
  MAX_DOCUMENT_DIM,
  pixelsToUnit,
  UNIVERSAL_DOCUMENT_PRESETS,
  unitToPixels,
} from '../services/documentUnits';
import {
  computePrecisionSnap,
  DEFAULT_SNAP_MODES,
  projectPointOntoSegment,
  segmentIntersection,
} from '../services/snapEngine';
import { autoBlendLayerStack, computeLayerPixelStats } from '../layers/autoBlend';
import { collectLayerSubtreeIds } from '../layers/compositor';
import { resolveThemeMode } from '../services/theme';
import { buildResetAllDocument } from '../state/documentOps';
import {
  buildCapturedPhotoFilename,
  computeCameraCaptureDimensions,
} from '../components/CameraCaptureModal';
import {
  analyzeLowLightNoiseProfile,
  computeExifLensCorrection,
} from '../services/lensCorrection';
import {
  canGlobalRedo,
  canGlobalUndo,
  captureDocumentSnapshot,
  createInitialGlobalHistoryState,
  EditorSettingsSnapshot,
  jumpToGlobalHistoryIndex,
  pushGlobalHistoryEntry,
  stepGlobalHistory,
} from '../state/historyManager';
import {
  applyDodgeBurnStrokeBuffer,
  applyLiquifyWarpBuffer,
  BUILTIN_ACTION_MACROS,
  combineSelections,
  combineVectorPathsBoolean,
  computeAlignedLayerPositions,
  computeCanvasAnchorOffset,
  computeSmartSnapGuides,
  invertSelectionMask,
  modifySelectionBounds,
} from '../services/photoshopOps';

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

describe('.pmd Project & Custom Preset Serialization', () => {
  it('uses .pmd as default extension and accepts both .pmd and legacy .pmaster files', () => {
    expect(DEFAULT_PROJECT_EXTENSION).toBe('.pmd');
    expect(isPmdProjectFilename('portrait.pmd')).toBe(true);
    expect(isPmdProjectFilename('PORTRAIT.PMD')).toBe(true);
    expect(isPmdProjectFilename('legacy.pmaster')).toBe(true);
    expect(isPmdProjectFilename('photo.jpg')).toBe(false);
    expect(parsePmdProject).toBe(parsePmasterProject);
    expect(serializePmdProject).toBe(serializePmasterProject);
  });

  it('saves and reopens a .pmd project preserving layers, preset, and original image', () => {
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

describe('System Theme Toggle & Gallery Camera Capture', () => {
  it('resolves Light, Dark, and System theme modes using OS color-scheme preference', () => {
    expect(resolveThemeMode('light', true)).toBe('light');
    expect(resolveThemeMode('dark', false)).toBe('dark');
    expect(resolveThemeMode('system', true)).toBe('dark');
    expect(resolveThemeMode('system', false)).toBe('light');
  });

  it('generates timestamped JPEG capture filenames and scales video frames while preserving aspect ratio', () => {
    const fname = buildCapturedPhotoFilename(new Date(2026, 11, 7, 9, 5, 4));
    expect(fname).toBe('camera-20261207-090504.jpg');

    expect(computeCameraCaptureDimensions(1920, 1080, 2200)).toEqual({
      width: 1920,
      height: 1080,
    });

    const scaled = computeCameraCaptureDimensions(3840, 2160, 2200);
    expect(scaled.width).toBe(2200);
    expect(scaled.height).toBe(1238);
  });
});

describe('Reset All Adjustments (Preserving History) & Batch Pattern Renaming', () => {
  it('reverts preset, manual adjustments, and crop to original while preserving full session history', () => {
    const editedDoc: PhotoDocument = {
      id: 'doc-reset-test',
      name: 'portrait.jpg',
      originalDataUrl: 'data:image/png;base64,iVBORw0KGgo=',
      width: 960,
      height: 1280,
      activePresetId: 'cinema-teal-orange',
      presetIntensity: 78,
      manualAdjustments: { exposure: 16, contrast: 22, saturation: -12 },
      layers: [
        {
          id: 'l-1',
          name: 'Original Photo',
          type: 'image',
          visible: true,
          locked: false,
          opacity: 100,
          blendMode: 'source-over',
        },
      ],
      selectedLayerId: 'l-1',
      crop: { x: 0.1, y: 0.1, width: 0.8, height: 0.8 },
      history: [
        {
          id: 'h-0',
          label: 'Open Original',
          timestamp: 1000,
          presetId: null,
          presetIntensity: 100,
          manualAdjustments: {},
          layers: [],
          crop: null,
        },
        {
          id: 'h-1',
          label: 'Apply Teal & Orange',
          timestamp: 2000,
          presetId: 'cinema-teal-orange',
          presetIntensity: 78,
          manualAdjustments: { exposure: 16, contrast: 22, saturation: -12 },
          layers: [],
          crop: { x: 0.1, y: 0.1, width: 0.8, height: 0.8 },
        },
      ],
      historyIndex: 1,
      createdAt: 1000,
      updatedAt: 2000,
    };

    const resetDoc = buildResetAllDocument(editedDoc, 3000);
    expect(resetDoc.activePresetId).toBeNull();
    expect(resetDoc.presetIntensity).toBe(100);
    expect(resetDoc.manualAdjustments).toEqual({});
    expect(resetDoc.crop).toBeNull();
    // Prior history entries remain intact and Reset step is appended
    expect(resetDoc.history).toHaveLength(3);
    expect(resetDoc.history[0].label).toBe('Open Original');
    expect(resetDoc.history[1].label).toBe('Apply Teal & Orange');
    expect(resetDoc.history[2].label).toBe('Reset All Adjustments');
    expect(resetDoc.historyIndex).toBe(2);
  });

  it('renames batch files using IMG_DATE_INDEX, custom prefixes, and preset tokens', () => {
    const imgDateRes = formatBatchFilename({
      originalName: 'North Window Portrait.jpg',
      queueIndex: 0,
      exportFormat: 'jpeg',
      renameConfig: {
        enabled: true,
        pattern: 'IMG_DATE_INDEX',
        customPrefix: '',
        startIndex: 1,
        zeroPad: 3,
      },
      exifDate: '2026-11-18 10:24',
    });
    expect(imgDateRes.filename).toBe('IMG_20261118_001.jpg');

    const customPrefixRes = formatBatchFilename({
      originalName: 'Alpine Golden Lake.jpg',
      queueIndex: 4,
      exportFormat: 'png',
      renameConfig: {
        enabled: true,
        pattern: '{PREFIX}_{NAME}_{INDEX}',
        customPrefix: 'SWISS TRIP',
        startIndex: 10,
        zeroPad: 4,
      },
      presetName: 'Teal & Orange',
    });
    expect(customPrefixRes.filename).toBe('SWISS-TRIP_Alpine-Golden-Lake_0014.png');

    const presetTokenRes = formatBatchFilename({
      originalName: 'Morning Espresso.jpg',
      queueIndex: 1,
      exportFormat: 'webp',
      renameConfig: {
        enabled: true,
        pattern: '{NAME}_{PRESET}_{INDEX}',
        customPrefix: 'CAFE',
        startIndex: 1,
        zeroPad: 2,
      },
      presetName: 'Warm Mocha',
    });
    expect(presetTokenRes.filename).toBe('CAFE_Morning-Espresso_warm-mocha_02.webp');
  });
});

describe('AI-Powered Edge-Preserving Denoise & EXIF Lens Correction', () => {
  it('reduces dark low-light sensor noise while preserving sharp structural edge contrast', () => {
    const w = 24;
    const h = 24;
    const src = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        if (x < 12) {
          // Dark noisy low-light region with alternating chroma/luma speckles
          const sign = (x + y) % 2 === 0 ? 1 : -1;
          src[i] = 36 + sign * 22;
          src[i + 1] = 32 - sign * 14;
          src[i + 2] = 44 + sign * 24;
        } else {
          // Crisp high-contrast edge region
          src[i] = 224;
          src[i + 1] = 224;
          src[i + 2] = 224;
        }
        src[i + 3] = 255;
      }
    }

    const noiseProfile = analyzeLowLightNoiseProfile(src, w, h, 'ISO 1600');
    expect(noiseProfile.lightingLabel).toBe('Low-Light / High-ISO Scene');
    expect(noiseProfile.suggestedDenoise).toBeGreaterThan(25);

    const out = applyPixelPipeline(src, w, h, {
      ...DEFAULT_PARAMETERS,
      denoise: 80,
    });

    const measureDarkNoise = (buf: Uint8ClampedArray) => {
      let sum = 0;
      let count = 0;
      for (let y = 4; y < 20; y++) {
        for (let x = 2; x < 9; x++) {
          const i1 = (y * w + x) * 4;
          const i2 = (y * w + x + 1) * 4;
          sum += Math.abs(buf[i1] - buf[i2]) + Math.abs(buf[i1 + 2] - buf[i2 + 2]);
          count++;
        }
      }
      return sum / count;
    };

    expect(measureDarkNoise(out)).toBeLessThan(measureDarkNoise(src) * 0.45);

    // Sharp edge across x=10 -> x=13 remains intact with strong luminance step
    const darkEdgeL = out[(12 * w + 10) * 4];
    const brightEdgeL = out[(12 * w + 13) * 4];
    expect(brightEdgeL - darkEdgeL).toBeGreaterThan(150);
  });

  it('derives optical distortion, CA, and vignette recovery parameters from EXIF camera metadata', () => {
    const wideFast = computeExifLensCorrection({
      cameraMakeModel: 'Leica Q3',
      lens: 'Summilux 28mm f/1.7',
      focalLength: '28mm',
      aperture: 'f/1.8',
    });
    expect(wideFast.enabled).toBe(true);
    expect(wideFast.distortion).toBeGreaterThan(8);
    expect(wideFast.chromaticAberration).toBeGreaterThan(45);
    expect(wideFast.vignetteCorrection).toBeGreaterThan(50);

    const teleStoppedDown = computeExifLensCorrection({
      cameraMakeModel: 'Sony A7R V',
      lens: 'FE 85mm f/1.4 GM',
      focalLength: '85mm',
      aperture: 'f/8.0',
    });
    expect(teleStoppedDown.distortion).toBeLessThan(0);
    expect(teleStoppedDown.vignetteCorrection).toBeLessThan(wideFast.vignetteCorrection);
    expect(teleStoppedDown.chromaticAberration).toBeLessThan(wideFast.chromaticAberration);
  });

  it('recovers dark corners and suppresses edge chromatic aberration fringes in the pixel pipeline', () => {
    const w = 32;
    const h = 32;
    const src = makeSyntheticBuffer(w, h, [110, 110, 110, 255]);
    // Put a high-contrast outer edge at corner/periphery (x=29, y=16) with strong purple CA halo
    for (let y = 10; y < 22; y++) {
      for (let x = 29; x < 32; x++) {
        const i = (y * w + x) * 4;
        src[i] = 230;
        src[i + 1] = 230;
        src[i + 2] = 230;
      }
      // Fringe column right along boundary (x=28)
      const fIdx = (y * w + 28) * 4;
      src[fIdx] = 220;
      src[fIdx + 1] = 110;
      src[fIdx + 2] = 225;
    }

    const corrected = applyPixelPipeline(src, w, h, {
      ...DEFAULT_PARAMETERS,
      lensCorrection: {
        enabled: true,
        distortion: 0,
        chromaticAberration: 95,
        vignetteCorrection: 85,
      },
    });

    // Dark/even top-left corner recovers higher luminance than center relative to source
    expect(corrected[0]).toBeGreaterThan(src[0] + 35);

    // Purple CA excursion at outer edge (x=28, y=16) is significantly reduced
    const fIdx = (16 * w + 28) * 4;
    const srcFringe = Math.abs(src[fIdx] - src[fIdx + 1]) + Math.abs(src[fIdx + 2] - src[fIdx + 1]);
    const outFringe =
      Math.abs(corrected[fIdx] - corrected[fIdx + 1]) +
      Math.abs(corrected[fIdx + 2] - corrected[fIdx + 1]);
    expect(outFringe).toBeLessThan(srcFringe * 0.65);
  });
});

describe('Pro Studio Upgrades: EXIF Parser, HSL, Tone Curve, Local Masks, 3D LUT & Transform Reset', () => {
  it('extracts camera EXIF metadata back from binary JPEG APP1 bytes (IFD0 & ExifIFD)', () => {
    const minimalJpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xd9]);
    const embedded = injectExifIntoJpegBytes(minimalJpeg, {
      cameraMakeModel: 'Fujifilm X-T5',
      captureDate: '2026-10-14 07:30',
      location: 'Dolomites, Italy',
      lens: 'XF 23mm f/1.4 R LM WR',
      focalLength: '23mm',
      aperture: 'f/2.8',
      shutterSpeed: '1/250s',
      iso: 'ISO 160',
    });

    const parsed = extractExifFromJpegBytes(embedded);
    expect(parsed).toBeDefined();
    expect(parsed?.cameraMakeModel).toBe('Fujifilm X-T5');
    expect(parsed?.captureDate).toBe('2026-10-14 07:30');
    expect(parsed?.location).toBe('Dolomites, Italy');
    expect(parsed?.lens).toBe('XF 23mm f/1.4 R LM WR');
    expect(parsed?.focalLength).toBe('23mm');
    expect(parsed?.aperture).toBe('f/2.8');
    expect(parsed?.iso).toBe('ISO 160');

    // Non-JPEG data cleanly returns undefined
    expect(extractExifFromJpegBytes(new Uint8Array([0x89, 0x50, 0x4e, 0x47]))).toBeUndefined();
  });

  it('selectively adjusts target HSL bands without shifting unaffected neutral or blue pixels', () => {
    const w = 4;
    const h = 1;
    const src = new Uint8ClampedArray([
      40, 200, 60, 255,   // pixel 0: saturated Green
      50, 90, 220, 255,   // pixel 1: saturated Blue
      128, 128, 128, 255, // pixel 2: neutral gray
      200, 50, 50, 255,   // pixel 3: saturated Red
    ]);

    const params = {
      ...DEFAULT_PARAMETERS,
      hsl: {
        ...DEFAULT_HSL_MIXER,
        greens: { hue: 0, saturation: -80, luminance: -20 },
      },
    };
    const out = applyPixelPipeline(src, w, h, params);

    // Green pixel is strongly desaturated
    const greenSpreadBefore = src[1] - src[0];
    const greenSpreadAfter = out[1] - out[0];
    expect(greenSpreadAfter).toBeLessThan(greenSpreadBefore * 0.45);

    // Blue pixel and neutral gray stay faithful
    expect(out[6]).toBeCloseTo(220, 0);
    expect(out[8]).toBe(128);
    expect(out[9]).toBe(128);
  });

  it('evaluates monotone spline Tone Curves and applies lift without ringing or inversion', () => {
    const lut = evaluateToneCurveLut([
      { x: 0, y: 0 },
      { x: 0.5, y: 0.72 },
      { x: 1, y: 1 },
    ]);
    expect(lut[0]).toBeCloseTo(0, 1);
    expect(lut[128]).toBeGreaterThan(175);
    expect(lut[255]).toBeCloseTo(255, 1);
    // Monotone non-decreasing across entire 0..255 domain
    for (let i = 1; i < 256; i++) {
      expect(lut[i]).toBeGreaterThanOrEqual(lut[i - 1] - 0.01);
    }

    const midGray = makeSyntheticBuffer(8, 8, [128, 128, 128, 255]);
    const lifted = applyPixelPipeline(midGray, 8, 8, {
      ...DEFAULT_PARAMETERS,
      toneCurve: {
        ...DEFAULT_TONE_CURVE,
        rgb: [
          { x: 0, y: 0 },
          { x: 0.5, y: 0.72 },
          { x: 1, y: 1 },
        ],
      },
    });
    expect(lifted[0]).toBeGreaterThan(170);
  });

  it('applies radial and linear Local Adjustment Masks spatially within feathered falloffs', () => {
    const radialMask = {
      id: 'mask-r',
      name: 'Radial Lift',
      kind: 'radial' as const,
      enabled: true,
      x: 0.5,
      y: 0.5,
      radiusX: 0.28,
      radiusY: 0.28,
      feather: 60,
      invert: false,
      exposure: 35,
      temperature: 0,
      contrast: 0,
      clarity: 0,
      saturation: 0,
    };

    expect(sampleLocalMaskWeight(radialMask, 0.5, 0.5)).toBeCloseTo(1, 3);
    expect(sampleLocalMaskWeight(radialMask, 0.02, 0.02)).toBe(0);
    expect(sampleLocalMaskWeight({ ...radialMask, invert: true }, 0.02, 0.02)).toBeCloseTo(1, 3);

    const w = 21;
    const h = 21;
    const src = makeSyntheticBuffer(w, h, [100, 100, 100, 255]);
    const out = applyPixelPipeline(src, w, h, {
      ...DEFAULT_PARAMETERS,
      localMasks: [radialMask],
    });
    const centerIdx = (10 * w + 10) * 4;
    const cornerIdx = 0;
    expect(out[centerIdx]).toBeGreaterThan(src[centerIdx] + 45);
    expect(out[cornerIdx]).toBe(100);
  });

  it('exports and re-imports 3D .cube LUTs and processes buffers via trilinear interpolation', async () => {
    const warmPresetParams = {
      ...DEFAULT_PARAMETERS,
      temperature: 28,
      contrast: 16,
    };
    const cubeText = exportPresetToCubeLut('Golden Test Look', warmPresetParams, 9);
    expect(cubeText).toContain('TITLE "Golden Test Look"');
    expect(cubeText).toContain('LUT_3D_SIZE 9');

    const parsedPreset = parseCubeLutToPreset(cubeText, 'fallback.cube');
    expect(parsedPreset.name).toBe('Golden Test Look');
    expect(parsedPreset.parameters.lut3d?.size).toBe(9);
    expect(parsedPreset.parameters.lut3d?.data).toHaveLength(9 * 9 * 9 * 3);

    const gray = makeSyntheticBuffer(8, 8, [128, 128, 128, 255]);
    const out = await applyPixelPipelineAsync(gray, 8, 8, {
      ...DEFAULT_PARAMETERS,
      lut3d: parsedPreset.parameters.lut3d ?? null,
    });
    // Warm LUT shifts Red > Blue
    expect(out[0]).toBeGreaterThan(out[2] + 8);
  });

  it('resets geometric transform parameters cleanly in buildResetAllDocument while preserving history', () => {
    const transformedDoc: PhotoDocument = {
      id: 'doc-tr',
      name: 'horizon.jpg',
      originalDataUrl: 'data:image/png;base64,iVBORw0KGgo=',
      width: 1200,
      height: 800,
      activePresetId: null,
      presetIntensity: 100,
      manualAdjustments: { exposure: 12 },
      layers: [],
      selectedLayerId: 'l-1',
      crop: null,
      transform: {
        rotation90: 90,
        straighten: 8.5,
        flipH: true,
        flipV: false,
        perspectiveV: -12,
        perspectiveH: 6,
      },
      history: [],
      historyIndex: 0,
      createdAt: 1000,
      updatedAt: 2000,
    };

    const reset = buildResetAllDocument(transformedDoc, 3000);
    expect(reset.transform).toEqual(DEFAULT_TRANSFORM);
    expect(reset.manualAdjustments).toEqual({});
    expect(reset.history).toHaveLength(1);
    expect(reset.history[0].label).toBe('Reset All Adjustments');
  });
});

describe('Workspace Rotate/Crop/Filter Shortcuts & Global Undo/Redo History Manager', () => {
  it('resolves direct workspace shortcuts for rotating, flipping, auto-crop, filters, and reset', () => {
    expect(
      resolveKeyboardShortcut({ key: 'R', ctrlKey: false, metaKey: false, shiftKey: true, altKey: false })
    ).toEqual({ handled: true, action: 'rotate-cw' });
    expect(
      resolveKeyboardShortcut({ key: 'L', ctrlKey: false, metaKey: false, shiftKey: true, altKey: false })
    ).toEqual({ handled: true, action: 'rotate-ccw' });
    expect(
      resolveKeyboardShortcut({ key: 'H', ctrlKey: false, metaKey: false, shiftKey: true, altKey: false })
    ).toEqual({ handled: true, action: 'flip-h' });
    expect(
      resolveKeyboardShortcut({ key: 'V', ctrlKey: false, metaKey: false, shiftKey: true, altKey: false })
    ).toEqual({ handled: true, action: 'flip-v' });
    expect(
      resolveKeyboardShortcut({ key: 'A', ctrlKey: false, metaKey: false, shiftKey: true, altKey: false })
    ).toEqual({ handled: true, action: 'auto-crop' });
    expect(
      resolveKeyboardShortcut({ key: 'X', ctrlKey: false, metaKey: false, shiftKey: true, altKey: false })
    ).toEqual({ handled: true, action: 'reset-crop-transform' });
    expect(
      resolveKeyboardShortcut({ key: 'a', ctrlKey: false, metaKey: false, shiftKey: false, altKey: false })
    ).toEqual({ handled: true, action: 'auto-enhance' });
    expect(
      resolveKeyboardShortcut({ key: 'f', ctrlKey: false, metaKey: false, shiftKey: false, altKey: false })
    ).toEqual({ handled: true, action: 'filter-next' });
    expect(
      resolveKeyboardShortcut({ key: 'F', ctrlKey: false, metaKey: false, shiftKey: true, altKey: false })
    ).toEqual({ handled: true, action: 'filter-prev' });
    expect(
      resolveKeyboardShortcut({ key: '2', ctrlKey: false, metaKey: false, shiftKey: false, altKey: false })
    ).toEqual({ handled: true, action: 'quick-filter', quickPresetIndex: 1 });
    expect(
      resolveKeyboardShortcut({ key: '0', ctrlKey: false, metaKey: false, shiftKey: false, altKey: false })
    ).toEqual({ handled: true, action: 'clear-filter' });

    expect(filterShortcuts('rotate').length).toBeGreaterThanOrEqual(2);
    expect(filterShortcuts('filter').length).toBeGreaterThanOrEqual(3);
  });

  it('tracks, steps back/forward, and jumps across both image and settings history entries', () => {
    const baseSettings: EditorSettingsSnapshot = {
      theme: 'dark',
      platformMode: 'auto',
      comparisonMode: 'none',
      cropAspectRatio: 'free',
      brushSize: 24,
      brushColor: '#f59e0b',
      brushOpacity: 85,
      toolTolerance: 32,
      showBottomFilmstrip: true,
      showLeftToolbar: true,
      rightPanelTab: 'presets',
      activeTool: 'move',
    };

    const doc: PhotoDocument = {
      id: 'doc-gh',
      name: 'studio.jpg',
      originalDataUrl: 'data:image/png;base64,iVBORw0KGgo=',
      width: 1200,
      height: 800,
      activePresetId: null,
      presetIntensity: 100,
      manualAdjustments: {},
      layers: [],
      selectedLayerId: 'l-1',
      crop: null,
      transform: { ...DEFAULT_TRANSFORM },
      history: [],
      historyIndex: 0,
      createdAt: 1000,
      updatedAt: 1000,
    };

    let state = createInitialGlobalHistoryState(baseSettings, doc);
    expect(canGlobalUndo(state)).toBe(false);
    expect(canGlobalRedo(state)).toBe(false);

    // Step 1: Image edit (Rotate +90)
    const rotatedDoc: PhotoDocument = {
      ...doc,
      transform: { ...DEFAULT_TRANSFORM, rotation90: 90 },
      historyIndex: 1,
    };
    state = pushGlobalHistoryEntry(state, {
      label: 'Rotate +90°',
      kind: 'image',
      documentSnapshot: captureDocumentSnapshot(rotatedDoc),
      settings: baseSettings,
    });

    // Step 2: Settings change (Theme -> light, Aspect -> 4:5)
    const lightSettings: EditorSettingsSnapshot = {
      ...baseSettings,
      theme: 'light',
      cropAspectRatio: '4:5',
    };
    state = pushGlobalHistoryEntry(state, {
      label: 'Settings: Light Mode',
      kind: 'settings',
      documentSnapshot: captureDocumentSnapshot(rotatedDoc),
      settings: lightSettings,
    });

    expect(state.entries).toHaveLength(3);
    expect(canGlobalUndo(state)).toBe(true);

    // Undo Settings step -> reverts theme back to dark, preserves rotation90=90
    const undo1 = stepGlobalHistory(state, 'undo');
    state = undo1.nextState;
    expect(undo1.steppedEntry?.label).toBe('Settings: Light Mode');
    expect(undo1.targetEntry?.settings.theme).toBe('dark');
    expect(undo1.targetEntry?.documentSnapshot?.transform.rotation90).toBe(90);
    expect(canGlobalRedo(state)).toBe(true);

    // Undo Image step -> reverts rotation90 back to 0
    const undo2 = stepGlobalHistory(state, 'undo');
    state = undo2.nextState;
    expect(undo2.steppedEntry?.label).toBe('Rotate +90°');
    expect(undo2.targetEntry?.documentSnapshot?.transform.rotation90).toBe(0);

    // Redo Image + Jump directly to Light Mode settings step
    const redo1 = stepGlobalHistory(state, 'redo');
    state = redo1.nextState;
    expect(redo1.targetEntry?.documentSnapshot?.transform.rotation90).toBe(90);

    const jumped = jumpToGlobalHistoryIndex(state, 2);
    expect(jumped.targetEntry?.settings.theme).toBe('light');
    expect(jumped.targetEntry?.settings.cropAspectRatio).toBe('4:5');
  });

  it('maps cropped and rotated display coordinates accurately back to document space', () => {
    const mappedCrop = mapDisplayNormToDocNorm(0.5, 0.5, { x: 0.2, y: 0.1, width: 0.4, height: 0.5 });
    expect(mappedCrop.x).toBeCloseTo(0.4, 4);
    expect(mappedCrop.y).toBeCloseTo(0.35, 4);

    // 90° clockwise rotation: display top-center (0.5, 0) comes from doc left-center (0, 0.5)
    const mappedRot = mapDisplayNormToDocNorm(0.5, 0, null, {
      ...DEFAULT_TRANSFORM,
      rotation90: 90,
    });
    expect(mappedRot.x).toBeCloseTo(0, 3);
    expect(mappedRot.y).toBeCloseTo(0.5, 3);

    // Horizontal flip: display x=0.2 maps to doc x=0.8
    const mappedFlip = mapDisplayNormToDocNorm(0.2, 0.4, null, {
      ...DEFAULT_TRANSFORM,
      flipH: true,
    });
    expect(mappedFlip.x).toBeCloseTo(0.8, 4);
    expect(mappedFlip.y).toBeCloseTo(0.4, 4);
  });

  it('supports contiguous and global color-range flood selection plus lasso/wand hit-testing', () => {
    // 6x2 buffer: two disconnected red regions separated by blue middle columns
    const w = 6;
    const h = 2;
    const buf = makeSyntheticBuffer(w, h, [220, 40, 40, 255]);
    for (let y = 0; y < h; y++) {
      for (let x = 2; x <= 3; x++) {
        const idx = (y * w + x) * 4;
        buf[idx] = 20;
        buf[idx + 1] = 80;
        buf[idx + 2] = 230;
      }
    }

    const contiguousOnly = computeFloodFillRegion(buf, w, h, 0, 0, 20, true);
    expect(contiguousOnly.pixelCount).toBe(4); // only left 2x2 red block

    const globalRange = computeFloodFillRegion(buf, w, h, 0, 0, 20, false);
    expect(globalRange.pixelCount).toBe(8); // both left & right 2x2 red blocks

    // Lasso polygon hit test (triangle covering top-left corner area)
    const lassoSel = {
      x: 0.1,
      y: 0.1,
      width: 0.5,
      height: 0.5,
      shape: 'lasso' as const,
      points: [
        { x: 0.1, y: 0.1 },
        { x: 0.6, y: 0.1 },
        { x: 0.1, y: 0.6 },
      ],
    };
    expect(isPointInSelection(0.2, 0.2, lassoSel)).toBe(true);
    expect(isPointInSelection(0.55, 0.55, lassoSel)).toBe(false);

    // Magic Wand mask hit test
    const wandSel = {
      ...contiguousOnly.bounds,
      shape: 'wand' as const,
      wandMask: { width: w, height: h, mask: contiguousOnly.mask },
    };
    expect(isPointInSelection(0.1, 0.5, wandSel)).toBe(true);
    expect(isPointInSelection(0.5, 0.5, wandSel)).toBe(false);
  });

  it('synthesizes real outer-ring healing textures and surface-preserving bilateral retouching', () => {
    const w = 40;
    const h = 40;
    // Uniform skin tone [210, 170, 145] with dark blemish [30, 20, 20] at center (20,20)
    const img = makeSyntheticBuffer(w, h, [210, 170, 145, 255]);
    for (let y = 18; y <= 22; y++) {
      for (let x = 18; x <= 22; x++) {
        const i = (y * w + x) * 4;
        img[i] = 30;
        img[i + 1] = 20;
        img[i + 2] = 20;
      }
    }

    const healed = synthesizeHealingLayerBuffer(img, w, h, [{ x: 0.5, y: 0.5 }], 12, 100);
    const centerIdx = (20 * w + 20) * 4;
    expect(healed[centerIdx + 3]).toBeGreaterThan(200);
    // Outer ring averages ~210 skin tone instead of keeping dark [30,20,20]
    expect(healed[centerIdx]).toBeGreaterThan(180);
    expect(healed[centerIdx + 1]).toBeGreaterThan(140);

    // Retouch bilateral softening smooths mild sensor/skin noise
    const noisy = makeSyntheticBuffer(w, h, [180, 150, 130, 255]);
    for (let y = 14; y < 26; y++) {
      for (let x = 14; x < 26; x++) {
        const i = (y * w + x) * 4;
        const delta = (x + y) % 2 === 0 ? 18 : -18;
        noisy[i] = 180 + delta;
        noisy[i + 1] = 150 + delta;
        noisy[i + 2] = 130 + delta;
      }
    }
    const retouched = synthesizeRetouchLayerBuffer(noisy, w, h, [{ x: 0.5, y: 0.5 }], 18, 90);
    const pEven = (20 * w + 20) * 4;
    const pOdd = (20 * w + 21) * 4;
    // Variance between adjacent noisy pixels is significantly reduced
    expect(Math.abs(retouched[pEven] - retouched[pOdd])).toBeLessThan(12);
    expect(retouched[pEven + 3]).toBeGreaterThan(150);

    // Enter & Arrow key tool shortcut resolution
    expect(
      resolveKeyboardShortcut({ key: 'Enter', ctrlKey: false, metaKey: false, shiftKey: false, altKey: false })
    ).toEqual({ handled: true, action: 'apply-crop' });
    expect(
      resolveKeyboardShortcut({ key: 'ArrowRight', ctrlKey: false, metaKey: false, shiftKey: true, altKey: false })
    ).toEqual({ handled: true, action: 'nudge-layer', nudgeDelta: { dx: 0.025, dy: 0 } });
  });
});

describe('Photoshop-Grade Engine: Anchors, Boolean Selections, Smart Snapping, Dodge/Burn, Liquify & Shortcuts', () => {
  it('computes 9-anchor canvas offsets and smart snap guides accurately', () => {
    expect(computeCanvasAnchorOffset(800, 600, 1200, 1000, 'tl')).toEqual({ dx: 0, dy: 0 });
    expect(computeCanvasAnchorOffset(800, 600, 1200, 1000, 'mc')).toEqual({ dx: 200, dy: 200 });
    expect(computeCanvasAnchorOffset(800, 600, 1200, 1000, 'br')).toEqual({ dx: 400, dy: 400 });

    const snap = computeSmartSnapGuides(
      { left: 0.494, top: 0.242, width: 0.2, height: 0.2 },
      [{ left: 0.1, top: 0.25, width: 0.2, height: 0.1 }],
      [{ id: 'g-1', axis: 'v', position: 0.5 }],
      0.015
    );
    expect(snap.x).toBeCloseTo(0.5, 4);
    expect(snap.y).toBeCloseTo(0.25, 4);
    expect(snap.activeGuides).toHaveLength(2);
  });

  it('inverts, expands/contracts, and performs boolean Add/Subtract/Intersect on selections', () => {
    const leftRect = { x: 0.1, y: 0.1, width: 0.4, height: 0.4, shape: 'rect' as const };
    const rightRect = { x: 0.3, y: 0.1, width: 0.4, height: 0.4, shape: 'rect' as const };

    const unionSel = combineSelections(leftRect, rightRect, 'add', 50, 50)!;
    expect(isPointInSelection(0.15, 0.2, unionSel)).toBe(true);
    expect(isPointInSelection(0.65, 0.2, unionSel)).toBe(true);

    const subSel = combineSelections(leftRect, rightRect, 'subtract', 50, 50)!;
    expect(isPointInSelection(0.15, 0.2, subSel)).toBe(true);
    expect(isPointInSelection(0.4, 0.2, subSel)).toBe(false);

    const interSel = combineSelections(leftRect, rightRect, 'intersect', 50, 50)!;
    expect(isPointInSelection(0.4, 0.2, interSel)).toBe(true);
    expect(isPointInSelection(0.15, 0.2, interSel)).toBe(false);

    const inv = invertSelectionMask(leftRect, 40, 40)!;
    expect(isPointInSelection(0.25, 0.25, inv)).toBe(false);
    expect(isPointInSelection(0.85, 0.85, inv)).toBe(true);

    const expanded = modifySelectionBounds(leftRect, 10, 100, 100)!;
    expect(expanded.width).toBeGreaterThan(leftRect.width);
  });

  it('applies Dodge, Burn, Sponge strokes and Liquify Push/Bloat/Pucker pixel warps', () => {
    const w = 24;
    const h = 24;
    const base = makeSyntheticBuffer(w, h, [140, 110, 90, 255]);

    const dodged = applyDodgeBurnStrokeBuffer(base, w, h, [{ x: 0.5, y: 0.5 }], 14, 90, 'dodge');
    const centerIdx = (12 * w + 12) * 4;
    expect(dodged[centerIdx + 3]).toBeGreaterThan(150);
    expect(dodged[centerIdx]).toBeGreaterThan(base[centerIdx]);

    const burned = applyDodgeBurnStrokeBuffer(base, w, h, [{ x: 0.5, y: 0.5 }], 14, 90, 'burn');
    expect(burned[centerIdx]).toBeLessThan(base[centerIdx]);

    const sponged = applyDodgeBurnStrokeBuffer(base, w, h, [{ x: 0.5, y: 0.5 }], 14, 90, 'sponge');
    expect(sponged[centerIdx] - sponged[centerIdx + 2]).toBeGreaterThan(base[centerIdx] - base[centerIdx + 2]);

    // Liquify test: checkerboard pattern displaced by Push op
    const checker = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        const val = x < 12 ? 240 : 20;
        checker[i] = val;
        checker[i + 1] = val;
        checker[i + 2] = val;
        checker[i + 3] = 255;
      }
    }
    const warped = applyLiquifyWarpBuffer(checker, w, h, [
      { x: 0.5, y: 0.5, dx: 0.25, dy: 0, radius: 0.3, mode: 'push', strength: 0.9 },
    ]);
    // Center right pixel (x=13, y=12) was originally 20, push rightward pulls bright 240 pixels across seam
    expect(warped[(12 * w + 13) * 4]).toBeGreaterThan(120);
    expect(BUILTIN_ACTION_MACROS.length).toBeGreaterThanOrEqual(3);
  });

  it('resolves new Photoshop shortcuts (Ctrl+N/T/A/D/J/R, Ctrl+Shift+I, I, Shift+I, O, X, D, Q, Shift+S)', () => {
    expect(resolveKeyboardShortcut({ key: 'n', ctrlKey: true, metaKey: false, shiftKey: false, altKey: false }).action).toBe('new-document');
    expect(resolveKeyboardShortcut({ key: 't', ctrlKey: true, metaKey: false, shiftKey: false, altKey: false }).action).toBe('free-transform');
    expect(resolveKeyboardShortcut({ key: 'a', ctrlKey: true, metaKey: false, shiftKey: false, altKey: false }).action).toBe('select-all');
    expect(resolveKeyboardShortcut({ key: 'd', ctrlKey: true, metaKey: false, shiftKey: false, altKey: false }).action).toBe('deselect');
    expect(resolveKeyboardShortcut({ key: 'i', ctrlKey: true, metaKey: false, shiftKey: true, altKey: false }).action).toBe('invert-selection');
    expect(resolveKeyboardShortcut({ key: 'j', ctrlKey: true, metaKey: false, shiftKey: false, altKey: false }).action).toBe('copy-selection-layer');
    expect(resolveKeyboardShortcut({ key: 'r', ctrlKey: true, metaKey: false, shiftKey: false, altKey: false }).action).toBe('toggle-rulers');
    expect(resolveKeyboardShortcut({ key: 'i', ctrlKey: false, metaKey: false, shiftKey: false, altKey: false })).toEqual({ handled: true, action: 'tool', tool: 'eyedropper' });
    expect(resolveKeyboardShortcut({ key: 'I', ctrlKey: false, metaKey: false, shiftKey: true, altKey: false })).toEqual({ handled: true, action: 'tool', tool: 'ruler' });
    expect(resolveKeyboardShortcut({ key: 'o', ctrlKey: false, metaKey: false, shiftKey: false, altKey: false })).toEqual({ handled: true, action: 'tool', tool: 'dodge-burn' });
    expect(resolveKeyboardShortcut({ key: 'x', ctrlKey: false, metaKey: false, shiftKey: false, altKey: false }).action).toBe('swap-colors');
    expect(resolveKeyboardShortcut({ key: 'd', ctrlKey: false, metaKey: false, shiftKey: false, altKey: false }).action).toBe('reset-colors');
    expect(resolveKeyboardShortcut({ key: 'q', ctrlKey: false, metaKey: false, shiftKey: false, altKey: false }).action).toBe('toggle-quick-mask');
    expect(resolveKeyboardShortcut({ key: 'S', ctrlKey: false, metaKey: false, shiftKey: true, altKey: false }).action).toBe('cycle-screen-mode');
    expect(resolveKeyboardShortcut({ key: 'M', ctrlKey: false, metaKey: false, shiftKey: true, altKey: false })).toEqual({ handled: true, action: 'tool', tool: 'elliptical-marquee' });
    expect(resolveKeyboardShortcut({ key: 'y', ctrlKey: false, metaKey: false, shiftKey: false, altKey: false })).toEqual({ handled: true, action: 'tool', tool: 'sharpen' });
    expect(resolveKeyboardShortcut({ key: 'Y', ctrlKey: false, metaKey: false, shiftKey: true, altKey: false })).toEqual({ handled: true, action: 'tool', tool: 'smudge' });
  });

  it('supports elliptical marquee masks and synthesizeSharpenLayerBuffer / synthesizeSmudgeLayerBuffer strokes', () => {
    const ellipseSel = { x: 0.2, y: 0.2, width: 0.6, height: 0.6, shape: 'ellipse' as const };
    // Center is inside; top-left bounding corner (0.21, 0.21) is outside ellipse
    expect(isPointInSelection(0.5, 0.5, ellipseSel)).toBe(true);
    expect(isPointInSelection(0.21, 0.21, ellipseSel)).toBe(false);

    const w = 24;
    const h = 24;
    const edgeBuf = makeSyntheticBuffer(w, h, [40, 40, 40, 255]);
    for (let y = 0; y < h; y++) {
      for (let x = 12; x < w; x++) {
        const i = (y * w + x) * 4;
        edgeBuf[i] = 210;
        edgeBuf[i + 1] = 210;
        edgeBuf[i + 2] = 210;
      }
    }
    const sharpened = synthesizeSharpenLayerBuffer(edgeBuf, w, h, [{ x: 0.5, y: 0.5 }], 12, 90);
    // Pixel just to right of seam at x=12, y=12 should sharpen above 210
    expect(sharpened[(12 * w + 12) * 4 + 3]).toBeGreaterThan(120);
    expect(sharpened[(12 * w + 12) * 4]).toBeGreaterThan(210);

    const smudged = synthesizeSmudgeLayerBuffer(
      edgeBuf,
      w,
      h,
      [
        { x: 0.35, y: 0.5 },
        { x: 0.6, y: 0.5 },
      ],
      14,
      90
    );
    // Pushing dark pixels from left toward right side (x=13, y=12) lowers luminance below 210
    expect(smudged[(12 * w + 13) * 4 + 3]).toBeGreaterThan(100);
    expect(smudged[(12 * w + 13) * 4]).toBeLessThan(210);
  });
});

describe('Raster Studio Polish: Polygonal Lasso, Select & Mask, Scopes, Color Gamut, Align & Export Tokens', () => {
  it('resolves Alt+L, Ctrl+I, and Alt+Ctrl+R shortcuts while preserving Shift+L rotate-ccw', () => {
    expect(
      resolveKeyboardShortcut({ key: 'l', ctrlKey: false, metaKey: false, shiftKey: false, altKey: true })
    ).toEqual({ handled: true, action: 'tool', tool: 'polygonal-lasso' });

    expect(
      resolveKeyboardShortcut({ key: 'L', ctrlKey: false, metaKey: false, shiftKey: true, altKey: false })
    ).toEqual({ handled: true, action: 'rotate-ccw' });

    expect(
      resolveKeyboardShortcut({ key: 'i', ctrlKey: true, metaKey: false, shiftKey: false, altKey: false })
    ).toEqual({ handled: true, action: 'invert-mask' });

    expect(
      resolveKeyboardShortcut({ key: 'r', ctrlKey: true, metaKey: false, shiftKey: false, altKey: true })
    ).toEqual({ handled: true, action: 'select-and-mask' });
  });

  it('computes RGB/HSB/CMYK color readouts and flags out-of-CMYK-gamut neon colors', () => {
    const white = rgbToHsbCmyk('#ffffff');
    expect(white).toMatchObject({ r: 255, g: 255, b: 255, c: 0, m: 0, y: 0, k: 0, outOfCmykGamut: false });

    const neonGreen = rgbToHsbCmyk('#00ff00');
    expect(neonGreen.h).toBe(120);
    expect(neonGreen.s).toBe(100);
    expect(neonGreen.br).toBe(100);
    expect(neonGreen.outOfCmykGamut).toBe(true);

    const black = rgbToHsbCmyk('#000000');
    expect(black.k).toBe(100);
  });

  it('aggregates Luma Waveform and RGB Parade trace density grids', () => {
    const w = 16;
    const h = 16;
    const buf = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        buf[i] = x < 8 ? 240 : 20;
        buf[i + 1] = 128;
        buf[i + 2] = x < 8 ? 30 : 230;
        buf[i + 3] = 255;
      }
    }
    const scope = computeWaveformAndParade(buf, w, h, 32, 32);
    expect(scope.maxLuma).toBeGreaterThan(0);
    expect(scope.maxParade).toBeGreaterThan(0);
    // Left half bright red populates top rows (small row index) of left columns in paradeR
    const topLeftRed = scope.paradeR[1 * 32 + 2] + scope.paradeR[2 * 32 + 2] + scope.paradeR[0 * 32 + 2];
    expect(topLeftRed).toBeGreaterThan(0);
  });

  it('computes aligned and horizontally distributed layer positions', () => {
    const singleRight = computeAlignedLayerPositions(
      [{ id: 'a', x: 0.2, y: 0.2, width: 0.25, height: 0.2 }],
      'right'
    );
    expect(singleRight.a.x).toBeCloseTo(0.75, 4);

    const dist = computeAlignedLayerPositions(
      [
        { id: '1', x: 0.0, y: 0.1, width: 0.1, height: 0.1 },
        { id: '2', x: 0.2, y: 0.1, width: 0.1, height: 0.1 },
        { id: '3', x: 0.8, y: 0.1, width: 0.1, height: 0.1 },
      ],
      'dist-h'
    );
    expect(dist['1'].x).toBeCloseTo(0.0, 4);
    expect(dist['2'].x).toBeCloseTo(0.4, 4);
    expect(dist['3'].x).toBeCloseTo(0.8, 4);
  });

  it('resolves filename templates with name, preset, dimensions, and date tokens', () => {
    const out = formatExportFilename('{name}_{preset}_{w}x{h}_{date}', {
      docName: 'Sunset Portrait.jpg',
      presetName: 'Teal & Orange',
      width: 1920,
      height: 1080,
      format: 'jpeg',
      date: new Date(2026, 11, 10),
    });
    expect(out).toBe('Sunset-Portrait_teal-orange_1920x1080_2026-12-10.jpg');
  });

  it('computes Select & Mask alpha matte and supports matte inversion', () => {
    const w = 20;
    const h = 20;
    const pixels = makeSyntheticBuffer(w, h, [180, 140, 120, 255]);
    const sel = { x: 0.25, y: 0.25, width: 0.5, height: 0.5, shape: 'rect' as const };

    const normal = computeSelectAndMaskBuffer(pixels, w, h, sel, {
      edgeRadius: 0,
      smooth: 0,
      feather: 0,
      contrast: 0,
      shiftEdge: 0,
      invert: false,
    });
    // Center (10,10) inside; corner (0,0) outside
    expect(normal.alphaBuffer[10 * w + 10]).toBe(255);
    expect(normal.alphaBuffer[0]).toBe(0);

    const inverted = computeSelectAndMaskBuffer(pixels, w, h, sel, {
      edgeRadius: 0,
      smooth: 0,
      feather: 0,
      contrast: 0,
      shiftEdge: 0,
      invert: true,
    });
    expect(inverted.alphaBuffer[10 * w + 10]).toBe(0);
    expect(inverted.alphaBuffer[0]).toBe(255);
  });
});

describe('Universal Tool Execution System: Homography, Bezier Masks, AA Flood Fill, Text Bounds & Worker Fallbacks', () => {
  it('solves planar 3x3 homography and warps perspective quad buffers accurately', () => {
    const w = 16;
    const h = 16;
    const src = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const idx = (y * w + x) * 4;
        // Distinct quadrants: top-left red, top-right green, bottom-right blue, bottom-left yellow
        if (x < 8 && y < 8) {
          src[idx] = 240;
          src[idx + 1] = 20;
          src[idx + 2] = 20;
        } else if (x >= 8 && y < 8) {
          src[idx] = 20;
          src[idx + 1] = 220;
          src[idx + 2] = 30;
        } else if (x >= 8 && y >= 8) {
          src[idx] = 20;
          src[idx + 1] = 40;
          src[idx + 2] = 240;
        } else {
          src[idx] = 240;
          src[idx + 1] = 220;
          src[idx + 2] = 20;
        }
        src[idx + 3] = 255;
      }
    }

    // Identity quad preserves source colors at quadrant centers
    const HId = solveHomographyMatrix(
      [
        { x: 0, y: 0 },
        { x: w - 1, y: 0 },
        { x: w - 1, y: h - 1 },
        { x: 0, y: h - 1 },
      ],
      [
        { x: 0, y: 0 },
        { x: w - 1, y: 0 },
        { x: w - 1, y: h - 1 },
        { x: 0, y: h - 1 },
      ]
    );
    expect(HId).toHaveLength(9);
    const outId = warpPerspectiveBuffer(src, w, h, {
      tl: { x: 0, y: 0 },
      tr: { x: 1, y: 0 },
      br: { x: 1, y: 1 },
      bl: { x: 0, y: 1 },
    });
    expect(outId[(2 * w + 2) * 4]).toBeGreaterThan(200);
    expect(outId[(2 * w + 12) * 4 + 1]).toBeGreaterThan(180);

    // Sub-quad sampling strictly inside red quadrant yields red across the whole warped output
    const redQuadOut = warpPerspectiveBuffer(src, w, h, {
      tl: { x: 0.05, y: 0.05 },
      tr: { x: 0.4, y: 0.05 },
      br: { x: 0.4, y: 0.4 },
      bl: { x: 0.05, y: 0.4 },
    });
    expect(redQuadOut[(5 * w + 5) * 4]).toBeGreaterThan(200);
    expect(redQuadOut[(5 * w + 5) * 4 + 1]).toBeLessThan(60);
  });

  it('rasterizes bezier path selections cleanly inside the contour and zero outside', () => {
    const mask = rasterizeBezierSelectionMask(
      [
        { x: 0.25, y: 0.25, outX: 0.5, outY: 0.15 },
        { x: 0.75, y: 0.25, inX: 0.5, inY: 0.15 },
        { x: 0.75, y: 0.75 },
        { x: 0.25, y: 0.75 },
      ],
      true,
      40,
      40
    );
    expect(mask[20 * 40 + 20]).toBe(1); // center inside
    expect(mask[1 * 40 + 1]).toBe(0); // corner outside
  });

  it('performs anti-aliased flood fill honoring selection bounds with 1px soft boundary fringe', () => {
    const w = 20;
    const h = 20;
    const img = makeSyntheticBuffer(w, h, [20, 30, 40, 255]);
    // Put a wall column at x = 14 with contrasting color
    for (let y = 0; y < h; y++) {
      const idx = (y * w + 14) * 4;
      img[idx] = 240;
      img[idx + 1] = 240;
      img[idx + 2] = 240;
    }

    // Fill only inside selection [0.1, 0.1, 0.4, 0.8] -> x in [2..10)
    const result = applyAntiAliasedFloodFillRgba(
      img,
      w,
      h,
      Math.round(0.2 * w),
      Math.round(0.5 * h),
      [255, 80, 0],
      25,
      true,
      { x: 0.1, y: 0.1, width: 0.4, height: 0.8, shape: 'rect' }
    );
    expect(result.filledCount).toBeGreaterThan(0);

    // Inside fill & selection (x=5, y=10)
    expect(result.data[(10 * w + 5) * 4]).toBe(255);
    expect(result.data[(10 * w + 5) * 4 + 3]).toBe(255);
    // Outside selection (x=12, y=10) remains untouched (transparent in fill overlay)
    expect(result.data[(10 * w + 12) * 4 + 3]).toBe(0);
    // 1px soft anti-aliased boundary pixel at selection edge x=9 has reduced alpha (<255)
    expect(result.data[(10 * w + 9) * 4 + 3]).toBeLessThan(255);
    expect(result.data[(10 * w + 9) * 4 + 3]).toBeGreaterThan(100);
  });

  it('computes accurate bounding boxes for text and standard layers', () => {
    const textLayer: LayerItem = {
      id: 't1',
      name: 'Title',
      type: 'text',
      visible: true,
      locked: false,
      opacity: 100,
      blendMode: 'source-over',
      x: 0.5,
      y: 0.5,
      textContent: 'STUDIO PRO',
      fontSize: 80,
      fontFamily: 'Plus Jakarta Sans',
    };
    const textBounds = measureLayerBoundingBox(textLayer, 1000, 800);
    expect(textBounds.width).toBeGreaterThan(0.15);
    expect(textBounds.height).toBeGreaterThan(0.08);
    expect(textBounds.x).toBeLessThan(0.5);
    expect(textBounds.y).toBeLessThan(0.5);

    const shapeLayer: LayerItem = {
      id: 's1',
      name: 'Box',
      type: 'shape',
      visible: true,
      locked: false,
      opacity: 100,
      blendMode: 'source-over',
      x: 0.2,
      y: 0.3,
      width: 0.4,
      height: 0.25,
    };
    expect(measureLayerBoundingBox(shapeLayer, 1000, 800)).toEqual({
      x: 0.2,
      y: 0.3,
      width: 0.4,
      height: 0.25,
    });
  });

  it('runs worker client async fallbacks seamlessly for healing, liquify, select-and-mask, and output sharpen', async () => {
    const w = 16;
    const h = 16;
    const buf = makeSyntheticBuffer(w, h, [120, 120, 120, 255]);
    buf[(8 * w + 8) * 4] = 240;

    const healed = await synthesizeHealingAsync(buf, w, h, [{ x: 0.5, y: 0.5 }], 8, 100);
    expect(healed.length).toBe(w * h * 4);

    const liquified = await applyLiquifyWarpAsync(buf, w, h, [
      { x: 0.4, y: 0.5, dx: 0.1, dy: 0, radius: 0.3, strength: 0.7, mode: 'push' },
    ]);
    expect(liquified.length).toBe(w * h * 4);

    const sam = await computeSelectAndMaskAsync(
      buf,
      w,
      h,
      { x: 0.2, y: 0.2, width: 0.6, height: 0.6, shape: 'rect' },
      { edgeRadius: 0, smooth: 0, feather: 0, contrast: 0, shiftEdge: 0, invert: false }
    );
    expect(sam.alphaBuffer.length).toBe(w * h);

    const sharpened = await applyOutputSharpenAsync(buf, w, h, 0.5);
    expect(sharpened.length).toBe(w * h * 4);
  });

  it('resolves selection clipboard, Layer via Cut, fill, and Delete/Backspace shortcuts', () => {
    expect(resolveKeyboardShortcut({ key: 'c', ctrlKey: true, metaKey: false, shiftKey: false, altKey: false }).action).toBe('copy');
    expect(resolveKeyboardShortcut({ key: 'C', ctrlKey: true, metaKey: false, shiftKey: true, altKey: false }).action).toBe('copy-merged');
    expect(resolveKeyboardShortcut({ key: 'x', ctrlKey: true, metaKey: false, shiftKey: false, altKey: false }).action).toBe('cut');
    expect(resolveKeyboardShortcut({ key: 'v', ctrlKey: true, metaKey: false, shiftKey: false, altKey: false }).action).toBe('paste');
    expect(resolveKeyboardShortcut({ key: 'V', ctrlKey: true, metaKey: false, shiftKey: true, altKey: false }).action).toBe('paste-in-place');
    expect(resolveKeyboardShortcut({ key: 'J', ctrlKey: true, metaKey: false, shiftKey: true, altKey: false }).action).toBe('cut-selection-layer');
    expect(resolveKeyboardShortcut({ key: 'Delete', ctrlKey: false, metaKey: false, shiftKey: false, altKey: false }).action).toBe('clear-selection-pixels');
    expect(resolveKeyboardShortcut({ key: 'Backspace', ctrlKey: false, metaKey: false, shiftKey: false, altKey: false }).action).toBe('clear-selection-pixels');
    expect(resolveKeyboardShortcut({ key: 'Backspace', ctrlKey: false, metaKey: false, shiftKey: false, altKey: true }).action).toBe('fill-foreground');
    expect(resolveKeyboardShortcut({ key: 'Backspace', ctrlKey: true, metaKey: false, shiftKey: false, altKey: false }).action).toBe('fill-background');
  });
});

describe('Universal Batch Photo Processing Engine', () => {
  it('computes centered normalized CropRects across aspect ratios without mutating matching images', () => {
    const crop45 = computeBatchCropRect(1600, 1200, '4:5');
    expect(crop45).not.toBeNull();
    expect(crop45!.width).toBeCloseTo(0.6, 3);
    expect(crop45!.height).toBe(1);
    expect(crop45!.x).toBeCloseTo(0.2, 3);
    expect(crop45!.y).toBe(0);

    const crop169 = computeBatchCropRect(1200, 1600, '16:9');
    expect(crop169).not.toBeNull();
    expect(crop169!.width).toBe(1);
    expect(crop169!.height).toBeCloseTo((1200 / (16 / 9)) / 1600, 3);

    expect(computeBatchCropRect(1080, 1350, '4:5')).toBeNull();
    expect(computeBatchCropRect(1600, 1200, 'original')).toBeNull();
  });

  it('resolves output pixel dimensions across preset, max-edge, rotation, crop, and custom aspect inference', () => {
    expect(resolveBatchTargetSize(1600, 1200, { resizeMode: 'original' })).toEqual({});

    expect(
      resolveBatchTargetSize(1600, 1200, {
        resizeMode: 'preset',
        resizePresetId: 'ig-portrait',
      })
    ).toEqual({ targetWidth: 1080, targetHeight: 1350 });

    const squareRotated = resolveBatchTargetSize(2000, 1000, {
      resizeMode: 'max-edge',
      maxLongEdge: 1200,
      aspectCrop: '1:1',
      rotation90: 90,
    });
    expect(squareRotated).toEqual({ targetWidth: 1200, targetHeight: 1200 });

    const widthOnly = resolveBatchTargetSize(1600, 800, {
      resizeMode: 'custom',
      targetWidth: 800,
    });
    expect(widthOnly).toEqual({ targetWidth: 800, targetHeight: 400 });
  });

  it('merges AI auto-enhance adjustments, manual tone overrides, transform, and macro metadata cleanly', async () => {
    const merged = mergeBatchAdjustments(
      { exposure: 12, contrast: 8 },
      { exposure: 6, clarity: 18, saturation: 0 }
    );
    expect(merged).toEqual({ exposure: 18, contrast: 8, clarity: 18 });

    const resolvedMacro = await resolveActionMacroForBatch({
      macro: {
        id: 'm-test',
        name: 'Editorial Crisp',
        steps: [
          { kind: 'preset', label: 'Preset', payload: { presetId: 'cinema-teal-orange', intensity: 70 } },
          { kind: 'adjustment', label: 'Clarity +15', payload: { clarity: 15 } },
          { kind: 'rotate', label: 'Rotate 90', payload: { rotation90: 90 } },
        ],
      },
      allPresets: BUILTIN_PRESETS,
      dataUrl: 'data:image/png;base64,iVBORw0KGgo=',
    });
    expect(resolvedMacro.preset?.id).toBe('cinema-teal-orange');
    expect(resolvedMacro.presetIntensity).toBe(70);
    expect(resolvedMacro.adjustments.clarity).toBe(15);
    expect(resolvedMacro.rotation90).toBe(90);

    const doc = buildBatchDocument({
      name: 'editorial.jpg',
      originalDataUrl: 'data:image/png;base64,iVBORw0KGgo=',
      width: 1600,
      height: 1200,
      preset: BUILTIN_PRESETS[0],
      presetIntensity: 75,
      autoEnhanceParams: { exposure: 10 },
      autoEnhanceMode: 'balanced',
      manualOverrides: { clarity: 14 },
      macroName: 'Editorial Crisp',
      crop: { x: 0.2, y: 0, width: 0.6, height: 1 },
      transform: { rotation90: 90, flipH: true },
    });
    expect(doc.manualAdjustments).toEqual({ exposure: 10, clarity: 14 });
    expect(doc.transform?.rotation90).toBe(90);
    expect(doc.transform?.flipH).toBe(true);
    expect(doc.crop?.width).toBeCloseTo(0.6, 3);
    expect(doc.history[0].label).toContain('Macro (Editorial Crisp)');
    expect(doc.history[0].label).toContain('Custom Tone');
  });

  it('persists and deletes custom universal batch recipes and ships built-in recipes', () => {
    expect(BUILTIN_BATCH_RECIPES.length).toBeGreaterThanOrEqual(4);
    const saved = saveCustomBatchRecipe({
      name: 'Client Print Pack',
      description: '300 DPI TIFF with bleed',
      config: { mode: 'preset', exportFormat: 'tiff', dpi: 300, bleedMm: 3 },
    });
    const loaded = loadSavedBatchRecipes();
    expect(loaded.some((r) => r.id === saved.id && r.name === 'Client Print Pack')).toBe(true);

    const afterDelete = deleteCustomBatchRecipe(saved.id);
    expect(afterDelete.some((r) => r.id === saved.id)).toBe(false);
  });
});

describe('AI Super-Resolution & Clarity Enhancement Engine', () => {
  it('ships Resolution & Clarity presets in BUILTIN_PRESETS and 5 Super-Resolution profiles', () => {
    const resPresets = BUILTIN_PRESETS.filter((p) => p.category === 'Resolution & Clarity');
    expect(resPresets.length).toBeGreaterThanOrEqual(6);
    expect(PRESET_CATEGORIES).toContain('Resolution & Clarity');
    expect(RESOLUTION_ENHANCE_PRESETS.map((p) => p.id)).toEqual([
      'hd-clarity',
      'portrait-recover',
      'text-crisp',
      'photo-restore',
      'ultra-4k-cinema',
    ]);
  });

  it('computes exact target dimensions across 1x, 1.5x, 2x, 4x, and 4K UHD with safe 4096px clamp', () => {
    expect(resolveTargetResolutionDimensions(800, 600, '1x')).toEqual({ width: 800, height: 600 });
    expect(resolveTargetResolutionDimensions(800, 600, '1.5x')).toEqual({ width: 1200, height: 900 });
    expect(resolveTargetResolutionDimensions(800, 600, '2x')).toEqual({ width: 1600, height: 1200 });
    expect(resolveTargetResolutionDimensions(800, 600, '4x')).toEqual({ width: 3200, height: 2400 });
    expect(resolveTargetResolutionDimensions(1600, 800, '4k')).toEqual({ width: 3840, height: 1920 });
    // Clamps extreme 4x enlargements safely to 4096px longest edge
    expect(resolveTargetResolutionDimensions(2000, 1000, '4x')).toEqual({ width: 4096, height: 2048 });
  });

  it('upscales RGBA buffers cleanly via Catmull-Rom 4x4 + bilateral pre-denoise + anti-ringing detail synthesis', () => {
    const w = 16;
    const h = 16;
    // Step-edge image (left half dark [40], right half bright [200]) with noise speckle at (3,8)
    const src = makeSyntheticBuffer(w, h, [40, 40, 40, 255]);
    for (let y = 0; y < h; y++) {
      for (let x = 8; x < w; x++) {
        const i = (y * w + x) * 4;
        src[i] = 200;
        src[i + 1] = 200;
        src[i + 2] = 200;
      }
    }
    src[(8 * w + 3) * 4] = 85;
    src[(8 * w + 3) * 4 + 1] = 85;
    src[(8 * w + 3) * 4 + 2] = 85;

    const out2x = enhanceResolutionBuffer(src, w, h, {
      scale: '2x',
      presetId: 'text-crisp',
      detailBoost: 80,
      denoisePrepass: 65,
      haloSuppression: 90,
      microContrast: 40,
    });
    expect(out2x.width).toBe(32);
    expect(out2x.height).toBe(32);
    expect(out2x.data.length).toBe(32 * 32 * 4);

    // Pre-denoise attenuates isolated flat-region noise speckle instead of magnifying it
    const smoothedPixelR = out2x.data[(16 * 32 + 6) * 4];
    expect(smoothedPixelR).toBeLessThan(76);

    // Anti-ringing clamp prevents massive overshoots above 255 or drops below 0
    for (let i = 0; i < out2x.data.length; i += 4) {
      expect(out2x.data[i]).toBeGreaterThanOrEqual(0);
      expect(out2x.data[i]).toBeLessThanOrEqual(255);
    }

    // Left stays dark, right stays bright
    expect(out2x.data[(16 * 32 + 2) * 4]).toBeLessThan(55);
    expect(out2x.data[(16 * 32 + 26) * 4]).toBeGreaterThan(190);
  });

  it('analyzes image metrics locally to recommend portrait, text, or 4x super-resolution presets', () => {
    const portraitRec = analyzeResolutionLocally(
      {
        avgLuminance: 90,
        contrastSpread: 32,
        highlightClipRatio: 0.01,
        shadowCrushRatio: 0.05,
        warmthBalance: 12,
        avgSaturation: 0.38,
        skinToneRatio: 0.28,
        greenRatio: 0.04,
        blueSkyRatio: 0.05,
        edgeDetail: 10,
      },
      640,
      480
    );
    expect(portraitRec.source).toBe('local');
    expect(portraitRec.recommendedScale).toBe('4x');
    expect(portraitRec.recommendedPresetId).toBe('portrait-recover');

    const textRec = analyzeResolutionLocally(
      {
        avgLuminance: 185,
        contrastSpread: 65,
        highlightClipRatio: 0.1,
        shadowCrushRatio: 0.02,
        warmthBalance: 0,
        avgSaturation: 0.06,
        skinToneRatio: 0.01,
        greenRatio: 0,
        blueSkyRatio: 0,
        edgeDetail: 34,
      },
      1200,
      900
    );
    expect(textRec.recommendedScale).toBe('2x');
    expect(textRec.recommendedPresetId).toBe('text-crisp');
  });
});

describe('Universal Print & Prepress Engine', () => {
  it('provides global ISO, ANSI, and Photo paper standards with exact metric/imperial conversions', () => {
    const ids = new Set(PRINT_PAPER_PRESETS.map((p) => p.id));
    expect(ids.has('iso-a4')).toBe(true);
    expect(ids.has('iso-a3')).toBe(true);
    expect(ids.has('ansi-letter')).toBe(true);
    expect(ids.has('photo-4x6')).toBe(true);
    expect(ids.has('photo-12x18')).toBe(true);

    expect(inchesToMm(1)).toBeCloseTo(25.4, 4);
    expect(mmToInches(25.4)).toBeCloseTo(1, 4);

    // US Letter landscape auto-matched for wide landscape photo at 300 DPI with 3mm bleed
    const sheet = resolvePrintSheetDimensions(
      {
        ...DEFAULT_PRINT_SETTINGS,
        paperId: 'ansi-letter',
        orientation: 'auto',
        dpi: 300,
        bleedMm: 3,
      },
      2400,
      1600
    );
    expect(sheet.effectiveOrientation).toBe('landscape');
    expect(sheet.widthMm).toBeCloseTo(279.4, 1);
    expect(sheet.heightMm).toBeCloseTo(215.9, 1);
    expect(sheet.widthIn).toBeCloseTo(11, 2);
    expect(sheet.heightIn).toBeCloseTo(8.5, 2);
    // Exact PDF MediaBox points including 6mm total bleed
    expect(sheet.widthPt).toBeCloseTo(((279.4 + 6) / 25.4) * 72, 0);
  });

  it('computes single borderless fill, actual size @ DPI, and non-overlapping 4-Up contact grid cells', () => {
    const a4Sheet = resolvePrintSheetDimensions(
      {
        ...DEFAULT_PRINT_SETTINGS,
        paperId: 'iso-a4',
        orientation: 'portrait',
        marginPreset: 'standard',
      },
      1200,
      1800
    );

    // 4-Up Grid yields 4 distinct cells in 2 columns x 2 rows
    const gridCells = computePrintLayoutCells(
      [
        { width: 1200, height: 1800 },
        { width: 1800, height: 1200 },
      ],
      {
        ...DEFAULT_PRINT_SETTINGS,
        paperId: 'iso-a4',
        orientation: 'portrait',
        layoutMode: 'contact-4up',
      },
      a4Sheet
    );
    expect(gridCells).toHaveLength(4);
    // Row 0 Col 1 sits cleanly to the right of Row 0 Col 0
    expect(gridCells[1].cellX).toBeGreaterThan(gridCells[0].cellX + gridCells[0].cellW);
    // Row 1 Col 0 sits cleanly below Row 0 Col 0
    expect(gridCells[2].cellY).toBeGreaterThan(gridCells[0].cellY + gridCells[0].cellH);

    // Borderless Fill covers the entire sheet edges
    const fillCells = computePrintLayoutCells(
      [{ width: 1600, height: 1000 }],
      {
        ...DEFAULT_PRINT_SETTINGS,
        paperId: 'photo-4x6',
        orientation: 'landscape',
        marginPreset: 'borderless',
        scaleMode: 'fill',
      },
      resolvePrintSheetDimensions(
        {
          ...DEFAULT_PRINT_SETTINGS,
          paperId: 'photo-4x6',
          orientation: 'landscape',
          marginPreset: 'borderless',
        },
        1600,
        1000
      )
    );
    expect(fillCells).toHaveLength(1);
    expect(fillCells[0].cropMode).toBe('cover');
    expect(fillCells[0].printedWidthIn).toBeCloseTo(6, 1);
    expect(fillCells[0].printedHeightIn).toBeCloseTo(4, 1);
  });

  it('evaluates effective print PPI accurately and resolves Ctrl+P shortcut', () => {
    const crisp = evaluatePrintQuality(2400, 3000, 8, 10);
    expect(crisp.effectivePpi).toBe(300);
    expect(crisp.rating).toBe('optimal');
    expect(crisp.needsUpscale).toBe(false);

    const low = evaluatePrintQuality(800, 600, 18, 12);
    expect(low.effectivePpi).toBeLessThan(75);
    expect(low.rating).toBe('low');
    expect(low.needsUpscale).toBe(true);

    expect(
      resolveKeyboardShortcut({ key: 'p', ctrlKey: true, metaKey: false, shiftKey: false, altKey: false })
    ).toEqual({ handled: true, action: 'print' });
  });
});

describe('Performance Acceleration & Upgraded Studio Tool Kernels', () => {
  it('routes HSL, Tone Curve, Split Toning, 3D LUT, and Grain to WebGL fast path while keeping spatial ops on CPU/worker', () => {
    clearDecodedImageCache();

    expect(
      canUseFastWebGLPath({
        ...DEFAULT_PARAMETERS,
        exposure: 15,
        hsl: { ...DEFAULT_HSL_MIXER, blues: { hue: 8, saturation: 20, luminance: -5 } },
        toneCurve: {
          ...DEFAULT_TONE_CURVE,
          rgb: [
            { x: 0, y: 0 },
            { x: 0.5, y: 0.62 },
            { x: 1, y: 1 },
          ],
        },
        splitToning: {
          ...DEFAULT_PARAMETERS.splitToning,
          shadowHue: 220,
          shadowSaturation: 25,
        },
        grain: 18,
        lut3d: { name: 'Test', size: 2, data: new Array(24).fill(0.5) },
      })
    ).toBe(true);

    expect(canUseFastWebGLPath({ ...DEFAULT_PARAMETERS, clarity: 25 })).toBe(false);
    expect(
      canUseFastWebGLPath({
        ...DEFAULT_PARAMETERS,
        creative: { ...DEFAULT_PARAMETERS.creative, blur: 10 },
      })
    ).toBe(false);
    expect(canUseFastWebGLPath({ ...DEFAULT_PARAMETERS, denoise: 20 })).toBe(false);
    expect(
      canUseFastWebGLPath({
        ...DEFAULT_PARAMETERS,
        lensCorrection: { enabled: true, distortion: 10, chromaticAberration: 0, vignetteCorrection: 0 },
      })
    ).toBe(false);
  });

  it('executes Background Eraser color tolerance cutout, luminance-preserving Color Replacement, and wet Mixer Brush', () => {
    const w = 20;
    const h = 20;
    // Left half blue background [40, 120, 230], right half warm orange subject [235, 130, 35]
    const img = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        if (x < 10) {
          img[i] = 40;
          img[i + 1] = 120;
          img[i + 2] = 230;
        } else {
          img[i] = 235;
          img[i + 1] = 130;
          img[i + 2] = 35;
        }
        img[i + 3] = 255;
      }
    }

    // Background Eraser centered near seam (x=0.45 -> x=9 in blue bg) with tight tolerance protects orange foreground
    const bgErased = eraseBackgroundStrokeBuffer(img, w, h, [{ x: 0.45, y: 0.5 }], 14, 24);
    expect(bgErased[(10 * w + 7) * 4 + 3]).toBeGreaterThan(200); // Blue background punched into eraser matte
    expect(bgErased[(10 * w + 13) * 4 + 3]).toBeLessThan(40); // Orange foreground protected outside tolerance

    // Color Replacement targeting blue half with bright green [30, 210, 60]
    const colorReplaced = synthesizeColorReplacementBuffer(
      img,
      w,
      h,
      [{ x: 0.25, y: 0.5 }, { x: 0.55, y: 0.5 }],
      14,
      100,
      [30, 210, 60],
      35
    );
    const leftChangedIdx = (10 * w + 5) * 4;
    const rightProtectedIdx = (10 * w + 13) * 4;
    expect(colorReplaced[leftChangedIdx + 3]).toBeGreaterThan(200);
    expect(colorReplaced[leftChangedIdx + 1]).toBeGreaterThan(colorReplaced[leftChangedIdx + 2]);
    // Orange side stays untouched by blue color replacement
    expect(colorReplaced[rightProtectedIdx + 3]).toBe(0);

    // Mixer Brush picks up canvas blue at left and mixes toward red [240, 40, 40] along stroke
    const mixed = synthesizeMixerBrushBuffer(
      img,
      w,
      h,
      [{ x: 0.2, y: 0.5 }, { x: 0.8, y: 0.5 }],
      10,
      100,
      60,
      [240, 40, 40]
    );
    const startIdx = (10 * w + 4) * 4;
    const endIdx = (10 * w + 16) * 4;
    expect(mixed[startIdx + 3]).toBeGreaterThan(200);
    expect(mixed[endIdx + 3]).toBeGreaterThan(200);
    // Start has stronger sampled blue reservoir than stroke end
    expect(mixed[startIdx + 2]).toBeGreaterThan(mixed[endIdx + 2]);
    // End has stronger loaded red pigment than stroke start
    expect(mixed[endIdx]).toBeGreaterThan(mixed[startIdx]);
  });

  it('runs pure buffer & async worker fallback pipelines for BG removal, Sky replace, Object Inpaint, and Super-Res', async () => {
    const w = 16;
    const h = 16;
    const img = makeSyntheticBuffer(w, h, [160, 180, 220, 255]);
    // Put darker subject center
    for (let y = 5; y <= 11; y++) {
      for (let x = 5; x <= 11; x++) {
        const idx = (y * w + x) * 4;
        img[idx] = 195;
        img[idx + 1] = 110;
        img[idx + 2] = 65;
      }
    }

    const bgRemoved = removeBackgroundBuffer(img, w, h);
    expect(bgRemoved).toHaveLength(w * h * 4);
    expect(bgRemoved[(8 * w + 8) * 4 + 3]).toBeGreaterThan(bgRemoved[3]);

    const skyReplaced = replaceSkyBuffer(img, w, h, 'golden-sunset');
    expect(skyReplaced).toHaveLength(w * h * 4);
    // Top row blends toward deep twilight slate and mid-sky row receives warm sunset gold shift
    expect(skyReplaced[0]).not.toBe(img[0]);
    expect(skyReplaced[(6 * w) * 4]).toBeGreaterThan(img[0]);

    const inpainted = removeObjectInpaintBuffer(img, w, h, {
      x: 0.3,
      y: 0.3,
      width: 0.4,
      height: 0.4,
      shape: 'rect',
    });
    expect(inpainted).toHaveLength(w * h * 4);

    // Async workerClient wrappers resolve identically in jsdom fallback mode
    const [
      asyncBg,
      asyncSky,
      asyncInpaint,
      asyncBgErase,
      asyncColorRep,
      asyncMix,
      asyncRes,
    ] = await Promise.all([
      removeBackgroundAsync(img, w, h),
      replaceSkyAsync(img, w, h, 'azure-day'),
      removeObjectInpaintAsync(img, w, h, { x: 0.3, y: 0.3, width: 0.4, height: 0.4, shape: 'rect' }),
      eraseBackgroundStrokeAsync(img, w, h, [{ x: 0.1, y: 0.1 }], 6, 25),
      synthesizeColorReplacementAsync(img, w, h, [{ x: 0.5, y: 0.5 }], 8, 90, [40, 200, 90], 30),
      synthesizeMixerBrushAsync(img, w, h, [{ x: 0.2, y: 0.5 }, { x: 0.8, y: 0.5 }], 8, 90, 50, [220, 60, 40]),
      enhanceResolutionAsync(img, w, h, {
        scale: '2x',
        presetId: 'hd-clarity',
        detailBoost: 50,
        haloSuppression: 50,
        denoisePrepass: 20,
        microContrast: 25,
      }),
    ]);

    expect(asyncBg).toHaveLength(w * h * 4);
    expect(asyncSky).toHaveLength(w * h * 4);
    expect(asyncInpaint).toHaveLength(w * h * 4);
    expect(asyncBgErase).toHaveLength(w * h * 4);
    expect(asyncColorRep).toHaveLength(w * h * 4);
    expect(asyncMix).toHaveLength(w * h * 4);
    expect(asyncRes.width).toBe(w * 2);
    expect(asyncRes.height).toBe(h * 2);
    expect(asyncRes.data).toHaveLength(w * 2 * h * 2 * 4);
  });

  it('executes creative High Pass detail extraction and Watercolor pigment wash engines', () => {
    expect(BRAND_EMBLEM_URL).toBe('/assets/aistudio/Photo_Master_Neon_Lens_Icon_eea1fce2.png');
    expect(shouldRegisterServiceWorker('https:', false, false)).toBe(true);
    expect(shouldRegisterServiceWorker('http:', false, false)).toBe(true);
    expect(shouldRegisterServiceWorker('tauri:', true, false)).toBe(false);
    expect(shouldRegisterServiceWorker('capacitor:', false, true)).toBe(false);

    const w = 16;
    const h = 16;
    const img = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        const edge = x >= 8 ? 200 : 70;
        img[i] = edge;
        img[i + 1] = Math.min(255, edge + 20);
        img[i + 2] = Math.max(0, edge - 25);
        img[i + 3] = 255;
      }
    }

    const hpOut = applyPixelPipeline(img, w, h, {
      ...DEFAULT_PARAMETERS,
      creative: { ...DEFAULT_PARAMETERS.creative, highPass: 40 },
    });
    // High Pass boosts local edge contrast across the vertical seam (x=7 darkens, x=8 brightens)
    const leftEdgeIdx = (8 * w + 7) * 4;
    const rightEdgeIdx = (8 * w + 8) * 4;
    expect(hpOut[leftEdgeIdx]).toBeLessThan(img[leftEdgeIdx]);
    expect(hpOut[rightEdgeIdx]).toBeGreaterThan(img[rightEdgeIdx]);
    expect(
      canUseFastWebGLPath({
        ...DEFAULT_PARAMETERS,
        creative: { ...DEFAULT_PARAMETERS.creative, highPass: 40 },
      })
    ).toBe(false);

    const wcOut = applyPixelPipeline(img, w, h, {
      ...DEFAULT_PARAMETERS,
      creative: { ...DEFAULT_PARAMETERS.creative, watercolor: 75 },
    });
    expect(wcOut).toHaveLength(w * h * 4);
    // Watercolor bleeds across boundaries and pools wet pigment edges
    expect(wcOut[leftEdgeIdx]).not.toBe(img[leftEdgeIdx]);
    expect(wcOut[rightEdgeIdx]).toBeLessThan(img[rightEdgeIdx]);
    expect(
      canUseFastWebGLPath({
        ...DEFAULT_PARAMETERS,
        creative: { ...DEFAULT_PARAMETERS.creative, watercolor: 75 },
      })
    ).toBe(false);
  });
});

describe('Universal Document Units, Paper Sizes & 20,000px Capacity', () => {
  it('converts px, pt, mm, cm, and in accurately across 72 and 300 DPI and includes ISO A0-A6, B0-B5, ANSI & 20K presets', () => {
    const presetIds = new Set(UNIVERSAL_DOCUMENT_PRESETS.map((p) => p.id));
    for (const id of ['iso-a0', 'iso-a1', 'iso-a2', 'iso-a3', 'iso-a4', 'iso-b0', 'iso-b4', 'ansi-letter', 'dig-20k']) {
      expect(presetIds.has(id)).toBe(true);
    }

    expect(MAX_DOCUMENT_DIM).toBe(20000);
    // 1 in === 72 pt === 25.4 mm === 2.54 cm === 300 px @ 300 DPI
    expect(unitToPixels(1, 'in', 300)).toBe(300);
    expect(unitToPixels(72, 'pt', 300)).toBe(300);
    expect(unitToPixels(25.4, 'mm', 300)).toBe(300);
    expect(unitToPixels(2.54, 'cm', 300)).toBe(300);
    expect(unitToPixels(72, 'pt', 72)).toBe(72);

    // ISO A0 (841 x 1189 mm) and ISO A4 (210 x 297 mm) at 300 DPI
    expect(unitToPixels(841, 'mm', 300)).toBe(9933);
    expect(unitToPixels(1189, 'mm', 300)).toBe(14043);
    expect(unitToPixels(210, 'mm', 300)).toBe(2480);
    expect(unitToPixels(297, 'mm', 300)).toBe(3508);

    // Lossless physical unit conversion & 20,000px ceiling
    expect(convertLengthUnit(1, 'in', 'pt', 300)).toBeCloseTo(72, 2);
    expect(convertLengthUnit(1, 'in', 'mm', 300)).toBeCloseTo(25.4, 2);
    expect(pixelsToUnit(600, 'in', 300)).toBeCloseTo(2, 3);
    expect(unitToPixels(25000, 'px', 300)).toBe(20000);

    // Backing raster clamps extreme 20,000x20,000 blank canvas safely for memory stability
    expect(clampBlankBackingDimensions(20000, 20000)).toEqual({ width: 2048, height: 2048 });
    expect(clampBlankBackingDimensions(20000, 10000)).toEqual({ width: 2048, height: 1024 });
  });
});

describe('CAD Precision Snap Engine & Reference Lines', () => {
  const baseSnapDoc: Pick<PhotoDocument, 'width' | 'height' | 'layers' | 'guides' | 'savedPaths' | 'artboards'> = {
    width: 1000,
    height: 1000,
    guides: [{ id: 'g1', axis: 'v', position: 0.75 }],
    savedPaths: [],
    artboards: [],
    layers: [
      {
        id: 'line-a',
        name: 'Line A',
        type: 'shape',
        shapeKind: 'line',
        visible: true,
        opacity: 100,
        blendMode: 'source-over',
        locked: false,
        x: 0.2,
        y: 0.2,
        width: 0.4, // ends at (0.6, 0.2), midpoint (0.4, 0.2)
        height: 0,
      },
      {
        id: 'line-b',
        name: 'Line B',
        type: 'shape',
        shapeKind: 'line',
        visible: true,
        opacity: 100,
        blendMode: 'source-over',
        locked: false,
        x: 0.4,
        y: 0.1,
        width: 0,
        height: 0.4, // crosses Line A at (0.4, 0.2)
      },
      {
        id: 'line-diag',
        name: 'Diag Line',
        type: 'shape',
        shapeKind: 'line',
        visible: true,
        opacity: 100,
        blendMode: 'source-over',
        locked: false,
        x: 0.1,
        y: 0.8,
        width: 0.4,
        height: 0, // horizontal segment for perpendicular projection
      },
    ],
  };

  it('computes segment intersection and orthogonal segment projection cleanly', () => {
    const inter = segmentIntersection({ x: 0.2, y: 0.2 }, { x: 0.6, y: 0.2 }, { x: 0.4, y: 0.1 }, { x: 0.4, y: 0.5 });
    expect(inter).not.toBeNull();
    expect(inter!.x).toBeCloseTo(0.4, 4);
    expect(inter!.y).toBeCloseTo(0.2, 4);

    const proj = projectPointOntoSegment({ x: 0.3, y: 0.6 }, { x: 0.1, y: 0.8 }, { x: 0.5, y: 0.8 });
    expect(proj).not.toBeNull();
    expect(proj!.x).toBeCloseTo(0.3, 4);
    expect(proj!.y).toBeCloseTo(0.8, 4);
  });

  it('snaps to Endpoint, Midpoint, Intersection, Perpendicular (with rightAngleAt), Guides, Center, Grid, and respects disabled mode', () => {
    const commonCtx = {
      doc: baseSnapDoc,
      snapModes: { ...DEFAULT_SNAP_MODES, showCenterAxes: true, grid: false },
      renderWidthPx: 1000,
      renderHeightPx: 1000,
      zoom: 1,
    };

    // 1. Endpoint snap near (0.6, 0.2)
    const endSnap = computePrecisionSnap({ x: 0.596, y: 0.203 }, commonCtx);
    expect(endSnap.didSnap).toBe(true);
    expect(endSnap.kind).toBe('endpoint');
    expect(endSnap.snapped.x).toBeCloseTo(0.6, 3);
    expect(endSnap.snapped.y).toBeCloseTo(0.2, 3);

    // 2. Intersection snap at (0.4, 0.2) beats midpoint at equal point
    const interSnap = computePrecisionSnap({ x: 0.402, y: 0.202 }, commonCtx);
    expect(interSnap.didSnap).toBe(true);
    expect(interSnap.kind).toBe('intersection');
    expect(interSnap.snapped.x).toBeCloseTo(0.4, 3);
    expect(interSnap.snapped.y).toBeCloseTo(0.2, 3);
    expect(interSnap.referenceLines.length).toBeGreaterThanOrEqual(2);

    // 3. Midpoint snap on vertical Line B midpoint (0.4, 0.3)
    const midSnap = computePrecisionSnap({ x: 0.403, y: 0.302 }, commonCtx);
    expect(midSnap.didSnap).toBe(true);
    expect(midSnap.kind).toBe('midpoint');
    expect(midSnap.snapped.x).toBeCloseTo(0.4, 3);
    expect(midSnap.snapped.y).toBeCloseTo(0.3, 3);

    // 4. Perpendicular projection from anchorOrigin (0.25, 0.6) onto horizontal Line Diag y=0.8 -> foot (0.25, 0.8)
    const perpSnap = computePrecisionSnap(
      { x: 0.254, y: 0.797 },
      {
        ...commonCtx,
        snapModes: { ...commonCtx.snapModes, midpoint: false, intersection: false, endpoint: false },
        anchorOrigin: { x: 0.25, y: 0.6 },
      }
    );
    expect(perpSnap.didSnap).toBe(true);
    expect(perpSnap.kind).toBe('perpendicular');
    expect(perpSnap.snapped.x).toBeCloseTo(0.25, 3);
    expect(perpSnap.snapped.y).toBeCloseTo(0.8, 3);
    expect(perpSnap.rightAngleAt).toBeDefined();
    expect(perpSnap.referenceLines.some((r) => r.kind === 'perpendicular')).toBe(true);

    // 5. Guide snap to v=0.75 reference guide
    const guideSnap = computePrecisionSnap({ x: 0.747, y: 0.35 }, commonCtx);
    expect(guideSnap.didSnap).toBe(true);
    expect(guideSnap.kind).toBe('guide');
    expect(guideSnap.snapped.x).toBeCloseTo(0.75, 3);

    // 6. Center snap to canvas center (0.5, 0.5)
    const centerSnap = computePrecisionSnap(
      { x: 0.503, y: 0.498 },
      {
        ...commonCtx,
        snapModes: { ...commonCtx.snapModes, guides: false, intersection: false },
      }
    );
    expect(centerSnap.didSnap).toBe(true);
    expect(centerSnap.kind).toBe('center');
    expect(centerSnap.snapped.x).toBeCloseTo(0.5, 3);
    expect(centerSnap.snapped.y).toBeCloseTo(0.5, 3);

    // 7. Grid snap with 10 divisions
    const gridSnap = computePrecisionSnap(
      { x: 0.304, y: 0.696 },
      {
        ...commonCtx,
        snapModes: {
          ...commonCtx.snapModes,
          endpoint: false,
          midpoint: false,
          intersection: false,
          perpendicular: false,
          center: false,
          guides: false,
          grid: true,
          gridDivisions: 10,
        },
      }
    );
    expect(gridSnap.didSnap).toBe(true);
    expect(gridSnap.kind).toBe('grid');
    expect(gridSnap.snapped.x).toBeCloseTo(0.3, 3);
    expect(gridSnap.snapped.y).toBeCloseTo(0.7, 3);

    // 8. Disabled snap returns unmodified clamped point
    const disabledSnap = computePrecisionSnap(
      { x: 0.596, y: 0.203 },
      { ...commonCtx, snapModes: { ...commonCtx.snapModes, enabled: false } }
    );
    expect(disabledSnap.didSnap).toBe(false);
    expect(disabledSnap.kind).toBeNull();
    expect(disabledSnap.snapped.x).toBeCloseTo(0.596, 4);
  });
});

describe('Full-Stack Studio Upgrades: 20K Tiled Pyramid, OPFS, Multi-Pass WebGL2, Vector PDF/CMYK, CAD DXF/Snaps, RAW Decoder', () => {
  it('computes optimal LOD and sparse visible 512px tile window on a 20,000x20,000 canvas', () => {
    const lodOverview = selectOptimalLod(20000, 20000, 0.08, 2048);
    expect(lodOverview.scale).toBe(0.0625);

    const lodFull = selectOptimalLod(20000, 20000, 1.5, 2048);
    expect(lodFull.scale).toBe(1);
    expect(lodFull.cols).toBe(40);
    expect(lodFull.rows).toBe(40);

    const win = computeVisibleTileWindow(
      20000,
      20000,
      1.5,
      { x: 0.48, y: 0.48, width: 0.04, height: 0.04 },
      2048
    );
    expect(win.totalLodTiles).toBe(1600);
    expect(win.visibleTiles.length).toBeLessThanOrEqual(9);
    expect(win.memoryReductionPct).toBeGreaterThanOrEqual(95);

    const pyramid = new TiledImagePyramid(20000, 20000, 32);
    expect(pyramid.getStats().lods).toHaveLength(3);
  });

  it('deduplicates 50+ history states via OPFS content-addressed blobs and hydrates back cleanly', async () => {
    const sharedPayload = `data:image/png;base64,${'A'.repeat(240)}`;
    const sharedDigest = hashDataUrlContent(sharedPayload);
    expect(sharedDigest.length).toBeGreaterThan(10);

    const history = Array.from({ length: 55 }, (_, i) => ({
      id: `h-${i}`,
      label: `Step ${i}`,
      timestamp: 1000 + i,
      presetId: null,
      presetIntensity: 100,
      manualAdjustments: {},
      layers: [
        {
          id: 'l-base',
          name: 'Base',
          type: 'image' as const,
          visible: true,
          locked: false,
          opacity: 100,
          blendMode: 'source-over' as const,
          rasterDataUrl: sharedPayload,
        },
      ],
      crop: null,
    }));

    const doc: PhotoDocument = {
      id: 'doc-opfs',
      name: 'huge.png',
      originalDataUrl: sharedPayload,
      width: 4000,
      height: 3000,
      activePresetId: null,
      presetIntensity: 100,
      manualAdjustments: {},
      layers: [
        {
          id: 'l-base',
          name: 'Base',
          type: 'image',
          visible: true,
          locked: false,
          opacity: 100,
          blendMode: 'source-over',
          rasterDataUrl: sharedPayload,
        },
      ],
      selectedLayerId: 'l-base',
      crop: null,
      transform: { ...DEFAULT_TRANSFORM },
      history,
      historyIndex: 54,
      createdAt: 1000,
      updatedAt: 2000,
    };

    const dehydrated = await dehydrateDocumentWithOpfs(doc);
    expect(dehydrated.originalDataUrl.startsWith(BLOB_TOKEN_PREFIX)).toBe(true);
    expect(dehydrated.history.length).toBe(50);
    expect(dehydrated.layers[0].rasterDataUrl).toBe(dehydrated.originalDataUrl);

    const hydrated = await hydrateDocumentFromOpfs(dehydrated);
    expect(hydrated.originalDataUrl).toBe(sharedPayload);
    expect(hydrated.layers[0].rasterDataUrl).toBe(sharedPayload);
    expect(hydrated.history[49].layers[0].rasterDataUrl).toBe(sharedPayload);
  });

  it('enables multi-pass WebGL2 for spatial/lens controls and tracks worker cancellation tokens', () => {
    const clarityParams = { ...DEFAULT_PARAMETERS, clarity: 30, sharpen: 25 };
    expect(canUseFastWebGLPath(clarityParams)).toBe(false);
    expect(canUseMultiPassWebGLPath(clarityParams)).toBe(true);

    const watercolorParams = {
      ...DEFAULT_PARAMETERS,
      creative: { ...DEFAULT_PARAMETERS.creative, watercolor: 40 },
    };
    expect(canUseMultiPassWebGLPath(watercolorParams)).toBe(false);

    const t1 = supersedeWorkerScope('canvas-grade');
    const t2 = supersedeWorkerScope('canvas-grade');
    expect(t2).toBe(t1 + 1);
  });

  it('computes FOGRA39 CMYK separation under 300% ink limit and generates vector PDF 1.4 prepress boxes', async () => {
    const richBlack = rgbToCmykFogra39(0, 0, 0);
    expect(richBlack.c + richBlack.m + richBlack.y + richBlack.k).toBeLessThanOrEqual(3.001);
    const preview = cmykFogra39ToSrgbPreview(richBlack);
    expect(preview[0]).toBeLessThan(30);

    const mockCanvas = {
      width: 400,
      height: 300,
      toBlob: (cb: (b: Blob | null) => void) =>
        cb(new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xd9])], { type: 'image/jpeg' })),
    } as unknown as HTMLCanvasElement;

    const pdfBlob = await encodeVectorPrintPdf({
      rasterCanvas: mockCanvas,
      widthPt: 595.28,
      heightPt: 841.89,
      bleedMm: 3,
      cropMarks: true,
      registrationMarks: true,
      colorCalibrationBar: true,
      captionText: 'Archival Proof Sheet',
      iccProfile: 'cmyk-fogra39',
      vectorLayers: [
        {
          id: 'v-rect',
          name: 'Frame',
          type: 'shape',
          shapeKind: 'rectangle',
          visible: true,
          locked: false,
          opacity: 100,
          blendMode: 'source-over',
          x: 0.1,
          y: 0.1,
          width: 0.5,
          height: 0.4,
          strokeColor: '#ff0000',
          strokeWidth: 2,
          fillColor: '#00ff00',
        },
      ],
    });
    const pdfText = await pdfBlob.text();
    expect(pdfText).toContain('%PDF-1.4');
    expect(pdfText).toContain('/MediaBox');
    expect(pdfText).toContain('/BleedBox');
    expect(pdfText).toContain('/TrimBox');
    expect(pdfText).toContain('/Helvetica');
    expect(pdfText).toContain('Archival Proof Sheet');
  });

  it('snaps Quadrant, Tangent, Polar Ray, and Smart Spacing and round-trips AutoCAD ASCII DXF', () => {
    const cadDoc: Pick<PhotoDocument, 'width' | 'height' | 'layers' | 'guides' | 'savedPaths' | 'artboards'> = {
      width: 1000,
      height: 1000,
      guides: [],
      savedPaths: [],
      artboards: [],
      layers: [
        {
          id: 'circle-1',
          name: 'Circle',
          type: 'shape',
          shapeKind: 'circle',
          visible: true,
          locked: false,
          opacity: 100,
          blendMode: 'source-over',
          x: 0.3,
          y: 0.3,
          width: 0.4,
          height: 0.4, // center (0.5, 0.5), r=0.2 -> east quadrant (0.7, 0.5)
        },
        {
          id: 'box-a',
          name: 'Box A',
          type: 'shape',
          shapeKind: 'rectangle',
          visible: true,
          locked: false,
          opacity: 100,
          blendMode: 'source-over',
          x: 0.1,
          y: 0.1,
          width: 0.1,
          height: 0.1,
        },
        {
          id: 'box-b',
          name: 'Box B',
          type: 'shape',
          shapeKind: 'rectangle',
          visible: true,
          locked: false,
          opacity: 100,
          blendMode: 'source-over',
          x: 0.25, // gap = 0.05
          y: 0.1,
          width: 0.1,
          height: 0.1,
        },
      ],
    };

    const quadSnap = computePrecisionSnap(
      { x: 0.703, y: 0.502 },
      {
        doc: cadDoc,
        snapModes: { ...DEFAULT_SNAP_MODES, grid: false },
        renderWidthPx: 1000,
        renderHeightPx: 1000,
        zoom: 1,
      }
    );
    expect(quadSnap.didSnap).toBe(true);
    expect(quadSnap.kind).toBe('quadrant');
    expect(quadSnap.snapped.x).toBeCloseTo(0.7, 3);
    expect(quadSnap.snapped.y).toBeCloseTo(0.5, 3);

    const tanSnap = computePrecisionSnap(
      { x: 0.698, y: 0.502 },
      {
        doc: cadDoc,
        snapModes: { ...DEFAULT_SNAP_MODES, quadrant: false, endpoint: false, midpoint: false, grid: false },
        anchorOrigin: { x: 0.7, y: 0.1 },
        renderWidthPx: 1000,
        renderHeightPx: 1000,
        zoom: 1,
      }
    );
    expect(tanSnap.didSnap).toBe(true);
    expect(tanSnap.kind).toBe('tangent');

    const polarSnap = computePrecisionSnap(
      { x: 0.698, y: 0.699 },
      {
        doc: cadDoc,
        snapModes: {
          ...DEFAULT_SNAP_MODES,
          endpoint: false,
          midpoint: false,
          intersection: false,
          quadrant: false,
          tangent: false,
          center: false,
          guides: false,
          polar: true,
          polarStepDeg: 45,
        },
        anchorOrigin: { x: 0.5, y: 0.5 },
        renderWidthPx: 1000,
        renderHeightPx: 1000,
        zoom: 1,
      }
    );
    expect(polarSnap.didSnap).toBe(true);
    expect(polarSnap.kind).toBe('polar');
    expect(polarSnap.referenceLines.some((r) => r.kind === 'polar')).toBe(true);

    const dxfDoc: PhotoDocument = {
      id: 'dxf-doc',
      name: 'cad.dxf',
      originalDataUrl: 'data:image/png;base64,iVBORw0KGgo=',
      width: 1000,
      height: 1000,
      activePresetId: null,
      presetIntensity: 100,
      manualAdjustments: {},
      layers: cadDoc.layers,
      selectedLayerId: 'circle-1',
      crop: null,
      transform: { ...DEFAULT_TRANSFORM },
      history: [],
      historyIndex: 0,
      createdAt: 1000,
      updatedAt: 1000,
      savedPaths: [
        {
          id: 'p1',
          name: 'CAD Polyline',
          closed: true,
          createdAt: 1000,
          points: [
            { x: 0.2, y: 0.2 },
            { x: 0.8, y: 0.2 },
            { x: 0.5, y: 0.7 },
          ],
        },
      ],
    };

    const dxfText = exportDocumentToDxf(dxfDoc);
    expect(dxfText).toContain('ENTITIES');
    expect(dxfText).toContain('CIRCLE');
    expect(dxfText).toContain('LWPOLYLINE');

    const imported = parseDxfEntities(dxfText, 'cad.dxf');
    expect(imported.layers.length).toBeGreaterThanOrEqual(2);
    expect(imported.layers.some((l) => l.shapeKind === 'circle')).toBe(true);
    expect(imported.savedPaths.length).toBeGreaterThanOrEqual(1);
  });

  it('parses binary TIFF/RAW IFD0 + ExifIFD metadata headers and demosaics Bayer CFA arrays', () => {
    // Construct real Little-Endian TIFF container: header (8 bytes) + IFD0 (8..110) + Strings + ExifIFD
    const buf = new ArrayBuffer(256);
    const view = new DataView(buf);
    const bytes = new Uint8Array(buf);

    // 'II' + 42 + IFD0 offset = 8
    view.setUint16(0, 0x4949, false);
    view.setUint16(2, 42, true);
    view.setUint32(4, 8, true);

    const ifd0Offset = 8;
    const entries = 6;
    view.setUint16(ifd0Offset, entries, true);
    const writeIfd = (idx: number, tag: number, type: number, count: number, val: number) => {
      const off = ifd0Offset + 2 + idx * 12;
      view.setUint16(off, tag, true);
      view.setUint16(off + 2, type, true);
      view.setUint32(off + 4, count, true);
      view.setUint32(off + 8, val, true);
    };

    // Place strings at offset 120 ('SONY\0') and 130 ('ILCE-7RV\0')
    bytes.set([83, 79, 78, 89, 0], 120);
    bytes.set([73, 76, 67, 69, 45, 55, 82, 86, 0], 130);

    writeIfd(0, 0x0100, 4, 1, 6000); // ImageWidth
    writeIfd(1, 0x0101, 4, 1, 4000); // ImageLength
    writeIfd(2, 0x0102, 3, 1, 14); // BitsPerSample
    writeIfd(3, 0x010f, 2, 5, 120); // Make
    writeIfd(4, 0x0110, 2, 9, 130); // Model
    writeIfd(5, 0x8769, 4, 1, 160); // ExifIFDPointer -> 160
    view.setUint32(ifd0Offset + 2 + entries * 12, 0, true);

    // ExifIFD at 160 with ISOSpeedRatings = 800
    view.setUint16(160, 1, true);
    view.setUint16(162, 0x8827, true);
    view.setUint16(164, 3, true);
    view.setUint32(166, 1, true);
    view.setUint32(170, 800, true);
    view.setUint32(174, 0, true);

    const parsed = parseRawContainerMetadata(bytes, 'studio.arw');
    expect(parsed.container).toBe('tiff-le');
    expect(parsed.make).toBe('SONY');
    expect(parsed.model).toBe('ILCE-7RV');
    expect(parsed.width).toBe(6000);
    expect(parsed.height).toBe(4000);
    expect(parsed.bitsPerSample).toBe(14);
    expect(parsed.iso).toBe(800);

    // Bilinear Bayer CFA RGGB demosaic on 4x4 8-bit synthetic frame
    const bayer = new Uint8Array([
      220, 120, 220, 120,
      120, 40, 120, 40,
      220, 120, 220, 120,
      120, 40, 120, 40,
    ]);
    const rgba = demosaicBayerRawPreview(bayer, 0, 4, 4, 8, true);
    expect(rgba).toHaveLength(4 * 4 * 4);
    expect(rgba[0]).toBeGreaterThan(rgba[2]); // Warm red response exceeds blue
  });
});

describe('Adobe Photoshop Universal Parity: 27 Blend Modes, Blend If, Smart Filters, Mesh/Puppet Warp, PatchMatch, CIELAB Color Range & PSD/RAW', () => {
  it('supports all 27 Photoshop blend modes, Canvas2D fallback mapping, and Blend If gray-range clipping', () => {
    expect(PHOTOSHOP_BLEND_MODES).toHaveLength(27);
    expect(toCanvas2dBlendMode('vivid-light')).toBe('hard-light');
    expect(toCanvas2dBlendMode('linear-dodge')).toBe('lighter');
    expect(toCanvas2dBlendMode('subtract')).toBe('difference');
    expect(toCanvas2dBlendMode('dissolve')).toBe('source-over');

    const w = 8;
    const h = 8;
    const bottom = makeSyntheticBuffer(w, h, [120, 80, 40, 255]);
    const top = makeSyntheticBuffer(w, h, [200, 160, 120, 255]);

    const subtracted = blendRgbaBuffersWithBlendIf(bottom, top, w, h, 'subtract', 1);
    expect(subtracted[0]).toBe(0);

    const divided = blendRgbaBuffersWithBlendIf(bottom, top, w, h, 'divide', 1);
    expect(divided[0]).toBeGreaterThan(140);

    const hardMixed = blendRgbaBuffersWithBlendIf(bottom, top, w, h, 'hard-mix', 1);
    expect([0, 255]).toContain(hardMixed[0]);

    const dissolved = blendRgbaBuffersWithBlendIf(bottom, top, w, h, 'dissolve', 0.5);
    let sawZeroAlphaOrTop = 0;
    for (let i = 0; i < w * h; i++) {
      if (dissolved[i * 4] === 200 || dissolved[i * 4] === 120) sawZeroAlphaOrTop++;
    }
    expect(sawZeroAlphaOrTop).toBe(w * h);

    // Blend If clips out dark half (luminance ~30) when grayMin = 120
    const splitTop = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const p = (y * w + x) * 4;
        const v = x < 4 ? 30 : 230;
        splitTop[p] = v;
        splitTop[p + 1] = v;
        splitTop[p + 2] = v;
        splitTop[p + 3] = 255;
      }
    }
    const blendIfOut = blendRgbaBuffersWithBlendIf(bottom, splitTop, w, h, 'source-over', 1, {
      enabled: true,
      grayMin: 120,
      grayMax: 255,
      underMin: 0,
      underMax: 255,
      feather: 10,
    });
    // Left dark pixels preserve bottom blue/warm base (120,80,40) while right bright pixels take top 230
    expect(blendIfOut[0]).toBe(120);
    expect(blendIfOut[5 * 4]).toBe(230);
  });

  it('executes non-destructive Smart Filters (Gaussian Blur, Unsharp Mask, High Pass, Denoise, Radial Blur, Oil Paint)', () => {
    const w = 16;
    const h = 16;
    const stepImg = makeSyntheticBuffer(w, h, [50, 50, 50, 255]);
    for (let y = 0; y < h; y++) {
      for (let x = 8; x < w; x++) {
        const p = (y * w + x) * 4;
        stepImg[p] = 210;
        stepImg[p + 1] = 210;
        stepImg[p + 2] = 210;
      }
    }
    const filtered = applySmartFiltersBuffer(stepImg, w, h, [
      { id: 'sf1', kind: 'unsharp-mask', name: 'Unsharp Mask', enabled: true, amount: 70, radius: 2 },
      { id: 'sf2', kind: 'oil-paint', name: 'Oil Paint', enabled: true, amount: 40 },
      { id: 'sf3', kind: 'gaussian-blur', name: 'Gaussian Blur', enabled: false, amount: 80 },
    ]);
    expect(filtered).toHaveLength(w * h * 4);
    expect(filtered[(8 * w + 8) * 4]).toBeGreaterThanOrEqual(200);
    expect(filtered[(8 * w + 2) * 4]).toBeLessThan(80);

    const hpOnly = applySmartFiltersBuffer(stepImg, w, h, [
      { id: 'sf4', kind: 'high-pass', name: 'High Pass', enabled: true, amount: 80, radius: 2 },
    ]);
    expect(hpOnly[(8 * w + 2) * 4]).toBeGreaterThan(100);
  });

  it('performs bicubic Envelope Mesh Warp and Multi-Pin Puppet Warp deformation cleanly', () => {
    const grid = createDefaultMeshWarpGrid(3, 3);
    expect(isMeshWarpIdentity(grid)).toBe(true);

    const w = 16;
    const h = 16;
    const topBand = makeSyntheticBuffer(w, h, [20, 20, 20, 255]);
    for (let y = 0; y < 8; y++) {
      for (let x = 0; x < w; x++) {
        const p = (y * w + x) * 4;
        topBand[p] = 240;
      }
    }

    const identityOut = applyMeshWarpBuffer(topBand, w, h, grid);
    expect(identityOut[0]).toBe(240);

    // Shift interior control row r=1 (v=0.333) downward by +0.34 so upper red band displaces into y=9 row
    const archedGrid = {
      ...grid,
      points: grid.points.map((pt, idx) => (idx >= 4 && idx < 8 ? { x: pt.x, y: pt.y + 0.34 } : pt)),
    };
    expect(isMeshWarpIdentity(archedGrid)).toBe(false);
    const warpedMesh = applyMeshWarpBuffer(topBand, w, h, archedGrid);
    expect(warpedMesh[(9 * w + 8) * 4]).toBeGreaterThan(120);

    const puppetOut = applyPuppetWarpBuffer(
      topBand,
      w,
      h,
      [{ id: 'p1', x: 0.5, y: 0.25, dx: 0, dy: 0.35, rotationDeg: 18 }],
      40
    );
    expect(puppetOut[(10 * w + 8) * 4]).toBeGreaterThan(150);
  });

  it('runs PatchMatch Content-Aware Inpaint & CIELAB perceptual Color Range selection', () => {
    const w = 18;
    const h = 18;
    const textured = makeSyntheticBuffer(w, h, [65, 140, 220, 255]);
    // Corrupt interior rectangle with bright red artifact
    for (let y = 6; y < 12; y++) {
      for (let x = 6; x < 12; x++) {
        const p = (y * w + x) * 4;
        textured[p] = 250;
        textured[p + 1] = 10;
        textured[p + 2] = 10;
      }
    }
    const patched = removeObjectInpaintBuffer(textured, w, h, {
      x: 0.32,
      y: 0.32,
      width: 0.36,
      height: 0.36,
      shape: 'rect',
    });
    // Center hole pixel recovers surrounding cool blue palette (b > r)
    const center = (9 * w + 9) * 4;
    expect(patched[center + 2]).toBeGreaterThan(patched[center]);

    // Color Range separates left blue pixels from right orange pixels
    const splitImg = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const p = (y * w + x) * 4;
        if (x < 9) {
          splitImg[p] = 65;
          splitImg[p + 1] = 140;
          splitImg[p + 2] = 225;
        } else {
          splitImg[p] = 235;
          splitImg[p + 1] = 120;
          splitImg[p + 2] = 35;
        }
        splitImg[p + 3] = 255;
      }
    }
    const rangeRes = computeColorRangeMaskBuffer(splitImg, w, h, [65, 140, 225], 50, false);
    expect(rangeRes.mask[9 * w + 3]).toBe(1);
    expect(rangeRes.mask[9 * w + 14]).toBe(0);
    expect(rangeRes.matteRgba[(9 * w + 3) * 4]).toBeGreaterThan(220);
    expect(rangeRes.matteRgba[(9 * w + 14) * 4]).toBeLessThan(20);
    expect(rangeRes.selection.shape).toBe('wand');
    expect(rangeRes.selection.width).toBeLessThanOrEqual(0.55);
  });

  it('round-trips extended 27 Photoshop blend keys and Blend If luminance ranges inside PSD binary layers', async () => {
    const w = 4;
    const h = 4;
    const flat = makeSyntheticBuffer(w, h, [180, 120, 90, 255]);
    const layerPixels = makeSyntheticBuffer(w, h, [40, 200, 140, 255]);

    const psdBlob = encodeDocumentToPsd(w, h, flat, [
      {
        name: 'Vivid Matte Layer',
        visible: true,
        opacity: 82,
        blendMode: 'vivid-light',
        blendIf: {
          enabled: true,
          grayMin: 32,
          grayMax: 210,
          underMin: 16,
          underMax: 240,
          feather: 12,
        },
        width: w,
        height: h,
        pixels: layerPixels,
      },
    ]);

    const parsed = await parsePsdToDocument(await psdBlob.arrayBuffer(), 'roundtrip.psd');
    expect(parsed.width).toBe(w);
    expect(parsed.height).toBe(h);
    expect(parsed.layers).toHaveLength(1);
    expect(parsed.layers[0].blendMode).toBe('vivid-light');
    expect(parsed.layers[0].blendIf?.grayMin).toBe(32);
    expect(parsed.layers[0].blendIf?.grayMax).toBe(210);
    expect(parsed.layers[0].blendIf?.underMin).toBe(16);
    expect(parsed.layers[0].blendIf?.underMax).toBe(240);
  });

  it('decodes DNG AsShotNeutral white balance gains, estimates 8/16/32-bit footprint, and detects universal runtime', () => {
    const buf = new ArrayBuffer(256);
    const view = new DataView(buf);
    view.setUint16(0, 0x4949, false);
    view.setUint16(2, 42, true);
    view.setUint32(4, 8, true);

    view.setUint16(8, 1, true);
    // Tag 0xc628 (AsShotNeutral), Type 5 (RATIONAL), Count 3, Offset 100
    view.setUint16(10, 0xc628, true);
    view.setUint16(12, 5, true);
    view.setUint32(14, 3, true);
    view.setUint32(18, 100, true);
    view.setUint32(22, 0, true);

    // Rational triplets: [0.5, 1.0, 0.8] -> gains [2.0, 1.0, 1.25]
    view.setUint32(100, 1, true); view.setUint32(104, 2, true);
    view.setUint32(108, 1, true); view.setUint32(112, 1, true);
    view.setUint32(116, 4, true); view.setUint32(120, 5, true);

    const dngMeta = parseRawContainerMetadata(new Uint8Array(buf), 'cinema.dng');
    expect(dngMeta.asShotNeutral).toBeDefined();
    expect(dngMeta.asShotNeutral![0]).toBeCloseTo(2.0, 2);
    expect(dngMeta.asShotNeutral![1]).toBeCloseTo(1.0, 2);
    expect(dngMeta.asShotNeutral![2]).toBeCloseTo(1.25, 2);

    expect(detectUniversalRuntime()).toBe('web-browser');
    expect(estimateDocumentFootprintMb(1024, 1024, 1, 8)).toBe(4);
    expect(estimateDocumentFootprintMb(1024, 1024, 1, 16)).toBe(8);
    expect(estimateDocumentFootprintMb(1024, 1024, 1, 32)).toBe(16);
  });
});

describe('Next-Tier Photoshop Parity: 32-bit Float/ICC, Sparse 256px Tile Pyramid, Seam Carving, Face Liquify, Bezier Exclude, HDR & Stylus', () => {
  it('runs 16/32-bit float linear light grading with TPDF dithering and simulates ProPhoto RGB & US SWOP v2 CMYK proofs', () => {
    const src = makeSyntheticBuffer(16, 16, [120, 85, 60, 255]);
    const graded32 = applyFloatLinearGradingBuffer(src, 16, 16, {
      bitDepth: 32,
      exposureEv: 0.75,
      highlightCompress: 0.25,
      shadowLift: 0.1,
    });
    expect(graded32).toHaveLength(src.length);
    // Exposure lift raises luminance cleanly while preserving alpha
    expect(graded32[0]).toBeGreaterThan(src[0] + 20);
    expect(graded32[3]).toBe(255);

    const proPhotoBuf = makeSyntheticBuffer(4, 4, [200, 90, 50, 255]);
    applyProPhotoRgbProof(proPhotoBuf);
    expect(proPhotoBuf[0]).toBeGreaterThan(200);

    const cmyk = rgbToCmykSwopV2(12, 12, 12);
    expect(cmyk.c + cmyk.m + cmyk.y + cmyk.k).toBeLessThanOrEqual(2.81);

    const swopBuf = makeSyntheticBuffer(4, 4, [0, 255, 255, 255]);
    applyCmykSwopProof(swopBuf);
    // Out-of-gamut electric cyan compresses inside SWOP paper/ink limits
    expect(swopBuf[2]).toBeLessThan(245);

    const profileBuf = makeSyntheticBuffer(4, 4, [220, 120, 80, 255]);
    applyIccColorProfileToPixels(profileBuf, 'cmyk-swop');
    expect(profileBuf[0]).toBeLessThan(240);
  });

  it('allocates sparse 256px virtual tiles, skips transparent blocks, generates 2x mipmaps & estimates 20k x 20k geometry', () => {
    const geom = estimateTilePyramidGeometry(20000, 20000);
    expect(geom.tileSize).toBe(256);
    expect(geom.cols).toBe(79);
    expect(geom.rows).toBe(79);
    expect(geom.mipLevels).toBe(7);
    expect(geom.recommendedTiledMode).toBe(true);

    const pyr = new VirtualTilePyramid(512, 512, 256);
    expect(pyr.selectMipLevelForZoom(1.0)).toBe(0);
    expect(pyr.selectMipLevelForZoom(0.4)).toBeGreaterThanOrEqual(1);

    // Top-left 256x256 opaque, remaining 3 quadrants completely transparent
    const canvasBuf = makeSyntheticBuffer(512, 512, [0, 0, 0, 0]);
    for (let y = 0; y < 256; y++) {
      for (let x = 0; x < 256; x++) {
        const p = (y * 512 + x) * 4;
        canvasBuf[p] = 180;
        canvasBuf[p + 1] = 110;
        canvasBuf[p + 2] = 70;
        canvasBuf[p + 3] = 255;
      }
    }
    pyr.ingestRgbaBuffer(canvasBuf, 512, 512);
    const stats = pyr.getStats();
    expect(stats.totalPossibleBaseTiles).toBe(4);
    // 1 base tile (L0) + 1 downsampled mip tile (L1) = 2 tiles, skipping the 3 transparent quadrants
    expect(stats.allocatedTiles).toBe(2);

    const sample = pyr.readRegionRgba(10, 10, 2, 2, 0);
    expect(sample[0]).toBe(180);
    expect(sample[3]).toBe(255);

    const visible = pyr.getVisibleTiles({ x: 0, y: 0, width: 0.45, height: 0.45 }, 0);
    expect(visible).toEqual([{ mipLevel: 0, tx: 0, ty: 0 }]);
  });

  it('performs Content-Aware Scale seam carving (shrink & expand), Liquify Reconstruct brush & Face-Aware Liquify', () => {
    const w = 24;
    const h = 16;
    const scene = makeSyntheticBuffer(w, h, [40, 80, 130, 255]);
    // Put a high-contrast skin-toned subject pillar in the middle (x: 9..14)
    for (let y = 2; y < 14; y++) {
      for (let x = 9; x < 15; x++) {
        const p = (y * w + x) * 4;
        scene[p] = 215;
        scene[p + 1] = 148;
        scene[p + 2] = 112;
      }
    }

    const shrunk = contentAwareScaleBuffer(scene, w, h, 18, 16, true);
    expect(shrunk.width).toBe(18);
    expect(shrunk.height).toBe(16);
    // Skin-toned subject pixels survive seam removal intact
    let skinCount = 0;
    for (let i = 0; i < shrunk.pixels.length; i += 4) {
      if (shrunk.pixels[i] > 190 && shrunk.pixels[i + 2] < 130) skinCount++;
    }
    expect(skinCount).toBeGreaterThanOrEqual(60);

    const expanded = contentAwareScaleBuffer(scene, w, h, 30, 18, true);
    expect(expanded.width).toBe(30);
    expect(expanded.height).toBe(18);

    // Liquify Reconstruct blends warped buffer back toward orig inside radius
    const orig = makeSyntheticBuffer(16, 16, [50, 100, 150, 255]);
    const warped = makeSyntheticBuffer(16, 16, [210, 40, 40, 255]);
    const reconstructed = reconstructLiquifyBuffer(warped, orig, 16, 16, 0.5, 0.5, 0.35, 1.0);
    const centerP = (8 * 16 + 8) * 4;
    expect(reconstructed[centerP]).toBeLessThan(warped[centerP]);
    expect(reconstructed[0]).toBe(210); // outside radius untouched

    // Face-Aware Liquify shifts texture around eye/jaw zones when active
    const faceCheck = new Uint8ClampedArray(32 * 32 * 4);
    for (let y = 0; y < 32; y++) {
      for (let x = 0; x < 32; x++) {
        const p = (y * 32 + x) * 4;
        faceCheck[p] = (x * 8) & 255;
        faceCheck[p + 1] = (y * 8) & 255;
        faceCheck[p + 2] = 128;
        faceCheck[p + 3] = 255;
      }
    }
    const faceOut = applyFaceAwareLiquifyBuffer(faceCheck, 32, 32, {
      eyeSize: 80,
      smile: 65,
      jawline: -50,
    });
    expect(faceOut).toHaveLength(faceCheck.length);
    let diffPixels = 0;
    for (let i = 0; i < faceCheck.length; i += 4) {
      if (faceOut[i] !== faceCheck[i] || faceOut[i + 1] !== faceCheck[i + 1]) diffPixels++;
    }
    expect(diffPixels).toBeGreaterThan(20);
  });

  it('computes Bezier Exclude (XOR) path boolean, Radiance 32-bit .hdr RGBE round-trip, PSD pmMD metadata & stylus eraser telemetry', async () => {
    const rectA = [
      { x: 0.1, y: 0.2 },
      { x: 0.6, y: 0.2 },
      { x: 0.6, y: 0.7 },
      { x: 0.1, y: 0.7 },
    ];
    const rectB = [
      { x: 0.4, y: 0.2 },
      { x: 0.9, y: 0.2 },
      { x: 0.9, y: 0.7 },
      { x: 0.4, y: 0.7 },
    ];
    const excluded = combineVectorPathsBoolean(rectA, rectB, 'exclude', 100);
    expect(excluded.length).toBeGreaterThanOrEqual(4);

    expect(isHdrFilename('sunset.hdr')).toBe(true);
    expect(isHdrFilename('studio.rgbe')).toBe(true);
    const hdrSrc = makeSyntheticBuffer(8, 8, [210, 140, 90, 255]);
    const hdrBlob = encodeRgbaToRadianceHdr(hdrSrc, 8, 8);
    const hdrDecoded = decodeRadianceHdrBuffer(await hdrBlob.arrayBuffer());
    expect(hdrDecoded.width).toBe(8);
    expect(hdrDecoded.height).toBe(8);
    expect(hdrDecoded.previewDataUrl.startsWith('data:image/bmp;base64,')).toBe(true);

    // PSD pmMD round-trip preserves layer effects (drop shadow) and live text metadata
    const w = 6;
    const h = 6;
    const flat = makeSyntheticBuffer(w, h, [100, 120, 140, 255]);
    const psdBlob = encodeDocumentToPsd(w, h, flat, [
      {
        name: 'Hero Headline',
        visible: true,
        opacity: 92,
        blendMode: 'screen',
        effects: {
          dropShadow: { enabled: true, offsetX: 4, offsetY: 6, blur: 10, color: '#000000', opacity: 75 },
        },
        textMeta: {
          content: 'MASTER TITLE',
          fontFamily: 'Outfit',
          fontSize: 72,
          color: '#fef08a',
        },
        width: w,
        height: h,
        pixels: flat,
      },
    ]);
    const parsedPsd = await parsePsdToDocument(await psdBlob.arrayBuffer(), 'deep-meta.psd');
    expect(parsedPsd.layers[0].type).toBe('text');
    expect(parsedPsd.layers[0].textContent).toBe('MASTER TITLE');
    expect(parsedPsd.layers[0].effects?.dropShadow?.enabled).toBe(true);
    expect(parsedPsd.layers[0].effects?.dropShadow?.blur).toBe(10);

    // Hardware Stylus Eraser Tail detection (Windows Ink / Wintab / Android Stylus)
    const tipTel = readStylusPointerTelemetry({ pointerType: 'pen', buttons: 1, pressure: 0.6, tiltX: 12, tiltY: -4 });
    expect(tipTel.isPen).toBe(true);
    expect(tipTel.isEraserTail).toBe(false);

    const eraserTel1 = readStylusPointerTelemetry({ pointerType: 'pen', buttons: 32, pressure: 0.8 });
    expect(eraserTel1.isEraserTail).toBe(true);
    const eraserTel2 = readStylusPointerTelemetry({ pointerType: 'pen', button: 5, pressure: 0.5 });
    expect(eraserTel2.isEraserTail).toBe(true);
  });
});








