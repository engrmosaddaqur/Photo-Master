import { useCallback, useEffect, useState } from 'react';
import {
  listRecoveryCheckpoints,
  RECOVERY_STORAGE_KEY,
  RecoveryCheckpoint,
} from '../services/recoveryStore';

const LOCAL_EVENT_NAME = 'photomaster-recovery-updated';

/** Notifies other components inside the same tab that local recovery checkpoints changed. */
export function notifyRecoveryCheckpointsChanged(): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(LOCAL_EVENT_NAME));
}

/**
 * Keeps offline crash-recovery checkpoints synchronized across browser tabs
 * (via `storage` events) and across components within the same tab.
 */
export function useRecoveryCheckpointsSync() {
  const [checkpoints, setCheckpoints] = useState<RecoveryCheckpoint[]>(() =>
    listRecoveryCheckpoints()
  );

  const refresh = useCallback(() => {
    setCheckpoints(listRecoveryCheckpoints());
  }, []);

  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === null || e.key === RECOVERY_STORAGE_KEY) {
        refresh();
      }
    };
    const onLocal = () => refresh();
    window.addEventListener('storage', onStorage);
    window.addEventListener(LOCAL_EVENT_NAME, onLocal);
    return () => {
      window.removeEventListener('storage', onStorage);
      window.removeEventListener(LOCAL_EVENT_NAME, onLocal);
    };
  }, [refresh]);

  return { checkpoints, refresh };
}
