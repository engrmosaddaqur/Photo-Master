import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { DocumentUnit } from '../../types/editor';
import {
  computeRulerTicks,
  formatRulerCoord,
  RULER_UNIT_CYCLE,
  RULER_UNIT_LABELS,
  RulerOrigin,
  snapNormToRulerTick,
} from '../../services/rulerEngine';
import { DEFAULT_DOCUMENT_DPI } from '../../services/documentUnits';

export const RULER_THICKNESS = 20;

export interface CanvasMetrics {
  /** Viewport inner width/height in screen pixels */
  viewportW: number;
  viewportH: number;
  /** Left/Top/Width/Height of the document canvas relative to the viewport top-left */
  canvasLeft: number;
  canvasTop: number;
  canvasWidth: number;
  canvasHeight: number;
}

export interface CanvasRulersProps {
  metrics: CanvasMetrics;
  docWidth: number;
  docHeight: number;
  dpi?: number;
  unit: DocumentUnit;
  origin: RulerOrigin;
  cursorScreen: { x: number; y: number } | null;
  guidesVisible: boolean;
  guidesLocked: boolean;
  onCycleUnit: () => void;
  onSelectUnit: (unit: DocumentUnit) => void;
  onOriginChange: (origin: RulerOrigin) => void;
  onResetOrigin: () => void;
  onAddGuide: (axis: 'h' | 'v', positionNorm: number) => void;
  onOpenNewGuideModal: (axis: 'h' | 'v', norm: number) => void;
  onToggleGuidesVisible: () => void;
  onToggleGuidesLocked: () => void;
  onClearGuides: () => void;
  onHideRulers: () => void;
}

interface RulerMenuState {
  x: number;
  y: number;
  axis: 'h' | 'v';
  norm: number;
}

interface DragGuideState {
  axis: 'h' | 'v';
  norm: number;
  screenX: number;
  screenY: number;
  moved: boolean;
}

interface DragOriginState {
  normX: number;
  normY: number;
  screenX: number;
  screenY: number;
  moved: boolean;
}

const RULER_BG = '#3c3c3c';
const RULER_CORNER_BG = '#323232';
const RULER_BORDER = '#242424';
const RULER_TICK_MAJOR = '#b8b8b8';
const RULER_TICK_MID = '#8c8c8c';
const RULER_TICK_MINOR = '#6b6b6b';
const RULER_LABEL_COLOR = '#cfcfcf';
const RULER_ORIGIN_ACCENT = '#4a9eff';

function drawHorizontalRuler(
  canvas: HTMLCanvasElement,
  width: number,
  height: number,
  ticks: ReturnType<typeof computeRulerTicks>['ticks'],
  originScreenX: number,
  canvasLeftInRuler: number,
  canvasWidth: number,
  cursorXInRuler: number | null
) {
  const ctx = canvas.getContext?.('2d');
  if (!ctx) return;
  const dpr = Math.max(1, window.devicePixelRatio || 1);
  const targetW = Math.max(1, Math.round(width * dpr));
  const targetH = Math.max(1, Math.round(height * dpr));
  if (canvas.width !== targetW || canvas.height !== targetH) {
    canvas.width = targetW;
    canvas.height = targetH;
  }

  ctx.save();
  ctx.scale(dpr, dpr);

  // Outer inactive background
  ctx.fillStyle = '#333333';
  ctx.fillRect(0, 0, width, height);

  // Active document span highlight
  const spanStart = Math.max(0, canvasLeftInRuler);
  const spanEnd = Math.min(width, canvasLeftInRuler + canvasWidth);
  if (spanEnd > spanStart) {
    ctx.fillStyle = RULER_BG;
    ctx.fillRect(spanStart, 0, spanEnd - spanStart, height);
  }

  // Subtle origin line
  if (originScreenX >= 0 && originScreenX <= width) {
    ctx.fillStyle = 'rgba(74, 158, 255, 0.35)';
    ctx.fillRect(Math.round(originScreenX), 0, 1, height);
  }

  // Ticks & labels
  ctx.font = '9px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';

  for (const t of ticks) {
    const x = Math.round(t.screenPos) + 0.5;
    if (x < -1 || x > width + 1) continue;
    ctx.beginPath();
    if (t.level === 'major') {
      ctx.strokeStyle = RULER_TICK_MAJOR;
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
      ctx.stroke();
      if (t.label !== undefined) {
        ctx.fillStyle = Math.abs(t.value) < 1e-6 ? RULER_ORIGIN_ACCENT : RULER_LABEL_COLOR;
        ctx.fillText(t.label, Math.round(t.screenPos) + 3, 2);
      }
    } else if (t.level === 'mid') {
      ctx.strokeStyle = RULER_TICK_MID;
      ctx.moveTo(x, height - 9);
      ctx.lineTo(x, height);
      ctx.stroke();
    } else {
      ctx.strokeStyle = RULER_TICK_MINOR;
      ctx.moveTo(x, height - 5);
      ctx.lineTo(x, height);
      ctx.stroke();
    }
  }

  // Live cursor tracking hairline
  if (cursorXInRuler !== null && cursorXInRuler >= 0 && cursorXInRuler <= width) {
    const cx = Math.round(cursorXInRuler) + 0.5;
    ctx.strokeStyle = RULER_ORIGIN_ACCENT;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(cx, 0);
    ctx.lineTo(cx, height);
    ctx.stroke();
  }

  // Bottom border
  ctx.fillStyle = RULER_BORDER;
  ctx.fillRect(0, height - 1, width, 1);

  ctx.restore();
}

function drawVerticalRuler(
  canvas: HTMLCanvasElement,
  width: number,
  height: number,
  ticks: ReturnType<typeof computeRulerTicks>['ticks'],
  originScreenY: number,
  canvasTopInRuler: number,
  canvasHeight: number,
  cursorYInRuler: number | null
) {
  const ctx = canvas.getContext?.('2d');
  if (!ctx) return;
  const dpr = Math.max(1, window.devicePixelRatio || 1);
  const targetW = Math.max(1, Math.round(width * dpr));
  const targetH = Math.max(1, Math.round(height * dpr));
  if (canvas.width !== targetW || canvas.height !== targetH) {
    canvas.width = targetW;
    canvas.height = targetH;
  }

  ctx.save();
  ctx.scale(dpr, dpr);

  // Outer inactive background
  ctx.fillStyle = '#333333';
  ctx.fillRect(0, 0, width, height);

  // Active document span highlight
  const spanStart = Math.max(0, canvasTopInRuler);
  const spanEnd = Math.min(height, canvasTopInRuler + canvasHeight);
  if (spanEnd > spanStart) {
    ctx.fillStyle = RULER_BG;
    ctx.fillRect(0, spanStart, width, spanEnd - spanStart);
  }

  // Subtle origin line
  if (originScreenY >= 0 && originScreenY <= height) {
    ctx.fillStyle = 'rgba(74, 158, 255, 0.35)';
    ctx.fillRect(0, Math.round(originScreenY), width, 1);
  }

  // Ticks & rotated labels
  ctx.font = '9px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';

  for (const t of ticks) {
    const y = Math.round(t.screenPos) + 0.5;
    if (y < -1 || y > height + 1) continue;
    ctx.beginPath();
    if (t.level === 'major') {
      ctx.strokeStyle = RULER_TICK_MAJOR;
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
      if (t.label !== undefined) {
        ctx.save();
        ctx.translate(2, Math.round(t.screenPos) + 3);
        ctx.rotate(Math.PI / 2);
        ctx.fillStyle = Math.abs(t.value) < 1e-6 ? RULER_ORIGIN_ACCENT : RULER_LABEL_COLOR;
        ctx.fillText(t.label, 0, -10);
        ctx.restore();
      }
    } else if (t.level === 'mid') {
      ctx.strokeStyle = RULER_TICK_MID;
      ctx.moveTo(width - 9, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    } else {
      ctx.strokeStyle = RULER_TICK_MINOR;
      ctx.moveTo(width - 5, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    }
  }

  // Live cursor tracking hairline
  if (cursorYInRuler !== null && cursorYInRuler >= 0 && cursorYInRuler <= height) {
    const cy = Math.round(cursorYInRuler) + 0.5;
    ctx.strokeStyle = RULER_ORIGIN_ACCENT;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, cy);
    ctx.lineTo(width, cy);
    ctx.stroke();
  }

  // Right border
  ctx.fillStyle = RULER_BORDER;
  ctx.fillRect(width - 1, 0, 1, height);

  ctx.restore();
}

export const CanvasRulers: React.FC<CanvasRulersProps> = ({
  metrics,
  docWidth,
  docHeight,
  dpi = DEFAULT_DOCUMENT_DPI,
  unit,
  origin,
  cursorScreen,
  guidesVisible,
  guidesLocked,
  onCycleUnit,
  onSelectUnit,
  onOriginChange,
  onResetOrigin,
  onAddGuide,
  onOpenNewGuideModal,
  onToggleGuidesVisible,
  onToggleGuidesLocked,
  onClearGuides,
  onHideRulers,
}) => {
  const hCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const vCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [menu, setMenu] = useState<RulerMenuState | null>(null);
  const [dragGuide, setDragGuide] = useState<DragGuideState | null>(null);
  const [dragOrigin, setDragOrigin] = useState<DragOriginState | null>(null);
  const suppressClickRef = useRef(false);

  const hTrackW = Math.max(0, metrics.viewportW - RULER_THICKNESS);
  const vTrackH = Math.max(0, metrics.viewportH - RULER_THICKNESS);
  const canvasLeftInRuler = metrics.canvasLeft - RULER_THICKNESS;
  const canvasTopInRuler = metrics.canvasTop - RULER_THICKNESS;

  const hResult = useMemo(
    () =>
      computeRulerTicks({
        rulerLengthPx: hTrackW,
        canvasStartScreenPx: canvasLeftInRuler,
        canvasLengthScreenPx: metrics.canvasWidth,
        docLengthPx: docWidth,
        originNorm: origin.x,
        unit,
        dpi,
      }),
    [hTrackW, canvasLeftInRuler, metrics.canvasWidth, docWidth, origin.x, unit, dpi]
  );

  const vResult = useMemo(
    () =>
      computeRulerTicks({
        rulerLengthPx: vTrackH,
        canvasStartScreenPx: canvasTopInRuler,
        canvasLengthScreenPx: metrics.canvasHeight,
        docLengthPx: docHeight,
        originNorm: origin.y,
        unit,
        dpi,
      }),
    [vTrackH, canvasTopInRuler, metrics.canvasHeight, docHeight, origin.y, unit, dpi]
  );

  const originScreenX = canvasLeftInRuler + origin.x * metrics.canvasWidth;
  const originScreenY = canvasTopInRuler + origin.y * metrics.canvasHeight;
  const cursorXInRuler = cursorScreen ? cursorScreen.x - RULER_THICKNESS : null;
  const cursorYInRuler = cursorScreen ? cursorScreen.y - RULER_THICKNESS : null;

  useEffect(() => {
    if (hCanvasRef.current && hTrackW > 0) {
      drawHorizontalRuler(
        hCanvasRef.current,
        hTrackW,
        RULER_THICKNESS,
        hResult.ticks,
        originScreenX,
        canvasLeftInRuler,
        metrics.canvasWidth,
        cursorXInRuler
      );
    }
  }, [hTrackW, hResult.ticks, originScreenX, canvasLeftInRuler, metrics.canvasWidth, cursorXInRuler]);

  useEffect(() => {
    if (vCanvasRef.current && vTrackH > 0) {
      drawVerticalRuler(
        vCanvasRef.current,
        RULER_THICKNESS,
        vTrackH,
        vResult.ticks,
        originScreenY,
        canvasTopInRuler,
        metrics.canvasHeight,
        cursorYInRuler
      );
    }
  }, [vTrackH, vResult.ticks, originScreenY, canvasTopInRuler, metrics.canvasHeight, cursorYInRuler]);

  // Dismiss ruler context menu on outside click or Escape
  useEffect(() => {
    if (!menu) return;
    const onDown = () => setMenu(null);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenu(null);
    };
    window.addEventListener('pointerdown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [menu]);

  const startGuideDrag = useCallback(
    (axis: 'h' | 'v', e: React.PointerEvent<HTMLElement>) => {
      if (e.button !== 0) return;
      e.stopPropagation();
      const parentRect = e.currentTarget.parentElement?.getBoundingClientRect();
      if (!parentRect) return;
      const startX = e.clientX;
      const startY = e.clientY;
      let moved = false;

      const computeNorm = (clientX: number, clientY: number, shift: boolean) => {
        const vx = clientX - parentRect.left;
        const vy = clientY - parentRect.top;
        if (axis === 'h') {
          let norm = (vy - metrics.canvasTop) / Math.max(1, metrics.canvasHeight);
          if (shift) {
            norm = snapNormToRulerTick(
              norm,
              docHeight,
              metrics.canvasHeight / Math.max(1, docHeight),
              origin.y,
              unit,
              dpi
            );
          }
          return { norm, sx: vx, sy: vy };
        }
        let norm = (vx - metrics.canvasLeft) / Math.max(1, metrics.canvasWidth);
        if (shift) {
          norm = snapNormToRulerTick(
            norm,
            docWidth,
            metrics.canvasWidth / Math.max(1, docWidth),
            origin.x,
            unit,
            dpi
          );
        }
        return { norm, sx: vx, sy: vy };
      };

      const onMove = (me: PointerEvent) => {
        const dist = axis === 'h' ? me.clientY - startY : me.clientX - startX;
        if (Math.abs(dist) > 4) moved = true;
        if (!moved) return;
        const { norm, sx, sy } = computeNorm(me.clientX, me.clientY, me.shiftKey);
        setDragGuide({ axis, norm, screenX: sx, screenY: sy, moved: true });
      };

      const onUp = (ue: PointerEvent) => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        if (moved) {
          suppressClickRef.current = true;
          const { norm } = computeNorm(ue.clientX, ue.clientY, ue.shiftKey);
          if (norm > 0 && norm < 1) {
            onAddGuide(axis, norm);
          }
        }
        setDragGuide(null);
      };

      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
    },
    [metrics, docWidth, docHeight, origin, unit, dpi, onAddGuide]
  );

  const startOriginDrag = useCallback(
    (e: React.PointerEvent<HTMLButtonElement>) => {
      if (e.button !== 0) return;
      e.stopPropagation();
      const parentRect = e.currentTarget.parentElement?.getBoundingClientRect();
      if (!parentRect) return;
      const startX = e.clientX;
      const startY = e.clientY;
      let moved = false;

      const onMove = (me: PointerEvent) => {
        if (Math.hypot(me.clientX - startX, me.clientY - startY) > 5) {
          moved = true;
        }
        if (!moved) return;
        const vx = me.clientX - parentRect.left;
        const vy = me.clientY - parentRect.top;
        const normX = Math.max(0, Math.min(1, (vx - metrics.canvasLeft) / Math.max(1, metrics.canvasWidth)));
        const normY = Math.max(0, Math.min(1, (vy - metrics.canvasTop) / Math.max(1, metrics.canvasHeight)));
        setDragOrigin({ normX, normY, screenX: vx, screenY: vy, moved: true });
      };

      const onUp = (ue: PointerEvent) => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        if (moved) {
          suppressClickRef.current = true;
          const vx = ue.clientX - parentRect.left;
          const vy = ue.clientY - parentRect.top;
          const normX = Math.max(0, Math.min(1, (vx - metrics.canvasLeft) / Math.max(1, metrics.canvasWidth)));
          const normY = Math.max(0, Math.min(1, (vy - metrics.canvasTop) / Math.max(1, metrics.canvasHeight)));
          onOriginChange({ x: normX, y: normY });
        }
        setDragOrigin(null);
      };

      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
    },
    [metrics, onOriginChange]
  );

  const openMenu = (axis: 'h' | 'v', e: React.MouseEvent<HTMLElement>) => {
    e.preventDefault();
    e.stopPropagation();
    const parentRect = e.currentTarget.parentElement?.getBoundingClientRect();
    let norm = 0.5;
    if (parentRect) {
      if (axis === 'h') {
        norm = Math.max(
          0.01,
          Math.min(0.99, (e.clientX - parentRect.left - metrics.canvasLeft) / Math.max(1, metrics.canvasWidth))
        );
      } else {
        norm = Math.max(
          0.01,
          Math.min(0.99, (e.clientY - parentRect.top - metrics.canvasTop) / Math.max(1, metrics.canvasHeight))
        );
      }
    }
    setMenu({ x: e.clientX, y: e.clientY, axis, norm });
  };

  const hasCustomOrigin = Math.abs(origin.x) > 0.001 || Math.abs(origin.y) > 0.001;

  // Fallback labels for headless/jsdom environments where Canvas 2D is unavailable
  const sampleHLabels = useMemo(() => {
    return hResult.ticks.filter((t) => t.level === 'major' && t.label !== undefined);
  }, [hResult.ticks]);

  return (
    <>
      {/* Top-Left Corner: Click to cycle unit, Double-click to reset origin, Drag to set Zero Origin */}
      <button
        type="button"
        aria-label="Cycle Document Measurement Unit"
        title={`Unit: ${unit.toUpperCase()} · Click to cycle · Drag onto canvas to move origin · Double-click to reset origin`}
        onPointerDown={startOriginDrag}
        onClick={(e) => {
          e.stopPropagation();
          if (suppressClickRef.current) {
            suppressClickRef.current = false;
            return;
          }
          onCycleUnit();
        }}
        onDoubleClick={(e) => {
          e.stopPropagation();
          onResetOrigin();
        }}
        onContextMenu={(e) => openMenu('h', e)}
        style={{
          width: RULER_THICKNESS,
          height: RULER_THICKNESS,
          backgroundColor: RULER_CORNER_BG,
          borderColor: RULER_BORDER,
        }}
        className={`absolute top-0 left-0 z-30 border-r border-b text-[8px] font-mono-nums font-bold flex items-center justify-center hover:bg-[#4a4a4a] cursor-crosshair transition-colors ${
          hasCustomOrigin ? 'text-[#4a9eff]' : 'text-[#cfcfcf]'
        }`}
      >
        {unit}
      </button>

      {/* Horizontal Ruler (drag down to pull horizontal guide, click to add vertical guide) */}
      <button
        type="button"
        aria-label="Horizontal Canvas Ruler"
        title="Drag down to pull horizontal guide · Click to place vertical guide · Right-click for units"
        onPointerDown={(e) => startGuideDrag('h', e)}
        onClick={(e) => {
          e.stopPropagation();
          if (suppressClickRef.current) {
            suppressClickRef.current = false;
            return;
          }
          const parentRect = e.currentTarget.parentElement?.getBoundingClientRect();
          if (parentRect && e.clientX > 0 && metrics.canvasWidth > 0) {
            const norm = (e.clientX - parentRect.left - metrics.canvasLeft) / metrics.canvasWidth;
            onAddGuide('v', Math.max(0.01, Math.min(0.99, Number.isFinite(norm) ? norm : 0.5)));
          } else {
            onAddGuide('v', 0.5);
          }
        }}
        onContextMenu={(e) => openMenu('h', e)}
        style={{
          left: RULER_THICKNESS,
          height: RULER_THICKNESS,
          backgroundColor: RULER_BG,
          borderColor: RULER_BORDER,
        }}
        className="absolute top-0 right-0 z-20 p-0 border-0 border-b overflow-hidden cursor-ns-resize select-none"
      >
        <canvas
          ref={hCanvasRef}
          aria-hidden="true"
          style={{ width: '100%', height: '100%', display: 'block' }}
        />
        <span className="sr-only">
          {sampleHLabels.slice(0, 5).map((l) => l.label).join(', ')}
        </span>
      </button>

      {/* Vertical Ruler (drag right to pull vertical guide, click to add horizontal guide) */}
      <button
        type="button"
        aria-label="Vertical Canvas Ruler"
        title="Drag right to pull vertical guide · Click to place horizontal guide · Right-click for units"
        onPointerDown={(e) => startGuideDrag('v', e)}
        onClick={(e) => {
          e.stopPropagation();
          if (suppressClickRef.current) {
            suppressClickRef.current = false;
            return;
          }
          const parentRect = e.currentTarget.parentElement?.getBoundingClientRect();
          if (parentRect && e.clientY > 0 && metrics.canvasHeight > 0) {
            const norm = (e.clientY - parentRect.top - metrics.canvasTop) / metrics.canvasHeight;
            onAddGuide('h', Math.max(0.01, Math.min(0.99, Number.isFinite(norm) ? norm : 0.5)));
          } else {
            onAddGuide('h', 0.5);
          }
        }}
        onContextMenu={(e) => openMenu('v', e)}
        style={{
          top: RULER_THICKNESS,
          width: RULER_THICKNESS,
          backgroundColor: RULER_BG,
          borderColor: RULER_BORDER,
        }}
        className="absolute left-0 bottom-0 z-20 p-0 border-0 border-r overflow-hidden cursor-ew-resize select-none"
      >
        <canvas
          ref={vCanvasRef}
          aria-hidden="true"
          style={{ width: '100%', height: '100%', display: 'block' }}
        />
      </button>

      {/* Live Preview Guide while dragging from a ruler */}
      {dragGuide && dragGuide.moved && (
        <div
          data-testid="ruler-drag-guide-preview"
          className="pointer-events-none absolute inset-0 z-40"
        >
          {dragGuide.axis === 'h' ? (
            <>
              <div
                style={{ top: dragGuide.screenY, left: 0, right: 0, height: 1 }}
                className="absolute bg-cyan-400 shadow-[0_0_6px_rgba(34,211,238,0.85)]"
              />
              <span
                style={{ top: dragGuide.screenY + 6, left: RULER_THICKNESS + 10 }}
                className="absolute px-1.5 py-0.5 rounded-xs bg-[#1e1e1e]/95 border border-cyan-500/70 text-[10px] font-mono-nums text-cyan-300 shadow"
              >
                Y: {formatRulerCoord((dragGuide.norm - origin.y) * docHeight, unit, dpi)}
                {dragGuide.norm <= 0 || dragGuide.norm >= 1 ? ' (outside)' : ''}
              </span>
            </>
          ) : (
            <>
              <div
                style={{ left: dragGuide.screenX, top: 0, bottom: 0, width: 1 }}
                className="absolute bg-cyan-400 shadow-[0_0_6px_rgba(34,211,238,0.85)]"
              />
              <span
                style={{ left: dragGuide.screenX + 6, top: RULER_THICKNESS + 10 }}
                className="absolute px-1.5 py-0.5 rounded-xs bg-[#1e1e1e]/95 border border-cyan-500/70 text-[10px] font-mono-nums text-cyan-300 shadow whitespace-nowrap"
              >
                X: {formatRulerCoord((dragGuide.norm - origin.x) * docWidth, unit, dpi)}
                {dragGuide.norm <= 0 || dragGuide.norm >= 1 ? ' (outside)' : ''}
              </span>
            </>
          )}
        </div>
      )}

      {/* Live Origin Zero-Point Crosshair while dragging from top-left corner */}
      {dragOrigin && dragOrigin.moved && (
        <div
          data-testid="ruler-origin-drag-preview"
          className="pointer-events-none absolute inset-0 z-40"
        >
          <div
            style={{ top: dragOrigin.screenY, left: 0, right: 0, height: 1 }}
            className="absolute border-t border-dashed border-[#4a9eff]"
          />
          <div
            style={{ left: dragOrigin.screenX, top: 0, bottom: 0, width: 1 }}
            className="absolute border-l border-dashed border-[#4a9eff]"
          />
          <span
            style={{ left: dragOrigin.screenX + 8, top: dragOrigin.screenY + 8 }}
            className="absolute px-1.5 py-0.5 rounded-xs bg-[#1e1e1e]/95 border border-[#4a9eff]/80 text-[10px] font-mono-nums text-[#8ec5ff] shadow whitespace-nowrap"
          >
            Origin: {formatRulerCoord(dragOrigin.normX * docWidth, unit, dpi)},{' '}
            {formatRulerCoord(dragOrigin.normY * docHeight, unit, dpi)}
          </span>
        </div>
      )}

      {/* Right-click Ruler Context Menu */}
      {menu && (
        <div
          role="menu"
          aria-label="Ruler Context Menu"
          onPointerDown={(e) => e.stopPropagation()}
          style={{
            left: Math.min(window.innerWidth - 200, Math.max(4, menu.x)),
            top: Math.min(window.innerHeight - 280, Math.max(4, menu.y)),
          }}
          className="ps-menu fixed z-50 w-48 rounded-xs py-1 text-[11px]"
        >
          {RULER_UNIT_CYCLE.map((u) => (
            <button
              key={u}
              type="button"
              role="menuitem"
              onClick={() => {
                onSelectUnit(u);
                setMenu(null);
              }}
              className="w-full px-3 py-1 text-left flex items-center justify-between"
            >
              <span>{RULER_UNIT_LABELS[u]}</span>
              <span className="text-[10px]">{unit === u ? '✓' : ''}</span>
            </button>
          ))}
          <div className="my-1 border-t border-[#505050]" />
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              onOpenNewGuideModal(menu.axis, menu.norm);
              setMenu(null);
            }}
            className="w-full px-3 py-1 text-left"
          >
            New Guide...
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              onResetOrigin();
              setMenu(null);
            }}
            className="w-full px-3 py-1 text-left flex items-center justify-between"
          >
            <span>Reset Ruler Origin</span>
            {hasCustomOrigin && <span className="text-[9px] text-[#8ec5ff]">0,0</span>}
          </button>
          <div className="my-1 border-t border-[#505050]" />
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              onToggleGuidesVisible();
              setMenu(null);
            }}
            className="w-full px-3 py-1 text-left flex items-center justify-between"
          >
            <span>Show Guides</span>
            <span className="text-[10px]">{guidesVisible ? '✓' : ''}</span>
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              onToggleGuidesLocked();
              setMenu(null);
            }}
            className="w-full px-3 py-1 text-left flex items-center justify-between"
          >
            <span>Lock Guides</span>
            <span className="text-[10px]">{guidesLocked ? '✓' : ''}</span>
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              onClearGuides();
              setMenu(null);
            }}
            className="w-full px-3 py-1 text-left"
          >
            Clear All Guides
          </button>
          <div className="my-1 border-t border-[#505050]" />
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              onHideRulers();
              setMenu(null);
            }}
            className="w-full px-3 py-1 text-left flex items-center justify-between"
          >
            <span>Hide Rulers</span>
            <span className="text-[10px] opacity-60">Ctrl+R</span>
          </button>
        </div>
      )}
    </>
  );
};
