import React, { useEffect, useRef, useState } from 'react';
import {
  Columns2,
  ExternalLink,
  EyeOff,
  FolderPlus,
  Lock,
  MoreHorizontal,
  MoveHorizontal,
  PanelLeftOpen,
  PanelRightOpen,
  Pin,
  PinOff,
  RotateCcw,
  Unlock,
  X,
} from 'lucide-react';
import { RightPanelTab } from '../../types/editor';
import { ALL_STUDIO_PANELS, PanelDockZone, getPanelLabel } from '../../services/workspaceLayout';

export interface PanelMetaState {
  pinned: boolean;
  autoHide: boolean;
  locked: boolean;
}

export type PanelMetaMap = Partial<Record<RightPanelTab, PanelMetaState>>;

export const DEFAULT_PANEL_META: PanelMetaState = {
  pinned: true,
  autoHide: false,
  locked: false,
};

export const PANEL_META_STORAGE_KEY = 'photomaster_panel_meta_v1';

export function getPanelMeta(map: PanelMetaMap, panelId: RightPanelTab): PanelMetaState {
  return map[panelId] ?? DEFAULT_PANEL_META;
}

export function loadPersistedPanelMeta(): PanelMetaMap {
  if (typeof window === 'undefined' || !window.localStorage) return {};
  try {
    const raw = window.localStorage.getItem(PANEL_META_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, Partial<PanelMetaState>>;
    const out: PanelMetaMap = {};
    for (const key of Object.keys(parsed)) {
      const entry = parsed[key];
      if (!entry || typeof entry !== 'object') continue;
      const pinned = typeof entry.pinned === 'boolean' ? entry.pinned : true;
      out[key as RightPanelTab] = {
        pinned,
        autoHide: typeof entry.autoHide === 'boolean' ? entry.autoHide : !pinned,
        locked: Boolean(entry.locked),
      };
    }
    return out;
  } catch {
    return {};
  }
}

export function savePersistedPanelMeta(map: PanelMetaMap): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(PANEL_META_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore storage quota errors
  }
}

export interface PanelControlsProps {
  panelId: RightPanelTab;
  zone: 'left-dock' | 'right-dock' | 'right-secondary' | 'floating';
  meta: PanelMetaState;
  isSplitActive?: boolean;
  onUpdateMeta: (panelId: RightPanelTab, patch: Partial<PanelMetaState>) => void;
  onDock: (panelId: RightPanelTab, zone: PanelDockZone) => void;
  onToggleSplit: (panelId: RightPanelTab) => void;
  onClose: (panelId: RightPanelTab) => void;
  onResetLayout: () => void;
  onResetSize?: () => void;
}

export const PanelControls: React.FC<PanelControlsProps> = ({
  panelId,
  zone,
  meta,
  isSplitActive = false,
  onUpdateMeta,
  onDock,
  onToggleSplit,
  onClose,
  onResetLayout,
  onResetSize,
}) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const [groupMenuOpen, setGroupMenuOpen] = useState(false);
  const [menuPos, setMenuPos] = useState<{ x: number; y: number }>({ x: 80, y: 80 });
  const btnRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const label = getPanelLabel(panelId);

  useEffect(() => {
    if (!menuOpen) {
      setGroupMenuOpen(false);
      return;
    }
    const onDown = (e: MouseEvent) => {
      if (menuRef.current?.contains(e.target as Node)) return;
      if (btnRef.current?.contains(e.target as Node)) return;
      setMenuOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    window.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [menuOpen]);

  const toggleMenu = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    if (menuOpen) {
      setMenuOpen(false);
      return;
    }
    const rect = e.currentTarget.getBoundingClientRect();
    const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
    const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
    setMenuPos({
      x: Math.max(8, Math.min(rect.right - 220, vw - 228)),
      y: Math.max(8, Math.min(rect.bottom + 4, vh - 390)),
    });
    setMenuOpen(true);
  };

  const targetTabGroupZone: PanelDockZone =
    zone === 'left-dock' ? 'left-dock' : zone === 'right-secondary' ? 'right-secondary' : 'right-dock';

  return (
    <div className="flex items-center gap-0.5 shrink-0">
      {/* 9. Lock indicator button (amber when locked) */}
      {meta.locked && (
        <button
          type="button"
          aria-label={`Unlock ${label} Position`}
          onClick={(e) => {
            e.stopPropagation();
            onUpdateMeta(panelId, { locked: false });
          }}
          title={`${label} position is locked — click to unlock`}
          className="p-0.5 rounded-xs text-amber-400 hover:bg-amber-500/15"
        >
          <Lock className="w-3 h-3" />
        </button>
      )}

      {/* 3. Pin / Unpin */}
      <button
        type="button"
        aria-label={meta.pinned ? `Unpin ${label}` : `Pin ${label}`}
        aria-pressed={meta.pinned}
        onClick={(e) => {
          e.stopPropagation();
          onUpdateMeta(panelId, { pinned: !meta.pinned, autoHide: meta.pinned });
        }}
        title={meta.pinned ? `Unpin ${label} (Auto Hide)` : `Pin ${label} Open`}
        className={`p-0.5 rounded-xs transition-colors ${
          meta.pinned
            ? 'text-sky-400 hover:bg-sky-500/15'
            : 'text-[var(--ps-panel-muted)] hover:text-white hover:bg-white/10'
        }`}
      >
        {meta.pinned ? <Pin className="w-3 h-3" /> : <PinOff className="w-3 h-3" />}
      </button>

      {/* 11-Action Panel Options Menu */}
      <button
        ref={btnRef}
        type="button"
        aria-label={`${label} Panel Options`}
        aria-expanded={menuOpen}
        onClick={toggleMenu}
        title={`${label} Options (Auto Hide, Pin, Dock, Float, Tab Group, Split, Lock, Resize, Reset)`}
        className="p-0.5 rounded-xs text-[var(--ps-panel-muted)] hover:text-white hover:bg-white/10 transition-colors"
      >
        <MoreHorizontal className="w-3 h-3" />
      </button>

      {/* 1. Close Button */}
      <button
        type="button"
        aria-label={`Close ${label}`}
        onClick={(e) => {
          e.stopPropagation();
          onClose(panelId);
        }}
        title={`Close ${label}`}
        className="p-0.5 rounded-xs text-[var(--ps-panel-muted)] hover:text-rose-400 hover:bg-rose-500/15 transition-colors"
      >
        <X className="w-3 h-3" />
      </button>

      {menuOpen && (
        <div
          ref={menuRef}
          role="menu"
          aria-label={`${label} Options Menu`}
          style={{ left: `${menuPos.x}px`, top: `${menuPos.y}px` }}
          onClick={(e) => e.stopPropagation()}
          className="ps-menu fixed z-[140] w-56 rounded-md border border-[var(--ps-panel-border-strong)] shadow-2xl p-1.5 text-[11px] select-none space-y-0.5"
        >
          <div className="px-2 py-1 border-b border-[var(--ps-panel-border)] flex items-center justify-between gap-2 mb-1">
            <span className="font-semibold text-[var(--ps-panel-text)] truncate">{label}</span>
            {meta.locked && (
              <span className="text-[9px] font-semibold px-1 rounded-xs bg-amber-500/20 text-amber-400 shrink-0">
                Locked
              </span>
            )}
          </div>

          {/* 2. Auto Hide */}
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              onUpdateMeta(panelId, { autoHide: !meta.autoHide, pinned: meta.autoHide });
              setMenuOpen(false);
            }}
            className="w-full px-2 py-1 rounded-xs flex items-center justify-between hover:bg-sky-500 hover:text-white transition-colors"
          >
            <span className="flex items-center gap-2">
              <EyeOff className="w-3 h-3" />
              <span>{meta.autoHide ? 'Disable Auto Hide' : 'Auto Hide'}</span>
            </span>
            {meta.autoHide && <span className="text-[10px] font-semibold text-sky-400">ON</span>}
          </button>

          {/* 3. Pin / Unpin */}
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              onUpdateMeta(panelId, { pinned: !meta.pinned, autoHide: meta.pinned });
              setMenuOpen(false);
            }}
            className="w-full px-2 py-1 rounded-xs flex items-center justify-between hover:bg-sky-500 hover:text-white transition-colors"
          >
            <span className="flex items-center gap-2">
              {meta.pinned ? <PinOff className="w-3 h-3" /> : <Pin className="w-3 h-3" />}
              <span>{meta.pinned ? 'Unpin Panel' : 'Pin Panel'}</span>
            </span>
          </button>

          <div className="my-1 border-t border-[var(--ps-panel-border)]" />

          {/* 4. Dock Left */}
          <button
            type="button"
            role="menuitem"
            disabled={meta.locked || zone === 'left-dock'}
            onClick={() => {
              onDock(panelId, 'left-dock');
              setMenuOpen(false);
            }}
            className="w-full px-2 py-1 rounded-xs flex items-center gap-2 hover:bg-sky-500 hover:text-white disabled:opacity-35 transition-colors"
          >
            <PanelLeftOpen className="w-3 h-3" />
            <span>Dock Left</span>
          </button>

          {/* 5. Dock Right */}
          <button
            type="button"
            role="menuitem"
            disabled={meta.locked || zone === 'right-dock'}
            onClick={() => {
              onDock(panelId, 'right-dock');
              setMenuOpen(false);
            }}
            className="w-full px-2 py-1 rounded-xs flex items-center gap-2 hover:bg-sky-500 hover:text-white disabled:opacity-35 transition-colors"
          >
            <PanelRightOpen className="w-3 h-3" />
            <span>Dock Right</span>
          </button>

          {/* 6. Float */}
          <button
            type="button"
            role="menuitem"
            disabled={meta.locked || zone === 'floating'}
            onClick={() => {
              onDock(panelId, 'floating');
              setMenuOpen(false);
            }}
            className="w-full px-2 py-1 rounded-xs flex items-center gap-2 hover:bg-sky-500 hover:text-white disabled:opacity-35 transition-colors"
          >
            <ExternalLink className="w-3 h-3" />
            <span>Float Panel</span>
          </button>

          {/* 7. Tab Group */}
          <button
            type="button"
            role="menuitem"
            disabled={meta.locked}
            onClick={() => setGroupMenuOpen((v) => !v)}
            className="w-full px-2 py-1 rounded-xs flex items-center justify-between hover:bg-sky-500 hover:text-white disabled:opacity-35 transition-colors"
          >
            <span className="flex items-center gap-2">
              <FolderPlus className="w-3 h-3" />
              <span>Tab Group</span>
            </span>
            <span className="text-[10px] opacity-75">{groupMenuOpen ? '▾' : '▸'}</span>
          </button>

          {groupMenuOpen && (
            <div className="mx-1 p-1 rounded-xs bg-black/20 border border-[var(--ps-panel-border)] max-h-36 overflow-y-auto space-y-0.5">
              <div className="px-1.5 py-0.5 text-[9px] uppercase tracking-wider text-[var(--ps-panel-muted)]">
                Add panel to this group
              </div>
              {ALL_STUDIO_PANELS.filter((p) => p.id !== panelId).map((p) => (
                <button
                  key={p.id}
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    onDock(p.id, targetTabGroupZone);
                    setMenuOpen(false);
                  }}
                  className="w-full px-2 py-0.5 rounded-xs text-left text-[10px] hover:bg-sky-500 hover:text-white"
                >
                  + {p.label}
                </button>
              ))}
            </div>
          )}

          {/* 8. Split Panel */}
          <button
            type="button"
            role="menuitem"
            disabled={meta.locked}
            onClick={() => {
              onToggleSplit(panelId);
              setMenuOpen(false);
            }}
            className="w-full px-2 py-1 rounded-xs flex items-center justify-between hover:bg-sky-500 hover:text-white disabled:opacity-35 transition-colors"
          >
            <span className="flex items-center gap-2">
              <Columns2 className="w-3 h-3" />
              <span>{isSplitActive ? 'Close Split Panel' : 'Split Panel'}</span>
            </span>
          </button>

          <div className="my-1 border-t border-[var(--ps-panel-border)]" />

          {/* 9. Lock Position */}
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              onUpdateMeta(panelId, { locked: !meta.locked });
              setMenuOpen(false);
            }}
            className="w-full px-2 py-1 rounded-xs flex items-center justify-between hover:bg-sky-500 hover:text-white transition-colors"
          >
            <span className="flex items-center gap-2">
              {meta.locked ? <Unlock className="w-3 h-3" /> : <Lock className="w-3 h-3" />}
              <span>{meta.locked ? 'Unlock Position' : 'Lock Position'}</span>
            </span>
          </button>

          {/* 10. Drag to Resize */}
          <button
            type="button"
            role="menuitem"
            disabled={meta.locked}
            onClick={() => {
              onResetSize?.();
              setMenuOpen(false);
            }}
            className="w-full px-2 py-1 rounded-xs flex items-center justify-between hover:bg-sky-500 hover:text-white disabled:opacity-35 transition-colors"
          >
            <span className="flex items-center gap-2">
              <MoveHorizontal className="w-3 h-3" />
              <span>{meta.locked ? 'Resize Locked' : 'Reset Panel Size'}</span>
            </span>
          </button>

          <div className="my-1 border-t border-[var(--ps-panel-border)]" />

          {/* 11. Reset Default Layout */}
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              onResetLayout();
              setMenuOpen(false);
            }}
            className="w-full px-2 py-1 rounded-xs flex items-center gap-2 hover:bg-sky-500 hover:text-white transition-colors"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Reset Default Layout</span>
          </button>

          {/* 1. Close Panel */}
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              onClose(panelId);
              setMenuOpen(false);
            }}
            className="w-full px-2 py-1 rounded-xs flex items-center gap-2 text-rose-400 hover:bg-rose-600 hover:text-white transition-colors"
          >
            <X className="w-3 h-3" />
            <span>Close Panel</span>
          </button>
        </div>
      )}
    </div>
  );
};
