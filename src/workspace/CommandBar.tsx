import React, { useEffect, useMemo, useRef, useState } from 'react';
import { History, Search, Terminal, Trash2, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';

export interface WorkspaceCommandEntry {
  id: string;
  command: string;
  label: string;
  category: 'Command' | 'Tool' | 'Panel' | 'Toolbar' | 'View';
  shortcut?: string;
  run: () => void;
}

export interface CommandHistoryItem {
  command: string;
  executedAt: number;
}

export const CMD_HISTORY_KEY = 'photomaster_command_history_v1';
const MAX_COMMAND_HISTORY = 20;

interface CommandBarProps {
  visible: boolean;
  commands: WorkspaceCommandEntry[];
  inputRef: React.RefObject<HTMLInputElement | null>;
}

function loadCommandHistory(): CommandHistoryItem[] {
  try {
    const raw = window.localStorage.getItem(CMD_HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((item): CommandHistoryItem | null => {
        if (typeof item === 'string') {
          return { command: item, executedAt: Date.now() };
        }
        if (item && typeof item.command === 'string') {
          return {
            command: item.command,
            executedAt: typeof item.executedAt === 'number' ? item.executedAt : Date.now(),
          };
        }
        return null;
      })
      .filter((item): item is CommandHistoryItem => item !== null)
      .slice(0, MAX_COMMAND_HISTORY);
  } catch {
    return [];
  }
}

function formatHistoryTime(ts: number): string {
  try {
    return new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

export const CommandBar: React.FC<CommandBarProps> = ({ visible, commands, inputRef }) => {
  const [query, setQuery] = useState('');
  const [focused, setFocused] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [activeIdx, setActiveIdx] = useState(0);
  const [historyCursor, setHistoryCursor] = useState(-1);
  const [history, setHistory] = useState<CommandHistoryItem[]>(() => loadCommandHistory());
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!focused && !historyOpen) return;
    const onDown = (e: MouseEvent) => {
      if (containerRef.current?.contains(e.target as Node)) return;
      setFocused(false);
      setHistoryOpen(false);
    };
    window.addEventListener('mousedown', onDown);
    return () => window.removeEventListener('mousedown', onDown);
  }, [focused, historyOpen]);

  const suggestions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return commands.slice(0, 8);
    return commands
      .filter(
        (c) =>
          c.command.toLowerCase().includes(q) ||
          c.label.toLowerCase().includes(q) ||
          c.category.toLowerCase().includes(q)
      )
      .slice(0, 10);
  }, [commands, query]);

  if (!visible) return null;

  const persistHistory = (items: CommandHistoryItem[]) => {
    setHistory(items);
    try {
      window.localStorage.setItem(CMD_HISTORY_KEY, JSON.stringify(items));
    } catch {
      // ignore storage errors
    }
  };

  const executeEntry = (entry: WorkspaceCommandEntry) => {
    entry.run();
    const nextHistory: CommandHistoryItem[] = [
      { command: entry.command, executedAt: Date.now() },
      ...history.filter((h) => h.command !== entry.command),
    ].slice(0, MAX_COMMAND_HISTORY);
    persistHistory(nextHistory);
    setQuery('');
    setActiveIdx(0);
    setHistoryCursor(-1);
    setFocused(false);
    setHistoryOpen(false);
  };

  const runRecentLabel = (cmdText: string) => {
    const found = commands.find((c) => c.command.toLowerCase() === cmdText.toLowerCase());
    if (found) executeEntry(found);
    else {
      setQuery(cmdText);
      setHistoryOpen(false);
      setFocused(true);
      inputRef.current?.focus();
    }
  };

  const handleClearHistory = () => {
    persistHistory([]);
    setHistoryCursor(-1);
    setHistoryOpen(false);
  };

  return (
    <div
      ref={containerRef}
      aria-label="Command and Search Bar"
      className="relative h-8 px-2.5 border-t border-[var(--ws-border)] bg-[var(--ws-surface)] flex items-center gap-2 shrink-0 text-[11px] select-none"
    >
      <Terminal className="w-3.5 h-3.5 text-sky-400 shrink-0" />
      <span className="text-sky-400 font-mono-nums font-semibold shrink-0">&gt;</span>
      <input
        ref={inputRef}
        type="text"
        value={query}
        onFocus={() => {
          setHistoryOpen(false);
          setFocused(true);
          setActiveIdx(0);
        }}
        onChange={(e) => {
          setQuery(e.target.value);
          setHistoryCursor(-1);
          setHistoryOpen(false);
          setFocused(true);
          setActiveIdx(0);
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') {
            e.preventDefault();
            if (historyCursor >= 0) {
              const nextCursor = historyCursor - 1;
              setHistoryCursor(nextCursor);
              setQuery(nextCursor >= 0 ? history[nextCursor].command : '');
              return;
            }
            setActiveIdx((i) => Math.min(Math.max(0, suggestions.length - 1), i + 1));
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            if ((!query.trim() || historyCursor >= 0) && history.length > 0 && activeIdx === 0) {
              const nextCursor = Math.min(history.length - 1, historyCursor + 1);
              setHistoryCursor(nextCursor);
              setQuery(history[nextCursor].command);
              setFocused(true);
              return;
            }
            setActiveIdx((i) => Math.max(0, i - 1));
          } else if (e.key === 'Escape') {
            setFocused(false);
            setHistoryOpen(false);
            setHistoryCursor(-1);
            inputRef.current?.blur();
          } else if (e.key === 'Enter' && suggestions.length > 0) {
            e.preventDefault();
            executeEntry(suggestions[Math.min(activeIdx, suggestions.length - 1)]);
          }
        }}
        placeholder="Type command, tool, or panel (e.g. RESIZE IMAGE, APPLY BLUR, LAYERS)..."
        aria-label="Command input"
        className="flex-1 min-w-0 bg-transparent text-[var(--ws-text)] placeholder:text-[var(--ws-muted)] focus:outline-none font-mono-nums text-[11px]"
      />

      {/* Recent Command History Chips + Full History Popover Button */}
      <div className="flex items-center gap-1 shrink-0 text-[10px]">
        <div className="hidden lg:flex items-center gap-1">
          {history.slice(0, 3).map((item) => (
            <motion.button
              key={item.command}
              type="button"
              whileTap={{ scale: 0.94 }}
              onClick={() => runRecentLabel(item.command)}
              className="px-1.5 py-0.5 rounded-xs border border-[var(--ws-border)] text-[var(--ws-muted)] hover:text-[var(--ws-text)] hover:bg-[var(--ws-hover)] font-mono-nums whitespace-nowrap transition-colors"
            >
              {item.command}
            </motion.button>
          ))}
        </div>
        <button
          type="button"
          aria-label="Command History"
          aria-expanded={historyOpen}
          title={`Command History (${history.length})`}
          onClick={() => {
            setFocused(false);
            setHistoryOpen((o) => !o);
          }}
          className={`h-5 px-1.5 rounded-xs border flex items-center gap-1 transition-colors ${
            historyOpen
              ? 'border-sky-500/60 bg-sky-500/15 text-sky-400'
              : 'border-[var(--ws-border)] text-[var(--ws-muted)] hover:text-[var(--ws-text)] hover:bg-[var(--ws-hover)]'
          }`}
        >
          <History className="w-3 h-3" />
          <span className="font-mono-nums">{history.length}</span>
        </button>
      </div>

      <span className="hidden sm:inline-flex items-center gap-1 text-[10px] text-[var(--ws-muted)] font-mono-nums shrink-0 pl-1 border-l border-[var(--ws-border)]">
        <Search className="w-3 h-3" />
        <span>Ctrl+K</span>
      </span>

      {/* Command History Popover */}
      <AnimatePresence>
        {historyOpen && (
          <motion.div
            key="cmd-history-popover"
            role="dialog"
            aria-label="Command History"
            initial={{ opacity: 0, y: 8, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 6, scale: 0.98 }}
            transition={{ type: 'spring', stiffness: 480, damping: 36, mass: 0.65 }}
            className="absolute bottom-full right-2 mb-1 z-[165] w-80 max-w-[calc(100vw-1rem)] rounded-md border border-[var(--ws-border-strong)] bg-[var(--ws-menu)] text-[var(--ws-text)] shadow-2xl p-1.5 origin-bottom-right"
          >
            <div className="flex items-center justify-between px-1.5 pb-1.5 mb-1 border-b border-[var(--ws-border)]">
              <span className="text-[10px] font-semibold uppercase tracking-wide text-[var(--ws-muted)]">
                Command History ({history.length})
              </span>
              <div className="flex items-center gap-1">
                {history.length > 0 && (
                  <button
                    type="button"
                    aria-label="Clear Command History"
                    onClick={handleClearHistory}
                    className="px-1.5 py-0.5 rounded-xs text-[10px] text-rose-400 hover:bg-rose-500/15 flex items-center gap-1"
                  >
                    <Trash2 className="w-3 h-3" />
                    <span>Clear</span>
                  </button>
                )}
                <button
                  type="button"
                  aria-label="Close Command History"
                  onClick={() => setHistoryOpen(false)}
                  className="p-0.5 rounded-xs text-[var(--ws-muted)] hover:text-[var(--ws-text)] hover:bg-[var(--ws-hover)]"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            </div>
            {history.length === 0 ? (
              <div className="px-2 py-4 text-center text-[11px] text-[var(--ws-muted)]">
                No commands executed yet.
              </div>
            ) : (
              <div className="max-h-56 overflow-y-auto space-y-0.5">
                {history.map((item, idx) => (
                  <button
                    key={`${item.command}-${idx}`}
                    type="button"
                    onClick={() => runRecentLabel(item.command)}
                    className="w-full px-2 py-1.5 rounded-xs flex items-center justify-between gap-2 text-left text-[11px] hover:bg-sky-500 hover:text-white transition-colors"
                  >
                    <span className="font-mono-nums truncate">{item.command}</span>
                    <span className="text-[10px] opacity-65 font-mono-nums shrink-0">
                      {formatHistoryTime(item.executedAt)}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Auto-Suggestion Popover */}
      <AnimatePresence>
        {focused && suggestions.length > 0 && (
          <motion.div
            key="cmd-suggestions"
            role="listbox"
            aria-label="Command Suggestions"
            initial={{ opacity: 0, y: 8, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 6, scale: 0.98 }}
            transition={{ type: 'spring', stiffness: 480, damping: 36, mass: 0.65 }}
            className="absolute bottom-full left-2 mb-1 z-[165] w-full max-w-md rounded-md border border-[var(--ws-border-strong)] bg-[var(--ws-menu)] text-[var(--ws-text)] shadow-2xl p-1 max-h-64 overflow-y-auto space-y-0.5 origin-bottom-left"
          >
            {suggestions.map((entry, idx) => (
              <button
                key={entry.id}
                type="button"
                role="option"
                aria-selected={idx === activeIdx}
                onMouseEnter={() => setActiveIdx(idx)}
                onClick={() => executeEntry(entry)}
                className={`w-full px-2 py-1.5 rounded-xs flex items-center justify-between gap-2 text-left text-[11px] transition-colors ${
                  idx === activeIdx ? 'bg-sky-500 text-white' : 'hover:bg-[var(--ws-hover)]'
                }`}
              >
                <div className="min-w-0 flex items-center gap-2">
                  <span className="font-mono-nums font-semibold shrink-0">{entry.command}</span>
                  <span className={`truncate text-[10px] ${idx === activeIdx ? 'text-white/85' : 'text-[var(--ws-muted)]'}`}>
                    {entry.label}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0 text-[10px] font-mono-nums">
                  <span className={idx === activeIdx ? 'text-white/80' : 'text-[var(--ws-muted)]'}>{entry.category}</span>
                  {entry.shortcut && <span className="opacity-80">{entry.shortcut}</span>}
                </div>
              </button>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
