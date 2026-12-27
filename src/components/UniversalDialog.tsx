import React, { useEffect, useRef } from 'react';
import { RotateCcw, X } from 'lucide-react';

export interface UniversalDialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  icon?: React.ReactNode;
  maxWidthClass?: string;
  maxHeightClass?: string;
  footer?: React.ReactNode;
  children: React.ReactNode;
  testId?: string;
  ariaLabel?: string;
  closeOnBackdrop?: boolean;
  headerExtras?: React.ReactNode;
}

/**
 * Standardized PHOTO MASTER dialog shell.
 * Supports left-mouse click-and-hold dragging from the title bar (handled globally
 * by UniversalDialogManager), double-click header to re-center, and ESC to close.
 */
export const UniversalDialog: React.FC<UniversalDialogProps> = ({
  open,
  onClose,
  title,
  subtitle,
  icon,
  maxWidthClass = 'max-w-2xl',
  maxHeightClass = 'max-h-[90vh]',
  footer,
  children,
  testId,
  ariaLabel,
  closeOnBackdrop = true,
  headerExtras,
}) => {
  const cardRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [open, onClose]);

  if (!open) return null;

  const handleResetPosition = () => {
    const el = cardRef.current;
    if (!el) return;
    el.style.transform = '';
    el.dataset.pmOffsetX = '0';
    el.dataset.pmOffsetY = '0';
    el.classList.remove('pm-dialog-dragged');
  };

  return (
    <div
      className="fixed inset-0 z-[55] bg-black/65 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4"
      data-dialog-overlay="true"
      onMouseDown={(e) => {
        if (closeOnBackdrop && e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        ref={cardRef}
        role="dialog"
        aria-modal="true"
        aria-label={ariaLabel ?? title}
        data-testid={testId}
        data-dialog-window="true"
        className={`w-full ${maxWidthClass} ${maxHeightClass} rounded-2xl bg-white dark:bg-[#1f1f23] border border-zinc-200 dark:border-[#38383f] shadow-2xl overflow-hidden flex flex-col text-zinc-900 dark:text-zinc-100 studio-modal-enter`}
      >
        <header
          data-dialog-drag-handle="true"
          title="Drag with left mouse button to move · Double-click to center"
          className="pm-dialog-handle shrink-0 flex items-center justify-between gap-3 px-4 sm:px-5 py-3 border-b border-zinc-200 dark:border-[#33333a] bg-zinc-50 dark:bg-[#26262b]"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <span
              className="shrink-0 flex items-center text-zinc-400 dark:text-zinc-500"
              aria-hidden="true"
            >
              <span
                data-grip-line="true"
                className="block w-5 h-[2px] rounded-full bg-current"
              />
            </span>
            {icon && <span className="shrink-0">{icon}</span>}
            <div className="min-w-0">
              <h2 className="text-sm font-display font-semibold tracking-tight text-zinc-900 dark:text-zinc-100 truncate">
                {title}
              </h2>
              {subtitle && (
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                  {subtitle}
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0" data-no-dialog-drag="true">
            {headerExtras}
            <button
              type="button"
              onClick={handleResetPosition}
              title="Center window"
              aria-label="Center window"
              className="w-7 h-7 rounded-lg flex items-center justify-center text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100 hover:bg-zinc-200/70 dark:hover:bg-zinc-700/70 transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label={`Close ${title}`}
              className="w-7 h-7 rounded-lg flex items-center justify-center text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100 hover:bg-zinc-200/70 dark:hover:bg-zinc-700/70 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </header>

        <div className="flex-1 min-h-0 overflow-y-auto">{children}</div>

        {footer && (
          <footer className="shrink-0 border-t border-zinc-200 dark:border-[#33333a] bg-zinc-50 dark:bg-[#26262b] px-4 sm:px-5 py-3">
            {footer}
          </footer>
        )}
      </div>
    </div>
  );
};
