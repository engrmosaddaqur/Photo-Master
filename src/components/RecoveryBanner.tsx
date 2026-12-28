import React from 'react';
import { ArchiveRestore, RotateCcw, Settings, X } from 'lucide-react';
import { RecoveryCheckpoint } from '../services/recoveryStore';

export interface RecoveryBannerProps {
  checkpoint: RecoveryCheckpoint;
  totalCount: number;
  onRestore: (checkpoint: RecoveryCheckpoint) => void;
  onOpenBackups: () => void;
  onDismiss: () => void;
}

/**
 * Compact CAD Blueprint startup recovery bar shown when offline local
 * checkpoints exist from a previous session.
 */
export const RecoveryBanner: React.FC<RecoveryBannerProps> = ({
  checkpoint,
  totalCount,
  onRestore,
  onOpenBackups,
  onDismiss,
}) => (
  <div
    role="status"
    data-testid="recovery-banner"
    className="px-3 py-1.5 border-b border-sky-400/40 bg-[#0d1f33] text-[var(--ws-text)] flex flex-wrap items-center justify-between gap-2 text-[11px] shrink-0"
  >
    <div className="flex items-center gap-2 min-w-0">
      <ArchiveRestore className="w-3.5 h-3.5 text-sky-400 shrink-0" />
      <span className="truncate">
        <strong className="font-semibold text-sky-300">{totalCount}</strong> offline recovery{' '}
        {totalCount === 1 ? 'checkpoint' : 'checkpoints'} available — latest:{' '}
        <span className="font-mono-nums text-sky-200">{checkpoint.docName}</span>
      </span>
    </div>
    <div className="flex items-center gap-1.5 shrink-0">
      <button
        type="button"
        onClick={() => onRestore(checkpoint)}
        className="px-2 py-0.5 rounded-[5px] bg-[#0284c7] hover:bg-[#0ea5e9] border border-[#38bdf8]/70 text-white text-[11px] font-medium flex items-center gap-1 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-sky-300 transition-colors"
      >
        <RotateCcw className="w-3 h-3" />
        Restore Latest
      </button>
      <button
        type="button"
        onClick={onOpenBackups}
        className="px-2 py-0.5 rounded-[5px] border border-[var(--ws-border-strong)] hover:bg-[var(--ws-hover)] text-[var(--ws-text)] text-[11px] flex items-center gap-1 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-sky-400 transition-colors"
      >
        <Settings className="w-3 h-3" />
        Manage
      </button>
      <button
        type="button"
        aria-label="Dismiss Recovery Banner"
        onClick={onDismiss}
        className="p-0.5 rounded-[5px] text-[var(--ws-muted)] hover:text-[var(--ws-text)] hover:bg-[var(--ws-hover)] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-sky-400 transition-colors"
      >
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
  </div>
);
