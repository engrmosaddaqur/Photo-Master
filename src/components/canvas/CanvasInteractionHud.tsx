import React from 'react';
import { formatHudAngle, formatHudDelta, formatHudPixels } from './canvasColorUtils';

export interface CanvasInteractionHudProps {
  visible: boolean;
  label: string;
  zoomPercent?: number;
  widthPx?: number;
  heightPx?: number;
  xPx?: number;
  yPx?: number;
  deltaX?: number;
  deltaY?: number;
  angleDeg?: number;
  scalePercent?: number;
  positionClass?: string;
}

/**
 * Compact, high-contrast on-canvas heads-up readout shown during active
 * zoom, pan, rotate, crop, selection, brush, vertex, and transform interactions.
 */
export const CanvasInteractionHud: React.FC<CanvasInteractionHudProps> = ({
  visible,
  label,
  zoomPercent,
  widthPx,
  heightPx,
  xPx,
  yPx,
  deltaX,
  deltaY,
  angleDeg,
  scalePercent,
  positionClass = 'top-3 left-3',
}) => {
  if (!visible) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="canvas-interaction-hud"
      className={`pointer-events-none absolute z-40 ${positionClass} flex items-center gap-2 rounded-md border border-sky-400/35 bg-zinc-950/90 px-2.5 py-1 text-[10px] font-medium text-zinc-100 shadow-lg backdrop-blur-sm`}
    >
      <span className="font-semibold text-sky-400">{label}</span>
      {typeof zoomPercent === 'number' && (
        <span className="font-mono tabular-nums text-zinc-200">{Math.round(zoomPercent)}%</span>
      )}
      {typeof widthPx === 'number' && typeof heightPx === 'number' && (
        <span className="font-mono tabular-nums text-zinc-200">
          {formatHudPixels(widthPx)} × {formatHudPixels(heightPx)}
        </span>
      )}
      {typeof xPx === 'number' && typeof yPx === 'number' && (
        <span className="font-mono tabular-nums text-zinc-300">
          X {Math.round(xPx)} · Y {Math.round(yPx)}
        </span>
      )}
      {typeof scalePercent === 'number' && (
        <span className="font-mono tabular-nums text-emerald-300">
          {Math.round(scalePercent)}%
        </span>
      )}
      {typeof deltaX === 'number' && typeof deltaY === 'number' && (
        <span className="font-mono tabular-nums text-zinc-300">
          {formatHudDelta(deltaX, deltaY)}
        </span>
      )}
      {typeof angleDeg === 'number' && (
        <span className="font-mono tabular-nums text-zinc-300">{formatHudAngle(angleDeg)}</span>
      )}
    </div>
  );
};
