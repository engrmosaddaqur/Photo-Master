import { describe, expect, it } from 'vitest';
import {
  applyFrequencySeparationBuffer,
  applyPortraitNeuralRetouchBuffer,
  generativeExpandCanvasBuffer,
  generativeFillPatchBuffer,
  restoreOldPhotoBuffer,
} from '../services/neuralRetouch';
import {
  demosaicBayerMalvar5x5,
  unpackPackedBayerSamples,
} from '../services/rawDecoder';
import {
  decodeOpenExrBuffer,
  decodeTiffBuffer,
  encodeRgbaTo16BitTiff,
  encodeRgbaToOpenExr,
  float16BitsToFloat32,
  float32ToFloat16Bits,
  parseIccProfileBinary,
} from '../services/proFormats';
import {
  applyCustomIccProfileToBuffer,
  computeTacHeatmapOverlayBuffer,
} from '../services/colorManagement';
import { encodeVectorPrintPdf } from '../export/exporter';
import { compositeLayerPairGpu } from '../preset-engine/gpuCompositor';
import {
  parseAbrBrushBinary,
  parsePatPatternBinary,
} from '../services/adobeAssetImporter';
import {
  applyEasing,
  buildMotionPresetKeyframes,
  buildOnionSkinLayers,
  encodeFramesToGif89a,
  evaluateLayerAtFrame,
} from '../services/animationEngine';
import {
  extractCoalescedStylusSamples,
  extractStylusBrushSample,
} from '../services/stylusHardware';
import { LayerItem } from '../types/editor';

function makeTestRgba(w: number, h: number, r = 180, g = 135, b = 110): Uint8ClampedArray {
  const buf = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    buf[i * 4] = r;
    buf[i * 4 + 1] = g;
    buf[i * 4 + 2] = b;
    buf[i * 4 + 3] = 255;
  }
  return buf;
}

describe('Next-Level Photoshop Core Engines', () => {
  it('applies frequency separation & neural portrait retouch cleanly', () => {
    const w = 16;
    const h = 16;
    const src = makeTestRgba(w, h, 210, 165, 138);
    // Add impulse pore/glare outlier
    src[(8 * w + 8) * 4] = 250;
    src[(8 * w + 8) * 4 + 1] = 248;
    src[(8 * w + 8) * 4 + 2] = 245;

    const fsOut = applyFrequencySeparationBuffer(src, w, h, {
      lowPassRadius: 3,
      smoothStrength: 75,
      texturePreserve: 95,
    });
    expect(fsOut.length).toBe(src.length);

    const portraitOut = applyPortraitNeuralRetouchBuffer(src, w, h, {
      skinSmooth: 70,
      eyeClarity: 55,
      teethWhiten: 45,
      glareReduce: 60,
    });
    expect(portraitOut.length).toBe(src.length);
    // Specular highlight should be attenuated
    expect(portraitOut[(8 * w + 8) * 4]).toBeLessThanOrEqual(src[(8 * w + 8) * 4]);
  });

  it('restores scratches and performs local exemplar fill & outpaint expand', () => {
    const w = 16;
    const h = 16;
    const faded = makeTestRgba(w, h, 110, 110, 110);
    // Bright scratch spike
    const scratchIdx = (6 * w + 6) * 4;
    faded[scratchIdx] = 255;
    faded[scratchIdx + 1] = 255;
    faded[scratchIdx + 2] = 255;

    const restored = restoreOldPhotoBuffer(faded, w, h, {
      scratchRemoval: 90,
      creaseHeal: 40,
      toneRestore: 50,
    });
    expect(restored[scratchIdx]).toBeLessThan(200);

    const patched = generativeFillPatchBuffer(faded, w, h, {
      selection: { x: 4, y: 4, width: 6, height: 6, shape: 'rect' },
      prompt: 'warm golden sunset',
      featherPx: 3,
    });
    expect(patched.length).toBe(faded.length);

    const expanded = generativeExpandCanvasBuffer(faded, w, h, {
      top: 4,
      right: 6,
      bottom: 4,
      left: 6,
      prompt: 'blue sky',
    });
    expect(expanded.width).toBe(w + 12);
    expect(expanded.height).toBe(h + 8);
    expect(expanded.pixels.length).toBe((w + 12) * (h + 8) * 4);
  });

  it('unpacks 12-bit packed Bayer sensor data & demosaics with Malvar 5x5', () => {
    // Pack 4 samples of 12-bit (6 bytes total: two pairs of 12-bit values)
    const packed = new Uint8Array([0xff, 0x0f, 0x80, 0x00, 0x08, 0xf0]);
    const unpacked = unpackPackedBayerSamples(packed, 0, 4, 12, true);
    expect(unpacked.length).toBe(4);
    expect(unpacked[0]).toBeGreaterThan(0.95);

    const sensorW = 8;
    const sensorH = 8;
    const bayer = new Float32Array(sensorW * sensorH).fill(0.5);
    const rgb = demosaicBayerMalvar5x5(bayer, sensorW, sensorH);
    expect(rgb.length).toBe(sensorW * sensorH * 4);
    expect(rgb[3]).toBe(255);
  });

  it('encodes & decodes IEEE-754 OpenEXR (.exr) half-float and 16-bit TIFF roundtrips', async () => {
    expect(float16BitsToFloat32(float32ToFloat16Bits(0.5))).toBeCloseTo(0.5, 2);

    const w = 6;
    const h = 4;
    const rgba = makeTestRgba(w, h, 200, 120, 64);

    const exrBlob = encodeRgbaToOpenExr(rgba, w, h);
    const exrBytes = new Uint8Array(await exrBlob.arrayBuffer());
    expect(exrBytes[0]).toBe(0x76);
    expect(exrBytes[1]).toBe(0x2f);
    const exrDecoded = decodeOpenExrBuffer(exrBytes);
    expect(exrDecoded.width).toBe(w);
    expect(exrDecoded.height).toBe(h);
    expect(exrDecoded.previewDataUrl.startsWith('data:image/bmp;base64,')).toBe(true);

    const tiffBlob = encodeRgbaTo16BitTiff(rgba, w, h);
    const tiffBytes = new Uint8Array(await tiffBlob.arrayBuffer());
    const tiffDecoded = decodeTiffBuffer(tiffBytes);
    expect(tiffDecoded.width).toBe(w);
    expect(tiffDecoded.height).toBe(h);
    expect(tiffDecoded.bitsPerSample).toBe(16);
  });

  it('parses binary ICC v2/v4 LUTs, renders TAC 300% heatmap, and embeds PDF/X-1a OutputIntents', async () => {
    // Construct minimal valid ICC binary with 'acsp' signature, 'desc' tag, and 'rXYZ' tag
    const icc = new Uint8Array(256);
    const view = new DataView(icc.buffer);
    icc.set([0x61, 0x63, 0x73, 0x70], 36); // 'acsp'
    icc.set([0x52, 0x47, 0x42, 0x20], 16); // 'RGB '
    icc.set([0x58, 0x59, 0x5a, 0x20], 20); // 'XYZ '
    view.setUint32(128, 1, false); // 1 tag
    icc.set([0x64, 0x65, 0x73, 0x63], 132); // 'desc'
    view.setUint32(136, 150, false); // offset
    view.setUint32(140, 32, false); // size
    icc.set([0x64, 0x65, 0x73, 0x63], 150); // tag type 'desc'
    view.setUint32(158, 10, false);
    const label = 'ProStudio\0';
    for (let i = 0; i < label.length; i++) icc[162 + i] = label.charCodeAt(i);

    const parsed = parseIccProfileBinary(icc);
    expect(parsed.colorSpace).toBe('RGB');
    expect(parsed.description).toContain('ProStudio');

    const px = makeTestRgba(4, 4, 20, 20, 20); // dark pixels -> high CMYK total ink!
    applyCustomIccProfileToBuffer(px, {
      gridSize: 2,
      lut3dData: [
        0, 0, 0, 0, 0, 1,
        0, 1, 0, 0, 1, 1,
        1, 0, 0, 1, 0, 1,
        1, 1, 0, 1, 1, 1,
      ],
      matrix3x3: null,
    });
    expect(px[0]).toBeGreaterThanOrEqual(0);

    const darkInk = makeTestRgba(4, 4, 0, 0, 0);
    const warnings = computeTacHeatmapOverlayBuffer(darkInk, 280);
    expect(warnings.overLimitCount).toBe(16);
    expect(warnings.maxTacPct).toBeGreaterThan(280);

    const mockRasterCanvas = {
      width: 300,
      height: 200,
      toBlob(cb: (b: Blob | null) => void) {
        cb(new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xd9])], { type: 'image/jpeg' }));
      },
    } as unknown as HTMLCanvasElement;

    const pdfBlob = await encodeVectorPrintPdf({
      rasterCanvas: mockRasterCanvas,
      widthPt: 300,
      heightPt: 200,
      iccProfile: 'cmyk-sim',
      pdfx1a: true,
    });
    const pdfText = new TextDecoder('latin1').decode(new Uint8Array(await pdfBlob.arrayBuffer()));
    expect(pdfText).toContain('/OutputIntents');
    expect(pdfText).toContain('/GTS_PDFX');
    expect(pdfText).toContain('PDF/X-1a:2001');
  });

  it('runs GPU shader / CPU fallback multi-layer Blend-If compositing', () => {
    const base = makeTestRgba(4, 4, 120, 120, 120);
    const top = makeTestRgba(4, 4, 240, 180, 60);
    const res = compositeLayerPairGpu({
      baseRgba: base,
      topRgba: top,
      width: 4,
      height: 4,
      blendMode: 'multiply',
      opacity: 80,
      blendIf: { enabled: true, grayMin: 40, grayMax: 255, underMin: 0, underMax: 255, feather: 10 },
    });
    expect(['webgl2', 'cpu']).toContain(res.backend);
    expect(res.pixels.length).toBe(64);
    expect(res.pixels[0]).toBeLessThan(125);
  });

  it('parses binary Adobe .abr brushes and .pat patterns', () => {
    const abr = new Uint8Array(64);
    const aView = new DataView(abr.buffer);
    aView.setUint16(0, 1, false); // version 1
    aView.setUint16(2, 1, false); // 1 brush
    aView.setUint16(4, 1, false); // type 1 (computed)
    aView.setUint32(6, 20, false); // size
    aView.setUint16(14, 15, false); // spacing
    aView.setUint16(16, 44, false); // diameter
    aView.setUint16(20, 75, false); // hardness

    const parsedAbr = parseAbrBrushBinary(abr, 'StudioInker.abr');
    expect(parsedAbr.version).toBe(1);
    expect(parsedAbr.brushes.length).toBe(1);
    expect(parsedAbr.brushes[0].size).toBe(44);

    const pat = new Uint8Array(64);
    const pView = new DataView(pat.buffer);
    pat.set([0x38, 0x42, 0x50, 0x54], 0); // '8BPT'
    pView.setUint32(6, 1, false); // count = 1
    pView.setUint32(10, 1, false); // ver = 1
    pView.setUint16(18, 16, false); // height
    pView.setUint16(20, 16, false); // width
    const patterns = parsePatPatternBinary(pat, 'CanvasGrain.pat');
    expect(patterns.length).toBe(1);
    expect(patterns[0].width).toBe(16);
    expect(patterns[0].previewDataUrl.startsWith('data:image/bmp;base64,')).toBe(true);
  });

  it('evaluates animation keyframes & encodes binary Animated GIF89a with NETSCAPE2.0 loop', async () => {
    const layer: LayerItem = {
      id: 'l1',
      name: 'Title',
      type: 'text',
      visible: true,
      locked: false,
      opacity: 100,
      blendMode: 'source-over',
      x: 0.1,
      y: 0.2,
      rotation: 0,
    };
    const mid = evaluateLayerAtFrame(
      layer,
      [
        { frame: 0, x: 0, opacity: 0, easing: 'linear' },
        { frame: 10, x: 1, opacity: 100, easing: 'linear' },
      ],
      5
    );
    expect(mid.x).toBeCloseTo(0.5, 3);
    expect(mid.opacity).toBe(50);

    const gifBlob = encodeFramesToGif89a(
      [
        { rgba: makeTestRgba(8, 8, 255, 100, 20), delayCs: 10 },
        { rgba: makeTestRgba(8, 8, 20, 140, 255), delayCs: 10 },
      ],
      8,
      8,
      true
    );
    const gifBytes = new Uint8Array(await gifBlob.arrayBuffer());
    const header = String.fromCharCode(...gifBytes.slice(0, 6));
    const bodyText = new TextDecoder('latin1').decode(gifBytes);
    expect(header).toBe('GIF89a');
    expect(bodyText).toContain('NETSCAPE2.0');
    expect(gifBytes[gifBytes.length - 1]).toBe(0x3b);
  });

  it('extracts stylus tilt, twist, tail eraser & coalesced events safely', () => {
    const s = extractStylusBrushSample({
      pointerType: 'pen',
      buttons: 32,
      pressure: 0.65,
      tiltX: 30,
      tiltY: 40,
      twist: 90,
      clientX: 120,
      clientY: 200,
    });
    expect(s.isStylus).toBe(true);
    expect(s.isEraserTail).toBe(true);
    expect(s.tiltMagnitudeDeg).toBeCloseTo(50, 1);
    expect(s.ellipseScaleX).toBeGreaterThan(1);
    expect(s.ellipseScaleY).toBeLessThan(1);

    const coalesced = extractCoalescedStylusSamples({
      pointerType: 'pen',
      pressure: 0.8,
      getCoalescedEvents: () => [
        { pointerType: 'pen', pressure: 0.4, clientX: 10, clientY: 10 } as unknown as PointerEvent,
        { pointerType: 'pen', pressure: 0.8, clientX: 14, clientY: 12 } as unknown as PointerEvent,
      ],
    });
    expect(coalesced.length).toBe(2);
    expect(coalesced[0].pressure).toBeCloseTo(0.4, 2);
  });

  it('supports scale interpolation, bounce/ease-out curves, 1-click motion presets, and onion-skin ghosts', () => {
    expect(applyEasing(0.5, 'ease-out')).toBeGreaterThan(0.5);
    expect(applyEasing(1, 'bounce')).toBeCloseTo(1, 5);

    const textLayer: LayerItem = {
      id: 'txt-anim',
      name: 'Motion Title',
      type: 'text',
      visible: true,
      locked: false,
      opacity: 100,
      blendMode: 'source-over',
      x: 0.5,
      y: 0.5,
      fontSize: 40,
      rotation: 0,
    };

    const kfs = buildMotionPresetKeyframes(textLayer, 'ken-burns', 24);
    expect(kfs.length).toBe(2);
    expect(kfs[1].scale).toBeCloseTo(1.14, 2);

    const scaled = evaluateLayerAtFrame(
      textLayer,
      [
        { frame: 0, scale: 1, opacity: 100, easing: 'linear' },
        { frame: 10, scale: 1.5, opacity: 100, easing: 'linear' },
      ],
      10
    );
    expect(scaled.fontSize).toBe(60);

    const spinKfs = buildMotionPresetKeyframes(textLayer, 'spin-360', 24);
    const spinMid = evaluateLayerAtFrame(textLayer, spinKfs, Math.round(spinKfs[1].frame / 2));
    expect(spinMid.rotation).toBeGreaterThan(100);

    const onionLayers = buildOnionSkinLayers(
      [textLayer],
      {
        fps: 24,
        totalFrames: 24,
        loop: true,
        onionSkin: true,
        tracks: [{ layerId: 'txt-anim', keyframes: kfs }],
      },
      5
    );
    expect(onionLayers.some((l) => l.id === 'txt-anim__onion_prev')).toBe(true);
    expect(onionLayers.some((l) => l.id === 'txt-anim__onion_next')).toBe(true);
  });
});
