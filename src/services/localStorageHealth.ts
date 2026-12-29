import { RECOVERY_STORAGE_KEY } from './recoveryStore';
import {
  getBrowserLocalStorage,
  readSafeStorageString,
  removeSafeStorageKey,
  writeSafeStorageString,
} from './safeStorage';

export interface LocalStorageHealthReport {
  totalBytes: number;
  estimatedQuotaBytes: number;
  usedPercent: number;
  keyCount: number;
  categories: {
    recoveryBytes: number;
    workspaceBytes: number;
    preferencesBytes: number;
    otherBytes: number;
  };
}

export const ESTIMATED_LOCAL_STORAGE_QUOTA_BYTES = 5 * 1024 * 1024; // ~5 MB standard browser quota

function byteLengthOf(str: string): number {
  return str.length * 2; // UTF-16 code units in browser localStorage
}

export function getLocalStorageHealth(storage?: Storage | null): LocalStorageHealthReport {
  const store = storage !== undefined ? storage : getBrowserLocalStorage();

  const report: LocalStorageHealthReport = {
    totalBytes: 0,
    estimatedQuotaBytes: ESTIMATED_LOCAL_STORAGE_QUOTA_BYTES,
    usedPercent: 0,
    keyCount: 0,
    categories: {
      recoveryBytes: 0,
      workspaceBytes: 0,
      preferencesBytes: 0,
      otherBytes: 0,
    },
  };

  if (!store) return report;

  try {
    report.keyCount = store.length;
    for (let i = 0; i < store.length; i++) {
      const key = store.key(i);
      if (!key) continue;
      const value = store.getItem(key) ?? '';
      const bytes = byteLengthOf(key) + byteLengthOf(value);
      report.totalBytes += bytes;

      if (key === RECOVERY_STORAGE_KEY || key.includes('recovery')) {
        report.categories.recoveryBytes += bytes;
      } else if (
        key.includes('workspace') ||
        key.includes('window_state') ||
        key.includes('toolbar') ||
        key.includes('panel')
      ) {
        report.categories.workspaceBytes += bytes;
      } else if (
        key.includes('theme') ||
        key.includes('lang') ||
        key.includes('pref') ||
        key.includes('settings')
      ) {
        report.categories.preferencesBytes += bytes;
      } else {
        report.categories.otherBytes += bytes;
      }
    }
    report.usedPercent = Math.min(
      100,
      Number(((report.totalBytes / ESTIMATED_LOCAL_STORAGE_QUOTA_BYTES) * 100).toFixed(1))
    );
  } catch {
    // Ignore storage inspection failures
  }

  return report;
}

export function formatStorageBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

/**
 * Safely prunes older crash-recovery checkpoints down to `keepNewest`,
 * never modifying preferences, workspace layouts, or saved project files.
 */
export function compactOldRecoveryCheckpoints(
  keepNewest = 2,
  storage?: Storage | null
): number {
  const store = storage !== undefined ? storage : getBrowserLocalStorage();
  if (!store) return 0;

  try {
    const raw = readSafeStorageString(RECOVERY_STORAGE_KEY, store);
    if (!raw) return 0;
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length <= keepNewest) return 0;

    const sorted = [...parsed].sort((a, b) => {
      const ta = Date.parse((a as { savedAt?: string })?.savedAt ?? '') || 0;
      const tb = Date.parse((b as { savedAt?: string })?.savedAt ?? '') || 0;
      return tb - ta;
    });
    const kept = sorted.slice(0, Math.max(0, keepNewest));
    const removedCount = parsed.length - kept.length;
    if (kept.length === 0) {
      removeSafeStorageKey(RECOVERY_STORAGE_KEY, store);
      return removedCount;
    }
    const writeResult = writeSafeStorageString(
      RECOVERY_STORAGE_KEY,
      JSON.stringify(kept),
      store
    );
    return writeResult.ok ? removedCount : 0;
  } catch {
    return 0;
  }
}
