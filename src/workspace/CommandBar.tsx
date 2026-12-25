import React, { useEffect, useMemo, useRef, useState } from 'react';
import { History, Search, Terminal } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';

export interface WorkspaceCommandEntry {
  id: string;
  command: string;
  label: string;
  category: 'Command' | 'Tool' | 'Panel' | 'Toolbar' | 'View';
  shortcut?: string;
  run: () => void;
}

const CMD_HISTORY_KEY = 'photomaster_command_history_v1';

interface CommandBarProps {
  visible: boolean;
  commands: WorkspaceCommandEntry[];
  inputRef: React.RefObject<HTMLInputElement | null>;
}

export const CommandBar: React.FC<CommandBarProps> = ({ visible, commands, inputRef }) => {
  const [query, setQuery] = useState('');
  const [focused, setFocused] = useState(false);
  const [activeIdx, setActiveIdx] = useState(0);
  const [history, setHistory] = useState<string[]>(() => {
    try {
      const raw = window.localStorage.getItem(CMD_HISTORY_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.slice(0, 8) : ['OPEN IMAGE', 'CREATE NEW LAYER', 'EXPORT PNG'];
    } catch {
      return ['OPEN IMAGE', 'CREATE NEW LAYER', 'EXPORT PNG'];
    }
  });
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!focused) return;
    const onDown = (e: MouseEvent) => {
      if (containerRef.current?.contains(e.target as Node)) return;
      setFocused(false);
    };
    window.addEventListener('mousedown', onDown);
    return () => window.removeEventListener('mousedown', onDown);
  }, [focused]);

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

  const executeEntry = (entry: WorkspaceCommandEntry) => {
    entry.run();
    const nextHistory = [entry.command, ...history.filter((h) => h !== entry.command)].slice(0, 6);
    setHistory(nextHistory);
    try {
      window.localStorage.setItem(CMD_HISTORY_KEY, JSON.stringify(nextHistory));
    } catch {
      // ignore storage errors
    }
    setQuery('');
    setActiveIdx(0);
    setFocused(false);
  };

  const runRecentLabel = (cmdText: string) => {
    const found = commands.find((c) => c.command.toLowerCase() === cmdText.toLowerCase());
    if (found) executeEntry(found);
    else {
      setQuery(cmdText);
      setFocused(true);
      inputRef.current?.focus();
    }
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
          setFocused(true);
          setActiveIdx(0);
        }}
        onChange={(e) => {
          setQuery(e.target.value);
          setFocused(true);
          setActiveIdx(0);
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') {
            e.preventDefault();
            setActiveIdx((i) => Math.min(suggestions.length - 1, i + 1));
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setActiveIdx((i) => Math.max(0, i - 1));
          } else if (e.key === 'Escape') {
            setFocused(false);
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

      {/* Recent Command History Chips */}
      <div className="hidden lg:flex items-center gap-1 shrink-0 text-[10px]">
        <History className="w-3 h-3 text-[var(--ws-muted)] mr-0.5" />
        {history.slice(0, 3).map((cmd) => (
          <motion.button
            key={cmd}
            type="button"
            whileTap={{ scale: 0.94 }}
            onClick={() => runRecentLabel(cmd)}
            className="px-1.5 py-0.5 rounded-xs border border-[var(--ws-border)] text-[var(--ws-muted)] hover:text-[var(--ws-text)] hover:bg-[var(--ws-hover)] font-mono-nums whitespace-nowrap transition-colors"
          >
            {cmd}
          </motion.button>
        ))}
      </div>

      <span className="hidden sm:inline-flex items-center gap-1 text-[10px] text-[var(--ws-muted)] font-mono-nums shrink-0 pl-1 border-l border-[var(--ws-border)]">
        <Search className="w-3 h-3" />
        <span>Ctrl+K</span>
      </span>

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
