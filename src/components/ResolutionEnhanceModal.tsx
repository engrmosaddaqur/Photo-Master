import { useModalEscape } from '../hooks/useModalEscape';
import { useAccessibleDialog } from '../hooks/useAccessibleDialog';
import { translate } from '../i18n/translations';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Loader2,
  Maximize2,
  Sliders,
  Sparkles,
  Wand2,
  X,
  ZoomIn,
} from 'lucide-react';
import { useEditor } from '../state/EditorContext';
import {
  RESOLUTION_ENHANCE_PRESETS,
  resolveTargetResolutionDimensions,
} from '../services/pixelTools';
import { enhanceResolutionAsync } from '../preset-engine/workerClient';
import { loadImageElement } from '../services/samplePhotos';
import {
  AiResolutionAnalysis,
  ResolutionEnhancePresetId,
  ResolutionScaleMode,
} from '../types/editor';

const SCALE_OPTIONS: Array<{ id: ResolutionScaleMode; label: string; hint: string }> = [
  { id: '1x', label: '1× Restore', hint: 'Native clarity & de-blur' },
  { id: '1.5x', label: '1.5× HD+', hint: 'Moderate print enlarge' },
  { id: '2x', label: '2× Ultra', hint: 'Balanced 2× super-res' },
  { id: '4x', label: '4× Super', hint: 'Maximum detail scale' },
  { id: '4k', label: '4K UHD', hint: '3840px mastering target' },
];

export const ResolutionEnhanceModal: React.FC = () => {
  const {
    activeDoc,
    resolutionModalOpen,
    setResolutionModalOpen,
    performResolutionEnhance,
    analyzeAiResolution,
    isProcessingAi,
    language,
  } = useEditor();
  useModalEscape(resolutionModalOpen, () => setResolutionModalOpen(false));
  const dialogRef = useAccessibleDialog<HTMLDivElement>(resolutionModalOpen);


  const [presetId, setPresetId] = useState<ResolutionEnhancePresetId>('hd-clarity');
  const [scale, setScale] = useState<ResolutionScaleMode>('2x');
  const [detailBoost, setDetailBoost] = useState<number>(62);
  const [denoisePrepass, setDenoisePrepass] = useState<number>(24);
  const [haloSuppression, setHaloSuppression] = useState<number>(72);
  const [microContrast, setMicroContrast] = useState<number>(38);
  const [previewMode, setPreviewMode] = useState<'split' | 'after' | 'before'>('split');
  const [aiDiagnosis, setAiDiagnosis] = useState<AiResolutionAnalysis | null>(null);
  const [isApplying, setIsApplying] = useState<boolean>(false);

  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!resolutionModalOpen) return;
    const def = RESOLUTION_ENHANCE_PRESETS[0];
    setPresetId(def.id);
    setScale(def.defaultScale);
    setDetailBoost(def.detailBoost);
    setDenoisePrepass(def.denoisePrepass);
    setHaloSuppression(def.haloSuppression);
    setMicroContrast(def.microContrast);
    setAiDiagnosis(null);
    setPreviewMode('split');
  }, [resolutionModalOpen, activeDoc?.id]);

  const targetDims = useMemo(() => {
    if (!activeDoc) return { width: 0, height: 0 };
    return resolveTargetResolutionDimensions(activeDoc.width, activeDoc.height, scale);
  }, [activeDoc, scale]);

  // Render live 1:1 center crop comparison preview using enhanceResolutionBuffer
  useEffect(() => {
    if (!resolutionModalOpen || !activeDoc) return;
    let cancelled = false;

    const renderPreview = async () => {
      const canvas = previewCanvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const outW = 360;
      const outH = 260;
      canvas.width = outW;
      canvas.height = outH;

      try {
        const img = await loadImageElement(activeDoc.originalDataUrl);
        if (cancelled) return;
        const imgW = img.naturalWidth || img.width || activeDoc.width;
        const imgH = img.naturalHeight || img.height || activeDoc.height;

        // Extract a compact center patch (~140px) so interactive slider tuning feels instant
        const patchW = Math.max(48, Math.min(160, Math.round(imgW * 0.45)));
        const patchH = Math.max(36, Math.min(120, Math.round(imgH * 0.45)));
        const sx = Math.max(0, Math.round((imgW - patchW) / 2));
        const sy = Math.max(0, Math.round((imgH - patchH) / 2));

        const srcCanvas = document.createElement('canvas');
        srcCanvas.width = patchW;
        srcCanvas.height = patchH;
        const sCtx = srcCanvas.getContext('2d', { willReadFrequently: true });
        if (!sCtx) return;
        sCtx.drawImage(img, sx, sy, patchW, patchH, 0, 0, patchW, patchH);
        const srcData = sCtx.getImageData(0, 0, patchW, patchH);

        const previewScale: ResolutionScaleMode = scale === '1x' ? '1x' : '2x';
        const enhanced = await enhanceResolutionAsync(srcData.data, patchW, patchH, {
          scale: previewScale,
          presetId,
          detailBoost,
          denoisePrepass,
          haloSuppression,
          microContrast,
        });
        if (cancelled) return;

        const enhCanvas = document.createElement('canvas');
        enhCanvas.width = enhanced.width;
        enhCanvas.height = enhanced.height;
        const eCtx = enhCanvas.getContext('2d');
        if (!eCtx) return;
        eCtx.putImageData(
          new ImageData(new Uint8ClampedArray(enhanced.data), enhanced.width, enhanced.height),
          0,
          0
        );

        ctx.clearRect(0, 0, outW, outH);
        if (previewMode === 'before') {
          ctx.imageSmoothingEnabled = false;
          ctx.drawImage(srcCanvas, 0, 0, outW, outH);
        } else if (previewMode === 'after') {
          ctx.imageSmoothingEnabled = true;
          ctx.drawImage(enhCanvas, 0, 0, outW, outH);
        } else {
          const splitX = Math.round(outW / 2);
          ctx.save();
          ctx.beginPath();
          ctx.rect(0, 0, splitX, outH);
          ctx.clip();
          ctx.imageSmoothingEnabled = false;
          ctx.drawImage(srcCanvas, 0, 0, outW, outH);
          ctx.restore();

          ctx.save();
          ctx.beginPath();
          ctx.rect(splitX, 0, outW - splitX, outH);
          ctx.clip();
          ctx.imageSmoothingEnabled = true;
          ctx.drawImage(enhCanvas, 0, 0, outW, outH);
          ctx.restore();

          ctx.strokeStyle = '#f59e0b';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(splitX, 0);
          ctx.lineTo(splitX, outH);
          ctx.stroke();
        }
      } catch {
        // Headless fallback
        ctx.fillStyle = '#18181b';
        ctx.fillRect(0, 0, outW, outH);
      }
    };

    void renderPreview();
    return () => {
      cancelled = true;
    };
  }, [
    resolutionModalOpen,
    activeDoc,
    presetId,
    scale,
    detailBoost,
    denoisePrepass,
    haloSuppression,
    microContrast,
    previewMode,
  ]);

  if (!resolutionModalOpen || !activeDoc) return null;

  const srcMp = ((activeDoc.width * activeDoc.height) / 1_000_000).toFixed(2);
  const dstMp = ((targetDims.width * targetDims.height) / 1_000_000).toFixed(2);

  const handleSelectPreset = (id: ResolutionEnhancePresetId) => {
    const found = RESOLUTION_ENHANCE_PRESETS.find((p) => p.id === id);
    if (!found) return;
    setPresetId(found.id);
    setScale(found.defaultScale);
    setDetailBoost(found.detailBoost);
    setDenoisePrepass(found.denoisePrepass);
    setHaloSuppression(found.haloSuppression);
    setMicroContrast(found.microContrast);
  };

  const handleAiAnalyze = async () => {
    const res = await analyzeAiResolution(true);
    if (!res) return;
    setAiDiagnosis(res);
    setPresetId(res.recommendedPresetId);
    setScale(res.recommendedScale);
    setDetailBoost(res.detailBoost);
    setDenoisePrepass(res.denoisePrepass);
    setHaloSuppression(res.haloSuppression);
    setMicroContrast(res.microContrast);
  };

  const handleApply = async () => {
    setIsApplying(true);
    try {
      await performResolutionEnhance({
        scale,
        presetId,
        detailBoost,
        denoisePrepass,
        haloSuppression,
        microContrast,
      });
      setResolutionModalOpen(false);
    } finally {
      setIsApplying(false);
    }
  };

  return (
    <div
      onClick={() => setResolutionModalOpen(false)}
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4"
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label={translate(language, 'modal.resolution')}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-4xl max-h-[92vh] flex flex-col rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 shadow-2xl overflow-hidden text-zinc-900 dark:text-zinc-100 studio-modal-enter"
      >
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-sky-500/15 text-sky-500 flex items-center justify-center shrink-0">
              <Maximize2 className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-display font-semibold">{translate(language, 'modal.resolution')}</h2>
              <p className="text-[11px] text-zinc-500">
                Catmull-Rom Super-Resolution, anti-ringing detail synthesis &amp; AI sharpness tuning
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label={translate(language, 'modal.close')}
            onClick={() => setResolutionModalOpen(false)}
            className="p-1.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-500"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 grid grid-cols-1 lg:grid-cols-12 gap-5 text-xs">
          {/* Left Column: Live Before/After Loupe & Dimensions */}
          <div className="lg:col-span-5 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-medium text-zinc-500 flex items-center gap-1.5">
                <ZoomIn className="w-3.5 h-3.5 text-sky-500" />
                Live 1:1 Detail Preview
              </span>
              <div className="flex items-center gap-1 bg-zinc-100 dark:bg-zinc-800 p-0.5 rounded-lg">
                {(['split', 'before', 'after'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setPreviewMode(m)}
                    className={`px-2 py-1 rounded-md text-[10px] font-medium capitalize transition-colors ${
                      previewMode === m
                        ? 'bg-sky-600 text-white font-semibold'
                        : 'text-zinc-600 dark:text-zinc-300'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>

            <div className="relative rounded-xl overflow-hidden border border-zinc-200 dark:border-zinc-800 bg-zinc-950 aspect-[18/13] flex items-center justify-center">
              <canvas ref={previewCanvasRef} className="w-full h-full object-cover" />
              {previewMode === 'split' && (
                <>
                  <span className="absolute top-2 left-2 px-1.5 py-0.5 rounded bg-black/70 text-[10px] font-mono-nums text-zinc-200">
                    Original
                  </span>
                  <span className="absolute top-2 right-2 px-1.5 py-0.5 rounded bg-sky-500/90 text-[10px] font-mono-nums font-semibold text-zinc-950">
                    {scale.toUpperCase()} Enhanced
                  </span>
                </>
              )}
            </div>

            {/* Output Dimensions Metric Bar */}
            <div className="grid grid-cols-2 gap-2 p-3 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800">
              <div>
                <div className="text-[10px] uppercase tracking-wider text-zinc-500">Source Input</div>
                <div className="font-mono-nums text-sm font-semibold mt-0.5">
                  {activeDoc.width} × {activeDoc.height}
                </div>
                <div className="font-mono-nums text-[10px] text-zinc-500">{srcMp} MP</div>
              </div>
              <div className="border-l border-zinc-200 dark:border-zinc-800 pl-3">
                <div className="text-[10px] uppercase tracking-wider text-sky-500 font-semibold">
                  Target Output
                </div>
                <div className="font-mono-nums text-sm font-semibold text-sky-500 mt-0.5">
                  {targetDims.width} × {targetDims.height}
                </div>
                <div className="font-mono-nums text-[10px] text-zinc-500">{dstMp} MP</div>
              </div>
            </div>

            {/* AI Sharpness Analyzer Card */}
            <div className="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="font-semibold flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-sky-500" />
                  <span>AI Acuity &amp; Noise Analyzer</span>
                </div>
                <button
                  type="button"
                  onClick={handleAiAnalyze}
                  disabled={isProcessingAi || isApplying}
                  className="px-2.5 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-[11px] font-semibold flex items-center gap-1.5 whitespace-nowrap disabled:opacity-50"
                >
                  {isProcessingAi ? (
                    <Loader2 className="w-3 h-3 animate-spin" />
                  ) : (
                    <Wand2 className="w-3 h-3" />
                  )}
                  AI Analyze &amp; Auto-Tune
                </button>
              </div>

              {aiDiagnosis ? (
                <div className="space-y-1.5 pt-1 border-t border-zinc-200 dark:border-zinc-800">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-medium text-zinc-700 dark:text-zinc-200">
                      Acuity Score:{' '}
                      <span className="font-mono-nums font-bold text-sky-500">
                        {aiDiagnosis.sharpnessScore}/100
                      </span>
                    </span>
                    <span className="px-1.5 py-0.5 rounded bg-zinc-200 dark:bg-zinc-800 text-[10px] font-medium">
                      {aiDiagnosis.source === 'gemini' ? 'Gemini Vision AI' : 'Local Acuity Engine'}
                    </span>
                  </div>
                  <div className="text-[11px] text-zinc-500">
                    Subject: <span className="text-zinc-700 dark:text-zinc-300">{aiDiagnosis.subjectFocus}</span> ·{' '}
                    <span>{aiDiagnosis.artifactSeverity}</span>
                  </div>
                  <p className="text-[11px] text-zinc-600 dark:text-zinc-400 leading-relaxed">
                    {aiDiagnosis.explanation}
                  </p>
                </div>
              ) : (
                <p className="text-[11px] text-zinc-500 leading-relaxed">
                  Scan soft focus, compression artifacts, and subject edges to auto-select the ideal preset and scale factor.
                </p>
              )}
            </div>
          </div>

          {/* Right Column: Scale Factor, Presets & Manual Sliders */}
          <div className="lg:col-span-7 space-y-4">
            {/* Target Scale Modes */}
            <div className="space-y-1.5">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                1. Resolution Scale Factor
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
                {SCALE_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setScale(opt.id)}
                    className={`p-2 rounded-xl border text-left transition-colors ${
                      scale === opt.id
                        ? 'bg-sky-500/15 border-sky-500 text-sky-500 font-semibold'
                        : 'bg-zinc-50 dark:bg-zinc-950 border-zinc-200 dark:border-zinc-800 hover:border-zinc-400 dark:hover:border-zinc-600'
                    }`}
                  >
                    <div className="text-xs font-mono-nums">{opt.label}</div>
                    <div className="text-[10px] text-zinc-500 truncate mt-0.5">{opt.hint}</div>
                  </button>
                ))}
              </div>
            </div>

            {/* Super-Resolution Presets */}
            <div className="space-y-1.5">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                2. Resolution Enhancement Presets
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {RESOLUTION_ENHANCE_PRESETS.map((p) => {
                  const selected = presetId === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => handleSelectPreset(p.id)}
                      className={`p-2.5 rounded-xl border text-left transition-colors ${
                        selected
                          ? 'bg-sky-500/15 border-sky-500'
                          : 'bg-zinc-50 dark:bg-zinc-950 border-zinc-200 dark:border-zinc-800 hover:border-zinc-400 dark:hover:border-zinc-600'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className={`font-semibold text-xs ${selected ? 'text-sky-500' : ''}`}>
                          {p.name}
                        </span>
                        <span className="font-mono-nums text-[10px] px-1.5 py-0.5 rounded bg-zinc-200/70 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 uppercase">
                          {p.defaultScale}
                        </span>
                      </div>
                      <p className="text-[11px] text-zinc-500 mt-1 line-clamp-2">{p.subtitle}</p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Fine-Tune Engine Sliders */}
            <div className="space-y-3 p-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 flex items-center gap-1.5">
                <Sliders className="w-3.5 h-3.5 text-sky-500" />
                3. Super-Resolution Tuning Controls
              </div>

              {(
                [
                  {
                    label: 'Detail Synthesis',
                    value: detailBoost,
                    set: setDetailBoost,
                    hint: 'Directional edge sharpness and fine texture recovery',
                  },
                  {
                    label: 'Artifact & Noise Clean',
                    value: denoisePrepass,
                    set: setDenoisePrepass,
                    hint: 'Bilateral pre-upscale smoothing of JPEG blocks and sensor grain',
                  },
                  {
                    label: 'Anti-Ringing Guard',
                    value: haloSuppression,
                    set: setHaloSuppression,
                    hint: 'Suppresses white/black halo overshoots along high-contrast edges',
                  },
                  {
                    label: 'Micro-Contrast',
                    value: microContrast,
                    set: setMicroContrast,
                    hint: 'Adds crisp local tonal punch after upsampling',
                  },
                ] as const
              ).map((slider) => (
                <div key={slider.label} className="space-y-1">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-medium text-zinc-700 dark:text-zinc-200">{slider.label}</span>
                    <span className="font-mono-nums text-sky-500 font-semibold">{slider.value}%</span>
                  </div>
                  <input
                    type="range"
                    aria-label={slider.label}
                    min={0}
                    max={100}
                    value={slider.value}
                    onChange={(e) => slider.set(Number(e.target.value))}
                    className="w-full studio-slider"
                  />
                  <div className="text-[10px] text-zinc-500">{slider.hint}</div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-3 bg-zinc-50 dark:bg-zinc-950/60 shrink-0">
          <div className="text-[11px] text-zinc-500 font-mono-nums hidden sm:block">
            Output: {targetDims.width} × {targetDims.height} px ({dstMp} MP)
          </div>
          <div className="flex items-center gap-2 ml-auto">
            <button
              type="button"
              onClick={() => setResolutionModalOpen(false)}
              className="px-3.5 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 text-xs font-medium hover:bg-zinc-100 dark:hover:bg-zinc-800"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={isApplying || isProcessingAi}
              onClick={handleApply}
              className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold flex items-center gap-1.5 disabled:opacity-50 whitespace-nowrap"
            >
              {isApplying ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
              Apply Resolution Enhancement
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
