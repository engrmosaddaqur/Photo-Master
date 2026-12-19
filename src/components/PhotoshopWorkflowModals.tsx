import React, { useEffect, useState } from 'react';
import {
  Aperture,
  Check,
  Expand,
  Layers,
  RotateCcw,
  Sliders,
  Sparkles,
  Wand2,
  X,
} from 'lucide-react';
import { useEditor } from '../state/EditorContext';
import { DEFAULT_PARAMETERS } from '../preset-engine/engine';
import { HslChannelKey, PresetParameters, SmartFilterKind } from '../types/editor';
import { ToneCurveEditor } from './ToneCurveEditor';
import { RgbHistogram } from './RgbHistogram';
import {
  applyOfflineGenerativeFill,
  expandCanvasContentAware,
} from '../services/generativeOffline';
import { loadImageElement } from '../services/samplePhotos';

export type AdjustmentStudioTab =
  | 'levels'
  | 'curves'
  | 'hue-sat'
  | 'vibrance'
  | 'color-balance'
  | 'brightness-contrast'
  | 'exposure';

export type FilterStudioTab =
  | 'camera-raw'
  | 'gaussian-blur'
  | 'high-pass'
  | 'unsharp-mask'
  | 'noise-reduction'
  | 'add-noise'
  | 'lens-correction';

const ADJUSTMENT_TABS: Array<{ id: AdjustmentStudioTab; label: string; shortcut?: string }> = [
  { id: 'levels', label: 'Levels', shortcut: 'Ctrl+L' },
  { id: 'curves', label: 'Curves', shortcut: 'Ctrl+M' },
  { id: 'hue-sat', label: 'Hue / Sat', shortcut: 'Ctrl+U' },
  { id: 'vibrance', label: 'Vibrance' },
  { id: 'color-balance', label: 'Color Balance' },
  { id: 'brightness-contrast', label: 'Brightness / Contrast' },
  { id: 'exposure', label: 'Exposure' },
];

const FILTER_TABS: Array<{ id: FilterStudioTab; label: string; shortcut?: string }> = [
  { id: 'camera-raw', label: 'Camera Raw', shortcut: 'Shift+Ctrl+A' },
  { id: 'gaussian-blur', label: 'Gaussian Blur' },
  { id: 'high-pass', label: 'High Pass' },
  { id: 'unsharp-mask', label: 'Unsharp Mask' },
  { id: 'noise-reduction', label: 'Noise Reduction' },
  { id: 'add-noise', label: 'Add Noise' },
  { id: 'lens-correction', label: 'Lens Correction' },
];

const HSL_CHANNELS: Array<{ key: HslChannelKey; label: string; swatch: string }> = [
  { key: 'reds', label: 'Reds', swatch: '#ef4444' },
  { key: 'oranges', label: 'Oranges', swatch: '#f97316' },
  { key: 'yellows', label: 'Yellows', swatch: '#eab308' },
  { key: 'greens', label: 'Greens', swatch: '#22c55e' },
  { key: 'blues', label: 'Blues', swatch: '#3b82f6' },
  { key: 'purples', label: 'Purples', swatch: '#a855f7' },
];

const SliderRow: React.FC<{
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  onChange: (val: number) => void;
}> = ({ label, value, min, max, step = 1, unit = '', onChange }) => (
  <label className="block space-y-1">
    <div className="flex justify-between text-[11px]">
      <span className="text-zinc-600 dark:text-zinc-300 font-medium">{label}</span>
      <span className="font-mono-nums text-sky-500 font-semibold">
        {value > 0 && min < 0 ? `+${value}` : value}
        {unit}
      </span>
    </div>
    <input
      type="range"
      min={min}
      max={max}
      step={step}
      value={value}
      onChange={(e) => onChange(Number(e.target.value))}
      className="w-full studio-slider"
    />
  </label>
);

export const AdjustmentStudioModal: React.FC<{
  open: boolean;
  initialTab: AdjustmentStudioTab;
  onClose: () => void;
}> = ({ open, initialTab, onClose }) => {
  const { activeDoc, updateManualAdjustment, addAdjustmentLayerPreset, showToast } = useEditor();
  const [tab, setTab] = useState<AdjustmentStudioTab>(initialTab);
  const [hslChannel, setHslChannel] = useState<'master' | HslChannelKey>('master');

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab, open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open || !activeDoc) return null;

  const adj: PresetParameters = {
    ...DEFAULT_PARAMETERS,
    ...activeDoc.manualAdjustments,
  };

  const resetCurrentTab = () => {
    if (tab === 'levels') {
      updateManualAdjustment('blacks', 0);
      updateManualAdjustment('whites', 0);
      updateManualAdjustment('curveMidtones', 0);
    } else if (tab === 'curves') {
      updateManualAdjustment('toneCurve', DEFAULT_PARAMETERS.toneCurve);
      updateManualAdjustment('curveShadows', 0);
      updateManualAdjustment('curveMidtones', 0);
      updateManualAdjustment('curveHighlights', 0);
    } else if (tab === 'hue-sat') {
      updateManualAdjustment('hue', 0);
      updateManualAdjustment('saturation', 0);
      updateManualAdjustment('brightness', 0);
      updateManualAdjustment('hsl', DEFAULT_PARAMETERS.hsl);
    } else if (tab === 'vibrance') {
      updateManualAdjustment('vibrance', 0);
      updateManualAdjustment('saturation', 0);
    } else if (tab === 'color-balance') {
      updateManualAdjustment('temperature', 0);
      updateManualAdjustment('tint', 0);
      updateManualAdjustment('splitToning', DEFAULT_PARAMETERS.splitToning);
    } else if (tab === 'brightness-contrast') {
      updateManualAdjustment('brightness', 0);
      updateManualAdjustment('contrast', 0);
    } else if (tab === 'exposure') {
      updateManualAdjustment('exposure', 0);
      updateManualAdjustment('highlights', 0);
      updateManualAdjustment('shadows', 0);
      updateManualAdjustment('whites', 0);
      updateManualAdjustment('blacks', 0);
    }
    showToast(`Reset ${tab} adjustments`);
  };

  const applyCurvePreset = (name: string) => {
    if (name === 's-curve') {
      updateManualAdjustment('toneCurve', {
        ...adj.toneCurve,
        rgb: [
          { x: 0, y: 0 },
          { x: 0.25, y: 0.2 },
          { x: 0.5, y: 0.5 },
          { x: 0.75, y: 0.8 },
          { x: 1, y: 1 },
        ],
      });
    } else if (name === 'matte') {
      updateManualAdjustment('toneCurve', {
        ...adj.toneCurve,
        rgb: [
          { x: 0, y: 0.08 },
          { x: 0.25, y: 0.26 },
          { x: 0.5, y: 0.5 },
          { x: 0.75, y: 0.74 },
          { x: 1, y: 0.96 },
        ],
      });
    } else if (name === 'contrast') {
      updateManualAdjustment('toneCurve', {
        ...adj.toneCurve,
        rgb: [
          { x: 0, y: 0 },
          { x: 0.22, y: 0.14 },
          { x: 0.5, y: 0.5 },
          { x: 0.78, y: 0.86 },
          { x: 1, y: 1 },
        ],
      });
    } else {
      updateManualAdjustment('toneCurve', DEFAULT_PARAMETERS.toneCurve);
    }
  };

  const handleAddAsLayer = () => {
    const presetMap: Record<AdjustmentStudioTab, 'levels' | 'curves' | 'hue-sat'> = {
      levels: 'levels',
      curves: 'curves',
      'hue-sat': 'hue-sat',
      vibrance: 'hue-sat',
      'color-balance': 'curves',
      'brightness-contrast': 'levels',
      exposure: 'levels',
    };
    addAdjustmentLayerPreset(presetMap[tab]);
    showToast(`Added non-destructive ${tab} adjustment layer`);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[2px] flex items-center justify-center p-4"
      role="dialog"
      aria-label="Color & Tone Adjustments Studio"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 shadow-2xl overflow-hidden text-zinc-900 dark:text-zinc-100"
      >
        <div className="px-4 py-3 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Sliders className="w-4 h-4 text-sky-500" />
            <h2 className="text-sm font-display font-semibold">Color, Lighting &amp; Tone Adjustments</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Adjustments Studio"
            className="p-1.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-500"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-3 pt-2 pb-1 flex flex-wrap gap-1 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950/60">
          {ADJUSTMENT_TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`px-2.5 py-1.5 rounded-lg text-[11px] font-medium transition-colors ${
                tab === t.id
                  ? 'bg-sky-500 text-zinc-950 font-semibold'
                  : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-200 dark:hover:bg-zinc-800'
              }`}
            >
              {t.label}
              {t.shortcut ? <span className="ml-1 opacity-70 text-[9px]">{t.shortcut}</span> : null}
            </button>
          ))}
        </div>

        <div className="p-4 space-y-4 max-h-[64vh] overflow-y-auto">
          {tab === 'levels' && (
            <div className="space-y-3">
              <div className="rounded-xl bg-zinc-950/90 border border-zinc-800 p-2.5">
                <RgbHistogram />
              </div>
              <SliderRow
                label="Shadow Black Point"
                value={adj.blacks}
                min={-40}
                max={40}
                onChange={(v) => updateManualAdjustment('blacks', v)}
              />
              <SliderRow
                label="Midtone Gamma"
                value={adj.curveMidtones}
                min={-30}
                max={30}
                onChange={(v) => updateManualAdjustment('curveMidtones', v)}
              />
              <SliderRow
                label="Highlight White Point"
                value={adj.whites}
                min={-40}
                max={40}
                onChange={(v) => updateManualAdjustment('whites', v)}
              />
              <button
                type="button"
                onClick={() => {
                  updateManualAdjustment('blacks', -8);
                  updateManualAdjustment('whites', 10);
                  updateManualAdjustment('curveMidtones', 3);
                  showToast('Applied Auto Levels balance');
                }}
                className="px-3 py-1.5 rounded-lg bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-[11px] font-medium"
              >
                Auto Levels
              </button>
            </div>
          )}

          {tab === 'curves' && (
            <div className="space-y-3">
              <ToneCurveEditor
                value={adj.toneCurve}
                onChange={(next) => updateManualAdjustment('toneCurve', next)}
              />
              <div className="flex flex-wrap gap-1.5">
                {[
                  ['s-curve', 'S-Curve'],
                  ['matte', 'Matte Lift'],
                  ['contrast', 'High Contrast'],
                  ['linear', 'Linear Reset'],
                ].map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => applyCurvePreset(id)}
                    className="px-2.5 py-1 rounded-md border border-zinc-200 dark:border-zinc-700 text-[11px] hover:border-sky-500"
                  >
                    {label}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-3 gap-3 pt-1">
                <SliderRow
                  label="Shadows"
                  value={adj.curveShadows}
                  min={-30}
                  max={30}
                  onChange={(v) => updateManualAdjustment('curveShadows', v)}
                />
                <SliderRow
                  label="Midtones"
                  value={adj.curveMidtones}
                  min={-30}
                  max={30}
                  onChange={(v) => updateManualAdjustment('curveMidtones', v)}
                />
                <SliderRow
                  label="Highlights"
                  value={adj.curveHighlights}
                  min={-30}
                  max={30}
                  onChange={(v) => updateManualAdjustment('curveHighlights', v)}
                />
              </div>
            </div>
          )}

          {tab === 'hue-sat' && (
            <div className="space-y-3">
              <div className="flex flex-wrap gap-1">
                <button
                  type="button"
                  onClick={() => setHslChannel('master')}
                  className={`px-2 py-1 rounded-md text-[11px] border ${
                    hslChannel === 'master'
                      ? 'border-sky-500 bg-sky-500/15 text-sky-400 font-semibold'
                      : 'border-zinc-200 dark:border-zinc-700 text-zinc-500'
                  }`}
                >
                  Master
                </button>
                {HSL_CHANNELS.map((c) => (
                  <button
                    key={c.key}
                    type="button"
                    onClick={() => setHslChannel(c.key)}
                    className={`px-2 py-1 rounded-md text-[11px] border flex items-center gap-1 ${
                      hslChannel === c.key
                        ? 'border-sky-500 bg-sky-500/15 text-sky-400 font-semibold'
                        : 'border-zinc-200 dark:border-zinc-700 text-zinc-500'
                    }`}
                  >
                    <span className="w-2 h-2 rounded-full" style={{ backgroundColor: c.swatch }} />
                    {c.label}
                  </button>
                ))}
              </div>
              {hslChannel === 'master' ? (
                <>
                  <SliderRow
                    label="Hue"
                    value={adj.hue}
                    min={-180}
                    max={180}
                    unit="°"
                    onChange={(v) => updateManualAdjustment('hue', v)}
                  />
                  <SliderRow
                    label="Saturation"
                    value={adj.saturation}
                    min={-100}
                    max={60}
                    onChange={(v) => updateManualAdjustment('saturation', v)}
                  />
                  <SliderRow
                    label="Lightness"
                    value={adj.brightness}
                    min={-50}
                    max={50}
                    onChange={(v) => updateManualAdjustment('brightness', v)}
                  />
                </>
              ) : (
                <>
                  <SliderRow
                    label={`${hslChannel} Hue`}
                    value={adj.hsl[hslChannel].hue}
                    min={-45}
                    max={45}
                    unit="°"
                    onChange={(v) =>
                      updateManualAdjustment('hsl', {
                        ...adj.hsl,
                        [hslChannel]: { ...adj.hsl[hslChannel], hue: v },
                      })
                    }
                  />
                  <SliderRow
                    label={`${hslChannel} Saturation`}
                    value={adj.hsl[hslChannel].saturation}
                    min={-80}
                    max={80}
                    onChange={(v) =>
                      updateManualAdjustment('hsl', {
                        ...adj.hsl,
                        [hslChannel]: { ...adj.hsl[hslChannel], saturation: v },
                      })
                    }
                  />
                  <SliderRow
                    label={`${hslChannel} Luminance`}
                    value={adj.hsl[hslChannel].luminance}
                    min={-60}
                    max={60}
                    onChange={(v) =>
                      updateManualAdjustment('hsl', {
                        ...adj.hsl,
                        [hslChannel]: { ...adj.hsl[hslChannel], luminance: v },
                      })
                    }
                  />
                </>
              )}
            </div>
          )}

          {tab === 'vibrance' && (
            <div className="space-y-3">
              <p className="text-[11px] text-zinc-500">
                Vibrance boosts muted colors while protecting natural skin tones from oversaturation.
              </p>
              <SliderRow
                label="Vibrance (Skin-Protected)"
                value={adj.vibrance}
                min={-50}
                max={60}
                onChange={(v) => updateManualAdjustment('vibrance', v)}
              />
              <SliderRow
                label="Global Saturation"
                value={adj.saturation}
                min={-100}
                max={60}
                onChange={(v) => updateManualAdjustment('saturation', v)}
              />
            </div>
          )}

          {tab === 'color-balance' && (
            <div className="space-y-3">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                Midtones (Cyan/Red · Magenta/Green)
              </div>
              <SliderRow
                label="Cyan ↔ Red (Temperature)"
                value={adj.temperature}
                min={-50}
                max={50}
                onChange={(v) => updateManualAdjustment('temperature', v)}
              />
              <SliderRow
                label="Green ↔ Magenta (Tint)"
                value={adj.tint}
                min={-40}
                max={40}
                onChange={(v) => updateManualAdjustment('tint', v)}
              />
              <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 pt-2 border-t border-zinc-200 dark:border-zinc-800">
                Shadows &amp; Highlights Color Grading
              </div>
              <div className="grid grid-cols-2 gap-3">
                <SliderRow
                  label="Shadow Hue"
                  value={adj.splitToning.shadowHue}
                  min={0}
                  max={360}
                  unit="°"
                  onChange={(v) =>
                    updateManualAdjustment('splitToning', { ...adj.splitToning, shadowHue: v })
                  }
                />
                <SliderRow
                  label="Shadow Amount"
                  value={adj.splitToning.shadowSaturation}
                  min={0}
                  max={100}
                  onChange={(v) =>
                    updateManualAdjustment('splitToning', { ...adj.splitToning, shadowSaturation: v })
                  }
                />
                <SliderRow
                  label="Highlight Hue"
                  value={adj.splitToning.highlightHue}
                  min={0}
                  max={360}
                  unit="°"
                  onChange={(v) =>
                    updateManualAdjustment('splitToning', { ...adj.splitToning, highlightHue: v })
                  }
                />
                <SliderRow
                  label="Highlight Amount"
                  value={adj.splitToning.highlightSaturation}
                  min={0}
                  max={100}
                  onChange={(v) =>
                    updateManualAdjustment('splitToning', { ...adj.splitToning, highlightSaturation: v })
                  }
                />
              </div>
              <SliderRow
                label="Shadow ↔ Highlight Balance"
                value={adj.splitToning.balance}
                min={-50}
                max={50}
                onChange={(v) =>
                  updateManualAdjustment('splitToning', { ...adj.splitToning, balance: v })
                }
              />
            </div>
          )}

          {tab === 'brightness-contrast' && (
            <div className="space-y-3">
              <SliderRow
                label="Brightness"
                value={adj.brightness}
                min={-50}
                max={50}
                onChange={(v) => updateManualAdjustment('brightness', v)}
              />
              <SliderRow
                label="Contrast"
                value={adj.contrast}
                min={-50}
                max={50}
                onChange={(v) => updateManualAdjustment('contrast', v)}
              />
            </div>
          )}

          {tab === 'exposure' && (
            <div className="space-y-3">
              <SliderRow
                label="Exposure"
                value={adj.exposure}
                min={-50}
                max={50}
                onChange={(v) => updateManualAdjustment('exposure', v)}
              />
              <SliderRow
                label="Highlights"
                value={adj.highlights}
                min={-60}
                max={60}
                onChange={(v) => updateManualAdjustment('highlights', v)}
              />
              <SliderRow
                label="Shadows"
                value={adj.shadows}
                min={-60}
                max={60}
                onChange={(v) => updateManualAdjustment('shadows', v)}
              />
              <SliderRow
                label="Whites"
                value={adj.whites}
                min={-40}
                max={40}
                onChange={(v) => updateManualAdjustment('whites', v)}
              />
              <SliderRow
                label="Blacks"
                value={adj.blacks}
                min={-40}
                max={40}
                onChange={(v) => updateManualAdjustment('blacks', v)}
              />
            </div>
          )}
        </div>

        <div className="px-4 py-3 border-t border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-2 bg-zinc-50 dark:bg-zinc-950/60">
          <button
            type="button"
            onClick={resetCurrentTab}
            className="px-2.5 py-1.5 rounded-lg border border-zinc-300 dark:border-zinc-700 text-[11px] flex items-center gap-1 hover:border-amber-500"
          >
            <RotateCcw className="w-3 h-3" /> Reset
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleAddAsLayer}
              className="px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-100 text-[11px] font-medium flex items-center gap-1"
            >
              <Layers className="w-3 h-3" /> Add as Layer
            </button>
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-1.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-zinc-950 text-[11px] font-semibold flex items-center gap-1"
            >
              <Check className="w-3.5 h-3.5" /> Done
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export const FilterStudioModal: React.FC<{
  open: boolean;
  initialTab: FilterStudioTab;
  onClose: () => void;
}> = ({ open, initialTab, onClose }) => {
  const { activeDoc, updateManualAdjustment, updateLayerProps, showToast } = useEditor();
  const [tab, setTab] = useState<FilterStudioTab>(initialTab);
  const [unsharpAmount, setUnsharpAmount] = useState(85);
  const [unsharpRadius, setUnsharpRadius] = useState(1.5);
  const [unsharpThreshold, setUnsharpThreshold] = useState(3);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab, open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open || !activeDoc) return null;

  const adj: PresetParameters = {
    ...DEFAULT_PARAMETERS,
    ...activeDoc.manualAdjustments,
  };

  const resetTab = () => {
    if (tab === 'camera-raw') {
      updateManualAdjustment('exposure', 0);
      updateManualAdjustment('contrast', 0);
      updateManualAdjustment('highlights', 0);
      updateManualAdjustment('shadows', 0);
      updateManualAdjustment('whites', 0);
      updateManualAdjustment('blacks', 0);
      updateManualAdjustment('temperature', 0);
      updateManualAdjustment('tint', 0);
      updateManualAdjustment('vibrance', 0);
      updateManualAdjustment('saturation', 0);
      updateManualAdjustment('clarity', 0);
      updateManualAdjustment('sharpen', 0);
      updateManualAdjustment('denoise', 0);
      updateManualAdjustment('vignette', 0);
    } else if (tab === 'gaussian-blur') {
      updateManualAdjustment('creative', { ...adj.creative, blur: 0 });
    } else if (tab === 'high-pass') {
      updateManualAdjustment('creative', { ...adj.creative, highPass: 0 });
    } else if (tab === 'unsharp-mask') {
      updateManualAdjustment('sharpen', 0);
      updateManualAdjustment('clarity', 0);
      setUnsharpAmount(0);
    } else if (tab === 'noise-reduction') {
      updateManualAdjustment('denoise', 0);
    } else if (tab === 'add-noise') {
      updateManualAdjustment('grain', 0);
    } else if (tab === 'lens-correction') {
      updateManualAdjustment('lensCorrection', DEFAULT_PARAMETERS.lensCorrection);
    }
    showToast(`Reset ${tab} filter`);
  };

  const saveAsSmartFilter = () => {
    const sel = activeDoc.layers.find((l) => l.id === activeDoc.selectedLayerId);
    if (!sel) return;
    let kind: SmartFilterKind = 'unsharp-mask';
    let name = 'Camera Raw Grade';
    let amount = 50;
    let radius: number | undefined;
    if (tab === 'gaussian-blur') {
      kind = 'gaussian-blur';
      name = 'Gaussian Blur';
      amount = Math.min(100, Math.round(adj.creative.blur * 5));
      radius = adj.creative.blur;
    } else if (tab === 'high-pass') {
      kind = 'high-pass';
      name = 'High Pass';
      amount = adj.creative.highPass;
      radius = Math.max(1, Math.round(adj.creative.highPass * 0.25));
    } else if (tab === 'unsharp-mask') {
      const scaled = Math.min(60, Math.round(unsharpAmount * 0.3));
      updateManualAdjustment('sharpen', scaled);
      kind = 'unsharp-mask';
      name = 'Unsharp Mask';
      amount = Math.min(100, Math.round(unsharpAmount * 0.5));
      radius = unsharpRadius;
    } else if (tab === 'noise-reduction') {
      kind = 'denoise';
      name = 'Noise Reduction';
      amount = adj.denoise;
    } else if (tab === 'add-noise') {
      kind = 'oil-paint';
      name = 'Add Noise / Film Grain';
      amount = Math.min(100, Math.round(adj.grain * 2.5));
    } else if (tab === 'lens-correction') {
      kind = 'radial-blur';
      name = 'Lens Correction';
      amount = Math.min(100, Math.abs(adj.lensCorrection.distortion) * 2);
    }
    const nextFilters = [
      ...(sel.smartFilters ?? []),
      {
        id: `sf-${Date.now()}-${Math.floor(Math.random() * 999)}`,
        kind,
        name,
        enabled: true,
        amount,
        radius,
      },
    ];
    updateLayerProps(sel.id, { smartFilters: nextFilters });
    showToast(`Attached ${name} as editable Smart Filter`);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[2px] flex items-center justify-center p-4"
      role="dialog"
      aria-label="Camera Raw & Filters Studio"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 shadow-2xl overflow-hidden text-zinc-900 dark:text-zinc-100"
      >
        <div className="px-4 py-3 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Aperture className="w-4 h-4 text-amber-500" />
            <h2 className="text-sm font-display font-semibold">Camera Raw &amp; Filters Studio</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Filters Studio"
            className="p-1.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-500"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-3 pt-2 pb-1 flex flex-wrap gap-1 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950/60">
          {FILTER_TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`px-2.5 py-1.5 rounded-lg text-[11px] font-medium transition-colors ${
                tab === t.id
                  ? 'bg-amber-500 text-zinc-950 font-semibold'
                  : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-200 dark:hover:bg-zinc-800'
              }`}
            >
              {t.label}
              {t.shortcut ? <span className="ml-1 opacity-70 text-[9px]">{t.shortcut}</span> : null}
            </button>
          ))}
        </div>

        <div className="p-4 space-y-4 max-h-[66vh] overflow-y-auto">
          {tab === 'camera-raw' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-5 gap-y-3">
              <div className="space-y-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                  Light &amp; White Balance
                </div>
                <SliderRow label="Exposure" value={adj.exposure} min={-50} max={50} onChange={(v) => updateManualAdjustment('exposure', v)} />
                <SliderRow label="Contrast" value={adj.contrast} min={-50} max={50} onChange={(v) => updateManualAdjustment('contrast', v)} />
                <SliderRow label="Highlights" value={adj.highlights} min={-60} max={60} onChange={(v) => updateManualAdjustment('highlights', v)} />
                <SliderRow label="Shadows" value={adj.shadows} min={-60} max={60} onChange={(v) => updateManualAdjustment('shadows', v)} />
                <SliderRow label="Whites" value={adj.whites} min={-40} max={40} onChange={(v) => updateManualAdjustment('whites', v)} />
                <SliderRow label="Blacks" value={adj.blacks} min={-40} max={40} onChange={(v) => updateManualAdjustment('blacks', v)} />
                <SliderRow label="Temperature" value={adj.temperature} min={-50} max={50} onChange={(v) => updateManualAdjustment('temperature', v)} />
                <SliderRow label="Tint" value={adj.tint} min={-40} max={40} onChange={(v) => updateManualAdjustment('tint', v)} />
              </div>
              <div className="space-y-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                  Presence, Detail &amp; Color Grade
                </div>
                <SliderRow label="Texture / Clarity" value={adj.clarity} min={-30} max={50} onChange={(v) => updateManualAdjustment('clarity', v)} />
                <SliderRow label="Dehaze (Contrast Lift)" value={adj.fade} min={0} max={45} onChange={(v) => updateManualAdjustment('fade', v)} />
                <SliderRow label="Vibrance" value={adj.vibrance} min={-50} max={60} onChange={(v) => updateManualAdjustment('vibrance', v)} />
                <SliderRow label="Saturation" value={adj.saturation} min={-100} max={60} onChange={(v) => updateManualAdjustment('saturation', v)} />
                <SliderRow label="Sharpening" value={adj.sharpen} min={0} max={60} onChange={(v) => updateManualAdjustment('sharpen', v)} />
                <SliderRow label="Noise Reduction" value={adj.denoise} min={0} max={100} onChange={(v) => updateManualAdjustment('denoise', v)} />
                <SliderRow label="Post-Crop Vignette" value={adj.vignette} min={0} max={60} onChange={(v) => updateManualAdjustment('vignette', v)} />
                <SliderRow
                  label="Shadow Grade Hue"
                  value={adj.splitToning.shadowHue}
                  min={0}
                  max={360}
                  unit="°"
                  onChange={(v) =>
                    updateManualAdjustment('splitToning', { ...adj.splitToning, shadowHue: v })
                  }
                />
              </div>
            </div>
          )}

          {tab === 'gaussian-blur' && (
            <div className="space-y-3">
              <div className="flex gap-1.5">
                {(['gaussian', 'lens', 'motion', 'radial'] as const).map((bt) => (
                  <button
                    key={bt}
                    type="button"
                    onClick={() => updateManualAdjustment('creative', { ...adj.creative, blurType: bt })}
                    className={`px-3 py-1 rounded-md text-[11px] capitalize border ${
                      adj.creative.blurType === bt
                        ? 'border-amber-500 bg-amber-500/15 text-amber-400 font-semibold'
                        : 'border-zinc-200 dark:border-zinc-700 text-zinc-500'
                    }`}
                  >
                    {bt}
                  </button>
                ))}
              </div>
              <SliderRow
                label="Blur Radius"
                value={adj.creative.blur}
                min={0}
                max={20}
                step={0.5}
                unit=" px"
                onChange={(v) => updateManualAdjustment('creative', { ...adj.creative, blur: v })}
              />
            </div>
          )}

          {tab === 'high-pass' && (
            <div className="space-y-3">
              <p className="text-[11px] text-zinc-500">
                Isolates fine edge detail for crisp sharpening. Best paired with an Overlay or Soft Light blend mode on a Smart Layer.
              </p>
              <SliderRow
                label="High Pass Detail Radius"
                value={adj.creative.highPass}
                min={0}
                max={100}
                onChange={(v) => updateManualAdjustment('creative', { ...adj.creative, highPass: v })}
              />
            </div>
          )}

          {tab === 'unsharp-mask' && (
            <div className="space-y-3">
              <SliderRow
                label="Amount"
                value={unsharpAmount}
                min={0}
                max={200}
                unit="%"
                onChange={(v) => {
                  setUnsharpAmount(v);
                  updateManualAdjustment('sharpen', Math.min(60, Math.round(v * 0.3)));
                }}
              />
              <SliderRow
                label="Radius"
                value={unsharpRadius}
                min={0.5}
                max={5}
                step={0.5}
                unit=" px"
                onChange={(v) => {
                  setUnsharpRadius(v);
                  updateManualAdjustment('clarity', Math.min(50, Math.round((v - 0.5) * 10)));
                }}
              />
              <SliderRow
                label="Threshold"
                value={unsharpThreshold}
                min={0}
                max={40}
                onChange={setUnsharpThreshold}
              />
            </div>
          )}

          {tab === 'noise-reduction' && (
            <div className="space-y-3">
              <p className="text-[11px] text-zinc-500">
                Smooths luminance grain and low-light chroma noise while preserving sharp subject contours.
              </p>
              <SliderRow
                label="Luminance Denoise Strength"
                value={adj.denoise}
                min={0}
                max={100}
                onChange={(v) => updateManualAdjustment('denoise', v)}
              />
            </div>
          )}

          {tab === 'add-noise' && (
            <div className="space-y-3">
              <p className="text-[11px] text-zinc-500">
                Adds natural organic film grain to unify composites and prevent color banding.
              </p>
              <SliderRow
                label="Grain / Noise Amount"
                value={adj.grain}
                min={0}
                max={40}
                onChange={(v) => updateManualAdjustment('grain', v)}
              />
            </div>
          )}

          {tab === 'lens-correction' && (
            <div className="space-y-3">
              <label className="flex items-center justify-between text-xs py-1">
                <span>Enable Optical Lens Correction</span>
                <input
                  type="checkbox"
                  checked={adj.lensCorrection.enabled}
                  onChange={(e) =>
                    updateManualAdjustment('lensCorrection', {
                      ...adj.lensCorrection,
                      enabled: e.target.checked,
                    })
                  }
                  className="accent-amber-500"
                />
              </label>
              <SliderRow
                label="Distortion (-Barrel / +Pincushion)"
                value={adj.lensCorrection.distortion}
                min={-50}
                max={50}
                onChange={(v) =>
                  updateManualAdjustment('lensCorrection', {
                    ...adj.lensCorrection,
                    enabled: true,
                    distortion: v,
                  })
                }
              />
              <SliderRow
                label="Chromatic Aberration Fix"
                value={adj.lensCorrection.chromaticAberration}
                min={0}
                max={100}
                onChange={(v) =>
                  updateManualAdjustment('lensCorrection', {
                    ...adj.lensCorrection,
                    enabled: true,
                    chromaticAberration: v,
                  })
                }
              />
              <SliderRow
                label="Vignette Removal"
                value={adj.lensCorrection.vignetteCorrection}
                min={0}
                max={100}
                onChange={(v) =>
                  updateManualAdjustment('lensCorrection', {
                    ...adj.lensCorrection,
                    enabled: true,
                    vignetteCorrection: v,
                  })
                }
              />
            </div>
          )}
        </div>

        <div className="px-4 py-3 border-t border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-2 bg-zinc-50 dark:bg-zinc-950/60">
          <button
            type="button"
            onClick={resetTab}
            className="px-2.5 py-1.5 rounded-lg border border-zinc-300 dark:border-zinc-700 text-[11px] flex items-center gap-1 hover:border-amber-500"
          >
            <RotateCcw className="w-3 h-3" /> Reset
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={saveAsSmartFilter}
              className="px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-100 text-[11px] font-medium flex items-center gap-1"
            >
              <Sparkles className="w-3 h-3 text-amber-400" /> Save Smart Filter
            </button>
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-zinc-950 text-[11px] font-semibold flex items-center gap-1"
            >
              <Check className="w-3.5 h-3.5" /> Done
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export const GenerativeFillModal: React.FC<{
  open: boolean;
  initialMode?: 'fill' | 'expand';
  onClose: () => void;
}> = ({ open, initialMode = 'fill', onClose }) => {
  const { activeDoc, selection, setSelection, addLayer, showToast } = useEditor();
  const [mode, setMode] = useState<'fill' | 'expand'>(initialMode);
  const [prompt, setPrompt] = useState('Remove object & clean background');
  const [expandPct, setExpandPct] = useState(15);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode, open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open || !activeDoc) return null;

  const suggestions = [
    'Remove object & clean background',
    'Extend blue sky & soft clouds',
    'Warm golden sunlight glow',
    'Soft dreamy bokeh blur',
    'Sunset amber horizon',
    'Subtle film grain texture',
  ];

  const handleRun = async () => {
    setBusy(true);
    try {
      const baseLayer = activeDoc.layers.find((l) => l.type === 'image' && l.visible);
      const srcUrl = baseLayer?.rasterDataUrl ?? activeDoc.originalDataUrl;
      const img = await loadImageElement(srcUrl);
      const maxDim = 1024;
      const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
      const w = Math.max(32, Math.round(img.width * scale));
      const h = Math.max(32, Math.round(img.height * scale));
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const ctx = c.getContext('2d', { willReadFrequently: true });
      if (!ctx) return;
      ctx.drawImage(img, 0, 0, w, h);
      const srcData = ctx.getImageData(0, 0, w, h).data;

      if (mode === 'expand') {
        const padX = Math.round((w * expandPct) / 100);
        const padY = Math.round((h * expandPct) / 100);
        const res = expandCanvasContentAware(srcData, w, h, padX, padY);
        const outC = document.createElement('canvas');
        outC.width = res.width;
        outC.height = res.height;
        const octx = outC.getContext('2d');
        if (!octx) return;
        octx.putImageData(new ImageData(new Uint8ClampedArray(res.pixels), res.width, res.height), 0, 0);
        addLayer('image', {
          name: `Generative Expand (+${expandPct}%)`,
          rasterDataUrl: outC.toDataURL('image/png'),
          opacity: 100,
        });
        showToast(`Expanded canvas +${expandPct}% offline with content-aware fill`);
      } else {
        const region = selection ?? { x: 0.3, y: 0.3, width: 0.4, height: 0.4, shape: 'ellipse' };
        const filled = applyOfflineGenerativeFill(srcData, w, h, region, prompt);
        ctx.putImageData(new ImageData(new Uint8ClampedArray(filled), w, h), 0, 0);
        addLayer('image', {
          name: `Smart Fill: ${prompt.slice(0, 22) || 'Cleanup'}`,
          rasterDataUrl: c.toDataURL('image/png'),
          opacity: 100,
        });
        setSelection(null);
        showToast('Applied local Smart Generative Fill on new layer');
      }
      onClose();
    } catch {
      showToast('Unable to run local fill on this layer');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[2px] flex items-center justify-center p-4"
      role="dialog"
      aria-label="Local Smart Generative Fill & Expand"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 shadow-2xl overflow-hidden text-zinc-900 dark:text-zinc-100"
      >
        <div className="px-4 py-3 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Wand2 className="w-4 h-4 text-violet-400" />
            <h2 className="text-sm font-display font-semibold">Smart Generative Fill &amp; Expand</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Generative Fill"
            className="p-1.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-500"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-3 text-xs">
          <div className="grid grid-cols-2 gap-1.5 bg-zinc-100 dark:bg-zinc-800 p-1 rounded-lg">
            <button
              type="button"
              onClick={() => setMode('fill')}
              className={`py-1.5 rounded-md font-medium flex items-center justify-center gap-1 ${
                mode === 'fill' ? 'bg-violet-500 text-white' : 'text-zinc-500'
              }`}
            >
              <Wand2 className="w-3.5 h-3.5" /> Generative Fill
            </button>
            <button
              type="button"
              onClick={() => setMode('expand')}
              className={`py-1.5 rounded-md font-medium flex items-center justify-center gap-1 ${
                mode === 'expand' ? 'bg-violet-500 text-white' : 'text-zinc-500'
              }`}
            >
              <Expand className="w-3.5 h-3.5" /> Generative Expand
            </button>
          </div>

          {mode === 'fill' ? (
            <>
              <label className="block space-y-1">
                <span className="text-[11px] text-zinc-500">
                  Describe edit (runs 100% locally offline — no API key needed)
                </span>
                <input
                  type="text"
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  placeholder="e.g. Remove object, extend blue sky, warm sunlight..."
                  className="w-full px-3 py-2 rounded-lg bg-zinc-100 dark:bg-zinc-800 border border-zinc-300 dark:border-zinc-700 text-xs focus:outline-none focus:border-violet-500"
                />
              </label>
              <div className="flex flex-wrap gap-1.5">
                {suggestions.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setPrompt(s)}
                    className="px-2 py-1 rounded-md border border-zinc-200 dark:border-zinc-700 hover:border-violet-400 text-[10px]"
                  >
                    {s}
                  </button>
                ))}
              </div>
            </>
          ) : (
            <div className="space-y-2">
              <p className="text-[11px] text-zinc-500">
                Extends canvas borders outward using mirrored &amp; feathered content-aware sampling.
              </p>
              <div className="flex gap-2">
                {[10, 15, 25, 35].map((pct) => (
                  <button
                    key={pct}
                    type="button"
                    onClick={() => setExpandPct(pct)}
                    className={`flex-1 py-1.5 rounded-lg border text-[11px] font-semibold ${
                      expandPct === pct
                        ? 'border-violet-500 bg-violet-500/15 text-violet-400'
                        : 'border-zinc-200 dark:border-zinc-700 text-zinc-500'
                    }`}
                  >
                    +{pct}%
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="px-4 py-3 border-t border-zinc-200 dark:border-zinc-800 flex items-center justify-end gap-2 bg-zinc-50 dark:bg-zinc-950/60">
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 rounded-lg border border-zinc-300 dark:border-zinc-700 text-[11px]"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleRun()}
            className="px-3.5 py-1.5 rounded-lg bg-violet-500 hover:bg-violet-400 text-white text-[11px] font-semibold disabled:opacity-50 flex items-center gap-1"
          >
            <Sparkles className="w-3.5 h-3.5" />
            {busy ? 'Generating…' : mode === 'expand' ? 'Expand Canvas' : 'Generate Layer'}
          </button>
        </div>
      </div>
    </div>
  );
};
