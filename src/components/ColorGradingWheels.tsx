import React, { useRef, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { PresetParameters, SplitToningParams } from '../types/editor';

export interface ColorWheelPoint {
  hue: number; // 0..360
  sat: number; // 0..100
  lum: number; // -30..30
}

export interface ColorGradingWheelsState {
  shadows: ColorWheelPoint;
  midtones: ColorWheelPoint;
  highlights: ColorWheelPoint;
  balance: number; // -50..50
}

export const DEFAULT_COLOR_WHEELS: ColorGradingWheelsState = {
  shadows: { hue: 210, sat: 0, lum: 0 },
  midtones: { hue: 35, sat: 0, lum: 0 },
  highlights: { hue: 40, sat: 0, lum: 0 },
  balance: 0,
};

/**
 * Pure mapper translating 3-way lift/gamma/gain color wheels directly onto
 * PresetParameters (splitToning + curve levels + midtone temperature/tint).
 */
export function colorWheelsToAdjustments(
  wheels: ColorGradingWheelsState
): Partial<PresetParameters> & { splitToning: SplitToningParams } {
  const rad = (wheels.midtones.hue * Math.PI) / 180;
  const midStrength = wheels.midtones.sat / 100;
  // Hue 0° = Red/Warm, 90° = Yellow-Green, 180° = Cyan/Cool, 270° = Violet/Magenta
  const tempShift = Math.round(Math.cos(rad) * midStrength * 40);
  const tintShift = Math.round(Math.sin(rad) * midStrength * -32);

  return {
    curveShadows: Math.max(-30, Math.min(30, Math.round(wheels.shadows.lum))),
    curveMidtones: Math.max(-30, Math.min(30, Math.round(wheels.midtones.lum))),
    curveHighlights: Math.max(-30, Math.min(30, Math.round(wheels.highlights.lum))),
    temperature: Math.max(-50, Math.min(50, tempShift)),
    tint: Math.max(-40, Math.min(40, tintShift)),
    splitToning: {
      shadowHue: Math.round(((wheels.shadows.hue % 360) + 360) % 360),
      shadowSaturation: Math.max(0, Math.min(100, Math.round(wheels.shadows.sat))),
      highlightHue: Math.round(((wheels.highlights.hue % 360) + 360) % 360),
      highlightSaturation: Math.max(0, Math.min(100, Math.round(wheels.highlights.sat))),
      balance: Math.max(-50, Math.min(50, Math.round(wheels.balance))),
    },
  };
}

interface SingleWheelProps {
  label: string;
  point: ColorWheelPoint;
  onChange: (next: ColorWheelPoint) => void;
  onCommit: () => void;
  onReset: () => void;
}

const SingleColorWheel: React.FC<SingleWheelProps> = ({
  label,
  point,
  onChange,
  onCommit,
  onReset,
}) => {
  const wheelRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef(false);

  const updateFromPointer = (clientX: number, clientY: number) => {
    const el = wheelRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const radius = Math.max(1, rect.width / 2 - 4);
    const dx = clientX - cx;
    const dy = clientY - cy;
    const dist = Math.min(radius, Math.hypot(dx, dy));
    const angle = (Math.atan2(dy, dx) * 180) / Math.PI;
    const hue = ((angle + 360) % 360);
    const sat = Math.round((dist / radius) * 100);
    onChange({ ...point, hue: Math.round(hue), sat });
  };

  const rad = (point.hue * Math.PI) / 180;
  const pct = (point.sat / 100) * 44; // keep knob inside rim
  const knobLeft = 50 + Math.cos(rad) * pct;
  const knobTop = 50 + Math.sin(rad) * pct;

  return (
    <div className="flex flex-col items-center gap-1.5 bg-[#0b1623]/70 border border-[#1c334c] rounded-lg p-2">
      <div className="w-full flex items-center justify-between text-[10px]">
        <span className="font-semibold text-slate-200">{label}</span>
        <button
          type="button"
          aria-label={`Reset ${label} wheel`}
          title={`Reset ${label}`}
          onClick={onReset}
          className="text-slate-400 hover:text-sky-300"
        >
          <RotateCcw className="w-3 h-3" />
        </button>
      </div>

      <div
        ref={wheelRef}
        role="group"
        aria-label={`${label} color wheel`}
        onPointerDown={(e) => {
          draggingRef.current = true;
          e.currentTarget.setPointerCapture?.(e.pointerId);
          updateFromPointer(e.clientX, e.clientY);
        }}
        onPointerMove={(e) => {
          if (!draggingRef.current) return;
          updateFromPointer(e.clientX, e.clientY);
        }}
        onPointerUp={() => {
          if (draggingRef.current) {
            draggingRef.current = false;
            onCommit();
          }
        }}
        className="relative w-20 h-20 rounded-full cursor-crosshair border border-[#1c334c] touch-none select-none"
        style={{
          background:
            'radial-gradient(circle, rgba(226,232,240,0.9) 0%, rgba(226,232,240,0.12) 60%, rgba(15,23,42,0) 100%), conic-gradient(from 90deg, #ef4444, #eab308, #22c55e, #06b6d4, #3b82f6, #a855f7, #ef4444)',
        }}
      >
        <span
          className="absolute w-3 h-3 rounded-full border-2 border-white shadow-md pointer-events-none"
          style={{
            left: `${knobLeft}%`,
            top: `${knobTop}%`,
            transform: 'translate(-50%, -50%)',
            backgroundColor: `hsl(${point.hue}, ${point.sat}%, 52%)`,
          }}
        />
      </div>

      <div className="w-full space-y-0.5">
        <div className="flex justify-between text-[9px] font-mono-nums text-slate-400">
          <span>L</span>
          <span>{point.lum > 0 ? `+${point.lum}` : point.lum}</span>
        </div>
        <input
          type="range"
          aria-label={`${label} luminance`}
          min={-30}
          max={30}
          value={point.lum}
          onChange={(e) => onChange({ ...point, lum: Number(e.target.value) })}
          onPointerUp={onCommit}
          className="w-full studio-slider"
        />
      </div>
      <div className="text-[9px] font-mono-nums text-sky-300/90">
        {Math.round(point.hue)}° · {Math.round(point.sat)}%
      </div>
    </div>
  );
};

interface ColorGradingWheelsProps {
  manualAdjustments: Partial<PresetParameters>;
  onUpdate: (patch: Partial<PresetParameters>) => void;
  onCommit: (label: string) => void;
}

export const ColorGradingWheels: React.FC<ColorGradingWheelsProps> = ({
  manualAdjustments,
  onUpdate,
  onCommit,
}) => {
  const [expanded, setExpanded] = useState(false);
  const [wheels, setWheels] = useState<ColorGradingWheelsState>(() => ({
    shadows: {
      hue: manualAdjustments.splitToning?.shadowHue ?? 210,
      sat: manualAdjustments.splitToning?.shadowSaturation ?? 0,
      lum: manualAdjustments.curveShadows ?? 0,
    },
    midtones: {
      hue: 35,
      sat: 0,
      lum: manualAdjustments.curveMidtones ?? 0,
    },
    highlights: {
      hue: manualAdjustments.splitToning?.highlightHue ?? 40,
      sat: manualAdjustments.splitToning?.highlightSaturation ?? 0,
      lum: manualAdjustments.curveHighlights ?? 0,
    },
    balance: manualAdjustments.splitToning?.balance ?? 0,
  }));

  const applyWheels = (next: ColorGradingWheelsState) => {
    setWheels(next);
    const mapped = colorWheelsToAdjustments(next);
    onUpdate({
      curveShadows: mapped.curveShadows,
      curveMidtones: mapped.curveMidtones,
      curveHighlights: mapped.curveHighlights,
      temperature: mapped.temperature,
      tint: mapped.tint,
      splitToning: mapped.splitToning,
    });
  };

  return (
    <div className="pt-2 border-t border-zinc-200 dark:border-zinc-800 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          aria-expanded={expanded}
          className="text-[11px] font-semibold text-sky-400 hover:text-sky-300 flex items-center gap-1.5"
        >
          <span>{expanded ? '▾' : '▸'}</span>
          <span>3-Way Color Wheels</span>
        </button>
        {expanded && (
          <button
            type="button"
            onClick={() => {
              applyWheels(DEFAULT_COLOR_WHEELS);
              onCommit('Reset Color Wheels');
            }}
            className="text-[10px] text-slate-400 hover:text-sky-300"
          >
            Reset All
          </button>
        )}
      </div>

      {expanded && (
        <div className="space-y-2">
          <div className="grid grid-cols-3 gap-1.5">
            <SingleColorWheel
              label="Shadows"
              point={wheels.shadows}
              onChange={(shadows) => applyWheels({ ...wheels, shadows })}
              onCommit={() => onCommit('Shadows Color Wheel')}
              onReset={() => {
                applyWheels({ ...wheels, shadows: { hue: 210, sat: 0, lum: 0 } });
                onCommit('Reset Shadows Wheel');
              }}
            />
            <SingleColorWheel
              label="Midtones"
              point={wheels.midtones}
              onChange={(midtones) => applyWheels({ ...wheels, midtones })}
              onCommit={() => onCommit('Midtones Color Wheel')}
              onReset={() => {
                applyWheels({ ...wheels, midtones: { hue: 35, sat: 0, lum: 0 } });
                onCommit('Reset Midtones Wheel');
              }}
            />
            <SingleColorWheel
              label="Highlights"
              point={wheels.highlights}
              onChange={(highlights) => applyWheels({ ...wheels, highlights })}
              onCommit={() => onCommit('Highlights Color Wheel')}
              onReset={() => {
                applyWheels({ ...wheels, highlights: { hue: 40, sat: 0, lum: 0 } });
                onCommit('Reset Highlights Wheel');
              }}
            />
          </div>

          <div className="space-y-1 px-1">
            <div className="flex justify-between text-[10px] text-slate-400">
              <span>Shadow ↔ Highlight Balance</span>
              <span className="font-mono-nums">
                {wheels.balance > 0 ? `+${wheels.balance}` : wheels.balance}
              </span>
            </div>
            <input
              type="range"
              aria-label="Color wheel balance"
              min={-50}
              max={50}
              value={wheels.balance}
              onChange={(e) => applyWheels({ ...wheels, balance: Number(e.target.value) })}
              onPointerUp={() => onCommit('Color Wheel Balance')}
              className="w-full studio-slider"
            />
          </div>
        </div>
      )}
    </div>
  );
};
