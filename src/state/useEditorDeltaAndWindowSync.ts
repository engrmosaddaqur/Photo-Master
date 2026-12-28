import { useCallback, useEffect, useRef } from 'react';
import { ThemeMode, ToolId } from '../types/editor';
import {
  createMultiWindowSyncHub,
  MultiWindowSyncPayload,
} from '../services/multiWindowSync';
import {
  getRasterDeltaStackInfo,
  reconstructRasterHistoryAtCursor,
} from '../layers/rasterHistoryHelper';

export interface UseEditorDeltaAndWindowSyncArgs {
  activeDocId: string;
  selectedLayerId: string | null;
  activeTool: ToolId;
  brushColor: string;
  backgroundColor: string;
  brushSize: number;
  brushOpacity: number;
  theme: ThemeMode;
  onRemoteSelectLayer: (layerId: string | null) => void;
  onRemoteSelectDoc: (docId: string) => void;
  onRemoteActiveTool: (tool: ToolId) => void;
  onRemoteBrushColor: (color: string) => void;
  onRemoteBackgroundColor: (color: string) => void;
  onRemoteBrushSize: (size: number) => void;
  onRemoteBrushOpacity: (opacity: number) => void;
  onRemoteTheme: (theme: ThemeMode) => void;
  onRemoteLayerProps?: (layerId: string, patch: Record<string, unknown>) => void;
  onRemoteHistoryStep?: (direction: 'undo' | 'redo') => void;
}

/**
 * Modular hook connecting:
 *  1. Echo-safe BroadcastChannel multi-monitor sync across main and detached panel windows.
 *  2. OPFS/LRU binary delta-stack undo/redo cursor reconstruction helper for active raster layers.
 */
export function useEditorDeltaAndWindowSync(args: UseEditorDeltaAndWindowSyncArgs) {
  const applyingRemoteRef = useRef(false);
  const handlersRef = useRef(args);
  handlersRef.current = args;

  const hubRef = useRef<ReturnType<typeof createMultiWindowSyncHub> | null>(null);

  useEffect(() => {
    const hub = createMultiWindowSyncHub((payload: MultiWindowSyncPayload) => {
      applyingRemoteRef.current = true;
      try {
        const h = handlersRef.current;
        switch (payload.type) {
          case 'select-layer':
            h.onRemoteSelectLayer(payload.layerId);
            break;
          case 'select-doc':
            h.onRemoteSelectDoc(payload.docId);
            break;
          case 'active-tool':
            h.onRemoteActiveTool(payload.tool);
            break;
          case 'brush-color':
            h.onRemoteBrushColor(payload.color);
            break;
          case 'background-color':
            h.onRemoteBackgroundColor(payload.color);
            break;
          case 'brush-size':
            h.onRemoteBrushSize(payload.size);
            break;
          case 'brush-opacity':
            h.onRemoteBrushOpacity(payload.opacity);
            break;
          case 'theme':
            h.onRemoteTheme(payload.theme);
            break;
          case 'layer-props':
            h.onRemoteLayerProps?.(payload.layerId, payload.patch);
            break;
          case 'history-sync':
            h.onRemoteHistoryStep?.(payload.direction);
            break;
        }
      } finally {
        applyingRemoteRef.current = false;
      }
    });
    hubRef.current = hub;
    return () => {
      hub.dispose();
      hubRef.current = null;
    };
  }, []);

  const broadcastSafe = useCallback((payload: MultiWindowSyncPayload) => {
    if (applyingRemoteRef.current) return;
    hubRef.current?.broadcast(payload);
  }, []);

  // Broadcast core selection & style changes to peer windows (skip initial mount)
  const mountedRef = useRef(false);
  const prevRef = useRef({
    activeDocId: args.activeDocId,
    selectedLayerId: args.selectedLayerId,
    activeTool: args.activeTool,
    brushColor: args.brushColor,
    backgroundColor: args.backgroundColor,
    brushSize: args.brushSize,
    brushOpacity: args.brushOpacity,
    theme: args.theme,
  });

  useEffect(() => {
    const prev = prevRef.current;
    prevRef.current = {
      activeDocId: args.activeDocId,
      selectedLayerId: args.selectedLayerId,
      activeTool: args.activeTool,
      brushColor: args.brushColor,
      backgroundColor: args.backgroundColor,
      brushSize: args.brushSize,
      brushOpacity: args.brushOpacity,
      theme: args.theme,
    };
    if (!mountedRef.current) {
      mountedRef.current = true;
      return;
    }
    if (prev.activeDocId !== args.activeDocId) {
      broadcastSafe({ type: 'select-doc', docId: args.activeDocId });
    }
    if (prev.selectedLayerId !== args.selectedLayerId) {
      broadcastSafe({ type: 'select-layer', layerId: args.selectedLayerId });
    }
    if (prev.activeTool !== args.activeTool) {
      broadcastSafe({ type: 'active-tool', tool: args.activeTool });
    }
    if (prev.brushColor !== args.brushColor) {
      broadcastSafe({ type: 'brush-color', color: args.brushColor });
    }
    if (prev.backgroundColor !== args.backgroundColor) {
      broadcastSafe({ type: 'background-color', color: args.backgroundColor });
    }
    if (prev.brushSize !== args.brushSize) {
      broadcastSafe({ type: 'brush-size', size: args.brushSize });
    }
    if (prev.brushOpacity !== args.brushOpacity) {
      broadcastSafe({ type: 'brush-opacity', opacity: args.brushOpacity });
    }
    if (prev.theme !== args.theme) {
      broadcastSafe({ type: 'theme', theme: args.theme });
    }
  }, [
    args.activeDocId,
    args.selectedLayerId,
    args.activeTool,
    args.brushColor,
    args.backgroundColor,
    args.brushSize,
    args.brushOpacity,
    args.theme,
    broadcastSafe,
  ]);

  const stepRasterDeltaHistory = useCallback(
    async (docId: string, layerId: string, direction: 'undo' | 'redo') => {
      const info = getRasterDeltaStackInfo(docId, layerId);
      if (info.count === 0) return null;
      const targetCursor = direction === 'undo' ? info.cursor - 1 : info.cursor + 1;
      if (targetCursor < 0 || targetCursor >= info.count) return null;
      return reconstructRasterHistoryAtCursor(docId, layerId, targetCursor);
    },
    []
  );

  const broadcastHistoryStep = useCallback(
    (direction: 'undo' | 'redo') => {
      broadcastSafe({ type: 'history-sync', direction });
    },
    [broadcastSafe]
  );

  const broadcastLayerPropsPatch = useCallback(
    (layerId: string, patch: Record<string, unknown>) => {
      broadcastSafe({ type: 'layer-props', layerId, patch });
    },
    [broadcastSafe]
  );

  return {
    stepRasterDeltaHistory,
    broadcastHistoryStep,
    broadcastLayerPropsPatch,
  };
}
