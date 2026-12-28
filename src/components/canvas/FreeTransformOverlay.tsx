import React, { useEffect, useRef, useState } from 'react';
import { LayerItem } from '../../types/editor';

export type TransformHandleKind =
  | 'nw'
  | 'n'
  | 'ne'
  | 'e'
  | 'se'
  | 's'
  | 'sw'
  | 'w'
  | 'move'
  | 'rotate';

export interface FreeTransformOverlayProps {
  layer: LayerItem;
  docWidth: number;
  docHeight: number;
  onUpdate: (patch: Partial<LayerItem>, commitHistory: boolean) => void;
  onCommit: () => void;
  onCancel: (original: { x: number; y: number; width: number; height: number; rotation: number }) => void;
}

const HANDLE_CURSORS: Record<Exclude<TransformHandleKind, 'move' | 'rotate'>, string> = {
  nw: 'cursor-nwse-resize',
  se: 'cursor-nwse-resize',
  ne: 'cursor-nesw-resize',
  sw: 'cursor-nesw-resize',
  n: 'cursor-ns-resize',
  s: 'cursor-ns-resize',
  e: 'cursor-ew-resize',
  w: 'cursor-ew-resize',
};

const HANDLE_POSITIONS: Array<{
  kind: Exclude<TransformHandleKind, 'move' | 'rotate'>;
  style: React.CSSProperties;
}> = [
  { kind: 'nw', style: { left: '0%', top: '0%' } },
  { kind: 'n', style: { left: '50%', top: '0%' } },
  { kind: 'ne', style: { left: '100%', top: '0%' } },
  { kind: 'e', style: { left: '100%', top: '50%' } },
  { kind: 'se', style: { left: '100%', top: '100%' } },
  { kind: 's', style: { left: '50%', top: '100%' } },
  { kind: 'sw', style: { left: '0%', top: '100%' } },
  { kind: 'w', style: { left: '0%', top: '50%' } },
];

const MIN_SIZE = 0.02;

/**
 * Interactive Photoshop-style Free Transform bounding box with draggable
 * 8-point resize handles, rotation handle, center move, Shift-aspect lock,
 * Alt-center scale, and Enter/Esc commit/cancel.
 */
export const FreeTransformOverlay: React.FC<FreeTransformOverlayProps> = ({
  layer,
  docWidth,
  docHeight,
  onUpdate,
  onCommit,
  onCancel,
}) => {
  const locked = Boolean(layer.locked || layer.lockFlags?.all || layer.lockFlags?.position);
  const initialSnapshotRef = useRef({
    x: layer.x ?? 0,
    y: layer.y ?? 0,
    width: layer.width ?? 1,
    height: layer.height ?? 1,
    rotation: layer.rotation ?? 0,
  });

  // Reset original snapshot only when the transformed layer ID changes
  useEffect(() => {
    initialSnapshotRef.current = {
      x: layer.x ?? 0,
      y: layer.y ?? 0,
      width: layer.width ?? 1,
      height: layer.height ?? 1,
      rotation: layer.rotation ?? 0,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [layer.id]);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const [activeHandle, setActiveHandle] = useState<TransformHandleKind | null>(null);
  const dragRef = useRef<{
    kind: TransformHandleKind;
    startClientX: number;
    startClientY: number;
    parentW: number;
    parentH: number;
    origX: number;
    origY: number;
    origW: number;
    origH: number;
    origRot: number;
    centerClientX: number;
    centerClientY: number;
    startAngleRad: number;
  } | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) {
        return;
      }
      if (e.key === 'Enter') {
        e.preventDefault();
        e.stopPropagation();
        onCommit();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onCancel(initialSnapshotRef.current);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onCommit, onCancel]);

  const startDrag = (kind: TransformHandleKind, e: React.PointerEvent) => {
    if (locked || e.button !== 0) return;
    e.stopPropagation();
    e.preventDefault();
    const box = containerRef.current;
    const parent = box?.parentElement;
    if (!box || !parent) return;
    const parentRect = parent.getBoundingClientRect();
    const boxRect = box.getBoundingClientRect();
    const centerClientX = boxRect.left + boxRect.width / 2;
    const centerClientY = boxRect.top + boxRect.height / 2;

    dragRef.current = {
      kind,
      startClientX: e.clientX,
      startClientY: e.clientY,
      parentW: Math.max(1, parentRect.width),
      parentH: Math.max(1, parentRect.height),
      origX: layer.x ?? 0,
      origY: layer.y ?? 0,
      origW: layer.width ?? 1,
      origH: layer.height ?? 1,
      origRot: layer.rotation ?? 0,
      centerClientX,
      centerClientY,
      startAngleRad: Math.atan2(e.clientY - centerClientY, e.clientX - centerClientX),
    };
    setActiveHandle(kind);
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    const d = dragRef.current;
    if (!d) return;
    e.stopPropagation();

    if (d.kind === 'rotate') {
      const curAngle = Math.atan2(e.clientY - d.centerClientY, e.clientX - d.centerClientX);
      let nextDeg = d.origRot + ((curAngle - d.startAngleRad) * 180) / Math.PI;
      if (e.shiftKey) {
        nextDeg = Math.round(nextDeg / 15) * 15;
      }
      // Normalize to [-180, 180]
      while (nextDeg > 180) nextDeg -= 360;
      while (nextDeg < -180) nextDeg += 360;
      onUpdate({ rotation: Number(nextDeg.toFixed(1)) }, false);
      return;
    }

    const dx = (e.clientX - d.startClientX) / d.parentW;
    const dy = (e.clientY - d.startClientY) / d.parentH;

    if (d.kind === 'move') {
      onUpdate(
        {
          x: Number((d.origX + dx).toFixed(4)),
          y: Number((d.origY + dy).toFixed(4)),
        },
        false
      );
      return;
    }

    let nextX = d.origX;
    let nextY = d.origY;
    let nextW = d.origW;
    let nextH = d.origH;

    if (d.kind.includes('e')) nextW = Math.max(MIN_SIZE, d.origW + dx);
    if (d.kind.includes('s')) nextH = Math.max(MIN_SIZE, d.origH + dy);
    if (d.kind.includes('w')) {
      const clampedW = Math.max(MIN_SIZE, d.origW - dx);
      nextX = d.origX + (d.origW - clampedW);
      nextW = clampedW;
    }
    if (d.kind.includes('n')) {
      const clampedH = Math.max(MIN_SIZE, d.origH - dy);
      nextY = d.origY + (d.origH - clampedH);
      nextH = clampedH;
    }

    // Shift locks aspect ratio on corner handles
    const isCorner = d.kind.length === 2;
    if (e.shiftKey && isCorner) {
      const ratio = d.origW / Math.max(0.001, d.origH);
      if (Math.abs(nextW - d.origW) >= Math.abs(nextH - d.origH)) {
        const targetH = Math.max(MIN_SIZE, nextW / ratio);
        if (d.kind.includes('n')) nextY = d.origY + (d.origH - targetH);
        nextH = targetH;
      } else {
        const targetW = Math.max(MIN_SIZE, nextH * ratio);
        if (d.kind.includes('w')) nextX = d.origX + (d.origW - targetW);
        nextW = targetW;
      }
    }

    // Alt scales symmetrically around layer center
    if (e.altKey) {
      const centerX = d.origX + d.origW / 2;
      const centerY = d.origY + d.origH / 2;
      nextX = centerX - nextW / 2;
      nextY = centerY - nextH / 2;
    }

    onUpdate(
      {
        x: Number(nextX.toFixed(4)),
        y: Number(nextY.toFixed(4)),
        width: Number(nextW.toFixed(4)),
        height: Number(nextH.toFixed(4)),
      },
      false
    );
  };

  const handlePointerUp = (e: React.PointerEvent) => {
    if (!dragRef.current) return;
    e.stopPropagation();
    (e.currentTarget as HTMLElement).releasePointerCapture?.(e.pointerId);
    dragRef.current = null;
    setActiveHandle(null);
    onUpdate(
      {
        x: layer.x ?? 0,
        y: layer.y ?? 0,
        width: layer.width ?? 1,
        height: layer.height ?? 1,
        rotation: layer.rotation ?? 0,
      },
      true
    );
  };

  const widthPx = Math.round((layer.width ?? 1) * Math.max(1, docWidth));
  const heightPx = Math.round((layer.height ?? 1) * Math.max(1, docHeight));
  const rotDeg = layer.rotation ?? 0;

  return (
    <div
      ref={containerRef}
      data-testid="free-transform-overlay"
      role="region"
      aria-label="Free Transform bounding box"
      onPointerDown={(e) => startDrag('move', e)}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      className={`absolute z-30 border-2 select-none ${
        locked
          ? 'pointer-events-none border-dashed border-sky-400/90'
          : 'pointer-events-auto border-sky-400 cursor-move'
      }`}
      style={{
        left: `${(layer.x ?? 0) * 100}%`,
        top: `${(layer.y ?? 0) * 100}%`,
        width: `${(layer.width ?? 1) * 100}%`,
        height: `${(layer.height ?? 1) * 100}%`,
        transform: rotDeg !== 0 ? `rotate(${rotDeg}deg)` : undefined,
        transformOrigin: 'center center',
      }}
    >
      {!locked && (
        <>
          {/* Rotation Handle */}
          <div className="pointer-events-none absolute left-1/2 -top-7 -translate-x-1/2 flex flex-col items-center">
            <button
              type="button"
              data-testid="transform-handle-rotate"
              aria-label="Rotate layer handle"
              onPointerDown={(e) => startDrag('rotate', e)}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              className={`pointer-events-auto w-3.5 h-3.5 rounded-full border-2 border-zinc-950 shadow cursor-grab active:cursor-grabbing ${
                activeHandle === 'rotate' ? 'bg-sky-400 scale-110' : 'bg-sky-400 hover:bg-sky-300'
              }`}
              title="Drag to rotate (Shift snaps to 15°)"
            />
            <span className="block w-px h-3.5 bg-sky-400/80" />
          </div>

          {/* 8 Resize Handles */}
          {HANDLE_POSITIONS.map(({ kind, style }) => (
            <button
              key={kind}
              type="button"
              data-testid={`transform-handle-${kind}`}
              aria-label={`Resize handle ${kind.toUpperCase()}`}
              onPointerDown={(e) => startDrag(kind, e)}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              style={style}
              className={`absolute -translate-x-1/2 -translate-y-1/2 w-2.5 h-2.5 rounded-[2px] border border-zinc-950 shadow-sm ${
                HANDLE_CURSORS[kind]
              } ${activeHandle === kind ? 'bg-sky-400 scale-125' : 'bg-white hover:bg-sky-200'}`}
              title="Drag to resize (Shift lock ratio · Alt center scale)"
            />
          ))}

          {/* Compact Commit / Cancel Bar */}
          <div
            onPointerDown={(e) => e.stopPropagation()}
            className="absolute left-1/2 -bottom-9 -translate-x-1/2 flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-zinc-950/92 border border-sky-400/40 text-[10px] text-zinc-100 shadow-lg whitespace-nowrap"
          >
            <span className="font-mono tabular-nums text-zinc-300">
              {widthPx}×{heightPx}px{rotDeg !== 0 ? ` · ${rotDeg.toFixed(1)}°` : ''}
            </span>
            <button
              type="button"
              aria-label="Cancel Free Transform"
              onClick={() => onCancel(initialSnapshotRef.current)}
              className="px-1.5 py-0.5 rounded bg-zinc-800 hover:bg-rose-500/30 text-rose-300"
            >
              Cancel
            </button>
            <button
              type="button"
              aria-label="Commit Free Transform"
              onClick={onCommit}
              className="px-1.5 py-0.5 rounded bg-sky-500 hover:bg-sky-400 text-zinc-950 font-semibold"
            >
              Apply
            </button>
          </div>
        </>
      )}
    </div>
  );
};
