import { useEffect, useRef } from 'react';

interface LaunchFileHandle {
  kind?: string;
  getFile: () => Promise<File>;
}

interface LaunchParamsLike {
  files?: LaunchFileHandle[];
}

interface LaunchQueueLike {
  setConsumer: (consumer: (launchParams: LaunchParamsLike) => void | Promise<void>) => void;
}

interface WindowWithLaunchQueue extends Window {
  launchQueue?: LaunchQueueLike;
}

/**
 * Consumes OS-launched files delivered via the PWA File Handling API (`window.launchQueue`),
 * matching the `.pmd`, `.pmaster`, `.pmdroplet`, and `.psd` manifest `file_handlers`.
 */
export function usePwaFileLaunchQueue(
  onLaunchFiles: (files: File[]) => void | Promise<void>,
  enabled = true
): void {
  const handlerRef = useRef(onLaunchFiles);
  handlerRef.current = onLaunchFiles;

  useEffect(() => {
    if (!enabled || typeof window === 'undefined') return;
    const win = window as WindowWithLaunchQueue;
    if (!win.launchQueue || typeof win.launchQueue.setConsumer !== 'function') return;

    win.launchQueue.setConsumer(async (launchParams) => {
      const handles = launchParams?.files ?? [];
      if (handles.length === 0) return;
      const resolved: File[] = [];
      for (const handle of handles) {
        if (handle && typeof handle.getFile === 'function') {
          try {
            resolved.push(await handle.getFile());
          } catch {
            // Skip unreadable OS handles without aborting remaining files
          }
        }
      }
      if (resolved.length > 0) {
        await handlerRef.current(resolved);
      }
    });
  }, [enabled]);
}
