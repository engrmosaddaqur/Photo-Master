import React, { useRef, useState } from 'react';
import { ArchiveRestore, Download, RotateCcw, Trash2, Upload } from 'lucide-react';
import {
  clearRecoveryCheckpoint,
  exportRecoveryBackupJson,
  importRecoveryCheckpoints,
  listRecoveryCheckpoints,
  RecoveryCheckpoint,
} from '../services/recoveryStore';
import { triggerBlobDownload } from '../export/exporter';

export interface RecoveryBackupsSectionProps {
  onRestoreCheckpoint?: (checkpoint: RecoveryCheckpoint) => boolean | void;
}

/**
 * Offline crash-recovery checkpoints & local JSON backup import/export/restore section.
 * Works entirely locally via localStorage with zero cloud dependency.
 */
export const RecoveryBackupsSection: React.FC<RecoveryBackupsSectionProps> = ({
  onRestoreCheckpoint,
}) => {
  const [checkpoints, setCheckpoints] = useState<RecoveryCheckpoint[]>(() =>
    listRecoveryCheckpoints()
  );
  const [statusMsg, setStatusMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const refresh = () => setCheckpoints(listRecoveryCheckpoints());

  const handleExportAll = () => {
    const json = exportRecoveryBackupJson();
    const blob = new Blob([json], { type: 'application/json' });
    const stamp = new Date().toISOString().slice(0, 10);
    triggerBlobDownload(blob, `photomaster-recovery-backup-${stamp}.json`);
    setStatusMsg({ kind: 'ok', text: `Exported ${checkpoints.length} checkpoint(s) to JSON.` });
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const result = importRecoveryCheckpoints(text);
      if (result.error) {
        setStatusMsg({ kind: 'err', text: result.error });
        return;
      }
      refresh();
      setStatusMsg({
        kind: 'ok',
        text: `Imported ${result.importedCount} recovery checkpoint(s).`,
      });
    } catch {
      setStatusMsg({ kind: 'err', text: 'Could not read the selected backup file.' });
    }
  };

  const handleRestore = (cp: RecoveryCheckpoint) => {
    if (!onRestoreCheckpoint) return;
    const restored = onRestoreCheckpoint(cp);
    if (restored !== false) {
      setStatusMsg({ kind: 'ok', text: `Restored checkpoint: ${cp.docName}` });
    }
  };

  const handleDeleteOne = (docId: string) => {
    clearRecoveryCheckpoint(docId);
    refresh();
  };

  const handleClearAll = () => {
    clearRecoveryCheckpoint();
    refresh();
    setStatusMsg(null);
  };

  return (
    <div
      data-testid="recovery-backups-section"
      className="pt-4 border-t border-[var(--ws-border)] space-y-2.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 font-semibold text-sm text-[var(--ws-text)]">
          <ArchiveRestore className="w-4 h-4 text-sky-400" />
          <span>Recovery &amp; Local Backups</span>
        </div>
        <div className="flex items-center gap-1.5">
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            aria-label="Import Recovery Backup JSON File"
            onChange={handleImportFile}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="px-2 py-1 rounded-[5px] border border-[var(--ws-border-strong)] hover:border-sky-400/60 hover:bg-sky-500/15 text-[var(--ws-text)] text-[11px] font-medium flex items-center gap-1 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-sky-400 transition-colors"
          >
            <Upload className="w-3 h-3 text-sky-400" />
            Import JSON
          </button>
          <button
            type="button"
            disabled={checkpoints.length === 0}
            onClick={handleExportAll}
            className="px-2.5 py-1 rounded-[5px] border border-sky-400/50 bg-sky-500/15 hover:bg-sky-500/25 text-sky-300 text-[11px] font-semibold flex items-center gap-1 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-sky-400 transition-colors"
          >
            <Download className="w-3 h-3" />
            Export JSON
          </button>
          {checkpoints.length > 0 && (
            <button
              type="button"
              onClick={handleClearAll}
              className="px-2 py-1 rounded-[5px] border border-[var(--ws-border)] hover:border-rose-500/60 hover:bg-rose-500/15 text-[var(--ws-muted)] hover:text-rose-300 text-[11px] font-medium focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-rose-400 transition-colors"
            >
              Clear All
            </button>
          )}
        </div>
      </div>

      {statusMsg && (
        <div
          role="status"
          className={`px-2.5 py-1.5 rounded-[5px] border text-[11px] ${
            statusMsg.kind === 'ok'
              ? 'border-sky-400/40 bg-sky-500/12 text-sky-200'
              : 'border-rose-400/45 bg-rose-500/15 text-rose-200'
          }`}
        >
          {statusMsg.text}
        </div>
      )}

      {checkpoints.length === 0 ? (
        <div className="p-3 rounded-md border border-[var(--ws-border)] bg-[var(--ps-panel-input,var(--ws-surface))] text-[11px] text-[var(--ws-muted)]">
          No rolling crash-recovery checkpoints saved yet. Edits autosave locally every few seconds.
        </div>
      ) : (
        <div className="rounded-md border border-[var(--ws-border)] bg-[var(--ps-panel-surface,var(--ws-surface))] divide-y divide-[var(--ws-border)]/70">
          {checkpoints.map((cp) => (
            <div
              key={cp.id}
              data-testid="recovery-checkpoint-row"
              className="px-2.5 py-2 flex items-center justify-between gap-2 text-[11px]"
            >
              <div className="min-w-0">
                <div className="font-medium text-[var(--ws-text)] truncate">{cp.docName}</div>
                <div className="font-mono-nums text-[10px] text-[var(--ws-muted)]">
                  {cp.width}×{cp.height} · {cp.layerCount} layers ·{' '}
                  {new Date(cp.savedAt).toLocaleString()}
                </div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                {onRestoreCheckpoint && (
                  <button
                    type="button"
                    aria-label={`Restore recovery checkpoint for ${cp.docName}`}
                    onClick={() => handleRestore(cp)}
                    className="px-2 py-1 rounded-[5px] border border-sky-400/50 bg-sky-500/15 hover:bg-sky-500/25 text-sky-200 text-[10px] font-medium flex items-center gap-1 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-sky-400 transition-colors"
                  >
                    <RotateCcw className="w-3 h-3" />
                    Restore
                  </button>
                )}
                <button
                  type="button"
                  aria-label={`Remove recovery checkpoint for ${cp.docName}`}
                  onClick={() => handleDeleteOne(cp.docId)}
                  className="p-1 rounded-[5px] text-[var(--ws-muted)] hover:text-rose-400 hover:bg-rose-500/15 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-rose-400 transition-colors shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
