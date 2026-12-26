/**
 * Local Keyboard Shortcut Customizer
 * Persists user-remapped shortcut key combinations in localStorage with
 * normalization, conflict detection, and single/global reset helpers.
 */

export const CUSTOM_SHORTCUTS_STORAGE_KEY = 'photomaster_custom_shortcuts_v1';

export type CustomShortcutMap = Record<string, string[]>;

export interface ShortcutLookupItem {
  id: string;
  action: string;
  keys: string[];
}

export function normalizeShortcutCombo(keys: string[]): string {
  return keys
    .map((k) =>
      k
        .trim()
        .toLowerCase()
        .replace(/^ctrl\s*\/\s*cmd$/, 'ctrl')
        .replace(/^command|meta|cmd$/, 'ctrl')
        .replace(/^control$/, 'ctrl')
        .replace(/^option$/, 'alt')
    )
    .filter(Boolean)
    .join('+');
}

export function loadCustomShortcuts(): CustomShortcutMap {
  try {
    if (typeof localStorage === 'undefined') return {};
    const raw = localStorage.getItem(CUSTOM_SHORTCUTS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const clean: CustomShortcutMap = {};
    for (const [id, val] of Object.entries(parsed)) {
      if (Array.isArray(val) && val.every((x) => typeof x === 'string' && x.trim().length > 0)) {
        clean[id] = val.map((x) => x.trim());
      }
    }
    return clean;
  } catch {
    return {};
  }
}

function persistCustomShortcuts(map: CustomShortcutMap): void {
  try {
    if (typeof localStorage === 'undefined') return;
    if (Object.keys(map).length === 0) {
      localStorage.removeItem(CUSTOM_SHORTCUTS_STORAGE_KEY);
    } else {
      localStorage.setItem(CUSTOM_SHORTCUTS_STORAGE_KEY, JSON.stringify(map));
    }
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('photomaster:shortcuts-updated', { detail: map }));
    }
  } catch {
    // Ignore storage quota or private-mode restrictions
  }
}

export function saveCustomShortcut(id: string, keys: string[]): CustomShortcutMap {
  const cleanKeys = keys.map((k) => k.trim()).filter(Boolean);
  const current = loadCustomShortcuts();
  if (cleanKeys.length === 0) {
    return current;
  }
  const next: CustomShortcutMap = {
    ...current,
    [id]: cleanKeys,
  };
  persistCustomShortcuts(next);
  return next;
}

export function resetCustomShortcut(id: string): CustomShortcutMap {
  const current = loadCustomShortcuts();
  if (!(id in current)) return current;
  const next: CustomShortcutMap = { ...current };
  delete next[id];
  persistCustomShortcuts(next);
  return next;
}

export function resetAllCustomShortcuts(): CustomShortcutMap {
  persistCustomShortcuts({});
  return {};
}

export function resolveEffectiveShortcutKeys(
  item: ShortcutLookupItem,
  customMap: CustomShortcutMap
): string[] {
  const override = customMap[item.id];
  return override && override.length > 0 ? override : item.keys;
}

/**
 * Returns the first other shortcut definition whose active key combination
 * collides with the proposed `keys` for shortcut `id`, or `null` if unique.
 */
export function findShortcutConflict(
  id: string,
  keys: string[],
  baseList: ShortcutLookupItem[],
  customMap: CustomShortcutMap = loadCustomShortcuts()
): ShortcutLookupItem | null {
  const candidate = normalizeShortcutCombo(keys);
  if (!candidate) return null;

  for (const item of baseList) {
    if (item.id === id) continue;
    const effective = resolveEffectiveShortcutKeys(item, customMap);
    if (normalizeShortcutCombo(effective) === candidate) {
      return item;
    }
  }
  return null;
}

/**
 * Converts a browser KeyboardEvent into a human-readable key token array
 * matching the format used by KEYBOARD_SHORTCUTS (e.g. ['Ctrl / Cmd', 'Shift', 'B']).
 * Returns `null` if only a modifier key was pressed.
 */
export function formatComboFromKeyboardEvent(e: {
  key: string;
  ctrlKey?: boolean;
  metaKey?: boolean;
  altKey?: boolean;
  shiftKey?: boolean;
}): string[] | null {
  const rawKey = e.key;
  if (!rawKey) return null;
  if (
    rawKey === 'Control' ||
    rawKey === 'Shift' ||
    rawKey === 'Alt' ||
    rawKey === 'Meta'
  ) {
    return null;
  }

  const parts: string[] = [];
  if (e.ctrlKey || e.metaKey) parts.push('Ctrl / Cmd');
  if (e.altKey) parts.push('Alt');
  if (e.shiftKey) parts.push('Shift');

  let displayKey = rawKey;
  if (rawKey === ' ') displayKey = 'Space';
  else if (rawKey === 'Escape') displayKey = 'Esc';
  else if (rawKey === 'Delete') displayKey = 'Del';
  else if (rawKey === 'ArrowUp') displayKey = '↑';
  else if (rawKey === 'ArrowDown') displayKey = '↓';
  else if (rawKey === 'ArrowLeft') displayKey = '←';
  else if (rawKey === 'ArrowRight') displayKey = '→';
  else if (rawKey.length === 1) displayKey = rawKey.toUpperCase();

  parts.push(displayKey);
  return parts;
}
