import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useModalEscape } from '../hooks/useModalEscape';
import { useAccessibleDialog } from '../hooks/useAccessibleDialog';
import { translate } from '../i18n/translations';
import {
  Check,
  Cloud,
  Crosshair,
  Focus,
  Layers,
  Maximize2,
  Move,
  Palette,
  RotateCcw,
  Save,
  Scissors,
  Sliders,
  Sparkles,
  UserRound,
  X,
} from 'lucide-react';
import { useEditor } from '../state/EditorContext';
import { SelectionAlgebraMode } from '../types/editor';
import {
  ColorRangePreset,
  MattingPipelineConfig,
  SelectionColorSpace,
  SoftSelectionBuffer,
  combineSoftMasks,
  computeColorRangeSoftMask,
  computeFocusAreaMask,
  computeGrowSelection,
  computeMaskCoveragePct,
  computeSimilarSelection,
  computeSkySegmentationMask,
  computeSubjectSegmentationMask,
  createSoftMask,
  modifyBorder,
  modifyExpandContract,
  modifyFeather,
  modifySmooth,
  runAlphaMattingPipeline,
  selectionRectToSoftMask,
  softMaskToSelectionRect,
  transformSelectionMask,
} from '../services/selectEngine';

export type SelectStudioTab =
  | 'modify'
  | 'color-range'
  | 'focus-area'
  | 'subject-sky'
  | 'grow-similar'
  | 'transform'
  | 'matting';

type PreviewViewMode = 'rubylith' | 'matte' | 'cutout' | 'trimap';

interface SelectStudioModalProps {
  open: boolean;
  initialTab?: SelectStudioTab;
  onClose: () => void;
}

const PREVIEW_MAX_DIM = 220;

const TABS: Array<{ id: SelectStudioTab; label: string; icon: React.ReactNode }> = [
  { id: 'modify', label: 'Modify', icon: <Sliders className="h-3.5 w-3.5" /> },
  { id: 'color-range', label: 'Color Range', icon: <Palette className="h-3.5 w-3.5" /> },
  { id: 'focus-area', label: 'Focus Area', icon: <Focus className="h-3.5 w-3.5" /> },
  { id: 'subject-sky', label: 'Subject / Sky', icon: <Cloud className="h-3.5 w-3.5" /> },
  { id: 'grow-similar', label: 'Grow / Similar', icon: <Crosshair className="h-3.5 w-3.5" /> },
  { id: 'transform', label: 'Transform', icon: <Move className="h-3.5 w-3.5" /> },
  { id: 'matting', label: 'Matting & Trimap', icon: <Scissors className="h-3.5 w-3.5" /> },
];

export const SelectStudioModal: React.FC<SelectStudioModalProps> = ({
  open,
  initialTab = 'modify',
  onClose,
}) => {
  const {
    activeDoc,
    selection,
    setSelection,
    saveActiveSelectionChannel,
    applySelectAndMaskResult,
    showToast,
    language,
  } = useEditor();

  const [tab, setTab] = useState<SelectStudioTab>(initialTab);
  const [algebra, setAlgebra] = useState<SelectionAlgebraMode>('replace');
  const [viewMode, setViewMode] = useState<PreviewViewMode>('rubylith');

  // Modify controls
  const [modifyKind, setModifyKind] = useState<'feather' | 'expand' | 'contract' | 'border' | 'smooth'>('feather');
  const [modifyAmount, setModifyAmount] = useState<number>(8);

  // Color Range controls
  const [crPreset, setCrPreset] = useState<ColorRangePreset>('sampled');
  const [crSpace, setCrSpace] = useState<SelectionColorSpace>('lab');
  const [crFuzziness, setCrFuzziness] = useState<number>(38);
  const [crRange, setCrRange] = useState<number>(45);
  const [crInvert, setCrInvert] = useState<boolean>(false);
  const [sampleRgb, setSampleRgb] = useState<[number, number, number]>([64, 156, 224]);

  // Focus Area controls
  const [focusRange, setFocusRange] = useState<number>(58);
  const [focusSens, setFocusSens] = useState<number>(55);
  const [focusCleanup, setFocusCleanup] = useState<number>(2);
  const [focusSoft, setFocusSoft] = useState<number>(2);

  // Subject / Sky controls
  const [segTarget, setSegTarget] = useState<'subject' | 'sky'>('subject');
  const [segThreshold, setSegThreshold] = useState<number>(52);
  const [segRefine, setSegRefine] = useState<number>(3);

  // Grow / Similar controls
  const [gsMode, setGsMode] = useState<'grow' | 'similar'>('grow');
  const [gsTolerance, setGsTolerance] = useState<number>(28);
  const [gsSpace, setGsSpace] = useState<SelectionColorSpace>('lab');

  // Transform Selection controls
  const [tfScaleX, setTfScaleX] = useState<number>(1);
  const [tfScaleY, setTfScaleY] = useState<number>(1);
  const [tfRotate, setTfRotate] = useState<number>(0);
  const [tfShiftX, setTfShiftX] = useState<number>(0);
  const [tfShiftY, setTfShiftY] = useState<number>(0);
  const [tfSkewX, setTfSkewX] = useState<number>(0);

  // 3-Stage Matting controls
  const [mattingCfg, setMattingCfg] = useState<MattingPipelineConfig>({
    edgeRadius: 6,
    smooth: 1,
    shiftEdge: 0,
    contrast: 20,
    decontaminate: 55,
    feather: 1,
  });

  // Loaded proxy source pixels
  const [proxy, setProxy] = useState<{
    width: number;
    height: number;
    rgba: Uint8ClampedArray;
  } | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (open) {
      setTab(initialTab);
      if (initialTab === 'matting') setViewMode('cutout');
    }
  }, [open, initialTab]);

  useModalEscape(open, onClose);
  const dialogRef = useAccessibleDialog<HTMLDivElement>(open);

  // Load proxy RGBA buffer from active document image
  useEffect(() => {
    if (!open || !activeDoc) return;
    let cancelled = false;
    const baseLayer = activeDoc.layers.find((l) => l.id === activeDoc.selectedLayerId && l.rasterDataUrl);
    const srcUrl = baseLayer?.rasterDataUrl ?? activeDoc.originalDataUrl;
    if (!srcUrl) {
      setProxy(null);
      return;
    }
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (cancelled) return;
      const ratio = Math.min(1, PREVIEW_MAX_DIM / Math.max(img.width || 1, img.height || 1));
      const w = Math.max(32, Math.round((img.width || 160) * ratio));
      const h = Math.max(32, Math.round((img.height || 160) * ratio));
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const ctx = c.getContext('2d');
      if (!ctx) return;
      ctx.drawImage(img, 0, 0, w, h);
      const imgData = ctx.getImageData(0, 0, w, h);
      setProxy({ width: w, height: h, rgba: imgData.data });
      // Auto-seed sample color from image center-top
      const idx = (Math.floor(h * 0.35) * w + Math.floor(w * 0.5)) * 4;
      setSampleRgb([imgData.data[idx], imgData.data[idx + 1], imgData.data[idx + 2]]);
    };
    img.onerror = () => {
      if (!cancelled) {
        const w = 160;
        const h = 120;
        const buf = new Uint8ClampedArray(w * h * 4);
        for (let i = 0; i < buf.length; i += 4) {
          buf[i] = 48;
          buf[i + 1] = 64;
          buf[i + 2] = 92;
          buf[i + 3] = 255;
        }
        setProxy({ width: w, height: h, rgba: buf });
      }
    };
    img.src = srcUrl;
    return () => {
      cancelled = true;
    };
  }, [open, activeDoc]);

  // Compute current preview mask + optional matting artifacts
  const computed = useMemo(() => {
    if (!open || !proxy) return null;
    const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const { width, height, rgba } = proxy;
    const baseMask: SoftSelectionBuffer = selection
      ? selectionRectToSoftMask(selection, width, height)
      : createSoftMask(width, height, 0);

    let incoming: SoftSelectionBuffer = baseMask;
    let trimap: Float32Array<ArrayBuffer> | null = null;
    let decontaminatedRgba: Uint8ClampedArray<ArrayBuffer> | null = null;

    if (tab === 'modify') {
      const seed = selection ? baseMask : createSoftMask(width, height, 1);
      if (modifyKind === 'feather') incoming = modifyFeather(seed, modifyAmount);
      else if (modifyKind === 'expand') incoming = modifyExpandContract(seed, modifyAmount);
      else if (modifyKind === 'contract') incoming = modifyExpandContract(seed, -modifyAmount);
      else if (modifyKind === 'border') incoming = modifyBorder(seed, modifyAmount);
      else incoming = modifySmooth(seed, modifyAmount);
    } else if (tab === 'color-range') {
      incoming = computeColorRangeSoftMask(rgba, width, height, {
        preset: crPreset,
        colorSpace: crSpace,
        sampleRgb,
        fuzziness: crFuzziness,
        range: crRange,
        invert: crInvert,
      });
    } else if (tab === 'focus-area') {
      incoming = computeFocusAreaMask(rgba, width, height, {
        inFocusRange: focusRange,
        sensitivity: focusSens,
        noiseCleanup: focusCleanup,
        softness: focusSoft,
      });
    } else if (tab === 'subject-sky') {
      incoming =
        segTarget === 'subject'
          ? computeSubjectSegmentationMask(rgba, width, height, segRefine)
          : computeSkySegmentationMask(rgba, width, height, segThreshold);
    } else if (tab === 'grow-similar') {
      incoming =
        gsMode === 'grow'
          ? computeGrowSelection(rgba, width, height, baseMask, gsTolerance, gsSpace)
          : computeSimilarSelection(rgba, width, height, baseMask, gsTolerance, gsSpace);
    } else if (tab === 'transform') {
      const seed = selection ? baseMask : (() => {
        const m = createSoftMask(width, height, 0);
        for (let y = Math.floor(height * 0.2); y < Math.floor(height * 0.8); y++) {
          for (let x = Math.floor(width * 0.2); x < Math.floor(width * 0.8); x++) {
            m.alpha[y * width + x] = 1;
          }
        }
        return m;
      })();
      incoming = transformSelectionMask(seed, {
        scaleX: tfScaleX,
        scaleY: tfScaleY,
        rotateDeg: tfRotate,
        translateX: tfShiftX,
        translateY: tfShiftY,
        skewX: tfSkewX,
      });
    } else if (tab === 'matting') {
      const seed = selection ? baseMask : computeSubjectSegmentationMask(rgba, width, height, 3);
      const res = runAlphaMattingPipeline(rgba, seed, mattingCfg);
      incoming = res.alpha;
      trimap = res.trimap;
      decontaminatedRgba = res.decontaminatedRgba;
    }

    const finalMask =
      tab === 'modify' || tab === 'transform' || tab === 'matting'
        ? incoming
        : combineSoftMasks(selection ? baseMask : null, incoming, algebra);

    const t1 = typeof performance !== 'undefined' ? performance.now() : Date.now();
    return {
      mask: finalMask,
      trimap,
      decontaminatedRgba,
      coveragePct: computeMaskCoveragePct(finalMask),
      durationMs: Math.max(0.1, Math.round((t1 - t0) * 10) / 10),
    };
  }, [
    open,
    proxy,
    selection,
    tab,
    algebra,
    modifyKind,
    modifyAmount,
    crPreset,
    crSpace,
    sampleRgb,
    crFuzziness,
    crRange,
    crInvert,
    focusRange,
    focusSens,
    focusCleanup,
    focusSoft,
    segTarget,
    segThreshold,
    segRefine,
    gsMode,
    gsTolerance,
    gsSpace,
    tfScaleX,
    tfScaleY,
    tfRotate,
    tfShiftX,
    tfShiftY,
    tfSkewX,
    mattingCfg,
  ]);

  // Render preview canvas
  useEffect(() => {
    if (!open || !proxy || !computed || !canvasRef.current) return;
    const canvas = canvasRef.current;
    canvas.width = proxy.width;
    canvas.height = proxy.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const out = ctx.createImageData(proxy.width, proxy.height);
    const d = out.data;
    const { rgba } = proxy;
    const { mask, trimap, decontaminatedRgba } = computed;

    for (let i = 0; i < proxy.width * proxy.height; i++) {
      const p = i * 4;
      const a = mask.alpha[i];
      if (viewMode === 'matte') {
        const g = Math.round(a * 255);
        d[p] = g;
        d[p + 1] = g;
        d[p + 2] = g;
        d[p + 3] = 255;
      } else if (viewMode === 'trimap' && trimap) {
        const tv = trimap[i];
        if (tv === 1) {
          d[p] = 255; d[p + 1] = 255; d[p + 2] = 255; d[p + 3] = 255;
        } else if (tv === 0) {
          d[p] = 12; d[p + 1] = 14; d[p + 2] = 18; d[p + 3] = 255;
        } else {
          d[p] = 245; d[p + 1] = 158; d[p + 2] = 11; d[p + 3] = 255;
        }
      } else if (viewMode === 'cutout') {
        const x = i % proxy.width;
        const y = Math.floor(i / proxy.width);
        const checker = ((x >> 3) + (y >> 3)) % 2 === 0 ? 44 : 68;
        const srcBuf = decontaminatedRgba ?? rgba;
        d[p] = Math.round(srcBuf[p] * a + checker * (1 - a));
        d[p + 1] = Math.round(srcBuf[p + 1] * a + checker * (1 - a));
        d[p + 2] = Math.round(srcBuf[p + 2] * a + checker * (1 - a));
        d[p + 3] = 255;
      } else {
        // Rubylith overlay: unselected tinted translucent rose
        const tint = (1 - a) * 0.58;
        d[p] = Math.round(rgba[p] * (1 - tint) + 225 * tint);
        d[p + 1] = Math.round(rgba[p + 1] * (1 - tint) + 29 * tint);
        d[p + 2] = Math.round(rgba[p + 2] * (1 - tint) + 72 * tint);
        d[p + 3] = 255;
      }
    }
    ctx.putImageData(out, 0, 0);
  }, [open, proxy, computed, viewMode]);

  if (!open || !activeDoc) return null;

  const handleSampleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (tab !== 'color-range' || !proxy || !canvasRef.current) return;
    const rect = canvasRef.current.getBoundingClientRect();
    const x = Math.max(0, Math.min(proxy.width - 1, Math.floor(((e.clientX - rect.left) / rect.width) * proxy.width)));
    const y = Math.max(0, Math.min(proxy.height - 1, Math.floor(((e.clientY - rect.top) / rect.height) * proxy.height)));
    const p = (y * proxy.width + x) * 4;
    setSampleRgb([proxy.rgba[p], proxy.rgba[p + 1], proxy.rgba[p + 2]]);
    setCrPreset('sampled');
    showToast(`Sampled RGB(${proxy.rgba[p]}, ${proxy.rgba[p + 1]}, ${proxy.rgba[p + 2]})`);
  };

  const applySelection = () => {
    if (!computed) return;
    const next = softMaskToSelectionRect(
      computed.mask,
      tab === 'modify' && modifyKind === 'feather' ? modifyAmount : undefined
    );
    setSelection(next);
    showToast(next ? `Applied soft selection (${computed.coveragePct}% coverage)` : 'Selection cleared (empty)');
    onClose();
  };

  const applyToLayerMask = () => {
    if (!computed) return;
    const next = softMaskToSelectionRect(computed.mask);
    setSelection(next);
    const dataUrl = (() => {
      const c = document.createElement('canvas');
      c.width = computed.mask.width;
      c.height = computed.mask.height;
      const ctx = c.getContext('2d');
      if (!ctx) return '';
      const img = ctx.createImageData(c.width, c.height);
      for (let i = 0; i < computed.mask.alpha.length; i++) {
        const g = Math.round(computed.mask.alpha[i] * 255);
        const p = i * 4;
        img.data[p] = g;
        img.data[p + 1] = g;
        img.data[p + 2] = g;
        img.data[p + 3] = 255;
      }
      ctx.putImageData(img, 0, 0);
      return c.toDataURL('image/png');
    })();
    if (dataUrl) {
      applySelectAndMaskResult(dataUrl, 'mask');
    }
    showToast('Applied soft matte & color-decontaminated edges to Layer Mask');
    onClose();
  };

  const saveToChannel = () => {
    if (!computed) return;
    const next = softMaskToSelectionRect(computed.mask);
    if (next) {
      setSelection(next);
      saveActiveSelectionChannel(`${tab.toUpperCase()} Mask`);
    }
  };

  return (
    <div
      ref={dialogRef}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-label={translate(language, 'modal.selectStudio')}
    >
      <div className="w-full max-w-5xl rounded-2xl border border-zinc-700 bg-zinc-950 text-zinc-100 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3 border-b border-zinc-800 bg-zinc-900/80">
          <div className="flex items-center gap-2.5">
            <Sparkles className="h-4 w-4 text-sky-400" />
            <div>
              <h2 className="text-sm font-semibold">{translate(language, 'modal.selectStudio')}</h2>
              <p className="text-[11px] text-zinc-400">
                8-bit/Float32 soft spatial-gating alpha buffer · Offline Trimap &amp; Color Decontamination
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {computed && (
              <span className="text-[11px] font-mono text-zinc-400 px-2 py-0.5 rounded bg-zinc-800">
                {computed.coveragePct}% · {computed.durationMs}ms
              </span>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label={translate(language, 'modal.close')}
              className="p-1.5 rounded-lg text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex items-center gap-1 px-4 py-2 border-b border-zinc-800 bg-zinc-900/50 overflow-x-auto">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                setTab(t.id);
                if (t.id === 'matting') setViewMode('cutout');
              }}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                tab === t.id
                  ? 'bg-sky-600 text-white'
                  : 'text-zinc-300 hover:bg-zinc-800'
              }`}
            >
              {t.icon}
              {t.label}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 overflow-hidden">
          {/* Preview Column */}
          <div className="lg:col-span-7 flex flex-col bg-zinc-900/40 p-4 border-b lg:border-b-0 lg:border-r border-zinc-800">
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-1 bg-zinc-900 rounded-lg p-0.5 border border-zinc-800">
                {(['rubylith', 'matte', 'cutout', 'trimap'] as PreviewViewMode[]).map((vm) => (
                  <button
                    key={vm}
                    type="button"
                    disabled={vm === 'trimap' && tab !== 'matting'}
                    onClick={() => setViewMode(vm)}
                    className={`px-2.5 py-1 rounded text-[11px] capitalize transition-colors ${
                      viewMode === vm
                        ? 'bg-zinc-700 text-white font-medium'
                        : 'text-zinc-400 hover:text-zinc-200 disabled:opacity-35'
                    }`}
                  >
                    {vm}
                  </button>
                ))}
              </div>
              {tab === 'color-range' && (
                <span className="text-[11px] text-sky-400">Click preview to sample color</span>
              )}
            </div>
            <div className="flex-1 min-h-[260px] flex items-center justify-center rounded-xl border border-zinc-800 bg-[#111318] p-3">
              <canvas
                ref={canvasRef}
                onClick={handleSampleClick}
                className={`max-h-[380px] w-auto max-w-full rounded border border-zinc-700/70 ${
                  tab === 'color-range' ? 'cursor-crosshair' : ''
                }`}
              />
            </div>
            {/* Selection Algebra bar */}
            {tab !== 'modify' && tab !== 'transform' && tab !== 'matting' && (
              <div className="mt-3 flex items-center justify-between gap-2 text-xs">
                <span className="text-zinc-400">Selection Algebra:</span>
                <div className="flex gap-1">
                  {(['replace', 'add', 'subtract', 'intersect'] as SelectionAlgebraMode[]).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setAlgebra(m)}
                      className={`px-2.5 py-1 rounded-md capitalize border text-[11px] ${
                        algebra === m
                          ? 'bg-sky-600/20 border-sky-500 text-sky-300 font-medium'
                          : 'bg-zinc-900 border-zinc-800 text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Controls Column */}
          <div className="lg:col-span-5 p-5 space-y-4 overflow-y-auto text-xs">
            {tab === 'modify' && (
              <div className="space-y-4">
                <div>
                  <div className="text-zinc-400 mb-2 font-medium">Boundary Operation</div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(['feather', 'expand', 'contract', 'border', 'smooth'] as const).map((op) => (
                      <button
                        key={op}
                        type="button"
                        onClick={() => setModifyKind(op)}
                        className={`px-2.5 py-2 rounded-lg capitalize border ${
                          modifyKind === op
                            ? 'bg-sky-600/20 border-sky-500 text-sky-200 font-medium'
                            : 'bg-zinc-900 border-zinc-800 text-zinc-300 hover:border-zinc-700'
                        }`}
                      >
                        {op}
                      </button>
                    ))}
                  </div>
                </div>
                <label className="block space-y-1.5">
                  <div className="flex justify-between">
                    <span className="text-zinc-300 capitalize">{modifyKind} Radius</span>
                    <span className="font-mono text-sky-400">{modifyAmount} px</span>
                  </div>
                  <input
                    type="range"
                    min={1}
                    max={24}
                    value={modifyAmount}
                    onChange={(e) => setModifyAmount(Number(e.target.value))}
                    className="w-full accent-sky-500"
                  />
                </label>
                <p className="text-[11px] text-zinc-400 leading-relaxed">
                  Feather uses edge-clamped separable Gaussian blur so canvas borders never darken. Expand, Contract, Border, and Smooth use circular morphological kernels.
                </p>
              </div>
            )}

            {tab === 'color-range' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-zinc-300 font-medium">Sampled Color</span>
                  <div className="flex items-center gap-2">
                    <span
                      className="w-5 h-5 rounded border border-zinc-600"
                      style={{ backgroundColor: `rgb(${sampleRgb[0]},${sampleRgb[1]},${sampleRgb[2]})` }}
                    />
                    <span className="font-mono text-[11px] text-zinc-400">
                      {sampleRgb.join(', ')}
                    </span>
                  </div>
                </div>
                <div>
                  <div className="text-zinc-400 mb-1.5">Tonal / Color Target</div>
                  <div className="grid grid-cols-4 gap-1">
                    {(['sampled', 'highlights', 'midtones', 'shadows', 'reds', 'greens', 'blues'] as ColorRangePreset[]).map(
                      (p) => (
                        <button
                          key={p}
                          type="button"
                          onClick={() => setCrPreset(p)}
                          className={`px-2 py-1.5 rounded capitalize border text-[11px] ${
                            crPreset === p
                              ? 'bg-sky-600/20 border-sky-500 text-sky-200'
                              : 'bg-zinc-900 border-zinc-800 text-zinc-300'
                          }`}
                        >
                          {p}
                        </button>
                      )
                    )}
                  </div>
                </div>
                <div>
                  <div className="text-zinc-400 mb-1.5">Color Space Distance</div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(['lab', 'hsv', 'rgb'] as SelectionColorSpace[]).map((sp) => (
                      <button
                        key={sp}
                        type="button"
                        onClick={() => setCrSpace(sp)}
                        className={`px-2.5 py-1.5 rounded uppercase border text-[11px] ${
                          crSpace === sp
                            ? 'bg-sky-600/20 border-sky-500 text-sky-200 font-semibold'
                            : 'bg-zinc-900 border-zinc-800 text-zinc-300'
                        }`}
                      >
                        {sp}
                      </button>
                    ))}
                  </div>
                </div>
                <label className="block space-y-1">
                  <div className="flex justify-between">
                    <span>Fuzziness</span>
                    <span className="font-mono text-sky-400">{crFuzziness}</span>
                  </div>
                  <input
                    type="range"
                    min={5}
                    max={100}
                    value={crFuzziness}
                    onChange={(e) => setCrFuzziness(Number(e.target.value))}
                    className="w-full accent-sky-500"
                  />
                </label>
                <label className="block space-y-1">
                  <div className="flex justify-between">
                    <span>Range Clamp</span>
                    <span className="font-mono text-sky-400">{crRange}%</span>
                  </div>
                  <input
                    type="range"
                    min={5}
                    max={100}
                    value={crRange}
                    onChange={(e) => setCrRange(Number(e.target.value))}
                    className="w-full accent-sky-500"
                  />
                </label>
                <label className="flex items-center gap-2 text-zinc-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={crInvert}
                    onChange={(e) => setCrInvert(e.target.checked)}
                    className="accent-sky-500"
                  />
                  Invert color range mask
                </label>
              </div>
            )}

            {tab === 'focus-area' && (
              <div className="space-y-4">
                <p className="text-[11px] text-zinc-400">
                  Separates sharp, in-focus regions from bokeh/blur using a Laplacian + Sobel edge energy map with morphological cleanup.
                </p>
                <label className="block space-y-1">
                  <div className="flex justify-between">
                    <span>In-Focus Range</span>
                    <span className="font-mono text-sky-400">{focusRange}%</span>
                  </div>
                  <input
                    type="range"
                    min={10}
                    max={95}
                    value={focusRange}
                    onChange={(e) => setFocusRange(Number(e.target.value))}
                    className="w-full accent-sky-500"
                  />
                </label>
                <label className="block space-y-1">
                  <div className="flex justify-between">
                    <span>Edge Energy Sensitivity</span>
                    <span className="font-mono text-sky-400">{focusSens}%</span>
                  </div>
                  <input
                    type="range"
                    min={10}
                    max={100}
                    value={focusSens}
                    onChange={(e) => setFocusSens(Number(e.target.value))}
                    className="w-full accent-sky-500"
                  />
                </label>
                <label className="block space-y-1">
                  <div className="flex justify-between">
                    <span>Noise Cleanup (Morphology)</span>
                    <span className="font-mono text-sky-400">{focusCleanup}</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={8}
                    value={focusCleanup}
                    onChange={(e) => setFocusCleanup(Number(e.target.value))}
                    className="w-full accent-sky-500"
                  />
                </label>
                <label className="block space-y-1">
                  <div className="flex justify-between">
                    <span>Edge Softness</span>
                    <span className="font-mono text-sky-400">{focusSoft} px</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={12}
                    value={focusSoft}
                    onChange={(e) => setFocusSoft(Number(e.target.value))}
                    className="w-full accent-sky-500"
                  />
                </label>
              </div>
            )}

            {tab === 'subject-sky' && (
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setSegTarget('subject')}
                    className={`flex items-center justify-center gap-2 py-2.5 rounded-xl border ${
                      segTarget === 'subject'
                        ? 'bg-sky-600/20 border-sky-500 text-sky-200 font-medium'
                        : 'bg-zinc-900 border-zinc-800 text-zinc-300'
                    }`}
                  >
                    <UserRound className="h-4 w-4" />
                    Select Subject
                  </button>
                  <button
                    type="button"
                    onClick={() => setSegTarget('sky')}
                    className={`flex items-center justify-center gap-2 py-2.5 rounded-xl border ${
                      segTarget === 'sky'
                        ? 'bg-sky-600/20 border-sky-500 text-sky-200 font-medium'
                        : 'bg-zinc-900 border-zinc-800 text-zinc-300'
                    }`}
                  >
                    <Cloud className="h-4 w-4" />
                    Select Sky
                  </button>
                </div>
                {segTarget === 'subject' ? (
                  <label className="block space-y-1">
                    <div className="flex justify-between">
                      <span>Edge Refine Radius</span>
                      <span className="font-mono text-sky-400">{segRefine} px</span>
                    </div>
                    <input
                      type="range"
                      min={1}
                      max={8}
                      value={segRefine}
                      onChange={(e) => setSegRefine(Number(e.target.value))}
                      className="w-full accent-sky-500"
                    />
                  </label>
                ) : (
                  <label className="block space-y-1">
                    <div className="flex justify-between">
                      <span>Horizon &amp; Sky Threshold</span>
                      <span className="font-mono text-sky-400">{segThreshold}%</span>
                    </div>
                    <input
                      type="range"
                      min={15}
                      max={90}
                      value={segThreshold}
                      onChange={(e) => setSegThreshold(Number(e.target.value))}
                      className="w-full accent-sky-500"
                    />
                  </label>
                )}
                <p className="text-[11px] text-zinc-400 leading-relaxed">
                  Runs 100% offline: Subject uses border-estimated Lab contrast + center saliency; Sky uses horizon-aware vertical prior + sky chroma + smoothness variance.
                </p>
              </div>
            )}

            {tab === 'grow-similar' && (
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setGsMode('grow')}
                    className={`py-2 rounded-lg border ${
                      gsMode === 'grow'
                        ? 'bg-sky-600/20 border-sky-500 text-sky-200 font-medium'
                        : 'bg-zinc-900 border-zinc-800 text-zinc-300'
                    }`}
                  >
                    Grow (Contiguous BFS)
                  </button>
                  <button
                    type="button"
                    onClick={() => setGsMode('similar')}
                    className={`py-2 rounded-lg border ${
                      gsMode === 'similar'
                        ? 'bg-sky-600/20 border-sky-500 text-sky-200 font-medium'
                        : 'bg-zinc-900 border-zinc-800 text-zinc-300'
                    }`}
                  >
                    Similar (Global Match)
                  </button>
                </div>
                <label className="block space-y-1">
                  <div className="flex justify-between">
                    <span>Tolerance</span>
                    <span className="font-mono text-sky-400">{gsTolerance}%</span>
                  </div>
                  <input
                    type="range"
                    min={5}
                    max={95}
                    value={gsTolerance}
                    onChange={(e) => setGsTolerance(Number(e.target.value))}
                    className="w-full accent-sky-500"
                  />
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  {(['lab', 'hsv', 'rgb'] as SelectionColorSpace[]).map((sp) => (
                    <button
                      key={sp}
                      type="button"
                      onClick={() => setGsSpace(sp)}
                      className={`py-1.5 rounded uppercase border text-[11px] ${
                        gsSpace === sp
                          ? 'bg-sky-600/20 border-sky-500 text-sky-200 font-semibold'
                          : 'bg-zinc-900 border-zinc-800 text-zinc-300'
                      }`}
                    >
                      {sp}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {tab === 'transform' && (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-zinc-300 font-medium flex items-center gap-1.5">
                    <Maximize2 className="h-3.5 w-3.5 text-sky-400" />
                    Affine Selection Transform
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setTfScaleX(1);
                      setTfScaleY(1);
                      setTfRotate(0);
                      setTfShiftX(0);
                      setTfShiftY(0);
                      setTfSkewX(0);
                    }}
                    className="flex items-center gap-1 text-[11px] text-zinc-400 hover:text-zinc-200"
                  >
                    <RotateCcw className="h-3 w-3" /> Reset
                  </button>
                </div>
                {[
                  { label: 'Scale X', val: tfScaleX, set: setTfScaleX, min: 0.2, max: 2.2, step: 0.05, fmt: `${Math.round(tfScaleX * 100)}%` },
                  { label: 'Scale Y', val: tfScaleY, set: setTfScaleY, min: 0.2, max: 2.2, step: 0.05, fmt: `${Math.round(tfScaleY * 100)}%` },
                  { label: 'Rotate', val: tfRotate, set: setTfRotate, min: -180, max: 180, step: 1, fmt: `${tfRotate}°` },
                  { label: 'Shift X', val: tfShiftX, set: setTfShiftX, min: -0.45, max: 0.45, step: 0.01, fmt: `${Math.round(tfShiftX * 100)}%` },
                  { label: 'Shift Y', val: tfShiftY, set: setTfShiftY, min: -0.45, max: 0.45, step: 0.01, fmt: `${Math.round(tfShiftY * 100)}%` },
                  { label: 'Skew X', val: tfSkewX, set: setTfSkewX, min: -0.6, max: 0.6, step: 0.02, fmt: tfSkewX.toFixed(2) },
                ].map((c) => (
                  <label key={c.label} className="block space-y-0.5">
                    <div className="flex justify-between">
                      <span>{c.label}</span>
                      <span className="font-mono text-sky-400">{c.fmt}</span>
                    </div>
                    <input
                      type="range"
                      min={c.min}
                      max={c.max}
                      step={c.step}
                      value={c.val}
                      onChange={(e) => c.set(Number(e.target.value))}
                      className="w-full accent-sky-500"
                    />
                  </label>
                ))}
                <p className="text-[11px] text-zinc-400">
                  Transforms only the selection alpha buffer — image pixels remain untouched.
                </p>
              </div>
            )}

            {tab === 'matting' && (
              <div className="space-y-3">
                <div className="p-2.5 rounded-lg bg-sky-500/10 border border-sky-500/30 text-[11px] text-sky-200">
                  3-Stage Hair &amp; Edge Pipeline: <strong>Trimap</strong> (FG/BG/Unknown) → <strong>Color-Line Alpha Matting</strong> → <strong>Color Decontamination</strong>.
                </div>
                {[
                  { key: 'edgeRadius' as const, label: 'Trimap Edge Radius', min: 1, max: 16, unit: 'px' },
                  { key: 'smooth' as const, label: 'Smooth', min: 0, max: 8, unit: 'px' },
                  { key: 'feather' as const, label: 'Feather', min: 0, max: 12, unit: 'px' },
                  { key: 'shiftEdge' as const, label: 'Shift Edge', min: -100, max: 100, unit: '%' },
                  { key: 'contrast' as const, label: 'Contrast', min: 0, max: 100, unit: '%' },
                  { key: 'decontaminate' as const, label: 'Decontaminate Colors', min: 0, max: 100, unit: '%' },
                ].map((s) => (
                  <label key={s.key} className="block space-y-0.5">
                    <div className="flex justify-between">
                      <span>{s.label}</span>
                      <span className="font-mono text-sky-400">
                        {mattingCfg[s.key]}
                        {s.unit}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={s.min}
                      max={s.max}
                      value={mattingCfg[s.key]}
                      onChange={(e) =>
                        setMattingCfg((prev) => ({ ...prev, [s.key]: Number(e.target.value) }))
                      }
                      className="w-full accent-sky-500"
                    />
                  </label>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 border-t border-zinc-800 bg-zinc-900/70">
          <button
            type="button"
            onClick={saveToChannel}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-700 text-xs text-zinc-200 hover:bg-zinc-800"
          >
            <Save className="h-3.5 w-3.5" />
            Save as Alpha Channel
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-1.5 rounded-lg border border-zinc-700 text-xs text-zinc-300 hover:bg-zinc-800"
            >
              Cancel
            </button>
            {tab === 'matting' && (
              <button
                type="button"
                onClick={applyToLayerMask}
                className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium"
              >
                <Layers className="h-3.5 w-3.5" />
                Apply to Layer Mask
              </button>
            )}
            <button
              type="button"
              onClick={applySelection}
              className="flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-medium"
            >
              <Check className="h-3.5 w-3.5" />
              Apply Selection
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
