import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useModalEscape } from '../hooks/useModalEscape';
import { useAccessibleDialog } from '../hooks/useAccessibleDialog';
import { Download, Keyboard, RotateCcw, Search, X } from 'lucide-react';
import { useEditor } from '../state/EditorContext';
import { translate } from '../i18n/translations';
import { KEYBOARD_SHORTCUTS, ShortcutDefinition } from './GlobalShortcuts';
import {
  CustomShortcutMap,
  findShortcutConflict,
  formatComboFromKeyboardEvent,
  loadCustomShortcuts,
  resetAllCustomShortcuts,
  resetCustomShortcut,
  resolveEffectiveShortcutKeys,
  saveCustomShortcut,
} from '../services/shortcutCustomizer';
import { downloadShortcutsCheatSheet } from '../services/shortcutsCheatSheet';

export function filterShortcuts(
  query: string,
  list: ShortcutDefinition[] = KEYBOARD_SHORTCUTS
): ShortcutDefinition[] {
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
  const { shortcutsModalOpen, setShortcutsModalOpen, language } = useEditor();
  const [query, setQuery] = useState('');
  const [customMap, setCustomMap] = useState<CustomShortcutMap>(() => loadCustomShortcuts());
  const [recordingId, setRecordingId] = useState<string | null>(null);
  const [conflictNote, setConflictNote] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  useModalEscape(shortcutsModalOpen && !recordingId, () => setShortcutsModalOpen(false));
  const dialogRef = useAccessibleDialog<HTMLDivElement>(shortcutsModalOpen);

  useEffect(() => {
    if (shortcutsModalOpen) {
      setQuery('');
      setRecordingId(null);
      setConflictNote(null);
      setCustomMap(loadCustomShortcuts());
      const t = window.setTimeout(() => inputRef.current?.focus(), 30);
      return () => window.clearTimeout(t);
    }
  }, [shortcutsModalOpen]);

  useEffect(() => {
    if (!recordingId || !shortcutsModalOpen) return;

    const handleRecordKeyDown = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();

      if (e.key === 'Escape') {
        setRecordingId(null);
        setConflictNote(null);
        return;
      }

      const combo = formatComboFromKeyboardEvent(e);
      if (!combo) return;

      const conflict = findShortcutConflict(recordingId, combo, KEYBOARD_SHORTCUTS, customMap);
      if (conflict) {
        setConflictNote(`"${combo.join(' + ')}" is already assigned to "${conflict.action}".`);
        return;
      }

      const next = saveCustomShortcut(recordingId, combo);
      setCustomMap(next);
      setConflictNote(null);
      setRecordingId(null);
    };

    window.addEventListener('keydown', handleRecordKeyDown, true);
    return () => window.removeEventListener('keydown', handleRecordKeyDown, true);
  }, [recordingId, shortcutsModalOpen, customMap]);

  const effectiveShortcuts = useMemo(
    () =>
      KEYBOARD_SHORTCUTS.map((s) => ({
        ...s,
        keys: resolveEffectiveShortcutKeys(s, customMap),
      })),
    [customMap]
  );

  const matched = useMemo(
    () => filterShortcuts(query, effectiveShortcuts),
    [query, effectiveShortcuts]
  );

  const customCount = Object.keys(customMap).length;

  if (!shortcutsModalOpen) return null;

  return (
    <div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-label={translate(language, 'shortcuts.title')}
      onClick={() => setShortcutsModalOpen(false)}
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-3xl max-h-[85vh] rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 shadow-2xl flex flex-col overflow-hidden text-zinc-900 dark:text-zinc-100"
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-sky-500/15 text-sky-500 flex items-center justify-center">
              <Keyboard className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-display font-semibold">{translate(language, 'shortcuts.title')}</h2>
              <p className="text-xs text-zinc-500">
                Click any shortcut badge to remap · Press{' '}
                <kbd className="px-1.5 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 font-mono-nums text-[10px]">
                  Esc
                </kbd>{' '}
                to cancel recording
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {customCount > 0 && (
              <button
                type="button"
                onClick={() => {
                  setCustomMap(resetAllCustomShortcuts());
                  setConflictNote(null);
                  setRecordingId(null);
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-zinc-300 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-[11px] font-medium text-zinc-700 dark:text-zinc-200 cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                {translate(language, 'shortcuts.resetAll')} ({customCount})
              </button>
            )}
            <button
              type="button"
              onClick={() => downloadShortcutsCheatSheet(effectiveShortcuts, CATEGORIES)}
              aria-label="Download Printable Shortcuts Cheat Sheet"
              title="Download printable offline HTML cheat sheet"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-sky-500/40 bg-sky-500/10 hover:bg-sky-500/20 text-[11px] font-semibold text-sky-400 cursor-pointer"
            >
              <Download className="w-3 h-3" />
              {translate(language, 'shortcuts.cheatSheet')}
            </button>
            <button
              type="button"
              onClick={() => setShortcutsModalOpen(false)}
              aria-label={translate(language, 'shortcuts.close')}
              className="p-1.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-500 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Search Input + Conflict Banner */}
        <div className="px-5 py-3 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/60 shrink-0 space-y-2">
          <div className="relative">
            <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={translate(language, 'shortcuts.searchPlaceholder')}
              className="w-full pl-9 pr-3 py-2 rounded-xl bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-700 text-xs focus:outline-none focus:border-sky-500"
            />
          </div>
          {conflictNote && (
            <div
              role="alert"
              className="px-3 py-1.5 rounded-lg bg-sky-500/15 border border-sky-500/40 text-sky-700 dark:text-sky-300 text-[11px] font-medium"
            >
              {conflictNote}
            </div>
          )}
          {recordingId && !conflictNote && (
            <div className="px-3 py-1.5 rounded-lg bg-sky-500/15 border border-sky-500/40 text-sky-700 dark:text-sky-300 text-[11px] font-medium">
              Press any key combination to assign (Esc to cancel)...
            </div>
          )}
        </div>

        {/* Grouped Shortcuts Grid */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {matched.length === 0 ? (
            <div className="text-center py-10 text-xs text-zinc-500">
              No shortcuts match &ldquo;{query}&rdquo;. Try searching for Undo, Export, Crop, or a key letter.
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
                    {items.map((item) => {
                      const isCustomized = Boolean(customMap[item.id]);
                      const isRecording = recordingId === item.id;
                      return (
                        <div
                          key={item.id}
                          className={`p-2.5 rounded-xl border flex items-center justify-between gap-3 transition-colors ${
                            isRecording
                              ? 'border-sky-500 bg-sky-500/10'
                              : isCustomized
                              ? 'border-sky-500/50 bg-sky-500/5'
                              : 'border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950/50'
                          }`}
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
                            <button
                              type="button"
                              title="Click to remap shortcut"
                              onClick={() => {
                                setConflictNote(null);
                                setRecordingId((prev) => (prev === item.id ? null : item.id));
                              }}
                              className="flex items-center gap-1 px-1.5 py-0.5 rounded-lg hover:bg-zinc-200/70 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                            >
                              {isRecording ? (
                                <span className="px-2 py-0.5 rounded-md bg-sky-500 text-white text-[10px] font-semibold whitespace-nowrap">
                                  Press keys…
                                </span>
                              ) : (
                                item.keys.map((k, idx) => (
                                  <React.Fragment key={`${item.id}-${k}-${idx}`}>
                                    {idx > 0 && <span className="text-[10px] text-zinc-400">+</span>}
                                    <kbd className="px-2 py-0.5 rounded-md bg-white dark:bg-zinc-800 border border-zinc-300 dark:border-zinc-700 font-mono-nums text-[11px] font-medium text-zinc-800 dark:text-zinc-200 shadow-sm whitespace-nowrap">
                                      {k}
                                    </kbd>
                                  </React.Fragment>
                                ))
                              )}
                            </button>
                            {isCustomized && (
                              <button
                                type="button"
                                title="Reset to default shortcut"
                                aria-label={`Reset ${item.action} shortcut`}
                                onClick={() => {
                                  setCustomMap(resetCustomShortcut(item.id));
                                  setConflictNote(null);
                                }}
                                className="p-1 rounded-md text-zinc-400 hover:text-sky-500 hover:bg-zinc-200/60 dark:hover:bg-zinc-800 cursor-pointer"
                              >
                                <RotateCcw className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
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
