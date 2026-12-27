import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Download,
  FilePlus2,
  FolderOpen,
  Maximize,
  Moon,
  Printer,
  Redo2,
  RotateCcw,
  Save,
  SaveAll,
  Search,
  Undo2,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';

export type QuickAccessActionId =
  | 'new'
  | 'open'
  | 'save'
  | 'save-as'
  | 'undo'
  | 'redo'
  | 'export'
  | 'print'
  | 'command-palette'
  | 'fit-screen'
  | 'toggle-theme';

export const QAT_STORAGE_KEY = 'photomaster_qat_v1';

export const DEFAULT_QAT_ORDER: QuickAccessActionId[] = [
  'new',
  'open',
  'save',
  'undo',
  'redo',
  'export',
  'command-palette',
];

export interface QuickAccessActionMeta {
  id: QuickAccessActionId;
  label: string;
  shortcut?: string;
  icon: React.ComponentType<{ className?: string }>;
}

export const QAT_CATALOG: QuickAccessActionMeta[] = [
  { id: 'new', label: 'New Document', shortcut: 'Ctrl+N', icon: FilePlus2 },
  { id: 'open', label: 'Open / Import', shortcut: 'Ctrl+O', icon: FolderOpen },
  { id: 'save', label: 'Save Project', shortcut: 'Ctrl+S', icon: Save },
  { id: 'save-as', label: 'Save As (.pmd)', shortcut: 'Ctrl+Shift+S', icon: SaveAll },
  { id: 'undo', label: 'Undo', shortcut: 'Ctrl+Z', icon: Undo2 },
  { id: 'redo', label: 'Redo', shortcut: 'Ctrl+Shift+Z', icon: Redo2 },
  { id: 'export', label: 'Export Image', shortcut: 'Ctrl+E', icon: Download },
  { id: 'print', label: 'Print', shortcut: 'Ctrl+P', icon: Printer },
  { id: 'command-palette', label: 'Command Palette', shortcut: 'Ctrl+K', icon: Search },
  { id: 'fit-screen', label: 'Reset Zoom (100%)', shortcut: 'Ctrl+0', icon: Maximize },
  { id: 'toggle-theme', label: 'Switch Theme', icon: Moon },
];

const VALID_IDS = new Set<string>(QAT_CATALOG.map((item) => item.id));

export function loadQuickAccessConfig(): QuickAccessActionId[] {
  try {
    const raw = window.localStorage.getItem(QAT_STORAGE_KEY);
    if (!raw) return [...DEFAULT_QAT_ORDER];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [...DEFAULT_QAT_ORDER];
    const valid = parsed.filter(
      (id): id is QuickAccessActionId => typeof id === 'string' && VALID_IDS.has(id)
    );
    return valid;
  } catch {
    return [...DEFAULT_QAT_ORDER];
  }
}

export function saveQuickAccessConfig(ids: QuickAccessActionId[]): void {
  try {
    window.localStorage.setItem(QAT_STORAGE_KEY, JSON.stringify(ids));
  } catch {
    // ignore storage quota errors
  }
}

export interface QuickAccessToolbarProps {
  onAction: (id: QuickAccessActionId) => void;
  disabledActions?: Partial<Record<QuickAccessActionId, boolean>>;
  className?: string;
}

export const QuickAccessToolbar: React.FC<QuickAccessToolbarProps> = ({
  onAction,
  disabledActions = {},
  className = '',
}) => {
  const [visibleIds, setVisibleIds] = useState<QuickAccessActionId[]>(() => loadQuickAccessConfig());
  const [menuOpen, setMenuOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    saveQuickAccessConfig(visibleIds);
  }, [visibleIds]);

  useEffect(() => {
    if (!menuOpen) return;
    const onDown = (e: MouseEvent) => {
      if (containerRef.current?.contains(e.target as Node)) return;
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

  const toggleId = (id: QuickAccessActionId) => {
    setVisibleIds((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
  };

  const moveItem = (id: QuickAccessActionId, dir: -1 | 1) => {
    setVisibleIds((prev) => {
      const idx = prev.indexOf(id);
      if (idx === -1) return prev;
      const target = idx + dir;
      if (target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      const [moved] = next.splice(idx, 1);
      next.splice(target, 0, moved);
      return next;
    });
  };

  const resetDefaults = () => {
    setVisibleIds([...DEFAULT_QAT_ORDER]);
  };

  return (
    <div
      ref={containerRef}
      role="toolbar"
      aria-label="Quick Access Toolbar"
      className={`relative items-center gap-0.5 shrink-0 ${className}`}
    >
      {visibleIds.map((id) => {
        const meta = QAT_CATALOG.find((item) => item.id === id);
        if (!meta) return null;
        const Icon = meta.icon;
        const disabled = Boolean(disabledActions[id]);
        return (
          <button
            key={id}
            type="button"
            disabled={disabled}
            aria-label={meta.label}
            title={meta.shortcut ? `${meta.label} (${meta.shortcut})` : meta.label}
            onClick={() => onAction(id)}
            className="h-6 w-6 rounded-xs flex items-center justify-center text-[var(--ws-muted)] hover:text-[var(--ws-text)] hover:bg-[var(--ws-hover)] disabled:opacity-30 disabled:pointer-events-none transition-colors shrink-0"
          >
            <Icon className="w-3.5 h-3.5" />
          </button>
        );
      })}

      <button
        type="button"
        aria-label="Customize Quick Access Toolbar"
        aria-haspopup="menu"
        aria-expanded={menuOpen}
        title="Customize Quick Access Toolbar"
        onClick={() => setMenuOpen((o) => !o)}
        className={`h-6 w-4 rounded-xs flex items-center justify-center text-[var(--ws-muted)] hover:text-[var(--ws-text)] hover:bg-[var(--ws-hover)] transition-colors shrink-0 ${
          menuOpen ? 'bg-[var(--ws-hover)] text-[var(--ws-text)]' : ''
        }`}
      >
        <ChevronDown className="w-3 h-3" />
      </button>

      <AnimatePresence>
        {menuOpen && (
          <motion.div
            key="qat-menu"
            role="menu"
            aria-label="Customize Quick Access Commands"
            initial={{ opacity: 0, y: -4, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -4, scale: 0.97 }}
            transition={{ type: 'spring', stiffness: 460, damping: 34, mass: 0.65 }}
            className="fixed sm:absolute top-9 sm:top-full left-2 sm:left-0 mt-1 z-[180] w-64 rounded-md border border-[var(--ws-border-strong)] bg-[var(--ws-menu)] text-[var(--ws-text)] shadow-2xl p-1.5 text-xs"
          >
            <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-[var(--ws-muted)]">
              Customize Quick Access Toolbar
            </div>
            <div className="max-h-64 overflow-y-auto space-y-0.5 my-1">
              {QAT_CATALOG.map((item) => {
                const enabled = visibleIds.includes(item.id);
                const idx = visibleIds.indexOf(item.id);
                const Icon = item.icon;
                return (
                  <div
                    key={item.id}
                    className="flex items-center gap-1 px-1 py-0.5 rounded-xs hover:bg-[var(--ws-hover)]"
                  >
                    <button
                      type="button"
                      role="menuitemcheckbox"
                      aria-checked={enabled}
                      onClick={() => toggleId(item.id)}
                      className="flex-1 min-w-0 flex items-center gap-2 px-1 py-1 text-left"
                    >
                      <span className="w-3.5 h-3.5 flex items-center justify-center shrink-0 text-sky-400">
                        {enabled ? <Check className="w-3 h-3" /> : null}
                      </span>
                      <Icon className="w-3.5 h-3.5 text-[var(--ws-muted)] shrink-0" />
                      <span className="truncate flex-1">{item.label}</span>
                    </button>
                    {enabled && (
                      <div className="flex items-center shrink-0">
                        <button
                          type="button"
                          aria-label={`Move ${item.label} earlier`}
                          disabled={idx <= 0}
                          onClick={() => moveItem(item.id, -1)}
                          className="p-0.5 rounded-xs text-[var(--ws-muted)] hover:text-[var(--ws-text)] disabled:opacity-25"
                        >
                          <ChevronUp className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          aria-label={`Move ${item.label} later`}
                          disabled={idx === -1 || idx >= visibleIds.length - 1}
                          onClick={() => moveItem(item.id, 1)}
                          className="p-0.5 rounded-xs text-[var(--ws-muted)] hover:text-[var(--ws-text)] disabled:opacity-25"
                        >
                          <ChevronDown className="w-3 h-3" />
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
            <div className="pt-1 mt-1 border-t border-[var(--ws-border)]">
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  resetDefaults();
                  setMenuOpen(false);
                }}
                className="w-full px-2 py-1.5 rounded-xs flex items-center gap-2 text-[11px] hover:bg-sky-500 hover:text-white transition-colors"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Reset to Default Toolbar</span>
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
