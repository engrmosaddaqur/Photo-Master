import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Keyboard, Search, X } from 'lucide-react';
import { useEditor } from '../state/EditorContext';
import { KEYBOARD_SHORTCUTS, ShortcutDefinition } from './GlobalShortcuts';

export function filterShortcuts(query: string, list: ShortcutDefinition[] = KEYBOARD_SHORTCUTS): ShortcutDefinition[] {
  const q = query.trim().toLowerCase();
  if (!q) return list;
  const tokens = q.split(/[\s+]+/).filter(Boolean);
  return list.filter((s) => {
    const haystack = [
      s.action,
      s.description,
      s.category,
      ...s.keys,
      s.keys.join('+'),
    ]
      .join(' ')
      .toLowerCase();
    return tokens.every((t) => haystack.includes(t));
  });
}

const CATEGORIES: ShortcutDefinition['category'][] = [
  'Editing & History',
  'Transform & Filters',
  'Canvas & Brush',
  'Selection & Crop',
  'Paint, Retouch & Vector',
  'Toolbars & Layout',
];

export const ShortcutsModal: React.FC = () => {
  const { shortcutsModalOpen, setShortcutsModalOpen } = useEditor();
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (shortcutsModalOpen) {
      setQuery('');
      const t = window.setTimeout(() => inputRef.current?.focus(), 30);
      return () => window.clearTimeout(t);
    }
  }, [shortcutsModalOpen]);

  const matched = useMemo(() => filterShortcuts(query), [query]);

  if (!shortcutsModalOpen) return null;

  return (
    <div
      onClick={() => setShortcutsModalOpen(false)}
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-3xl max-h-[85vh] rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 shadow-2xl flex flex-col overflow-hidden text-zinc-900 dark:text-zinc-100"
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-amber-500/15 text-amber-500 flex items-center justify-center">
              <Keyboard className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-display font-semibold">Keyboard Shortcuts</h2>
              <p className="text-xs text-zinc-500">
                Press <kbd className="px-1.5 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 font-mono-nums text-[10px]">?</kbd> anytime to toggle · <kbd className="px-1.5 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 font-mono-nums text-[10px]">Esc</kbd> to close
              </p>
            </div>
          </div>
          <button
            onClick={() => setShortcutsModalOpen(false)}
            className="p-1.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-500"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Search Input */}
        <div className="px-5 py-3 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/60 shrink-0">
          <div className="relative">
            <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={`Search ${KEYBOARD_SHORTCUTS.length} shortcuts (e.g. Undo, Crop, Ctrl, Export, B)...`}
              className="w-full pl-9 pr-3 py-2 rounded-xl bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-700 text-xs focus:outline-none focus:border-amber-500"
            />
          </div>
        </div>

        {/* Grouped Shortcuts Grid */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {matched.length === 0 ? (
            <div className="text-center py-10 text-xs text-zinc-500">
              No shortcuts match "{query}". Try searching for Undo, Export, Crop, or a key letter.
            </div>
          ) : (
            CATEGORIES.map((category) => {
              const items = matched.filter((s) => s.category === category);
              if (items.length === 0) return null;
              return (
                <div key={category} className="space-y-2">
                  <h3 className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                    {category} ({items.length})
                  </h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                    {items.map((item) => (
                      <div
                        key={item.id}
                        className="p-2.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950/50 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                            {item.action}
                          </div>
                          <div className="text-[11px] text-zinc-500 truncate">
                            {item.description}
                          </div>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          {item.keys.map((k, idx) => (
                            <React.Fragment key={k}>
                              {idx > 0 && <span className="text-[10px] text-zinc-400">+</span>}
                              <kbd className="px-2 py-0.5 rounded-md bg-white dark:bg-zinc-800 border border-zinc-300 dark:border-zinc-700 font-mono-nums text-[11px] font-medium text-zinc-800 dark:text-zinc-200 shadow-sm whitespace-nowrap">
                                {k}
                              </kbd>
                            </React.Fragment>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
