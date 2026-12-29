import React, { useMemo, useRef, useState } from 'react';
import { ArchiveRestore, Download, RotateCcw, Trash2, Upload } from 'lucide-react';
import {
  clearRecoveryCheckpoint,
  exportRecoveryBackupJson,
  importRecoveryCheckpoints,
  RecoveryCheckpoint,
} from '../services/recoveryStore';
import {
  notifyRecoveryCheckpointsChanged,
  useRecoveryCheckpointsSync,
} from '../hooks/useRecoveryCheckpointsSync';
import { triggerBlobDownload } from '../export/exporter';
import { translate } from '../i18n/translations';
import {
  compactOldRecoveryCheckpoints,
  formatStorageBytes,
  getLocalStorageHealth,
} from '../services/localStorageHealth';
import { AppLanguage } from '../types/editor';

export interface RecoveryBackupsSectionProps {
  onRestoreCheckpoint?: (checkpoint: RecoveryCheckpoint) => boolean | void;
  language?: AppLanguage;
}

/**
 * Offline crash-recovery checkpoints & local JSON backup import/export/restore section.
 * Syncs live across tabs and shows a compact preview before applying a restore.
 */
export const RecoveryBackupsSection: React.FC<RecoveryBackupsSectionProps> = ({
  onRestoreCheckpoint,
  language = 'en',
}) => {
  const { checkpoints, refresh } = useRecoveryCheckpointsSync();
  const [confirmCp, setConfirmCp] = useState<RecoveryCheckpoint | null>(null);
  const [statusMsg, setStatusMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const storageHealth = useMemo(() => getLocalStorageHealth(), [checkpoints]);

  const handleCompactOld = () => {
    const removed = compactOldRecoveryCheckpoints(2);
    if (removed > 0) {
      refresh();
      notifyRecoveryCheckpointsChanged();
      setStatusMsg({ kind: 'ok', text: `Pruned ${removed} older recovery checkpoint(s).` });
    }
  };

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
      notifyRecoveryCheckpointsChanged();
      setStatusMsg({
        kind: 'ok',
        text: `Imported ${result.importedCount} recovery checkpoint(s).`,
      });
    } catch {
      setStatusMsg({ kind: 'err', text: 'Could not read the selected backup file.' });
    }
  };

  const executeRestore = (cp: RecoveryCheckpoint) => {
    if (!onRestoreCheckpoint) return;
    const restored = onRestoreCheckpoint(cp);
    setConfirmCp(null);
    if (restored !== false) {
      setStatusMsg({ kind: 'ok', text: `Restored checkpoint: ${cp.docName}` });
    }
  };

  const handleDeleteOne = (docId: string) => {
    clearRecoveryCheckpoint(docId);
    if (confirmCp?.docId === docId) setConfirmCp(null);
    refresh();
    notifyRecoveryCheckpointsChanged();
  };

  const handleClearAll = () => {
    clearRecoveryCheckpoint();
    setConfirmCp(null);
    refresh();
    notifyRecoveryCheckpointsChanged();
    setStatusMsg(null);
  };

  const getAdjustmentCount = (cp: RecoveryCheckpoint) =>
    Object.values(cp.manualAdjustments ?? {}).filter((v) => v !== undefined && v !== 0).length;

  return (
    <div
      data-testid="recovery-backups-section"
      className="pt-4 border-t border-[var(--ws-border)] space-y-2.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 font-semibold text-sm text-[var(--ws-text)]">
          <ArchiveRestore className="w-4 h-4 text-sky-400" />
          <span>{translate(language, 'recovery.title')}</span>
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
            {translate(language, 'recovery.importJson')}
          </button>
          <button
            type="button"
            disabled={checkpoints.length === 0}
            onClick={handleExportAll}
            className="px-2.5 py-1 rounded-[5px] border border-sky-400/50 bg-sky-500/15 hover:bg-sky-500/25 text-sky-300 text-[11px] font-semibold flex items-center gap-1 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-sky-400 transition-colors"
          >
            <Download className="w-3 h-3" />
            {translate(language, 'recovery.exportJson')}
          </button>
          {checkpoints.length > 0 && (
            <button
              type="button"
              onClick={handleClearAll}
              className="px-2 py-1 rounded-[5px] border border-[var(--ws-border)] hover:border-rose-500/60 hover:bg-rose-500/15 text-[var(--ws-muted)] hover:text-rose-300 text-[11px] font-medium focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-rose-400 transition-colors"
            >
              {translate(language, 'recovery.clearAll')}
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

      {confirmCp && (
        <div
          data-testid="recovery-restore-preview"
          className="p-2.5 rounded-md border border-sky-400/50 bg-[#0d1f33] flex flex-wrap items-center justify-between gap-2 text-[11px]"
        >
          <div className="min-w-0">
            <div className="font-semibold text-sky-200 truncate">{confirmCp.docName}</div>
            <div className="font-mono-nums text-[10px] text-[var(--ws-muted)]">
              {confirmCp.width}×{confirmCp.height} · {confirmCp.layerCount}{' '}
              {translate(language, 'drafting.layers').toLowerCase()} ·{' '}
              {getAdjustmentCount(confirmCp)} adj · preset: {confirmCp.activePresetId ?? 'None'}
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => executeRestore(confirmCp)}
              className="px-2.5 py-1 rounded-[5px] bg-[#0284c7] hover:bg-[#0ea5e9] border border-[#38bdf8]/70 text-white text-[10px] font-semibold focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-sky-300"
            >
              {translate(language, 'recovery.confirmRestore')}
            </button>
            <button
              type="button"
              onClick={() => setConfirmCp(null)}
              className="px-2 py-1 rounded-[5px] border border-[var(--ws-border-strong)] hover:bg-[var(--ws-hover)] text-[var(--ws-text)] text-[10px]"
            >
              {translate(language, 'recovery.cancel')}
            </button>
          </div>
        </div>
      )}

      {checkpoints.length === 0 ? (
        <div className="p-3 rounded-md border border-[var(--ws-border)] bg-[var(--ps-panel-input,var(--ws-surface))] text-[11px] text-[var(--ws-muted)]">
          {translate(language, 'recovery.empty')}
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
                    onClick={() => setConfirmCp(cp)}
                    className="px-2 py-1 rounded-[5px] border border-sky-400/50 bg-sky-500/15 hover:bg-sky-500/25 text-sky-200 text-[10px] font-medium flex items-center gap-1 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-sky-400 transition-colors"
                  >
                    <RotateCcw className="w-3 h-3" />
                    {translate(language, 'recovery.restore')}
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

      <div
        data-testid="local-storage-meter"
        className="p-2.5 rounded-md border border-[var(--ws-border)] bg-[var(--ps-panel-input,var(--ws-surface))] space-y-1.5 text-[10px]"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-medium text-[var(--ws-text)]">
            {translate(language, 'storage.title')}
          </span>
          <div className="flex items-center gap-2">
            <span className="font-mono-nums text-sky-300">
              {formatStorageBytes(storageHealth.totalBytes)} / ~5 MB ({storageHealth.usedPercent}%)
            </span>
            {checkpoints.length > 2 && (
              <button
                type="button"
                onClick={handleCompactOld}
                className="px-1.5 py-0.5 rounded-[4px] border border-sky-400/50 bg-sky-500/15 hover:bg-sky-500/25 text-sky-200 text-[10px] font-medium focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-sky-400 transition-colors"
              >
                {translate(language, 'storage.compact')}
              </button>
            )}
          </div>
        </div>
        <div
          role="progressbar"
          aria-label={translate(language, 'storage.title')}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(storageHealth.usedPercent)}
          className="h-1.5 w-full rounded-full bg-[var(--ws-border)] overflow-hidden"
        >
          <div
            className={`h-full rounded-full transition-all ${
              storageHealth.usedPercent >= 80 ? 'bg-rose-500' : 'bg-[#0ea5e9]'
            }`}
            style={{ width: `${Math.max(storageHealth.totalBytes > 0 ? 2 : 0, storageHealth.usedPercent)}%` }}
          />
        </div>
        {storageHealth.usedPercent >= 80 && (
          <div className="text-rose-300 text-[10px] font-medium">
            {translate(language, 'storage.nearLimit')}
          </div>
        )}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 font-mono-nums text-[var(--ws-muted)]">
          <span>
            {translate(language, 'storage.recovery')}:{' '}
            {formatStorageBytes(storageHealth.categories.recoveryBytes)}
          </span>
          <span>
            {translate(language, 'storage.workspace')}:{' '}
            {formatStorageBytes(storageHealth.categories.workspaceBytes)}
          </span>
          <span>
            {translate(language, 'storage.prefs')}:{' '}
            {formatStorageBytes(storageHealth.categories.preferencesBytes)}
          </span>
          <span>
            {storageHealth.keyCount} {translate(language, 'storage.keys')}
          </span>
        </div>
      </div>
    </div>
  );
};
