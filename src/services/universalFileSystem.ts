import { ColorBitDepth } from '../types/editor';

export type UniversalRuntimeTarget = 'tauri-desktop' | 'capacitor-android' | 'pwa-installed' | 'web-browser';

export function detectUniversalRuntime(): UniversalRuntimeTarget {
  if (typeof window === 'undefined') return 'web-browser';
  const w = window as unknown as Record<string, unknown>;
  if ('__TAURI__' in w || '__TAURI_INTERNALS__' in w) {
    return 'tauri-desktop';
  }
  const cap = w.Capacitor as { isNativePlatform?: () => boolean } | undefined;
  if (cap?.isNativePlatform?.()) {
    return 'capacitor-android';
  }
  if (typeof window.matchMedia === 'function' && window.matchMedia('(display-mode: standalone)').matches) {
    return 'pwa-installed';
  }
  return 'web-browser';
}

export function estimateDocumentFootprintMb(
  width: number,
  height: number,
  layerCount = 1,
  bitDepth: ColorBitDepth = 8
): number {
  const bytesPerChannel = bitDepth === 32 ? 4 : bitDepth === 16 ? 2 : 1;
  const bytesPerPixel = 4 * bytesPerChannel;
  const totalBytes = Math.max(1, width) * Math.max(1, height) * bytesPerPixel * Math.max(1, layerCount);
  return Number((totalBytes / (1024 * 1024)).toFixed(2));
}

export async function saveBlobUniversally(blob: Blob, suggestedName: string): Promise<'fs-picker' | 'download-link'> {
  const w = typeof window !== 'undefined'
    ? (window as unknown as {
        showSaveFilePicker?: (opts: Record<string, unknown>) => Promise<{
          createWritable: () => Promise<{ write: (b: Blob) => Promise<void>; close: () => Promise<void> }>;
        }>;
      })
    : undefined;

  if (w?.showSaveFilePicker) {
    try {
      const handle = await w.showSaveFilePicker({ suggestedName });
      const writable = await handle.createWritable();
      await writable.write(blob);
      await writable.close();
      return 'fs-picker';
    } catch {
      // User cancelled or picker blocked inside iframe -> fall back cleanly to Blob URL download
    }
  }

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = suggestedName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
  return 'download-link';
}

export interface StylusPointerTelemetry {
  isPen: boolean;
  isEraserTail: boolean;
  pressure: number;
  tiltX: number;
  tiltY: number;
  twist: number;
}

export function readStylusPointerTelemetry(e: {
  pointerType?: string;
  buttons?: number;
  button?: number;
  pressure?: number;
  tiltX?: number;
  tiltY?: number;
  twist?: number;
}): StylusPointerTelemetry {
  const isPen = e.pointerType === 'pen';
  // Wintab / Windows Ink / Android Stylus tail eraser uses button 5 or buttons bitmask 32
  const isEraserTail = isPen && (e.buttons === 32 || e.button === 5);
  return {
    isPen,
    isEraserTail,
    pressure: typeof e.pressure === 'number' && e.pressure > 0 ? Math.min(1, e.pressure) : 0.75,
    tiltX: e.tiltX ?? 0,
    tiltY: e.tiltY ?? 0,
    twist: (e as { twist?: number }).twist ?? 0,
  };
}

// =========================================================================
// Virtual Workspace Directory & File Browser (localStorage-persisted)
// =========================================================================

export const VIRTUAL_FS_STORAGE_KEY = 'photomaster_vfs_v1';
export const VFS_ROOT_ID = 'root';

export interface VirtualFolderRecord {
  id: string;
  parentId: string | null;
  name: string;
  createdAt: number;
}

export interface VirtualFileRecord {
  id: string;
  folderId: string;
  name: string;
  ext: string;
  sizeBytes: number;
  updatedAt: number;
  projectId?: string;
}

export interface VirtualFsState {
  folders: VirtualFolderRecord[];
  files: VirtualFileRecord[];
}

export function sanitizeFsEntryName(raw: string): string {
  return raw
    .trim()
    .replace(/[\\/:*?"<>|]+/g, '-')
    .replace(/^\.+/, '')
    .slice(0, 80)
    .trim();
}

export function createDefaultVirtualFs(): VirtualFsState {
  const now = Date.now();
  return {
    folders: [
      { id: VFS_ROOT_ID, parentId: null, name: 'Workspace', createdAt: now },
      { id: 'folder-projects', parentId: VFS_ROOT_ID, name: 'Projects', createdAt: now },
      { id: 'folder-exports', parentId: VFS_ROOT_ID, name: 'Exports', createdAt: now },
      { id: 'folder-assets', parentId: VFS_ROOT_ID, name: 'Assets', createdAt: now },
      { id: 'folder-templates', parentId: VFS_ROOT_ID, name: 'Templates', createdAt: now },
    ],
    files: [],
  };
}

export function loadVirtualFs(): VirtualFsState {
  try {
    const raw = window.localStorage.getItem(VIRTUAL_FS_STORAGE_KEY);
    if (!raw) return createDefaultVirtualFs();
    const parsed = JSON.parse(raw) as Partial<VirtualFsState>;
    const folders = Array.isArray(parsed?.folders) ? parsed.folders : [];
    const files = Array.isArray(parsed?.files) ? parsed.files : [];
    if (!folders.some((f) => f.id === VFS_ROOT_ID)) {
      return createDefaultVirtualFs();
    }
    return { folders, files };
  } catch {
    return createDefaultVirtualFs();
  }
}

export function saveVirtualFs(state: VirtualFsState): void {
  try {
    window.localStorage.setItem(VIRTUAL_FS_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore storage quota errors
  }
}

export function getFolderBreadcrumbs(state: VirtualFsState, folderId: string): VirtualFolderRecord[] {
  const byId = new Map(state.folders.map((f) => [f.id, f]));
  const chain: VirtualFolderRecord[] = [];
  let cursor = byId.get(folderId) ?? byId.get(VFS_ROOT_ID);
  const visited = new Set<string>();
  while (cursor && !visited.has(cursor.id)) {
    visited.add(cursor.id);
    chain.unshift(cursor);
    cursor = cursor.parentId ? byId.get(cursor.parentId) : undefined;
  }
  return chain;
}

export function listFolderEntries(
  state: VirtualFsState,
  folderId: string
): { folders: VirtualFolderRecord[]; files: VirtualFileRecord[] } {
  const folders = state.folders
    .filter((f) => f.parentId === folderId)
    .sort((a, b) => a.name.localeCompare(b.name));
  const files = state.files
    .filter((f) => f.folderId === folderId)
    .sort((a, b) => b.updatedAt - a.updatedAt);
  return { folders, files };
}

export function createVirtualFolder(
  state: VirtualFsState,
  parentId: string,
  rawName: string
): { nextState: VirtualFsState; folder: VirtualFolderRecord | null; error?: string } {
  const name = sanitizeFsEntryName(rawName);
  if (!name) {
    return { nextState: state, folder: null, error: 'Enter a valid folder name.' };
  }
  const duplicate = state.folders.some(
    (f) => f.parentId === parentId && f.name.toLowerCase() === name.toLowerCase()
  );
  if (duplicate) {
    return { nextState: state, folder: null, error: `Folder "${name}" already exists here.` };
  }
  const folder: VirtualFolderRecord = {
    id: `folder-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    parentId,
    name,
    createdAt: Date.now(),
  };
  return {
    nextState: { ...state, folders: [...state.folders, folder] },
    folder,
  };
}

export function checkVirtualFileExists(
  state: VirtualFsState,
  folderId: string,
  filename: string
): VirtualFileRecord | undefined {
  const normalized = filename.trim().toLowerCase();
  return state.files.find(
    (f) => f.folderId === folderId && f.name.toLowerCase() === normalized
  );
}

export function upsertVirtualFile(
  state: VirtualFsState,
  folderId: string,
  filename: string,
  sizeBytes: number,
  projectId?: string
): VirtualFsState {
  const cleanName = sanitizeFsEntryName(filename) || 'Untitled.pmd';
  const dotIdx = cleanName.lastIndexOf('.');
  const ext = dotIdx >= 0 ? cleanName.slice(dotIdx).toLowerCase() : '';
  const now = Date.now();
  const existing = checkVirtualFileExists(state, folderId, cleanName);
  if (existing) {
    return {
      ...state,
      files: state.files.map((f) =>
        f.id === existing.id ? { ...f, name: cleanName, ext, sizeBytes, updatedAt: now, projectId: projectId ?? f.projectId } : f
      ),
    };
  }
  const record: VirtualFileRecord = {
    id: `file-${now}-${Math.random().toString(36).slice(2, 7)}`,
    folderId,
    name: cleanName,
    ext,
    sizeBytes,
    updatedAt: now,
    projectId,
  };
  return { ...state, files: [record, ...state.files] };
}

export function deleteVirtualFolder(state: VirtualFsState, folderId: string): VirtualFsState {
  if (folderId === VFS_ROOT_ID) return state;
  const toRemove = new Set<string>([folderId]);
  let added = true;
  while (added) {
    added = false;
    for (const f of state.folders) {
      if (f.parentId && toRemove.has(f.parentId) && !toRemove.has(f.id)) {
        toRemove.add(f.id);
        added = true;
      }
    }
  }
  return {
    folders: state.folders.filter((f) => !toRemove.has(f.id)),
    files: state.files.filter((f) => !toRemove.has(f.folderId)),
  };
}

export function matchesOpenExtensionFilter(filename: string, filter: 'all' | 'images' | 'projects' | 'raw-psd' | 'vector'): boolean {
  if (filter === 'all') return true;
  const lower = filename.toLowerCase();
  if (filter === 'projects') return /\.(pmd|pmaster|pmsync)$/.test(lower);
  if (filter === 'images') return /\.(png|jpe?g|webp|bmp|gif|tiff?)$/.test(lower);
  if (filter === 'raw-psd') return /\.(psd|dng|cr2|cr3|nef|arw|raf|orf|rw2|srw|pef)$/.test(lower);
  if (filter === 'vector') return /\.(svg|dxf)$/.test(lower);
  return true;
}
