/**
 * Pure, framework-free viewport math & formatting helpers shared by canvas
 * stage components and the drafting status bar.
 */

export const MIN_ZOOM_LEVEL = 0.1;
export const MAX_ZOOM_LEVEL = 8;

export function clampZoomLevel(zoom: number, min = MIN_ZOOM_LEVEL, max = MAX_ZOOM_LEVEL): number {
  if (!Number.isFinite(zoom)) return 1;
  return Math.min(max, Math.max(min, Number(zoom.toFixed(2))));
}

export function computeFitZoomScale(
  docWidth: number,
  docHeight: number,
  viewportWidth: number,
  viewportHeight: number,
  paddingPx = 48
): number {
  if (docWidth <= 0 || docHeight <= 0 || viewportWidth <= 0 || viewportHeight <= 0) {
    return 1;
  }
  const availW = Math.max(32, viewportWidth - paddingPx * 2);
  const availH = Math.max(32, viewportHeight - paddingPx * 2);
  const fit = Math.min(availW / docWidth, availH / docHeight);
  return clampZoomLevel(fit);
}

export function screenDeltaToDocDelta(
  screenDx: number,
  screenDy: number,
  zoom: number
): { dx: number; dy: number } {
  const safeZoom = zoom > 0 && Number.isFinite(zoom) ? zoom : 1;
  return {
    dx: screenDx / safeZoom,
    dy: screenDy / safeZoom,
  };
}

export function estimateDocumentMemoryMb(
  width: number,
  height: number,
  bitDepth: number,
  layerCount: number
): string {
  if (width <= 0 || height <= 0) return '0.0';
  const bytesPerChannel = bitDepth >= 32 ? 4 : bitDepth >= 16 ? 2 : 1;
  const effectiveLayers = Math.max(1, layerCount);
  const bytes = width * height * 4 * bytesPerChannel * effectiveLayers;
  return (bytes / (1024 * 1024)).toFixed(1);
}

export function formatCursorCoordinate(value: number | undefined | null): string {
  if (typeof value !== 'number' || !Number.isFinite(value)) return '—';
  return String(Math.round(value));
}
