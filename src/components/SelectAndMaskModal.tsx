import { useModalEscape } from '../hooks/useModalEscape';
import { useAccessibleDialog } from '../hooks/useAccessibleDialog';
import React, { useEffect, useRef, useState } from 'react';
import { Check, Layers, RotateCcw, Sliders, X } from 'lucide-react';
import { useEditor } from '../state/EditorContext';
import { translate } from '../i18n/translations';
import { computeSelectAndMaskBuffer, decontaminateEdgeColorsBuffer } from '../services/pixelTools';
import { computeSelectAndMaskAsync } from '../preset-engine/workerClient';
import { loadImageElement } from '../services/samplePhotos';
import { renderDocumentToCanvas } from '../layers/compositor';

type PreviewViewMode = 'overlay' | 'on-black' | 'on-white' | 'matte';

export const SelectAndMaskModal: React.FC = () => {
  const {
    selectAndMaskModalOpen,
    setSelectAndMaskModalOpen,
    activeDoc,
    activePreset,
    selection,
    applySelectAndMaskResult,
    showToast,
    language,
  } = useEditor();
  useModalEscape(selectAndMaskModalOpen, () => setSelectAndMaskModalOpen(false));
  const dialogRef = useAccessibleDialog<HTMLDivElement>(selectAndMaskModalOpen);


  const [edgeRadius, setEdgeRadius] = useState<number>(3);
  const [smooth, setSmooth] = useState<number>(4);
  const [feather, setFeather] = useState<number>(3);
  const [contrast, setContrast] = useState<number>(15);
  const [shiftEdge, setShiftEdge] = useState<number>(0);
  const [hairEdgeBoost, setHairEdgeBoost] = useState<number>(35);
  const [decontaminateColors, setDecontaminateColors] = useState<boolean>(true);
  const [invertMask, setInvertMask] = useState<boolean>(false);
  const [viewMode, setViewMode] = useState<PreviewViewMode>('overlay');
  const [outputMode, setOutputMode] = useState<'mask' | 'new-layer-mask'>('mask');
  const [isComputing, setIsComputing] = useState<boolean>(false);

  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const sourceCacheRef = useRef<{
    docId: string;
    w: number;
    h: number;
    pixels: Uint8ClampedArray;
  } | null>(null);

  // Prepare downscaled composite snapshot of document for responsive live matte preview
  useEffect(() => {
    if (!selectAndMaskModalOpen || !activeDoc) return;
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
        maxPreviewDim: 420,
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

      // Trigger first preview draw
      drawPreview();
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectAndMaskModalOpen, activeDoc?.id]);

  const drawPreview = () => {
    const cache = sourceCacheRef.current;
    const canvas = previewCanvasRef.current;
    if (!cache || !canvas) return;
    const activeSel = selection ?? { x: 0.12, y: 0.12, width: 0.76, height: 0.76, shape: 'ellipse' as const };
    const { w, h, pixels } = cache;
    const { alphaBuffer } = computeSelectAndMaskBuffer(pixels, w, h, activeSel, {
      edgeRadius,
      smooth,
      feather,
      contrast,
      shiftEdge,
      hairEdgeBoost,
      invert: invertMask,
    });
    const cleanPixels = decontaminateColors
      ? decontaminateEdgeColorsBuffer(pixels, alphaBuffer, w, h)
      : pixels;

    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const out = ctx.createImageData(w, h);
    const d = out.data;

    for (let i = 0; i < w * h; i++) {
      const a = alphaBuffer[i] / 255;
      const p4 = i * 4;
      const r = cleanPixels[p4];
      const g = cleanPixels[p4 + 1];
      const b = cleanPixels[p4 + 2];

      if (viewMode === 'matte') {
        const v = Math.round(a * 255);
        d[p4] = v;
        d[p4 + 1] = v;
        d[p4 + 2] = v;
        d[p4 + 3] = 255;
      } else if (viewMode === 'on-black') {
        d[p4] = Math.round(r * a);
        d[p4 + 1] = Math.round(g * a);
        d[p4 + 2] = Math.round(b * a);
        d[p4 + 3] = 255;
      } else if (viewMode === 'on-white') {
        d[p4] = Math.round(r * a + 255 * (1 - a));
        d[p4 + 1] = Math.round(g * a + 255 * (1 - a));
        d[p4 + 2] = Math.round(b * a + 255 * (1 - a));
        d[p4 + 3] = 255;
      } else {
        // Rubylith Overlay for unselected pixels
        const rubAlpha = (1 - a) * 0.58;
        d[p4] = Math.round(r * (1 - rubAlpha) + 220 * rubAlpha);
        d[p4 + 1] = Math.round(g * (1 - rubAlpha) + 38 * rubAlpha);
        d[p4 + 2] = Math.round(b * (1 - rubAlpha) + 38 * rubAlpha);
        d[p4 + 3] = 255;
      }
    }
    ctx.putImageData(out, 0, 0);
  };

  useEffect(() => {
    if (!selectAndMaskModalOpen || !sourceCacheRef.current) return;
    drawPreview();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [edgeRadius, smooth, feather, contrast, shiftEdge, hairEdgeBoost, decontaminateColors, invertMask, viewMode, selection, selectAndMaskModalOpen]);

  if (!selectAndMaskModalOpen || !activeDoc) return null;

  const handleApply = async () => {
    setIsComputing(true);
    try {
      const img = await loadImageElement(activeDoc.originalDataUrl);
      const maxDim = 900;
      const sc = Math.max(activeDoc.width, activeDoc.height) > maxDim
        ? maxDim / Math.max(activeDoc.width, activeDoc.height)
        : 1;
      const mw = Math.max(32, Math.round(activeDoc.width * sc));
      const mh = Math.max(32, Math.round(activeDoc.height * sc));
      const c = document.createElement('canvas');
      c.width = mw;
      c.height = mh;
      const ctx = c.getContext('2d', { willReadFrequently: true });
      if (!ctx) return;
      ctx.drawImage(img, 0, 0, mw, mh);
      const srcPixels = ctx.getImageData(0, 0, mw, mh).data;

      const activeSel = selection ?? { x: 0.12, y: 0.12, width: 0.76, height: 0.76, shape: 'ellipse' as const };
      const { rgbaOverlay } = await computeSelectAndMaskAsync(srcPixels, mw, mh, activeSel, {
        edgeRadius,
        smooth,
        feather,
        contrast,
        shiftEdge,
        hairEdgeBoost,
        decontaminateColors,
        invert: invertMask,
      });

      const maskCanvas = document.createElement('canvas');
      maskCanvas.width = mw;
      maskCanvas.height = mh;
      const mCtx = maskCanvas.getContext('2d');
      if (mCtx) {
        mCtx.putImageData(new ImageData(new Uint8ClampedArray(rgbaOverlay), mw, mh), 0, 0);
      }
      const maskDataUrl = maskCanvas.toDataURL('image/png');
      applySelectAndMaskResult(maskDataUrl, outputMode);
      setSelectAndMaskModalOpen(false);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Select & Mask failed');
    } finally {
      setIsComputing(false);
    }
  };

  return (
    <div
      ref={dialogRef}
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={translate(language, 'modal.selectMask')}
    >
      <div className="w-full max-w-4xl max-h-[90vh] rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 shadow-2xl flex flex-col overflow-hidden text-zinc-900 dark:text-zinc-100 studio-modal-enter">
        <div className="px-5 py-3.5 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-sky-500/15 text-sky-500 flex items-center justify-center">
              <Sliders className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-display font-semibold">{translate(language, 'modal.selectMask')}</h2>
              <p className="text-[11px] text-zinc-500">
                Refine selection edges with luminance snap, feather, contrast & edge shift
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setSelectAndMaskModalOpen(false)}
            className="p-1.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-500"
            title="Close (Esc)"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 min-h-0 grid grid-cols-1 md:grid-cols-12 overflow-hidden">
          {/* Preview Canvas */}
          <div className="md:col-span-8 bg-zinc-950/90 flex flex-col items-center justify-center p-4 relative overflow-hidden">
            <div className="absolute top-3 left-3 flex items-center gap-1 bg-zinc-900/90 border border-zinc-800 rounded-lg p-1">
              {(
                [
                  ['overlay', 'Overlay'],
                  ['on-black', 'On Black'],
                  ['on-white', 'On White'],
                  ['matte', 'B&W Matte'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setViewMode(id)}
                  className={`px-2 py-1 rounded text-[11px] font-medium transition-colors ${
                    viewMode === id
                      ? 'bg-sky-600 text-white font-semibold'
                      : 'text-zinc-300 hover:bg-zinc-800'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            <canvas
              ref={previewCanvasRef}
              className="max-w-full max-h-[58vh] w-auto h-auto rounded-lg border border-zinc-800 shadow-lg"
            />
          </div>

          {/* Controls */}
          <div className="md:col-span-4 border-t md:border-t-0 md:border-l border-zinc-200 dark:border-zinc-800 p-4 flex flex-col justify-between overflow-y-auto space-y-4">
            <div className="space-y-3.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
                  Global Refinements
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setEdgeRadius(3);
                    setSmooth(4);
                    setFeather(3);
                    setContrast(15);
                    setShiftEdge(0);
                    setHairEdgeBoost(35);
                    setDecontaminateColors(true);
                    setInvertMask(false);
                  }}
                  className="text-[11px] text-zinc-500 hover:text-sky-500 flex items-center gap-1"
                >
                  <RotateCcw className="w-3 h-3" /> Reset
                </button>
              </div>

              {(
                [
                  ['Edge Radius', edgeRadius, setEdgeRadius, 0, 20, 'px'],
                  ['Hair / Fur Edge Boost', hairEdgeBoost, setHairEdgeBoost, 0, 100, '%'],
                  ['Smooth', smooth, setSmooth, 0, 20, 'px'],
                  ['Feather', feather, setFeather, 0, 25, 'px'],
                  ['Contrast', contrast, setContrast, 0, 100, '%'],
                  ['Shift Edge', shiftEdge, setShiftEdge, -100, 100, '%'],
                ] as const
              ).map(([label, val, setter, min, max, unit]) => (
                <div key={label} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-zinc-600 dark:text-zinc-300">{label}</span>
                    <span className="font-mono-nums text-sky-500 font-semibold">
                      {val}
                      {unit}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={min}
                    max={max}
                    value={val}
                    onChange={(e) => setter(Number(e.target.value))}
                    aria-label={label}
                    className="w-full studio-slider"
                  />
                </div>
              ))}

              <label className="flex items-center gap-2 text-xs pt-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={decontaminateColors}
                  onChange={(e) => setDecontaminateColors(e.target.checked)}
                  className="accent-sky-500 rounded"
                />
                <span>Decontaminate Edge Colors</span>
              </label>

              <label className="flex items-center gap-2 text-xs pt-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={invertMask}
                  onChange={(e) => setInvertMask(e.target.checked)}
                  className="accent-sky-500 rounded"
                />
                <span>Invert Mask Output</span>
              </label>

              <div className="pt-2 border-t border-zinc-200 dark:border-zinc-800 space-y-1.5">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                  Output To
                </span>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => setOutputMode('mask')}
                    className={`py-1.5 px-2 rounded-lg text-[11px] font-medium border ${
                      outputMode === 'mask'
                        ? 'bg-sky-500 border-sky-500 text-zinc-950 font-semibold'
                        : 'border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300'
                    }`}
                  >
                    Active Layer Mask
                  </button>
                  <button
                    type="button"
                    onClick={() => setOutputMode('new-layer-mask')}
                    className={`py-1.5 px-2 rounded-lg text-[11px] font-medium border flex items-center justify-center gap-1 ${
                      outputMode === 'new-layer-mask'
                        ? 'bg-sky-500 border-sky-500 text-zinc-950 font-semibold'
                        : 'border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300'
                    }`}
                  >
                    <Layers className="w-3 h-3" /> New Layer
                  </button>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 pt-3 border-t border-zinc-200 dark:border-zinc-800">
              <button
                type="button"
                onClick={() => setSelectAndMaskModalOpen(false)}
                className="flex-1 py-2 rounded-lg bg-zinc-200 dark:bg-zinc-800 hover:bg-zinc-300 dark:hover:bg-zinc-700 text-xs font-medium"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isComputing}
                onClick={handleApply}
                className="flex-1 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold flex items-center justify-center gap-1.5 disabled:opacity-50"
              >
                <Check className="w-3.5 h-3.5" />
                {isComputing ? 'Applying...' : 'Apply Mask'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
