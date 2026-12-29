import { LayerItem } from '../types/editor';

export type LayerTypeFilter = 'all' | LayerItem['type'];

export interface LayerFilterOptions {
  query?: string;
  type?: LayerTypeFilter;
  visibleOnly?: boolean;
  lockedOnly?: boolean;
}

/**
 * Pure, reusable filter helper for searching and narrowing large layer stacks
 * by name, layer type, visibility, or lock state.
 */
export function filterLayers(layers: LayerItem[], options: LayerFilterOptions): LayerItem[] {
  const q = (options.query ?? '').trim().toLowerCase();
  const type = options.type ?? 'all';

  return layers.filter((layer) => {
    if (type !== 'all' && layer.type !== type) return false;
    if (options.visibleOnly && !layer.visible) return false;
    if (options.lockedOnly && !layer.locked) return false;
    if (q && !layer.name.toLowerCase().includes(q)) return false;
    return true;
  });
}
