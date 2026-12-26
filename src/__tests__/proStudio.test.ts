import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import {
  computeGamutWarningOverlayBuffer,
  developRawPixels,
  encodeDocumentToPsd,
  encodeDocumentToSvg,
  extractRawFilePreviewAndMetadata,
  isPsdFilename,
  isRawCameraFilename,
  isRgbOutOfCmykGamut,
  isSvgFilename,
  parsePsdToDocument,
  parseSvgToLayers,
} from '../services/proFormats';
import {
  applyLiquifyWarpBuffer,
  combineVectorPathsBoolean,
  createFrequencySeparationBuffers,
  mergeFocusStackBuffer,
  mergeHdrExposureBuffer,
  stitchPanoramaHorizontalBuffer,
} from '../services/photoshopOps';
import { decontaminateEdgeColorsBuffer } from '../services/pixelTools';
import {
  BUILTIN_BRUSH_PRESETS,
  applyPressureResponseCurve,
  parseAbrBrushFile,
} from '../services/brushLibrary';
import {
  parseWorkspaceSyncPackage,
  serializeWorkspaceSyncPackage,
} from '../services/workspaceSync';
import { getLanguageDir, translate } from '../i18n/translations';
import { BezierAnchor, PhotoDocument } from '../types/editor';

describe('Universal Pro Studio Engines (All 6 Pillars + CI)', () => {
  it('round-trips layered Adobe PSD binary (8BPS) export and import cleanly', async () => {
    const w = 16;
    const h = 16;
    const basePx = new Uint8ClampedArray(w * h * 4);
    const topPx = new Uint8ClampedArray(w * h * 4);
    for (let i = 0; i < w * h; i++) {
      const p = i * 4;
      basePx[p] = 200;
      basePx[p + 1] = 100;
      basePx[p + 2] = 50;
      basePx[p + 3] = 255;

      topPx[p] = 20;
      topPx[p + 1] = 180;
      topPx[p + 2] = 240;
      topPx[p + 3] = 200;
    }

    const blob = encodeDocumentToPsd(w, h, basePx, [
      { name: 'Sky Accent', width: w, height: h, pixels: topPx, opacity: 80, visible: true, blendMode: 'multiply' },
      { name: 'Base Layer', width: w, height: h, pixels: basePx, opacity: 100, visible: true, blendMode: 'source-over' },
    ]);
    const buf = await blob.arrayBuffer();
    const header = new TextDecoder('latin1').decode(new Uint8Array(buf).subarray(0, 4));
    expect(header).toBe('8BPS');

    const parsed = await parsePsdToDocument(buf, 'studio.psd');
    expect(parsed.width).toBe(16);
    expect(parsed.height).toBe(16);
    expect(parsed.layers.length).toBe(2);
    expect(parsed.layers[0].name).toBe('Sky Accent');
    expect(parsed.layers[0].blendMode).toBe('multiply');
    expect(parsed.layers[1].name).toBe('Base Layer');
    expect(isPsdFilename('design.PSD')).toBe(true);
  });

  it('exports and parses layered SVG vector artwork with text and shapes', async () => {
    const doc: PhotoDocument = {
      id: 'doc-svg-1',
      name: 'Poster.svg',
      originalDataUrl: 'data:image/png;base64,iVBORw0KGgo=',
      width: 1000,
      height: 800,
      activePresetId: null,
      presetIntensity: 100,
      manualAdjustments: {},
      crop: null,
      layers: [
        {
          id: 't1',
          name: 'Headline',
          type: 'text',
          visible: true,
          locked: false,
          opacity: 100,
          blendMode: 'source-over',
          textContent: 'STUDIO PRO',
          x: 0.5,
          y: 0.3,
          fontSize: 64,
          textColor: '#ffffff',
          textStrokeColor: '#000000',
          textStrokeWidth: 3,
          textWarp: 'arc',
        },
        {
          id: 's1',
          name: 'Badge',
          type: 'shape',
          visible: true,
          locked: false,
          opacity: 90,
          blendMode: 'source-over',
          shapeKind: 'rounded',
          x: 0.2,
          y: 0.5,
          width: 0.4,
          height: 0.2,
          fillColor: '#f59e0b',
        },
        {
          id: 'bg1',
          name: 'Background',
          type: 'image',
          visible: true,
          locked: false,
          opacity: 100,
          blendMode: 'source-over',
        },
      ],
      selectedLayerId: 't1',
      history: [],
      historyIndex: 0,
      createdAt: 0,
      updatedAt: 0,
    };

    const svgBlob = encodeDocumentToSvg(doc, 'data:image/png;base64,iVBORw0KGgo=');
    const svgText = await svgBlob.text();
    expect(svgText).toContain('<svg');
    expect(svgText).toContain('STUDIO PRO');
    expect(svgText).toContain('paint-order="stroke"');
    expect(isSvgFilename('logo.svg')).toBe(true);

    const parsed = await parseSvgToLayers(svgText, 'Poster.svg');
    expect(parsed.width).toBe(1000);
    expect(parsed.height).toBe(800);
    expect(parsed.originalDataUrl.startsWith('data:image/svg+xml;base64,')).toBe(true);
  });

  it('detects Camera RAW formats, extracts metadata, and develops linear RAW tonal buffer', async () => {
    expect(isRawCameraFilename('IMG_1024.CR3')).toBe(true);
    expect(isRawCameraFilename('DSC_9001.NEF')).toBe(true);
    expect(isRawCameraFilename('portrait.arw')).toBe(true);
    expect(isRawCameraFilename('photo.jpg')).toBe(false);

    const fakeRawBytes = new TextEncoder().encode('II*\x00Canon EOS R5 sensor header payload');
    const rawInfo = await extractRawFilePreviewAndMetadata(fakeRawBytes.buffer, 'IMG_1024.CR3');
    expect(rawInfo.cameraMakeModel).toContain('Canon');
    expect(rawInfo.formatLabel).toContain('CR3');
    expect(rawInfo.width).toBeGreaterThan(100);

    const src = new Uint8ClampedArray([80, 90, 100, 255, 220, 220, 220, 255]);
    const developed = developRawPixels(src, 2, 1, {
      exposureEv: 1,
      temperatureK: 6800,
      tint: 0,
      highlights: -40,
      shadows: 40,
      clarity: 20,
      blacks: 0,
    });
    expect(developed[0]).toBeGreaterThan(src[0]); // boosted exposure + warmer R
  });

  it('flags out-of-CMYK-gamut electric colors while keeping neutral colors clean', () => {
    expect(isRgbOutOfCmykGamut(0, 255, 190)).toBe(true);
    expect(isRgbOutOfCmykGamut(128, 128, 128)).toBe(false);

    const src = new Uint8ClampedArray([
      0, 255, 200, 255, // neon cyan out of CMYK gamut
      120, 110, 105, 255, // neutral brown in gamut
    ]);
    const res = computeGamutWarningOverlayBuffer(src, 2, 1);
    expect(res.outOfGamutCount).toBe(1);
    expect(res.percentage).toBe(50);
    expect(res.buffer[0]).toBe(244); // warning magenta overlay
    expect(res.buffer[4]).toBe(120); // intact neutral pixel
  });

  it('computes Vector Path Boolean Unite, Subtract, and Intersect contours', () => {
    const rectA: BezierAnchor[] = [
      { x: 0.1, y: 0.2 },
      { x: 0.6, y: 0.2 },
      { x: 0.6, y: 0.8 },
      { x: 0.1, y: 0.8 },
    ];
    const rectB: BezierAnchor[] = [
      { x: 0.4, y: 0.2 },
      { x: 0.9, y: 0.2 },
      { x: 0.9, y: 0.8 },
      { x: 0.4, y: 0.8 },
    ];

    const united = combineVectorPathsBoolean(rectA, rectB, 'unite');
    const subtracted = combineVectorPathsBoolean(rectA, rectB, 'subtract');
    const intersected = combineVectorPathsBoolean(rectA, rectB, 'intersect');

    expect(united.length).toBeGreaterThanOrEqual(3);
    expect(Math.max(...united.map((p) => p.x))).toBeGreaterThan(0.8);
    expect(Math.max(...subtracted.map((p) => p.x))).toBeLessThanOrEqual(0.45);
    expect(Math.min(...intersected.map((p) => p.x))).toBeGreaterThanOrEqual(0.35);
    expect(Math.max(...intersected.map((p) => p.x))).toBeLessThanOrEqual(0.65);
  });

  it('runs Liquify Twirl CW/CCW, Frequency Separation, HDR, Focus Stack, Panorama Stitch & Edge Decontamination', () => {
    const w = 16;
    const h = 16;
    const px = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        px[i] = x < 8 ? 220 : 40;
        px[i + 1] = y * 14;
        px[i + 2] = 160;
        px[i + 3] = x < 12 ? 255 : 0;
      }
    }

    const twirled = applyLiquifyWarpBuffer(px, w, h, [
      { x: 0.5, y: 0.5, dx: 0.1, dy: 0, radius: 0.4, mode: 'twirl-cw', strength: 0.9 },
    ]);
    expect(twirled.length).toBe(px.length);

    const freq = createFrequencySeparationBuffers(px, w, h, 3);
    expect(freq.lowFreq.length).toBe(px.length);
    expect(freq.highFreq.length).toBe(px.length);
    // Flat vertical boundary smears in lowFreq and produces offset in highFreq
    expect(freq.lowFreq[(4 * w + 7) * 4]).not.toBe(220);

    const darkFrame = new Uint8ClampedArray(w * h * 4).fill(35);
    const brightFrame = new Uint8ClampedArray(w * h * 4).fill(210);
    for (let i = 3; i < w * h * 4; i += 4) {
      darkFrame[i] = 255;
      brightFrame[i] = 255;
    }
    const hdr = mergeHdrExposureBuffer([darkFrame, brightFrame], w, h);
    expect(hdr[0]).toBeGreaterThan(40);
    expect(hdr[0]).toBeLessThan(205);

    const focus = mergeFocusStackBuffer([px, darkFrame], w, h);
    expect(focus.length).toBe(px.length);

    const pano = stitchPanoramaHorizontalBuffer([px, px], w, h, 0.25);
    expect(pano.width).toBeGreaterThan(w);
    expect(pano.height).toBe(h);

    const alphaMask = new Uint8ClampedArray(w * h).fill(180);
    const decon = decontaminateEdgeColorsBuffer(px, alphaMask, w, h);
    expect(decon.length).toBe(px.length);
  });

  it('parses .abr and JSON brush packs, maps stylus curves, round-trips .pmsync & translates RTL/BN/ES', () => {
    expect(BUILTIN_BRUSH_PRESETS.length).toBeGreaterThanOrEqual(8);
    expect(applyPressureResponseCurve(0.4, 'soft')).toBeGreaterThan(applyPressureResponseCurve(0.4, 'linear'));
    expect(applyPressureResponseCurve(0.4, 'firm')).toBeLessThan(applyPressureResponseCurve(0.4, 'linear'));

    // Minimal v2 binary .abr header with 4 brush tips
    const abrBuf = new ArrayBuffer(12);
    const view = new DataView(abrBuf);
    view.setUint16(0, 2, false);
    view.setUint16(2, 4, false);
    const parsedAbr = parseAbrBrushFile(abrBuf, 'Watercolor_Pack.abr');
    expect(parsedAbr.length).toBe(4);
    expect(parsedAbr[0].category).toBe('Watercolor Pack');

    const jsonSync = serializeWorkspaceSyncPackage({
      deviceLabel: 'Test Workstation',
      settings: {
        theme: 'dark',
        language: 'ar',
        gpuAccelerationEnabled: true,
        pressureCurve: 'soft',
        showRulers: true,
      },
      customPresets: [],
      customBrushes: parsedAbr,
      customActionMacros: [],
      projects: [],
    });
    const decodedSync = parseWorkspaceSyncPackage(jsonSync);
    expect(decodedSync.settings.language).toBe('ar');
    expect(decodedSync.settings.pressureCurve).toBe('soft');
    expect(decodedSync.customBrushes.length).toBe(4);

    expect(getLanguageDir('ar')).toBe('rtl');
    expect(getLanguageDir('bn')).toBe('ltr');
    expect(translate('bn', 'menu.file')).toBe('ফাইল');
    expect(translate('es', 'menu.filter')).toBe('Filtro');
    expect(translate('ar', 'menu.layer')).toBe('طبقة');
  });

  it('validates GitHub Actions APK and Windows EXE workflow and native packaging manifests', () => {
    const rootDir = path.resolve(__dirname, '../..');
    const androidWf = fs.readFileSync(path.join(rootDir, '.github/workflows/build-android.yml'), 'utf8');
    const windowsWf = fs.readFileSync(path.join(rootDir, '.github/workflows/build-windows.yml'), 'utf8');
    const releaseWf = fs.readFileSync(path.join(rootDir, '.github/workflows/release.yml'), 'utf8');
    const capCfg = JSON.parse(fs.readFileSync(path.join(rootDir, 'capacitor.config.json'), 'utf8'));
    const tauriCfg = JSON.parse(fs.readFileSync(path.join(rootDir, 'src-tauri/tauri.conf.json'), 'utf8'));

    expect(androidWf).toContain('npx --yes cap add android');
    expect(androidWf).toContain('npx --yes cap sync android');
    expect(androidWf).toContain('./gradlew assemble');
    expect(androidWf).toContain('PHOTO-MASTER.apk');

    expect(windowsWf).toContain('x86_64-pc-windows-msvc');
    expect(windowsWf).toContain('tauri build');
    expect(windowsWf).toContain('--bundles nsis');
    expect(windowsWf).toContain('PHOTO-MASTER-Setup.exe');

    expect(releaseWf).toContain('PHOTO-MASTER.apk');
    expect(releaseWf).toContain('PHOTO-MASTER-Setup.exe');
    expect(releaseWf).toContain('PHOTO-MASTER-Portable.exe');
    expect(releaseWf).toContain('PHOTO-MASTER-APK-and-EXE');
    expect(releaseWf).toContain('SHA256SUMS.txt');
    expect(releaseWf).toContain('contents: write');
    expect(releaseWf).toContain('branches: [ main, master ]');

    expect(capCfg.webDir).toBe('dist');
    expect(tauriCfg.bundle.targets).toContain('nsis');

    // Uploaded Neon Lens logo propagated across Android APK, Windows Tauri, HTML & PWA
    const logoPath = path.join(rootDir, 'public/assets/aistudio/Photo_Master_Neon_Lens_Icon_eea1fce2.png');
    expect(fs.existsSync(logoPath)).toBe(true);
    expect(fs.existsSync(path.join(rootDir, 'src-tauri/icons/icon.ico'))).toBe(true);
    expect(fs.existsSync(path.join(rootDir, 'src-tauri/icons/icon.png'))).toBe(true);
    expect(fs.existsSync(path.join(rootDir, 'public/apple-touch-icon.png'))).toBe(true);
    expect(fs.existsSync(path.join(rootDir, 'public/pwa-192x192.png'))).toBe(true);
    expect(fs.existsSync(path.join(rootDir, 'public/pwa-512x512.png'))).toBe(true);
    expect(fs.existsSync(path.join(rootDir, 'public/pwa-maskable-512x512.png'))).toBe(true);

    expect(androidWf).toContain('Photo_Master_Neon_Lens_Icon_eea1fce2.png');
    expect(androidWf).toContain('ic_launcher.png');
    expect(androidWf).toContain('ic_launcher_background.xml');
    expect(windowsWf).toContain('Photo_Master_Neon_Lens_Icon_eea1fce2.png');
    expect(windowsWf).toContain('PHOTO-MASTER-Portable.exe');
    expect(releaseWf).toContain('./.github/workflows/build-android.yml');
    expect(releaseWf).toContain('./.github/workflows/build-windows.yml');

    const indexHtml = fs.readFileSync(path.join(rootDir, 'index.html'), 'utf8');
    expect(indexHtml).toContain('/apple-touch-icon.png');
    expect(indexHtml).toContain('Photo_Master_Neon_Lens_Icon_eea1fce2.png');

    const viteCfg = fs.readFileSync(path.join(rootDir, 'vite.config.ts'), 'utf8');
    expect(viteCfg).toContain('VitePWA');
    expect(viteCfg).toContain('/pwa-maskable-512x512.png');
  });
});
