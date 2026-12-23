import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Command, History, Search } from 'lucide-react';
import { useEditor } from '../../state/EditorContext';
import { DEFAULT_TRANSFORM } from '../../preset-engine/engine';
import { openUniversalOpenDialog, openUniversalSaveDialog } from '../UniversalFileDialog';
import { ALL_STUDIO_PANELS } from '../../services/workspaceLayout';

interface CommandItem {
  id: string;
  label: string;
  category: 'Command' | 'Tool' | 'Panel';
  shortcut?: string;
  run: () => void;
}

interface CommandBarProps {
  onOpenFilterGallery: () => void;
  onOpenToolbarManager: () => void;
  onToggleGrid: () => void;
}

const HISTORY_KEY = 'photomaster_cmd_history_v1';

export const CommandBar: React.FC<CommandBarProps> = ({
  onOpenFilterGallery,
  onOpenToolbarManager,
  onToggleGrid,
}) => {
  const {
    activeDoc,
    setNewDocModalOpen,
    setImageSizeModalOpen,
    setCanvasSizeModalOpen,
    setExportModalOpen,
    setSettingsModalOpen,
    setShortcutsModalOpen,
    saveCurrentProject,
    addLayer,
    duplicateLayer,
    groupSelectedLayer,
    stampVisibleLayer,
    updateTransform,
    invertActiveSelection,
    setSelection,
    setShowRulers,
    showRulers,
    setZoom,
    setPan,
    setActiveTool,
    setRightPanelCollapsed,
    setRightPanelTab,
    openPrintModal,
    showToast,
  } = useEditor();

  const inputRef = useRef<HTMLInputElement | null>(null);
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [historyIdx, setHistoryIdx] = useState(-1);
  const [history, setHistory] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(HISTORY_KEY);
      return raw ? (JSON.parse(raw) as string[]).slice(0, 12) : ['OPEN IMAGE', 'RESIZE IMAGE', 'EXPORT PNG'];
    } catch {
      return ['OPEN IMAGE', 'RESIZE IMAGE', 'EXPORT PNG'];
    }
  });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        inputRef.current?.focus();
        setOpen(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const commands = useMemo<CommandItem[]>(() => {
    const tr = { ...DEFAULT_TRANSFORM, ...(activeDoc?.transform ?? {}) };
    const list: CommandItem[] = [
      { id: 'cmd-open', label: 'OPEN IMAGE', category: 'Command', shortcut: 'Ctrl+O', run: () => openUniversalOpenDialog('document') },
      { id: 'cmd-new', label: 'NEW DOCUMENT', category: 'Command', shortcut: 'Ctrl+N', run: () => setNewDocModalOpen(true) },
      { id: 'cmd-save', label: 'SAVE PROJECT', category: 'Command', shortcut: 'Ctrl+S', run: saveCurrentProject },
      { id: 'cmd-save-pmd', label: 'SAVE AS PMD', category: 'Command', run: () => openUniversalSaveDialog('pmd') },
      { id: 'cmd-export-png', label: 'EXPORT PNG', category: 'Command', shortcut: 'Ctrl+E', run: () => setExportModalOpen(true) },
      { id: 'cmd-print', label: 'PRINT PREVIEW', category: 'Command', shortcut: 'Ctrl+P', run: () => openPrintModal() },
      { id: 'cmd-resize', label: 'RESIZE IMAGE', category: 'Command', run: () => setImageSizeModalOpen(true) },
      { id: 'cmd-canvas', label: 'CANVAS SIZE', category: 'Command', run: () => setCanvasSizeModalOpen(true) },
      { id: 'cmd-layer', label: 'CREATE NEW LAYER', category: 'Command', run: () => addLayer('paint') },
      { id: 'cmd-dup', label: 'DUPLICATE LAYER', category: 'Command', run: () => activeDoc && duplicateLayer(activeDoc.selectedLayerId) },
      { id: 'cmd-group', label: 'GROUP LAYERS', category: 'Command', run: () => groupSelectedLayer() },
      { id: 'cmd-merge', label: 'MERGE VISIBLE', category: 'Command', run: () => void stampVisibleLayer() },
      { id: 'cmd-blur', label: 'APPLY BLUR / FILTERS', category: 'Command', shortcut: 'Alt+Shift+F', run: onOpenFilterGallery },
      { id: 'cmd-rot90', label: 'ROTATE 90 CW', category: 'Command', shortcut: 'Shift+R', run: () => updateTransform({ rotation90: ((tr.rotation90 + 90) % 360) as 0 | 90 | 180 | 270 }, 'Rotate +90°') },
      { id: 'cmd-fliph', label: 'FLIP HORIZONTAL', category: 'Command', shortcut: 'Shift+H', run: () => updateTransform({ flipH: !tr.flipH }, 'Flip Horizontal') },
      { id: 'cmd-select-all', label: 'SELECT ALL', category: 'Command', shortcut: 'Ctrl+A', run: () => setSelection({ x: 0, y: 0, width: 1, height: 1, shape: 'rect' }) },
      { id: 'cmd-invert', label: 'INVERT SELECTION', category: 'Command', shortcut: 'Ctrl+Shift+I', run: invertActiveSelection },
      { id: 'cmd-rulers', label: 'TOGGLE RULERS', category: 'Command', shortcut: 'Ctrl+R', run: () => setShowRulers(!showRulers) },
      { id: 'cmd-grid', label: 'TOGGLE GRID', category: 'Command', run: onToggleGrid },
      { id: 'cmd-fit', label: 'FIT TO SCREEN', category: 'Command', shortcut: 'Ctrl+0', run: () => { setZoom(1); setPan({ x: 0, y: 0 }); } },
      { id: 'cmd-toolbars', label: 'TOOLBAR MANAGER', category: 'Command', run: onOpenToolbarManager },
      { id: 'cmd-settings', label: 'PREFERENCES / THEME', category: 'Command', run: () => setSettingsModalOpen(true) },
      { id: 'cmd-shortcuts', label: 'KEYBOARD SHORTCUTS', category: 'Command', shortcut: '?', run: () => setShortcutsModalOpen(true) },
      // Tools
      { id: 'tool-move', label: 'Tool: Move', category: 'Tool', shortcut: 'V', run: () => setActiveTool('move') },
      { id: 'tool-brush', label: 'Tool: Brush', category: 'Tool', shortcut: 'B', run: () => setActiveTool('brush') },
      { id: 'tool-crop', label: 'Tool: Crop', category: 'Tool', shortcut: 'C', run: () => setActiveTool('crop') },
      { id: 'tool-text', label: 'Tool: Text', category: 'Tool', shortcut: 'T', run: () => setActiveTool('text') },
      { id: 'tool-eraser', label: 'Tool: Eraser', category: 'Tool', shortcut: 'E', run: () => setActiveTool('eraser') },
      { id: 'tool-wand', label: 'Tool: Magic Wand', category: 'Tool', shortcut: 'W', run: () => setActiveTool('magic-wand') },
      { id: 'tool-lasso', label: 'Tool: Lasso', category: 'Tool', shortcut: 'L', run: () => setActiveTool('lasso') },
      { id: 'tool-pen', label: 'Tool: Pen', category: 'Tool', shortcut: 'P', run: () => setActiveTool('pen') },
      { id: 'tool-shape', label: 'Tool: Shape', category: 'Tool', shortcut: 'U', run: () => setActiveTool('shape') },
      // Panels
      ...ALL_STUDIO_PANELS.map((p) => ({
        id: `panel-${p.id}`,
        label: `Panel: ${p.label}`,
        category: 'Panel' as const,
        run: () => {
          setRightPanelCollapsed(false);
          setRightPanelTab(p.id);
        },
      })),
    ];
    return list;
  }, [
    activeDoc,
    addLayer,
    duplicateLayer,
    groupSelectedLayer,
    invertActiveSelection,
    stampVisibleLayer,
    onOpenFilterGallery,
    onOpenToolbarManager,
    onToggleGrid,
    openPrintModal,
    saveCurrentProject,
    setActiveTool,
    setCanvasSizeModalOpen,
    setExportModalOpen,
    setImageSizeModalOpen,
    setNewDocModalOpen,
    setPan,
    setRightPanelCollapsed,
    setRightPanelTab,
    setSelection,
    setSettingsModalOpen,
    setShortcutsModalOpen,
    setShowRulers,
    setZoom,
    showRulers,
    updateTransform,
  ]);

  const suggestions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return commands.slice(0, 8);
    return commands.filter((c) => c.label.toLowerCase().includes(q) || c.category.toLowerCase().includes(q)).slice(0, 8);
  }, [commands, query]);

  const runCommand = (item: CommandItem) => {
    item.run();
    const nextHistory = [item.label, ...history.filter((h) => h !== item.label)].slice(0, 12);
    setHistory(nextHistory);
    try {
      localStorage.setItem(HISTORY_KEY, JSON.stringify(nextHistory));
    } catch {
      // ignore quota
    }
    setQuery('');
    setOpen(false);
    setHistoryIdx(-1);
    showToast(`> ${item.label}`);
  };

  return (
    <div className="relative h-6 px-2 flex items-center gap-2 border-t border-[var(--ps-panel-border)] bg-[var(--ps-panel-input)] text-[10px] shrink-0 select-none">
      <div className="flex items-center gap-1 text-sky-400 font-mono-nums font-semibold shrink-0">
        <Command className="w-3 h-3" />
        <span>&gt;</span>
      </div>

      <input
        ref={inputRef}
        type="text"
        value={query}
        onFocus={() => setOpen(true)}
        onBlur={() => window.setTimeout(() => setOpen(false), 160)}
        onChange={(e) => {
          setQuery(e.target.value);
          setSelectedIdx(0);
          setOpen(true);
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') {
            e.preventDefault();
            setSelectedIdx((i) => Math.min(suggestions.length - 1, i + 1));
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            if (query === '' && history.length > 0) {
              const next = Math.min(history.length - 1, historyIdx + 1);
              setHistoryIdx(next);
              setQuery(history[next]);
            } else {
              setSelectedIdx((i) => Math.max(0, i - 1));
            }
          } else if (e.key === 'Enter' && suggestions[selectedIdx]) {
            e.preventDefault();
            runCommand(suggestions[selectedIdx]);
          } else if (e.key === 'Escape') {
            setOpen(false);
            inputRef.current?.blur();
          }
        }}
        aria-label="Universal Command and Search Bar"
        placeholder="Type command, tool, or panel (e.g. OPEN IMAGE, RESIZE, LAYER) · Ctrl+K"
        className="flex-1 min-w-0 bg-transparent text-[10px] font-mono-nums text-[var(--ps-panel-text)] placeholder:text-[var(--ps-panel-muted)]/60 outline-none"
      />

      <div className="hidden md:flex items-center gap-1.5 text-[var(--ps-panel-muted)] shrink-0">
        <History className="w-2.5 h-2.5" />
        {history.slice(0, 3).map((h) => (
          <button
            key={h}
            type="button"
            onClick={() => {
              const match = commands.find((c) => c.label === h);
              if (match) runCommand(match);
            }}
            className="px-1.5 py-0.25 rounded-xs bg-white/5 hover:bg-white/10 font-mono-nums text-[9px] truncate max-w-[110px]"
            title={`Run recent command: ${h}`}
          >
            {h}
          </button>
        ))}
        <Search className="w-2.5 h-2.5 ml-1" />
        <span className="font-mono-nums text-[9px]">Ctrl+K</span>
      </div>

      {open && suggestions.length > 0 && (
        <div
          role="listbox"
          aria-label="Command Suggestions"
          className="ps-menu absolute bottom-6 left-2 w-[360px] max-w-[92vw] rounded-md border border-[var(--ps-panel-border-strong)] shadow-2xl py-1 z-[120] max-h-60 overflow-y-auto"
        >
          {suggestions.map((item, idx) => (
            <button
              key={item.id}
              type="button"
              role="option"
              aria-selected={idx === selectedIdx}
              onMouseDown={(e) => {
                e.preventDefault();
                runCommand(item);
              }}
              className={`w-full px-3 py-1.5 text-left flex items-center justify-between gap-2 text-[11px] transition-colors ${
                idx === selectedIdx ? 'bg-sky-500 text-white' : 'text-[var(--ps-panel-text)] hover:bg-white/10'
              }`}
            >
              <span className="flex items-center gap-2 min-w-0">
                <span className="text-[9px] uppercase px-1 rounded-xs bg-black/20 font-semibold shrink-0">
                  {item.category}
                </span>
                <span className="truncate font-mono-nums">{item.label}</span>
              </span>
              {item.shortcut && (
                <span className="text-[9px] font-mono-nums opacity-75 shrink-0">{item.shortcut}</span>
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
