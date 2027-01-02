import React, { useEffect, useRef, useState } from 'react';
import {
  FlipHorizontal2,
  FlipVertical2,
  Link2,
  Menu,
  RotateCcw,
  Stamp,
  Unlink2,
} from 'lucide-react';
import { useEditor } from '../state/EditorContext';
import { translate } from '../i18n/translations';
import { BlendMode } from '../types/editor';

export interface PanelMenuItem {
  id: string;
  label?: string;
  shortcut?: string;
  checked?: boolean;
  disabled?: boolean;
  divider?: boolean;
  danger?: boolean;
  onSelect?: () => void;
}

export const PanelMenuButton: React.FC<{
  items: PanelMenuItem[];
  title?: string;
  align?: 'left' | 'right';
}> = ({ items, title = 'Panel Menu', align = 'right' }) => {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div ref={rootRef} className="relative shrink-0">
      <button
        type="button"
        aria-label={title}
        aria-haspopup="menu"
        aria-expanded={open}
        title={title}
        onClick={(e) => {
          e.stopPropagation();
          setOpen((v) => !v);
        }}
        className="w-5 h-5 rounded-xs flex items-center justify-center text-[var(--ps-panel-muted)] hover:text-[var(--ps-panel-text)] hover:bg-black/10 dark:hover:bg-white/10 transition-colors"
      >
        <Menu className="w-3.5 h-3.5" />
      </button>

      {open && (
        <div
          role="menu"
          onClick={(e) => e.stopPropagation()}
          className={`ps-menu absolute top-full mt-0.5 z-[80] min-w-[215px] py-1 rounded-xs text-[11px] select-none ${
            align === 'right' ? 'right-0' : 'left-0'
          }`}
        >
          {items.map((item) => {
            if (item.divider) {
              return (
                <div
                  key={item.id}
                  className="my-1 border-t border-zinc-300 dark:border-[#4c4c4c]"
                />
              );
            }
            return (
              <button
                key={item.id}
                type="button"
                role="menuitem"
                disabled={item.disabled}
                onClick={() => {
                  setOpen(false);
                  item.onSelect?.();
                }}
                className={`w-full px-3 py-1 text-left flex items-center justify-between gap-4 transition-colors disabled:opacity-40 disabled:pointer-events-none ${
                  item.danger
                    ? 'hover:bg-rose-600 hover:text-white text-rose-500 dark:text-rose-400'
                    : 'hover:bg-[#1473e6] hover:text-white'
                }`}
              >
                <span className="flex items-center gap-2 truncate">
                  <span className="w-3 text-center text-[10px] shrink-0">
                    {item.checked ? '✓' : ''}
                  </span>
                  <span className="truncate">{item.label}</span>
                </span>
                {item.shortcut && (
                  <span className="text-[10px] opacity-70 font-mono-nums shrink-0">
                    {item.shortcut}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};

interface CloneSlotState {
  offsetX: number;
  offsetY: number;
  scaleW: number;
  scaleH: number;
  rotate: number;
  flipH: boolean;
  flipV: boolean;
  linkScale: boolean;
}

const DEFAULT_SLOT: CloneSlotState = {
  offsetX: 0,
  offsetY: 0,
  scaleW: 100,
  scaleH: 100,
  rotate: 0,
  flipH: false,
  flipV: false,
  linkScale: true,
};

/**
 * Authentic Photoshop CC Clone Source Panel matching Video 2 (`Panels_5636f1f6.mp4`).
 */
export const CloneSourcePanel: React.FC = React.memo(() => {
  const {
    cloneShowOverlay,
    setCloneShowOverlay,
    cloneAligned,
    setCloneAligned,
    cloneSampleAllLayers,
    setCloneSampleAllLayers,
    setActiveTool,
    showToast,
    language,
  } = useEditor();

  const [activeSlot, setActiveSlot] = useState(0);
  const [slots, setSlots] = useState<CloneSlotState[]>(() =>
    Array.from({ length: 5 }, () => ({ ...DEFAULT_SLOT }))
  );
  const [frameOffset, setFrameOffset] = useState(0);
  const [lockFrame, setLockFrame] = useState(false);
  const [overlayOpacity, setOverlayOpacity] = useState(100);
  const [overlayBlend, setOverlayBlend] = useState<BlendMode>('source-over');
  const [clipped, setClipped] = useState(true);
  const [autoHide, setAutoHide] = useState(false);
  const [invertOverlay, setInvertOverlay] = useState(false);

  const current = slots[activeSlot];
  const patchSlot = (patch: Partial<CloneSlotState>) => {
    setSlots((prev) =>
      prev.map((s, idx) => (idx === activeSlot ? { ...s, ...patch } : s))
    );
  };

  return (
    <div className="ps-panel flex flex-col h-full overflow-y-auto text-[11px] select-none">
      {/* Header strip with Clone Source slots + Reset */}
      <div className="px-2.5 py-2 border-b border-[var(--ps-panel-border)] flex items-center justify-between gap-2">
        <div className="flex items-center gap-1">
          {slots.map((_, idx) => {
            const isSel = idx === activeSlot;
            return (
              <button
                key={idx}
                type="button"
                onClick={() => {
                  setActiveSlot(idx);
                  setActiveTool('clone-stamp');
                }}
                title={`Clone Source ${idx + 1}`}
                aria-label={`Clone Source ${idx + 1}`}
                className={`w-7 h-7 rounded-xs flex flex-col items-center justify-center border transition-colors ${
                  isSel
                    ? 'bg-[var(--ps-panel-row-active)] border-[#8a8a8a] text-white'
                    : 'bg-[var(--ps-panel-surface)] border-[var(--ps-panel-border)] text-[var(--ps-panel-muted)] hover:bg-[var(--ps-panel-row-hover)]'
                }`}
              >
                <Stamp className="w-3.5 h-3.5" />
                <span className="text-[7px] leading-none font-mono-nums">{idx + 1}</span>
              </button>
            );
          })}
        </div>
        <button
          type="button"
          onClick={() => {
            patchSlot({ ...DEFAULT_SLOT });
            showToast(`Clone Source ${activeSlot + 1} transform reset`);
          }}
          title={translate(language, 'panel.resetTransform')}
          aria-label={translate(language, 'panel.resetTransform')}
          className="p-1 rounded-xs hover:bg-black/10 dark:hover:bg-white/10 text-[var(--ps-panel-muted)] hover:text-[var(--ps-panel-text)]"
        >
          <RotateCcw className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Offset X/Y & W/H Scale */}
      <div className="p-2.5 space-y-2 border-b border-[var(--ps-panel-border)]">
        <div className="grid grid-cols-[44px_1fr_auto_1fr] gap-1.5 items-center">
          <span className="text-[var(--ps-panel-muted)] text-[10px]">Offset:</span>
          <label className="flex items-center gap-1 min-w-0">
            <span className="text-[10px] text-[var(--ps-panel-muted)]">X:</span>
            <input
              type="number"
              value={current.offsetX}
              onChange={(e) => patchSlot({ offsetX: Number(e.target.value) || 0 })}
              className="ps-panel-input w-full px-1 py-0.5 rounded-xs text-[10px] font-mono-nums"
            />
            <span className="text-[9px] text-[var(--ps-panel-muted)]">px</span>
          </label>
          <span className="w-1" />
          <label className="flex items-center gap-1 min-w-0">
            <span className="text-[10px] text-[var(--ps-panel-muted)]">W:</span>
            <input
              type="number"
              value={current.scaleW}
              min={10}
              max={400}
              onChange={(e) => {
                const v = Math.max(10, Math.min(400, Number(e.target.value) || 100));
                patchSlot(current.linkScale ? { scaleW: v, scaleH: v } : { scaleW: v });
              }}
              className="ps-panel-input w-full px-1 py-0.5 rounded-xs text-[10px] font-mono-nums"
            />
            <span className="text-[9px] text-[var(--ps-panel-muted)]">%</span>
          </label>
        </div>

        <div className="grid grid-cols-[44px_1fr_auto_1fr] gap-1.5 items-center">
          <span className="text-[var(--ps-panel-muted)] text-[10px]" />
          <label className="flex items-center gap-1 min-w-0">
            <span className="text-[10px] text-[var(--ps-panel-muted)]">Y:</span>
            <input
              type="number"
              value={current.offsetY}
              onChange={(e) => patchSlot({ offsetY: Number(e.target.value) || 0 })}
              className="ps-panel-input w-full px-1 py-0.5 rounded-xs text-[10px] font-mono-nums"
            />
            <span className="text-[9px] text-[var(--ps-panel-muted)]">px</span>
          </label>
          <button
            type="button"
            onClick={() => patchSlot({ linkScale: !current.linkScale })}
            title="Maintain Aspect Ratio"
            aria-label="Maintain Aspect Ratio"
            aria-pressed={current.linkScale}
            className="p-0.5 rounded-xs text-[var(--ps-panel-muted)] hover:text-[var(--ps-panel-text)]"
          >
            {current.linkScale ? <Link2 className="w-3 h-3" /> : <Unlink2 className="w-3 h-3 opacity-50" />}
          </button>
          <label className="flex items-center gap-1 min-w-0">
            <span className="text-[10px] text-[var(--ps-panel-muted)]">H:</span>
            <input
              type="number"
              value={current.scaleH}
              min={10}
              max={400}
              onChange={(e) => {
                const v = Math.max(10, Math.min(400, Number(e.target.value) || 100));
                patchSlot(current.linkScale ? { scaleW: v, scaleH: v } : { scaleH: v });
              }}
              className="ps-panel-input w-full px-1 py-0.5 rounded-xs text-[10px] font-mono-nums"
            />
            <span className="text-[9px] text-[var(--ps-panel-muted)]">%</span>
          </label>
        </div>

        <div className="flex items-center justify-between gap-2 pt-0.5">
          <label className="flex items-center gap-1.5">
            <span className="text-[10px] text-[var(--ps-panel-muted)]">Angle:</span>
            <input
              type="number"
              value={current.rotate}
              min={-180}
              max={180}
              onChange={(e) => patchSlot({ rotate: Number(e.target.value) || 0 })}
              className="ps-panel-input w-14 px-1 py-0.5 rounded-xs text-[10px] font-mono-nums"
            />
            <span className="text-[10px] text-[var(--ps-panel-muted)]">°</span>
          </label>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => patchSlot({ flipH: !current.flipH })}
              title="Flip Horizontal"
              aria-label="Flip Horizontal"
              aria-pressed={current.flipH}
              className={`p-1 rounded-xs border ${
                current.flipH
                  ? 'bg-[var(--ps-panel-row-active)] border-[#8a8a8a] text-white'
                  : 'border-[var(--ps-panel-border)] text-[var(--ps-panel-muted)]'
              }`}
            >
              <FlipHorizontal2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => patchSlot({ flipV: !current.flipV })}
              title="Flip Vertical"
              aria-label="Flip Vertical"
              aria-pressed={current.flipV}
              className={`p-1 rounded-xs border ${
                current.flipV
                  ? 'bg-[var(--ps-panel-row-active)] border-[#8a8a8a] text-white'
                  : 'border-[var(--ps-panel-border)] text-[var(--ps-panel-muted)]'
              }`}
            >
              <FlipVertical2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Frame Offset & Overlay Settings matching Video 2 */}
      <div className="p-2.5 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <label className="flex items-center gap-1.5 text-[10px]">
            <span className="text-[var(--ps-panel-muted)]">Frame Offset:</span>
            <input
              type="number"
              value={frameOffset}
              onChange={(e) => setFrameOffset(Number(e.target.value) || 0)}
              className="ps-panel-input w-12 px-1 py-0.5 rounded-xs font-mono-nums text-[10px]"
            />
          </label>
          <label className="inline-flex items-center gap-1 text-[10px] cursor-pointer">
            <input
              type="checkbox"
              checked={lockFrame}
              onChange={(e) => setLockFrame(e.target.checked)}
              className="accent-[#1473e6]"
            />
            Lock Frame
          </label>
        </div>

        <div className="grid grid-cols-2 gap-x-2 gap-y-1.5 pt-1 border-t border-[var(--ps-panel-border)] text-[10px]">
          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={cloneShowOverlay}
              onChange={(e) => setCloneShowOverlay(e.target.checked)}
              className="accent-[#1473e6]"
            />
            {translate(language, 'panel.showOverlay')}
          </label>
          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={clipped}
              onChange={(e) => setClipped(e.target.checked)}
              className="accent-[#1473e6]"
            />
            Clipped
          </label>
          <label className="inline-flex items-center gap-1 cursor-pointer">
            <span className="text-[var(--ps-panel-muted)]">Opacity:</span>
            <input
              type="number"
              min={0}
              max={100}
              value={overlayOpacity}
              onChange={(e) => setOverlayOpacity(Math.max(0, Math.min(100, Number(e.target.value) || 0)))}
              className="ps-panel-input w-11 px-1 py-0.5 rounded-xs font-mono-nums text-[10px]"
            />
            <span className="text-[var(--ps-panel-muted)]">%</span>
          </label>
          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={autoHide}
              onChange={(e) => setAutoHide(e.target.checked)}
              className="accent-[#1473e6]"
            />
            Auto Hide
          </label>
          <select
            aria-label="Clone Overlay Blend Mode"
            value={overlayBlend}
            onChange={(e) => setOverlayBlend(e.target.value as BlendMode)}
            className="ps-panel-input px-1.5 py-0.5 rounded-xs text-[10px]"
          >
            <option value="source-over">Normal</option>
            <option value="darken">Darken</option>
            <option value="lighten">Lighten</option>
            <option value="difference">Difference</option>
          </select>
          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={invertOverlay}
              onChange={(e) => setInvertOverlay(e.target.checked)}
              className="accent-[#1473e6]"
            />
            Invert
          </label>
        </div>

        <div className="pt-1.5 border-t border-[var(--ps-panel-border)] flex items-center justify-between text-[10px]">
          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={cloneAligned}
              onChange={(e) => setCloneAligned(e.target.checked)}
              className="accent-[#1473e6]"
            />
            Aligned
          </label>
          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={cloneSampleAllLayers}
              onChange={(e) => setCloneSampleAllLayers(e.target.checked)}
              className="accent-[#1473e6]"
            />
            Sample All Layers
          </label>
        </div>
      </div>
    </div>
  );
});
