import { detectNativeHostKind, invokeTauriCommand } from './nativeBridge';

/**
 * Multi-monitor / detached panel window coordinator.
 *
 * When running inside a native Tauri v2 desktop shell, this delegates to Rust
 * IPC to open a real OS secondary window pinned to the target display.
 * On the web/iframe runtime, it gracefully avoids `window.open` and returns
 * `'in-app-floating'` so the caller keeps the panel in the full-screen floating layer.
 */

export interface DetachedPanelDescriptor {
  panelId: string;
  title: string;
  x?: number;
  y?: number;
  width?: number;
  height?: number;
}

export type PopOutResult = 'tauri-window' | 'in-app-floating';

export interface DisplayBoundsInfo {
  id: string;
  label: string;
  width: number;
  height: number;
  dpr: number;
  isExtended: boolean;
}

export function getPrimaryDisplayInfo(): DisplayBoundsInfo {
  if (typeof window === 'undefined') {
    return {
      id: 'primary',
      label: 'Primary Display',
      width: 1920,
      height: 1080,
      dpr: 1,
      isExtended: false,
    };
  }
  const scr = window.screen as unknown as {
    availWidth?: number;
    availHeight?: number;
    isExtended?: boolean;
  };
  return {
    id: 'primary',
    label: scr?.isExtended ? 'Multi-Monitor Desktop' : 'Primary Display',
    width: scr?.availWidth ?? window.innerWidth,
    height: scr?.availHeight ?? window.innerHeight,
    dpr: window.devicePixelRatio || 1,
    isExtended: Boolean(scr?.isExtended),
  };
}

export async function popOutPanelToSecondaryWindow(
  descriptor: DetachedPanelDescriptor
): Promise<PopOutResult> {
  if (detectNativeHostKind() === 'tauri') {
    const opened = await invokeTauriCommand<boolean>('open_detached_panel_window', {
      panelId: descriptor.panelId,
      title: descriptor.title,
      x: descriptor.x ?? 80,
      y: descriptor.y ?? 80,
      width: descriptor.width ?? 360,
      height: descriptor.height ?? 560,
    }).catch(() => false);
    if (opened) return 'tauri-window';
  }
  // Safe web/iframe fallback: keep detached panel inside the full-screen floating manager
  return 'in-app-floating';
}

export async function closeDetachedPanelWindow(panelId: string): Promise<boolean> {
  if (detectNativeHostKind() !== 'tauri') return false;
  const closed = await invokeTauriCommand<boolean>('close_detached_panel_window', {
    panelId,
  }).catch(() => false);
  return Boolean(closed);
}
