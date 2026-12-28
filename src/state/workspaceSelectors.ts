import { useMemo } from 'react';
import { useEditor } from './EditorContext';

/**
 * Unified, memoized domain selector hooks over EditorContext.
 *
 * Consolidates the previous duplicate editorSlices.ts / workspaceSelectors.ts
 * modules into a single source of truth for Document, Viewport, Tool, and UI
 * state slices so panels declare only the domain slice they consume.
 */

export function useDocumentSlice() {
  const ed = useEditor();
  return useMemo(
    () => ({
      documents: ed.documents,
      activeDoc: ed.activeDoc,
      activeDocId: ed.activeDoc?.id ?? null,
      setActiveDocId: ed.setActiveDocId,
      closeDocument: ed.closeDocument,
      savedProjects: ed.savedProjects,
      createNewDocument: ed.createNewDocument,
      saveCurrentProject: ed.saveCurrentProject,
      renameSavedProject: ed.renameSavedProject,
      duplicateSavedProject: ed.duplicateSavedProject,
      updateProjectTags: ed.updateProjectTags,
      activePreset: ed.activePreset,
      manualAdjustments: ed.manualAdjustments,
      channelVisibility: ed.channelVisibility,
      selectedLayerIds: ed.selectedLayerIds,
      selectLayer: ed.selectLayer,
      updateLayerProps: ed.updateLayerProps,
      updateShapeVertices: ed.updateShapeVertices,
      convertShapeToEditableVertices: ed.convertShapeToEditableVertices,
      reorderSmartFilter: ed.reorderSmartFilter,
      toggleArtboardClip: ed.toggleArtboardClip,
      exportArtboardPng: ed.exportArtboardPng,
    }),
    [
      ed.documents,
      ed.activeDoc,
      ed.setActiveDocId,
      ed.closeDocument,
      ed.savedProjects,
      ed.createNewDocument,
      ed.saveCurrentProject,
      ed.renameSavedProject,
      ed.duplicateSavedProject,
      ed.updateProjectTags,
      ed.activePreset,
      ed.manualAdjustments,
      ed.channelVisibility,
      ed.selectedLayerIds,
      ed.selectLayer,
      ed.updateLayerProps,
      ed.updateShapeVertices,
      ed.convertShapeToEditableVertices,
      ed.reorderSmartFilter,
      ed.toggleArtboardClip,
      ed.exportArtboardPng,
    ]
  );
}

export function useViewportSlice() {
  const ed = useEditor();
  return useMemo(
    () => ({
      zoom: ed.zoom,
      pan: ed.pan,
      setZoom: ed.setZoom,
      setPan: ed.setPan,
      showRulers: ed.showRulers,
      setShowRulers: ed.setShowRulers,
      showGrid: ed.showGrid,
      setShowGrid: ed.setShowGrid,
      snapToGuides: ed.snapToGuides,
      setSnapToGuides: ed.setSnapToGuides,
      snapModes: ed.snapModes,
      showGamutWarning: ed.showGamutWarning,
      setShowGamutWarning: ed.setShowGamutWarning,
      softProofIntent: ed.softProofIntent,
      comparisonMode: ed.comparisonMode,
      setComparisonMode: ed.setComparisonMode,
      splitPosition: ed.splitPosition,
      setSplitPosition: ed.setSplitPosition,
      screenMode: ed.screenMode,
      setScreenMode: ed.setScreenMode,
    }),
    [
      ed.zoom,
      ed.pan,
      ed.setZoom,
      ed.setPan,
      ed.showRulers,
      ed.setShowRulers,
      ed.showGrid,
      ed.setShowGrid,
      ed.snapToGuides,
      ed.setSnapToGuides,
      ed.snapModes,
      ed.showGamutWarning,
      ed.setShowGamutWarning,
      ed.softProofIntent,
      ed.comparisonMode,
      ed.setComparisonMode,
      ed.splitPosition,
      ed.setSplitPosition,
      ed.screenMode,
      ed.setScreenMode,
    ]
  );
}

export function useToolSettingsSlice() {
  const ed = useEditor();
  return useMemo(
    () => ({
      activeTool: ed.activeTool,
      setActiveTool: ed.setActiveTool,
      brushColor: ed.brushColor,
      setBrushColor: ed.setBrushColor,
      backgroundColor: ed.backgroundColor,
      setBackgroundColor: ed.setBackgroundColor,
      swapFgBgColors: ed.swapFgBgColors,
      resetFgBgColors: ed.resetFgBgColors,
      brushSize: ed.brushSize,
      setBrushSize: ed.setBrushSize,
      brushOpacity: ed.brushOpacity,
      setBrushOpacity: ed.setBrushOpacity,
      brushHardness: ed.brushHardness,
      setBrushHardness: ed.setBrushHardness,
      brushFlow: ed.brushFlow,
      setBrushFlow: ed.setBrushFlow,
      brushSpacing: ed.brushSpacing,
      brushBlendMode: ed.brushBlendMode,
      setBrushBlendMode: ed.setBrushBlendMode,
      brushSymmetryCount: ed.brushSymmetryCount,
      brushScatter: ed.brushScatter,
      brushHueJitter: ed.brushHueJitter,
      brushSizeJitter: ed.brushSizeJitter,
      brushAngleFollowStroke: ed.brushAngleFollowStroke,
      cloneShowOverlay: ed.cloneShowOverlay,
      editingShapeLayerId: ed.editingShapeLayerId,
      selectedVertexIndex: ed.selectedVertexIndex,
      dodgeBurnMode: ed.dodgeBurnMode,
      setDodgeBurnMode: ed.setDodgeBurnMode,
      quickMaskMode: ed.quickMaskMode,
      setQuickMaskMode: ed.setQuickMaskMode,
      twoColumnToolbar: ed.twoColumnToolbar,
      setTwoColumnToolbar: ed.setTwoColumnToolbar,
    }),
    [
      ed.activeTool,
      ed.setActiveTool,
      ed.brushColor,
      ed.setBrushColor,
      ed.backgroundColor,
      ed.setBackgroundColor,
      ed.swapFgBgColors,
      ed.resetFgBgColors,
      ed.brushSize,
      ed.setBrushSize,
      ed.brushOpacity,
      ed.setBrushOpacity,
      ed.brushHardness,
      ed.setBrushHardness,
      ed.brushFlow,
      ed.setBrushFlow,
      ed.brushSpacing,
      ed.brushBlendMode,
      ed.setBrushBlendMode,
      ed.brushSymmetryCount,
      ed.brushScatter,
      ed.brushHueJitter,
      ed.brushSizeJitter,
      ed.brushAngleFollowStroke,
      ed.cloneShowOverlay,
      ed.editingShapeLayerId,
      ed.selectedVertexIndex,
      ed.dodgeBurnMode,
      ed.setDodgeBurnMode,
      ed.quickMaskMode,
      ed.setQuickMaskMode,
      ed.twoColumnToolbar,
      ed.setTwoColumnToolbar,
    ]
  );
}

export function useHistoryAndUiSlice() {
  const ed = useEditor();
  return useMemo(
    () => ({
      undo: ed.undo,
      redo: ed.redo,
      canUndo: ed.canUndo,
      canRedo: ed.canRedo,
      toastMessage: ed.toastMessage,
      showToast: ed.showToast,
      theme: ed.theme,
      setThemeMode: ed.setThemeMode,
      toggleTheme: ed.toggleTheme,
      resolvedTheme: ed.resolvedTheme,
      language: ed.language,
      setLanguage: ed.setLanguage,
      showHomeScreen: ed.showHomeScreen,
      setShowHomeScreen: ed.setShowHomeScreen,
      rightPanelTab: ed.rightPanelTab,
      setRightPanelTab: ed.setRightPanelTab,
      activePreset: ed.activePreset,
    }),
    [
      ed.undo,
      ed.redo,
      ed.canUndo,
      ed.canRedo,
      ed.toastMessage,
      ed.showToast,
      ed.theme,
      ed.setThemeMode,
      ed.toggleTheme,
      ed.resolvedTheme,
      ed.language,
      ed.setLanguage,
      ed.showHomeScreen,
      ed.setShowHomeScreen,
      ed.rightPanelTab,
      ed.setRightPanelTab,
      ed.activePreset,
    ]
  );
}

/** Backwards-compatible aliases for legacy slice consumers. */
export const useToolSlice = useToolSettingsSlice;
export const useUiSlice = useHistoryAndUiSlice;
