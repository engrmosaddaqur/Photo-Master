import React, { useEffect, useState } from 'react';

export interface NumericStepperInputProps {
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  onChange: (value: number) => void;
  ariaLabel: string;
  title?: string;
  disabled?: boolean;
  widthClass?: string;
  compact?: boolean;
  onCommit?: (value: number) => void;
}

function clampAndRound(val: number, min: number, max: number, step: number): number {
  const clamped = Math.min(max, Math.max(min, val));
  const decimals = (step.toString().split('.')[1] ?? '').length;
  return decimals > 0 ? Number(clamped.toFixed(decimals)) : Math.round(clamped);
}

/**
 * Clean numeric stepper control matching the compact [ value | ▲▼ ] spinner box.
 * Supports clicking ▲/▼ (Shift for 10×), typing directly, ArrowUp/ArrowDown, and mouse wheel scrubbing.
 */
export const NumericStepperInput: React.FC<NumericStepperInputProps> = ({
  value,
  min,
  max,
  step = 1,
  unit = '',
  onChange,
  ariaLabel,
  title,
  disabled = false,
  widthClass = 'w-[68px]',
  compact = false,
  onCommit,
}) => {
  const [draft, setDraft] = useState<string>(String(value));
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    if (!editing) {
      const next = String(value);
      setDraft((prev) => (prev === next ? prev : next));
    }
  }, [value, editing]);

  const applyValue = (nextRaw: number, commit = false) => {
    if (!Number.isFinite(nextRaw)) return;
    const next = clampAndRound(nextRaw, min, max, step);
    setDraft(String(next));
    onChange(next);
    if (commit) onCommit?.(next);
  };

  const stepBy = (dir: 1 | -1, large = false) => {
    if (disabled) return;
    const delta = step * (large ? 10 : 1) * dir;
    applyValue(value + delta, true);
  };

  const commitDraft = () => {
    setEditing(false);
    const parsed = parseFloat(draft.replace(/[^0-9.-]+/g, ''));
    if (Number.isFinite(parsed)) {
      applyValue(parsed, true);
    } else {
      setDraft(String(value));
    }
  };

  const heightClass = compact ? 'h-[22px]' : 'h-6';

  return (
    <div
      title={title ?? `${ariaLabel} (${min}${unit} – ${max}${unit}) · Scroll or ▲/▼ to adjust`}
      className={`inline-flex items-stretch ${widthClass} ${heightClass} rounded-[3px] border border-zinc-400/70 dark:border-[#5b5b5b] bg-white dark:bg-[#2a2a2c] overflow-hidden shrink-0 transition-colors focus-within:border-sky-500 ${
        disabled ? 'opacity-45 pointer-events-none' : ''
      }`}
    >
      <div className="flex-1 min-w-0 flex items-center pl-1.5 pr-1">
        <input
          type="text"
          inputMode="decimal"
          role="spinbutton"
          aria-label={ariaLabel}
          aria-valuemin={min}
          aria-valuemax={max}
          aria-valuenow={value}
          disabled={disabled}
          value={editing ? draft : `${value}${unit}`}
          onFocus={(e) => {
            setEditing(true);
            setDraft(String(value));
            e.target.select();
          }}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commitDraft}
          onKeyDown={(e) => {
            if (e.key === 'ArrowUp') {
              e.preventDefault();
              stepBy(1, e.shiftKey);
            } else if (e.key === 'ArrowDown') {
              e.preventDefault();
              stepBy(-1, e.shiftKey);
            } else if (e.key === 'Enter') {
              e.preventDefault();
              commitDraft();
              (e.target as HTMLInputElement).blur();
            } else if (e.key === 'Escape') {
              e.preventDefault();
              setEditing(false);
              setDraft(String(value));
              (e.target as HTMLInputElement).blur();
            }
          }}
          onWheel={(e) => {
            e.preventDefault();
            stepBy(e.deltaY < 0 ? 1 : -1, e.shiftKey);
          }}
          className="w-full min-w-0 bg-transparent text-right font-mono-nums text-[11px] font-medium text-zinc-900 dark:text-zinc-100 outline-none leading-none select-text"
        />
      </div>

      {/* Crisp stacked ▲/▼ stepper buttons modeled after user's reference screenshot */}
      <div className="w-[18px] shrink-0 flex flex-col border-l border-zinc-400/70 dark:border-[#5b5b5b] bg-zinc-100 dark:bg-[#f2f2f2]">
        <button
          type="button"
          tabIndex={-1}
          aria-label={`Increase ${ariaLabel}`}
          disabled={disabled || value >= max}
          onClick={(e) => stepBy(1, e.shiftKey)}
          className="flex-1 flex items-center justify-center hover:bg-zinc-300 dark:hover:bg-zinc-300 active:bg-zinc-400 disabled:opacity-35 transition-colors"
        >
          <svg
            viewBox="0 0 8 5"
            aria-hidden="true"
            className="w-[7px] h-[5px] text-zinc-800"
          >
            <path d="M4 0.5L7.2 4.3H0.8L4 0.5Z" fill="currentColor" />
          </svg>
        </button>
        <button
          type="button"
          tabIndex={-1}
          aria-label={`Decrease ${ariaLabel}`}
          disabled={disabled || value <= min}
          onClick={(e) => stepBy(-1, e.shiftKey)}
          className="flex-1 flex items-center justify-center hover:bg-zinc-300 dark:hover:bg-zinc-300 active:bg-zinc-400 disabled:opacity-35 transition-colors border-t border-zinc-300/80"
        >
          <svg
            viewBox="0 0 8 5"
            aria-hidden="true"
            className="w-[7px] h-[5px] text-zinc-800"
          >
            <path d="M4 4.5L0.8 0.7H7.2L4 4.5Z" fill="currentColor" />
          </svg>
        </button>
      </div>
    </div>
  );
};
