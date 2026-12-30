import React, { useState } from 'react';
import { AlertTriangle, Palette, Pipette } from 'lucide-react';
import { useEditor } from '../state/EditorContext';
import { translate } from '../i18n/translations';
import { extractPaletteFromRgbaBuffer, rgbToHsbCmyk } from '../services/pixelTools';
import { readSafeStorageJson, writeSafeStorageJson } from '../services/safeStorage';
import {
  evaluateWcagContrast,
  normalizeHex,
  suggestAccessibleTextColor,
} from '../services/colorContrast';
const SWATCHES = [
  '#ffffff', '#e4e4e7', '#71717a', '#18181b',
  '#f59e0b', '#fbbf24', '#ef4444', '#ec4899',
  '#38bdf8', '#2563eb', '#10b981', '#8b5cf6',
];

function computeHarmonyHexes(hex: string): Array<{ label: string; hex: string }> {
  const clean = hex.replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean.padEnd(6, '0').slice(0, 6);
  const r = (parseInt(full.slice(0, 2), 16) || 0) / 255;
  const g = (parseInt(full.slice(2, 4), 16) || 0) / 255;
  const b = (parseInt(full.slice(4, 6), 16) || 0) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  let h = 0;
  let s = 0;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) / 6;
    else if (max === g) h = ((b - r) / d + 2) / 6;
    else h = ((r - g) / d + 4) / 6;
  }
  const hslToHex = (hueDeg: number, sat: number, lig: number) => {
    const hh = (((hueDeg % 360) + 360) % 360) / 360;
    const hue2rgb = (p: number, q: number, t: number) => {
      let tt = t;
      if (tt < 0) tt += 1;
      if (tt > 1) tt -= 1;
      if (tt < 1 / 6) return p + (q - p) * 6 * tt;
      if (tt < 1 / 2) return q;
      if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
      return p;
    };
    const q = lig < 0.5 ? lig * (1 + sat) : lig + sat - lig * sat;
    const p = 2 * lig - q;
    const to2 = (v: number) => Math.max(0, Math.min(255, Math.round(v * 255))).toString(16).padStart(2, '0');
    return `#${to2(hue2rgb(p, q, hh + 1 / 3))}${to2(hue2rgb(p, q, hh))}${to2(hue2rgb(p, q, hh - 1 / 3))}`;
  };
  const baseDeg = h * 360;
  return [
    { label: 'Comp', hex: hslToHex(baseDeg + 180, s, l) },
    { label: 'Ana -30', hex: hslToHex(baseDeg - 30, s, l) },
    { label: 'Ana +30', hex: hslToHex(baseDeg + 30, s, l) },
    { label: 'Tri 1', hex: hslToHex(baseDeg + 120, s, l) },
    { label: 'Tri 2', hex: hslToHex(baseDeg + 240, s, l) },
  ];
}

function hexToHsv(hex: string): { h: number; s: number; v: number } {
  const clean = hex.replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean.padEnd(6, '0').slice(0, 6);
  const r = (parseInt(full.slice(0, 2), 16) || 0) / 255;
  const g = (parseInt(full.slice(2, 4), 16) || 0) / 255;
  const b = (parseInt(full.slice(4, 6), 16) || 0) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  let h = 0;
  if (d !== 0) {
    if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) / 6;
    else if (max === g) h = ((b - r) / d + 2) / 6;
    else h = ((r - g) / d + 4) / 6;
  }
  const s = max === 0 ? 0 : d / max;
  return { h: h * 360, s, v: max };
}

function hsvToHex(hDeg: number, s: number, v: number): string {
  const h = (((hDeg % 360) + 360) % 360) / 60;
  const i = Math.floor(h);
  const f = h - i;
  const p = v * (1 - s);
  const q = v * (1 - s * f);
  const t = v * (1 - s * (1 - f));
  const [r, g, b] = [
    [v, t, p],
    [q, v, p],
    [p, v, t],
    [p, q, v],
    [t, p, v],
    [v, p, q],
  ][i % 6];
  const to2 = (val: number) => Math.max(0, Math.min(255, Math.round(val * 255))).toString(16).padStart(2, '0');
  return `#${to2(r)}${to2(g)}${to2(b)}`;
}

export const ColorPanel: React.FC = React.memo(() => {
  const { brushColor, setBrushColor, sampledColor, showToast, language } = useEditor();
  const readout = rgbToHsbCmyk(brushColor);
  const hsv = hexToHsv(brushColor);
  const [pickerMode, setPickerMode] = useState<'square' | 'wheel'>('square');
  const [paletteDropOver, setPaletteDropOver] = useState(false);
  const [customSwatches, setCustomSwatches] = useState<string[]>(() =>
    readSafeStorageJson<string[]>('photomaster_custom_swatches', [])
  );
  const [contrastBgHex, setContrastBgHex] = useState<string>('#0b1623');
  const contrastEval = evaluateWcagContrast(brushColor, contrastBgHex);

  const handleSvPointer = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const s = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
    const v = Math.max(0, Math.min(1, 1 - (e.clientY - rect.top) / Math.max(1, rect.height)));
    setBrushColor(hsvToHex(hsv.h, s, v));
  };

  const handleHueBarPointer = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const h = Math.max(0, Math.min(359, ((e.clientY - rect.top) / Math.max(1, rect.height)) * 360));
    setBrushColor(hsvToHex(h, hsv.s, hsv.v));
  };

  const handleWheelPointer = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const dx = e.clientX - cx;
    const dy = e.clientY - cy;
    const angleDeg = (Math.atan2(dy, dx) * 180) / Math.PI;
    const h = (angleDeg + 360 + 90) % 360;
    const radius = Math.min(rect.width, rect.height) / 2;
    const dist = Math.min(1, Math.hypot(dx, dy) / Math.max(1, radius));
    setBrushColor(hsvToHex(h, dist, Math.max(0.25, hsv.v)));
  };

  const addCustomSwatch = (hex: string) => {
    if (!/^#[0-9a-f]{6}$/i.test(hex)) return;
    setCustomSwatches((prev) => {
      const next = Array.from(new Set([hex.toLowerCase(), ...prev])).slice(0, 16);
      writeSafeStorageJson('photomaster_custom_swatches', next);
      return next;
    });
  };

  const extractPaletteFromImageFile = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const c = document.createElement('canvas');
        c.width = 72;
        c.height = 72;
        const ctx = c.getContext('2d', { willReadFrequently: true });
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, 72, 72);
        const data = ctx.getImageData(0, 0, 72, 72).data;
        const extracted = extractPaletteFromRgbaBuffer(data, 72, 72, 8);
        if (extracted.length > 0) {
          setCustomSwatches((prev) => {
            const next = Array.from(new Set([...extracted, ...prev])).slice(0, 16);
            writeSafeStorageJson('photomaster_custom_swatches', next);
            return next;
          });
          showToast(`Extracted ${extracted.length} studio swatches from ${file.name}`);
        }
      };
      img.src = String(reader.result ?? '');
    };
    reader.readAsDataURL(file);
  };

  const wheelAngleRad = ((hsv.h - 90) * Math.PI) / 180;
  const wheelDotX = 50 + Math.cos(wheelAngleRad) * hsv.s * 44;
  const wheelDotY = 50 + Math.sin(wheelAngleRad) * hsv.s * 44;

  return (
    <div className="ps-panel p-3 space-y-3.5 text-xs overflow-y-auto h-full">
      <div className="flex items-center justify-between gap-2">
        <span className="font-semibold text-zinc-900 dark:text-zinc-100">
          {translate(language, 'panel.colorSwatches')}
        </span>
        <div className="flex items-center gap-1">
          <div className="flex items-center rounded-sm border border-zinc-200 dark:border-[#3c3c42] bg-zinc-100 dark:bg-[#19191b] overflow-hidden text-[10px]">
            <button
              type="button"
              onClick={() => setPickerMode('square')}
              className={`px-1.5 py-0.5 ${
                pickerMode === 'square'
                  ? 'bg-white dark:bg-[#36363c] text-zinc-900 dark:text-white font-semibold'
                  : 'text-zinc-500'
              }`}
            >
              Square
            </button>
            <button
              type="button"
              onClick={() => setPickerMode('wheel')}
              className={`px-1.5 py-0.5 ${
                pickerMode === 'wheel'
                  ? 'bg-white dark:bg-[#36363c] text-zinc-900 dark:text-white font-semibold'
                  : 'text-zinc-500'
              }`}
            >
              Wheel
            </button>
          </div>
          {readout.outOfCmykGamut && (
            <span
              title="Out of coated CMYK print gamut — may shift in print"
              className="px-1.5 py-0.5 rounded bg-sky-500/20 text-sky-400 text-[10px] font-semibold flex items-center gap-1"
            >
              <AlertTriangle className="w-3 h-3" />
            </span>
          )}
        </div>
      </div>

      {/* Photoshop CC Interactive HSV Square / Color Wheel */}
      {pickerMode === 'square' ? (
        <div className="flex items-stretch gap-2 h-32 select-none">
          <div
            role="slider"
            aria-label="Color Saturation and Brightness"
            aria-valuenow={Math.round(hsv.s * 100)}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              handleSvPointer(e);
            }}
            onPointerMove={(e) => {
              if (e.buttons === 1) handleSvPointer(e);
            }}
            style={{
              backgroundColor: hsvToHex(hsv.h, 1, 1),
              backgroundImage:
                'linear-gradient(to top, #000000, transparent), linear-gradient(to right, #ffffff, transparent)',
            }}
            className="flex-1 rounded-sm border border-zinc-300 dark:border-[#3e3e46] relative cursor-crosshair overflow-hidden"
          >
            <span
              style={{
                left: `${hsv.s * 100}%`,
                top: `${(1 - hsv.v) * 100}%`,
              }}
              className="w-3 h-3 rounded-full border-2 border-white shadow-[0_0_0_1px_rgba(0,0,0,0.65)] absolute -translate-x-1/2 -translate-y-1/2 pointer-events-none"
            />
          </div>
          <div
            role="slider"
            aria-label="Color Hue"
            aria-valuenow={Math.round(hsv.h)}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              handleHueBarPointer(e);
            }}
            onPointerMove={(e) => {
              if (e.buttons === 1) handleHueBarPointer(e);
            }}
            style={{
              backgroundImage:
                'linear-gradient(to bottom, #ff0000, #ffff00, #00ff00, #00ffff, #0000ff, #ff00ff, #ff0000)',
            }}
            className="w-4 rounded-sm border border-zinc-300 dark:border-[#3e3e46] relative cursor-ns-resize shrink-0"
          >
            <span
              style={{ top: `${(hsv.h / 360) * 100}%` }}
              className="absolute -left-0.5 -right-0.5 h-1.5 border border-white bg-black/25 rounded-xs -translate-y-1/2 pointer-events-none"
            />
          </div>
        </div>
      ) : (
        <div className="flex flex-col items-center gap-2 select-none">
          <div
            role="slider"
            aria-label="Color Wheel"
            aria-valuenow={Math.round(hsv.h)}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              handleWheelPointer(e);
            }}
            onPointerMove={(e) => {
              if (e.buttons === 1) handleWheelPointer(e);
            }}
            style={{
              background:
                'radial-gradient(circle, #ffffff 0%, transparent 70%), conic-gradient(#ff0000, #ffff00, #00ff00, #00ffff, #0000ff, #ff00ff, #ff0000)',
            }}
            className="w-32 h-32 rounded-full border border-zinc-300 dark:border-[#44444c] relative cursor-crosshair shadow-inner"
          >
            <span
              style={{ left: `${wheelDotX}%`, top: `${wheelDotY}%` }}
              className="w-3 h-3 rounded-full border-2 border-white shadow-[0_0_0_1px_rgba(0,0,0,0.65)] absolute -translate-x-1/2 -translate-y-1/2 pointer-events-none"
            />
          </div>
          <label className="w-full flex items-center gap-2 text-[10px] text-zinc-500">
            <span>Bright</span>
            <input
              type="range"
              aria-label="Color Wheel Brightness"
              min={5}
              max={100}
              value={Math.round(hsv.v * 100)}
              onChange={(e) => setBrushColor(hsvToHex(hsv.h, hsv.s, Number(e.target.value) / 100))}
              className="flex-1 studio-slider"
            />
            <span className="font-mono-nums w-7 text-right">{Math.round(hsv.v * 100)}%</span>
          </label>
        </div>
      )}

      <div
        draggable
        onDragStart={(e) => {
          e.dataTransfer.setData('application/x-pm-color', brushColor);
          e.dataTransfer.setData('text/plain', brushColor);
          e.dataTransfer.effectAllowed = 'copy';
        }}
        onDragOver={(e) => {
          if (e.dataTransfer.types.includes('application/x-pm-color')) e.preventDefault();
        }}
        onDrop={(e) => {
          const hex = e.dataTransfer.getData('application/x-pm-color');
          if (/^#[0-9a-f]{6}$/i.test(hex)) {
            e.preventDefault();
            setBrushColor(hex);
          }
        }}
        title="Drag onto any layer or canvas shape/text to apply color"
        className="flex items-center gap-3 cursor-grab active:cursor-grabbing"
      >
        <input
          type="color"
          value={brushColor}
          onChange={(e) => setBrushColor(e.target.value)}
          className="w-12 h-12 rounded-lg cursor-pointer bg-transparent"
        />
        <div>
          <div className="text-[11px] text-zinc-500">Active Brush / Fill (Drag)</div>
          <div className="font-mono-nums text-sm font-semibold uppercase">{brushColor}</div>
        </div>
      </div>

      <div className="p-2 rounded-lg bg-zinc-100 dark:bg-zinc-800/70 space-y-1 font-mono-nums text-[10px] text-zinc-600 dark:text-zinc-300">
        <div className="flex justify-between">
          <span className="text-zinc-500">RGB</span>
          <span>
            {readout.r}, {readout.g}, {readout.b}
          </span>
        </div>
        <div className="flex justify-between">
          <span className="text-zinc-500">HSB</span>
          <span>
            {readout.h}° · {readout.s}% · {readout.br}%
          </span>
        </div>
        <div className="flex justify-between">
          <span className="text-zinc-500">CMYK</span>
          <span>
            {readout.c}% · {readout.m}% · {readout.y}% · {readout.k}%
          </span>
        </div>
      </div>

      <div className="p-2.5 rounded-lg bg-zinc-100 dark:bg-zinc-800/70 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Pipette className="w-3.5 h-3.5 text-zinc-500" />
          <span>Sampled Pixel</span>
        </div>
        <button
          type="button"
          draggable
          onDragStart={(e) => {
            e.dataTransfer.setData('application/x-pm-color', sampledColor);
            e.dataTransfer.setData('text/plain', sampledColor);
          }}
          onClick={() => setBrushColor(sampledColor)}
          className="flex items-center gap-1.5 font-mono-nums text-[11px] hover:text-sky-400"
        >
          <span className="w-3.5 h-3.5 rounded-sm border border-zinc-500" style={{ backgroundColor: sampledColor }} />
          {sampledColor}
        </button>
      </div>

      <div>
        <div className="flex items-center justify-between text-[11px] text-zinc-500 mb-2">
          <span>Studio Swatches (Drag to Layer / Canvas)</span>
          <button
            type="button"
            onClick={() => addCustomSwatch(brushColor)}
            className="text-[10px] text-sky-500 hover:underline font-medium"
          >
            + Save Current
          </button>
        </div>
        <div className="grid grid-cols-6 gap-1.5">
          {[...SWATCHES, ...customSwatches].map((hex) => (
            <button
              key={hex}
              type="button"
              draggable
              onDragStart={(e) => {
                e.dataTransfer.setData('application/x-pm-color', hex);
                e.dataTransfer.setData('text/plain', hex);
                e.dataTransfer.effectAllowed = 'copy';
              }}
              onClick={() => setBrushColor(hex)}
              className={`h-6 rounded border cursor-grab active:cursor-grabbing ${
                brushColor.toLowerCase() === hex.toLowerCase()
                  ? 'border-sky-400 scale-105'
                  : 'border-zinc-300 dark:border-zinc-700'
              }`}
              style={{ backgroundColor: hex }}
              title={`${hex} · Click to select or drag onto layer/canvas`}
              aria-label={`Color Swatch ${hex}`}
            />
          ))}
        </div>
        {/* Live Color Harmonies (Complementary, Analogous, Triadic) */}
        <div className="mt-3 pt-2.5 border-t border-zinc-200 dark:border-zinc-800 space-y-1.5">
          <div className="flex items-center justify-between text-[10px] text-zinc-500">
            <span>Color Harmonies</span>
            <span className="font-mono-nums">{brushColor.toUpperCase()}</span>
          </div>
          <div className="grid grid-cols-5 gap-1">
            {computeHarmonyHexes(brushColor).map((item) => (
              <button
                key={item.label}
                type="button"
                onClick={() => setBrushColor(item.hex)}
                title={`${item.label}: ${item.hex}`}
                aria-label={`Harmony ${item.label} ${item.hex}`}
                className="flex flex-col items-center gap-0.5 group"
              >
                <span
                  className="w-full h-5 rounded border border-zinc-300 dark:border-zinc-700 group-hover:border-sky-400"
                  style={{ backgroundColor: item.hex }}
                />
                <span className="text-[8px] text-zinc-500 truncate w-full text-center">
                  {item.label}
                </span>
              </button>
            ))}
          </div>
        </div>
        {/* Live WCAG 2.1 Contrast Checker */}
        <div
          data-testid="wcag-contrast-checker"
          className="mt-3 pt-2.5 border-t border-zinc-200 dark:border-zinc-800 space-y-2"
        >
          <div className="flex items-center justify-between text-[10px]">
            <span className="text-zinc-500 font-medium">WCAG Contrast</span>
            <span
              className={`font-mono-nums font-semibold px-1.5 py-0.5 rounded ${
                contrastEval.aaaNormal
                  ? 'bg-emerald-500/20 text-emerald-400'
                  : contrastEval.aaNormal
                    ? 'bg-sky-500/20 text-sky-400'
                    : contrastEval.aaLarge
                      ? 'bg-amber-500/20 text-amber-400'
                      : 'bg-rose-500/20 text-rose-400'
              }`}
            >
              {contrastEval.ratioLabel} · {contrastEval.grade}
            </span>
          </div>
          <div
            className="rounded-lg border border-zinc-300 dark:border-[#1c334c] px-2.5 py-2 flex items-center justify-between gap-2"
            style={{ backgroundColor: contrastBgHex, color: brushColor }}
          >
            <span className="text-xs font-semibold truncate">Aa Sample Text</span>
            <span className="text-[9px] font-mono-nums opacity-85">
              {contrastEval.aaNormal ? 'AA ✓' : 'AA ✕'} · {contrastEval.aaaNormal ? 'AAA ✓' : 'AAA ✕'}
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <label className="flex items-center gap-1 text-[10px] text-zinc-500 flex-1 min-w-0">
              BG
              <input
                type="color"
                aria-label="Contrast background color picker"
                value={normalizeHex(contrastBgHex, '#0b1623')}
                onChange={(e) => setContrastBgHex(e.target.value)}
                className="w-5 h-5 rounded cursor-pointer bg-transparent shrink-0"
              />
              <input
                type="text"
                aria-label="Contrast background hex"
                value={contrastBgHex}
                onChange={(e) => setContrastBgHex(e.target.value)}
                className="w-full min-w-0 px-1.5 py-0.5 rounded bg-zinc-100 dark:bg-[#0e1c2c] border border-zinc-300 dark:border-[#1c334c] font-mono-nums text-[10px]"
              />
            </label>
            <button
              type="button"
              onClick={() => {
                const prevFg = brushColor;
                setBrushColor(normalizeHex(contrastBgHex, '#0b1623'));
                setContrastBgHex(normalizeHex(prevFg, '#ffffff'));
              }}
              className="px-1.5 py-1 rounded border border-zinc-300 dark:border-[#1c334c] text-[9px] text-zinc-500 hover:text-sky-400"
            >
              Swap
            </button>
            {!contrastEval.aaNormal && (
              <button
                type="button"
                onClick={() => setBrushColor(suggestAccessibleTextColor(contrastBgHex))}
                className="px-1.5 py-1 rounded bg-sky-600 hover:bg-sky-500 text-white text-[9px] font-semibold"
              >
                Auto AA
              </button>
            )}
          </div>
        </div>
        <div
          onDragOver={(e) => {
            if (e.dataTransfer?.types?.includes('Files')) {
              e.preventDefault();
              setPaletteDropOver(true);
            }
          }}
          onDragLeave={() => setPaletteDropOver(false)}
          onDrop={(e) => {
            const f = e.dataTransfer?.files?.[0];
            if (f && f.type.startsWith('image/')) {
              e.preventDefault();
              setPaletteDropOver(false);
              extractPaletteFromImageFile(f);
            }
          }}
          className={`mt-2.5 p-2 rounded-lg border border-dashed text-center transition-colors ${
            paletteDropOver
              ? 'border-sky-400 bg-sky-500/10 text-sky-400'
              : 'border-zinc-300 dark:border-zinc-700 text-zinc-500'
          }`}
        >
          <label className="flex items-center justify-center gap-1.5 cursor-pointer text-[10px] font-medium">
            <Palette className="w-3.5 h-3.5 text-sky-400" />
            <span>Drop image here or browse for 8-color palette</span>
            <input
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) extractPaletteFromImageFile(f);
                e.target.value = '';
              }}
            />
          </label>
        </div>
      </div>
    </div>
  );
});

