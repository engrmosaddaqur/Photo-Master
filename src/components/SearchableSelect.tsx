import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Search, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';

export interface SearchableOption<T extends string = string> {
  value: T;
  label: string;
  description?: string;
  group?: string;
}

export interface SearchableSelectProps<T extends string = string> {
  value: T;
  options: SearchableOption<T>[];
  onChange: (value: T) => void;
  ariaLabel: string;
  placeholder?: string;
  searchPlaceholder?: string;
  className?: string;
  dropdownWidthClass?: string;
}

export function SearchableSelect<T extends string = string>({
  value,
  options,
  onChange,
  ariaLabel,
  placeholder = 'Select...',
  searchPlaceholder = 'Search...',
  className = '',
  dropdownWidthClass = 'w-60',
}: SearchableSelectProps<T>) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [activeIdx, setActiveIdx] = useState(0);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const searchRef = useRef<HTMLInputElement | null>(null);

  const selected = useMemo(
    () => options.find((opt) => opt.value === value) ?? null,
    [options, value]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter(
      (opt) =>
        opt.label.toLowerCase().includes(q) ||
        opt.description?.toLowerCase().includes(q) ||
        opt.group?.toLowerCase().includes(q)
    );
  }, [options, query]);

  useEffect(() => {
    if (!open) return;
    setActiveIdx(Math.max(0, filtered.findIndex((o) => o.value === value)));
    const timer = window.setTimeout(() => searchRef.current?.focus(), 0);
    const onDown = (e: MouseEvent) => {
      if (containerRef.current?.contains(e.target as Node)) return;
      setOpen(false);
      setQuery('');
    };
    window.addEventListener('mousedown', onDown);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('mousedown', onDown);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const commit = (option: SearchableOption<T>) => {
    onChange(option.value);
    setOpen(false);
    setQuery('');
  };

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <button
        type="button"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="h-6 px-2 rounded-xs border border-[var(--ws-border)] bg-[var(--ws-surface)] text-[11px] text-[var(--ws-text)] hover:border-sky-500/60 flex items-center justify-between gap-1.5 w-full max-w-[168px] transition-colors"
      >
        <span className="truncate">{selected?.label ?? placeholder}</span>
        <ChevronDown className="w-3 h-3 text-[var(--ws-muted)] shrink-0" />
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            key="searchable-select-popover"
            initial={{ opacity: 0, y: -4, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -4, scale: 0.97 }}
            transition={{ type: 'spring', stiffness: 460, damping: 34, mass: 0.65 }}
            className={`absolute top-full right-0 mt-1 z-[180] ${dropdownWidthClass} rounded-md border border-[var(--ws-border-strong)] bg-[var(--ws-menu)] text-[var(--ws-text)] shadow-2xl p-1.5`}
          >
            <div className="flex items-center gap-1.5 px-2 py-1 rounded-xs border border-[var(--ws-border)] bg-[var(--ws-surface)] mb-1.5">
              <Search className="w-3 h-3 text-[var(--ws-muted)] shrink-0" />
              <input
                ref={searchRef}
                type="text"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setActiveIdx(0);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowDown') {
                    e.preventDefault();
                    setActiveIdx((i) => Math.min(Math.max(0, filtered.length - 1), i + 1));
                  } else if (e.key === 'ArrowUp') {
                    e.preventDefault();
                    setActiveIdx((i) => Math.max(0, i - 1));
                  } else if (e.key === 'Enter' && filtered[activeIdx]) {
                    e.preventDefault();
                    commit(filtered[activeIdx]);
                  } else if (e.key === 'Escape') {
                    e.preventDefault();
                    setOpen(false);
                    setQuery('');
                  }
                }}
                placeholder={searchPlaceholder}
                aria-label={`${ariaLabel} filter`}
                className="flex-1 min-w-0 bg-transparent text-[11px] outline-none placeholder:text-[var(--ws-muted)]"
              />
              {query && (
                <button
                  type="button"
                  aria-label="Clear filter"
                  onClick={() => {
                    setQuery('');
                    setActiveIdx(0);
                    searchRef.current?.focus();
                  }}
                  className="text-[var(--ws-muted)] hover:text-[var(--ws-text)]"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>

            <div role="listbox" aria-label={ariaLabel} className="max-h-56 overflow-y-auto space-y-0.5">
              {filtered.length === 0 ? (
                <div className="px-2 py-3 text-center text-[11px] text-[var(--ws-muted)]">
                  No matching options
                </div>
              ) : (
                filtered.map((opt, idx) => {
                  const isSelected = opt.value === value;
                  const isActive = idx === activeIdx;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      onMouseEnter={() => setActiveIdx(idx)}
                      onClick={() => commit(opt)}
                      className={`w-full px-2 py-1.5 rounded-xs flex items-start gap-2 text-left transition-colors ${
                        isActive ? 'bg-sky-500 text-white' : 'hover:bg-[var(--ws-hover)]'
                      }`}
                    >
                      <span className="w-3.5 h-3.5 mt-0.5 flex items-center justify-center shrink-0">
                        {isSelected ? (
                          <Check className={`w-3 h-3 ${isActive ? 'text-white' : 'text-sky-400'}`} />
                        ) : null}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="text-[11px] font-medium truncate">{opt.label}</div>
                        {opt.description && (
                          <div
                            className={`text-[10px] truncate ${
                              isActive ? 'text-white/80' : 'text-[var(--ws-muted)]'
                            }`}
                          >
                            {opt.description}
                          </div>
                        )}
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
