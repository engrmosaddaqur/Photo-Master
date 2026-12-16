import React, { useEffect, useRef, useState } from 'react';
import { Check, Grid, MapPin, Pipette, RotateCcw, Sparkles, X } from 'lucide-react';
import { useEditor } from '../state/EditorContext';
import { renderDocumentToCanvas } from '../layers/compositor';
import { computeColorRangeMaskBuffer } from '../services/pixelTools';
import {
  applyMeshWarpBuffer,
  applyPuppetWarpBuffer,
  contentAwareScaleBuffer,
  createDefaultMeshWarpGrid,
  isMeshWarpIdentity,
} from '../services/warpEngine';
import { canvasToDataUrlAsync, loadImageElement } from '../services/samplePhotos';
import { MeshWarpGrid, PuppetWarpPin, SelectionRect } from '../types/editor';

function hexToRgbTuple(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const num = parseInt(full, 16) || 0;
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function rgbTupleToHex(r: number, g: number, b: number): string {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
  return `#${clamp(r)}${clamp(g)}${clamp(b)}`;
}

const COLOR_RANGE_PRESETS: Array<{ id: string; label: string; rgb: [number, number, number]; fuzz: number }> = [
  { id: 'sky', label: 'Sky Blues', rgb: [74, 144, 226], fuzz: 62 },
  { id: 'skin', label: 'Skin Tones', rgb: [212, 160, 132], fuzz: 58 },
  { id: 'foliage', label: 'Foliage Greens', rgb: [82, 148, 76], fuzz: 60 },
  { id: 'highlights', label: 'Highlights', rgb: [242, 242, 244], fuzz: 54 },
  { id: 'shadows', label: 'Shadows', rgb: [24, 24, 28], fuzz: 54 },
];

export const ColorRangeModal: React.FC = () => {
  const {
    colorRangeModalOpen,
    setColorRangeModalOpen,
    activeDoc,
    activePreset,
    brushColor,
    setSelection,
    updateLayerProps,
    showToast,
  } = useEditor();

  const [targetHex, setTargetHex] = useState<string>(brushColor || '#4a90e2');
  const [fuzziness, setFuzziness] = useState<number>(58);
  const [invertMask, setInvertMask] = useState<boolean>(false);
  const [previewMode, setPreviewMode] = useState<'matte' | 'overlay'>('overlay');
  const [coveragePct, setCoveragePct] = useState<number>(0);

  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const sourceCacheRef = useRef<{
    docId: string;
    w: number;
    h: number;
    pixels: Uint8ClampedArray;
  } | null>(null);
  const lastMaskRef = useRef<{
    matteRgba: Uint8ClampedArray;
    selection: SelectionRect;
    w: number;
    h: number;
  } | null>(null);

  useEffect(() => {
    if (!colorRangeModalOpen || !activeDoc) return;
    let cancelled = false;
    (async () => {
      const work = document.createElement('canvas');
      await renderDocumentToCanvas(work, {
        originalDataUrl: activeDoc.originalDataUrl,
        width: activeDoc.width,
        height: activeDoc.height,
        activePreset,
        presetIntensity: activeDoc.presetIntensity,
        manualAdjustments: activeDoc.manualAdjustments,
        layers: activeDoc.layers,
        crop: activeDoc.crop,
        transform: activeDoc.transform,
        savedPaths: activeDoc.savedPaths,
        bitDepth: activeDoc.bitDepth,
        maxPreviewDim: 380,
        applyEdits: true,
      });
      if (cancelled) return;
      const ctx = work.getContext('2d', { willReadFrequently: true });
      if (!ctx) return;
      const imgData = ctx.getImageData(0, 0, work.width, work.height);
      sourceCacheRef.current = {
        docId: activeDoc.id,
        w: work.width,
        h: work.height,
        pixels: new Uint8ClampedArray(imgData.data),
      };
      drawPreview();
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [colorRangeModalOpen, activeDoc?.id]);

  const drawPreview = () => {
    const cache = sourceCacheRef.current;
    const canvas = previewCanvasRef.current;
    if (!cache || !canvas) return;
    const { w, h, pixels } = cache;
    const targetRgb = hexToRgbTuple(targetHex);
    const { matteRgba, selection: computedSelection, selectedCount } = computeColorRangeMaskBuffer(
      pixels,
      w,
      h,
      targetRgb,
      fuzziness,
      invertMask
    );
    lastMaskRef.current = { matteRgba, selection: computedSelection, w, h };
    setCoveragePct(Math.round((selectedCount / Math.max(1, w * h)) * 100));

    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const out = ctx.createImageData(w, h);
    const d = out.data;

    for (let i = 0; i < w * h; i++) {
      const p4 = i * 4;
      const m = matteRgba[p4] / 255;
      if (previewMode === 'matte') {
        const v = matteRgba[p4];
        d[p4] = v;
        d[p4 + 1] = v;
        d[p4 + 2] = v;
        d[p4 + 3] = 255;
      } else {
        const dim = 0.25 + 0.75 * m;
        d[p4] = Math.round(pixels[p4] * dim + (1 - m) * 18);
        d[p4 + 1] = Math.round(pixels[p4 + 1] * dim + (1 - m) * 28);
        d[p4 + 2] = Math.round(pixels[p4 + 2] * dim + (1 - m) * 62);
        d[p4 + 3] = 255;
      }
    }
    ctx.putImageData(out, 0, 0);
  };

  useEffect(() => {
    if (!colorRangeModalOpen) return;
    drawPreview();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [colorRangeModalOpen, targetHex, fuzziness, invertMask, previewMode]);

  if (!colorRangeModalOpen || !activeDoc) return null;

  const handleSampleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const cache = sourceCacheRef.current;
    const canvas = previewCanvasRef.current;
    if (!cache || !canvas) return;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const nx = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const ny = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
    const px = Math.min(cache.w - 1, Math.floor(nx * cache.w));
    const py = Math.min(cache.h - 1, Math.floor(ny * cache.h));
    const p4 = (py * cache.w + px) * 4;
    setTargetHex(rgbTupleToHex(cache.pixels[p4], cache.pixels[p4 + 1], cache.pixels[p4 + 2]));
  };

  const handleApplySelection = () => {
    const res = lastMaskRef.current;
    if (res) {
      setSelection(res.selection);
    } else {
      setSelection({ x: 0, y: 0, width: 1, height: 1, shape: 'rect' });
    }
    setColorRangeModalOpen(false);
    showToast(`Applied CIELAB Color Range Selection (${coveragePct}% match)`);
  };

  const handleApplyAsLayerMask = async () => {
    const res = lastMaskRef.current;
    if (!res) return;
    const selectedLayer = activeDoc.layers.find((l) => l.id === activeDoc.selectedLayerId);
    if (!selectedLayer) return;

    const maskCanvas = document.createElement('canvas');
    maskCanvas.width = res.w;
    maskCanvas.height = res.h;
    const mCtx = maskCanvas.getContext('2d');
    if (!mCtx) return;
    const imgData = mCtx.createImageData(res.w, res.h);
    for (let i = 0; i < res.w * res.h; i++) {
      const p4 = i * 4;
      imgData.data[p4] = 255;
      imgData.data[p4 + 1] = 255;
      imgData.data[p4 + 2] = 255;
      imgData.data[p4 + 3] = res.matteRgba[p4];
    }
    mCtx.putImageData(imgData, 0, 0);
    const maskDataUrl = await canvasToDataUrlAsync(maskCanvas, 'image/png');
    updateLayerProps(selectedLayer.id, { hasMask: true, maskDataUrl }, true);
    setColorRangeModalOpen(false);
    showToast('Applied CIELAB Color Range to Layer Mask');
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Color Range Studio"
    >
      <div className="w-full max-w-4xl bg-white dark:bg-[#1e1e22] border border-zinc-200 dark:border-[#34343a] rounded-xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        <div className="flex items-center justify-between px-4 py-3 border-b border-zinc-200 dark:border-[#34343a]">
          <div className="flex items-center gap-2">
            <Pipette className="w-4 h-4 text-sky-500" />
            <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              Select Color Range (Perceptual CIELAB)
            </h2>
          </div>
          <button
            type="button"
            aria-label="Close Color Range"
            onClick={() => setColorRangeModalOpen(false)}
            className="p-1.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-500"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 grid grid-cols-1 md:grid-cols-12 min-h-0 overflow-y-auto">
          <div className="md:col-span-7 bg-zinc-950/95 flex flex-col items-center justify-center p-4 min-h-[280px]">
            <canvas
              ref={previewCanvasRef}
              onClick={handleSampleCanvasClick}
              title="Click image to sample target color"
              className="max-w-full max-h-[420px] rounded shadow-lg cursor-crosshair object-contain"
            />
            <p className="text-[11px] text-zinc-400 mt-2">
              Click anywhere on the preview to sample a color · Coverage: {coveragePct}%
            </p>
          </div>

          <div className="md:col-span-5 p-4 space-y-4 border-t md:border-t-0 md:border-l border-zinc-200 dark:border-[#34343a]">
            <div>
              <div className="text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-2">
                Target Color & Quick Presets
              </div>
              <div className="flex items-center gap-2 mb-2.5">
                <input
                  type="color"
                  aria-label="Target Color"
                  value={targetHex}
                  onChange={(e) => setTargetHex(e.target.value)}
                  className="w-10 h-8 rounded border border-zinc-300 dark:border-zinc-700 bg-transparent cursor-pointer"
                />
                <span className="font-mono-nums text-xs text-zinc-600 dark:text-zinc-300 uppercase">
                  {targetHex}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {COLOR_RANGE_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => {
                      setTargetHex(rgbTupleToHex(...preset.rgb));
                      setFuzziness(preset.fuzz);
                    }}
                    className="px-2.5 py-1.5 rounded bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-xs text-left text-zinc-800 dark:text-zinc-200"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex justify-between text-xs">
                <span className="text-zinc-600 dark:text-zinc-300">CIELAB Fuzziness (ΔE Tolerance)</span>
                <span className="font-mono-nums font-medium">{fuzziness}</span>
              </div>
              <input
                aria-label="Color Range Fuzziness"
                type="range"
                min={8}
                max={180}
                value={fuzziness}
                onChange={(e) => setFuzziness(Number(e.target.value))}
                className="w-full studio-slider"
              />
            </div>

            <div className="space-y-2">
              <div className="text-xs text-zinc-600 dark:text-zinc-300">Preview Display</div>
              <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-zinc-100 dark:bg-zinc-800">
                <button
                  type="button"
                  onClick={() => setPreviewMode('overlay')}
                  className={`py-1.5 rounded text-xs font-medium ${
                    previewMode === 'overlay'
                      ? 'bg-white dark:bg-zinc-700 text-zinc-900 dark:text-zinc-100 shadow-2xs'
                      : 'text-zinc-500'
                  }`}
                >
                  Color Overlay
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewMode('matte')}
                  className={`py-1.5 rounded text-xs font-medium ${
                    previewMode === 'matte'
                      ? 'bg-white dark:bg-zinc-700 text-zinc-900 dark:text-zinc-100 shadow-2xs'
                      : 'text-zinc-500'
                  }`}
                >
                  Grayscale Matte
                </button>
              </div>
            </div>

            <label className="flex items-center gap-2 text-xs text-zinc-700 dark:text-zinc-300 cursor-pointer">
              <input
                type="checkbox"
                checked={invertMask}
                onChange={(e) => setInvertMask(e.target.checked)}
                className="accent-sky-500"
              />
              Invert Color Selection
            </label>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 px-4 py-3 border-t border-zinc-200 dark:border-[#34343a] bg-zinc-50 dark:bg-[#19191c]">
          <button
            type="button"
            onClick={() => setColorRangeModalOpen(false)}
            className="px-3 py-1.5 rounded-lg border border-zinc-300 dark:border-zinc-700 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => void handleApplyAsLayerMask()}
            className="px-3 py-1.5 rounded-lg bg-zinc-200 dark:bg-zinc-700 text-xs font-medium text-zinc-900 dark:text-zinc-100 hover:bg-zinc-300 dark:hover:bg-zinc-600"
          >
            Apply as Layer Mask
          </button>
          <button
            type="button"
            onClick={handleApplySelection}
            className="px-4 py-1.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-white text-xs font-semibold flex items-center gap-1.5"
          >
            <Check className="w-3.5 h-3.5" />
            Create Selection
          </button>
        </div>
      </div>
    </div>
  );
};

export const MeshWarpModal: React.FC = () => {
  const {
    meshWarpModalOpen,
    setMeshWarpModalOpen,
    activeDoc,
    activePreset,
    applyWarpResult,
    showToast,
  } = useEditor();

  const [warpMode, setWarpMode] = useState<'mesh' | 'puppet'>('mesh');
  const [grid, setGrid] = useState<MeshWarpGrid>(() => createDefaultMeshWarpGrid(3, 3));
  const [pins, setPins] = useState<PuppetWarpPin[]>([
    { id: 'pin-tl', x: 0.28, y: 0.32, dx: 0, dy: 0, rotationDeg: 0 },
    { id: 'pin-br', x: 0.72, y: 0.68, dx: 0, dy: 0, rotationDeg: 0 },
  ]);
  const [selectedPinId, setSelectedPinId] = useState<string>('pin-tl');
  const [rigidity, setRigidity] = useState<number>(50);
  const [isApplying, setIsApplying] = useState<boolean>(false);

  const dragMeshIndexRef = useRef<number | null>(null);
  const dragPinIdRef = useRef<string | null>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const stageOverlayRef = useRef<HTMLDivElement | null>(null);
  const sourceCacheRef = useRef<{
    w: number;
    h: number;
    pixels: Uint8ClampedArray;
    targetLayerUrl?: string;
  } | null>(null);

  useEffect(() => {
    if (!meshWarpModalOpen || !activeDoc) return;
    let cancelled = false;
    setGrid(createDefaultMeshWarpGrid(3, 3));
    setPins([
      { id: 'pin-tl', x: 0.28, y: 0.32, dx: 0, dy: 0, rotationDeg: 0 },
      { id: 'pin-br', x: 0.72, y: 0.68, dx: 0, dy: 0, rotationDeg: 0 },
    ]);

    (async () => {
      const targetLayer = activeDoc.layers.find((l) => l.id === activeDoc.selectedLayerId);
      const useLayerUrl =
        targetLayer && (targetLayer.type === 'paint' || targetLayer.type === 'image')
          ? targetLayer.rasterDataUrl
          : undefined;

      const work = document.createElement('canvas');
      if (useLayerUrl) {
        const img = await loadImageElement(useLayerUrl);
        if (cancelled) return;
        const maxDim = 340;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height, 1));
        work.width = Math.max(64, Math.round(img.width * scale));
        work.height = Math.max(64, Math.round(img.height * scale));
        const wCtx = work.getContext('2d');
        wCtx?.drawImage(img, 0, 0, work.width, work.height);
      } else {
        await renderDocumentToCanvas(work, {
          originalDataUrl: activeDoc.originalDataUrl,
          width: activeDoc.width,
          height: activeDoc.height,
          activePreset,
          presetIntensity: activeDoc.presetIntensity,
          manualAdjustments: activeDoc.manualAdjustments,
          layers: activeDoc.layers,
          crop: activeDoc.crop,
          transform: activeDoc.transform,
          savedPaths: activeDoc.savedPaths,
          bitDepth: activeDoc.bitDepth,
          maxPreviewDim: 340,
          applyEdits: true,
        });
      }
      if (cancelled) return;
      const ctx = work.getContext('2d', { willReadFrequently: true });
      if (!ctx) return;
      const data = ctx.getImageData(0, 0, work.width, work.height);
      sourceCacheRef.current = {
        w: work.width,
        h: work.height,
        pixels: new Uint8ClampedArray(data.data),
        targetLayerUrl: useLayerUrl,
      };
      renderWarpPreview();
    })();

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [meshWarpModalOpen, activeDoc?.id]);

  const renderWarpPreview = () => {
    const cache = sourceCacheRef.current;
    const canvas = previewCanvasRef.current;
    if (!cache || !canvas) return;
    canvas.width = cache.w;
    canvas.height = cache.h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const warped =
      warpMode === 'mesh'
        ? applyMeshWarpBuffer(cache.pixels, cache.w, cache.h, grid)
        : applyPuppetWarpBuffer(cache.pixels, cache.w, cache.h, pins, rigidity);
    const out = new ImageData(new Uint8ClampedArray(warped), cache.w, cache.h);
    ctx.putImageData(out, 0, 0);
  };

  useEffect(() => {
    if (!meshWarpModalOpen) return;
    const raf = window.requestAnimationFrame(renderWarpPreview);
    return () => window.cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [meshWarpModalOpen, warpMode, grid, pins, rigidity]);

  if (!meshWarpModalOpen || !activeDoc) return null;

  const applyPresetMesh = (kind: 'reset' | 'arch' | 'bulge' | 'wave') => {
    const base = createDefaultMeshWarpGrid(3, 3);
    if (kind === 'reset') {
      setGrid(base);
      return;
    }
    const deformed = base.points.map((pt) => {
      const cx = pt.x - 0.5;
      const cy = pt.y - 0.5;
      if (kind === 'arch') {
        return { x: pt.x, y: Math.max(0, Math.min(1, pt.y - Math.cos(cx * Math.PI) * 0.14)) };
      }
      if (kind === 'bulge') {
        const dist = Math.hypot(cx, cy);
        const factor = dist < 0.01 ? 1 : 1 + 0.35 * (1 - Math.min(1, dist * 1.4));
        return {
          x: Math.max(0, Math.min(1, 0.5 + cx * factor)),
          y: Math.max(0, Math.min(1, 0.5 + cy * factor)),
        };
      }
      return {
        x: pt.x,
        y: Math.max(0, Math.min(1, pt.y + Math.sin(pt.x * Math.PI * 2) * 0.09)),
      };
    });
    setGrid({ ...base, points: deformed });
  };

  const getRelPoint = (clientX: number, clientY: number) => {
    const el = stageOverlayRef.current;
    if (!el) return { nx: 0.5, ny: 0.5 };
    const rect = el.getBoundingClientRect();
    return {
      nx: Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width))),
      ny: Math.max(0, Math.min(1, (clientY - rect.top) / Math.max(1, rect.height))),
    };
  };

  const handleStagePointerMove = (e: React.PointerEvent) => {
    if (warpMode === 'mesh' && dragMeshIndexRef.current !== null) {
      const idx = dragMeshIndexRef.current;
      const { nx, ny } = getRelPoint(e.clientX, e.clientY);
      setGrid((prev) => ({
        ...prev,
        points: prev.points.map((pt, i) => (i === idx ? { x: nx, y: ny } : pt)),
      }));
    } else if (warpMode === 'puppet' && dragPinIdRef.current) {
      const pid = dragPinIdRef.current;
      const { nx, ny } = getRelPoint(e.clientX, e.clientY);
      setPins((prev) =>
        prev.map((pin) =>
          pin.id === pid ? { ...pin, dx: nx - pin.x, dy: ny - pin.y } : pin
        )
      );
    }
  };

  const handleStagePointerDown = (e: React.PointerEvent) => {
    if (warpMode !== 'puppet') return;
    if (dragPinIdRef.current) return;
    const { nx, ny } = getRelPoint(e.clientX, e.clientY);
    const id = `pin-${Date.now().toString(36)}`;
    setPins((prev) => [...prev, { id, x: nx, y: ny, dx: 0, dy: 0, rotationDeg: 0 }]);
    setSelectedPinId(id);
  };

  const handleCommitWarp = async () => {
    setIsApplying(true);
    try {
      const srcUrl = sourceCacheRef.current?.targetLayerUrl ?? activeDoc.originalDataUrl;
      const img = await loadImageElement(srcUrl);
      const maxCommitDim = 1600;
      const scale = Math.min(1, maxCommitDim / Math.max(img.width, img.height, 1));
      const w = Math.max(32, Math.round(img.width * scale));
      const h = Math.max(32, Math.round(img.height * scale));
      const work = document.createElement('canvas');
      work.width = w;
      work.height = h;
      const ctx = work.getContext('2d', { willReadFrequently: true });
      if (!ctx) return;
      ctx.drawImage(img, 0, 0, w, h);
      const srcData = ctx.getImageData(0, 0, w, h);
      const warped =
        warpMode === 'mesh'
          ? applyMeshWarpBuffer(srcData.data, w, h, grid)
          : applyPuppetWarpBuffer(srcData.data, w, h, pins, rigidity);
      ctx.putImageData(new ImageData(new Uint8ClampedArray(warped), w, h), 0, 0);
      const outUrl = await canvasToDataUrlAsync(work, 'image/png');
      applyWarpResult(outUrl, warpMode === 'mesh' ? 'Envelope Mesh Warp' : 'Puppet Warp');
      setMeshWarpModalOpen(false);
    } catch {
      showToast('Unable to apply warp to this document');
    } finally {
      setIsApplying(false);
    }
  };

  const selectedPin = pins.find((p) => p.id === selectedPinId) ?? pins[0] ?? null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Mesh and Puppet Warp Studio"
    >
      <div className="w-full max-w-4xl bg-white dark:bg-[#1e1e22] border border-zinc-200 dark:border-[#34343a] rounded-xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
        <div className="flex items-center justify-between px-4 py-3 border-b border-zinc-200 dark:border-[#34343a]">
          <div className="flex items-center gap-3">
            <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              Mesh & Puppet Warp Studio
            </h2>
            <div className="flex p-0.5 rounded-lg bg-zinc-100 dark:bg-zinc-800">
              <button
                type="button"
                onClick={() => setWarpMode('mesh')}
                className={`px-2.5 py-1 rounded text-xs font-medium flex items-center gap-1 ${
                  warpMode === 'mesh'
                    ? 'bg-white dark:bg-zinc-700 text-zinc-900 dark:text-zinc-100 shadow-2xs'
                    : 'text-zinc-500'
                }`}
              >
                <Grid className="w-3 h-3" /> Envelope Mesh
              </button>
              <button
                type="button"
                onClick={() => setWarpMode('puppet')}
                className={`px-2.5 py-1 rounded text-xs font-medium flex items-center gap-1 ${
                  warpMode === 'puppet'
                    ? 'bg-white dark:bg-zinc-700 text-zinc-900 dark:text-zinc-100 shadow-2xs'
                    : 'text-zinc-500'
                }`}
              >
                <MapPin className="w-3 h-3" /> Puppet Pins
              </button>
            </div>
          </div>
          <button
            type="button"
            aria-label="Close Warp Studio"
            onClick={() => setMeshWarpModalOpen(false)}
            className="p-1.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-500"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 grid grid-cols-1 md:grid-cols-12 min-h-0 overflow-y-auto">
          <div
            className="md:col-span-8 bg-zinc-950 flex items-center justify-center p-6 select-none min-h-[300px]"
            onPointerMove={handleStagePointerMove}
            onPointerUp={() => {
              dragMeshIndexRef.current = null;
              dragPinIdRef.current = null;
            }}
            onPointerLeave={() => {
              dragMeshIndexRef.current = null;
              dragPinIdRef.current = null;
            }}
          >
            <div
              ref={stageOverlayRef}
              onPointerDown={handleStagePointerDown}
              className="relative inline-block max-w-full max-h-[420px]"
            >
              <canvas
                ref={previewCanvasRef}
                className="max-w-full max-h-[420px] block rounded shadow-xl"
              />
              {warpMode === 'mesh' ? (
                <svg
                  viewBox="0 0 100 100"
                  preserveAspectRatio="none"
                  className="absolute inset-0 w-full h-full overflow-visible"
                >
                  {Array.from({ length: grid.rows + 1 }, (_, r) => {
                    const rowPts = Array.from({ length: grid.cols + 1 }, (__, c) => {
                      const p = grid.points[r * (grid.cols + 1) + c];
                      return `${p.x * 100},${p.y * 100}`;
                    }).join(' ');
                    return (
                      <polyline
                        key={`r-${r}`}
                        fill="none"
                        stroke="rgba(56, 189, 248, 0.75)"
                        strokeWidth="0.6"
                        points={rowPts}
                      />
                    );
                  })}
                  {Array.from({ length: grid.cols + 1 }, (_, c) => {
                    const colPts = Array.from({ length: grid.rows + 1 }, (__, r) => {
                      const p = grid.points[r * (grid.cols + 1) + c];
                      return `${p.x * 100},${p.y * 100}`;
                    }).join(' ');
                    return (
                      <polyline
                        key={`c-${c}`}
                        fill="none"
                        stroke="rgba(56, 189, 248, 0.75)"
                        strokeWidth="0.6"
                        points={colPts}
                      />
                    );
                  })}
                  {grid.points.map((p, idx) => (
                    <circle
                      key={idx}
                      cx={p.x * 100}
                      cy={p.y * 100}
                      r={2.1}
                      fill="#fbbf24"
                      stroke="#18181b"
                      strokeWidth="0.5"
                      className="cursor-grab active:cursor-grabbing"
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        dragMeshIndexRef.current = idx;
                      }}
                    />
                  ))}
                </svg>
              ) : (
                <div className="absolute inset-0 pointer-events-none">
                  {pins.map((pin, idx) => {
                    const active = pin.id === selectedPinId;
                    return (
                      <button
                        key={pin.id}
                        type="button"
                        aria-label={`Puppet Pin ${idx + 1}`}
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          setSelectedPinId(pin.id);
                          dragPinIdRef.current = pin.id;
                        }}
                        style={{
                          left: `${(pin.x + pin.dx) * 100}%`,
                          top: `${(pin.y + pin.dy) * 100}%`,
                        }}
                        className={`pointer-events-auto absolute -translate-x-1/2 -translate-y-1/2 w-5 h-5 rounded-full border-2 flex items-center justify-center text-[9px] font-bold shadow-md cursor-grab ${
                          active
                            ? 'bg-amber-400 border-zinc-950 text-zinc-950'
                            : 'bg-sky-500 border-white text-white'
                        }`}
                      >
                        {idx + 1}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          <div className="md:col-span-4 p-4 space-y-4 border-t md:border-t-0 md:border-l border-zinc-200 dark:border-[#34343a]">
            {warpMode === 'mesh' ? (
              <div className="space-y-3">
                <div className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                  Bicubic Envelope Presets
                </div>
                <p className="text-[11px] text-zinc-500">
                  Drag any of the 16 mesh vertices directly on the canvas or apply a geometric preset.
                </p>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => applyPresetMesh('arch')}
                    className="px-2.5 py-1.5 rounded bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-xs"
                  >
                    Arch Warp
                  </button>
                  <button
                    type="button"
                    onClick={() => applyPresetMesh('bulge')}
                    className="px-2.5 py-1.5 rounded bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-xs"
                  >
                    Lens Bulge
                  </button>
                  <button
                    type="button"
                    onClick={() => applyPresetMesh('wave')}
                    className="px-2.5 py-1.5 rounded bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-xs"
                  >
                    Flag Wave
                  </button>
                  <button
                    type="button"
                    onClick={() => applyPresetMesh('reset')}
                    className="px-2.5 py-1.5 rounded bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-xs flex items-center justify-center gap-1"
                  >
                    <RotateCcw className="w-3 h-3" /> Reset Grid
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                  Puppet Pin Articulation
                </div>
                <p className="text-[11px] text-zinc-500">
                  Click image to drop control pins, then drag pins to bend shape naturally.
                </p>
                <div className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="text-zinc-600 dark:text-zinc-300">Mesh Rigidity</span>
                    <span className="font-mono-nums">{rigidity}%</span>
                  </div>
                  <input
                    aria-label="Puppet Mesh Rigidity"
                    type="range"
                    min={10}
                    max={100}
                    value={rigidity}
                    onChange={(e) => setRigidity(Number(e.target.value))}
                    className="w-full studio-slider"
                  />
                </div>
                {selectedPin && (
                  <div className="space-y-2 pt-2 border-t border-zinc-200 dark:border-zinc-800">
                    <div className="flex justify-between text-xs">
                      <span className="text-zinc-600 dark:text-zinc-300">Selected Pin Rotation</span>
                      <span className="font-mono-nums">{selectedPin.rotationDeg ?? 0}°</span>
                    </div>
                    <input
                      aria-label="Puppet Pin Rotation"
                      type="range"
                      min={-120}
                      max={120}
                      value={selectedPin.rotationDeg ?? 0}
                      onChange={(e) => {
                        const deg = Number(e.target.value);
                        setPins((prev) =>
                          prev.map((p) => (p.id === selectedPin.id ? { ...p, rotationDeg: deg } : p))
                        );
                      }}
                      className="w-full studio-slider"
                    />
                    {pins.length > 1 && (
                      <button
                        type="button"
                        onClick={() => {
                          const remaining = pins.filter((p) => p.id !== selectedPin.id);
                          setPins(remaining);
                          setSelectedPinId(remaining[0]?.id ?? '');
                        }}
                        className="w-full py-1.5 rounded bg-rose-500/15 text-rose-500 hover:bg-rose-500/25 text-xs font-medium"
                      >
                        Delete Selected Pin
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 px-4 py-3 border-t border-zinc-200 dark:border-[#34343a] bg-zinc-50 dark:bg-[#19191c]">
          <button
            type="button"
            onClick={() => setMeshWarpModalOpen(false)}
            className="px-3 py-1.5 rounded-lg border border-zinc-300 dark:border-zinc-700 text-xs font-medium text-zinc-700 dark:text-zinc-200"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={isApplying || (warpMode === 'mesh' && isMeshWarpIdentity(grid))}
            onClick={() => void handleCommitWarp()}
            className="px-4 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-zinc-950 text-xs font-semibold flex items-center gap-1.5"
          >
            <Sparkles className="w-3.5 h-3.5" />
            {isApplying ? 'Applying Warp...' : 'Apply Warp'}
          </button>
        </div>
      </div>
    </div>
  );
};

export const ContentAwareScaleModal: React.FC = () => {
  const {
    contentAwareScaleModalOpen,
    setContentAwareScaleModalOpen,
    activeDoc,
    applyContentAwareScale,
  } = useEditor();

  const [targetW, setTargetW] = useState(1200);
  const [targetH, setTargetH] = useState(800);
  const [protectSkin, setProtectSkin] = useState(true);
  const [isApplying, setIsApplying] = useState(false);
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const srcCacheRef = useRef<{ w: number; h: number; pixels: Uint8ClampedArray } | null>(null);

  useEffect(() => {
    if (!contentAwareScaleModalOpen || !activeDoc) return;
    setTargetW(activeDoc.width);
    setTargetH(activeDoc.height);
    let cancelled = false;

    (async () => {
      try {
        const img = await loadImageElement(activeDoc.originalDataUrl);
        if (cancelled) return;
        const maxDim = 220;
        const sc = Math.min(1, maxDim / Math.max(img.width, img.height, 1));
        const pw = Math.max(24, Math.round(img.width * sc));
        const ph = Math.max(24, Math.round(img.height * sc));
        const c = document.createElement('canvas');
        c.width = pw;
        c.height = ph;
        const ctx = c.getContext('2d', { willReadFrequently: true });
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, pw, ph);
        const data = ctx.getImageData(0, 0, pw, ph);
        srcCacheRef.current = { w: pw, h: ph, pixels: new Uint8ClampedArray(data.data) };
        const pCanvas = previewCanvasRef.current;
        if (pCanvas) {
          pCanvas.width = pw;
          pCanvas.height = ph;
          pCanvas.getContext('2d')?.putImageData(data, 0, 0);
        }
      } catch {
        // ignore preview load failure
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [contentAwareScaleModalOpen, activeDoc]);

  useEffect(() => {
    if (!contentAwareScaleModalOpen || !activeDoc || !srcCacheRef.current || !previewCanvasRef.current) return;
    const cache = srcCacheRef.current;
    const sw = Math.max(12, Math.round((targetW / Math.max(1, activeDoc.width)) * cache.w));
    const sh = Math.max(12, Math.round((targetH / Math.max(1, activeDoc.height)) * cache.h));
    const res = contentAwareScaleBuffer(cache.pixels, cache.w, cache.h, sw, sh, protectSkin);
    const canvas = previewCanvasRef.current;
    canvas.width = res.width;
    canvas.height = res.height;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.putImageData(new ImageData(new Uint8ClampedArray(res.pixels), res.width, res.height), 0, 0);
    }
  }, [contentAwareScaleModalOpen, activeDoc, targetW, targetH, protectSkin]);

  if (!contentAwareScaleModalOpen || !activeDoc) return null;

  const minW = Math.max(64, Math.round(activeDoc.width * 0.45));
  const maxW = Math.min(20000, Math.round(activeDoc.width * 1.45));
  const minH = Math.max(64, Math.round(activeDoc.height * 0.45));
  const maxH = Math.min(20000, Math.round(activeDoc.height * 1.45));

  const handleApply = async () => {
    setIsApplying(true);
    try {
      await applyContentAwareScale(targetW, targetH, protectSkin);
      setContentAwareScaleModalOpen(false);
    } finally {
      setIsApplying(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Content-Aware Scale"
    >
      <div className="w-full max-w-2xl bg-white dark:bg-[#1e1e22] border border-zinc-200 dark:border-[#34343a] rounded-xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        <div className="flex items-center justify-between px-4 py-3 border-b border-zinc-200 dark:border-[#34343a]">
          <div>
            <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              Content-Aware Scale (Seam Carving)
            </h2>
            <p className="text-[11px] text-zinc-500">
              Retarget canvas aspect ratio by carving low-energy seams instead of stretching subjects
            </p>
          </div>
          <button
            type="button"
            aria-label="Close Content-Aware Scale"
            onClick={() => setContentAwareScaleModalOpen(false)}
            className="p-1.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-500"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 grid grid-cols-1 md:grid-cols-12 gap-4 overflow-y-auto items-center">
          <div className="md:col-span-7 bg-zinc-950 rounded-lg p-4 flex items-center justify-center min-h-[240px]">
            <canvas
              ref={previewCanvasRef}
              className="max-w-full max-h-[280px] rounded shadow-lg block"
            />
          </div>
          <div className="md:col-span-5 space-y-3 text-xs">
            <label className="block space-y-1">
              <div className="flex justify-between text-[11px]">
                <span className="text-zinc-500">Target Width</span>
                <span className="font-mono-nums text-amber-500">{targetW} px</span>
              </div>
              <input
                aria-label="Content-Aware Target Width"
                type="range"
                min={minW}
                max={maxW}
                value={targetW}
                onChange={(e) => setTargetW(Number(e.target.value))}
                className="w-full studio-slider"
              />
            </label>
            <label className="block space-y-1">
              <div className="flex justify-between text-[11px]">
                <span className="text-zinc-500">Target Height</span>
                <span className="font-mono-nums text-amber-500">{targetH} px</span>
              </div>
              <input
                aria-label="Content-Aware Target Height"
                type="range"
                min={minH}
                max={maxH}
                value={targetH}
                onChange={(e) => setTargetH(Number(e.target.value))}
                className="w-full studio-slider"
              />
            </label>
            <label className="flex items-center justify-between cursor-pointer pt-1 text-zinc-700 dark:text-zinc-300">
              <span>Protect Skin Tones & Subjects</span>
              <input
                type="checkbox"
                checked={protectSkin}
                onChange={(e) => setProtectSkin(e.target.checked)}
                className="accent-amber-500 w-4 h-4"
              />
            </label>
            <button
              type="button"
              onClick={() => {
                setTargetW(activeDoc.width);
                setTargetH(activeDoc.height);
              }}
              className="w-full py-1.5 rounded-lg border border-zinc-300 dark:border-zinc-700 text-xs font-medium flex items-center justify-center gap-1"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Reset Original Size
            </button>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 px-4 py-3 border-t border-zinc-200 dark:border-[#34343a] bg-zinc-50 dark:bg-[#19191c]">
          <button
            type="button"
            onClick={() => setContentAwareScaleModalOpen(false)}
            className="px-3 py-1.5 rounded-lg border border-zinc-300 dark:border-zinc-700 text-xs font-medium text-zinc-700 dark:text-zinc-200"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={isApplying}
            onClick={() => void handleApply()}
            className="px-4 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-zinc-950 text-xs font-semibold flex items-center gap-1.5"
          >
            <Sparkles className="w-3.5 h-3.5" />
            {isApplying ? 'Carving Seams...' : 'Apply Content-Aware Scale'}
          </button>
        </div>
      </div>
    </div>
  );
};
