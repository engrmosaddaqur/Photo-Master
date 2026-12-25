import { describe, expect, it } from 'vitest';
import * as UTIF from 'utif2';
import {
  encodeDocumentToPsd,
  isPsdFilename,
  parsePsdToDocument,
} from '../services/proFormats';
import { decodeLinearRawToRgba, decodeTiffOrDngWithUtif2 } from '../services/rawDecoder';
import {
  clusterBackgroundPaletteLab,
  decontaminateAlphaEdges,
  fastGuidedFilterGray,
  resizeRgbaBufferHighQuality,
} from '../services/highSpeedEngine';
import { removeBackgroundBuffer } from '../services/pixelTools';
import { computeSubjectSegmentationMask } from '../services/selectEngine';
import {
  hasExternalMattingBackend,
  refineHairEdgeMattingBuffer,
  registerExternalMattingBackend,
  restoreArchiveFilmBuffer,
} from '../services/localNeuralModels';
import { applyNoiseAndSharpenBuffer } from '../services/generativeOffline';

function makeSolid(w: number, h: number, r: number, g: number, b: number, a = 255): Uint8ClampedArray {
  const buf = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    buf[i * 4] = r;
    buf[i * 4 + 1] = g;
    buf[i * 4 + 2] = b;
    buf[i * 4 + 3] = a;
  }
  return buf;
}

describe('Open-Source Engines (ag-psd, utif2, pica, CIE Lab guided matting)', () => {
  it('supports .psd and .psb extensions and round-trips multi-layer hierarchy via ag-psd', async () => {
    expect(isPsdFilename('artwork.psd')).toBe(true);
    expect(isPsdFilename('billboard.PSB')).toBe(true);
    expect(isPsdFilename('photo.jpg')).toBe(false);

    const w = 12;
    const h = 10;
    const base = makeSolid(w, h, 40, 80, 140);
    const accent = makeSolid(w, h, 240, 120, 30);
    const mask = new Uint8ClampedArray(w * h).fill(180);

    const blob = encodeDocumentToPsd(
      w,
      h,
      base,
      [
        {
          id: 'grp-1',
          name: 'Hero Group',
          layerType: 'group',
          width: w,
          height: h,
          pixels: new Uint8ClampedArray(0),
          opacity: 100,
          visible: true,
          blendMode: 'source-over',
        },
        {
          id: 'lyr-title',
          parentId: 'grp-1',
          name: 'Headline',
          layerType: 'text',
          width: w,
          height: h,
          pixels: accent,
          opacity: 90,
          visible: true,
          blendMode: 'screen',
          textMeta: {
            content: 'PHOTO MASTER',
            fontFamily: 'Inter',
            fontSize: 42,
            color: '#f8fafc',
            openTypeLigatures: true,
          },
        },
        {
          id: 'lyr-accent',
          parentId: 'grp-1',
          name: 'Warm Wash',
          layerType: 'image',
          width: w,
          height: h,
          pixels: accent,
          maskPixels: mask,
          opacity: 65,
          visible: false,
          blendMode: 'vivid-light',
          blendIf: {
            enabled: true,
            grayMin: 20,
            grayMax: 230,
            underMin: 10,
            underMax: 245,
            feather: 12,
          },
        },
        {
          id: 'lyr-base',
          name: 'Background',
          layerType: 'image',
          width: w,
          height: h,
          pixels: base,
          opacity: 100,
          visible: true,
          blendMode: 'source-over',
        },
      ],
      { dpi: 300 }
    );

    const parsed = await parsePsdToDocument(await blob.arrayBuffer(), 'layered.psd');
    expect(parsed.width).toBe(w);
    expect(parsed.height).toBe(h);
    const group = parsed.layers.find((l) => l.name === 'Hero Group');
    expect(group?.type).toBe('group');
    const wash = parsed.layers.find((l) => l.name === 'Warm Wash');
    expect(wash?.parentId).toBe(group?.id);
    expect(wash?.visible).toBe(false);
    expect(wash?.blendMode).toBe('vivid-light');
    expect(wash?.maskDataUrl).toBeTruthy();
    expect(wash?.blendIf?.grayMin).toBe(20);
    const title = parsed.layers.find((l) => l.name === 'Headline');
    expect(title?.type).toBe('text');
    expect(title?.textContent).toBe('PHOTO MASTER');
    expect(title?.openTypeLigatures).toBe(true);
    expect(parsed.layers[parsed.layers.length - 1].name).toBe('Background');
  });

  it('decodes TIFF/DNG pixel containers with utif2', () => {
    const w = 8;
    const h = 6;
    const rgba = makeSolid(w, h, 35, 165, 225, 255);
    const encoded = UTIF.encodeImage(new Uint8Array(rgba.buffer), w, h);
    const bytes = new Uint8Array(encoded);

    const decoded = decodeTiffOrDngWithUtif2(bytes);
    expect(decoded).not.toBeNull();
    expect(decoded?.width).toBe(w);
    expect(decoded?.height).toBe(h);
    expect(decoded?.rgba[0]).toBe(35);
    expect(decoded?.rgba[1]).toBe(165);
    expect(decoded?.rgba[2]).toBe(225);

    const viaRaw = decodeLinearRawToRgba(bytes, 'studio.tif');
    expect(viaRaw).not.toBeNull();
    expect(viaRaw?.width).toBe(w);
    expect(viaRaw?.height).toBe(h);
  });

  it('resizes RGBA buffers cleanly using Pica / Lanczos3 path', async () => {
    const src = makeSolid(16, 12, 120, 200, 80, 255);
    const out = await resizeRgbaBufferHighQuality(src, 16, 12, 8, 6, { filter: 'lanczos3' });
    expect(out.length).toBe(8 * 6 * 4);
    expect(out[0]).toBeCloseTo(120, 0);
    expect(out[1]).toBeCloseTo(200, 0);
    expect(out[2]).toBeCloseTo(80, 0);
  });

  it('performs CIE Lab multi-cluster cutout, guided-filter matting, defringe, and film restoration', () => {
    const w = 24;
    const h = 24;
    const img = new Uint8ClampedArray(w * h * 4);
    // Two-tone gradient backdrop (tests multi-cluster Lab palette) with saturated red center subject
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        const isSubject = x >= 8 && x <= 15 && y >= 7 && y <= 16;
        if (isSubject) {
          img[i] = 220;
          img[i + 1] = 35;
          img[i + 2] = 40;
          img[i + 3] = 255;
        } else if (y < h / 2) {
          img[i] = 235;
          img[i + 1] = 240;
          img[i + 2] = 248;
          img[i + 3] = 255;
        } else {
          img[i] = 170;
          img[i + 1] = 195;
          img[i + 2] = 225;
          img[i + 3] = 255;
        }
      }
    }

    const clusters = clusterBackgroundPaletteLab(img, w, h, 4);
    expect(clusters.length).toBeGreaterThanOrEqual(2);

    const cutout = removeBackgroundBuffer(img, w, h, 36);
    expect(cutout[(0 * w + 0) * 4 + 3]).toBe(0); // top corner removed
    expect(cutout[((h - 1) * w + (w - 1)) * 4 + 3]).toBe(0); // bottom corner removed
    expect(cutout[(12 * w + 12) * 4 + 3]).toBeGreaterThan(230); // center subject preserved

    const subj = computeSubjectSegmentationMask(img, w, h, 3);
    expect(subj.alpha[12 * w + 12]).toBeGreaterThan(0.6);
    expect(subj.alpha[0]).toBeLessThan(0.35);

    const guide = new Float32Array(w * h).fill(0.5);
    const soft = new Float32Array(w * h).fill(0.2);
    const gf = fastGuidedFilterGray(guide, soft, w, h, 2, 0.01);
    expect(gf.length).toBe(w * h);

    // Semi-transparent halo pixel decontamination
    const halo = new Uint8ClampedArray(cutout);
    const edgeIdx = (12 * w + 7) * 4;
    halo[edgeIdx] = 255;
    halo[edgeIdx + 1] = 255;
    halo[edgeIdx + 2] = 255;
    halo[edgeIdx + 3] = 128;
    const defringed = decontaminateAlphaEdges(halo, w, h, 0.8);
    expect(defringed[edgeIdx + 1]).toBeLessThan(halo[edgeIdx + 1]); // white fringe pulled toward red core

    const refinedHair = refineHairEdgeMattingBuffer(halo, w, h, 0.4, 75);
    expect(refinedHair.length).toBe(halo.length);

    // Film dust/scratch impulse healing + fade recovery
    const dusty = makeSolid(12, 12, 110, 110, 110, 255);
    dusty[(6 * 12 + 6) * 4] = 255;
    dusty[(6 * 12 + 6) * 4 + 1] = 255;
    dusty[(6 * 12 + 6) * 4 + 2] = 255;
    const healed = restoreArchiveFilmBuffer(dusty, 12, 12, { scratchHealThreshold: 25, fadeRecovery: 0 });
    expect(healed[(6 * 12 + 6) * 4]).toBe(110);

    // Separable Gaussian sharpen + bilateral denoise
    const sharp = applyNoiseAndSharpenBuffer(img, w, h, {
      amount: 100,
      radius: 2,
      threshold: 2,
      noise: 0,
      denoise: 40,
    });
    expect(sharp.length).toBe(img.length);

    // External matting backend registry
    expect(hasExternalMattingBackend()).toBe(false);
    registerExternalMattingBackend(async (rgba) => rgba);
    expect(hasExternalMattingBackend()).toBe(true);
    registerExternalMattingBackend(null);
  });
});
