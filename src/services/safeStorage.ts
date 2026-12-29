/**
 * Centralized quota-safe wrapper around browser localStorage.
 * Prevents crashes in restricted/private contexts and reports QuotaExceededError cleanly.
 */

export interface SafeStorageWriteResult {
  ok: boolean;
  quotaExceeded: boolean;
  error?: string;
}

export function getBrowserLocalStorage(): Storage | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}

export function isQuotaExceededError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as { name?: string; code?: number };
  return (
    e.name === 'QuotaExceededError' ||
    e.name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
    e.code === 22 ||
    e.code === 1014
  );
}

export function readSafeStorageString(
  key: string,
  storage?: Storage | null
): string | null {
  const store = storage !== undefined ? storage : getBrowserLocalStorage();
  if (!store) return null;
  try {
    return store.getItem(key);
  } catch {
    return null;
  }
}

export function readSafeStorageJson<T>(
  key: string,
  fallback: T,
  storage?: Storage | null
): T {
  const raw = readSafeStorageString(key, storage);
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function writeSafeStorageString(
  key: string,
  value: string,
  storage?: Storage | null
): SafeStorageWriteResult {
  const store = storage !== undefined ? storage : getBrowserLocalStorage();
  if (!store) {
    return { ok: false, quotaExceeded: false, error: 'Local storage unavailable' };
  }
  try {
    store.setItem(key, value);
    return { ok: true, quotaExceeded: false };
  } catch (err) {
    const quotaExceeded = isQuotaExceededError(err);
    return {
      ok: false,
      quotaExceeded,
      error: quotaExceeded
        ? 'Browser storage quota exceeded'
        : err instanceof Error
          ? err.message
          : 'Failed to write to local storage',
    };
  }
}

export function writeSafeStorageJson<T>(
  key: string,
  value: T,
  storage?: Storage | null
): SafeStorageWriteResult {
  try {
    return writeSafeStorageString(key, JSON.stringify(value), storage);
  } catch (err) {
    return {
      ok: false,
      quotaExceeded: false,
      error: err instanceof Error ? err.message : 'Failed to serialize storage payload',
    };
  }
}

export function removeSafeStorageKey(
  key: string,
  storage?: Storage | null
): boolean {
  const store = storage !== undefined ? storage : getBrowserLocalStorage();
  if (!store) return false;
  try {
    store.removeItem(key);
    return true;
  } catch {
    return false;
  }
}
