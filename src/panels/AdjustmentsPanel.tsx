import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Aperture,
  Camera,
  Circle,
  Eye,
  EyeOff,
  Loader2,
  Minus,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { AiDenoiseResult, useEditor } from '../state/EditorContext';
import { translate, TranslationKey } from '../i18n/translations';
import {
  DEFAULT_HSL_MIXER,
  DEFAULT_PARAMETERS,
  DEFAULT_TONE_CURVE,
} from '../preset-engine/engine';
import {
  HslChannelAdjustment,
  HslChannelKey,
  HslMixerParams,
  LensCorrectionParams,
  LocalAdjustmentMask,
  PresetParameters,
  ToneCurveParams,
} from '../types/editor';
import { loadImageElement } from '../services/samplePhotos';
import { analyzeLowLightNoiseProfile, LowLightNoiseProfile } from '../services/lensCorrection';
import { ToneCurveEditor } from '../components/ToneCurveEditor';
import { ColorGradingWheels } from '../components/ColorGradingWheels';

const HSL_CHANNELS: Array<{ key: HslChannelKey; label: string; dotClass: string }> = [
  { key: 'reds', label: 'Red', dotClass: 'bg-red-500' },
  { key: 'oranges', label: 'Orange', dotClass: 'bg-orange-500' },
  { key: 'yellows', label: 'Yellow', dotClass: 'bg-yellow-400' },
  { key: 'greens', label: 'Green', dotClass: 'bg-emerald-500' },
  { key: 'blues', label: 'Blue', dotClass: 'bg-sky-500' },
  { key: 'purples', label: 'Purple', dotClass: 'bg-purple-500' },
];

const SLIDER_GROUPS: Array<{
  title: string;
  titleKey: TranslationKey;
  items: Array<{ key: keyof PresetParameters; label: string; min: number; max: number }>;
}> = [
  {
    title: 'Light & Tone',
    titleKey: 'adjustments.lightTone',
    items: [
      { key: 'exposure', label: 'Exposure', min: -50, max: 50 },
      { key: 'brightness', label: 'Brightness', min: -50, max: 50 },
      { key: 'contrast', label: 'Contrast', min: -50, max: 50 },
      { key: 'highlights', label: 'Highlights', min: -60, max: 60 },
      { key: 'shadows', label: 'Shadows', min: -60, max: 60 },
      { key: 'whites', label: 'Whites', min: -40, max: 40 },
      { key: 'blacks', label: 'Blacks', min: -40, max: 40 },
    ],
  },
  {
    title: 'Color & Balance',
    titleKey: 'adjustments.colorBalance',
    items: [
      { key: 'temperature', label: 'Temperature', min: -50, max: 50 },
      { key: 'tint', label: 'Tint', min: -40, max: 40 },
      { key: 'vibrance', label: 'Vibrance', min: -50, max: 60 },
      { key: 'saturation', label: 'Saturation', min: -100, max: 60 },
      { key: 'hue', label: 'Hue Shift', min: -180, max: 180 },
    ],
  },
  {
    title: 'Detail & Optics',
    titleKey: 'adjustments.detailOptics',
    items: [
      { key: 'clarity', label: 'Clarity', min: -30, max: 50 },
      { key: 'sharpen', label: 'Sharpen', min: 0, max: 60 },
      { key: 'grain', label: 'Film Grain', min: 0, max: 40 },
      { key: 'vignette', label: 'Vignette', min: 0, max: 60 },
      { key: 'fade', label: 'Matte Fade', min: 0, max: 45 },
    ],
  },
  {
    title: 'Tone Curves & Levels',
    titleKey: 'adjustments.toneCurves',
    items: [
      { key: 'curveShadows', label: 'Shadow Curve', min: -30, max: 30 },
      { key: 'curveMidtones', label: 'Midtone Curve', min: -30, max: 30 },
      { key: 'curveHighlights', label: 'Highlight Curve', min: -30, max: 30 },
    ],
  },
];

export const AdjustmentsPanel: React.FC = React.memo(() => {
  const {
    activeDoc,
    manualAdjustments,
    updateManualAdjustment,
    commitAdjustmentHistory,
    setIsPreviewDragging,
    activeLocalMaskId,
    setActiveLocalMaskId,
    resetAllEdits,
    analyzeAiDenoise,
    applyAutoLensCorrection,
    isProcessingAi,
    aiError,
    clearAiError,
    language,
  } = useEditor();

  const [aiDenoiseInfo, setAiDenoiseInfo] = useState<AiDenoiseResult | null>(null);
  const [localNoiseProfile, setLocalNoiseProfile] = useState<LowLightNoiseProfile | null>(null);
  const [lensSummary, setLensSummary] = useState<string | null>(null);
  const [selectedHslChannel, setSelectedHslChannel] = useState<HslChannelKey>('reds');

  const denoiseValue = manualAdjustments.denoise ?? 0;
  const creative = { ...DEFAULT_PARAMETERS.creative, ...(manualAdjustments.creative ?? {}) };
  const lens: LensCorrectionParams = {
    ...DEFAULT_PARAMETERS.lensCorrection,
    ...(manualAdjustments.lensCorrection ?? {}),
  };
  const hsl: HslMixerParams = {
    ...DEFAULT_HSL_MIXER,
    ...(manualAdjustments.hsl ?? {}),
  };
  const toneCurve: ToneCurveParams = {
    ...DEFAULT_TONE_CURVE,
    ...(manualAdjustments.toneCurve ?? {}),
  };
  const splitToning = {
    ...DEFAULT_PARAMETERS.splitToning,
    ...(manualAdjustments.splitToning ?? {}),
  };
  const localMasks: LocalAdjustmentMask[] = manualAdjustments.localMasks ?? [];
  const activeMask = localMasks.find((m) => m.id === activeLocalMaskId) ?? localMasks[0] ?? null;

  useEffect(() => {
    const endDrag = () => setIsPreviewDragging(false);
    window.addEventListener('pointerup', endDrag);
    window.addEventListener('pointercancel', endDrag);
    return () => {
      window.removeEventListener('pointerup', endDrag);
      window.removeEventListener('pointercancel', endDrag);
    };
  }, [setIsPreviewDragging]);

  // Clear stale AI diagnostics & compute lightweight local noise profile when switching photos
  useEffect(() => {
    setAiDenoiseInfo(null);
    setLensSummary(null);
    if (!activeDoc?.originalDataUrl) {
      setLocalNoiseProfile(null);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const img = await loadImageElement(activeDoc.originalDataUrl);
        if (cancelled) return;
        const c = document.createElement('canvas');
        const sw = 120;
        const sh = Math.max(60, Math.round((img.height / img.width) * sw));
        c.width = sw;
        c.height = sh;
        const ctx = c.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, sw, sh);
        const imgData = ctx.getImageData(0, 0, sw, sh);
        const profile = analyzeLowLightNoiseProfile(imgData.data, sw, sh, activeDoc.exif?.iso);
        if (!cancelled) setLocalNoiseProfile(profile);
      } catch {
        // Ignore preview sampling error
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [activeDoc?.id, activeDoc?.originalDataUrl, activeDoc?.exif?.iso]);

  const updateCreative = (patch: Partial<PresetParameters['creative']>) => {
    updateManualAdjustment('creative', { ...creative, ...patch });
  };

  const updateSplitToning = (patch: Partial<PresetParameters['splitToning']>) => {
    updateManualAdjustment('splitToning', { ...splitToning, ...patch });
  };

  const updateLensCorrection = (patch: Partial<LensCorrectionParams>, autoEnable = true) => {
    updateManualAdjustment('lensCorrection', {
      ...lens,
      enabled: patch.enabled !== undefined ? patch.enabled : autoEnable ? true : lens.enabled,
      ...patch,
    });
  };

  const handleRunAiDenoise = async () => {
    clearAiError();
    const res = await analyzeAiDenoise();
    if (res) setAiDenoiseInfo(res);
  };

  const handleAutoLensFix = () => {
    const res = applyAutoLensCorrection();
    if (res) setLensSummary(res.summary);
  };

  const updateHslChannel = (channel: HslChannelKey, patch: Partial<HslChannelAdjustment>) => {
    updateManualAdjustment('hsl', {
      ...hsl,
      [channel]: { ...hsl[channel], ...patch },
    });
  };

  const handleAddLocalMask = (kind: 'radial' | 'linear') => {
    const id = `mask-${Date.now().toString(36)}`;
    const nextMask: LocalAdjustmentMask = {
      id,
      name: `${kind === 'radial' ? 'Radial' : 'Linear'} Mask ${localMasks.length + 1}`,
      kind,
      enabled: true,
      x: 0.5,
      y: kind === 'radial' ? 0.5 : 0.25,
      radiusX: kind === 'radial' ? 0.34 : 0,
      radiusY: kind === 'radial' ? 0.34 : 0.45,
      feather: 55,
      invert: false,
      exposure: 12,
      temperature: 0,
      contrast: 8,
      clarity: 0,
      saturation: 10,
    };
    updateManualAdjustment('localMasks', [...localMasks, nextMask]);
    setActiveLocalMaskId(id);
    commitAdjustmentHistory(`Add ${kind === 'radial' ? 'Radial' : 'Linear'} Mask`);
  };

  const updateLocalMask = (id: string, patch: Partial<LocalAdjustmentMask>) => {
    updateManualAdjustment(
      'localMasks',
      localMasks.map((m) => (m.id === id ? { ...m, ...patch } : m))
    );
  };

  const removeLocalMask = (id: string) => {
    const next = localMasks.filter((m) => m.id !== id);
    updateManualAdjustment('localMasks', next);
    if (activeLocalMaskId === id) {
      setActiveLocalMaskId(next[0]?.id ?? null);
    }
    commitAdjustmentHistory('Remove Local Mask');
  };

  const exifBits = [
    activeDoc?.exif?.cameraMakeModel,
    activeDoc?.exif?.lens,
    activeDoc?.exif?.focalLength,
    activeDoc?.exif?.aperture,
  ].filter(Boolean);

  return (
    <div className="ps-panel h-full overflow-y-auto p-3 space-y-5 text-xs">
      <div className="flex items-center justify-between">
        <span className="font-semibold text-zinc-900 dark:text-zinc-100">Manual Adjustments</span>
        <button
          type="button"
          onClick={resetAllEdits}
          aria-label="Reset All Adjustments"
          title="Revert all adjustments to the original image state without clearing history"
          className="text-[11px] text-zinc-500 hover:text-sky-400 flex items-center gap-1"
        >
          <RotateCcw className="w-3 h-3" /> Reset All
        </button>
      </div>

      {/* AI-Powered Edge-Preserving Denoise Module */}
      <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50/80 dark:bg-zinc-900/60 p-2.5 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 font-medium text-zinc-800 dark:text-zinc-200">
            <Sparkles className="w-3.5 h-3.5 text-sky-400 shrink-0" />
            <span>AI Denoise</span>
          </div>
          <button
            type="button"
            onClick={handleRunAiDenoise}
            disabled={!activeDoc || isProcessingAi}
            className="px-2 py-1 rounded bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white font-medium text-[11px] flex items-center gap-1 transition-colors"
            aria-label="Analyze Noise with AI Denoise"
            title="Analyze low-light sensor noise and edge detail using Gemini AI"
          >
            {isProcessingAi ? (
              <Loader2 className="w-3 h-3 animate-spin" />
            ) : (
              <Sparkles className="w-3 h-3" />
            )}
            AI Auto-Tune
          </button>
        </div>

        <div className="space-y-1">
          <div className="flex justify-between text-[11px]">
            <span className="text-zinc-700 dark:text-zinc-300">Denoise Strength</span>
            <span className="font-mono-nums text-zinc-600 dark:text-zinc-400">
              {denoiseValue}% {denoiseValue > 0 ? '· Edge-Aware' : '· Off'}
            </span>
          </div>
          <input
            type="range"
            aria-label="AI Denoise"
            min={0}
            max={100}
            value={denoiseValue}
            onPointerDown={() => setIsPreviewDragging(true)}
            onChange={(e) => updateManualAdjustment('denoise', Number(e.target.value))}
            onPointerUp={() => {
              setIsPreviewDragging(false);
              commitAdjustmentHistory('Adjust AI Denoise');
            }}
            className="w-full studio-slider"
          />
          <div className="flex items-center justify-between text-[10px] text-zinc-500">
            <span>
              {localNoiseProfile
                ? `${localNoiseProfile.lightingLabel}${localNoiseProfile.isoNumber ? ` · ISO ${localNoiseProfile.isoNumber}` : ''}`
                : 'Chroma + luminance bilateral filter'}
            </span>
            {localNoiseProfile && (
              <button
                type="button"
                onClick={() => {
                  updateManualAdjustment('denoise', localNoiseProfile.suggestedDenoise);
                  commitAdjustmentHistory(`Denoise Sensor Match (${localNoiseProfile.suggestedDenoise}%)`);
                }}
                className="text-sky-600 dark:text-sky-400 hover:underline font-medium"
                title="Apply measured shadow-noise match locally"
              >
                Suggested: {localNoiseProfile.suggestedDenoise}%
              </button>
            )}
          </div>
        </div>

        {aiDenoiseInfo && (
          <div className="rounded border border-sky-400/30 bg-sky-500/10 p-2 text-[11px] space-y-1 text-zinc-700 dark:text-zinc-300">
            <div className="flex items-center justify-between font-medium text-sky-700 dark:text-sky-300">
              <span>{aiDenoiseInfo.noiseSeverity}</span>
              <span className="font-mono-nums">{aiDenoiseInfo.lightingCondition}</span>
            </div>
            <p className="text-[10px] leading-snug text-zinc-600 dark:text-zinc-400">
              {aiDenoiseInfo.explanation}
            </p>
            <div className="text-[10px] text-zinc-500 dark:text-zinc-400">
              Edges protected: {aiDenoiseInfo.edgeDetailPriority}
            </div>
          </div>
        )}

        {aiError && (
          <div className="rounded border border-red-500/30 bg-red-500/10 p-2 text-[10px] text-red-600 dark:text-red-400 flex items-start gap-1.5">
            <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
            <span>{aiError}</span>
          </div>
        )}
      </div>

      {/* Optical Lens Correction Module (EXIF-driven + Manual) */}
      <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50/80 dark:bg-zinc-900/60 p-2.5 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <label className="flex items-center gap-1.5 font-medium text-zinc-800 dark:text-zinc-200 cursor-pointer">
            <input
              type="checkbox"
              checked={lens.enabled}
              onChange={(e) => {
                updateLensCorrection({ enabled: e.target.checked }, false);
                commitAdjustmentHistory(e.target.checked ? 'Enable Lens Correction' : 'Disable Lens Correction');
              }}
              className="accent-sky-400"
            />
            <Aperture className="w-3.5 h-3.5 text-sky-400 shrink-0" />
            <span>Lens Correction</span>
          </label>
          <button
            type="button"
            onClick={handleAutoLensFix}
            disabled={!activeDoc}
            className="px-2 py-1 rounded bg-zinc-200 dark:bg-zinc-800 hover:bg-sky-500 hover:text-white dark:hover:bg-sky-500 disabled:opacity-50 text-zinc-800 dark:text-zinc-200 font-medium text-[11px] flex items-center gap-1 transition-colors"
            aria-label="Auto-Fix Lens Correction from EXIF"
            title="Automatically calibrate distortion, chromatic aberration, and vignette recovery from EXIF camera data"
          >
            <Camera className="w-3 h-3" /> Auto-Fix EXIF
          </button>
        </div>

        <div className="text-[10px] text-zinc-500 dark:text-zinc-400 leading-snug">
          {exifBits.length > 0 ? (
            <span>EXIF: {exifBits.join(' · ')}</span>
          ) : (
            <span>No lens EXIF metadata — adjust optical sliders manually or click Auto-Fix</span>
          )}
        </div>

        {lensSummary && (
          <div className="text-[10px] text-sky-700 dark:text-sky-300 bg-sky-500/10 border border-sky-400/25 rounded px-2 py-1 leading-snug">
            {lensSummary}
          </div>
        )}

        <div className="space-y-2">
          <div className="space-y-1">
            <div className="flex justify-between text-[11px]">
              <span className="text-zinc-700 dark:text-zinc-300">Geometric Distortion</span>
              <span className="font-mono-nums text-zinc-500">
                {lens.distortion > 0 ? `+${lens.distortion} Barrel` : lens.distortion < 0 ? `${lens.distortion} Pincushion` : '0'}
              </span>
            </div>
            <input
              type="range"
              aria-label="Lens Distortion"
              min={-50}
              max={50}
              value={lens.distortion}
              onPointerDown={() => setIsPreviewDragging(true)}
              onChange={(e) => updateLensCorrection({ distortion: Number(e.target.value) })}
              onPointerUp={() => {
                setIsPreviewDragging(false);
                commitAdjustmentHistory('Adjust Lens Distortion');
              }}
              className="w-full studio-slider"
            />
          </div>

          <div className="space-y-1">
            <div className="flex justify-between text-[11px]">
              <span className="text-zinc-700 dark:text-zinc-300">Chromatic Aberration</span>
              <span className="font-mono-nums text-zinc-500">{lens.chromaticAberration}%</span>
            </div>
            <input
              type="range"
              aria-label="Chromatic Aberration"
              min={0}
              max={100}
              value={lens.chromaticAberration}
              onPointerDown={() => setIsPreviewDragging(true)}
              onChange={(e) => updateLensCorrection({ chromaticAberration: Number(e.target.value) })}
              onPointerUp={() => {
                setIsPreviewDragging(false);
                commitAdjustmentHistory('Adjust Chromatic Aberration');
              }}
              className="w-full studio-slider"
            />
          </div>

          <div className="space-y-1">
            <div className="flex justify-between text-[11px]">
              <span className="text-zinc-700 dark:text-zinc-300">Vignette Recovery</span>
              <span className="font-mono-nums text-zinc-500">+{lens.vignetteCorrection}%</span>
            </div>
            <input
              type="range"
              aria-label="Lens Vignette Recovery"
              min={0}
              max={100}
              value={lens.vignetteCorrection}
              onPointerDown={() => setIsPreviewDragging(true)}
              onChange={(e) => updateLensCorrection({ vignetteCorrection: Number(e.target.value) })}
              onPointerUp={() => {
                setIsPreviewDragging(false);
                commitAdjustmentHistory('Adjust Lens Vignette Recovery');
              }}
              className="w-full studio-slider"
            />
          </div>
        </div>
      </div>

      {/* Interactive Parametric RGB Tone Curve */}
      <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50/80 dark:bg-zinc-900/60 p-2.5 space-y-2">
        <div className="flex items-center gap-1.5 font-medium text-zinc-800 dark:text-zinc-200">
          <SlidersHorizontal className="w-3.5 h-3.5 text-sky-400 shrink-0" />
          <span>Tone Curve</span>
        </div>
        <ToneCurveEditor
          value={toneCurve}
          onChange={(next) => updateManualAdjustment('toneCurve', next)}
          onDragStart={() => setIsPreviewDragging(true)}
          onCommit={(label) => {
            setIsPreviewDragging(false);
            commitAdjustmentHistory(label);
          }}
        />
      </div>

      {/* 6-Band HSL Selective Color Mixer */}
      <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50/80 dark:bg-zinc-900/60 p-2.5 space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="font-medium text-zinc-800 dark:text-zinc-200">HSL Color Mixer</span>
          <button
            type="button"
            onClick={() => {
              updateHslChannel(selectedHslChannel, { hue: 0, saturation: 0, luminance: 0 });
              commitAdjustmentHistory(`Reset ${selectedHslChannel} HSL`);
            }}
            className="text-[10px] text-zinc-500 hover:text-sky-400 flex items-center gap-1"
          >
            <RotateCcw className="w-2.5 h-2.5" /> Reset Band
          </button>
        </div>

        <div className="grid grid-cols-6 gap-1">
          {HSL_CHANNELS.map((c) => {
            const active = selectedHslChannel === c.key;
            return (
              <button
                key={c.key}
                type="button"
                onClick={() => setSelectedHslChannel(c.key)}
                title={c.label}
                className={`py-1 px-1 rounded border text-[10px] flex flex-col items-center gap-1 transition-colors ${
                  active
                    ? 'border-sky-400 bg-sky-500/15 text-zinc-900 dark:text-zinc-100 font-semibold'
                    : 'border-zinc-200 dark:border-zinc-800 text-zinc-500 hover:border-zinc-400'
                }`}
              >
                <span className={`w-2.5 h-2.5 rounded-full ${c.dotClass}`} />
                <span className="truncate w-full text-center">{c.label.slice(0, 3)}</span>
              </button>
            );
          })}
        </div>

        <div className="space-y-2">
          {(
            [
              { prop: 'hue', label: 'Hue', min: -45, max: 45 },
              { prop: 'saturation', label: 'Saturation', min: -80, max: 80 },
              { prop: 'luminance', label: 'Luminance', min: -60, max: 60 },
            ] as const
          ).map((item) => {
            const val = hsl[selectedHslChannel][item.prop];
            return (
              <div key={item.prop} className="space-y-1">
                <div className="flex justify-between text-[11px]">
                  <span className="text-zinc-700 dark:text-zinc-300">
                    {HSL_CHANNELS.find((c) => c.key === selectedHslChannel)?.label} {item.label}
                  </span>
                  <span className="font-mono-nums text-zinc-500">{val > 0 ? `+${val}` : val}</span>
                </div>
                <input
                  type="range"
                  aria-label={`HSL ${selectedHslChannel} ${item.label}`}
                  min={item.min}
                  max={item.max}
                  value={val}
                  onPointerDown={() => setIsPreviewDragging(true)}
                  onChange={(e) =>
                    updateHslChannel(selectedHslChannel, { [item.prop]: Number(e.target.value) })
                  }
                  onPointerUp={() => {
                    setIsPreviewDragging(false);
                    commitAdjustmentHistory(`Adjust HSL ${selectedHslChannel} ${item.label}`);
                  }}
                  className="w-full studio-slider"
                />
              </div>
            );
          })}
        </div>
      </div>

      {/* Split Toning Color Grading */}
      <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50/80 dark:bg-zinc-900/60 p-2.5 space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="font-medium text-zinc-800 dark:text-zinc-200">Split Toning</span>
          <button
            type="button"
            onClick={() => {
              updateManualAdjustment('splitToning', { ...DEFAULT_PARAMETERS.splitToning });
              commitAdjustmentHistory('Reset Split Toning');
            }}
            className="text-[10px] text-zinc-500 hover:text-sky-400 flex items-center gap-1"
          >
            <RotateCcw className="w-2.5 h-2.5" /> Reset
          </button>
        </div>

        <div className="space-y-2">
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11px]">
              <span className="flex items-center gap-1.5 text-zinc-700 dark:text-zinc-300">
                <span
                  className="w-2.5 h-2.5 rounded-full border border-white/30"
                  style={{ backgroundColor: `hsl(${splitToning.shadowHue}, 85%, 52%)` }}
                />
                Shadow Hue
              </span>
              <span className="font-mono-nums text-zinc-500">{Math.round(splitToning.shadowHue)}°</span>
            </div>
            <input
              type="range"
              aria-label="Split Toning Shadow Hue"
              min={0}
              max={360}
              value={splitToning.shadowHue}
              onPointerDown={() => setIsPreviewDragging(true)}
              onChange={(e) => updateSplitToning({ shadowHue: Number(e.target.value) })}
              onPointerUp={() => {
                setIsPreviewDragging(false);
                commitAdjustmentHistory('Adjust Split Toning Shadow Hue');
              }}
              className="w-full studio-slider"
            />
          </div>

          <div className="space-y-1">
            <div className="flex justify-between text-[11px]">
              <span className="text-zinc-700 dark:text-zinc-300">Shadow Saturation</span>
              <span className="font-mono-nums text-zinc-500">{Math.round(splitToning.shadowSaturation)}%</span>
            </div>
            <input
              type="range"
              aria-label="Split Toning Shadow Saturation"
              min={0}
              max={100}
              value={splitToning.shadowSaturation}
              onPointerDown={() => setIsPreviewDragging(true)}
              onChange={(e) => updateSplitToning({ shadowSaturation: Number(e.target.value) })}
              onPointerUp={() => {
                setIsPreviewDragging(false);
                commitAdjustmentHistory('Adjust Split Toning Shadow Saturation');
              }}
              className="w-full studio-slider"
            />
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11px]">
              <span className="flex items-center gap-1.5 text-zinc-700 dark:text-zinc-300">
                <span
                  className="w-2.5 h-2.5 rounded-full border border-white/30"
                  style={{ backgroundColor: `hsl(${splitToning.highlightHue}, 85%, 58%)` }}
                />
                Highlight Hue
              </span>
              <span className="font-mono-nums text-zinc-500">{Math.round(splitToning.highlightHue)}°</span>
            </div>
            <input
              type="range"
              aria-label="Split Toning Highlight Hue"
              min={0}
              max={360}
              value={splitToning.highlightHue}
              onPointerDown={() => setIsPreviewDragging(true)}
              onChange={(e) => updateSplitToning({ highlightHue: Number(e.target.value) })}
              onPointerUp={() => {
                setIsPreviewDragging(false);
                commitAdjustmentHistory('Adjust Split Toning Highlight Hue');
              }}
              className="w-full studio-slider"
            />
          </div>

          <div className="space-y-1">
            <div className="flex justify-between text-[11px]">
              <span className="text-zinc-700 dark:text-zinc-300">Highlight Saturation</span>
              <span className="font-mono-nums text-zinc-500">{Math.round(splitToning.highlightSaturation)}%</span>
            </div>
            <input
              type="range"
              aria-label="Split Toning Highlight Saturation"
              min={0}
              max={100}
              value={splitToning.highlightSaturation}
              onPointerDown={() => setIsPreviewDragging(true)}
              onChange={(e) => updateSplitToning({ highlightSaturation: Number(e.target.value) })}
              onPointerUp={() => {
                setIsPreviewDragging(false);
                commitAdjustmentHistory('Adjust Split Toning Highlight Saturation');
              }}
              className="w-full studio-slider"
            />
          </div>

          <div className="space-y-1">
            <div className="flex justify-between text-[11px]">
              <span className="text-zinc-700 dark:text-zinc-300">Shadow / Highlight Balance</span>
              <span className="font-mono-nums text-zinc-500">
                {splitToning.balance > 0 ? `+${splitToning.balance}` : splitToning.balance}
              </span>
            </div>
            <input
              type="range"
              aria-label="Split Toning Balance"
              min={-50}
              max={50}
              value={splitToning.balance}
              onPointerDown={() => setIsPreviewDragging(true)}
              onChange={(e) => updateSplitToning({ balance: Number(e.target.value) })}
              onPointerUp={() => {
                setIsPreviewDragging(false);
                commitAdjustmentHistory('Adjust Split Toning Balance');
              }}
              className="w-full studio-slider"
            />
          </div>
        </div>
      </div>

      {/* Local Adjustment Masks (Radial & Linear Gradients) */}
      <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50/80 dark:bg-zinc-900/60 p-2.5 space-y-2.5">
        <div className="flex items-center justify-between gap-1">
          <span className="font-medium text-zinc-800 dark:text-zinc-200">Local Masks</span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => handleAddLocalMask('radial')}
              className="px-2 py-0.5 rounded bg-zinc-200 dark:bg-zinc-800 hover:bg-sky-500 hover:text-white text-[10px] font-medium flex items-center gap-0.5 transition-colors"
            >
              <Plus className="w-3 h-3" />
              <Circle className="w-2.5 h-2.5" /> Radial
            </button>
            <button
              type="button"
              onClick={() => handleAddLocalMask('linear')}
              className="px-2 py-0.5 rounded bg-zinc-200 dark:bg-zinc-800 hover:bg-sky-500 hover:text-white text-[10px] font-medium flex items-center gap-0.5 transition-colors"
            >
              <Plus className="w-3 h-3" />
              <Minus className="w-2.5 h-2.5" /> Linear
            </button>
          </div>
        </div>

        {localMasks.length === 0 ? (
          <div className="text-[10px] text-zinc-500 leading-snug">
            Add a Radial or Linear gradient mask to localize Exposure, Warmth, Contrast, and Saturation.
          </div>
        ) : (
          <div className="space-y-2">
            <div className="space-y-1">
              {localMasks.map((mask) => {
                const isSelected = activeMask?.id === mask.id;
                return (
                  <div
                    key={mask.id}
                    onClick={() => setActiveLocalMaskId(mask.id)}
                    className={`flex items-center justify-between px-2 py-1 rounded border text-[11px] cursor-pointer ${
                      isSelected
                        ? 'border-sky-400 bg-sky-500/10'
                        : 'border-zinc-200 dark:border-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-800/60'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 min-w-0">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          updateLocalMask(mask.id, { enabled: !mask.enabled });
                          commitAdjustmentHistory(`${mask.enabled ? 'Disable' : 'Enable'} ${mask.name}`);
                        }}
                        className="text-zinc-500 hover:text-sky-400"
                        title={mask.enabled ? 'Hide mask' : 'Show mask'}
                      >
                        {mask.enabled ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3 opacity-50" />}
                      </button>
                      <span className="truncate font-medium">{mask.name}</span>
                    </div>
                    <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        onClick={() => {
                          updateLocalMask(mask.id, { invert: !mask.invert });
                          commitAdjustmentHistory(`Invert ${mask.name}`);
                        }}
                        className={`px-1.5 py-0.5 rounded text-[9px] ${
                          mask.invert ? 'bg-sky-500 text-white font-semibold' : 'bg-zinc-200 dark:bg-zinc-800 text-zinc-500'
                        }`}
                      >
                        Invert
                      </button>
                      <button
                        type="button"
                        onClick={() => removeLocalMask(mask.id)}
                        className="text-zinc-400 hover:text-rose-400 p-0.5"
                        title="Delete mask"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {activeMask && (
              <div className="space-y-1.5 pt-1 border-t border-zinc-200 dark:border-zinc-800">
                <div className="text-[10px] text-sky-600 dark:text-sky-400">
                  Drag ring handle directly on the canvas to reposition {activeMask.name}
                </div>
                {(
                  [
                    { prop: 'exposure', label: 'Mask Exposure', min: -40, max: 40 },
                    { prop: 'temperature', label: 'Mask Warmth', min: -40, max: 40 },
                    { prop: 'contrast', label: 'Mask Contrast', min: -40, max: 40 },
                    { prop: 'saturation', label: 'Mask Saturation', min: -60, max: 60 },
                    { prop: 'feather', label: 'Feather Softness', min: 5, max: 100 },
                  ] as const
                ).map((item) => {
                  const val = activeMask[item.prop];
                  return (
                    <div key={item.prop} className="space-y-0.5">
                      <div className="flex justify-between text-[11px]">
                        <span className="text-zinc-700 dark:text-zinc-300">{item.label}</span>
                        <span className="font-mono-nums text-zinc-500">
                          {item.prop !== 'feather' && val > 0 ? `+${val}` : val}
                        </span>
                      </div>
                      <input
                        type="range"
                        aria-label={item.label}
                        min={item.min}
                        max={item.max}
                        value={val}
                        onPointerDown={() => setIsPreviewDragging(true)}
                        onChange={(e) =>
                          updateLocalMask(activeMask.id, { [item.prop]: Number(e.target.value) })
                        }
                        onPointerUp={() => {
                          setIsPreviewDragging(false);
                          commitAdjustmentHistory(`Adjust ${item.label}`);
                        }}
                        className="w-full studio-slider"
                      />
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      <ColorGradingWheels
        manualAdjustments={manualAdjustments}
        onUpdate={(patch) => {
          (Object.keys(patch) as Array<keyof PresetParameters>).forEach((k) => {
            const val = patch[k];
            if (val !== undefined) {
              updateManualAdjustment(k, val as PresetParameters[typeof k]);
            }
          });
        }}
        onCommit={(label) => commitAdjustmentHistory(label)}
      />

      {SLIDER_GROUPS.map((group) => (
        <div key={group.title} className="space-y-2.5 pt-2 border-t border-zinc-200 dark:border-zinc-800">
          <div className="font-medium text-zinc-600 dark:text-zinc-400">{translate(language, group.titleKey)}</div>
          {group.items.map((item) => {
            const val = (manualAdjustments[item.key] as number | undefined) ?? 0;
            return (
              <div key={item.key} className="space-y-1">
                <div className="flex justify-between text-[11px]">
                  <span className="text-zinc-700 dark:text-zinc-300">{item.label}</span>
                  <span className="font-mono-nums text-zinc-500">{val > 0 ? `+${val}` : val}</span>
                </div>
                <input
                  type="range"
                  aria-label={item.label}
                  min={item.min}
                  max={item.max}
                  value={val}
                  onPointerDown={() => setIsPreviewDragging(true)}
                  onChange={(e) => updateManualAdjustment(item.key, Number(e.target.value) as never)}
                  onPointerUp={() => {
                    setIsPreviewDragging(false);
                    commitAdjustmentHistory(`Adjust ${item.label}`);
                  }}
                  className="w-full studio-slider"
                />
              </div>
            );
          })}
        </div>
      ))}

      {/* Categorized Blur & Creative Filters */}
      <div className="space-y-3 pt-2 border-t border-zinc-200 dark:border-zinc-800">
        <div className="font-medium text-zinc-600 dark:text-zinc-400">Filters & Creative Effects</div>

        <div className="space-y-1.5">
          <div className="flex justify-between text-[11px]">
            <span>Blur Type & Intensity</span>
            <span className="font-mono-nums text-zinc-500">{creative.blur}px</span>
          </div>
          <select
            value={creative.blurType}
            onChange={(e) => {
              updateCreative({ blurType: e.target.value as PresetParameters['creative']['blurType'] });
              commitAdjustmentHistory(`Filter: ${e.target.value} blur`);
            }}
            className="w-full px-2 py-1 rounded bg-zinc-100 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-[11px]"
          >
            <option value="gaussian">Gaussian Blur</option>
            <option value="motion">Motion Blur</option>
            <option value="radial">Radial Blur</option>
            <option value="lens">Lens Blur</option>
          </select>
          <input
            type="range"
            aria-label="Blur Intensity"
            min={0}
            max={20}
            value={creative.blur}
            onPointerDown={() => setIsPreviewDragging(true)}
            onChange={(e) => updateCreative({ blur: Number(e.target.value) })}
            onPointerUp={() => {
              setIsPreviewDragging(false);
              commitAdjustmentHistory('Adjust Blur Filter');
            }}
            className="w-full studio-slider"
          />
        </div>

        <div className="space-y-1">
          <div className="flex justify-between text-[11px]">
            <span>Bloom Glow</span>
            <span className="font-mono-nums text-zinc-500">{creative.glow}%</span>
          </div>
          <input
            type="range"
            aria-label="Bloom Glow"
            min={0}
            max={60}
            value={creative.glow}
            onPointerDown={() => setIsPreviewDragging(true)}
            onChange={(e) => updateCreative({ glow: Number(e.target.value) })}
            onPointerUp={() => {
              setIsPreviewDragging(false);
              commitAdjustmentHistory('Adjust Bloom Glow');
            }}
            className="w-full studio-slider"
          />
        </div>

        <div className="space-y-1">
          <div className="flex justify-between text-[11px]">
            <span>Halftone Screen</span>
            <span className="font-mono-nums text-zinc-500">{creative.halftone}%</span>
          </div>
          <input
            type="range"
            aria-label="Halftone Screen"
            min={0}
            max={100}
            value={creative.halftone}
            onPointerDown={() => setIsPreviewDragging(true)}
            onChange={(e) => updateCreative({ halftone: Number(e.target.value) })}
            onPointerUp={() => {
              setIsPreviewDragging(false);
              commitAdjustmentHistory('Adjust Halftone Filter');
            }}
            className="w-full studio-slider"
          />
        </div>

        <div className="space-y-1">
          <div className="flex justify-between text-[11px]">
            <span>Pencil Sketch</span>
            <span className="font-mono-nums text-zinc-500">{creative.sketch}%</span>
          </div>
          <input
            type="range"
            aria-label="Pencil Sketch"
            min={0}
            max={100}
            value={creative.sketch}
            onPointerDown={() => setIsPreviewDragging(true)}
            onChange={(e) => updateCreative({ sketch: Number(e.target.value) })}
            onPointerUp={() => {
              setIsPreviewDragging(false);
              commitAdjustmentHistory('Adjust Pencil Sketch');
            }}
            className="w-full studio-slider"
          />
        </div>

        <div className="space-y-1">
          <div className="flex justify-between text-[11px]">
            <span>Posterize Levels</span>
            <span className="font-mono-nums text-zinc-500">
              {creative.posterize > 1 ? creative.posterize : 'Off'}
            </span>
          </div>
          <input
            type="range"
            aria-label="Posterize Levels"
            min={0}
            max={12}
            value={creative.posterize}
            onPointerDown={() => setIsPreviewDragging(true)}
            onChange={(e) => {
              const v = Number(e.target.value);
              updateCreative({ posterize: v < 2 ? 0 : v });
            }}
            onPointerUp={() => {
              setIsPreviewDragging(false);
              commitAdjustmentHistory('Adjust Posterize Filter');
            }}
            className="w-full studio-slider"
          />
        </div>

        <div className="space-y-1">
          <div className="flex justify-between text-[11px]">
            <span>High Pass Detail</span>
            <span className="font-mono-nums text-zinc-500">{creative.highPass}%</span>
          </div>
          <input
            type="range"
            aria-label="High Pass Detail"
            min={0}
            max={100}
            value={creative.highPass}
            onPointerDown={() => setIsPreviewDragging(true)}
            onChange={(e) => updateCreative({ highPass: Number(e.target.value) })}
            onPointerUp={() => {
              setIsPreviewDragging(false);
              commitAdjustmentHistory('Adjust High Pass Detail');
            }}
            className="w-full studio-slider"
          />
        </div>

        <div className="space-y-1">
          <div className="flex justify-between text-[11px]">
            <span>Watercolor Paint</span>
            <span className="font-mono-nums text-zinc-500">{creative.watercolor}%</span>
          </div>
          <input
            type="range"
            aria-label="Watercolor Paint"
            min={0}
            max={100}
            value={creative.watercolor}
            onPointerDown={() => setIsPreviewDragging(true)}
            onChange={(e) => updateCreative({ watercolor: Number(e.target.value) })}
            onPointerUp={() => {
              setIsPreviewDragging(false);
              commitAdjustmentHistory('Adjust Watercolor Paint');
            }}
            className="w-full studio-slider"
          />
        </div>

        <div className="space-y-2">
          <label className="flex items-center justify-between text-[11px] cursor-pointer">
            <span>Duotone Split Effect</span>
            <input
              type="checkbox"
              checked={creative.duotone}
              onChange={(e) => {
                updateCreative({ duotone: e.target.checked });
                commitAdjustmentHistory(e.target.checked ? 'Enable Duotone Filter' : 'Disable Duotone Filter');
              }}
              className="accent-sky-400"
            />
          </label>
          {creative.duotone && (
            <div className="grid grid-cols-2 gap-2 pl-1">
              <label className="flex items-center justify-between gap-2 px-2 py-1 rounded bg-zinc-100 dark:bg-zinc-800/80 text-[10px]">
                <span>Shadow</span>
                <input
                  type="color"
                  aria-label="Duotone Shadow Color"
                  value={creative.duotoneShadow}
                  onChange={(e) => updateCreative({ duotoneShadow: e.target.value })}
                  onBlur={() => commitAdjustmentHistory('Change Duotone Shadow Color')}
                  className="w-5 h-5 rounded border-0 bg-transparent cursor-pointer"
                />
              </label>
              <label className="flex items-center justify-between gap-2 px-2 py-1 rounded bg-zinc-100 dark:bg-zinc-800/80 text-[10px]">
                <span>Highlight</span>
                <input
                  type="color"
                  aria-label="Duotone Highlight Color"
                  value={creative.duotoneHighlight}
                  onChange={(e) => updateCreative({ duotoneHighlight: e.target.value })}
                  onBlur={() => commitAdjustmentHistory('Change Duotone Highlight Color')}
                  className="w-5 h-5 rounded border-0 bg-transparent cursor-pointer"
                />
              </label>
            </div>
          )}
        </div>
      </div>
    </div>
  );
});
