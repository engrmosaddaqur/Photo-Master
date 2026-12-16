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

