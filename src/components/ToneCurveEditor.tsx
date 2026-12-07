import React, { useMemo, useRef, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { ToneCurveParams, ToneCurvePoint } from '../types/editor';
import { DEFAULT_TONE_CURVE, evaluateToneCurveLut } from '../preset-engine/engine';

type CurveChannel = keyof ToneCurveParams;

const CHANNEL_META: Array<{ key: CurveChannel; label: string; stroke: string; badge: string }> = [
  { key: 'rgb', label: 'RGB', stroke: '#f59e0b', badge: 'text-amber-500' },
  { key: 'r', label: 'Red', stroke: '#ef4444', badge: 'text-rose-500' },
  { key: 'g', label: 'Green', stroke: '#22c55e', badge: 'text-emerald-500' },
  { key: 'b', label: 'Blue', stroke: '#3b82f6', badge: 'text-sky-500' },
];

interface ToneCurveEditorProps {
  value: ToneCurveParams;
  onChange: (next: ToneCurveParams) => void;
  onDragStart?: () => void;
  onCommit?: (label: string) => void;
}

export const ToneCurveEditor: React.FC<ToneCurveEditorProps> = ({
  value,
  onChange,
  onDragStart,
  onCommit,
}) => {
  const [channel, setChannel] = useState<CurveChannel>('rgb');
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);

  const activePoints: ToneCurvePoint[] = useMemo(() => {
    const raw = value[channel]?.length >= 2 ? value[channel] : DEFAULT_TONE_CURVE[channel];
    return [...raw].sort((a, b) => a.x - b.x);
  }, [channel, value]);

  const pathD = useMemo(() => {
    const lut = evaluateToneCurveLut(activePoints);
    const cmds: string[] = [];
    for (let i = 0; i <= 64; i++) {
      const idx = Math.min(255, Math.round((i / 64) * 255));
      const sx = (idx / 255) * 200;
      const sy = 200 - (lut[idx] / 255) * 200;
      cmds.push(`${i === 0 ? 'M' : 'L'}${sx.toFixed(1)},${sy.toFixed(1)}`);
    }
    return cmds.join(' ');
  }, [activePoints]);

  const channelMeta = CHANNEL_META.find((c) => c.key === channel)!;

  const clientToNormalized = (clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return { nx: 0.5, ny: 0.5 };
    const rect = svg.getBoundingClientRect();
    const nx = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
    const ny = Math.max(0, Math.min(1, 1 - (clientY - rect.top) / Math.max(1, rect.height)));
    return { nx, ny };
  };

  const updateChannelPoints = (pts: ToneCurvePoint[]) => {
    onChange({
      ...value,
      [channel]: pts,
    });
  };

  const handleSvgPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    e.preventDefault();
    const { nx, ny } = clientToNormalized(e.clientX, e.clientY);

    // Check if near an existing point (within 10 SVG units)
    let hitIdx = -1;
    let bestDist = 0.065;
    activePoints.forEach((pt, i) => {
      const d = Math.hypot(pt.x - nx, pt.y - ny);
      if (d < bestDist) {
        bestDist = d;
        hitIdx = i;
      }
    });

    onDragStart?.();
    e.currentTarget.setPointerCapture?.(e.pointerId);

    if (hitIdx >= 0) {
      setDragIdx(hitIdx);
      return;
    }

    // Insert new control point
    const clampedX = Math.max(0.02, Math.min(0.98, nx));
    const inserted = [...activePoints, { x: clampedX, y: ny }].sort((a, b) => a.x - b.x);
    const nextIdx = inserted.findIndex((p) => p.x === clampedX && p.y === ny);
    updateChannelPoints(inserted);
    setDragIdx(Math.max(0, nextIdx));
  };

  const handleSvgPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (dragIdx === null) return;
    const { nx, ny } = clientToNormalized(e.clientX, e.clientY);
    const next = activePoints.map((pt, i) => ({ ...pt }));
    if (dragIdx === 0) {
      next[0].x = Math.max(0, Math.min(next[1].x - 0.02, nx));
      next[0].y = ny;
    } else if (dragIdx === next.length - 1) {
      next[dragIdx].x = Math.min(1, Math.max(next[dragIdx - 1].x + 0.02, nx));
      next[dragIdx].y = ny;
    } else {
      const minX = next[dragIdx - 1].x + 0.02;
      const maxX = next[dragIdx + 1].x - 0.02;
      next[dragIdx].x = Math.max(minX, Math.min(maxX, nx));
      next[dragIdx].y = ny;
    }
    updateChannelPoints(next);
  };

  const finishDrag = () => {
    if (dragIdx !== null) {
      setDragIdx(null);
      onCommit?.(`Adjust ${channelMeta.label} Tone Curve`);
    }
  };

  const handleRemovePoint = (idx: number) => {
    if (idx <= 0 || idx >= activePoints.length - 1) return;
    const next = activePoints.filter((_, i) => i !== idx);
    updateChannelPoints(next);
    onCommit?.(`Remove ${channelMeta.label} Curve Point`);
  };

  const handleResetChannel = () => {
    updateChannelPoints(structuredClone(DEFAULT_TONE_CURVE[channel]));
    onCommit?.(`Reset ${channelMeta.label} Curve`);
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-1">
        <div className="flex items-center gap-1">
          {CHANNEL_META.map((c) => (
            <button
              key={c.key}
              type="button"
              onClick={() => setChannel(c.key)}
              className={`px-2 py-0.5 rounded text-[10px] font-semibold transition-colors ${
                channel === c.key
                  ? `bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-950`
                  : `bg-zinc-200/80 dark:bg-zinc-800 ${c.badge} hover:opacity-80`
              }`}
            >
              {c.label}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={handleResetChannel}
          title={`Reset ${channelMeta.label} curve`}
          className="text-[10px] text-zinc-500 hover:text-amber-500 flex items-center gap-1"
        >
          <RotateCcw className="w-2.5 h-2.5" /> Reset
        </button>
      </div>

      <div className="relative rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-950/90 p-1.5">
        <svg
          ref={svgRef}
          viewBox="0 0 200 200"
          role="img"
          aria-label={`${channelMeta.label} Tone Curve`}
          onPointerDown={handleSvgPointerDown}
          onPointerMove={handleSvgPointerMove}
          onPointerUp={finishDrag}
          onPointerCancel={finishDrag}
          className="w-full h-36 touch-none select-none cursor-crosshair block"
        >
          {/* 4x4 Grid */}
          {[50, 100, 150].map((pos) => (
            <React.Fragment key={pos}>
              <line x1={pos} y1={0} x2={pos} y2={200} stroke="#27272a" strokeWidth="1" />
              <line x1={0} y1={pos} x2={200} y2={pos} stroke="#27272a" strokeWidth="1" />
            </React.Fragment>
          ))}
          {/* Reference Diagonal */}
          <line x1={0} y1={200} x2={200} y2={0} stroke="#3f3f46" strokeWidth="1" strokeDasharray="3 3" />

          {/* Monotone Spline Path */}
          <path d={pathD} fill="none" stroke={channelMeta.stroke} strokeWidth="2.25" strokeLinecap="round" />

          {/* Control Points */}
          {activePoints.map((pt, idx) => (
            <circle
              key={`${idx}-${pt.x.toFixed(3)}`}
              cx={pt.x * 200}
              cy={200 - pt.y * 200}
              r={dragIdx === idx ? 5.5 : 4.2}
              fill={dragIdx === idx ? '#ffffff' : channelMeta.stroke}
              stroke="#09090b"
              strokeWidth="1.5"
              onDoubleClick={(e) => {
                e.stopPropagation();
                handleRemovePoint(idx);
              }}
            />
          ))}
        </svg>
        <div className="mt-1 flex items-center justify-between text-[9px] text-zinc-400 px-0.5">
          <span>Click curve to add point · Drag to shape</span>
          <span>Double-click point to remove</span>
        </div>
      </div>
    </div>
  );
};
