import { saveBlobUniversally } from './universalFileSystem';

export type NativeHostKind = 'tauri' | 'capacitor' | 'web';

export interface NativeFileMetadata {
  name: string;
  path: string;
  sizeBytes: number;
  extension: string;
  readonly: boolean;
}

interface TauriInternalsLike {
  invoke?: <T = unknown>(cmd: string, args?: Record<string, unknown>) => Promise<T>;
}

interface CapacitorLike {
  isNativePlatform?: () => boolean;
  getPlatform?: () => string;
}

function getTauriInternals(): TauriInternalsLike | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    __TAURI_INTERNALS__?: TauriInternalsLike;
    __TAURI__?: { core?: TauriInternalsLike };
  };
  if (w.__TAURI_INTERNALS__?.invoke) return w.__TAURI_INTERNALS__;
  if (w.__TAURI__?.core?.invoke) return w.__TAURI__.core;
  return null;
}

export function detectNativeHostKind(): NativeHostKind {
  if (typeof window === 'undefined') return 'web';
  if (getTauriInternals()) return 'tauri';
  const w = window as unknown as { Capacitor?: CapacitorLike };
  if (w.Capacitor?.isNativePlatform?.()) return 'capacitor';
  return 'web';
}

export function hasNativeDesktopFs(): boolean {
  return Boolean(getTauriInternals()?.invoke);
}

export async function invokeTauriCommand<T>(
  command: string,
  args?: Record<string, unknown>
): Promise<T | null> {
  const internals = getTauriInternals();
  if (!internals?.invoke) return null;
  return internals.invoke<T>(command, args);
}

export async function inspectNativeFile(filePath: string): Promise<NativeFileMetadata | null> {
  return invokeTauriCommand<NativeFileMetadata>('inspect_native_image_file', { path: filePath });
}

/**
 * Streams a native disk file progressively in 4 MB chunks via Rust IPC so
 * large RAW negatives or multi-layer PSDs never spike WebView IPC memory.
 */
export async function readNativeFileBytes(
  filePath: string,
  chunkSize = 4 * 1024 * 1024
): Promise<{ meta: NativeFileMetadata; bytes: Uint8Array } | null> {
  const meta = await inspectNativeFile(filePath);
  if (!meta) return null;

  const safeChunkSize = Math.max(64 * 1024, Math.min(16 * 1024 * 1024, Math.round(chunkSize)));
  const out = new Uint8Array(meta.sizeBytes);
  let offset = 0;

  while (offset < meta.sizeBytes) {
    const chunk = await invokeTauriCommand<number[]>('stream_read_binary_chunk', {
      path: meta.path,
      offset,
      length: safeChunkSize,
    });
    if (!chunk || chunk.length === 0) break;
    out.set(chunk, offset);
    offset += chunk.length;
  }

  return { meta, bytes: out };
}

function guessMimeFromExtension(ext: string): string {
  switch (ext.toLowerCase()) {
    case 'png':
    case 'apng':
      return 'image/png';
    case 'jpg':
    case 'jpeg':
      return 'image/jpeg';
    case 'webp':
      return 'image/webp';
    case 'gif':
      return 'image/gif';
    case 'svg':
      return 'image/svg+xml';
    case 'webm':
      return 'video/webm';
    case 'mp4':
      return 'video/mp4';
    case 'pdf':
      return 'application/pdf';
    default:
      return 'application/octet-stream';
  }
}

export async function readNativeLaunchFiles(): Promise<File[]> {
  if (!hasNativeDesktopFs()) return [];
  const paths = await invokeTauriCommand<string[]>('get_launch_file_paths');
  if (!Array.isArray(paths) || paths.length === 0) return [];

  const files: File[] = [];
  for (const p of paths.slice(0, 4)) {
    try {
      const loaded = await readNativeFileBytes(p);
      if (!loaded) continue;
      const mime = guessMimeFromExtension(loaded.meta.extension);
      const copy = new Uint8Array(loaded.bytes.byteLength);
      copy.set(loaded.bytes);
      files.push(new File([copy.buffer], loaded.meta.name, { type: mime }));
    } catch {
      // Ignore inaccessible CLI path without crashing launch
    }
  }
  return files;
}

export async function saveNativeBinaryOrDownload(
  blob: Blob,
  suggestedName: string,
  nativeTargetPath?: string
): Promise<'tauri-fs' | 'capacitor-share' | 'fs-picker' | 'download-link'> {
  if (nativeTargetPath && hasNativeDesktopFs()) {
    const ab = await blob.arrayBuffer();
    const bytes = Array.from(new Uint8Array(ab));
    const written = await invokeTauriCommand<number>('save_native_binary_file', {
      path: nativeTargetPath,
      data: bytes,
    });
    if (typeof written === 'number' && written >= 0) {
      return 'tauri-fs';
    }
  }

  if (
    detectNativeHostKind() === 'capacitor' &&
    typeof navigator !== 'undefined' &&
    typeof navigator.share === 'function'
  ) {
    try {
      const file = new File([blob], suggestedName, { type: blob.type || 'application/octet-stream' });
      const navWithShare = navigator as Navigator & {
        canShare?: (data: ShareData) => boolean;
      };
      if (!navWithShare.canShare || navWithShare.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title: suggestedName });
        return 'capacitor-share';
      }
    } catch {
      // User dismissed share sheet -> fall back to download/picker
    }
  }

  return saveBlobUniversally(blob, suggestedName);
}

export async function readPwaShareTargetFiles(): Promise<File[]> {
  if (typeof window === 'undefined') return [];
  try {
    const url = new URL(window.location.href);
    const hasShareStatus =
      url.searchParams.has('share-empty') || url.searchParams.has('share-error');
    if (url.searchParams.get('share-target') !== '1') {
      if (hasShareStatus) {
        url.searchParams.delete('share-empty');
        url.searchParams.delete('share-error');
        window.history.replaceState({}, '', url.toString());
      }
      return [];
    }
    if (typeof caches === 'undefined') {
      return [];
    }
    const cache = await caches.open('pmaster-share-target');
    const keys = await cache.keys();
    const files: File[] = [];
    for (const req of keys) {
      const resp = await cache.match(req);
      if (!resp) continue;
      const blob = await resp.blob();
      const headerName = resp.headers.get('X-Share-Filename');
      const fallbackName = req.url.split('/').pop() || 'shared-photo.png';
      const rawName = decodeURIComponent(headerName || fallbackName);
      files.push(new File([blob], rawName, { type: blob.type || resp.headers.get('Content-Type') || 'image/png' }));
      await cache.delete(req);
    }
    url.searchParams.delete('share-target');
    url.searchParams.delete('title');
    url.searchParams.delete('text');
    url.searchParams.delete('url');
    window.history.replaceState({}, '', url.toString());
    return files;
  } catch {
    return [];
  }
}

/**
 * Subscribes to native desktop CLI launches, Android Capacitor appUrlOpen intents,
 * and PWA Web Share Target payloads so shared photos/projects open directly in studio.
 */
export function registerNativeDeepLinkHandler(onFiles: (files: File[]) => void): () => void {
  if (typeof window === 'undefined') return () => {};
  let disposed = false;

  void readPwaShareTargetFiles().then((files) => {
    if (!disposed && files.length > 0) onFiles(files);
  });

  const w = window as unknown as {
    Capacitor?: {
      Plugins?: {
        App?: {
          addListener?: (
            event: string,
            cb: (payload: { url?: string }) => void
          ) => Promise<{ remove: () => void }> | { remove: () => void };
        };
      };
    };
  };

  let capRemove: (() => void) | null = null;
  const appPlugin = w.Capacitor?.Plugins?.App;
  if (appPlugin?.addListener) {
    try {
      const maybePromise = appPlugin.addListener('appUrlOpen', async (payload) => {
        if (disposed || !payload?.url) return;
        try {
          if (payload.url.startsWith('data:') || payload.url.startsWith('blob:') || payload.url.startsWith('http')) {
            const resp = await fetch(payload.url);
            const blob = await resp.blob();
            const fileName = payload.url.split('/').pop()?.split('?')[0] || 'shared-image.png';
            onFiles([new File([blob], fileName, { type: blob.type || 'image/png' })]);
          }
        } catch {
          // ignore unreadable intent payload
        }
      });
      if (maybePromise && typeof (maybePromise as Promise<{ remove: () => void }>).then === 'function') {
        void (maybePromise as Promise<{ remove: () => void }>).then((handle) => {
          if (disposed) handle.remove();
          else capRemove = handle.remove;
        });
      } else if (maybePromise && 'remove' in maybePromise) {
        capRemove = maybePromise.remove;
      }
    } catch {
      // Capacitor App plugin not installed in web build
    }
  }

  return () => {
    disposed = true;
    capRemove?.();
  };
}

