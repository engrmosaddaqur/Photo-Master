import { useMemo } from 'react';
import { useEditor } from './EditorContext';

/**
 * Memoized Domain Selector Slices
 * Allows UI panels and tools to consume narrow slices of EditorContext without
 * forcing downstream components to rebuild unrelated derived values.
 */

export function useDocumentSlice() {
  const ctx = useEditor();
  return useMemo(
    () => ({
      activeDoc: ctx.activeDoc,
      documents: ctx.documents,
      activePreset: ctx.activePreset,
      manualAdjustments: ctx.manualAdjustments,
      selectedLayerIds: ctx.selectedLayerIds,
      selectLayer: ctx.selectLayer,
      updateLayerProps: ctx.updateLayerProps,
      updateShapeVertices: ctx.updateShapeVertices,
      convertShapeToEditableVertices: ctx.convertShapeToEditableVertices,
      reorderSmartFilter: ctx.reorderSmartFilter,
      toggleArtboardClip: ctx.toggleArtboardClip,
      exportArtboardPng: ctx.exportArtboardPng,
      savedProjects: ctx.savedProjects,
      saveCurrentProject: ctx.saveCurrentProject,
      renameSavedProject: ctx.renameSavedProject,
      duplicateSavedProject: ctx.duplicateSavedProject,
      updateProjectTags: ctx.updateProjectTags,
    }),
    [
      ctx.activeDoc,
      ctx.documents,
      ctx.activePreset,
      ctx.manualAdjustments,
      ctx.selectedLayerIds,
      ctx.selectLayer,
      ctx.updateLayerProps,
      ctx.updateShapeVertices,
      ctx.convertShapeToEditableVertices,
      ctx.reorderSmartFilter,
      ctx.toggleArtboardClip,
      ctx.exportArtboardPng,
      ctx.savedProjects,
      ctx.saveCurrentProject,
      ctx.renameSavedProject,
      ctx.duplicateSavedProject,
      ctx.updateProjectTags,
    ]
  );
}

export function useToolSlice() {
  const ctx = useEditor();
  return useMemo(
    () => ({
      activeTool: ctx.activeTool,
      setActiveTool: ctx.setActiveTool,
      brushSize: ctx.brushSize,
      setBrushSize: ctx.setBrushSize,
      brushColor: ctx.brushColor,
      setBrushColor: ctx.setBrushColor,
      backgroundColor: ctx.backgroundColor,
      brushOpacity: ctx.brushOpacity,
      brushHardness: ctx.brushHardness,
      brushFlow: ctx.brushFlow,
      brushSpacing: ctx.brushSpacing,
      brushBlendMode: ctx.brushBlendMode,
      brushSymmetryCount: ctx.brushSymmetryCount,
      brushScatter: ctx.brushScatter,
      brushHueJitter: ctx.brushHueJitter,
      brushSizeJitter: ctx.brushSizeJitter,
      brushAngleFollowStroke: ctx.brushAngleFollowStroke,
      cloneShowOverlay: ctx.cloneShowOverlay,
      editingShapeLayerId: ctx.editingShapeLayerId,
      selectedVertexIndex: ctx.selectedVertexIndex,
    }),
    [
      ctx.activeTool,
      ctx.setActiveTool,
      ctx.brushSize,
      ctx.setBrushSize,
      ctx.brushColor,
      ctx.setBrushColor,
      ctx.backgroundColor,
      ctx.brushOpacity,
      ctx.brushHardness,
      ctx.brushFlow,
      ctx.brushSpacing,
      ctx.brushBlendMode,
      ctx.brushSymmetryCount,
      ctx.brushScatter,
      ctx.brushHueJitter,
      ctx.brushSizeJitter,
      ctx.brushAngleFollowStroke,
      ctx.cloneShowOverlay,
      ctx.editingShapeLayerId,
      ctx.selectedVertexIndex,
    ]
  );
}

export function useViewportSlice() {
  const ctx = useEditor();
  return useMemo(
    () => ({
      zoom: ctx.zoom,
      setZoom: ctx.setZoom,
      pan: ctx.pan,
      setPan: ctx.setPan,
      showRulers: ctx.showRulers,
      setShowRulers: ctx.setShowRulers,
      snapModes: ctx.snapModes,
      showGamutWarning: ctx.showGamutWarning,
      setShowGamutWarning: ctx.setShowGamutWarning,
      softProofIntent: ctx.softProofIntent,
      comparisonMode: ctx.comparisonMode,
      splitPosition: ctx.splitPosition,
      setSplitPosition: ctx.setSplitPosition,
    }),
    [
      ctx.zoom,
      ctx.setZoom,
      ctx.pan,
      ctx.setPan,
      ctx.showRulers,
      ctx.setShowRulers,
      ctx.snapModes,
      ctx.showGamutWarning,
      ctx.setShowGamutWarning,
      ctx.softProofIntent,
      ctx.comparisonMode,
      ctx.splitPosition,
      ctx.setSplitPosition,
    ]
  );
}

export function useUiSlice() {
  const ctx = useEditor();
  return useMemo(
    () => ({
      theme: ctx.theme,
      resolvedTheme: ctx.resolvedTheme,
      setThemeMode: ctx.setThemeMode,
      toggleTheme: ctx.toggleTheme,
      language: ctx.language,
      setLanguage: ctx.setLanguage,
      showHomeScreen: ctx.showHomeScreen,
      setShowHomeScreen: ctx.setShowHomeScreen,
      toastMessage: ctx.toastMessage,
      showToast: ctx.showToast,
      activePreset: ctx.activePreset,
    }),
    [
      ctx.theme,
      ctx.resolvedTheme,
      ctx.setThemeMode,
      ctx.toggleTheme,
      ctx.language,
      ctx.setLanguage,
      ctx.showHomeScreen,
      ctx.setShowHomeScreen,
      ctx.toastMessage,
      ctx.showToast,
      ctx.activePreset,
    ]
  );
}
