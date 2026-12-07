import React from 'react';
import { RotateCcw } from 'lucide-react';
import { useEditor } from '../state/EditorContext';
import { DEFAULT_PARAMETERS } from '../preset-engine/engine';
import { PresetParameters } from '../types/editor';

const SLIDER_GROUPS: Array<{
  title: string;
  items: Array<{ key: keyof PresetParameters; label: string; min: number; max: number }>;
}> = [
  {
    title: 'Light & Tone',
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
    items: [
      { key: 'clarity', label: 'Clarity', min: -30, max: 50 },
      { key: 'sharpen', label: 'Sharpen', min: 0, max: 60 },
      { key: 'denoise', label: 'Noise Reduction', min: 0, max: 60 },
      { key: 'grain', label: 'Film Grain', min: 0, max: 40 },
      { key: 'vignette', label: 'Vignette', min: 0, max: 60 },
      { key: 'fade', label: 'Matte Fade', min: 0, max: 45 },
    ],
  },
  {
    title: 'Tone Curves & Levels',
    items: [
      { key: 'curveShadows', label: 'Shadow Curve', min: -30, max: 30 },
      { key: 'curveMidtones', label: 'Midtone Curve', min: -30, max: 30 },
      { key: 'curveHighlights', label: 'Highlight Curve', min: -30, max: 30 },
    ],
  },
];

export const AdjustmentsPanel: React.FC = () => {
  const {
    manualAdjustments,
    updateManualAdjustment,
    updateManualAdjustmentsBatch,
    commitAdjustmentHistory,
  } = useEditor();

  const creative = { ...DEFAULT_PARAMETERS.creative, ...(manualAdjustments.creative ?? {}) };

  const updateCreative = (patch: Partial<PresetParameters['creative']>) => {
    updateManualAdjustment('creative', { ...creative, ...patch });
  };

  return (
    <div className="h-full overflow-y-auto p-3 space-y-5 text-xs">
      <div className="flex items-center justify-between">
        <span className="font-semibold text-zinc-900 dark:text-zinc-100">Manual Adjustments</span>
        <button
          onClick={() =>
            updateManualAdjustmentsBatch(
              {
                exposure: 0,
                brightness: 0,
                contrast: 0,
                highlights: 0,
                shadows: 0,
                whites: 0,
                blacks: 0,
                temperature: 0,
                tint: 0,
                vibrance: 0,
                saturation: 0,
                hue: 0,
                clarity: 0,
                sharpen: 0,
                denoise: 0,
                grain: 0,
                vignette: 0,
                fade: 0,
                curveShadows: 0,
                curveMidtones: 0,
                curveHighlights: 0,
                creative: DEFAULT_PARAMETERS.creative,
              },
              'Reset Manual Adjustments'
            )
          }
          className="text-[11px] text-zinc-500 hover:text-amber-500 flex items-center gap-1"
        >
          <RotateCcw className="w-3 h-3" /> Reset All
        </button>
      </div>

      {SLIDER_GROUPS.map((group) => (
        <div key={group.title} className="space-y-2.5 pt-2 border-t border-zinc-200 dark:border-zinc-800">
          <div className="font-medium text-zinc-600 dark:text-zinc-400">{group.title}</div>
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
                  min={item.min}
                  max={item.max}
                  value={val}
                  onChange={(e) => updateManualAdjustment(item.key, Number(e.target.value) as never)}
                  onPointerUp={() => commitAdjustmentHistory(`Adjust ${item.label}`)}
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
            onChange={(e) =>
              updateCreative({ blurType: e.target.value as PresetParameters['creative']['blurType'] })
            }
            className="w-full px-2 py-1 rounded bg-zinc-100 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-[11px]"
          >
            <option value="gaussian">Gaussian Blur</option>
            <option value="motion">Motion Blur</option>
            <option value="radial">Radial Blur</option>
            <option value="lens">Lens Blur</option>
          </select>
          <input
            type="range"
            min={0}
            max={20}
            value={creative.blur}
            onChange={(e) => updateCreative({ blur: Number(e.target.value) })}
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
            min={0}
            max={60}
            value={creative.glow}
            onChange={(e) => updateCreative({ glow: Number(e.target.value) })}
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
            min={0}
            max={100}
            value={creative.halftone}
            onChange={(e) => updateCreative({ halftone: Number(e.target.value) })}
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
            min={0}
            max={100}
            value={creative.sketch}
            onChange={(e) => updateCreative({ sketch: Number(e.target.value) })}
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
            min={0}
            max={12}
            value={creative.posterize}
            onChange={(e) => {
              const v = Number(e.target.value);
              updateCreative({ posterize: v < 2 ? 0 : v });
            }}
            className="w-full studio-slider"
          />
        </div>

        <label className="flex items-center justify-between text-[11px] cursor-pointer">
          <span>Duotone Split Effect</span>
          <input
            type="checkbox"
            checked={creative.duotone}
            onChange={(e) => updateCreative({ duotone: e.target.checked })}
            className="accent-amber-500"
          />
        </label>
      </div>
    </div>
  );
};
