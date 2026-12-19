/**
 * Offline Studio Bundle Packager (.pmpack)
 * Exports and imports portable JSON studio bundles containing custom presets,
 * brush presets, workspace layout presets, and action macros with strict validation.
 */

export const PMPACK_MAGIC = 'PHOTO_MASTER_PACK';
export const PMPACK_VERSION = 1;

export interface PmPackBundle {
  magic: typeof PMPACK_MAGIC;
  version: number;
  name: string;
  createdAt: string;
  author?: string;
  customPresets: Array<Record<string, unknown>>;
  customBrushes: Array<Record<string, unknown>>;
  workspacePresets: Array<Record<string, unknown>>;
  actions: Array<Record<string, unknown>>;
}

export function createPmPackBundle(input: {
  name: string;
  author?: string;
  customPresets?: Array<Record<string, unknown>>;
  customBrushes?: Array<Record<string, unknown>>;
  workspacePresets?: Array<Record<string, unknown>>;
  actions?: Array<Record<string, unknown>>;
}): PmPackBundle {
  return {
    magic: PMPACK_MAGIC,
    version: PMPACK_VERSION,
    name: input.name.trim() || 'Studio Bundle',
    createdAt: new Date().toISOString(),
    author: input.author?.trim() || undefined,
    customPresets: Array.isArray(input.customPresets) ? input.customPresets : [],
    customBrushes: Array.isArray(input.customBrushes) ? input.customBrushes : [],
    workspacePresets: Array.isArray(input.workspacePresets) ? input.workspacePresets : [],
    actions: Array.isArray(input.actions) ? input.actions : [],
  };
}

export function serializePmPackBundle(bundle: PmPackBundle): string {
  return JSON.stringify(bundle, null, 2);
}

export function parsePmPackBundle(rawJson: string): PmPackBundle {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    throw new Error('Invalid .pmpack file: unreadable JSON.');
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Invalid .pmpack file: expected bundle object.');
  }
  const obj = parsed as Record<string, unknown>;
  if (obj.magic !== PMPACK_MAGIC) {
    throw new Error('Invalid .pmpack file: unrecognized bundle signature.');
  }
  if (typeof obj.version !== 'number' || obj.version < 1 || obj.version > PMPACK_VERSION) {
    throw new Error(`Unsupported .pmpack version: ${String(obj.version)}.`);
  }

  const ensureArr = (v: unknown): Array<Record<string, unknown>> =>
    Array.isArray(v)
      ? v.filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === 'object')
      : [];

  return {
    magic: PMPACK_MAGIC,
    version: obj.version,
    name: typeof obj.name === 'string' && obj.name.trim() ? obj.name.trim() : 'Imported Studio Pack',
    createdAt: typeof obj.createdAt === 'string' ? obj.createdAt : new Date().toISOString(),
    author: typeof obj.author === 'string' ? obj.author : undefined,
    customPresets: ensureArr(obj.customPresets),
    customBrushes: ensureArr(obj.customBrushes),
    workspacePresets: ensureArr(obj.workspacePresets),
    actions: ensureArr(obj.actions),
  };
}

export function downloadPmPackBundle(bundle: PmPackBundle): void {
  if (typeof document === 'undefined' || typeof URL === 'undefined') return;
  const blob = new Blob([serializePmPackBundle(bundle)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${bundle.name.toLowerCase().replace(/[^a-z0-9_-]+/g, '-') || 'studio-pack'}.pmpack`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
