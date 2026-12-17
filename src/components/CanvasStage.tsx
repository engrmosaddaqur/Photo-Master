import React, { useEffect, useRef, useState } from 'react';
import { useEditor } from '../state/EditorContext';
import { renderDocumentToCanvas } from '../layers/compositor';
import { DEFAULT_TRANSFORM } from '../preset-engine/engine';
import { BezierAnchor, CropRect, LayerItem, PerspectiveQuad } from '../types/editor';
import {
  Check,
  ClipboardPaste,
  Copy,
  Crop,
  Eraser,
  FlipHorizontal,
  FlipVertical,
  Layers,
  PaintBucket,
  Paintbrush,
  RotateCcw,
  RotateCw,
  Scissors,
  SlidersHorizontal,
  Sparkles,
  SplitSquareHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import {
  applyAntiAliasedFloodFillRgba,
  applyFeatherToCanvas,
  buildSelectionMaskCanvas,
  computeFloodFillRegion,
  createWandHighlightDataUrl,
  drawBezierPathOnContext,
  mapDisplayNormPointsToDocNorm,
  measureLayerBoundingBox,
  removeObjectInpaintOffline,
  renderGradientOnContext,
  renderPatternTileCanvas,
  sampleCanvasPixelColor,
} from '../services/pixelTools';
import {
  applyDodgeBurnAsync,
  eraseBackgroundStrokeAsync,
  synthesizeColorReplacementAsync,
  synthesizeHealingAsync,
  synthesizeMixerBrushAsync,
  synthesizeRetouchAsync,
  synthesizeSharpenAsync,
  synthesizeSmudgeAsync,
} from '../preset-engine/workerClient';
import { canvasToDataUrlAsync } from '../services/samplePhotos';
import {
  combineSelections,
  computeSmartSnapGuides,
} from '../services/photoshopOps';
import {
  computePrecisionSnap,
  PrecisionSnapResult,
} from '../services/snapEngine';
import {
  DEFAULT_DOCUMENT_DPI,
  formatUnitValue,
  pixelsToUnit,
} from '../services/documentUnits';
import {
  computeVisibleTileWindow,
  TiledImagePyramid,
} from '../layers/tiledPyramid';
import { DocumentUnit } from '../types/editor';
import { toCanvas2dBlendMode } from '../services/blendEngine';
import { readStylusPointerTelemetry } from '../services/universalFileSystem';
import { buildOnionSkinLayers, evaluateLayersAtFrame } from '../services/animationEngine';
import { extractCoalescedStylusSamples, extractStylusBrushSample } from '../services/stylusHardware';
import { rgbToCmykSwopV2, rgbToLab } from '../services/colorManagement';

function hexToRgbTuple(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const num = parseInt(full, 16) || 0;
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}
import { applyPressureResponseCurve } from '../services/brushLibrary';

function isFullCanvasBaseLayer(layer: LayerItem): boolean {
  return (
    (layer.type === 'image' || layer.type === 'paint') &&
    Math.abs(layer.x ?? 0) < 0.002 &&
    Math.abs(layer.y ?? 0) < 0.002 &&
    (layer.width ?? 1) >= 0.99 &&
    (layer.height ?? 1) >= 0.99
  );
}

function isOverlayMovableLayer(layer: LayerItem): boolean {
  return (
    layer.type === 'text' ||
    layer.type === 'shape' ||
    layer.type === 'image' ||
    layer.type === 'paint'
  );
}

function getLayerBoundingBox(
  layer: LayerItem,
  docWidth = 1200,
  docHeight = 800
): {
  left: number;
  top: number;
  width: number;
  height: number;
} {
  if (layer.type === 'text') {
    const m = measureLayerBoundingBox(layer, docWidth, docHeight);
    return {
      left: m.x,
      top: m.y,
      width: m.width,
      height: m.height,
    };
  }
  const defaultFull = layer.type === 'paint' || layer.type === 'image';
  return {
    left: layer.x ?? 0,
    top: layer.y ?? 0,
    width: layer.width ?? (defaultFull ? 1 : 0.8),
    height: layer.height ?? (defaultFull ? 1 : 0.8),
  };
}

function findHitOverlayLayer(
  layers: LayerItem[],
  nx: number,
  ny: number,
  docWidth = 1200,
  docHeight = 800,
  preferredTypes?: Array<LayerItem['type']>
): LayerItem | null {
  for (const layer of layers) {
    if (!layer.visible || layer.locked || !isOverlayMovableLayer(layer)) continue;
    if (preferredTypes && !preferredTypes.includes(layer.type)) continue;
    // Skip full-canvas base image/paint layers during overlay hit-testing unless layer-selected directly
    if (!preferredTypes && isFullCanvasBaseLayer(layer)) {
      continue;
    }
    const box = getLayerBoundingBox(layer, docWidth, docHeight);
    if (
      nx >= box.left &&
      nx <= box.left + box.width &&
      ny >= box.top &&
      ny <= box.top + box.height
    ) {
      return layer;
    }
  }
  return null;
}

function clampCropRect(rect: CropRect): CropRect {
  const width = Math.max(0.05, Math.min(1, rect.width));
  const height = Math.max(0.05, Math.min(1, rect.height));
  const x = Math.max(0, Math.min(1 - width, rect.x));
  const y = Math.max(0, Math.min(1 - height, rect.y));
  return { x, y, width, height };
}

const DEFAULT_PERSP_QUAD: PerspectiveQuad = {
  tl: { x: 0.12, y: 0.12 },
  tr: { x: 0.88, y: 0.12 },
  br: { x: 0.88, y: 0.88 },
  bl: { x: 0.12, y: 0.88 },
};

type CropHandleKind = 'move' | 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w';

export const CanvasStage: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const {
    documents,
    activeDoc,
    setActiveDocId,
    activePreset,
    allPresets,
    applyPreset,
    activeTool,
    brushSize,
    brushColor,
    setBrushColor,
    backgroundColor,
    setBackgroundColor,
    brushOpacity,
    brushHardness,
    brushFlow,
    brushSpacing,
    brushSmoothing,
    brushBlendMode,
    brushSymmetryCount,
    brushDualTip,
    pressureSensitivity,
    eyedropperSampleSize,
    cloneSampleAllLayers,
    cloneAligned,
    penToolMode,
    editingPathId,
    setEditingPathId,
    autoSelectLayer,
    proofProfile,
    showGamutWarning,
    showTacWarning,
    customIccProfile,
    activeAnimationFrame,
    isPlayingAnimation,
    pressureCurve,
    dodgeBurnMode,
    quickMaskMode,
    shapeKindChoice,
    toolTolerance,
    wandContiguous,
    bucketSampleAllLayers,
    gradientType,
    gradientColorMode,
    patternPreset,
    patternScale,
    clonePickMode,
    setClonePickMode,
    selectionMode,
    selectionFeather,
    setSelectionFeather,
    cropAspectRatio,
    zoom,
    setZoom,
    pan,
    setPan,
    comparisonMode,
    splitPosition,
    setSplitPosition,
    selection,
    setSelection,
    clipboard,
    invertActiveSelection,
    modifyActiveSelection,
    saveActiveSelectionChannel,
    copySelectionToClipboard,
    cutSelectionToClipboard,
    pasteClipboard,
    clearSelectionPixels,
    copySelectionToLayer,
    cutSelectionToLayer,
    fillSelectionArea,
    strokeSelectionBorder,
    applyCropRect,
    updateTransform,
    freeTransformActive,
    setFreeTransformActive,
    showRulers,
    setShowRulers,
    showGrid,
    snapToGuides,
    snapModes,
    setActiveDocumentUnit,
    addCanvasGuide,
    updateCanvasGuide,
    removeCanvasGuide,
    channelVisibility,
    workspaceArrangement,
    savePenPath,
    updateSavedPath,
    autoCropSuggestions,
    autoCropSubject,
    runAutoCropAnalysis,
    applyAutoCropSuggestion,
    addLayer,
    selectLayer,
    selectedLayerIds,
    updateLayerProps,
    updateManualAdjustment,
    commitAdjustmentHistory,
    isPreviewDragging,
    setIsPreviewDragging,
    activeLocalMaskId,
    isPaintingMask,
    setIsPaintingMask,
    maskPaintMode,
    setMaskPaintMode,
    setSampledColor,
    setSelectAndMaskModalOpen,
    importImageFiles,
    performObjectRemoval,
    showToast,
  } = useEditor();

  const afterCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const beforeCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const secondaryDocCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const paintOverlayRef = useRef<HTMLCanvasElement | null>(null);
  const tileOverlayRef = useRef<HTMLCanvasElement | null>(null);
  const tilePyramidRef = useRef<{ docId: string; w: number; h: number; pyramid: TiledImagePyramid } | null>(null);
  const [tileHudInfo, setTileHudInfo] = useState<{ label: string; visible: number; total: number } | null>(null);
  const eraserTailOverrideRef = useRef<boolean>(false);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasBoxRef = useRef<HTMLDivElement | null>(null);

  const [isHoldingOriginal, setIsHoldingOriginal] = useState(false);
  const [isDraggingSplit, setIsDraggingSplit] = useState(false);
  const [isDraggingCanvas, setIsDraggingCanvas] = useState(false);
  const [isDrawing, setIsDrawing] = useState(false);
  const [draftCrop, setDraftCrop] = useState<CropRect | null>(null);
  const [perspectiveQuad, setPerspectiveQuad] = useState<PerspectiveQuad | null>(null);
  const [draftShapePreview, setDraftShapePreview] = useState<{
    x: number;
    y: number;
    dx: number;
    dy: number;
  } | null>(null);
  const [cadDimWidth, setCadDimWidth] = useState<string>('400');
  const [cadDimHeight, setCadDimHeight] = useState<string>('240');
  const [cadDimAngle, setCadDimAngle] = useState<string>('0');
  const [cloneSource, setCloneSource] = useState<{ x: number; y: number } | null>(null);
  const [hoverPos, setHoverPos] = useState<{ nx: number; ny: number } | null>(null);
  const [loupeInfo, setLoupeInfo] = useState<{
    hex: string;
    rgb: [number, number, number];
    grid: string[];
  } | null>(null);
  const [spacePressed, setSpacePressed] = useState(false);
  const [modifierAltOrShift, setModifierAltOrShift] = useState(false);
  const [isDragOverFile, setIsDragOverFile] = useState(false);
  const [activeSnapLines, setActiveSnapLines] = useState<Array<{ axis: 'h' | 'v'; position: number }>>([]);
  const [activeSnapResult, setActiveSnapResult] = useState<PrecisionSnapResult | null>(null);
  const [rulerMeasure, setRulerMeasure] = useState<{ x1: number; y1: number; x2: number; y2: number } | null>(null);
  const [inlineTextEdit, setInlineTextEdit] = useState<{ layerId: string; value: string; x: number; y: number } | null>(null);
  const [polyLassoPoints, setPolyLassoPoints] = useState<Array<{ x: number; y: number }>>([]);
  const [penAnchors, setPenAnchors] = useState<BezierAnchor[]>([]);
  const [colorSamplers, setColorSamplers] = useState<
    Array<{ id: string; x: number; y: number; hex: string; rgb: [number, number, number] }>
  >([]);
  const [canvasNotes, setCanvasNotes] = useState<Array<{ id: string; x: number; y: number; text: string }>>([]);
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [countPins, setCountPins] = useState<Array<{ id: string; x: number; y: number; num: number }>>([]);
  const [canvasSlices, setCanvasSlices] = useState<
    Array<{ id: string; x: number; y: number; width: number; height: number }>
  >([]);
  const [selectedSliceId, setSelectedSliceId] = useState<string | null>(null);
  const [draftSlice, setDraftSlice] = useState<{ x: number; y: number; width: number; height: number } | null>(null);
  const [typeMaskPrompt, setTypeMaskPrompt] = useState<{ x: number; y: number; vertical: boolean; value: string } | null>(
    null
  );
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number } | null>(null);
  const penDraggingIdxRef = useRef<number | null>(null);
  const penDragTargetRef = useRef<{
    idx: number;
    part: 'anchor' | 'in' | 'out';
    breakSymmetry: boolean;
  } | null>(null);
  const pathMoveStartRef = useRef<BezierAnchor[] | null>(null);
  const quickSelectLastRef = useRef<{ x: number; y: number; t: number }>({ x: -1, y: -1, t: 0 });
  const cloneOffsetRef = useRef<{ dx: number; dy: number } | null>(null);
  const preSelectionRef = useRef<typeof selection>(null);

  const brushCursorRef = useRef<HTMLDivElement | null>(null);
  const loupeRafRef = useRef<number | null>(null);
  const [viewRotatePreviewDeg, setViewRotatePreviewDeg] = useState<number | null>(null);
  const viewRotatePreviewDegRef = useRef<number | null>(null);
  viewRotatePreviewDegRef.current = viewRotatePreviewDeg;

  const dragOrigin = useRef<{
    x: number;
    y: number;
    startX: number;
    startY: number;
    startW?: number;
    startH?: number;
    startFontSize?: number;
    startRotation?: number;
    startSkewX?: number;
    startSkewY?: number;
    startCrop?: CropRect;
    cropHandle?: CropHandleKind;
    resizeHandle?: CropHandleKind;
    perspCorner?: keyof PerspectiveQuad;
    startZoom?: number;
    multiStarts?: Array<{ id: string; startX: number; startY: number; isText: boolean }>;
    mode?:
      | 'pan'
      | 'scrub-zoom'
      | 'rotate-view'
      | 'move-path'
      | 'move-layer'
      | 'resize-layer'
      | 'rotate-layer'
      | 'drag-mask'
      | 'adjust-crop'
      | 'drag-guide'
      | 'drag-persp-corner'
      | 'move-slice';
    targetId?: string;
    moved?: boolean;
  } | null>(null);
  const drawPoints = useRef<Array<{ x: number; y: number; pressure?: number; tiltX?: number; tiltY?: number }>>([]);
  const [renderSize, setRenderSize] = useState<{ w: number; h: number }>({ w: 800, h: 600 });
  const [zoomHudVisible, setZoomHudVisible] = useState(false);

  const zoomRef = useRef(zoom);
  zoomRef.current = zoom;
  const panRef = useRef(pan);
  panRef.current = pan;
  const targetZoomRef = useRef(zoom);
  const animZoomRef = useRef(zoom);
  const targetPanRef = useRef(pan);
  const animPanRef = useRef(pan);
  const wheelAnimRafRef = useRef<number | null>(null);
  const zoomHudTimerRef = useRef<number | null>(null);
  const activeDocIdRef = useRef<string | null>(activeDoc?.id ?? null);
  activeDocIdRef.current = activeDoc?.id ?? null;

  // Multi-touch pinch-zoom & two-finger pan state
  const activePointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchStateRef = useRef<{
    active: boolean;
    initialDist: number;
    initialZoom: number;
    initialPan: { x: number; y: number };
    initialMid: { x: number; y: number };
  } | null>(null);

  const showTransientZoomHud = () => {
    setZoomHudVisible(true);
    if (zoomHudTimerRef.current !== null) {
      window.clearTimeout(zoomHudTimerRef.current);
    }
    zoomHudTimerRef.current = window.setTimeout(() => {
      setZoomHudVisible(false);
      zoomHudTimerRef.current = null;
    }, 900);
  };

  const applyZoomAnchored = (nextZoomRaw: number, clientX?: number, clientY?: number) => {
    const clampedZoom = Math.max(0.15, Math.min(8, Number(nextZoomRaw.toFixed(3))));
    const prevZ = zoomRef.current;
    const prevP = panRef.current;
    let nextPan = prevP;
    if (clientX !== undefined && clientY !== undefined && containerRef.current) {
      const rect = containerRef.current.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        const mx = clientX - (rect.left + rect.width / 2);
        const my = clientY - (rect.top + rect.height / 2);
        const ratio = clampedZoom / Math.max(0.01, prevZ);
        nextPan = {
          x: Math.round((mx - (mx - prevP.x) * ratio) * 10) / 10,
          y: Math.round((my - (my - prevP.y) * ratio) * 10) / 10,
        };
      }
    }
    if (wheelAnimRafRef.current !== null) {
      window.cancelAnimationFrame(wheelAnimRafRef.current);
      wheelAnimRafRef.current = null;
    }
    targetZoomRef.current = clampedZoom;
    animZoomRef.current = clampedZoom;
    targetPanRef.current = nextPan;
    animPanRef.current = nextPan;
    setZoom(clampedZoom);
    setPan(nextPan);
    showTransientZoomHud();
  };

  useEffect(() => {
    if (wheelAnimRafRef.current === null) {
      targetZoomRef.current = zoom;
      animZoomRef.current = zoom;
    }
  }, [zoom]);

  useEffect(() => {
    if (wheelAnimRafRef.current === null) {
      targetPanRef.current = pan;
      animPanRef.current = pan;
    }
  }, [pan]);

  const hasActiveDoc = Boolean(activeDoc);
  useEffect(() => {
    const el = containerRef.current;
    if (!el || !hasActiveDoc) return;

    const stepZoomAnimation = () => {
      const tz = targetZoomRef.current;
      const az = animZoomRef.current;
      const tp = targetPanRef.current;
      const ap = animPanRef.current;

      const dz = tz - az;
      const dx = tp.x - ap.x;
      const dy = tp.y - ap.y;

      if (Math.abs(dz) < 0.001 && Math.abs(dx) < 0.25 && Math.abs(dy) < 0.25) {
        animZoomRef.current = tz;
        animPanRef.current = tp;
        setZoom(Number(tz.toFixed(3)));
        setPan({ x: Math.round(tp.x * 10) / 10, y: Math.round(tp.y * 10) / 10 });
        wheelAnimRafRef.current = null;
        return;
      }

      const ease = 0.38;
      const nextZ = az + dz * ease;
      const nextX = ap.x + dx * ease;
      const nextY = ap.y + dy * ease;

      animZoomRef.current = nextZ;
      animPanRef.current = { x: nextX, y: nextY };
      setZoom(Number(nextZ.toFixed(3)));
      setPan({ x: Math.round(nextX * 10) / 10, y: Math.round(nextY * 10) / 10 });
      wheelAnimRafRef.current = window.requestAnimationFrame(stepZoomAnimation);
    };

    const onNativeWheel = (e: WheelEvent) => {
      if (!activeDocIdRef.current) return;
      e.preventDefault();

      // Normalize deltaMode (0: pixel, 1: line, 2: page) so Windows/Linux mice & precision trackpads behave consistently
      const modeScale = e.deltaMode === 1 ? 36 : e.deltaMode === 2 ? 240 : 1;

      // Shift + vertical wheel pans canvas horizontally
      if (e.shiftKey && !e.ctrlKey && !e.metaKey) {
        const panShiftX = (e.deltaX !== 0 ? -e.deltaX : -e.deltaY) * modeScale;
        const nextPx = panRef.current.x + panShiftX;
        const nextPy = panRef.current.y;
        targetPanRef.current = { x: nextPx, y: nextPy };
        animPanRef.current = { x: nextPx, y: nextPy };
        setPan({ x: Math.round(nextPx), y: Math.round(nextPy) });
        return;
      }

      const dominantDelta =
        (Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX) * modeScale;
      if (dominantDelta === 0) return;

      const clampedDelta = Math.max(-240, Math.min(240, dominantDelta));
      const sensitivity = e.ctrlKey || e.metaKey ? 0.007 : 0.0042;
      const prevTargetZoom =
        wheelAnimRafRef.current !== null ? targetZoomRef.current : zoomRef.current;
      const prevTargetPan =
        wheelAnimRafRef.current !== null ? targetPanRef.current : panRef.current;

      const nextTargetZoom = Math.max(
        0.15,
        Math.min(8, prevTargetZoom * Math.exp(-clampedDelta * sensitivity))
      );

      const rect = el.getBoundingClientRect();
      const hasBox = rect.width > 0 && rect.height > 0;
      const mx = hasBox ? e.clientX - (rect.left + rect.width / 2) : 0;
      const my = hasBox ? e.clientY - (rect.top + rect.height / 2) : 0;

      const scaleRatio = nextTargetZoom / Math.max(0.01, prevTargetZoom);
      const nextTargetPanX = mx - (mx - prevTargetPan.x) * scaleRatio;
      const nextTargetPanY = my - (my - prevTargetPan.y) * scaleRatio;

      targetZoomRef.current = nextTargetZoom;
      targetPanRef.current = { x: nextTargetPanX, y: nextTargetPanY };

      // Apply immediate responsive first easing tick so wheel input feels instant
      const initialEase = 0.55;
      const firstZ = animZoomRef.current + (nextTargetZoom - animZoomRef.current) * initialEase;
      const firstX = animPanRef.current.x + (nextTargetPanX - animPanRef.current.x) * initialEase;
      const firstY = animPanRef.current.y + (nextTargetPanY - animPanRef.current.y) * initialEase;
      animZoomRef.current = firstZ;
      animPanRef.current = { x: firstX, y: firstY };
      setZoom(Number(firstZ.toFixed(3)));
      setPan({ x: Math.round(firstX * 10) / 10, y: Math.round(firstY * 10) / 10 });

      showTransientZoomHud();

      if (wheelAnimRafRef.current === null && typeof window.requestAnimationFrame === 'function') {
        wheelAnimRafRef.current = window.requestAnimationFrame(stepZoomAnimation);
      }
    };

    const preventMultiTouchDefault = (te: TouchEvent) => {
      if (te.touches.length >= 2) {
        te.preventDefault();
      }
    };

    el.addEventListener('wheel', onNativeWheel, { passive: false });
    el.addEventListener('touchmove', preventMultiTouchDefault, { passive: false });
    return () => {
      el.removeEventListener('wheel', onNativeWheel);
      el.removeEventListener('touchmove', preventMultiTouchDefault);
      if (wheelAnimRafRef.current !== null) {
        window.cancelAnimationFrame(wheelAnimRafRef.current);
        wheelAnimRafRef.current = null;
      }
      if (zoomHudTimerRef.current !== null) {
        window.clearTimeout(zoomHudTimerRef.current);
        zoomHudTimerRef.current = null;
      }
    };
  }, [hasActiveDoc, setPan, setZoom]);

  // Track Spacebar temporary pan and Alt/Shift cursor hints
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      const isInput = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
      if (!isInput && e.code === 'Space' && !e.repeat) {
        setSpacePressed(true);
      }
      if (e.altKey || e.shiftKey) setModifierAltOrShift(true);
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') setSpacePressed(false);
      if (!e.altKey && !e.shiftKey) setModifierAltOrShift(false);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, []);

  // Support pressing Enter in Crop or Perspective Crop tool to confirm draft crop / perspective
  useEffect(() => {
    const handleApplyCropEvent = () => {
      if (activeTool === 'perspective-crop' && perspectiveQuad) {
        updateTransform({ perspectiveQuad }, 'Perspective Crop Rectify');
        showToast('Applied 4-corner perspective rectification');
        return;
      }
      if ((activeTool === 'crop' || activeTool === 'perspective-crop') && draftCrop) {
        applyCropRect(clampCropRect(draftCrop));
        setDraftCrop(null);
      }
    };
    const handleApplyPerspEvent = () => {
      if (perspectiveQuad) {
        updateTransform({ perspectiveQuad }, 'Perspective Crop Rectify');
        showToast('Applied 4-corner perspective rectification');
      }
    };
    const handleResetPerspEvent = () => {
      setPerspectiveQuad({ ...DEFAULT_PERSP_QUAD });
      updateTransform({ perspectiveQuad: null }, 'Reset Perspective Quad');
      showToast('Reset 4-corner perspective pins');
    };
    window.addEventListener('photomaster-apply-crop', handleApplyCropEvent);
    window.addEventListener('photomaster-apply-perspective', handleApplyPerspEvent);
    window.addEventListener('photomaster-reset-perspective', handleResetPerspEvent);
    return () => {
      window.removeEventListener('photomaster-apply-crop', handleApplyCropEvent);
      window.removeEventListener('photomaster-apply-perspective', handleApplyPerspEvent);
      window.removeEventListener('photomaster-reset-perspective', handleResetPerspEvent);
    };
  }, [activeTool, applyCropRect, draftCrop, perspectiveQuad, showToast, updateTransform]);

  // Sync saved vector path into live Pen anchor editor when editingPathId is selected
  useEffect(() => {
    if (!editingPathId || !activeDoc) return;
    const path = activeDoc.savedPaths?.find((p) => p.id === editingPathId);
    if (path && path.points.length >= 2) {
      setPenAnchors(path.points.map((pt) => ({ ...pt })));
    }
  }, [editingPathId, activeDoc]);

  // Universal ESC cancellation for any active transient canvas command
  useEffect(() => {
    const handleCancelCommand = (e: Event) => {
      const detail = (e as CustomEvent<{ cancelled?: string[] }>).detail;
      const pushCancelled = (label: string) => {
        if (detail && Array.isArray(detail.cancelled)) {
          detail.cancelled.push(label);
        }
      };

      if (inlineTextEdit) {
        setInlineTextEdit(null);
        pushCancelled('Inline Text');
      }
      if (typeMaskPrompt) {
        setTypeMaskPrompt(null);
        pushCancelled('Type Mask');
      }
      if (editingNoteId) {
        setEditingNoteId(null);
        pushCancelled('Note Editor');
      }
      if (draftSlice) {
        setDraftSlice(null);
        pushCancelled('Slice Draft');
      }
      if (isDrawing) {
        setIsDrawing(false);
        drawPoints.current = [];
        if (paintOverlayRef.current) {
          const ctx = paintOverlayRef.current.getContext('2d');
          ctx?.clearRect(0, 0, paintOverlayRef.current.width, paintOverlayRef.current.height);
        }
        if (
          activeTool === 'marquee' ||
          activeTool === 'elliptical-marquee' ||
          activeTool === 'lasso' ||
          activeTool === 'magnetic-lasso'
        ) {
          setSelection(preSelectionRef.current ?? null);
        }
        pushCancelled('Active Stroke');
      }
      if (isDraggingCanvas || isDraggingSplit || isPreviewDragging || dragOrigin.current) {
        dragOrigin.current = null;
        setIsDraggingCanvas(false);
        setIsDraggingSplit(false);
        setIsPreviewDragging(false);
        setActiveSnapLines([]);
        pushCancelled('Drag');
      }
      const baseCrop = activeDoc?.crop ?? { x: 0, y: 0, width: 1, height: 1 };
      const isDraftCropDirty =
        draftCrop &&
        (Math.abs(draftCrop.x - baseCrop.x) > 0.005 ||
          Math.abs(draftCrop.y - baseCrop.y) > 0.005 ||
          Math.abs(draftCrop.width - baseCrop.width) > 0.005 ||
          Math.abs(draftCrop.height - baseCrop.height) > 0.005);
      if (isDraftCropDirty) {
        setDraftCrop(activeDoc?.crop ? { ...activeDoc.crop } : { x: 0, y: 0, width: 1, height: 1 });
        pushCancelled('Crop Box');
      }
      if (draftShapePreview) {
        setDraftShapePreview(null);
        pushCancelled('Shape Preview');
      }
      if (rulerMeasure) {
        setRulerMeasure(null);
        pushCancelled('Ruler');
      }
      if (polyLassoPoints.length > 0) {
        setPolyLassoPoints([]);
        pushCancelled('Polygonal Lasso');
      }
      if (contextMenu) {
        setContextMenu(null);
        pushCancelled('Context Menu');
      }
      if (penAnchors.length > 0) {
        setPenAnchors([]);
        penDraggingIdxRef.current = null;
        penDragTargetRef.current = null;
        if (editingPathId) setEditingPathId(null);
        pushCancelled('Pen Path');
      }
    };

    const handleStraightenFromRuler = () => {
      if (!rulerMeasure || !activeDoc) {
        showToast('Drag across horizon with Ruler tool first');
        return;
      }
      const dx = (rulerMeasure.x2 - rulerMeasure.x1) * activeDoc.width;
      const dy = (rulerMeasure.y2 - rulerMeasure.y1) * activeDoc.height;
      if (Math.hypot(dx, dy) < 4) {
        showToast('Drag a longer reference line to straighten horizon');
        return;
      }
      let corr = -((Math.atan2(dy, dx) * 180) / Math.PI);
      while (corr > 45) corr -= 90;
      while (corr < -45) corr += 90;
      const nextStraighten = Math.max(
        -45,
        Math.min(45, Number(((activeDoc.transform?.straighten ?? 0) + corr).toFixed(1)))
      );
      updateTransform({ straighten: nextStraighten }, 'Straighten Horizon (Ruler)');
      setRulerMeasure(null);
      showToast(`Straightened horizon by ${corr >= 0 ? '+' : ''}${corr.toFixed(1)}°`);
    };

    const handleClearRuler = () => setRulerMeasure(null);
    const handleClearSamplers = () => {
      setColorSamplers([]);
      showToast('Cleared color samplers');
    };
    const handleClearNotes = () => {
      setCanvasNotes([]);
      setEditingNoteId(null);
      showToast('Cleared canvas notes');
    };
    const handleClearCounts = () => {
      setCountPins([]);
      showToast('Cleared count markers');
    };
    const handleClearSlices = () => {
      setCanvasSlices([]);
      setSelectedSliceId(null);
      setDraftSlice(null);
      showToast('Cleared export slices');
    };
    const handleExportSlices = async () => {
      if (!canvasSlices.length || !afterCanvasRef.current) {
        showToast('Draw at least one slice with Slice tool first');
        return;
      }
      const src = afterCanvasRef.current;
      const w = src.width;
      const h = src.height;
      let exported = 0;
      for (let i = 0; i < canvasSlices.length; i++) {
        const sl = canvasSlices[i];
        const sx = Math.max(0, Math.min(w - 1, Math.round(sl.x * w)));
        const sy = Math.max(0, Math.min(h - 1, Math.round(sl.y * h)));
        const sw = Math.max(1, Math.min(w - sx, Math.round(sl.width * w)));
        const sh = Math.max(1, Math.min(h - sy, Math.round(sl.height * h)));
        const sliceCanvas = document.createElement('canvas');
        sliceCanvas.width = sw;
        sliceCanvas.height = sh;
        const sCtx = sliceCanvas.getContext('2d');
        if (!sCtx) continue;
        sCtx.drawImage(src, sx, sy, sw, sh, 0, 0, sw, sh);
        const url = await canvasToDataUrlAsync(sliceCanvas, 'image/png');
        const link = document.createElement('a');
        link.href = url;
        link.download = `${(activeDoc?.name || 'slice').replace(/\.[^.]+$/, '')}-slice-${i + 1}.png`;
        document.body.appendChild(link);
        link.click();
        link.remove();
        exported++;
      }
      showToast(`Exported ${exported} web slice PNG${exported === 1 ? '' : 's'}`);
    };

    window.addEventListener('photomaster-cancel-command', handleCancelCommand);
    window.addEventListener('photomaster-straighten-from-ruler', handleStraightenFromRuler);
    window.addEventListener('photomaster-clear-ruler', handleClearRuler);
    window.addEventListener('photomaster-clear-samplers', handleClearSamplers);
    window.addEventListener('photomaster-clear-notes', handleClearNotes);
    window.addEventListener('photomaster-clear-counts', handleClearCounts);
    window.addEventListener('photomaster-clear-slices', handleClearSlices);
    window.addEventListener('photomaster-export-slices', handleExportSlices);
    return () => {
      window.removeEventListener('photomaster-cancel-command', handleCancelCommand);
      window.removeEventListener('photomaster-straighten-from-ruler', handleStraightenFromRuler);
      window.removeEventListener('photomaster-clear-ruler', handleClearRuler);
      window.removeEventListener('photomaster-clear-samplers', handleClearSamplers);
      window.removeEventListener('photomaster-clear-notes', handleClearNotes);
      window.removeEventListener('photomaster-clear-counts', handleClearCounts);
      window.removeEventListener('photomaster-clear-slices', handleClearSlices);
      window.removeEventListener('photomaster-export-slices', handleExportSlices);
    };
  }, [
    activeDoc,
    activeTool,
    canvasSlices,
    contextMenu,
    draftCrop,
    draftShapePreview,
    draftSlice,
    editingNoteId,
    editingPathId,
    inlineTextEdit,
    isDraggingCanvas,
    isDraggingSplit,
    isDrawing,
    isPreviewDragging,
    penAnchors.length,
    polyLassoPoints.length,
    rulerMeasure,
    setEditingPathId,
    setIsPreviewDragging,
    setSelection,
    showToast,
    typeMaskPrompt,
    updateTransform,
  ]);

  // Dismiss right-click canvas context menu when clicking outside
  useEffect(() => {
    if (!contextMenu) return;
    const handlePointerDownOutside = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest('[data-testid="canvas-context-menu"]')) return;
      setContextMenu(null);
    };
    window.addEventListener('pointerdown', handlePointerDownOutside, true);
    return () => window.removeEventListener('pointerdown', handlePointerDownOutside, true);
  }, [contextMenu]);

  // Reset Clone offset whenever Aligned toggle changes
  useEffect(() => {
    if (!cloneAligned) {
      cloneOffsetRef.current = null;
    }
  }, [cloneAligned]);

  // Clear draft polygon or pen path when switching away from their tools; auto-load saved path for path tools
  useEffect(() => {
    if (activeTool !== 'polygonal-lasso' && polyLassoPoints.length > 0) {
      setPolyLassoPoints([]);
    }
    const isVectorTool =
      activeTool === 'pen' ||
      activeTool === 'freeform-pen' ||
      activeTool === 'add-anchor' ||
      activeTool === 'delete-anchor' ||
      activeTool === 'convert-point' ||
      activeTool === 'path-select' ||
      activeTool === 'direct-select';

    if (!isVectorTool && penAnchors.length > 0) {
      setPenAnchors([]);
      penDraggingIdxRef.current = null;
      penDragTargetRef.current = null;
      if (editingPathId) setEditingPathId(null);
    } else if (
      (activeTool === 'path-select' ||
        activeTool === 'direct-select' ||
        activeTool === 'add-anchor' ||
        activeTool === 'delete-anchor' ||
        activeTool === 'convert-point') &&
      penAnchors.length === 0 &&
      activeDoc?.savedPaths?.length
    ) {
      const firstPath = activeDoc.savedPaths[0];
      if (firstPath && firstPath.points.length >= 2) {
        setEditingPathId(firstPath.id);
        setPenAnchors(firstPath.points.map((pt) => ({ ...pt })));
      }
    }
  }, [activeDoc?.savedPaths, activeTool, editingPathId, penAnchors.length, polyLassoPoints.length, setEditingPathId]);

  // Initialize or adapt draftCrop & 4-corner perspectiveQuad when switching crop tools
  useEffect(() => {
    if (activeTool === 'perspective-crop') {
      setDraftCrop(null);
      setPerspectiveQuad(
        activeDoc?.transform?.perspectiveQuad
          ? structuredClone(activeDoc.transform.perspectiveQuad)
          : structuredClone(DEFAULT_PERSP_QUAD)
      );
      return;
    }
    setPerspectiveQuad(null);
    if (activeTool !== 'crop') {
      setDraftCrop(null);
      return;
    }
    setDraftCrop(activeDoc?.crop ? { ...activeDoc.crop } : { x: 0, y: 0, width: 1, height: 1 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTool, activeDoc?.id]);

  useEffect(() => {
    if ((activeTool !== 'crop' && activeTool !== 'perspective-crop') || cropAspectRatio === 'free') return;
    if (renderSize.w <= 0 || renderSize.h <= 0) return;
    const ratioMap: Record<string, number> = {
      '1:1': 1,
      '4:5': 4 / 5,
      '16:9': 16 / 9,
      '3:4': 3 / 4,
    };
    const targetAspect = ratioMap[cropAspectRatio] ?? 1;
    const imgAspect = renderSize.w / renderSize.h;
    const baseW = draftCrop?.width ?? 0.8;
    const cx = draftCrop ? draftCrop.x + draftCrop.width / 2 : 0.5;
    const cy = draftCrop ? draftCrop.y + draftCrop.height / 2 : 0.5;
    let w = baseW;
    let h = (w * imgAspect) / targetAspect;
    if (h > 0.92) {
      h = 0.92;
      w = (h * targetAspect) / imgAspect;
    }
    setDraftCrop(
      clampCropRect({
        x: cx - w / 2,
        y: cy - h / 2,
        width: w,
        height: h,
      })
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cropAspectRatio]);

  // Render After & Before canvases whenever document, preset, intensity, adjustments, layers, crop, or transform change
  useEffect(() => {
    if (!activeDoc || !afterCanvasRef.current) return;
    const cancelSignal = { cancelled: false };
    const maxDim = isPreviewDragging ? (compact ? 420 : 540) : compact ? 960 : 1280;
    const shouldRenderBefore = comparisonMode !== 'none' || isHoldingOriginal;

    const rafId = window.requestAnimationFrame(() => {
      if (cancelSignal.cancelled || !afterCanvasRef.current) return;
      void (async () => {
        const evaluatedLayers =
          activeDoc.animation && activeDoc.animation.tracks.length > 0
            ? activeDoc.animation.onionSkin && !isPlayingAnimation
              ? buildOnionSkinLayers(activeDoc.layers, activeDoc.animation, activeAnimationFrame)
              : evaluateLayersAtFrame(activeDoc.layers, activeDoc.animation, activeAnimationFrame)
            : activeDoc.layers;
        await renderDocumentToCanvas(afterCanvasRef.current!, {
          originalDataUrl: activeDoc.originalDataUrl,
          width: activeDoc.width,
          height: activeDoc.height,
          activePreset,
          presetIntensity: activeDoc.presetIntensity,
          manualAdjustments: activeDoc.manualAdjustments,
          layers: evaluatedLayers,
          crop: activeDoc.crop,
          transform: activeDoc.transform,
          savedPaths: activeDoc.savedPaths,
          bitDepth: activeDoc.bitDepth,
          channelVisibility,
          proofProfile,
          showGamutWarning,
          showTacWarning,
          customIccProfile,
          maxPreviewDim: maxDim,
          applyEdits: true,
          cancelSignal,
        });
        if (cancelSignal.cancelled || !afterCanvasRef.current) return;
        setRenderSize({
          w: afterCanvasRef.current.width,
          h: afterCanvasRef.current.height,
        });

        // Tiled 20K Pyramid LOD pass for large canvases (>2048px)
        if (activeDoc.width > 2048 || activeDoc.height > 2048) {
          if (
            !tilePyramidRef.current ||
            tilePyramidRef.current.docId !== activeDoc.id ||
            tilePyramidRef.current.w !== activeDoc.width ||
            tilePyramidRef.current.h !== activeDoc.height
          ) {
            tilePyramidRef.current = {
              docId: activeDoc.id,
              w: activeDoc.width,
              h: activeDoc.height,
              pyramid: new TiledImagePyramid(activeDoc.width, activeDoc.height, 64),
            };
          } else {
            tilePyramidRef.current.pyramid.clear();
          }
          const spanNorm = Math.min(1, 1 / Math.max(0.5, zoomRef.current));
          const cxNorm = Math.max(0, Math.min(1, 0.5 - panRef.current.x / Math.max(400, afterCanvasRef.current.width * zoomRef.current)));
          const cyNorm = Math.max(0, Math.min(1, 0.5 - panRef.current.y / Math.max(400, afterCanvasRef.current.height * zoomRef.current)));
          const vpNorm = {
            x: Math.max(0, cxNorm - spanNorm / 2),
            y: Math.max(0, cyNorm - spanNorm / 2),
            width: spanNorm,
            height: spanNorm,
          };
          const win = computeVisibleTileWindow(
            activeDoc.width,
            activeDoc.height,
            zoomRef.current,
            vpNorm,
            maxDim
          );
          setTileHudInfo({
            label: win.lod.label,
            visible: win.visibleTiles.length,
            total: win.totalLodTiles,
          });
          const tCanvas = tileOverlayRef.current;
          if (tCanvas && zoomRef.current > 1.35) {
            tCanvas.width = afterCanvasRef.current.width;
            tCanvas.height = afterCanvasRef.current.height;
            const tCtx = tCanvas.getContext('2d');
            if (tCtx) {
              tCtx.clearRect(0, 0, tCanvas.width, tCanvas.height);
              for (const tile of win.visibleTiles.slice(0, 24)) {
                const tileImg = tilePyramidRef.current.pyramid.getOrBuildTile(
                  afterCanvasRef.current,
                  tile,
                  win.lod
                );
                if (tileImg) {
                  tCtx.drawImage(
                    tileImg,
                    tile.docX * tCanvas.width,
                    tile.docY * tCanvas.height,
                    tile.docW * tCanvas.width,
                    tile.docH * tCanvas.height
                  );
                }
              }
            }
          } else if (tCanvas) {
            const tCtx = tCanvas.getContext('2d');
            tCtx?.clearRect(0, 0, tCanvas.width, tCanvas.height);
          }
        } else {
          setTileHudInfo(null);
        }

        if (shouldRenderBefore && beforeCanvasRef.current) {
          await renderDocumentToCanvas(beforeCanvasRef.current, {
            originalDataUrl: activeDoc.originalDataUrl,
            width: activeDoc.width,
            height: activeDoc.height,
            activePreset: null,
            presetIntensity: 0,
            manualAdjustments: {},
            layers: activeDoc.layers,
            crop: activeDoc.crop,
            transform: activeDoc.transform,
            savedPaths: activeDoc.savedPaths,
            bitDepth: activeDoc.bitDepth,
            maxPreviewDim: maxDim,
            applyEdits: false,
            cancelSignal,
          });
        }

        if (
          !cancelSignal.cancelled &&
          workspaceArrangement === 'split-vertical' &&
          secondaryDocCanvasRef.current
        ) {
          const secondDoc = documents.find((d) => d.id !== activeDoc.id) ?? null;
          if (secondDoc) {
            const secondPreset = secondDoc.activePresetId
              ? allPresets.find((p) => p.id === secondDoc.activePresetId) ?? null
              : null;
            await renderDocumentToCanvas(secondaryDocCanvasRef.current, {
              originalDataUrl: secondDoc.originalDataUrl,
              width: secondDoc.width,
              height: secondDoc.height,
              activePreset: secondPreset,
              presetIntensity: secondDoc.presetIntensity,
              manualAdjustments: secondDoc.manualAdjustments,
              layers: secondDoc.layers,
              crop: secondDoc.crop,
              transform: secondDoc.transform,
              savedPaths: secondDoc.savedPaths,
              bitDepth: secondDoc.bitDepth,
              maxPreviewDim: 680,
              applyEdits: true,
              cancelSignal,
            });
          }
        }
      })();
    });

    return () => {
      cancelSignal.cancelled = true;
      window.cancelAnimationFrame(rafId);
    };
  }, [
    activeDoc,
    activeDoc?.originalDataUrl,
    activeDoc?.activePresetId,
    activeDoc?.presetIntensity,
    activeDoc?.manualAdjustments,
    activeDoc?.layers,
    activeDoc?.crop,
    activeDoc?.transform,
    activePreset,
    allPresets,
    channelVisibility,
    compact,
    comparisonMode,
    documents,
    isHoldingOriginal,
    isPreviewDragging,
    proofProfile,
    showGamutWarning,
    showTacWarning,
    customIccProfile,
    activeAnimationFrame,
    isPlayingAnimation,
    activeDoc?.animation,
    workspaceArrangement,
  ]);

  const getNormalizedCoords = (clientX: number, clientY: number) => {
    const canvas = afterCanvasRef.current;
    if (!canvas) return { nx: 0.5, ny: 0.5 };
    const rect = canvas.getBoundingClientRect();
    const nx = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
    const ny = Math.max(0, Math.min(1, (clientY - rect.top) / Math.max(1, rect.height)));
    return { nx, ny };
  };

  const paintSelectionMaskToContext = (
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    fillStyle: string,
    alpha: number
  ) => {
    if (!selection) return;
    ctx.save();
    ctx.globalAlpha = Math.max(0.05, Math.min(1, alpha));
    if (selection.shape === 'wand' && selection.wandMask) {
      const mw = selection.wandMask.width;
      const mh = selection.wandMask.height;
      const mask = selection.wandMask.mask;
      const tmp = document.createElement('canvas');
      tmp.width = mw;
      tmp.height = mh;
      const tCtx = tmp.getContext('2d');
      if (tCtx) {
        const cleanHex = fillStyle.replace('#', '');
        const num = parseInt(cleanHex, 16) || 0;
        const fr = (num >> 16) & 255;
        const fg = (num >> 8) & 255;
        const fb = num & 255;
        const fa = Math.round(ctx.globalAlpha * 255);
        const imgData = tCtx.createImageData(mw, mh);
        for (let i = 0; i < mask.length; i++) {
          if (mask[i]) {
            const p = i * 4;
            imgData.data[p] = fr;
            imgData.data[p + 1] = fg;
            imgData.data[p + 2] = fb;
            imgData.data[p + 3] = fa;
          }
        }
        tCtx.putImageData(imgData, 0, 0);
        ctx.globalAlpha = 1;
        ctx.drawImage(tmp, 0, 0, w, h);
      }
    } else if (selection.shape === 'ellipse') {
      const rx = Math.max(1, (selection.width * w) / 2);
      const ry = Math.max(1, (selection.height * h) / 2);
      ctx.fillStyle = fillStyle;
      ctx.beginPath();
      ctx.ellipse(selection.x * w + rx, selection.y * h + ry, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (selection.shape === 'lasso' && selection.points && selection.points.length >= 3) {
      ctx.fillStyle = fillStyle;
      ctx.beginPath();
      ctx.moveTo(selection.points[0].x * w, selection.points[0].y * h);
      for (let i = 1; i < selection.points.length; i++) {
        ctx.lineTo(selection.points[i].x * w, selection.points[i].y * h);
      }
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.fillStyle = fillStyle;
      ctx.fillRect(
        selection.x * w,
        selection.y * h,
        selection.width * w,
        selection.height * h
      );
    }
    ctx.restore();
  };

  const createTilePattern = (ctx: CanvasRenderingContext2D, fg: string, bg: string): CanvasPattern | null => {
    const tile = renderPatternTileCanvas(fg, bg, patternPreset, patternScale);
    if (!tile) return null;
    return ctx.createPattern(tile, 'repeat');
  };

  const commitPaintStroke = async (
    displayPoints: Array<{ x: number; y: number; pressure?: number; tiltX?: number; tiltY?: number }>,
    mode:
      | 'brush'
      | 'pencil'
      | 'color-replacement'
      | 'mixer-brush'
      | 'eraser'
      | 'background-eraser'
      | 'healing'
      | 'healing-brush'
      | 'red-eye'
      | 'clone-stamp'
      | 'pattern-stamp'
      | 'history-brush'
      | 'art-history-brush'
      | 'retouch'
      | 'sharpen'
      | 'smudge'
      | 'dodge-burn'
      | 'gradient'
      | 'pen'
  ) => {
    if (!activeDoc || displayPoints.length === 0) return;
    const selectedLayer = activeDoc.layers.find((l) => l.id === activeDoc.selectedLayerId);
    if (selectedLayer?.locked) {
      showToast('Selected layer is locked');
      return;
    }

    // High-resolution paint backing capped cleanly at 2048px
    const docScaleCap = Math.min(1, 2048 / Math.max(1, activeDoc.width, activeDoc.height));
    const w = Math.max(renderSize.w, Math.round(activeDoc.width * docScaleCap));
    const h = Math.max(renderSize.h, Math.round(activeDoc.height * docScaleCap));
    const resScale = w / Math.max(1, renderSize.w);
    const scaledBrushSize = brushSize * resScale;

    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;

    // Map strokes into document coordinates when painting directly onto doc-space masks/layers
    const docPoints = mapDisplayNormPointsToDocNorm(displayPoints, activeDoc.crop, activeDoc.transform).map(
      (pt, i) => ({
        ...pt,
        pressure: displayPoints[i]?.pressure ?? 1,
        tiltX: displayPoints[i]?.tiltX ?? 0,
        tiltY: displayPoints[i]?.tiltY ?? 0,
      })
    );

    // Resolve Eraser target layer: fallback cleanly when active layer is an adjustment/group or empty
    const isEraserMode = mode === 'eraser' || mode === 'background-eraser';
    const eraserTarget =
      isEraserMode && (!selectedLayer || selectedLayer.type === 'adjustment' || selectedLayer.type === 'group')
        ? activeDoc.layers.find(
            (l) => l.visible && !l.locked && (l.type === 'image' || l.type === 'paint' || l.type === 'text' || l.type === 'shape')
          ) ?? selectedLayer
        : selectedLayer;

    // Interactive Layer Mask Painting OR Non-destructive Layer Eraser across Image, Text, and Shape layers
    const shouldPaintMask =
      eraserTarget &&
      ((isPaintingMask && (mode === 'brush' || isEraserMode)) ||
        (isEraserMode &&
          (eraserTarget.type === 'image' ||
            eraserTarget.type === 'text' ||
            eraserTarget.type === 'shape')));

    if (shouldPaintMask && eraserTarget) {
      const effectiveHide = isEraserMode ? true : maskPaintMode === 'hide';
      let smartBgEraserMask: Uint8ClampedArray | null = null;
      if (mode === 'background-eraser' && afterCanvasRef.current) {
        const sw = afterCanvasRef.current.width;
        const sh = afterCanvasRef.current.height;
        const aCtx = afterCanvasRef.current.getContext('2d', { willReadFrequently: true });
        if (aCtx && sw > 0 && sh > 0) {
          const srcData = aCtx.getImageData(0, 0, sw, sh);
          smartBgEraserMask = await eraseBackgroundStrokeAsync(
            srcData.data,
            sw,
            sh,
            displayPoints,
            brushSize,
            toolTolerance
          );
        }
      }

      const paintMaskStrokes = async () => {
        const strokeMaskC = document.createElement('canvas');
        strokeMaskC.width = w;
        strokeMaskC.height = h;
        const smCtx = strokeMaskC.getContext('2d');
        if (smCtx) {
          if (smartBgEraserMask && afterCanvasRef.current) {
            const sw = afterCanvasRef.current.width;
            const sh = afterCanvasRef.current.height;
            const tmpC = document.createElement('canvas');
            tmpC.width = sw;
            tmpC.height = sh;
            const tmpCtx = tmpC.getContext('2d');
            if (tmpCtx) {
              tmpCtx.putImageData(new ImageData(new Uint8ClampedArray(smartBgEraserMask), sw, sh), 0, 0);
              smCtx.drawImage(tmpC, 0, 0, w, h);
            }
          } else {
            smCtx.lineCap = 'round';
            smCtx.lineJoin = 'round';
            smCtx.lineWidth = scaledBrushSize;
            smCtx.strokeStyle = '#ffffff';
            smCtx.fillStyle = '#ffffff';
            if (docPoints.length === 1) {
              smCtx.beginPath();
              smCtx.arc(
                docPoints[0].x * w,
                docPoints[0].y * h,
                Math.max(1, scaledBrushSize / 2),
                0,
                Math.PI * 2
              );
              smCtx.fill();
            } else {
              smCtx.beginPath();
              smCtx.moveTo(docPoints[0].x * w, docPoints[0].y * h);
              for (let i = 1; i < docPoints.length; i++) {
                smCtx.lineTo(docPoints[i].x * w, docPoints[i].y * h);
              }
              smCtx.stroke();
            }
          }
          if (selection) {
            const selMask = buildSelectionMaskCanvas(selection, w, h, selectionFeather * resScale);
            if (selMask) {
              smCtx.globalCompositeOperation = 'destination-in';
              smCtx.drawImage(selMask, 0, 0);
              smCtx.globalCompositeOperation = 'source-over';
            }
          }
          ctx.save();
          ctx.globalAlpha = Math.max(0.08, brushOpacity / 100);
          ctx.globalCompositeOperation = effectiveHide ? 'destination-out' : 'source-over';
          ctx.drawImage(strokeMaskC, 0, 0);
          ctx.restore();
        }
        const maskUrl = await canvasToDataUrlAsync(c, 'image/png');
        updateLayerProps(
          eraserTarget.id,
          {
            hasMask: true,
            maskEnabled: true,
            maskDataUrl: maskUrl,
          },
          true
        );
      };

      if (eraserTarget.maskDataUrl) {
        await new Promise<void>((resolve) => {
          const maskImg = new Image();
          maskImg.onload = () => {
            ctx.drawImage(maskImg, 0, 0, w, h);
            void paintMaskStrokes().then(resolve);
          };
          maskImg.onerror = () => resolve();
          maskImg.src = eraserTarget.maskDataUrl!;
        });
      } else {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, w, h);
        await paintMaskStrokes();
      }
      return;
    }

    // Use doc-space points when updating full-canvas paint layer or creating one cleanly
    const useCropAlignedBox =
      Boolean(activeDoc.crop) &&
      (!activeDoc.transform ||
        (activeDoc.transform.rotation90 === 0 &&
          !activeDoc.transform.flipH &&
          !activeDoc.transform.flipV &&
          Math.abs(activeDoc.transform.straighten) < 0.05));

    // Apply Brush Smoothing when painting/retouching freehand
    const smoothRawPoints = (
      rawPts: Array<{ x: number; y: number; pressure?: number; tiltX?: number; tiltY?: number }>,
      smoothingPct: number
    ) => {
      if (smoothingPct < 10 || rawPts.length < 3 || mode === 'gradient' || mode === 'pencil') {
        return rawPts;
      }
      const passes = smoothingPct >= 65 ? 2 : 1;
      let curr = rawPts;
      for (let pass = 0; pass < passes; pass++) {
        const next: Array<{ x: number; y: number; pressure?: number; tiltX?: number; tiltY?: number }> = [curr[0]];
        for (let i = 1; i < curr.length - 1; i++) {
          const blend = Math.min(0.45, (smoothingPct / 100) * 0.45);
          const avgX = (curr[i - 1].x + curr[i + 1].x) * 0.5;
          const avgY = (curr[i - 1].y + curr[i + 1].y) * 0.5;
          next.push({
            x: curr[i].x * (1 - blend) + avgX * blend,
            y: curr[i].y * (1 - blend) + avgY * blend,
            pressure: curr[i].pressure,
            tiltX: curr[i].tiltX,
            tiltY: curr[i].tiltY,
          });
        }
        next.push(curr[curr.length - 1]);
        curr = next;
      }
      return curr;
    };

    const rawPts = useCropAlignedBox ? displayPoints : docPoints;
    const pts = smoothRawPoints(rawPts, brushSmoothing);
    const symAxes =
      mode === 'brush' || mode === 'pencil' || mode === 'eraser' || mode === 'background-eraser'
        ? Math.max(1, Math.min(12, Math.round(brushSymmetryCount || 1)))
        : 1;

    // Prepare sample source canvas for Clone Stamp / Healing (All Layers vs Current Layer)
    let sampleSourceCanvas: HTMLCanvasElement | null = afterCanvasRef.current;
    if (
      (mode === 'clone-stamp' || mode === 'healing' || mode === 'healing-brush') &&
      !cloneSampleAllLayers &&
      selectedLayer?.rasterDataUrl
    ) {
      const sw = sampleSourceCanvas?.width || renderSize.w;
      const sh = sampleSourceCanvas?.height || renderSize.h;
      const layerCanvas = document.createElement('canvas');
      layerCanvas.width = sw;
      layerCanvas.height = sh;
      const lCtx = layerCanvas.getContext('2d');
      if (lCtx) {
        await new Promise<void>((resolve) => {
          const lImg = new Image();
          lImg.onload = () => {
            lCtx.drawImage(lImg, 0, 0, sw, sh);
            resolve();
          };
          lImg.onerror = () => resolve();
          lImg.src = selectedLayer.rasterDataUrl!;
        });
        sampleSourceCanvas = layerCanvas;
      }
    }

    const drawDotOrPath = (targetCtx: CanvasRenderingContext2D, strokeW: number, smoothBezier = false) => {
      targetCtx.lineWidth = strokeW;
      const cx = w / 2;
      const cy = h / 2;
      for (let symIdx = 0; symIdx < symAxes; symIdx++) {
        const theta = (Math.PI * 2 * symIdx) / symAxes;
        targetCtx.save();
        if (theta !== 0) {
          targetCtx.translate(cx, cy);
          targetCtx.rotate(theta);
          targetCtx.translate(-cx, -cy);
        }
        if (pts.length === 1) {
          targetCtx.beginPath();
          targetCtx.arc(pts[0].x * w, pts[0].y * h, Math.max(0.75, strokeW / 2), 0, Math.PI * 2);
          targetCtx.fillStyle = targetCtx.strokeStyle;
          targetCtx.fill();
        } else {
          targetCtx.beginPath();
          targetCtx.moveTo(pts[0].x * w, pts[0].y * h);
          if (smoothBezier && pts.length > 2) {
            for (let i = 1; i < pts.length - 1; i++) {
              const midX = ((pts[i].x + pts[i + 1].x) * 0.5) * w;
              const midY = ((pts[i].y + pts[i + 1].y) * 0.5) * h;
              targetCtx.quadraticCurveTo(pts[i].x * w, pts[i].y * h, midX, midY);
            }
            const last = pts[pts.length - 1];
            targetCtx.lineTo(last.x * w, last.y * h);
          } else {
            for (let i = 1; i < pts.length; i++) {
              targetCtx.lineTo(pts[i].x * w, pts[i].y * h);
            }
          }
          targetCtx.stroke();
        }
        targetCtx.restore();
      }
    };

    const drawSpacedBrushDabs = (targetCtx: CanvasRenderingContext2D, diameter: number) => {
      const stepPx = Math.max(2.5, (Math.max(5, brushSpacing) / 100) * diameter);
      const cx = w / 2;
      const cy = h / 2;
      let dabCounter = 0;
      const stampSingleDab = (
        px: number,
        py: number,
        radius: number,
        curvedP: number,
        tiltAngle: number,
        tiltSquash: number,
        alphaMul: number
      ) => {
        targetCtx.save();
        if (pressureSensitivity && curvedP < 0.99) {
          targetCtx.globalAlpha *= Math.max(0.3, Math.min(1, 0.35 + 0.65 * curvedP));
        }
        targetCtx.globalAlpha *= alphaMul;
        targetCtx.translate(px, py);
        if (tiltSquash < 0.99) {
          targetCtx.rotate(tiltAngle);
          targetCtx.scale(1, tiltSquash);
        }
        targetCtx.beginPath();
        if (brushHardness < 92) {
          const innerR = Math.max(0.1, radius * (brushHardness / 108));
          const g = targetCtx.createRadialGradient(0, 0, innerR, 0, 0, radius);
          g.addColorStop(0, brushColor);
          g.addColorStop(1, 'transparent');
          targetCtx.fillStyle = g;
        } else {
          targetCtx.fillStyle = brushColor;
        }
        targetCtx.arc(0, 0, radius, 0, Math.PI * 2);
        targetCtx.fill();
        targetCtx.restore();
      };
      const stampAt = (px: number, py: number, pressure = 1, tiltX = 0, tiltY = 0) => {
        const curvedP = applyPressureResponseCurve(pressure, pressureCurve);
        const pScale = pressureSensitivity ? Math.max(0.28, Math.min(1.2, curvedP)) : 1;
        const radius = Math.max(1.5, (diameter * pScale) / 2);
        const tiltMag = Math.hypot(tiltX, tiltY);
        const tiltSquash = tiltMag > 6 ? Math.max(0.42, 1 - Math.min(55, tiltMag) / 95) : 1;
        const baseTiltAngle = tiltMag > 6 ? Math.atan2(tiltY, tiltX) : 0;
        const dx = px - cx;
        const dy = py - cy;

        for (let symIdx = 0; symIdx < symAxes; symIdx++) {
          const theta = (Math.PI * 2 * symIdx) / symAxes;
          const cos = Math.cos(theta);
          const sin = Math.sin(theta);
          const rx = cx + dx * cos - dy * sin;
          const ry = cy + dx * sin + dy * cos;
          stampSingleDab(rx, ry, radius, curvedP, baseTiltAngle + theta, tiltSquash, 1);
          if (brushDualTip && radius >= 2) {
            const jitterAngle = baseTiltAngle + theta + ((dabCounter % 7) - 3) * 0.45 + Math.PI / 2;
            const spreadDist = radius * (0.55 + ((dabCounter % 5) * 0.14));
            stampSingleDab(
              rx + Math.cos(jitterAngle) * spreadDist,
              ry + Math.sin(jitterAngle) * spreadDist,
              Math.max(1.1, radius * 0.42),
              curvedP,
              jitterAngle,
              0.78,
              0.48
            );
          }
        }
        dabCounter++;
      };
      stampAt(
        pts[0].x * w,
        pts[0].y * h,
        pts[0].pressure ?? 1,
        pts[0].tiltX ?? 0,
        pts[0].tiltY ?? 0
      );
      let accum = 0;
      for (let i = 1; i < pts.length; i++) {
        const x0 = pts[i - 1].x * w;
        const y0 = pts[i - 1].y * h;
        const x1 = pts[i].x * w;
        const y1 = pts[i].y * h;
        const p0 = pts[i - 1].pressure ?? 1;
        const p1 = pts[i].pressure ?? 1;
        const tx0 = pts[i - 1].tiltX ?? 0;
        const tx1 = pts[i].tiltX ?? 0;
        const ty0 = pts[i - 1].tiltY ?? 0;
        const ty1 = pts[i].tiltY ?? 0;
        const seg = Math.hypot(x1 - x0, y1 - y0);
        if (seg < 0.01) continue;
        let d = stepPx - accum;
        while (d <= seg) {
          const t = d / seg;
          stampAt(
            x0 + (x1 - x0) * t,
            y0 + (y1 - y0) * t,
            p0 + (p1 - p0) * t,
            tx0 + (tx1 - tx0) * t,
            ty0 + (ty1 - ty0) * t
          );
          d += stepPx;
        }
        accum = seg - (d - stepPx);
      }
    };

    const finalize = async () => {
      // Draw onto isolated strokeCanvas first so selection clipping only clips the new stroke
      const strokeCanvas = document.createElement('canvas');
      strokeCanvas.width = w;
      strokeCanvas.height = h;
      const sCtx = strokeCanvas.getContext('2d', { willReadFrequently: true });
      if (!sCtx) return;

      sCtx.save();
      sCtx.lineCap = 'round';
      sCtx.lineJoin = 'round';
      sCtx.globalAlpha = Math.max(0.05, brushOpacity / 100);

      if (mode === 'background-eraser' && afterCanvasRef.current) {
        const sw = afterCanvasRef.current.width;
        const sh = afterCanvasRef.current.height;
        const aCtx = afterCanvasRef.current.getContext('2d', { willReadFrequently: true });
        if (aCtx && sw > 0 && sh > 0) {
          const srcData = aCtx.getImageData(0, 0, sw, sh);
          const bgMatte = await eraseBackgroundStrokeAsync(
            srcData.data,
            sw,
            sh,
            displayPoints,
            brushSize,
            toolTolerance
          );
          const tmp = document.createElement('canvas');
          tmp.width = sw;
          tmp.height = sh;
          const tCtx = tmp.getContext('2d');
          if (tCtx) {
            tCtx.putImageData(new ImageData(new Uint8ClampedArray(bgMatte), sw, sh), 0, 0);
            sCtx.globalAlpha = Math.max(0.08, brushOpacity / 100);
            sCtx.drawImage(tmp, 0, 0, w, h);
          }
        }
      } else if (mode === 'eraser' || mode === 'background-eraser') {
        sCtx.globalAlpha = Math.max(0.05, brushOpacity / 100);
        sCtx.strokeStyle = 'rgba(0,0,0,1)';
        drawDotOrPath(sCtx, scaledBrushSize);
      } else if (mode === 'gradient') {
        const p0 = pts[0];
        const p1 =
          pts.length >= 2 &&
          (Math.abs(pts[pts.length - 1].x - p0.x) > 0.01 || Math.abs(pts[pts.length - 1].y - p0.y) > 0.01)
            ? pts[pts.length - 1]
            : { x: Math.min(1, p0.x + 0.35), y: Math.min(1, p0.y + 0.35) };

        renderGradientOnContext(
          sCtx,
          w,
          h,
          p0,
          p1,
          gradientType,
          gradientColorMode,
          brushColor,
          backgroundColor
        );
      } else if (mode === 'pattern-stamp') {
        const pat = createTilePattern(sCtx, brushColor, backgroundColor);
        if (pat) {
          sCtx.strokeStyle = pat;
          sCtx.fillStyle = pat;
        } else {
          sCtx.strokeStyle = brushColor;
        }
        drawDotOrPath(sCtx, scaledBrushSize, true);
      } else if ((mode === 'history-brush' || mode === 'art-history-brush') && activeDoc.originalDataUrl) {
        const origImg = await new Promise<HTMLImageElement | null>((resolve) => {
          const im = new Image();
          im.onload = () => resolve(im);
          im.onerror = () => resolve(null);
          im.src = activeDoc.originalDataUrl;
        });
        if (mode === 'art-history-brush' && origImg) {
          const sampleC = document.createElement('canvas');
          sampleC.width = w;
          sampleC.height = h;
          const sampleCtx = sampleC.getContext('2d', { willReadFrequently: true });
          sampleCtx?.drawImage(origImg, 0, 0, w, h);
          const origPixels = sampleCtx?.getImageData(0, 0, w, h).data;
          const dabRx = Math.max(3, scaledBrushSize * 0.55);
          const dabRy = Math.max(2, scaledBrushSize * 0.24);
          for (let i = 0; i < pts.length; i++) {
            const px = Math.max(0, Math.min(w - 1, Math.round(pts[i].x * (w - 1))));
            const py = Math.max(0, Math.min(h - 1, Math.round(pts[i].y * (h - 1))));
            let fillCol = brushColor;
            if (origPixels) {
              const idx = (py * w + px) * 4;
              const boost = (i % 3 === 0 ? 12 : i % 3 === 1 ? -10 : 4);
              const cr = Math.max(0, Math.min(255, origPixels[idx] + boost));
              const cg = Math.max(0, Math.min(255, origPixels[idx + 1] + boost));
              const cb = Math.max(0, Math.min(255, origPixels[idx + 2] + boost));
              fillCol = `rgba(${cr},${cg},${cb},0.88)`;
            }
            const nextPt = pts[Math.min(pts.length - 1, i + 1)];
            const prevPt = pts[Math.max(0, i - 1)];
            const angle = Math.atan2((nextPt.y - prevPt.y) * h, (nextPt.x - prevPt.x) * w) + ((i % 5) - 2) * 0.16;
            sCtx.save();
            sCtx.translate(pts[i].x * w, pts[i].y * h);
            sCtx.rotate(angle);
            sCtx.fillStyle = fillCol;
            sCtx.beginPath();
            sCtx.ellipse(0, 0, dabRx, dabRy, 0, 0, Math.PI * 2);
            sCtx.fill();
            sCtx.restore();
          }
        } else {
          sCtx.strokeStyle = '#ffffff';
          sCtx.fillStyle = '#ffffff';
          drawDotOrPath(sCtx, scaledBrushSize, true);
          if (origImg) {
            sCtx.globalCompositeOperation = 'source-in';
            sCtx.drawImage(origImg, 0, 0, w, h);
            sCtx.globalCompositeOperation = 'source-over';
          }
        }
      } else if (mode === 'color-replacement' && afterCanvasRef.current) {
        const sw = afterCanvasRef.current.width;
        const sh = afterCanvasRef.current.height;
        const aCtx = afterCanvasRef.current.getContext('2d', { willReadFrequently: true });
        if (aCtx && sw > 0 && sh > 0) {
          const srcData = aCtx.getImageData(0, 0, sw, sh);
          const replaced = await synthesizeColorReplacementAsync(
            srcData.data,
            sw,
            sh,
            displayPoints,
            brushSize,
            brushOpacity,
            hexToRgbTuple(brushColor),
            toolTolerance
          );
          const tmp = document.createElement('canvas');
          tmp.width = sw;
          tmp.height = sh;
          const tCtx = tmp.getContext('2d');
          if (tCtx) {
            tCtx.putImageData(new ImageData(new Uint8ClampedArray(replaced), sw, sh), 0, 0);
            sCtx.globalAlpha = 1;
            sCtx.drawImage(tmp, 0, 0, w, h);
          }
        }
      } else if (mode === 'mixer-brush' && afterCanvasRef.current) {
        const sw = afterCanvasRef.current.width;
        const sh = afterCanvasRef.current.height;
        const aCtx = afterCanvasRef.current.getContext('2d', { willReadFrequently: true });
        if (aCtx && sw > 0 && sh > 0) {
          const srcData = aCtx.getImageData(0, 0, sw, sh);
          const mixed = await synthesizeMixerBrushAsync(
            srcData.data,
            sw,
            sh,
            displayPoints,
            brushSize,
            brushOpacity,
            brushFlow,
            hexToRgbTuple(brushColor)
          );
          const tmp = document.createElement('canvas');
          tmp.width = sw;
          tmp.height = sh;
          const tCtx = tmp.getContext('2d');
          if (tCtx) {
            tCtx.putImageData(new ImageData(new Uint8ClampedArray(mixed), sw, sh), 0, 0);
            sCtx.globalAlpha = 1;
            sCtx.drawImage(tmp, 0, 0, w, h);
          }
        }
      } else if (mode === 'red-eye' && afterCanvasRef.current) {
        const sw = afterCanvasRef.current.width;
        const sh = afterCanvasRef.current.height;
        const aCtx = afterCanvasRef.current.getContext('2d', { willReadFrequently: true });
        if (aCtx) {
          const imgData = aCtx.getImageData(0, 0, sw, sh);
          const d = imgData.data;
          const out = new Uint8ClampedArray(sw * sh * 4);
          const rad = Math.max(4, Math.round(brushSize * 0.55));
          let fixedPixels = 0;
          for (const p of displayPoints) {
            const cx = Math.round(p.x * (sw - 1));
            const cy = Math.round(p.y * (sh - 1));
            const y0 = Math.max(0, cy - rad);
            const y1 = Math.min(sh - 1, cy + rad);
            const x0 = Math.max(0, cx - rad);
            const x1 = Math.min(sw - 1, cx + rad);
            for (let py = y0; py <= y1; py++) {
              for (let px = x0; px <= x1; px++) {
                const dist = Math.hypot(px - cx, py - cy);
                if (dist > rad) continue;
                const idx = (py * sw + px) * 4;
                const r = d[idx];
                const g = d[idx + 1];
                const b = d[idx + 2];
                // Preserve natural white/iris glints
                if (r > 210 && g > 210 && b > 210) continue;
                if (r > Math.max(g, b) * 1.22 && r > 55) {
                  const falloff = 1 - (dist / Math.max(1, rad)) * 0.35;
                  const dark = Math.round((g * 0.55 + b * 0.45) * 0.65);
                  out[idx] = Math.max(8, dark);
                  out[idx + 1] = Math.max(8, Math.round(g * 0.8));
                  out[idx + 2] = Math.max(8, Math.round(b * 0.8));
                  out[idx + 3] = Math.min(255, Math.round(245 * falloff));
                  fixedPixels++;
                }
              }
            }
          }
          const tmp = document.createElement('canvas');
          tmp.width = sw;
          tmp.height = sh;
          const tCtx = tmp.getContext('2d');
          if (tCtx) {
            tCtx.putImageData(new ImageData(out, sw, sh), 0, 0);
            sCtx.globalAlpha = 1;
            sCtx.drawImage(tmp, 0, 0, w, h);
          }
          if (fixedPixels > 0) {
            showToast(`Removed red-eye across ${fixedPixels.toLocaleString()} px`);
          }
        }
      } else if (mode === 'clone-stamp' && sampleSourceCanvas) {
        const sw = sampleSourceCanvas.width;
        const sh = sampleSourceCanvas.height;
        const srcNorm = cloneSource ?? {
          x: Math.max(0.05, displayPoints[0].x - 0.12),
          y: Math.max(0.05, displayPoints[0].y - 0.08),
        };
        if (cloneAligned && !cloneOffsetRef.current) {
          cloneOffsetRef.current = {
            dx: srcNorm.x - displayPoints[0].x,
            dy: srcNorm.y - displayPoints[0].y,
          };
        }
        const dxNorm =
          cloneAligned && cloneOffsetRef.current
            ? cloneOffsetRef.current.dx
            : srcNorm.x - displayPoints[0].x;
        const dyNorm =
          cloneAligned && cloneOffsetRef.current
            ? cloneOffsetRef.current.dy
            : srcNorm.y - displayPoints[0].y;
        const rSrc = Math.max(4, Math.round(brushSize / 2));
        const rDst = Math.max(4, Math.round(scaledBrushSize / 2));
        const stamp = document.createElement('canvas');
        stamp.width = rSrc * 2;
        stamp.height = rSrc * 2;
        const stCtx = stamp.getContext('2d');
        if (stCtx) {
          const drawCloneDab = (dNormX: number, dNormY: number, pNormX: number, pNormY: number) => {
            const sx = Math.max(rSrc, Math.min(sw - rSrc, Math.round((dNormX + dxNorm) * sw)));
            const sy = Math.max(rSrc, Math.min(sh - rSrc, Math.round((dNormY + dyNorm) * sh)));
            const tx = Math.round(pNormX * w);
            const ty = Math.round(pNormY * h);
            stCtx.clearRect(0, 0, rSrc * 2, rSrc * 2);
            stCtx.globalCompositeOperation = 'source-over';
            stCtx.drawImage(sampleSourceCanvas, sx - rSrc, sy - rSrc, rSrc * 2, rSrc * 2, 0, 0, rSrc * 2, rSrc * 2);
            stCtx.globalCompositeOperation = 'destination-in';
            const maskGrad = stCtx.createRadialGradient(rSrc, rSrc, rSrc * 0.25, rSrc, rSrc, rSrc);
            maskGrad.addColorStop(0, 'rgba(0,0,0,1)');
            maskGrad.addColorStop(1, 'rgba(0,0,0,0)');
            stCtx.fillStyle = maskGrad;
            stCtx.fillRect(0, 0, rSrc * 2, rSrc * 2);
            sCtx.drawImage(stamp, tx - rDst, ty - rDst, rDst * 2, rDst * 2);
          };

          const stepPx = Math.max(2.5, rDst * 0.45);
          drawCloneDab(displayPoints[0].x, displayPoints[0].y, pts[0].x, pts[0].y);
          for (let i = 1; i < displayPoints.length; i++) {
            const dp0 = displayPoints[i - 1];
            const dp1 = displayPoints[i];
            const tp0 = pts[Math.min(i - 1, pts.length - 1)];
            const tp1 = pts[Math.min(i, pts.length - 1)];
            const segPx = Math.hypot((tp1.x - tp0.x) * w, (tp1.y - tp0.y) * h);
            const steps = Math.max(1, Math.ceil(segPx / stepPx));
            for (let s = 1; s <= steps; s++) {
              const t = s / steps;
              drawCloneDab(
                dp0.x + (dp1.x - dp0.x) * t,
                dp0.y + (dp1.y - dp0.y) * t,
                tp0.x + (tp1.x - tp0.x) * t,
                tp0.y + (tp1.y - tp0.y) * t
              );
            }
          }
        }
      } else if ((mode === 'healing' || mode === 'healing-brush') && sampleSourceCanvas) {
        const sw = sampleSourceCanvas.width;
        const sh = sampleSourceCanvas.height;
        const aCtx = sampleSourceCanvas.getContext('2d');
        if (aCtx) {
          const srcData = aCtx.getImageData(0, 0, sw, sh);
          const effectiveSource =
            cloneAligned && cloneOffsetRef.current
              ? {
                  x: Math.max(0.01, Math.min(0.99, displayPoints[0].x + cloneOffsetRef.current.dx)),
                  y: Math.max(0.01, Math.min(0.99, displayPoints[0].y + cloneOffsetRef.current.dy)),
                }
              : cloneSource;
          if (cloneAligned && !cloneOffsetRef.current && cloneSource) {
            cloneOffsetRef.current = {
              dx: cloneSource.x - displayPoints[0].x,
              dy: cloneSource.y - displayPoints[0].y,
            };
          }
          const healed = await synthesizeHealingAsync(
            srcData.data,
            sw,
            sh,
            displayPoints,
            brushSize,
            brushOpacity,
            effectiveSource
          );
          const tmp = document.createElement('canvas');
          tmp.width = sw;
          tmp.height = sh;
          const tCtx = tmp.getContext('2d');
          if (tCtx) {
            tCtx.putImageData(new ImageData(new Uint8ClampedArray(healed), sw, sh), 0, 0);
            sCtx.globalAlpha = 1;
            sCtx.drawImage(tmp, 0, 0, w, h);
          }
        }
      } else if (mode === 'retouch' && afterCanvasRef.current) {
        const sw = afterCanvasRef.current.width;
        const sh = afterCanvasRef.current.height;
        const aCtx = afterCanvasRef.current.getContext('2d');
        if (aCtx) {
          const srcData = aCtx.getImageData(0, 0, sw, sh);
          const softened = await synthesizeRetouchAsync(
            srcData.data,
            sw,
            sh,
            displayPoints,
            brushSize,
            brushOpacity
          );
          const tmp = document.createElement('canvas');
          tmp.width = sw;
          tmp.height = sh;
          const tCtx = tmp.getContext('2d');
          if (tCtx) {
            tCtx.putImageData(new ImageData(new Uint8ClampedArray(softened), sw, sh), 0, 0);
            sCtx.globalAlpha = 1;
            sCtx.drawImage(tmp, 0, 0, w, h);
          }
        }
      } else if (mode === 'sharpen' && afterCanvasRef.current) {
        const sw = afterCanvasRef.current.width;
        const sh = afterCanvasRef.current.height;
        const aCtx = afterCanvasRef.current.getContext('2d');
        if (aCtx) {
          const srcData = aCtx.getImageData(0, 0, sw, sh);
          const sharpened = await synthesizeSharpenAsync(
            srcData.data,
            sw,
            sh,
            displayPoints,
            brushSize,
            brushOpacity
          );
          const tmp = document.createElement('canvas');
          tmp.width = sw;
          tmp.height = sh;
          const tCtx = tmp.getContext('2d');
          if (tCtx) {
            tCtx.putImageData(new ImageData(new Uint8ClampedArray(sharpened), sw, sh), 0, 0);
            sCtx.globalAlpha = 1;
            sCtx.drawImage(tmp, 0, 0, w, h);
          }
        }
      } else if (mode === 'smudge' && afterCanvasRef.current) {
        const sw = afterCanvasRef.current.width;
        const sh = afterCanvasRef.current.height;
        const aCtx = afterCanvasRef.current.getContext('2d');
        if (aCtx) {
          const srcData = aCtx.getImageData(0, 0, sw, sh);
          const smudged = await synthesizeSmudgeAsync(
            srcData.data,
            sw,
            sh,
            displayPoints,
            brushSize,
            brushOpacity
          );
          const tmp = document.createElement('canvas');
          tmp.width = sw;
          tmp.height = sh;
          const tCtx = tmp.getContext('2d');
          if (tCtx) {
            tCtx.putImageData(new ImageData(new Uint8ClampedArray(smudged), sw, sh), 0, 0);
            sCtx.globalAlpha = 1;
            sCtx.drawImage(tmp, 0, 0, w, h);
          }
        }
      } else if (mode === 'dodge-burn' && afterCanvasRef.current) {
        const sw = afterCanvasRef.current.width;
        const sh = afterCanvasRef.current.height;
        const aCtx = afterCanvasRef.current.getContext('2d');
        if (aCtx) {
          const srcData = aCtx.getImageData(0, 0, sw, sh);
          const adjusted = await applyDodgeBurnAsync(
            srcData.data,
            sw,
            sh,
            displayPoints,
            brushSize,
            (brushOpacity * brushFlow) / 100,
            dodgeBurnMode
          );
          const tmp = document.createElement('canvas');
          tmp.width = sw;
          tmp.height = sh;
          const tCtx = tmp.getContext('2d');
          if (tCtx) {
            tCtx.putImageData(new ImageData(new Uint8ClampedArray(adjusted), sw, sh), 0, 0);
            sCtx.globalAlpha = 1;
            sCtx.drawImage(tmp, 0, 0, w, h);
          }
        }
      } else if (mode === 'pencil') {
        sCtx.strokeStyle = brushColor;
        sCtx.lineCap = 'square';
        sCtx.lineJoin = 'miter';
        drawDotOrPath(sCtx, Math.max(1, Math.round(scaledBrushSize * 0.3)), false);
      } else if (mode === 'pen') {
        sCtx.strokeStyle = brushColor;
        drawDotOrPath(sCtx, Math.max(1.5, Math.round(scaledBrushSize * 0.3)), true);
        savePenPath(pts, false);
      } else {
        sCtx.strokeStyle = brushColor;
        sCtx.globalAlpha = Math.max(0.05, ((brushOpacity / 100) * brushFlow) / 100);
        const hasPressureVariation =
          pressureSensitivity && pts.some((p) => p.pressure !== undefined && Math.abs(p.pressure - 1) > 0.05);
        if (brushSpacing >= 25 || brushHardness < 92 || hasPressureVariation) {
          drawSpacedBrushDabs(sCtx, scaledBrushSize);
        } else {
          drawDotOrPath(sCtx, scaledBrushSize, true);
        }
      }
      sCtx.restore();

      // Universal Selection Clipping across all raster tools (with feathered mask!)
      if (selection && mode !== 'pen') {
        const selMask = buildSelectionMaskCanvas(selection, w, h, selectionFeather * resScale);
        if (selMask) {
          sCtx.globalCompositeOperation = 'destination-in';
          sCtx.drawImage(selMask, 0, 0);
          sCtx.globalCompositeOperation = 'source-over';
        }
      }

      const useBlend =
        mode === 'brush' ||
        mode === 'pencil' ||
        mode === 'color-replacement' ||
        mode === 'mixer-brush' ||
        mode === 'pattern-stamp' ||
        mode === 'gradient'
          ? brushBlendMode
          : 'source-over';
      const mergeSupportedMode =
        mode === 'brush' || mode === 'pencil' || mode === 'eraser' || mode === 'background-eraser';
      const activePaintTarget = isEraserMode ? eraserTarget : selectedLayer;
      const canMergeIntoSelectedPaint =
        mergeSupportedMode &&
        activePaintTarget &&
        activePaintTarget.type === 'paint' &&
        !useCropAlignedBox &&
        Math.abs(activePaintTarget.x ?? 0) < 0.002 &&
        Math.abs(activePaintTarget.y ?? 0) < 0.002 &&
        (isEraserMode || activePaintTarget.blendMode === useBlend);

      ctx.save();
      if (isEraserMode) {
        ctx.globalCompositeOperation = 'destination-out';
        ctx.drawImage(strokeCanvas, 0, 0);
      } else {
        ctx.globalCompositeOperation = canMergeIntoSelectedPaint ? toCanvas2dBlendMode(useBlend) : 'source-over';
        ctx.drawImage(strokeCanvas, 0, 0);
      }
      ctx.restore();

      const dataUrl = await canvasToDataUrlAsync(c, 'image/png');
      const gradientLabelMap: Record<typeof gradientType, string> = {
        linear: 'Linear',
        radial: 'Radial',
        angle: 'Angle',
        reflected: 'Reflected',
        diamond: 'Diamond',
      };
      const layerLabelMap: Partial<Record<typeof mode, string>> = {
        gradient: `${gradientLabelMap[gradientType]} Gradient`,
        pen: 'Vector Pen Path',
        'clone-stamp': 'Clone Stamp',
        'pattern-stamp': 'Pattern Stamp',
        'history-brush': 'History Restore',
        'art-history-brush': 'Art History Brush',
        healing: 'Spot Healing',
        'healing-brush': 'Healing Brush',
        'red-eye': 'Red Eye Fix',
        'color-replacement': 'Color Replacement',
        'mixer-brush': 'Mixer Brush',
        'dodge-burn': `${dodgeBurnMode[0].toUpperCase()}${dodgeBurnMode.slice(1)} Brush`,
        retouch: 'Retouch Soften',
        sharpen: 'Sharpen Detail',
        smudge: 'Smudge Push',
        pencil: 'Pencil Sketch',
        'background-eraser': 'Background Eraser',
      };

      if (canMergeIntoSelectedPaint && selectedLayer) {
        updateLayerProps(selectedLayer.id, { rasterDataUrl: dataUrl }, true);
      } else {
        addLayer('paint', {
          name: layerLabelMap[mode] ?? 'Brush Stroke',
          rasterDataUrl: dataUrl,
          blendMode: useBlend,
          ...(useCropAlignedBox && activeDoc.crop
            ? {
                x: activeDoc.crop.x,
                y: activeDoc.crop.y,
                width: activeDoc.crop.width,
                height: activeDoc.crop.height,
              }
            : {}),
        });
      }
    };

    if (
      selectedLayer?.type === 'paint' &&
      selectedLayer.rasterDataUrl &&
      !useCropAlignedBox &&
      (selectedLayer.x ?? 0) === 0 &&
      (selectedLayer.y ?? 0) === 0
    ) {
      const img = new Image();
      img.onload = () => {
        ctx.drawImage(img, 0, 0, w, h);
        void finalize();
      };
      img.src = selectedLayer.rasterDataUrl;
    } else {
      await finalize();
    }
  };

  const commitPenAnchors = (anchorsToCommit: BezierAnchor[], closed = false) => {
    if (!activeDoc || anchorsToCommit.length < 2) {
      setPenAnchors([]);
      penDraggingIdxRef.current = null;
      penDragTargetRef.current = null;
      if (editingPathId) setEditingPathId(null);
      return;
    }
    if (editingPathId) {
      updateSavedPath(editingPathId, anchorsToCommit, closed || anchorsToCommit.length >= 3);
      setEditingPathId(null);
      setPenAnchors([]);
      penDraggingIdxRef.current = null;
      penDragTargetRef.current = null;
      return;
    }
    if (penToolMode === 'shape') {
      const w = renderSize.w;
      const h = renderSize.h;
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const ctx = c.getContext('2d');
      if (ctx) {
        ctx.save();
        drawBezierPathOnContext(ctx, anchorsToCommit, w, h, closed || anchorsToCommit.length >= 3);
        ctx.fillStyle = brushColor;
        ctx.globalAlpha = Math.max(0.1, brushOpacity / 100);
        if (closed || anchorsToCommit.length >= 3) {
          ctx.fill();
        }
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = Math.max(2, Math.round(brushSize * 0.25));
        ctx.stroke();
        ctx.restore();
        void canvasToDataUrlAsync(c, 'image/png').then((dataUrl) => {
          addLayer('paint', {
            name: 'Vector Shape Layer',
            rasterDataUrl: dataUrl,
            opacity: 100,
            blendMode: 'source-over',
          });
        });
      }
      savePenPath(anchorsToCommit, closed || anchorsToCommit.length >= 3, 'Vector Shape Path');
      showToast('Created Bezier Shape layer & saved path');
    } else {
      savePenPath(anchorsToCommit, closed, `Pen Path ${(activeDoc.savedPaths?.length ?? 0) + 1}`);
      showToast('Saved Bezier path to Paths panel');
    }
    setPenAnchors([]);
    penDraggingIdxRef.current = null;
    penDragTargetRef.current = null;
  };

  const commitPolygonalLasso = (ptsToCommit: Array<{ x: number; y: number }>) => {
    if (ptsToCommit.length < 3) {
      setPolyLassoPoints([]);
      return;
    }
    const xs = ptsToCommit.map((p) => p.x);
    const ys = ptsToCommit.map((p) => p.y);
    const minX = Math.max(0, Math.min(...xs));
    const maxX = Math.min(1, Math.max(...xs));
    const minY = Math.max(0, Math.min(...ys));
    const maxY = Math.min(1, Math.max(...ys));
    const incoming = {
      x: minX,
      y: minY,
      width: Math.max(0.01, maxX - minX),
      height: Math.max(0.01, maxY - minY),
      shape: 'lasso' as const,
      points: ptsToCommit,
    };
    const merged = combineSelections(selection, incoming, selectionMode);
    setSelection(merged);
    setPolyLassoPoints([]);
    showToast(`Polygonal Lasso closed (${ptsToCommit.length} vertices)`);
  };

  useEffect(() => {
    const onCommitPen = () => commitPenAnchors(penAnchors, false);
    const onCommitPolygon = () => commitPolygonalLasso(polyLassoPoints);
    const onKeyCommit = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if ((e.key === 'Delete' || e.key === 'Backspace') && activeTool === 'slice-select' && selectedSliceId) {
        e.preventDefault();
        setCanvasSlices((prev) => prev.filter((s) => s.id !== selectedSliceId));
        setSelectedSliceId(null);
        showToast('Deleted selected export slice');
        return;
      }
      if (e.key === 'Enter') {
        if (activeTool === 'polygonal-lasso' && polyLassoPoints.length >= 3) {
          e.preventDefault();
          commitPolygonalLasso(polyLassoPoints);
        } else if ((activeTool === 'pen' || activeTool === 'freeform-pen') && penAnchors.length >= 2) {
          e.preventDefault();
          commitPenAnchors(penAnchors, false);
        }
      }
    };
    window.addEventListener('photomaster-commit-pen', onCommitPen);
    window.addEventListener('photomaster-commit-polygon', onCommitPolygon);
    window.addEventListener('keydown', onKeyCommit);
    return () => {
      window.removeEventListener('photomaster-commit-pen', onCommitPen);
      window.removeEventListener('photomaster-commit-polygon', onCommitPolygon);
      window.removeEventListener('keydown', onKeyCommit);
    };
  });

  const commitTypeMaskSelection = (promptState: { x: number; y: number; vertical: boolean; value: string }) => {
    const cleanText = promptState.value.trim() || 'MASK';
    const w = Math.max(64, renderSize.w || 800);
    const h = Math.max(64, renderSize.h || 600);
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    if (!ctx) {
      setTypeMaskPrompt(null);
      return;
    }
    const fontSize = Math.max(24, Math.round(Math.min(w, h) * 0.11));
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `700 ${fontSize}px sans-serif`;
    const lines = promptState.vertical ? cleanText.split('') : cleanText.split('\n');
    const lineH = Math.round(fontSize * 1.08);
    const totalH = lines.length * lineH;
    const startY = promptState.y * h - totalH / 2 + lineH / 2;
    lines.forEach((line, idx) => {
      ctx.fillText(line, promptState.x * w, startY + idx * lineH);
    });

    const data = ctx.getImageData(0, 0, w, h).data;
    const mask = new Uint8Array(w * h);
    let minX = w;
    let minY = h;
    let maxX = -1;
    let maxY = -1;
    let count = 0;
    for (let py = 0; py < h; py++) {
      for (let px = 0; px < w; px++) {
        if (data[(py * w + px) * 4 + 3] > 40) {
          mask[py * w + px] = 1;
          count++;
          if (px < minX) minX = px;
          if (px > maxX) maxX = px;
          if (py < minY) minY = py;
          if (py > maxY) maxY = py;
        }
      }
    }

    // Fallback rectangular glyph bounds in headless environments without text glyph rasterization
    if (count === 0) {
      const boxW = Math.max(16, Math.round((promptState.vertical ? fontSize : fontSize * cleanText.length * 0.6)));
      const boxH = Math.max(16, Math.round(totalH));
      minX = Math.max(0, Math.round(promptState.x * w - boxW / 2));
      maxX = Math.min(w - 1, minX + boxW);
      minY = Math.max(0, Math.round(promptState.y * h - boxH / 2));
      maxY = Math.min(h - 1, minY + boxH);
      for (let py = minY; py <= maxY; py++) {
        for (let px = minX; px <= maxX; px++) {
          mask[py * w + px] = 1;
          count++;
        }
      }
    }

    const maskDataUrl = createWandHighlightDataUrl(mask, w, h);
    const incoming = {
      x: minX / w,
      y: minY / h,
      width: Math.max(0.02, (maxX - minX + 1) / w),
      height: Math.max(0.02, (maxY - minY + 1) / h),
      shape: 'wand' as const,
      wandMask: { width: w, height: h, mask },
      maskDataUrl,
    };
    const merged = combineSelections(selection, incoming, selectionMode);
    setSelection(merged);
    setTypeMaskPrompt(null);
    showToast(`${promptState.vertical ? 'Vertical' : 'Horizontal'} Type Mask created (${count.toLocaleString()} px)`);
  };

  const resolveToolSnap = (
    nx: number,
    ny: number,
    opts?: {
      anchorOrigin?: { x: number; y: number } | null;
      movingBox?: { left: number; top: number; width: number; height: number } | null;
      excludeLayerId?: string;
      updateUi?: boolean;
    }
  ): PrecisionSnapResult => {
    if (!activeDoc) {
      return {
        snapped: { x: nx, y: ny },
        didSnap: false,
        kind: null,
        label: '',
        referenceLines: [],
      };
    }
    const res = computePrecisionSnap(
      { x: nx, y: ny },
      {
        doc: activeDoc,
        snapModes,
        anchorOrigin: opts?.anchorOrigin,
        movingBox: opts?.movingBox,
        draftPenAnchors: penAnchors,
        draftPolyPoints: polyLassoPoints,
        excludeLayerId: opts?.excludeLayerId,
        renderWidthPx: renderSize.w,
        renderHeightPx: renderSize.h,
        zoom,
      }
    );
    if (opts?.updateUi !== false) {
      setActiveSnapResult(res.didSnap || res.referenceLines.length > 0 ? res : null);
    }
    return res;
  };

  const handlePointerDown = (e: React.PointerEvent) => {
    if (!activeDoc) return;
    if (activePointersRef.current.size >= 2 || pinchStateRef.current?.active) return;
    try {
      (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    } catch {
      // Ignore synthetic events in tests
    }

    // Temporary Spacebar pan OR explicit Hand tool
    if (spacePressed || activeTool === 'hand') {
      setIsDraggingCanvas(true);
      dragOrigin.current = { x: e.clientX, y: e.clientY, startX: pan.x, startY: pan.y, mode: 'pan' };
      return;
    }

    if (activeTool === 'zoom') {
      setIsDraggingCanvas(true);
      dragOrigin.current = {
        x: e.clientX,
        y: e.clientY,
        startX: pan.x,
        startY: pan.y,
        startZoom: zoomRef.current,
        mode: 'scrub-zoom',
        moved: false,
      };
      return;
    }

    const { nx, ny } = getNormalizedCoords(e.clientX, e.clientY);

    if (activeTool === 'rotate-view') {
      setIsDraggingCanvas(true);
      dragOrigin.current = {
        x: e.clientX,
        y: e.clientY,
        startX: nx,
        startY: ny,
        startRotation: activeDoc.transform?.straighten ?? 0,
        mode: 'rotate-view',
        moved: false,
      };
      return;
    }

    if ((activeTool === 'clone-stamp' || activeTool === 'healing' || activeTool === 'healing-brush') && (e.altKey || clonePickMode)) {
      setCloneSource({ x: nx, y: ny });
      cloneOffsetRef.current = null;
      setClonePickMode(false);
      showToast(activeTool === 'clone-stamp' ? 'Clone Stamp source point set' : 'Healing sample source set');
      return;
    }

    // Update sampled pixel swatch for Color panel & bottom bar
    if (afterCanvasRef.current) {
      const ctx = afterCanvasRef.current.getContext('2d');
      if (ctx) {
        const px = Math.floor(nx * (afterCanvasRef.current.width - 1));
        const py = Math.floor(ny * (afterCanvasRef.current.height - 1));
        const hex = sampleCanvasPixelColor(ctx, px, py, eyedropperSampleSize);
        setSampledColor(hex);
        if (activeTool === 'eyedropper') {
          if (e.altKey) {
            setBackgroundColor(hex);
            showToast(`Sampled background color (${eyedropperSampleSize}) ${hex.toUpperCase()}`);
          } else {
            setBrushColor(hex);
            showToast(`Sampled foreground color (${eyedropperSampleSize}) ${hex.toUpperCase()}`);
          }
          setIsDrawing(true);
          return;
        }
        if (activeTool === 'color-sampler') {
          const pData = ctx.getImageData(px, py, 1, 1).data;
          const rgb: [number, number, number] = [pData[0] ?? 0, pData[1] ?? 0, pData[2] ?? 0];
          const nextIdx = colorSamplers.length >= 4 ? 1 : colorSamplers.length + 1;
          setColorSamplers((prev) => {
            const next = [...prev, { id: `sampler-${Date.now()}`, x: nx, y: ny, hex, rgb }];
            return next.length > 4 ? next.slice(next.length - 4) : next;
          });
          showToast(`Sampler #${nextIdx}: ${hex.toUpperCase()} (${rgb[0]}, ${rgb[1]}, ${rgb[2]})`);
          return;
        }
      }
    }

    if (activeTool === 'note') {
      const id = `note-${Date.now()}`;
      setCanvasNotes((prev) => [...prev, { id, x: nx, y: ny, text: `Note #${prev.length + 1}` }]);
      setEditingNoteId(id);
      showToast('Added annotation note — edit text on canvas');
      return;
    }

    if (activeTool === 'count') {
      const nextNum = countPins.length + 1;
      setCountPins((prev) => [...prev, { id: `count-${Date.now()}`, x: nx, y: ny, num: nextNum }]);
      showToast(`Count marker #${nextNum} placed`);
      return;
    }

    if (activeTool === 'ruler') {
      const snapStart = resolveToolSnap(nx, ny);
      const sx = snapStart.snapped.x;
      const sy = snapStart.snapped.y;
      setIsDrawing(true);
      setRulerMeasure({ x1: sx, y1: sy, x2: sx, y2: sy });
      return;
    }

    if (activeTool === 'move') {
      const hit = autoSelectLayer
        ? findHitOverlayLayer(activeDoc.layers, nx, ny, activeDoc.width, activeDoc.height)
        : null;
      const selectedLayer = activeDoc.layers.find((l) => l.id === activeDoc.selectedLayerId);
      const target =
        hit ??
        (selectedLayer && !selectedLayer.locked && isOverlayMovableLayer(selectedLayer)
          ? selectedLayer
          : activeDoc.layers.find((l) => l.visible && !l.locked && isOverlayMovableLayer(l)));

      if (target) {
        if (target.id !== activeDoc.selectedLayerId && autoSelectLayer) {
          selectLayer(target.id);
        }
        const defaultX = target.type === 'text' ? 0.5 : target.type === 'image' || target.type === 'paint' ? 0 : 0.1;
        const defaultY = target.type === 'text' ? 0.8 : target.type === 'image' || target.type === 'paint' ? 0 : 0.1;
        const multiStarts =
          selectedLayerIds.length > 1 && selectedLayerIds.includes(target.id)
            ? selectedLayerIds
                .map((id) => activeDoc.layers.find((l) => l.id === id))
                .filter((l): l is LayerItem => Boolean(l && !l.locked && isOverlayMovableLayer(l)))
                .map((l) => ({
                  id: l.id,
                  startX:
                    l.x ?? (l.type === 'text' ? 0.5 : l.type === 'image' || l.type === 'paint' ? 0 : 0.1),
                  startY:
                    l.y ?? (l.type === 'text' ? 0.8 : l.type === 'image' || l.type === 'paint' ? 0 : 0.1),
                  isText: l.type === 'text',
                }))
            : undefined;
        setIsDraggingCanvas(true);
        dragOrigin.current = {
          x: nx,
          y: ny,
          startX: target.x ?? defaultX,
          startY: target.y ?? defaultY,
          multiStarts,
          mode: 'move-layer',
          targetId: target.id,
          moved: false,
        };
      }
      return;
    }

    if (activeTool === 'text' || activeTool === 'vertical-text') {
      const hitText = findHitOverlayLayer(activeDoc.layers, nx, ny, activeDoc.width, activeDoc.height, ['text']);
      if (hitText) {
        selectLayer(hitText.id);
        setIsDraggingCanvas(true);
        dragOrigin.current = {
          x: nx,
          y: ny,
          startX: hitText.x ?? 0.5,
          startY: hitText.y ?? 0.5,
          mode: 'move-layer',
          targetId: hitText.id,
          moved: false,
        };
        return;
      }
      if (activeTool === 'vertical-text') {
        addLayer('text', {
          name: 'Vertical Text',
          textContent: 'P\nH\nO\nT\nO',
          textColor: brushColor,
          fontSize: Math.max(20, Math.round(activeDoc.width * 0.045)),
          lineHeight: 1.05,
          x: nx,
          y: ny,
        });
        showToast('Added vertical text layer — edit characters or drag to position');
      } else {
        addLayer('text', {
          name: 'Text Layer',
          textContent: 'PHOTO MASTER',
          textColor: brushColor,
          fontSize: Math.max(24, Math.round(activeDoc.width * 0.055)),
          x: nx,
          y: ny,
        });
        showToast('Added text layer — edit text in Top Bar or drag to position');
      }
      return;
    }

    if (activeTool === 'text-mask' || activeTool === 'vertical-text-mask') {
      setTypeMaskPrompt({
        x: nx,
        y: ny,
        vertical: activeTool === 'vertical-text-mask',
        value: 'MASK',
      });
      return;
    }

    if (activeTool === 'shape') {
      const snapStart = resolveToolSnap(nx, ny);
      const sx = snapStart.snapped.x;
      const sy = snapStart.snapped.y;
      setIsDrawing(true);
      drawPoints.current = [{ x: sx, y: sy }];
      setDraftShapePreview({ x: sx, y: sy, dx: 0, dy: 0 });
      return;
    }

    if ((activeTool === 'paint-bucket' || activeTool === 'pattern-drop') && afterCanvasRef.current) {
      const w = afterCanvasRef.current.width;
      const h = afterCanvasRef.current.height;
      const selectedLayer = activeDoc.layers.find((l) => l.id === activeDoc.selectedLayerId);

      const executeBucketFill = (sampleCanvas: HTMLCanvasElement) => {
        const sCtx = sampleCanvas.getContext('2d', { willReadFrequently: true });
        if (!sCtx) return;
        const imgData = sCtx.getImageData(0, 0, w, h);

        if (activeTool === 'pattern-drop') {
          const region = computeFloodFillRegion(imgData.data, w, h, nx * w, ny * h, toolTolerance, wandContiguous);
          const c = document.createElement('canvas');
          c.width = w;
          c.height = h;
          const ctx = c.getContext('2d');
          if (ctx) {
            const pat = createTilePattern(ctx, brushColor, backgroundColor);
            ctx.save();
            ctx.globalAlpha = Math.max(0.05, brushOpacity / 100);
            ctx.fillStyle = pat ?? brushColor;
            ctx.fillRect(0, 0, w, h);
            ctx.restore();

            const maskC = document.createElement('canvas');
            maskC.width = w;
            maskC.height = h;
            const mCtx = maskC.getContext('2d');
            if (mCtx) {
              const mData = mCtx.createImageData(w, h);
              for (let i = 0; i < region.mask.length; i++) {
                if (region.mask[i]) {
                  mData.data[i * 4 + 3] = 255;
                }
              }
              mCtx.putImageData(mData, 0, 0);
              ctx.globalCompositeOperation = 'destination-in';
              ctx.drawImage(maskC, 0, 0);
              ctx.globalCompositeOperation = 'source-over';
            }
            if (selection) {
              const selMask = buildSelectionMaskCanvas(selection, w, h, selectionFeather);
              if (selMask) {
                ctx.globalCompositeOperation = 'destination-in';
                ctx.drawImage(selMask, 0, 0);
                ctx.globalCompositeOperation = 'source-over';
              }
            }
            void canvasToDataUrlAsync(c, 'image/png').then((dataUrl) => {
              addLayer('paint', {
                name: 'Pattern Drop Layer',
                rasterDataUrl: dataUrl,
                opacity: 100,
                blendMode: brushBlendMode,
                ...(activeDoc.crop
                  ? {
                      x: activeDoc.crop.x,
                      y: activeDoc.crop.y,
                      width: activeDoc.crop.width,
                      height: activeDoc.crop.height,
                    }
                  : {}),
              });
            });
            showToast(`Dropped seamless ${patternPreset} pattern across ${region.pixelCount.toLocaleString()} px`);
          }
          return;
        }

        const [fr, fg, fb] = hexToRgbTuple(brushColor);
        const fa = Math.round((brushOpacity / 100) * 255);

        const { data: filledRgba, filledCount } = applyAntiAliasedFloodFillRgba(
          imgData.data,
          w,
          h,
          nx * w,
          ny * h,
          [fr, fg, fb],
          toolTolerance,
          wandContiguous,
          selection,
          fa
        );

        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        const ctx = c.getContext('2d');
        if (ctx) {
          ctx.putImageData(new ImageData(new Uint8ClampedArray(filledRgba), w, h), 0, 0);
          if (selection && selectionFeather > 0) {
            const feathered = applyFeatherToCanvas(c, selectionFeather);
            ctx.clearRect(0, 0, w, h);
            ctx.drawImage(feathered, 0, 0);
          }
          void canvasToDataUrlAsync(c, 'image/png').then((dataUrl) => {
            addLayer('paint', {
              name: 'Flood Fill Layer',
              rasterDataUrl: dataUrl,
              opacity: 100,
              blendMode: brushBlendMode,
              ...(activeDoc.crop
                ? {
                    x: activeDoc.crop.x,
                    y: activeDoc.crop.y,
                    width: activeDoc.crop.width,
                    height: activeDoc.crop.height,
                  }
                : {}),
            });
          });
          showToast(`Filled ${filledCount.toLocaleString()} pixels (Anti-Aliased)`);
        }
      };

      if (!bucketSampleAllLayers && selectedLayer?.rasterDataUrl) {
        const layerCanvas = document.createElement('canvas');
        layerCanvas.width = w;
        layerCanvas.height = h;
        const lCtx = layerCanvas.getContext('2d', { willReadFrequently: true });
        if (lCtx) {
          const lImg = new Image();
          lImg.onload = () => {
            lCtx.drawImage(lImg, 0, 0, w, h);
            executeBucketFill(layerCanvas);
          };
          lImg.src = selectedLayer.rasterDataUrl;
          return;
        }
      }
      executeBucketFill(afterCanvasRef.current);
      return;
    }

    if (activeTool === 'magic-eraser' && afterCanvasRef.current) {
      const aCtx = afterCanvasRef.current.getContext('2d', { willReadFrequently: true });
      if (!aCtx) return;
      const w = afterCanvasRef.current.width;
      const h = afterCanvasRef.current.height;
      const imgData = aCtx.getImageData(0, 0, w, h);
      const region = computeFloodFillRegion(imgData.data, w, h, nx * w, ny * h, toolTolerance, wandContiguous);
      const selectedLayer = activeDoc.layers.find((l) => l.id === activeDoc.selectedLayerId);
      const eraserTarget =
        !selectedLayer || selectedLayer.type === 'adjustment' || selectedLayer.type === 'group'
          ? activeDoc.layers.find(
              (l) => l.visible && !l.locked && (l.type === 'image' || l.type === 'paint' || l.type === 'text' || l.type === 'shape')
            ) ?? selectedLayer
          : selectedLayer;
      if (!eraserTarget || eraserTarget.locked) {
        showToast('No unlocked raster/image layer to erase');
        return;
      }

      const holeCanvas = document.createElement('canvas');
      holeCanvas.width = w;
      holeCanvas.height = h;
      const hCtx = holeCanvas.getContext('2d');
      if (hCtx) {
        const hImg = hCtx.createImageData(w, h);
        for (let i = 0; i < region.mask.length; i++) {
          if (region.mask[i]) hImg.data[i * 4 + 3] = 255;
        }
        hCtx.putImageData(hImg, 0, 0);
        if (selection) {
          const selMask = buildSelectionMaskCanvas(selection, w, h, selectionFeather);
          if (selMask) {
            hCtx.globalCompositeOperation = 'destination-in';
            hCtx.drawImage(selMask, 0, 0);
            hCtx.globalCompositeOperation = 'source-over';
          }
        }
      }

      if (eraserTarget.type === 'paint' && eraserTarget.rasterDataUrl) {
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        const ctx = c.getContext('2d');
        if (ctx) {
          const img = new Image();
          img.onload = () => {
            ctx.drawImage(img, 0, 0, w, h);
            ctx.globalCompositeOperation = 'destination-out';
            ctx.drawImage(holeCanvas, 0, 0);
            void canvasToDataUrlAsync(c, 'image/png').then((dataUrl) => {
              updateLayerProps(eraserTarget.id, { rasterDataUrl: dataUrl }, true);
              showToast(`Magic Eraser cleared ${region.pixelCount.toLocaleString()} px`);
            });
          };
          img.src = eraserTarget.rasterDataUrl;
        }
      } else {
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        const ctx = c.getContext('2d');
        const punchMask = () => {
          if (!ctx) return;
          ctx.globalCompositeOperation = 'destination-out';
          ctx.drawImage(holeCanvas, 0, 0);
          void canvasToDataUrlAsync(c, 'image/png').then((dataUrl) => {
            updateLayerProps(
              eraserTarget.id,
              { hasMask: true, maskEnabled: true, maskDataUrl: dataUrl },
              true
            );
            showToast(`Magic Eraser masked ${region.pixelCount.toLocaleString()} px`);
          });
        };
        if (eraserTarget.maskDataUrl) {
          const maskImg = new Image();
          maskImg.onload = () => {
            ctx?.drawImage(maskImg, 0, 0, w, h);
            punchMask();
          };
          maskImg.src = eraserTarget.maskDataUrl;
        } else if (ctx) {
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, w, h);
          punchMask();
        }
      }
      return;
    }

    if ((activeTool === 'magic-wand' || activeTool === 'quick-selection') && afterCanvasRef.current) {
      const aCtx = afterCanvasRef.current.getContext('2d');
      if (!aCtx) return;
      const w = afterCanvasRef.current.width;
      const h = afterCanvasRef.current.height;
      const imgData = aCtx.getImageData(0, 0, w, h);
      const region = computeFloodFillRegion(imgData.data, w, h, nx * w, ny * h, toolTolerance, wandContiguous);
      const maskDataUrl = createWandHighlightDataUrl(region.mask, w, h);
      const incoming = {
        ...region.bounds,
        shape: 'wand' as const,
        wandMask: { width: w, height: h, mask: region.mask },
        maskDataUrl,
      };
      const effectiveOp =
        activeTool === 'quick-selection'
          ? e.altKey || selectionMode === 'subtract'
            ? 'subtract'
            : selectionMode === 'intersect'
              ? 'intersect'
              : selection
                ? 'add'
                : 'new'
          : selectionMode;
      const merged = combineSelections(selection, incoming, effectiveOp);
      setSelection(merged);
      if (activeTool === 'quick-selection') {
        setIsDrawing(true);
        quickSelectLastRef.current = { x: nx, y: ny, t: performance.now() };
        showToast(`Quick Selection painted ${region.pixelCount.toLocaleString()} px`);
      } else {
        showToast(`Magic Wand (${selectionMode}) selected ${region.pixelCount.toLocaleString()} px`);
      }
      return;
    }

    if (activeTool === 'single-row-marquee' || activeTool === 'single-column-marquee') {
      const incoming =
        activeTool === 'single-row-marquee'
          ? {
              x: 0,
              y: Math.max(0, Math.min(0.992, ny - 0.004)),
              width: 1,
              height: 0.008,
              shape: 'rect' as const,
            }
          : {
              x: Math.max(0, Math.min(0.992, nx - 0.004)),
              y: 0,
              width: 0.008,
              height: 1,
              shape: 'rect' as const,
            };
      const merged = combineSelections(selection, incoming, selectionMode);
      setSelection(merged);
      showToast(
        activeTool === 'single-row-marquee'
          ? `Single Row Marquee (${selectionMode})`
          : `Single Column Marquee (${selectionMode})`
      );
      return;
    }

    if (
      activeTool === 'marquee' ||
      activeTool === 'elliptical-marquee' ||
      activeTool === 'lasso' ||
      activeTool === 'magnetic-lasso'
    ) {
      const snapStart = activeTool === 'magnetic-lasso' ? { snapped: { x: nx, y: ny } } : resolveToolSnap(nx, ny);
      const sx = snapStart.snapped.x;
      const sy = snapStart.snapped.y;
      preSelectionRef.current = selection;
      setIsDrawing(true);
      drawPoints.current = [{ x: sx, y: sy }];
      const isLasso = activeTool === 'lasso' || activeTool === 'magnetic-lasso';
      const initSel = {
        x: sx,
        y: sy,
        width: 0.01,
        height: 0.01,
        shape: isLasso
          ? ('lasso' as const)
          : activeTool === 'elliptical-marquee'
            ? ('ellipse' as const)
            : ('rect' as const),
        points: isLasso ? [{ x: sx, y: sy }] : undefined,
      };
      if (selectionMode === 'new') {
        setSelection(initSel);
      }
      return;
    }

    if (activeTool === 'crop') {
      const snapStart = resolveToolSnap(nx, ny);
      const sx = snapStart.snapped.x;
      const sy = snapStart.snapped.y;
      setIsDrawing(true);
      drawPoints.current = [{ x: sx, y: sy }];
      setDraftCrop({ x: sx, y: sy, width: 0.05, height: 0.05 });
      return;
    }

    if (activeTool === 'slice') {
      const snapStart = resolveToolSnap(nx, ny);
      const sx = snapStart.snapped.x;
      const sy = snapStart.snapped.y;
      setIsDrawing(true);
      drawPoints.current = [{ x: sx, y: sy }];
      setDraftSlice({ x: sx, y: sy, width: 0.02, height: 0.02 });
      return;
    }

    if (activeTool === 'slice-select') {
      const hit = [...canvasSlices]
        .reverse()
        .find((s) => nx >= s.x && nx <= s.x + s.width && ny >= s.y && ny <= s.y + s.height);
      setSelectedSliceId(hit ? hit.id : null);
      if (hit) {
        setIsDraggingCanvas(true);
        dragOrigin.current = {
          x: nx,
          y: ny,
          startX: hit.x,
          startY: hit.y,
          startW: hit.width,
          startH: hit.height,
          mode: 'move-slice',
          targetId: hit.id,
          moved: false,
        };
      }
      showToast(hit ? 'Slice selected — drag to move or press Delete' : 'No slice at clicked point');
      return;
    }

    if (activeTool === 'perspective-crop') {
      if (!perspectiveQuad) {
        setPerspectiveQuad({ ...DEFAULT_PERSP_QUAD });
      }
      return;
    }

    if (activeTool === 'polygonal-lasso') {
      if (polyLassoPoints.length >= 3) {
        const first = polyLassoPoints[0];
        if (Math.hypot(nx - first.x, ny - first.y) < 0.025) {
          commitPolygonalLasso(polyLassoPoints);
          return;
        }
      }
      const prevPt = polyLassoPoints.length > 0 ? polyLassoPoints[polyLassoPoints.length - 1] : null;
      const snapPt = resolveToolSnap(nx, ny, { anchorOrigin: prevPt }).snapped;
      setPolyLassoPoints((prev) => [...prev, { x: snapPt.x, y: snapPt.y }]);
      return;
    }

    if (activeTool === 'freeform-pen') {
      const snapPt = resolveToolSnap(nx, ny).snapped;
      setIsDrawing(true);
      drawPoints.current = [{ x: snapPt.x, y: snapPt.y }];
      setPenAnchors([{ x: snapPt.x, y: snapPt.y }]);
      return;
    }

    if (activeTool === 'add-anchor') {
      if (penAnchors.length >= 2) {
        let bestIdx = penAnchors.length - 1;
        let bestDist = Infinity;
        for (let i = 0; i < penAnchors.length - 1; i++) {
          const a = penAnchors[i];
          const b = penAnchors[i + 1];
          const abx = b.x - a.x;
          const aby = b.y - a.y;
          const lenSq = abx * abx + aby * aby;
          if (lenSq > 0.0001) {
            const t = Math.max(0.1, Math.min(0.9, ((nx - a.x) * abx + (ny - a.y) * aby) / lenSq));
            const dist = Math.hypot(nx - (a.x + abx * t), ny - (a.y + aby * t));
            if (dist < bestDist) {
              bestDist = dist;
              bestIdx = i + 1;
            }
          }
        }
        const updated = [...penAnchors];
        if (bestDist < 0.08) {
          updated.splice(bestIdx, 0, { x: nx, y: ny });
        } else {
          updated.push({ x: nx, y: ny });
        }
        setPenAnchors(updated);
        if (editingPathId) updateSavedPath(editingPathId, updated, updated.length >= 3);
        showToast('Added anchor point');
      } else {
        setPenAnchors((prev) => [...prev, { x: nx, y: ny }]);
      }
      return;
    }

    if (activeTool === 'delete-anchor') {
      const hitIdx = penAnchors.findIndex((a) => Math.hypot(nx - a.x, ny - a.y) < 0.03);
      if (hitIdx >= 0) {
        const updated = penAnchors.filter((_, idx) => idx !== hitIdx);
        setPenAnchors(updated);
        if (editingPathId && updated.length >= 2) {
          updateSavedPath(editingPathId, updated, updated.length >= 3);
        }
        showToast('Deleted anchor point');
      }
      return;
    }

    if (activeTool === 'convert-point') {
      const hitIdx = penAnchors.findIndex((a) => Math.hypot(nx - a.x, ny - a.y) < 0.03);
      if (hitIdx >= 0) {
        const updated = penAnchors.map((a, idx) => {
          if (idx !== hitIdx) return a;
          const hasHandles = a.inX !== undefined || a.outX !== undefined;
          if (hasHandles) {
            return { x: a.x, y: a.y };
          }
          const prevPt = penAnchors[Math.max(0, idx - 1)];
          const nextPt = penAnchors[Math.min(penAnchors.length - 1, idx + 1)];
          const tx = (nextPt.x - prevPt.x) * 0.2;
          const ty = (nextPt.y - prevPt.y) * 0.2;
          return {
            x: a.x,
            y: a.y,
            inX: Math.max(0, Math.min(1, a.x - tx)),
            inY: Math.max(0, Math.min(1, a.y - ty)),
            outX: Math.max(0, Math.min(1, a.x + tx)),
            outY: Math.max(0, Math.min(1, a.y + ty)),
          };
        });
        setPenAnchors(updated);
        if (editingPathId) updateSavedPath(editingPathId, updated, updated.length >= 3);
        showToast('Converted anchor point corner/smooth tangent');
      }
      return;
    }

    if (activeTool === 'path-select') {
      if (penAnchors.length >= 2) {
        pathMoveStartRef.current = penAnchors.map((p) => ({ ...p }));
        setIsDraggingCanvas(true);
        dragOrigin.current = {
          x: nx,
          y: ny,
          startX: 0,
          startY: 0,
          mode: 'move-path',
          moved: false,
        };
      } else {
        showToast('Create or select a path first to reposition');
      }
      return;
    }

    if (activeTool === 'pen' || activeTool === 'direct-select') {
      // 1. Check hit against existing tangent handles (in/out) or anchor nodes to edit interactively
      const hitTol = 0.025;
      for (let i = 0; i < penAnchors.length; i++) {
        const a = penAnchors[i];
        if (a.outX !== undefined && a.outY !== undefined && Math.hypot(nx - a.outX, ny - a.outY) < hitTol) {
          penDragTargetRef.current = { idx: i, part: 'out', breakSymmetry: e.altKey };
          setIsDrawing(true);
          return;
        }
        if (a.inX !== undefined && a.inY !== undefined && Math.hypot(nx - a.inX, ny - a.inY) < hitTol) {
          penDragTargetRef.current = { idx: i, part: 'in', breakSymmetry: e.altKey };
          setIsDrawing(true);
          return;
        }
        if (Math.hypot(nx - a.x, ny - a.y) < hitTol) {
          if (activeTool === 'pen' && e.altKey && !e.shiftKey) {
            const hasHandles = a.inX !== undefined || a.outX !== undefined;
            const updated = penAnchors.map((pt, idx) => {
              if (idx !== i) return pt;
              if (hasHandles) return { x: pt.x, y: pt.y };
              const prevPt = penAnchors[Math.max(0, idx - 1)];
              const nextPt = penAnchors[Math.min(penAnchors.length - 1, idx + 1)];
              const tx = (nextPt.x - prevPt.x) * 0.2;
              const ty = (nextPt.y - prevPt.y) * 0.2;
              return {
                x: pt.x,
                y: pt.y,
                inX: Math.max(0, Math.min(1, pt.x - tx)),
                inY: Math.max(0, Math.min(1, pt.y - ty)),
                outX: Math.max(0, Math.min(1, pt.x + tx)),
                outY: Math.max(0, Math.min(1, pt.y + ty)),
              };
            });
            setPenAnchors(updated);
            if (editingPathId) updateSavedPath(editingPathId, updated, updated.length >= 3);
            showToast(hasHandles ? 'Converted anchor to sharp corner' : 'Converted anchor to smooth curve');
            return;
          }
          if (activeTool === 'pen' && i === 0 && penAnchors.length >= 3 && !editingPathId) {
            commitPenAnchors(penAnchors, true);
            return;
          }
          penDragTargetRef.current = { idx: i, part: 'anchor', breakSymmetry: e.altKey };
          setIsDrawing(true);
          return;
        }
      }

      if (activeTool === 'direct-select') return;

      // 2. When editing a saved path, clicking near a segment inserts a new anchor point
      if (editingPathId && penAnchors.length >= 2) {
        for (let i = 0; i < penAnchors.length - 1; i++) {
          const a = penAnchors[i];
          const b = penAnchors[i + 1];
          const abx = b.x - a.x;
          const aby = b.y - a.y;
          const lenSq = abx * abx + aby * aby;
          if (lenSq > 0.0001) {
            const t = Math.max(0.15, Math.min(0.85, ((nx - a.x) * abx + (ny - a.y) * aby) / lenSq));
            const px = a.x + abx * t;
            const py = a.y + aby * t;
            if (Math.hypot(nx - px, ny - py) < 0.018) {
              const updated = [...penAnchors];
              updated.splice(i + 1, 0, { x: nx, y: ny });
              setPenAnchors(updated);
              penDragTargetRef.current = { idx: i + 1, part: 'anchor', breakSymmetry: false };
              setIsDrawing(true);
              showToast('Inserted vector anchor node');
              return;
            }
          }
        }
      }

      if (penAnchors.length >= 3) {
        const first = penAnchors[0];
        if (Math.hypot(nx - first.x, ny - first.y) < 0.025) {
          commitPenAnchors(penAnchors, true);
          return;
        }
      }
      const lastAnchor = penAnchors.length > 0 ? penAnchors[penAnchors.length - 1] : null;
      const snapPt = resolveToolSnap(nx, ny, { anchorOrigin: lastAnchor }).snapped;
      const nextIdx = penAnchors.length;
      penDraggingIdxRef.current = nextIdx;
      penDragTargetRef.current = null;
      setPenAnchors((prev) => [...prev, { x: snapPt.x, y: snapPt.y }]);
      setIsDrawing(true);
      drawPoints.current = [{ x: snapPt.x, y: snapPt.y }];
      return;
    }

    if (activeTool === 'patch' || activeTool === 'content-aware-move') {
      setIsDrawing(true);
      drawPoints.current = [{ x: nx, y: ny }];
      return;
    }

    if (
      activeTool === 'brush' ||
      activeTool === 'pencil' ||
      activeTool === 'color-replacement' ||
      activeTool === 'mixer-brush' ||
      activeTool === 'eraser' ||
      activeTool === 'background-eraser' ||
      activeTool === 'healing' ||
      activeTool === 'healing-brush' ||
      activeTool === 'red-eye' ||
      activeTool === 'clone-stamp' ||
      activeTool === 'pattern-stamp' ||
      activeTool === 'history-brush' ||
      activeTool === 'art-history-brush' ||
      activeTool === 'retouch' ||
      activeTool === 'sharpen' ||
      activeTool === 'smudge' ||
      activeTool === 'dodge-burn' ||
      activeTool === 'gradient'
    ) {
      const startPt = activeTool === 'gradient' ? resolveToolSnap(nx, ny).snapped : { x: nx, y: ny };
      const stylus = extractStylusBrushSample(e.nativeEvent);
      eraserTailOverrideRef.current =
        stylus.isEraserTail && (activeTool === 'brush' || activeTool === 'pencil');
      setIsDrawing(true);
      drawPoints.current = [{ x: startPt.x, y: startPt.y, pressure: stylus.pressure, tiltX: stylus.tiltX, tiltY: stylus.tiltY }];
    }
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (activePointersRef.current.size >= 2 || pinchStateRef.current?.active) return;
    const { nx, ny } = getNormalizedCoords(e.clientX, e.clientY);

    // Zero React re-render brush cursor ring positioning via ref
    if (brushCursorRef.current && afterCanvasRef.current) {
      const displayScale =
        afterCanvasRef.current.clientWidth > 0
          ? afterCanvasRef.current.clientWidth / Math.max(1, renderSize.w)
          : 1;
      const rawDiameter = activeTool === 'pencil' ? brushSize * 0.3 : brushSize;
      const ringPx = Math.max(6, Math.round(rawDiameter * displayScale));
      brushCursorRef.current.style.display = 'block';
      brushCursorRef.current.style.left = `${nx * 100}%`;
      brushCursorRef.current.style.top = `${ny * 100}%`;
      brushCursorRef.current.style.width = `${ringPx}px`;
      brushCursorRef.current.style.height = `${ringPx}px`;
    }

    // Update live 9x9 pixel loupe readout when Eyedropper hovers, or rubber-band hover for Polygonal Lasso
    if (activeTool === 'eyedropper' && afterCanvasRef.current) {
      if (loupeRafRef.current === null) {
        loupeRafRef.current = window.requestAnimationFrame(() => {
          loupeRafRef.current = null;
          setHoverPos({ nx, ny });
          if (!afterCanvasRef.current) return;
          const ctx = afterCanvasRef.current.getContext('2d', { willReadFrequently: true });
          const w = afterCanvasRef.current.width;
          const h = afterCanvasRef.current.height;
          if (ctx && w > 0 && h > 0) {
            const cx = Math.max(0, Math.min(w - 1, Math.floor(nx * (w - 1))));
            const cy = Math.max(0, Math.min(h - 1, Math.floor(ny * (h - 1))));
            const x0 = Math.max(0, cx - 4);
            const y0 = Math.max(0, cy - 4);
            const sw = Math.min(w - x0, 9);
            const sh = Math.min(h - y0, 9);
            const data = ctx.getImageData(x0, y0, sw, sh).data;
            const grid: string[] = [];
            for (let gy = -4; gy <= 4; gy++) {
              for (let gx = -4; gx <= 4; gx++) {
                const sx = Math.max(0, Math.min(sw - 1, cx + gx - x0));
                const sy = Math.max(0, Math.min(sh - 1, cy + gy - y0));
                const idx = (sy * sw + sx) * 4;
                grid.push(`rgb(${data[idx]},${data[idx + 1]},${data[idx + 2]})`);
              }
            }
            const cIdx = (Math.min(sh - 1, cy - y0) * sw + Math.min(sw - 1, cx - x0)) * 4;
            const hex = sampleCanvasPixelColor(ctx, cx, cy, eyedropperSampleSize);
            setLoupeInfo({
              hex,
              rgb: [data[cIdx] ?? 0, data[cIdx + 1] ?? 0, data[cIdx + 2] ?? 0],
              grid,
            });
          }
        });
      }
    } else {
      if (loupeInfo) setLoupeInfo(null);
      if (activeTool === 'polygonal-lasso' && polyLassoPoints.length > 0) {
        const prevPt = polyLassoPoints[polyLassoPoints.length - 1];
        const snapPt = resolveToolSnap(nx, ny, { anchorOrigin: prevPt }).snapped;
        setHoverPos({ nx: snapPt.x, ny: snapPt.y });
      } else if (
        !isDrawing &&
        !isDraggingCanvas &&
        snapModes.enabled &&
        (activeTool === 'pen' ||
          activeTool === 'add-anchor' ||
          activeTool === 'direct-select' ||
          activeTool === 'shape' ||
          activeTool === 'ruler' ||
          activeTool === 'marquee' ||
          activeTool === 'elliptical-marquee' ||
          activeTool === 'lasso' ||
          activeTool === 'polygonal-lasso' ||
          activeTool === 'crop' ||
          activeTool === 'slice' ||
          activeTool === 'gradient')
      ) {
        const origin =
          (activeTool === 'pen' || activeTool === 'add-anchor') && penAnchors.length > 0
            ? penAnchors[penAnchors.length - 1]
            : null;
        resolveToolSnap(nx, ny, { anchorOrigin: origin });
      }
    }

    if (isDraggingSplit && containerRef.current) {
      const rect = containerRef.current.getBoundingClientRect();
      const pct = Math.max(4, Math.min(96, ((e.clientX - rect.left) / rect.width) * 100));
      setSplitPosition(pct);
      return;
    }

    if (isDraggingCanvas && dragOrigin.current) {
      const origin = dragOrigin.current;
      if (origin.mode === 'pan') {
        setPan({
          x: origin.startX + (e.clientX - origin.x),
          y: origin.startY + (e.clientY - origin.y),
        });
      } else if (origin.mode === 'move-slice' && origin.targetId) {
        const dx = nx - origin.x;
        const dy = ny - origin.y;
        const sw = origin.startW ?? 0.2;
        const sh = origin.startH ?? 0.2;
        origin.moved = true;
        setCanvasSlices((prev) =>
          prev.map((sl) =>
            sl.id === origin.targetId
              ? {
                  ...sl,
                  x: Math.max(0, Math.min(1 - sw, origin.startX + dx)),
                  y: Math.max(0, Math.min(1 - sh, origin.startY + dy)),
                }
              : sl
          )
        );
      } else if (origin.mode === 'rotate-view') {
        const deltaDeg = (e.clientX - origin.x) * 0.25;
        const nextDeg = Math.max(-45, Math.min(45, Math.round(((origin.startRotation ?? 0) + deltaDeg) * 10) / 10));
        origin.moved = true;
        setViewRotatePreviewDeg(nextDeg);
      } else if (origin.mode === 'move-path' && pathMoveStartRef.current) {
        const dx = nx - origin.x;
        const dy = ny - origin.y;
        origin.moved = true;
        setPenAnchors(
          pathMoveStartRef.current.map((a) => ({
            x: Math.max(0, Math.min(1, a.x + dx)),
            y: Math.max(0, Math.min(1, a.y + dy)),
            inX: a.inX !== undefined ? Math.max(0, Math.min(1, a.inX + dx)) : undefined,
            inY: a.inY !== undefined ? Math.max(0, Math.min(1, a.inY + dy)) : undefined,
            outX: a.outX !== undefined ? Math.max(0, Math.min(1, a.outX + dx)) : undefined,
            outY: a.outY !== undefined ? Math.max(0, Math.min(1, a.outY + dy)) : undefined,
          }))
        );
      } else if (origin.mode === 'scrub-zoom') {
        const dx = e.clientX - origin.x;
        const dy = e.clientY - origin.y;
        if (Math.hypot(dx, dy) > 4) {
          origin.moved = true;
          const baseZ = origin.startZoom ?? zoomRef.current;
          applyZoomAnchored(baseZ * Math.exp((dx - dy * 0.35) * 0.008), origin.x, origin.y);
        }
      } else if (origin.mode === 'drag-persp-corner' && origin.perspCorner) {
        const corner = origin.perspCorner;
        setPerspectiveQuad((prev) => {
          const base = prev ?? { ...DEFAULT_PERSP_QUAD };
          return {
            ...base,
            [corner]: {
              x: Math.max(0, Math.min(1, nx)),
              y: Math.max(0, Math.min(1, ny)),
            },
          };
        });
      } else if (origin.mode === 'drag-guide' && origin.targetId) {
        const targetGuide = activeDoc?.guides?.find((g) => g.id === origin.targetId);
        if (targetGuide) {
          updateCanvasGuide(origin.targetId, targetGuide.axis === 'v' ? nx : ny);
        }
      } else if (origin.mode === 'rotate-layer' && activeDoc && origin.targetId) {
        const target = activeDoc.layers.find((l) => l.id === origin.targetId);
        if (target) {
          const box = getLayerBoundingBox(target, activeDoc.width, activeDoc.height);
          const cx = box.left + box.width / 2;
          const cy = box.top + box.height / 2;
          let deg = Math.round((Math.atan2(ny - cy, nx - cx) * 180) / Math.PI + 90);
          if (e.shiftKey) {
            deg = Math.round(deg / 15) * 15;
          }
          origin.moved = true;
          updateLayerProps(origin.targetId, { rotation: deg });
        }
      } else if (origin.mode === 'move-layer' && activeDoc && origin.targetId) {
        const dx = nx - origin.x;
        const dy = ny - origin.y;
        origin.moved = true;
        const movingLayer = activeDoc.layers.find((l) => l.id === origin.targetId);
        let nextX = Math.max(-0.5, Math.min(0.98, origin.startX + dx));
        let nextY = Math.max(-0.5, Math.min(0.98, origin.startY + dy));

        if (snapModes.enabled && movingLayer) {
          const box = getLayerBoundingBox(movingLayer, activeDoc.width, activeDoc.height);
          const candidateLeft = movingLayer.type === 'text' ? nextX - box.width / 2 : nextX;
          const candidateTop = movingLayer.type === 'text' ? nextY - box.height / 2 : nextY;
          const siblings = activeDoc.layers
            .filter((l) => l.id !== movingLayer.id && l.visible && isOverlayMovableLayer(l))
            .map((l) => getLayerBoundingBox(l, activeDoc.width, activeDoc.height));
          const snapped = computeSmartSnapGuides(
            { left: candidateLeft, top: candidateTop, width: box.width, height: box.height },
            siblings,
            activeDoc.guides ?? []
          );
          if (movingLayer.type === 'text') {
            nextX = snapped.x + box.width / 2;
            nextY = snapped.y + box.height / 2;
          } else {
            nextX = snapped.x;
            nextY = snapped.y;
          }
          setActiveSnapLines(snapped.activeGuides);
          // Also evaluate CAD snap (including smart equal spacing & tangent/quadrant)
          const cornerSnap = resolveToolSnap(candidateLeft, candidateTop, {
            movingBox: { left: candidateLeft, top: candidateTop, width: box.width, height: box.height },
            excludeLayerId: movingLayer.id,
            updateUi: false,
          });
          if (cornerSnap.didSnap && snapped.activeGuides.length === 0) {
            const dxCorner = cornerSnap.snapped.x - candidateLeft;
            const dyCorner = cornerSnap.snapped.y - candidateTop;
            nextX = movingLayer.type === 'text' ? cornerSnap.snapped.x + box.width / 2 : nextX + dxCorner;
            nextY = movingLayer.type === 'text' ? cornerSnap.snapped.y + box.height / 2 : nextY + dyCorner;
            setActiveSnapResult(cornerSnap);
          } else if (snapped.activeGuides.length > 0 && snapModes.showReferenceLines) {
            setActiveSnapResult({
              snapped: { x: candidateLeft, y: candidateTop },
              didSnap: true,
              kind: 'guide',
              label: 'Smart Guide',
              referenceLines: snapped.activeGuides.map((g) =>
                g.axis === 'v'
                  ? { x1: g.position, y1: 0, x2: g.position, y2: 1, kind: 'alignment' }
                  : { x1: 0, y1: g.position, x2: 1, y2: g.position, kind: 'alignment' }
              ),
            });
          } else {
            setActiveSnapResult(null);
          }
        }

        if (origin.multiStarts && origin.multiStarts.length > 1) {
          for (const item of origin.multiStarts) {
            updateLayerProps(item.id, {
              x: Math.max(-0.5, Math.min(0.98, item.startX + dx)),
              y: Math.max(-0.5, Math.min(0.98, item.startY + dy)),
            });
          }
          setActiveSnapLines([]);
        } else {
          updateLayerProps(origin.targetId, {
            x: nextX,
            y: nextY,
          });
        }
      } else if (origin.mode === 'resize-layer' && activeDoc && origin.targetId) {
        const dx = nx - origin.x;
        const dy = ny - origin.y;
        origin.moved = true;
        const target = activeDoc.layers.find((l) => l.id === origin.targetId);
        const handle = origin.resizeHandle ?? 'se';

        // Free Transform Ctrl/Cmd+Drag Skew
        if (target && (e.ctrlKey || e.metaKey)) {
          const baseSkewX = origin.startSkewX ?? 0;
          const baseSkewY = origin.startSkewY ?? 0;
          const nextSkewX =
            handle === 'n' || handle === 's' || handle.length === 2
              ? Math.max(-45, Math.min(45, Math.round(baseSkewX + dx * 120)))
              : baseSkewX;
          const nextSkewY =
            handle === 'e' || handle === 'w' || handle.length === 2
              ? Math.max(-45, Math.min(45, Math.round(baseSkewY + dy * 120)))
              : baseSkewY;
          updateLayerProps(origin.targetId, { skewX: nextSkewX, skewY: nextSkewY });
          return;
        }

        if (target?.type === 'text') {
          const signedDelta = handle.includes('n') || handle.includes('w') ? -dy : dy;
          const nextSize = Math.round(
            Math.max(14, Math.min(220, (origin.startFontSize ?? 48) + signedDelta * 280))
          );
          updateLayerProps(origin.targetId, { fontSize: nextSize });
        } else if (target) {
          const sx = origin.startX;
          const sy = origin.startY;
          const sw = origin.startW ?? 0.3;
          const sh = origin.startH ?? 0.3;
          let nextX = sx;
          let nextY = sy;
          let nextW = sw;
          let nextH = sh;
          const lockAspect = e.shiftKey && sw > 0.01 && sh > 0.01;
          const symmetric = e.altKey;

          if (handle.includes('e')) {
            nextW = Math.max(0.05, Math.min(1.8, sw + (symmetric ? dx * 2 : dx)));
            if (symmetric) nextX = sx - (nextW - sw) / 2;
          }
          if (handle.includes('w')) {
            const deltaW = symmetric ? -dx * 2 : -dx;
            nextW = Math.max(0.05, Math.min(1.8, sw + deltaW));
            nextX = symmetric ? sx - (nextW - sw) / 2 : sx + (sw - nextW);
          }
          if (handle.includes('s')) {
            nextH = Math.max(0.05, Math.min(1.8, sh + (symmetric ? dy * 2 : dy)));
            if (symmetric) nextY = sy - (nextH - sh) / 2;
          }
          if (handle.includes('n')) {
            const deltaH = symmetric ? -dy * 2 : -dy;
            nextH = Math.max(0.05, Math.min(1.8, sh + deltaH));
            nextY = symmetric ? sy - (nextH - sh) / 2 : sy + (sh - nextH);
          }

          if (lockAspect) {
            const aspect = sw / sh;
            if (handle === 'n' || handle === 's') {
              nextW = Math.max(0.05, nextH * aspect);
              if (symmetric) nextX = sx - (nextW - sw) / 2;
            } else {
              nextH = Math.max(0.05, nextW / aspect);
              if (handle.includes('n')) nextY = sy + (sh - nextH);
              else if (symmetric) nextY = sy - (nextH - sh) / 2;
            }
          }

          updateLayerProps(origin.targetId, {
            x: nextX,
            y: nextY,
            width: nextW,
            height: nextH,
          });
        }
      } else if (origin.mode === 'drag-mask' && activeDoc && origin.targetId) {
        const dx = nx - origin.x;
        const dy = ny - origin.y;
        origin.moved = true;
        const masks = activeDoc.manualAdjustments.localMasks ?? [];
        updateManualAdjustment(
          'localMasks',
          masks.map((m) =>
            m.id === origin.targetId
              ? {
                  ...m,
                  x: Math.max(0.02, Math.min(0.98, origin.startX + dx)),
                  y: Math.max(0.02, Math.min(0.98, origin.startY + dy)),
                }
              : m
          )
        );
      } else if (origin.mode === 'adjust-crop' && origin.startCrop && origin.cropHandle) {
        const dx = nx - origin.x;
        const dy = ny - origin.y;
        const s = origin.startCrop;
        let next = { ...s };
        const handle = origin.cropHandle;

        if (handle === 'move') {
          next.x = Math.max(0, Math.min(1 - s.width, s.x + dx));
          next.y = Math.max(0, Math.min(1 - s.height, s.y + dy));
        } else {
          if (handle.includes('w')) {
            const newX = Math.max(0, Math.min(s.x + s.width - 0.06, s.x + dx));
            next.width = s.width + (s.x - newX);
            next.x = newX;
          }
          if (handle.includes('e')) {
            next.width = Math.max(0.06, Math.min(1 - s.x, s.width + dx));
          }
          if (handle.includes('n')) {
            const newY = Math.max(0, Math.min(s.y + s.height - 0.06, s.y + dy));
            next.height = s.height + (s.y - newY);
            next.y = newY;
          }
          if (handle.includes('s')) {
            next.height = Math.max(0.06, Math.min(1 - s.y, s.height + dy));
          }
          if (cropAspectRatio !== 'free' && renderSize.w > 0 && renderSize.h > 0) {
            const ratioMap: Record<string, number> = {
              '1:1': 1,
              '4:5': 4 / 5,
              '16:9': 16 / 9,
              '3:4': 3 / 4,
            };
            const targetAspect = ratioMap[cropAspectRatio] ?? 1;
            const imgAspect = renderSize.w / renderSize.h;
            next.height = Math.min(1 - next.y, Math.max(0.06, (next.width * imgAspect) / targetAspect));
            next.width = Math.min(1 - next.x, (next.height * targetAspect) / imgAspect);
          }
        }
        setDraftCrop(clampCropRect(next));
      }
      return;
    }

    if (!isDrawing) return;

    if (activeTool === 'eyedropper' && afterCanvasRef.current) {
      const ctx = afterCanvasRef.current.getContext('2d');
      if (ctx) {
        const px = Math.floor(nx * (afterCanvasRef.current.width - 1));
        const py = Math.floor(ny * (afterCanvasRef.current.height - 1));
        const hex = sampleCanvasPixelColor(ctx, px, py, eyedropperSampleSize);
        setSampledColor(hex);
        setBrushColor(hex);
      }
      return;
    }

    if ((activeTool === 'pen' || activeTool === 'direct-select') && penDragTargetRef.current) {
      const { idx, part, breakSymmetry } = penDragTargetRef.current;
      const symmetric = !breakSymmetry && !e.altKey;
      const anchorOrigin =
        part === 'anchor' && penAnchors.length > 1
          ? penAnchors[idx > 0 ? idx - 1 : 1]
          : null;
      const snapPt =
        part === 'anchor'
          ? resolveToolSnap(nx, ny, { anchorOrigin }).snapped
          : { x: nx, y: ny };
      setPenAnchors((prev) =>
        prev.map((a, i) => {
          if (i !== idx) return a;
          if (part === 'anchor') {
            const dx = snapPt.x - a.x;
            const dy = snapPt.y - a.y;
            return {
              x: snapPt.x,
              y: snapPt.y,
              inX: a.inX !== undefined ? a.inX + dx : undefined,
              inY: a.inY !== undefined ? a.inY + dy : undefined,
              outX: a.outX !== undefined ? a.outX + dx : undefined,
              outY: a.outY !== undefined ? a.outY + dy : undefined,
            };
          }
          if (part === 'out') {
            return {
              ...a,
              outX: nx,
              outY: ny,
              ...(symmetric
                ? {
                    inX: Math.max(0, Math.min(1, 2 * a.x - nx)),
                    inY: Math.max(0, Math.min(1, 2 * a.y - ny)),
                  }
                : {}),
            };
          }
          return {
            ...a,
            inX: nx,
            inY: ny,
            ...(symmetric
              ? {
                  outX: Math.max(0, Math.min(1, 2 * a.x - nx)),
                  outY: Math.max(0, Math.min(1, 2 * a.y - ny)),
                }
              : {}),
          };
        })
      );
      return;
    }

    if (activeTool === 'pen' && penDraggingIdxRef.current !== null) {
      const idx = penDraggingIdxRef.current;
      const breakSymmetry = e.altKey;
      setPenAnchors((prev) =>
        prev.map((a, i) => {
          if (i !== idx) return a;
          if (Math.hypot(nx - a.x, ny - a.y) < 0.006) return a;
          return {
            ...a,
            outX: nx,
            outY: ny,
            ...(breakSymmetry
              ? {}
              : {
                  inX: Math.max(0, Math.min(1, 2 * a.x - nx)),
                  inY: Math.max(0, Math.min(1, 2 * a.y - ny)),
                }),
          };
        })
      );
      return;
    }

    if (activeTool === 'quick-selection' && afterCanvasRef.current) {
      const now = performance.now();
      if (
        now - quickSelectLastRef.current.t >= 45 &&
        Math.hypot(nx - quickSelectLastRef.current.x, ny - quickSelectLastRef.current.y) > 0.012
      ) {
        quickSelectLastRef.current = { x: nx, y: ny, t: now };
        const aCtx = afterCanvasRef.current.getContext('2d');
        if (aCtx) {
          const w = afterCanvasRef.current.width;
          const h = afterCanvasRef.current.height;
          const imgData = aCtx.getImageData(0, 0, w, h);
          const region = computeFloodFillRegion(imgData.data, w, h, nx * w, ny * h, toolTolerance, wandContiguous);
          const maskDataUrl = createWandHighlightDataUrl(region.mask, w, h);
          const incoming = {
            ...region.bounds,
            shape: 'wand' as const,
            wandMask: { width: w, height: h, mask: region.mask },
            maskDataUrl,
          };
          const op = e.altKey || selectionMode === 'subtract' ? 'subtract' : 'add';
          setSelection(combineSelections(selection, incoming, op));
        }
      }
      return;
    }

    if (activeTool === 'ruler') {
      const snapEnd = resolveToolSnap(nx, ny, {
        anchorOrigin: rulerMeasure ? { x: rulerMeasure.x1, y: rulerMeasure.y1 } : null,
      });
      setRulerMeasure((prev) =>
        prev ? { ...prev, x2: snapEnd.snapped.x, y2: snapEnd.snapped.y } : null
      );
      return;
    }

    const start = drawPoints.current[0];

    if (
      activeTool === 'marquee' ||
      activeTool === 'elliptical-marquee' ||
      activeTool === 'lasso' ||
      activeTool === 'magnetic-lasso'
    ) {
      let snappedX = nx;
      let snappedY = ny;
      if (activeTool === 'magnetic-lasso' && afterCanvasRef.current) {
        const aCtx = afterCanvasRef.current.getContext('2d', { willReadFrequently: true });
        const w = afterCanvasRef.current.width;
        const h = afterCanvasRef.current.height;
        if (aCtx && w > 8 && h > 8) {
          const cx = Math.max(4, Math.min(w - 5, Math.round(nx * (w - 1))));
          const cy = Math.max(4, Math.min(h - 5, Math.round(ny * (h - 1))));
          const patch = aCtx.getImageData(cx - 4, cy - 4, 9, 9).data;
          let bestGrad = -1;
          let bestDx = 0;
          let bestDy = 0;
          const lumAt = (px: number, py: number) => {
            const idx = (py * 9 + px) * 4;
            return patch[idx] * 0.299 + patch[idx + 1] * 0.587 + patch[idx + 2] * 0.114;
          };
          for (let gy = 1; gy < 8; gy++) {
            for (let gx = 1; gx < 8; gx++) {
              const grad = Math.abs(lumAt(gx + 1, gy) - lumAt(gx - 1, gy)) + Math.abs(lumAt(gx, gy + 1) - lumAt(gx, gy - 1));
              if (grad > bestGrad) {
                bestGrad = grad;
                bestDx = gx - 4;
                bestDy = gy - 4;
              }
            }
          }
          if (bestGrad > 18) {
            snappedX = Math.max(0, Math.min(1, (cx + bestDx) / (w - 1)));
            snappedY = Math.max(0, Math.min(1, (cy + bestDy) / (h - 1)));
          }
        }
      } else {
        const snapEnd = resolveToolSnap(nx, ny, { anchorOrigin: start });
        snappedX = snapEnd.snapped.x;
        snappedY = snapEnd.snapped.y;
      }
      drawPoints.current.push({ x: snappedX, y: snappedY });
      const isLasso = activeTool === 'lasso' || activeTool === 'magnetic-lasso';
      const draftSel = {
        x: Math.min(start.x, snappedX),
        y: Math.min(start.y, snappedY),
        width: Math.max(0.02, Math.abs(snappedX - start.x)),
        height: Math.max(0.02, Math.abs(snappedY - start.y)),
        shape: isLasso
          ? ('lasso' as const)
          : activeTool === 'elliptical-marquee'
            ? ('ellipse' as const)
            : ('rect' as const),
        points: isLasso ? [...drawPoints.current] : undefined,
      };
      if (selectionMode === 'new') {
        setSelection(draftSel);
      }
      return;
    }

    if (activeTool === 'slice') {
      const snapEnd = resolveToolSnap(nx, ny, { anchorOrigin: start });
      setDraftSlice({
        x: Math.min(start.x, snapEnd.snapped.x),
        y: Math.min(start.y, snapEnd.snapped.y),
        width: Math.max(0.01, Math.abs(snapEnd.snapped.x - start.x)),
        height: Math.max(0.01, Math.abs(snapEnd.snapped.y - start.y)),
      });
      return;
    }

    if (activeTool === 'shape') {
      const snapEnd = resolveToolSnap(nx, ny, { anchorOrigin: start });
      setDraftShapePreview({
        x: start.x,
        y: start.y,
        dx: snapEnd.snapped.x - start.x,
        dy: snapEnd.snapped.y - start.y,
      });
      return;
    }

    if (activeTool === 'crop') {
      const snapEnd = resolveToolSnap(nx, ny, { anchorOrigin: start });
      const sx = snapEnd.snapped.x;
      const sy = snapEnd.snapped.y;
      const minX = Math.min(start.x, sx);
      const minY = Math.min(start.y, sy);
      let cw = Math.max(0.06, Math.min(1 - minX, Math.abs(sx - start.x)));
      let ch = Math.max(0.06, Math.min(1 - minY, Math.abs(sy - start.y)));
      if (cropAspectRatio !== 'free' && renderSize.w > 0 && renderSize.h > 0) {
        const ratioMap: Record<string, number> = {
          '1:1': 1,
          '4:5': 4 / 5,
          '16:9': 16 / 9,
          '3:4': 3 / 4,
        };
        const targetAspect = ratioMap[cropAspectRatio] ?? 1;
        const imgAspect = renderSize.w / renderSize.h;
        ch = Math.max(0.06, Math.min(1 - minY, (cw * imgAspect) / targetAspect));
        cw = Math.max(0.06, Math.min(1 - minX, (ch * targetAspect) / imgAspect));
      }
      setDraftCrop(clampCropRect({ x: minX, y: minY, width: cw, height: ch }));
      return;
    }

    const coalescedSamples = extractCoalescedStylusSamples(e.nativeEvent);
    if (activeTool === 'gradient' || coalescedSamples.length <= 1) {
      const s = coalescedSamples[coalescedSamples.length - 1] ?? extractStylusBrushSample(e.nativeEvent);
      const ptToPush =
        activeTool === 'gradient'
          ? resolveToolSnap(nx, ny, { anchorOrigin: start }).snapped
          : { x: nx, y: ny };
      drawPoints.current.push({ x: ptToPush.x, y: ptToPush.y, pressure: s.pressure, tiltX: s.tiltX, tiltY: s.tiltY });
    } else {
      for (const sample of coalescedSamples) {
        const coords =
          sample.clientX || sample.clientY
            ? getNormalizedCoords(sample.clientX, sample.clientY)
            : { nx, ny };
        drawPoints.current.push({
          x: coords.nx,
          y: coords.ny,
          pressure: sample.pressure,
          tiltX: sample.tiltX,
          tiltY: sample.tiltY,
        });
      }
    }
    // WYSIWYG Live Stroke / Gradient / Vector Preview Overlay
    const overlay = paintOverlayRef.current;
    if (overlay && drawPoints.current.length >= 1) {
      const ctx = overlay.getContext('2d');
      if (ctx) {
        ctx.clearRect(0, 0, overlay.width, overlay.height);
        ctx.save();
        ctx.globalAlpha = Math.max(0.15, brushOpacity / 100);
        if (
          activeTool === 'brush' ||
          activeTool === 'pencil' ||
          activeTool === 'color-replacement' ||
          activeTool === 'mixer-brush' ||
          activeTool === 'gradient'
        ) {
          ctx.globalCompositeOperation = toCanvas2dBlendMode(brushBlendMode);
        }

        if (activeTool === 'gradient') {
          const p0 = drawPoints.current[0];
          const p1 = drawPoints.current[drawPoints.current.length - 1];
          renderGradientOnContext(
            ctx,
            overlay.width,
            overlay.height,
            p0,
            p1,
            gradientType,
            gradientColorMode,
            brushColor,
            backgroundColor
          );

          // Vector direction indicator line
          ctx.globalAlpha = 1;
          ctx.globalCompositeOperation = 'source-over';
          ctx.strokeStyle = '#fbbf24';
          ctx.lineWidth = 2;
          ctx.setLineDash([4, 4]);
          ctx.beginPath();
          ctx.moveTo(p0.x * overlay.width, p0.y * overlay.height);
          ctx.lineTo(p1.x * overlay.width, p1.y * overlay.height);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.fillStyle = '#fbbf24';
          ctx.beginPath();
          ctx.arc(p0.x * overlay.width, p0.y * overlay.height, 4, 0, Math.PI * 2);
          ctx.arc(p1.x * overlay.width, p1.y * overlay.height, 4, 0, Math.PI * 2);
          ctx.fill();
        } else if (activeTool === 'patch' || activeTool === 'content-aware-move') {
          ctx.globalAlpha = 0.95;
          ctx.strokeStyle = activeTool === 'patch' ? '#38bdf8' : '#22c55e';
          ctx.lineWidth = 2;
          ctx.setLineDash([5, 4]);
          ctx.beginPath();
          ctx.moveTo(drawPoints.current[0].x * overlay.width, drawPoints.current[0].y * overlay.height);
          for (const p of drawPoints.current) {
            ctx.lineTo(p.x * overlay.width, p.y * overlay.height);
          }
          ctx.stroke();
          if (activeTool === 'content-aware-move' && drawPoints.current.length >= 3) {
            const p0 = drawPoints.current[0];
            const pLast = drawPoints.current[drawPoints.current.length - 1];
            const sdx = pLast.x - p0.x;
            const sdy = pLast.y - p0.y;
            if (Math.hypot(sdx, sdy) > 0.03) {
              ctx.strokeStyle = '#fbbf24';
              ctx.beginPath();
              ctx.moveTo((drawPoints.current[0].x + sdx) * overlay.width, (drawPoints.current[0].y + sdy) * overlay.height);
              for (const p of drawPoints.current) {
                ctx.lineTo((p.x + sdx) * overlay.width, (p.y + sdy) * overlay.height);
              }
              ctx.closePath();
              ctx.stroke();
            }
          }
          ctx.setLineDash([]);
        } else {
          const widthScale = overlay.width / Math.max(1, renderSize.w);
          const effectiveW =
            activeTool === 'pencil' || activeTool === 'pen' || activeTool === 'freeform-pen'
              ? Math.max(1.5, Math.round(brushSize * 0.3))
              : brushSize;
          const strokeCol = isPaintingMask
            ? maskPaintMode === 'reveal'
              ? '#22c55e'
              : '#ef4444'
            : eraserTailOverrideRef.current || activeTool === 'eraser' || activeTool === 'background-eraser'
              ? '#ef4444'
              : activeTool === 'healing' || activeTool === 'healing-brush' || activeTool === 'history-brush'
                ? '#38bdf8'
                : activeTool === 'red-eye'
                  ? '#f43f5e'
                  : activeTool === 'pattern-stamp'
                    ? '#a855f7'
                    : activeTool === 'art-history-brush' || activeTool === 'freeform-pen'
                      ? '#22d3ee'
                      : activeTool === 'retouch'
                        ? '#e4e4e7'
                        : activeTool === 'sharpen'
                          ? '#34d399'
                          : activeTool === 'smudge'
                            ? '#c084fc'
                            : brushColor;
          ctx.strokeStyle = strokeCol;
          if (activeTool === 'brush' && brushHardness < 90) {
            ctx.shadowColor = strokeCol;
            ctx.shadowBlur = Math.round(((100 - brushHardness) / 100) * Math.max(2, effectiveW * 0.4));
          }
          ctx.lineWidth = Math.max(1.5, effectiveW * widthScale);
          ctx.lineCap = activeTool === 'pencil' ? 'square' : 'round';
          ctx.lineJoin = activeTool === 'pencil' ? 'miter' : 'round';
          const previewSymAxes =
            activeTool === 'brush' ||
            activeTool === 'pencil' ||
            activeTool === 'eraser' ||
            activeTool === 'background-eraser'
              ? Math.max(1, Math.min(12, Math.round(brushSymmetryCount || 1)))
              : 1;
          const ocx = overlay.width / 2;
          const ocy = overlay.height / 2;
          for (let symIdx = 0; symIdx < previewSymAxes; symIdx++) {
            const theta = (Math.PI * 2 * symIdx) / previewSymAxes;
            ctx.save();
            if (theta !== 0) {
              ctx.translate(ocx, ocy);
              ctx.rotate(theta);
              ctx.translate(-ocx, -ocy);
            }
            ctx.beginPath();
            ctx.moveTo(drawPoints.current[0].x * overlay.width, drawPoints.current[0].y * overlay.height);
            for (const p of drawPoints.current) {
              ctx.lineTo(p.x * overlay.width, p.y * overlay.height);
            }
            ctx.stroke();
            ctx.restore();
          }
        }
        ctx.restore();
      }
    }
  };

  const handlePointerUp = (e?: React.PointerEvent | PointerEvent) => {
    const finishedOrigin = dragOrigin.current;
    dragOrigin.current = null;
    setIsDraggingSplit(false);
    setIsDraggingCanvas(false);
    setActiveSnapLines([]);
    setActiveSnapResult(null);
    if (finishedOrigin?.mode === 'scrub-zoom' && !finishedOrigin.moved) {
      const zoomOut = Boolean(e && (e.altKey || e.shiftKey));
      const baseZ = finishedOrigin.startZoom ?? zoomRef.current;
      applyZoomAnchored(zoomOut ? baseZ / 1.25 : baseZ * 1.25, finishedOrigin.x, finishedOrigin.y);
      return;
    }
    if (finishedOrigin?.moved) {
      if (finishedOrigin.mode === 'drag-mask') {
        setIsPreviewDragging(false);
        commitAdjustmentHistory('Move Local Mask');
      } else if (finishedOrigin.mode === 'rotate-view') {
        const finalDeg = viewRotatePreviewDegRef.current;
        setViewRotatePreviewDeg(null);
        if (finalDeg !== null) {
          updateTransform({ straighten: finalDeg }, 'Rotate View Canvas');
        }
      } else if (finishedOrigin.mode === 'move-path') {
        pathMoveStartRef.current = null;
        if (editingPathId && penAnchors.length >= 2) {
          updateSavedPath(editingPathId, penAnchors, penAnchors.length >= 3);
        }
      } else if (
        (finishedOrigin.mode === 'move-layer' ||
          finishedOrigin.mode === 'resize-layer' ||
          finishedOrigin.mode === 'rotate-layer') &&
        finishedOrigin.targetId
      ) {
        if (finishedOrigin.multiStarts && finishedOrigin.multiStarts.length > 1) {
          for (const item of finishedOrigin.multiStarts) {
            updateLayerProps(item.id, {}, item.id === finishedOrigin.targetId);
          }
        } else {
          updateLayerProps(finishedOrigin.targetId, {}, true);
        }
      }
    }
    if (activeTool === 'pen' || activeTool === 'direct-select') {
      const movedDirect = activeTool === 'direct-select' && Boolean(penDragTargetRef.current);
      penDraggingIdxRef.current = null;
      penDragTargetRef.current = null;
      if (isDrawing) setIsDrawing(false);
      if (movedDirect && editingPathId && penAnchors.length >= 2) {
        updateSavedPath(editingPathId, penAnchors, penAnchors.length >= 3);
      }
      drawPoints.current = [];
      return;
    }
    if (!isDrawing) return;
    setIsDrawing(false);

    if (paintOverlayRef.current) {
      const ctx = paintOverlayRef.current.getContext('2d');
      ctx?.clearRect(0, 0, paintOverlayRef.current.width, paintOverlayRef.current.height);
    }

    if (activeTool === 'quick-selection') {
      drawPoints.current = [];
      return;
    }

    if (activeTool === 'slice') {
      if (draftSlice && Math.hypot(draftSlice.width, draftSlice.height) > 0.02) {
        const id = `slice-${Date.now()}`;
        const nextIdx = canvasSlices.length + 1;
        setCanvasSlices((prev) => [...prev, { id, ...draftSlice }]);
        setSelectedSliceId(id);
        showToast(`Created Slice #${nextIdx}`);
      }
      setDraftSlice(null);
      drawPoints.current = [];
      return;
    }

    if (activeTool === 'freeform-pen') {
      const raw = drawPoints.current;
      drawPoints.current = [];
      if (raw.length >= 3) {
        const stride = Math.max(1, Math.floor(raw.length / 10));
        const sampled: BezierAnchor[] = [];
        for (let i = 0; i < raw.length; i += stride) {
          sampled.push({ x: raw[i].x, y: raw[i].y });
        }
        const last = raw[raw.length - 1];
        if (Math.hypot(last.x - sampled[sampled.length - 1].x, last.y - sampled[sampled.length - 1].y) > 0.01) {
          sampled.push({ x: last.x, y: last.y });
        }
        if (sampled.length >= 2) {
          const isLoopClosed =
            sampled.length >= 3 &&
            Math.hypot(sampled[0].x - sampled[sampled.length - 1].x, sampled[0].y - sampled[sampled.length - 1].y) < 0.03;
          commitPenAnchors(sampled, isLoopClosed);
        }
      }
      return;
    }

    if ((activeTool === 'patch' || activeTool === 'content-aware-move') && drawPoints.current.length >= 3 && afterCanvasRef.current) {
      const pts = [...drawPoints.current];
      drawPoints.current = [];
      const xs = pts.map((p) => p.x);
      const ys = pts.map((p) => p.y);
      const minX = Math.max(0, Math.min(...xs));
      const maxX = Math.min(1, Math.max(...xs));
      const minY = Math.max(0, Math.min(...ys));
      const maxY = Math.min(1, Math.max(...ys));
      const patchSel = {
        x: minX,
        y: minY,
        width: Math.max(0.02, maxX - minX),
        height: Math.max(0.02, maxY - minY),
        shape: 'lasso' as const,
        points: pts,
      };
      const baseCanvas = afterCanvasRef.current;
      const w = baseCanvas.width;
      const h = baseCanvas.height;
      const shiftDx = activeTool === 'content-aware-move' ? pts[pts.length - 1].x - pts[0].x : 0;
      const shiftDy = activeTool === 'content-aware-move' ? pts[pts.length - 1].y - pts[0].y : 0;
      const layerTitle = activeTool === 'patch' ? 'Patch Retouch' : 'Content-Aware Move';

      void canvasToDataUrlAsync(baseCanvas, 'image/png').then((baseDataUrl) =>
        removeObjectInpaintOffline(baseDataUrl, patchSel).then((healedUrl) => {
          if (activeTool === 'content-aware-move' && Math.hypot(shiftDx, shiftDy) > 0.03) {
            const outC = document.createElement('canvas');
            outC.width = w;
            outC.height = h;
            const oCtx = outC.getContext('2d');
            const imgHealed = new Image();
            imgHealed.onload = () => {
              if (!oCtx) return;
              oCtx.drawImage(imgHealed, 0, 0, w, h);

              // Feathered destination cutout composite for smooth edge transition
              const patchC = document.createElement('canvas');
              patchC.width = w;
              patchC.height = h;
              const pCtx = patchC.getContext('2d');
              if (pCtx) {
                pCtx.save();
                pCtx.beginPath();
                pCtx.moveTo((pts[0].x + shiftDx) * w, (pts[0].y + shiftDy) * h);
                for (let i = 1; i < pts.length; i++) {
                  pCtx.lineTo((pts[i].x + shiftDx) * w, (pts[i].y + shiftDy) * h);
                }
                pCtx.closePath();
                pCtx.fillStyle = '#ffffff';
                pCtx.fill();
                pCtx.globalCompositeOperation = 'source-in';
                pCtx.drawImage(baseCanvas, shiftDx * w, shiftDy * h);
                pCtx.restore();
                oCtx.save();
                oCtx.filter = 'blur(0.8px)';
                oCtx.drawImage(patchC, 0, 0);
                oCtx.restore();
              }

              void canvasToDataUrlAsync(outC, 'image/png').then((outUrl) => {
                addLayer('paint', { name: layerTitle, rasterDataUrl: outUrl, opacity: 100 });
                showToast('Applied Content-Aware Move');
              });
            };
            imgHealed.src = healedUrl;
          } else {
            addLayer('paint', { name: layerTitle, rasterDataUrl: healedUrl, opacity: 100 });
            showToast('Applied Patch Heal retouch');
          }
        })
      );
      return;
    }

    if (
      (activeTool === 'marquee' ||
        activeTool === 'elliptical-marquee' ||
        activeTool === 'lasso' ||
        activeTool === 'magnetic-lasso') &&
      drawPoints.current.length > 0
    ) {
      const start = drawPoints.current[0];
      const end = drawPoints.current[drawPoints.current.length - 1];
      const dragDist = Math.hypot(end.x - start.x, end.y - start.y);
      const isLasso = activeTool === 'lasso' || activeTool === 'magnetic-lasso';
      if (selectionMode === 'new') {
        if (dragDist < 0.012 && (!isLasso || drawPoints.current.length < 3)) {
          setSelection(null);
        }
        drawPoints.current = [];
        return;
      }
      if (dragDist >= 0.012 || (isLasso && drawPoints.current.length >= 3)) {
        const xs = drawPoints.current.map((p) => p.x);
        const ys = drawPoints.current.map((p) => p.y);
        const incoming = isLasso
          ? {
              x: Math.min(...xs),
              y: Math.min(...ys),
              width: Math.max(0.02, Math.max(...xs) - Math.min(...xs)),
              height: Math.max(0.02, Math.max(...ys) - Math.min(...ys)),
              shape: 'lasso' as const,
              points: [...drawPoints.current],
            }
          : {
              x: Math.min(start.x, end.x),
              y: Math.min(start.y, end.y),
              width: Math.max(0.02, Math.abs(end.x - start.x)),
              height: Math.max(0.02, Math.abs(end.y - start.y)),
              shape: activeTool === 'elliptical-marquee' ? ('ellipse' as const) : ('rect' as const),
            };
        const merged = combineSelections(preSelectionRef.current, incoming, selectionMode);
        setSelection(merged);
      }
      drawPoints.current = [];
      return;
    }

    if (activeTool === 'shape' && draftShapePreview) {
      const { x, y, dx, dy } = draftShapePreview;
      setDraftShapePreview(null);
      const hasDragged = Math.hypot(dx, dy) > 0.025;
      if (hasDragged) {
        const bx = shapeKindChoice === 'line' ? x : Math.min(x, x + dx);
        const by = shapeKindChoice === 'line' ? y : Math.min(y, y + dy);
        const bw = shapeKindChoice === 'line' ? dx : Math.max(0.04, Math.abs(dx));
        const bh = shapeKindChoice === 'line' ? dy : Math.max(0.04, Math.abs(dy));
        addLayer('shape', {
          name: `Shape (${shapeKindChoice})`,
          shapeKind: shapeKindChoice,
          fillColor: brushColor,
          strokeColor: '#ffffff',
          strokeWidth: shapeKindChoice === 'line' ? Math.max(3, Math.round(brushSize * 0.25)) : 2,
          x: bx,
          y: by,
          width: bw,
          height: shapeKindChoice === 'circle' ? bw : bh,
        });
      } else {
        addLayer('shape', {
          name: `Shape (${shapeKindChoice})`,
          shapeKind: shapeKindChoice,
          fillColor: brushColor,
          strokeColor: '#ffffff',
          strokeWidth: shapeKindChoice === 'line' ? Math.max(3, Math.round(brushSize * 0.25)) : 2,
          x: Math.max(0, x - 0.12),
          y: Math.max(0, y - 0.08),
          width: 0.24,
          height: shapeKindChoice === 'circle' || shapeKindChoice === 'line' ? 0.24 : 0.16,
        });
      }
      showToast(`Added ${shapeKindChoice} shape layer`);
      drawPoints.current = [];
      return;
    }

    if (
      activeTool === 'brush' ||
      activeTool === 'pencil' ||
      activeTool === 'color-replacement' ||
      activeTool === 'mixer-brush' ||
      activeTool === 'eraser' ||
      activeTool === 'background-eraser' ||
      activeTool === 'healing' ||
      activeTool === 'healing-brush' ||
      activeTool === 'red-eye' ||
      activeTool === 'clone-stamp' ||
      activeTool === 'pattern-stamp' ||
      activeTool === 'history-brush' ||
      activeTool === 'art-history-brush' ||
      activeTool === 'retouch' ||
      activeTool === 'sharpen' ||
      activeTool === 'smudge' ||
      activeTool === 'dodge-burn' ||
      activeTool === 'gradient'
    ) {
      const commitTool = eraserTailOverrideRef.current ? 'eraser' : activeTool;
      eraserTailOverrideRef.current = false;
      void commitPaintStroke(drawPoints.current, commitTool);
    }
    drawPoints.current = [];
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOverFile(false);

    const droppedPresetId = e.dataTransfer.getData('application/x-pm-preset');
    if (droppedPresetId) {
      const foundPreset = allPresets.find((p) => p.id === droppedPresetId);
      if (foundPreset) {
        applyPreset(foundPreset.id, 100);
        showToast(`Applied "${foundPreset.name}" via drop`);
        return;
      }
    }

    const droppedColor = e.dataTransfer.getData('application/x-pm-color');
    if (/^#[0-9a-f]{6}$/i.test(droppedColor) && activeDoc) {
      const selLayer = activeDoc.layers.find((l) => l.id === activeDoc.selectedLayerId);
      if (selLayer?.type === 'shape') {
        updateLayerProps(selLayer.id, { fillColor: droppedColor }, true);
        showToast(`Filled "${selLayer.name}" with ${droppedColor}`);
      } else if (selLayer?.type === 'text') {
        updateLayerProps(selLayer.id, { textColor: droppedColor }, true);
        showToast(`Colored "${selLayer.name}" with ${droppedColor}`);
      } else if (selection) {
        await fillSelectionArea(droppedColor);
      } else {
        setBrushColor(droppedColor);
        showToast(`Foreground color set to ${droppedColor}`);
      }
      return;
    }

    if (e.dataTransfer.files?.length) {
      await importImageFiles(e.dataTransfer.files);
    }
  };

  const handleClearSelectionArea = () => {
    if (!activeDoc || !selection) return;
    void clearSelectionPixels('Clear Selection').then((ok) => {
      if (ok) {
        setSelection(null);
      }
    });
  };

  if (!activeDoc) {
    return (
      <div className="flex-1 flex items-center justify-center bg-zinc-100 dark:bg-zinc-950 text-zinc-500 text-sm">
        Loading workspace photo...
      </div>
    );
  }

  const isBrushLikeTool =
    activeTool === 'brush' ||
    activeTool === 'pencil' ||
    activeTool === 'color-replacement' ||
    activeTool === 'mixer-brush' ||
    activeTool === 'eraser' ||
    activeTool === 'background-eraser' ||
    activeTool === 'healing' ||
    activeTool === 'healing-brush' ||
    activeTool === 'red-eye' ||
    activeTool === 'clone-stamp' ||
    activeTool === 'pattern-stamp' ||
    activeTool === 'history-brush' ||
    activeTool === 'art-history-brush' ||
    activeTool === 'retouch' ||
    activeTool === 'sharpen' ||
    activeTool === 'smudge' ||
    activeTool === 'dodge-burn';

  const effectiveCursor =
    spacePressed || activeTool === 'hand'
      ? isDraggingCanvas
        ? 'grabbing'
        : 'grab'
      : activeTool === 'zoom'
        ? modifierAltOrShift
          ? 'zoom-out'
          : 'zoom-in'
        : activeTool === 'move'
          ? 'default'
          : 'crosshair';

  const startCropAdjust = (e: React.PointerEvent, handle: CropHandleKind) => {
    if (!draftCrop) return;
    e.stopPropagation();
    const { nx, ny } = getNormalizedCoords(e.clientX, e.clientY);
    setIsDraggingCanvas(true);
    dragOrigin.current = {
      x: nx,
      y: ny,
      startX: draftCrop.x,
      startY: draftCrop.y,
      startCrop: { ...draftCrop },
      cropHandle: handle,
      mode: 'adjust-crop',
      moved: true,
    };
  };

  // Global pointerup/pointercancel safety when pointer leaves canvas edge during drag or stroke
  useEffect(() => {
    const onWindowPointerEnd = (ev: PointerEvent) => {
      activePointersRef.current.delete(ev.pointerId);
      if (activePointersRef.current.size < 2) {
        pinchStateRef.current = null;
      }
      if (isDrawing || isDraggingCanvas || isDraggingSplit) {
        handlePointerUp(ev);
      }
    };
    window.addEventListener('pointerup', onWindowPointerEnd);
    window.addEventListener('pointercancel', onWindowPointerEnd);
    return () => {
      window.removeEventListener('pointerup', onWindowPointerEnd);
      window.removeEventListener('pointercancel', onWindowPointerEnd);
    };
  });

  const handleContainerPointerDownCapture = (e: React.PointerEvent) => {
    const targetEl = e.target as HTMLElement | null;
    if (targetEl?.closest('button, input, select, textarea, a')) return;

    activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    // 2+ fingers -> activate two-finger pinch-to-zoom & pan and cancel any accidental 1-finger stroke
    if (activePointersRef.current.size >= 2) {
      const pts = Array.from(activePointersRef.current.values());
      const p1 = pts[0];
      const p2 = pts[1];
      const dist = Math.max(8, Math.hypot(p2.x - p1.x, p2.y - p1.y));
      const mid = { x: (p1.x + p2.x) / 2, y: (p1.y + p2.y) / 2 };

      if (wheelAnimRafRef.current !== null) {
        window.cancelAnimationFrame(wheelAnimRafRef.current);
        wheelAnimRafRef.current = null;
      }

      if (isDrawing) {
        setIsDrawing(false);
        drawPoints.current = [];
        if (paintOverlayRef.current) {
          const ctx = paintOverlayRef.current.getContext('2d');
          ctx?.clearRect(0, 0, paintOverlayRef.current.width, paintOverlayRef.current.height);
        }
        if (activeTool === 'marquee' || activeTool === 'elliptical-marquee' || activeTool === 'lasso') {
          setSelection(preSelectionRef.current ?? null);
        }
      }
      dragOrigin.current = null;
      setIsDraggingCanvas(false);
      setIsDraggingSplit(false);

      pinchStateRef.current = {
        active: true,
        initialDist: dist,
        initialZoom: zoomRef.current,
        initialPan: { ...panRef.current },
        initialMid: mid,
      };
    }
  };

  const handleContainerPointerMoveCapture = (e: React.PointerEvent) => {
    if (!activePointersRef.current.has(e.pointerId)) return;
    activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (activePointersRef.current.size >= 2 && pinchStateRef.current?.active && containerRef.current) {
      const pts = Array.from(activePointersRef.current.values());
      const p1 = pts[0];
      const p2 = pts[1];
      const dist = Math.max(8, Math.hypot(p2.x - p1.x, p2.y - p1.y));
      const mid = { x: (p1.x + p2.x) / 2, y: (p1.y + p2.y) / 2 };
      const pinch = pinchStateRef.current;

      const nextZoom = Math.max(
        0.15,
        Math.min(8, Number((pinch.initialZoom * (dist / pinch.initialDist)).toFixed(3)))
      );

      const rect = containerRef.current.getBoundingClientRect();
      const scaleRatio = nextZoom / Math.max(0.01, pinch.initialZoom);
      const anchorX = rect.width > 0 ? pinch.initialMid.x - (rect.left + rect.width / 2) : 0;
      const anchorY = rect.height > 0 ? pinch.initialMid.y - (rect.top + rect.height / 2) : 0;

      const zoomedPanX = anchorX - (anchorX - pinch.initialPan.x) * scaleRatio;
      const zoomedPanY = anchorY - (anchorY - pinch.initialPan.y) * scaleRatio;
      const nextPanX = Math.round((zoomedPanX + (mid.x - pinch.initialMid.x)) * 10) / 10;
      const nextPanY = Math.round((zoomedPanY + (mid.y - pinch.initialMid.y)) * 10) / 10;

      targetZoomRef.current = nextZoom;
      animZoomRef.current = nextZoom;
      targetPanRef.current = { x: nextPanX, y: nextPanY };
      animPanRef.current = { x: nextPanX, y: nextPanY };
      setZoom(nextZoom);
      setPan({ x: nextPanX, y: nextPanY });
      showTransientZoomHud();
    }
  };

  const handleContainerPointerUpCapture = (e: React.PointerEvent) => {
    activePointersRef.current.delete(e.pointerId);
    if (activePointersRef.current.size < 2) {
      pinchStateRef.current = null;
    }
  };

  const handlePasteboardPointerDown = (e: React.PointerEvent) => {
    const targetEl = e.target as HTMLElement | null;
    if (targetEl?.closest('button, input, select, textarea, a')) return;
    if (canvasBoxRef.current && canvasBoxRef.current.contains(e.target as Node)) return;
    handlePointerDown(e);
  };

  const handlePasteboardPointerMove = (e: React.PointerEvent) => {
    if (pinchStateRef.current?.active || activePointersRef.current.size >= 2) return;
    if (isDraggingCanvas || isDrawing || isDraggingSplit) {
      handlePointerMove(e);
    }
  };

  const handleCanvasContextMenu = (e: React.MouseEvent) => {
    const targetEl = e.target as HTMLElement | null;
    if (targetEl?.closest('input, textarea, select')) return;
    e.preventDefault();
    setContextMenu({ x: e.clientX, y: e.clientY });
  };

  return (
    <div
      ref={containerRef}
      data-testid="canvas-stage-viewport"
      onContextMenu={handleCanvasContextMenu}
      onPointerDownCapture={handleContainerPointerDownCapture}
      onPointerMoveCapture={handleContainerPointerMoveCapture}
      onPointerUpCapture={handleContainerPointerUpCapture}
      onPointerCancelCapture={handleContainerPointerUpCapture}
      onPointerDown={handlePasteboardPointerDown}
      onPointerMove={handlePasteboardPointerMove}
      onPointerUp={(e) => handlePointerUp(e)}
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragOverFile(true);
      }}
      onDragLeave={() => setIsDragOverFile(false)}
      onDrop={handleDrop}
      style={{ touchAction: 'none', cursor: effectiveCursor }}
      className="relative flex-1 overflow-hidden flex items-center justify-center select-none touch-none bg-zinc-200 dark:bg-[#0d0d10]"
    >
      {/* Viewport-Docked Photoshop Rulers (Always crisp regardless of Zoom / Pan) */}
      {showRulers && !compact && (() => {
        const docUnit: DocumentUnit = activeDoc.displayUnit ?? 'px';
        const docDpi = activeDoc.dpi ?? DEFAULT_DOCUMENT_DPI;
        const unitOrder: DocumentUnit[] = ['px', 'pt', 'mm', 'cm', 'in'];
        const nextUnit = unitOrder[(unitOrder.indexOf(docUnit) + 1) % unitOrder.length];
        const fmtTick = (pxVal: number) => {
          const val = pixelsToUnit(pxVal, docUnit, docDpi);
          return docUnit === 'px' ? String(Math.round(val)) : String(Math.round(val * 10) / 10);
        };
        return (
          <>
            <button
              type="button"
              aria-label="Cycle Document Measurement Unit"
              onClick={() => {
                setActiveDocumentUnit(nextUnit);
                showToast(`Ruler unit switched to ${nextUnit.toUpperCase()}`);
              }}
              onDoubleClick={() => {
                setZoom(1);
                setPan({ x: 0, y: 0 });
                showToast('Reset canvas view to 100%');
              }}
              title={`Unit: ${docUnit.toUpperCase()} (Click to cycle px/pt/mm/cm/in · Double-click to reset view)`}
              className="absolute top-0 left-0 w-6 h-5 bg-zinc-200 dark:bg-zinc-900 border-r border-b border-zinc-300 dark:border-zinc-700 text-[8px] font-mono-nums font-semibold text-zinc-600 dark:text-zinc-300 flex items-center justify-center z-30 hover:text-sky-400"
            >
              {docUnit}
            </button>
            <button
              type="button"
              aria-label="Horizontal Canvas Ruler"
              onClick={(e) => {
                const rect = e.currentTarget.getBoundingClientRect();
                const pos = Math.max(0.05, Math.min(0.95, (e.clientX - rect.left) / Math.max(1, rect.width)));
                addCanvasGuide('h', pos);
                showToast('Added horizontal reference line — drag on canvas or double-click to remove');
              }}
              title="Click top ruler to add a horizontal reference line"
              className="absolute top-0 left-6 right-0 h-5 bg-zinc-100/95 dark:bg-zinc-900/95 border-b border-zinc-300 dark:border-zinc-700 text-[9px] font-mono-nums text-zinc-500 flex items-center justify-between px-3 cursor-s-resize z-30 select-none"
            >
              <span>0</span>
              <span>{fmtTick(activeDoc.width * 0.25)}</span>
              <span>{fmtTick(activeDoc.width * 0.5)}</span>
              <span>{fmtTick(activeDoc.width * 0.75)}</span>
              <span>{formatUnitValue(activeDoc.width, docUnit, docDpi)}</span>
            </button>
            <button
              type="button"
              aria-label="Vertical Canvas Ruler"
              onClick={(e) => {
                const rect = e.currentTarget.getBoundingClientRect();
                const pos = Math.max(0.05, Math.min(0.95, (e.clientY - rect.top) / Math.max(1, rect.height)));
                addCanvasGuide('v', pos);
                showToast('Added vertical reference line — drag on canvas or double-click to remove');
              }}
              title="Click left ruler to add a vertical reference line"
              className="absolute top-5 left-0 bottom-0 w-6 bg-zinc-100/95 dark:bg-zinc-900/95 border-r border-zinc-300 dark:border-zinc-700 text-[9px] font-mono-nums text-zinc-500 flex flex-col items-center justify-between py-3 cursor-e-resize z-30 select-none"
            >
              <span>0</span>
              <span>{fmtTick(activeDoc.height / 2)}</span>
              <span>{fmtTick(activeDoc.height)}</span>
            </button>
          </>
        );
      })()}

      {/* Transient smooth-zoom percentage HUD */}
      {zoomHudVisible && (
        <div
          aria-live="polite"
          className="pointer-events-none absolute top-7 right-3 z-30 px-2.5 py-1 rounded-sm bg-zinc-900/85 text-zinc-100 border border-zinc-700/80 font-mono-nums text-[11px] font-medium shadow-lg"
        >
          {Math.round(zoom * 100)}%
        </div>
      )}

      {/* Subtle drag-and-drop import indicator */}
      {isDragOverFile && (
        <div className="absolute inset-4 z-30 rounded-xl border-2 border-dashed border-amber-500 bg-amber-500/10 flex items-center justify-center pointer-events-none">
          <span className="text-sm font-medium text-amber-400">Drop image or .pmaster file to open</span>
        </div>
      )}

      {/* Side-by-Side Comparison View */}
      {comparisonMode === 'side-by-side' ? (
        <div
          className="grid grid-cols-2 gap-3 p-4 w-full h-full items-center justify-items-center"
          style={{
            transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
          }}
        >
          <div className="relative flex flex-col items-center justify-center max-h-full">
            <span className="mb-1.5 text-xs font-medium text-zinc-500 dark:text-zinc-400">Before · Original</span>
            <canvas
              ref={beforeCanvasRef}
              className="max-w-full max-h-[68vh] rounded-md shadow-xl alpha-checkerboard object-contain"
            />
          </div>
          <div className="relative flex flex-col items-center justify-center max-h-full">
            <span className="mb-1.5 text-xs font-medium text-amber-500">
              After · {activePreset ? `${activePreset.name} (${activeDoc.presetIntensity}%)` : 'Edited'}
            </span>
            <canvas
              ref={afterCanvasRef}
              className="max-w-full max-h-[68vh] rounded-md shadow-xl alpha-checkerboard object-contain"
            />
          </div>
        </div>
      ) : (
        /* Single Interactive Canvas (or 2-Up Vertical Split) + Guides & Free Transform */
        <div
          className={`relative flex items-center justify-center ${
            workspaceArrangement === 'split-vertical' && documents.length > 1 ? 'gap-4' : ''
          }`}
        >
          <div
            className="relative flex items-center justify-center"
            style={{
              transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
            }}
          >
            <div
              ref={canvasBoxRef}
              className="relative shadow-2xl rounded-sm overflow-hidden alpha-checkerboard touch-none"
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={(e) => handlePointerUp(e)}
              onPointerLeave={() => {
                if (brushCursorRef.current) {
                  brushCursorRef.current.style.display = 'none';
                }
                setHoverPos(null);
                setLoupeInfo(null);
                setActiveSnapResult(null);
              }}
              onDoubleClick={(e) => {
                if (activeTool === 'polygonal-lasso') {
                  if (polyLassoPoints.length >= 3) {
                    commitPolygonalLasso(polyLassoPoints);
                  }
                  return;
                }
                if (activeTool === 'pen') {
                  if (penAnchors.length >= 2) {
                    commitPenAnchors(penAnchors, false);
                  }
                  return;
                }
                if (activeTool === 'hand' || activeTool === 'zoom') {
                  setZoom(1);
                  setPan({ x: 0, y: 0 });
                  return;
                }
                const { nx, ny } = getNormalizedCoords(e.clientX, e.clientY);
                const hitText = findHitOverlayLayer(
                  activeDoc.layers,
                  nx,
                  ny,
                  activeDoc.width,
                  activeDoc.height,
                  ['text']
                );
                if (hitText) {
                  setInlineTextEdit({
                    layerId: hitText.id,
                    value: hitText.textContent ?? 'PHOTO MASTER',
                    x: hitText.x ?? 0.5,
                    y: hitText.y ?? 0.5,
                  });
                }
              }}
              style={{
                cursor: effectiveCursor,
                transform:
                  viewRotatePreviewDeg !== null
                    ? `rotate(${viewRotatePreviewDeg - (activeDoc.transform?.straighten ?? 0)}deg)`
                    : undefined,
              }}
            >
              {/* Edited (After) Canvas */}
              <canvas
                ref={afterCanvasRef}
                className={`block max-w-[82vw] ${compact ? 'max-h-[46vh]' : 'max-h-[70vh]'} w-auto h-auto`}
              />

              {/* Original (Before) Canvas — shown during Split or Hold-to-Compare */}
              <canvas
                ref={beforeCanvasRef}
                className="absolute inset-0 w-full h-full pointer-events-none"
                style={{
                  opacity: isHoldingOriginal || comparisonMode === 'split' ? 1 : 0,
                  clipPath:
                    comparisonMode === 'split' && !isHoldingOriginal
                      ? `inset(0 ${100 - splitPosition}% 0 0)`
                      : 'none',
                }}
              />

              {/* 20K Tiled Image Pyramid Detail Overlay */}
              <canvas
                ref={tileOverlayRef}
                width={renderSize.w}
                height={renderSize.h}
                className="absolute inset-0 w-full h-full pointer-events-none"
                style={{ opacity: zoom > 1.35 && tileHudInfo ? 1 : 0 }}
              />

              {/* Live Brush / Vector / Gradient Preview Overlay */}
              <canvas
                ref={paintOverlayRef}
                width={renderSize.w}
                height={renderSize.h}
                className="absolute inset-0 w-full h-full pointer-events-none"
              />

              {/* Grid Overlay */}
              {(showGrid || zoom >= 3) && (
                <div
                  className="absolute inset-0 pointer-events-none"
                  style={{
                    backgroundImage:
                      'linear-gradient(to right, rgba(255,255,255,0.16) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.16) 1px, transparent 1px)',
                    backgroundSize: zoom >= 3 ? '12px 12px' : '32px 32px',
                  }}
                />
              )}

              {/* Quick Mask Rubylith Overlay */}
              {quickMaskMode && (
                <div className="absolute inset-0 pointer-events-none bg-rose-600/30 mix-blend-multiply" />
              )}

              {/* Static Reference Lines Display (Center Axes & Rule of Thirds) */}
              {snapModes.showReferenceLines && (
                <svg
                  data-testid="reference-lines-overlay"
                  viewBox="0 0 100 100"
                  preserveAspectRatio="none"
                  className="absolute inset-0 w-full h-full pointer-events-none z-20"
                >
                  {snapModes.showCenterAxes && (
                    <>
                      <line x1="50" y1="0" x2="50" y2="100" stroke="rgba(56, 189, 248, 0.45)" strokeWidth="0.3" strokeDasharray="1.5 1.2" />
                      <line x1="0" y1="50" x2="100" y2="50" stroke="rgba(56, 189, 248, 0.45)" strokeWidth="0.3" strokeDasharray="1.5 1.2" />
                    </>
                  )}
                  {snapModes.showRuleOfThirds && (
                    <>
                      <line x1="33.333" y1="0" x2="33.333" y2="100" stroke="rgba(251, 191, 36, 0.38)" strokeWidth="0.25" strokeDasharray="1 1.2" />
                      <line x1="66.667" y1="0" x2="66.667" y2="100" stroke="rgba(251, 191, 36, 0.38)" strokeWidth="0.25" strokeDasharray="1 1.2" />
                      <line x1="0" y1="33.333" x2="100" y2="33.333" stroke="rgba(251, 191, 36, 0.38)" strokeWidth="0.25" strokeDasharray="1 1.2" />
                      <line x1="0" y1="66.667" x2="100" y2="66.667" stroke="rgba(251, 191, 36, 0.38)" strokeWidth="0.25" strokeDasharray="1 1.2" />
                    </>
                  )}
                </svg>
              )}

              {/* User Draggable Reference Guides */}
              {(activeDoc.guides ?? []).map((g) => {
                const unit = activeDoc.displayUnit ?? 'px';
                const dpi = activeDoc.dpi ?? DEFAULT_DOCUMENT_DPI;
                const posLabel = formatUnitValue(
                  g.position * (g.axis === 'v' ? activeDoc.width : activeDoc.height),
                  unit,
                  dpi
                );
                return (
                  <div
                    key={g.id}
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      const { nx, ny } = getNormalizedCoords(e.clientX, e.clientY);
                      setIsDraggingCanvas(true);
                      dragOrigin.current = {
                        x: nx,
                        y: ny,
                        startX: g.position,
                        startY: g.position,
                        mode: 'drag-guide',
                        targetId: g.id,
                      };
                    }}
                    onDoubleClick={(e) => {
                      e.stopPropagation();
                      removeCanvasGuide(g.id);
                    }}
                    title={`Reference Line (${posLabel}) · Drag to move · Double-click to delete`}
                    className={`absolute z-20 ${
                      g.axis === 'v'
                        ? 'top-0 bottom-0 w-0.5 bg-cyan-400/90 cursor-ew-resize'
                        : 'left-0 right-0 h-0.5 bg-cyan-400/90 cursor-ns-resize'
                    }`}
                    style={
                      g.axis === 'v'
                        ? { left: `${g.position * 100}%` }
                        : { top: `${g.position * 100}%` }
                    }
                  >
                    {snapModes.showReferenceLines && (
                      <span
                        className={`pointer-events-none absolute px-1 py-0.25 rounded-xs bg-zinc-950/85 text-cyan-300 border border-cyan-500/40 font-mono-nums text-[9px] whitespace-nowrap ${
                          g.axis === 'v' ? 'top-1 left-1' : 'left-1 top-1'
                        }`}
                      >
                        {posLabel}
                      </span>
                    )}
                  </div>
                );
              })}

              {/* Smart Snap Magenta Guides */}
              {activeSnapLines.map((line, i) => (
                <div
                  key={i}
                  className={`absolute pointer-events-none z-20 ${
                    line.axis === 'v'
                      ? 'top-0 bottom-0 w-px bg-fuchsia-400 shadow-[0_0_6px_rgba(232,121,249,0.9)]'
                      : 'left-0 right-0 h-px bg-fuchsia-400 shadow-[0_0_6px_rgba(232,121,249,0.9)]'
                  }`}
                  style={
                    line.axis === 'v'
                      ? { left: `${line.position * 100}%` }
                      : { top: `${line.position * 100}%` }
                  }
                />
              ))}

              {/* Dynamic Precision CAD Snap Reference Lines, Perpendicular Right-Angle & Marker */}
              {activeSnapResult && (
                <>
                  {activeSnapResult.referenceLines.length > 0 && (
                    <svg
                      data-testid="snap-reference-lines"
                      viewBox="0 0 100 100"
                      preserveAspectRatio="none"
                      className="absolute inset-0 w-full h-full pointer-events-none z-20"
                    >
                      {activeSnapResult.referenceLines.map((rl, idx) => {
                        const stroke =
                          rl.kind === 'perpendicular'
                            ? '#fbbf24'
                            : rl.kind === 'intersection'
                              ? '#e879f9'
                              : rl.kind === 'polar'
                                ? '#22d3ee'
                                : rl.kind === 'spacing'
                                  ? '#10b981'
                                  : rl.kind === 'extension'
                                    ? '#34d399'
                                    : '#38bdf8';
                        return (
                          <g key={idx}>
                            <line
                              x1={rl.x1 * 100}
                              y1={rl.y1 * 100}
                              x2={rl.x2 * 100}
                              y2={rl.y2 * 100}
                              stroke={stroke}
                              strokeWidth="0.45"
                              strokeDasharray="1.4 1"
                            />
                            {rl.label && (
                              <text
                                x={((rl.x1 + rl.x2) / 2) * 100}
                                y={((rl.y1 + rl.y2) / 2) * 100 - 1.2}
                                fill={stroke}
                                fontSize="2.4"
                                textAnchor="middle"
                              >
                                {rl.label}
                              </text>
                            )}
                          </g>
                        );
                      })}
                      {activeSnapResult.rightAngleAt && (() => {
                        const ra = activeSnapResult.rightAngleAt;
                        const s = 1.8;
                        const px = ra.x * 100;
                        const py = ra.y * 100;
                        const p1x = px + ra.ux * s;
                        const p1y = py + ra.uy * s;
                        const p2x = p1x + ra.vx * s;
                        const p2y = p1y + ra.vy * s;
                        const p3x = px + ra.vx * s;
                        const p3y = py + ra.vy * s;
                        return (
                          <polyline
                            fill="none"
                            stroke="#fbbf24"
                            strokeWidth="0.5"
                            points={`${p1x},${p1y} ${p2x},${p2y} ${p3x},${p3y}`}
                          />
                        );
                      })()}
                    </svg>
                  )}

                  {activeSnapResult.didSnap && (
                    <div
                      data-testid="snap-indicator-badge"
                      className="pointer-events-none absolute z-30 -translate-x-1/2 -translate-y-1/2"
                      style={{
                        left: `${activeSnapResult.snapped.x * 100}%`,
                        top: `${activeSnapResult.snapped.y * 100}%`,
                      }}
                    >
                      {/* CAD Marker Shape */}
                      {activeSnapResult.kind === 'endpoint' && (
                        <div className="w-3 h-3 border-2 border-emerald-400 bg-emerald-400/20" />
                      )}
                      {activeSnapResult.kind === 'midpoint' && (
                        <div
                          className="w-3.5 h-3.5 border-2 border-cyan-400 bg-cyan-400/20"
                          style={{ clipPath: 'polygon(50% 0%, 0% 100%, 100% 100%)' }}
                        />
                      )}
                      {activeSnapResult.kind === 'intersection' && (
                        <div className="w-3.5 h-3.5 flex items-center justify-center text-fuchsia-400 font-bold text-xs leading-none">
                          ×
                        </div>
                      )}
                      {activeSnapResult.kind === 'perpendicular' && (
                        <div className="w-3.5 h-3.5 border-l-2 border-b-2 border-amber-400" />
                      )}
                      {activeSnapResult.kind === 'tangent' && (
                        <div className="w-3.5 h-3.5 rounded-full border-t-2 border-amber-400 flex items-center justify-center text-[9px] text-amber-300 font-bold">
                          ⌒
                        </div>
                      )}
                      {activeSnapResult.kind === 'quadrant' && (
                        <div className="w-3 h-3 rotate-45 border-2 border-amber-400 bg-amber-400/20" />
                      )}
                      {activeSnapResult.kind === 'polar' && (
                        <div className="w-3 h-3 rounded-full border-2 border-cyan-400 bg-cyan-400/25" />
                      )}
                      {activeSnapResult.kind === 'smart-spacing' && (
                        <div className="px-1 rounded-xs bg-emerald-500 text-zinc-950 font-bold text-[8px]">
                          ↔
                        </div>
                      )}
                      {activeSnapResult.kind === 'center' && (
                        <div className="w-3 h-3 rounded-full border-2 border-sky-400 bg-sky-400/20" />
                      )}
                      {(activeSnapResult.kind === 'guide' ||
                        activeSnapResult.kind === 'grid' ||
                        activeSnapResult.kind === 'extension') && (
                        <div className="w-2.5 h-2.5 rotate-45 border-2 border-sky-400 bg-sky-400/20" />
                      )}

                      <div className="absolute left-3 top-2 px-1.5 py-0.5 rounded-xs bg-zinc-950/90 text-zinc-100 border border-zinc-700 font-mono-nums text-[9px] whitespace-nowrap shadow-md">
                        <span className="text-amber-300 font-sans font-semibold mr-1">
                          {activeSnapResult.label}
                        </span>
                        <span>
                          {formatUnitValue(
                            activeSnapResult.snapped.x * activeDoc.width,
                            activeDoc.displayUnit ?? 'px',
                            activeDoc.dpi ?? DEFAULT_DOCUMENT_DPI
                          )}
                          ,{' '}
                          {formatUnitValue(
                            activeSnapResult.snapped.y * activeDoc.height,
                            activeDoc.displayUnit ?? 'px',
                            activeDoc.dpi ?? DEFAULT_DOCUMENT_DPI
                          )}
                        </span>
                      </div>
                    </div>
                  )}
                </>
              )}

              {/* Ruler Measure Vector Overlay */}
              {rulerMeasure && (
                <svg
                  viewBox="0 0 100 100"
                  preserveAspectRatio="none"
                  className="absolute inset-0 w-full h-full pointer-events-none z-20"
                >
                  <line
                    x1={rulerMeasure.x1 * 100}
                    y1={rulerMeasure.y1 * 100}
                    x2={rulerMeasure.x2 * 100}
                    y2={rulerMeasure.y2 * 100}
                    stroke="#38bdf8"
                    strokeWidth="0.6"
                  />
                </svg>
              )}

              {/* Live Interactive Shape Drag Preview */}
              {draftShapePreview && (
                <div
                  className="absolute border-2 border-dashed border-amber-400 bg-amber-400/15 pointer-events-none"
                  style={{
                    left: `${Math.min(draftShapePreview.x, draftShapePreview.x + draftShapePreview.dx) * 100}%`,
                    top: `${Math.min(draftShapePreview.y, draftShapePreview.y + draftShapePreview.dy) * 100}%`,
                    width: `${Math.max(0.01, Math.abs(draftShapePreview.dx)) * 100}%`,
                    height: `${Math.max(0.01, Math.abs(draftShapePreview.dy)) * 100}%`,
                    borderRadius:
                      shapeKindChoice === 'circle'
                        ? '999px'
                        : shapeKindChoice === 'rounded' || shapeKindChoice === 'badge'
                          ? '12px'
                          : '0px',
                  }}
                />
              )}

              {/* Magic Wand Non-Rectangular Pixel Highlight Overlay */}
              {selection?.shape === 'wand' && selection.maskDataUrl && (
                <img
                  src={selection.maskDataUrl}
                  alt="Magic Wand Selection"
                  className="absolute inset-0 w-full h-full pointer-events-none"
                />
              )}

              {/* Live Polygonal Lasso Vertex & Rubber-Band Preview */}
              {activeTool === 'polygonal-lasso' && polyLassoPoints.length > 0 && (
                <svg
                  viewBox="0 0 100 100"
                  preserveAspectRatio="none"
                  className="absolute inset-0 w-full h-full pointer-events-none z-20"
                >
                  <polyline
                    fill="rgba(245, 158, 11, 0.12)"
                    stroke="#fbbf24"
                    strokeWidth="0.55"
                    className="marching-ants-stroke"
                    points={[
                      ...polyLassoPoints,
                      ...(hoverPos ? [{ x: hoverPos.nx, y: hoverPos.ny }] : []),
                    ]
                      .map((p) => `${p.x * 100},${p.y * 100}`)
                      .join(' ')}
                  />
                  {polyLassoPoints.map((p, idx) => (
                    <circle
                      key={idx}
                      cx={p.x * 100}
                      cy={p.y * 100}
                      r={idx === 0 ? 1.1 : 0.75}
                      fill={idx === 0 ? '#22d3ee' : '#fbbf24'}
                      stroke="#09090b"
                      strokeWidth="0.3"
                    />
                  ))}
                </svg>
              )}

              {/* Live Cubic Bezier Pen Path & Tangent Handles Preview */}
              {(activeTool === 'pen' ||
                activeTool === 'add-anchor' ||
                activeTool === 'delete-anchor' ||
                activeTool === 'convert-point' ||
                activeTool === 'path-select' ||
                activeTool === 'direct-select') &&
                penAnchors.length > 0 && (
                <svg
                  viewBox="0 0 100 100"
                  preserveAspectRatio="none"
                  className="absolute inset-0 w-full h-full pointer-events-none z-20"
                >
                  {(() => {
                    let d = `M ${penAnchors[0].x * 100} ${penAnchors[0].y * 100}`;
                    for (let i = 0; i < penAnchors.length - 1; i++) {
                      const a = penAnchors[i];
                      const b = penAnchors[i + 1];
                      const c1x = (a.outX ?? a.x) * 100;
                      const c1y = (a.outY ?? a.y) * 100;
                      const c2x = (b.inX ?? b.x) * 100;
                      const c2y = (b.inY ?? b.y) * 100;
                      d += ` C ${c1x} ${c1y}, ${c2x} ${c2y}, ${b.x * 100} ${b.y * 100}`;
                    }
                    return (
                      <path
                        d={d}
                        fill="none"
                        stroke="#22d3ee"
                        strokeWidth="0.6"
                      />
                    );
                  })()}
                  {penAnchors.map((a, idx) => (
                    <g key={idx}>
                      {(a.inX !== undefined || a.outX !== undefined) && (
                        <>
                          <line
                            x1={(a.inX ?? a.x) * 100}
                            y1={(a.inY ?? a.y) * 100}
                            x2={(a.outX ?? a.x) * 100}
                            y2={(a.outY ?? a.y) * 100}
                            stroke="#38bdf8"
                            strokeWidth="0.35"
                          />
                          {a.inX !== undefined && a.inY !== undefined && (
                            <circle cx={a.inX * 100} cy={a.inY * 100} r={0.7} fill="#38bdf8" />
                          )}
                          {a.outX !== undefined && a.outY !== undefined && (
                            <circle cx={a.outX * 100} cy={a.outY * 100} r={0.7} fill="#38bdf8" />
                          )}
                        </>
                      )}
                      <rect
                        x={a.x * 100 - 0.8}
                        y={a.y * 100 - 0.8}
                        width={1.6}
                        height={1.6}
                        fill={idx === 0 ? '#fbbf24' : '#ffffff'}
                        stroke="#09090b"
                        strokeWidth="0.3"
                      />
                    </g>
                  ))}
                </svg>
              )}

              {/* Lasso True Freehand SVG Polygon Overlay with Marching Ants */}
              {selection?.shape === 'lasso' && selection.points && selection.points.length >= 2 && (
                <svg
                  viewBox="0 0 100 100"
                  preserveAspectRatio="none"
                  className="absolute inset-0 w-full h-full pointer-events-none"
                >
                  {isDrawing ? (
                    <polyline
                      fill="rgba(245, 158, 11, 0.14)"
                      stroke="#fbbf24"
                      strokeWidth="0.6"
                      className="marching-ants-stroke"
                      points={selection.points.map((p) => `${p.x * 100},${p.y * 100}`).join(' ')}
                    />
                  ) : (
                    <polygon
                      fill="rgba(245, 158, 11, 0.14)"
                      stroke="#ffffff"
                      strokeWidth="0.55"
                      className="marching-ants-stroke"
                      points={selection.points.map((p) => `${p.x * 100},${p.y * 100}`).join(' ')}
                    />
                  )}
                </svg>
              )}

              {/* Marquee Rectangular / Elliptical Selection Overlay with Marching Ants */}
              {selection && (selection.shape === 'rect' || selection.shape === 'ellipse') && (
                <svg
                  viewBox="0 0 100 100"
                  preserveAspectRatio="none"
                  className="absolute inset-0 w-full h-full pointer-events-none"
                >
                  {selection.shape === 'ellipse' ? (
                    <ellipse
                      cx={(selection.x + selection.width / 2) * 100}
                      cy={(selection.y + selection.height / 2) * 100}
                      rx={Math.max(0.2, (selection.width / 2) * 100)}
                      ry={Math.max(0.2, (selection.height / 2) * 100)}
                      fill="rgba(245, 158, 11, 0.10)"
                      stroke="#ffffff"
                      strokeWidth="0.55"
                      className="marching-ants-stroke"
                    />
                  ) : (
                    <rect
                      x={selection.x * 100}
                      y={selection.y * 100}
                      width={Math.max(0.5, selection.width * 100)}
                      height={Math.max(0.5, selection.height * 100)}
                      fill="rgba(245, 158, 11, 0.10)"
                      stroke="#ffffff"
                      strokeWidth="0.55"
                      className="marching-ants-stroke"
                    />
                  )}
                </svg>
              )}

              {/* Radial Mandala Brush Symmetry Axes Overlay */}
              {brushSymmetryCount > 1 &&
                (activeTool === 'brush' || activeTool === 'pencil' || activeTool === 'eraser' || activeTool === 'background-eraser') && (
                  <svg
                    viewBox="0 0 100 100"
                    preserveAspectRatio="none"
                    className="absolute inset-0 w-full h-full pointer-events-none z-10"
                  >
                    {Array.from({ length: Math.min(12, brushSymmetryCount) }, (_, idx) => {
                      const angle = (Math.PI * 2 * idx) / Math.min(12, brushSymmetryCount) - Math.PI / 2;
                      const x2 = 50 + Math.cos(angle) * 70;
                      const y2 = 50 + Math.sin(angle) * 70;
                      return (
                        <line
                          key={idx}
                          x1={50}
                          y1={50}
                          x2={x2}
                          y2={y2}
                          stroke="rgba(56, 189, 248, 0.55)"
                          strokeWidth="0.35"
                          strokeDasharray="1.4 1.4"
                        />
                      );
                    })}
                    <circle cx={50} cy={50} r="1.2" fill="none" stroke="rgba(56, 189, 248, 0.8)" strokeWidth="0.4" />
                  </svg>
                )}

              {/* Interactive 4-Corner Perspective Crop Quad Overlay */}
              {perspectiveQuad && activeTool === 'perspective-crop' && (
                <div className="absolute inset-0 pointer-events-none z-20">
                  <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="w-full h-full">
                    <polygon
                      points={`${perspectiveQuad.tl.x * 100},${perspectiveQuad.tl.y * 100} ${perspectiveQuad.tr.x * 100},${perspectiveQuad.tr.y * 100} ${perspectiveQuad.br.x * 100},${perspectiveQuad.br.y * 100} ${perspectiveQuad.bl.x * 100},${perspectiveQuad.bl.y * 100}`}
                      fill="rgba(245, 158, 11, 0.08)"
                      stroke="#fbbf24"
                      strokeWidth="0.65"
                    />
                    {[0.333, 0.666].map((t) => {
                      const topX = (perspectiveQuad.tl.x + (perspectiveQuad.tr.x - perspectiveQuad.tl.x) * t) * 100;
                      const topY = (perspectiveQuad.tl.y + (perspectiveQuad.tr.y - perspectiveQuad.tl.y) * t) * 100;
                      const botX = (perspectiveQuad.bl.x + (perspectiveQuad.br.x - perspectiveQuad.bl.x) * t) * 100;
                      const botY = (perspectiveQuad.bl.y + (perspectiveQuad.br.y - perspectiveQuad.bl.y) * t) * 100;
                      const leftX = (perspectiveQuad.tl.x + (perspectiveQuad.bl.x - perspectiveQuad.tl.x) * t) * 100;
                      const leftY = (perspectiveQuad.tl.y + (perspectiveQuad.bl.y - perspectiveQuad.tl.y) * t) * 100;
                      const rightX = (perspectiveQuad.tr.x + (perspectiveQuad.br.x - perspectiveQuad.tr.x) * t) * 100;
                      const rightY = (perspectiveQuad.tr.y + (perspectiveQuad.br.y - perspectiveQuad.tr.y) * t) * 100;
                      return (
                        <g key={t} opacity="0.55">
                          <line x1={topX} y1={topY} x2={botX} y2={botY} stroke="#ffffff" strokeWidth="0.35" strokeDasharray="1.5 1.5" />
                          <line x1={leftX} y1={leftY} x2={rightX} y2={rightY} stroke="#ffffff" strokeWidth="0.35" strokeDasharray="1.5 1.5" />
                        </g>
                      );
                    })}
                  </svg>
                  {(['tl', 'tr', 'br', 'bl'] as const).map((cornerKey) => {
                    const pt = perspectiveQuad[cornerKey];
                    return (
                      <button
                        key={cornerKey}
                        type="button"
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          const { nx, ny } = getNormalizedCoords(e.clientX, e.clientY);
                          setIsDraggingCanvas(true);
                          dragOrigin.current = {
                            x: nx,
                            y: ny,
                            startX: pt.x,
                            startY: pt.y,
                            mode: 'drag-persp-corner',
                            perspCorner: cornerKey,
                            moved: true,
                          };
                        }}
                        title={`Drag ${cornerKey.toUpperCase()} perspective corner`}
                        className="absolute -translate-x-1/2 -translate-y-1/2 w-4 h-4 rounded-full bg-amber-400 border-2 border-zinc-950 shadow-lg pointer-events-auto cursor-move flex items-center justify-center text-[7px] font-bold text-zinc-950"
                        style={{ left: `${pt.x * 100}%`, top: `${pt.y * 100}%` }}
                      />
                    );
                  })}
                </div>
              )}

              {/* Interactive Draft Crop Frame + Rule-of-Thirds + 8 Resize Handles */}
              {draftCrop && activeTool === 'crop' && (
                <div
                  onPointerDown={(e) => startCropAdjust(e, 'move')}
                  className="absolute border-2 border-amber-400 z-20 cursor-move"
                  style={{
                    left: `${draftCrop.x * 100}%`,
                    top: `${draftCrop.y * 100}%`,
                    width: `${draftCrop.width * 100}%`,
                    height: `${draftCrop.height * 100}%`,
                    boxShadow: '0 0 0 9999px rgba(0, 0, 0, 0.45)',
                  }}
                >
                  {/* Rule-of-Thirds Grid */}
                  <div className="absolute inset-0 pointer-events-none">
                    <div className="absolute left-1/3 top-0 bottom-0 w-px bg-white/35" />
                    <div className="absolute left-2/3 top-0 bottom-0 w-px bg-white/35" />
                    <div className="absolute top-1/3 left-0 right-0 h-px bg-white/35" />
                    <div className="absolute top-2/3 left-0 right-0 h-px bg-white/35" />
                  </div>

                  {/* 8 Resize Handles */}
                  {(['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'] as CropHandleKind[]).map((handle) => {
                    const posClass =
                      handle === 'nw'
                        ? '-top-1.5 -left-1.5 cursor-nwse-resize'
                        : handle === 'ne'
                          ? '-top-1.5 -right-1.5 cursor-nesw-resize'
                          : handle === 'sw'
                            ? '-bottom-1.5 -left-1.5 cursor-nesw-resize'
                            : handle === 'se'
                              ? '-bottom-1.5 -right-1.5 cursor-nwse-resize'
                              : handle === 'n'
                                ? '-top-1.5 left-1/2 -translate-x-1/2 cursor-ns-resize'
                                : handle === 's'
                                  ? '-bottom-1.5 left-1/2 -translate-x-1/2 cursor-ns-resize'
                                  : handle === 'w'
                                    ? 'top-1/2 -left-1.5 -translate-y-1/2 cursor-ew-resize'
                                    : 'top-1/2 -right-1.5 -translate-y-1/2 cursor-ew-resize';
                    return (
                      <div
                        key={handle}
                        onPointerDown={(e) => startCropAdjust(e, handle)}
                        className={`absolute w-3 h-3 rounded-sm bg-amber-400 border border-zinc-950 shadow pointer-events-auto ${posClass}`}
                      />
                    );
                  })}
                </div>
              )}

              {/* Clone Stamp / Healing Source Marker */}
              {cloneSource && (activeTool === 'clone-stamp' || activeTool === 'healing' || activeTool === 'healing-brush') && (
                <div
                  className="absolute w-4 h-4 -ml-2 -mt-2 rounded-full border-2 border-amber-400 pointer-events-none flex items-center justify-center"
                  style={{ left: `${cloneSource.x * 100}%`, top: `${cloneSource.y * 100}%` }}
                >
                  <span className="w-1 h-1 rounded-full bg-amber-400" />
                </div>
              )}

              {/* Live Display-Scaled Brush Diameter Cursor Ring (zero-rerender DOM positioning) */}
              {isBrushLikeTool && !spacePressed && (
                <div
                  ref={brushCursorRef}
                  className="absolute rounded-full border border-white/85 shadow-[0_0_0_1px_rgba(0,0,0,0.65)] pointer-events-none z-10 -translate-x-1/2 -translate-y-1/2"
                  style={{ display: 'none' }}
                />
              )}

              {/* Eyedropper Magnified 9x9 Loupe HUD */}
              {activeTool === 'eyedropper' && hoverPos && loupeInfo && (
                <div
                  className="absolute z-30 pointer-events-none flex flex-col items-center gap-1"
                  style={{
                    left: `${Math.min(82, hoverPos.nx * 100 + 3)}%`,
                    top: `${Math.max(4, Math.min(72, hoverPos.ny * 100 - 12))}%`,
                  }}
                >
                  <div className="relative w-20 h-20 rounded-full overflow-hidden border-2 border-white shadow-2xl grid grid-cols-9 grid-rows-9 bg-zinc-950">
                    {loupeInfo.grid.map((col, idx) => (
                      <div key={idx} style={{ backgroundColor: col }} />
                    ))}
                    <div className="absolute inset-0 flex items-center justify-center">
                      <div className="w-2.5 h-2.5 border border-amber-400 shadow-[0_0_0_1px_rgba(0,0,0,0.9)]" />
                    </div>
                  </div>
                  <div className="px-2 py-0.5 rounded bg-zinc-900/95 border border-zinc-700 text-[10px] font-mono-nums text-zinc-100 shadow flex items-center gap-1.5 whitespace-nowrap">
                    <span
                      className="w-2.5 h-2.5 rounded-sm border border-white/40"
                      style={{ backgroundColor: loupeInfo.hex }}
                    />
                    <span>{loupeInfo.hex.toUpperCase()}</span>
                    <span className="text-zinc-400">
                      {loupeInfo.rgb[0]},{loupeInfo.rgb[1]},{loupeInfo.rgb[2]}
                    </span>
                  </div>
                  {(() => {
                    const [rr, gg, bb] = loupeInfo.rgb;
                    const cmyk = rgbToCmykSwopV2(rr, gg, bb);
                    const lab = rgbToLab(rr, gg, bb);
                    const tac = Math.round((cmyk.c + cmyk.m + cmyk.y + cmyk.k) * 100);
                    return (
                      <div className="px-2 py-0.5 rounded bg-zinc-950/95 border border-zinc-800 text-[9px] font-mono-nums text-zinc-300 shadow whitespace-nowrap">
                        C{Math.round(cmyk.c * 100)} M{Math.round(cmyk.m * 100)} Y{Math.round(cmyk.y * 100)} K{Math.round(cmyk.k * 100)} ·{' '}
                        <span className={tac > 280 ? 'text-rose-400 font-semibold' : 'text-amber-400'}>
                          TAC {tac}%
                        </span>{' '}
                        · L*{Math.round(lab.l)} a*{Math.round(lab.a)} b*{Math.round(lab.b)}
                      </div>
                    );
                  })()}
                </div>
              )}

              {/* Interactive Layer Bounding Box & 8-Handle + Rotation Free Transform Cage */}
              {(activeTool === 'move' || freeTransformActive) &&
                (() => {
                  const sel = activeDoc.layers.find((l) => l.id === activeDoc.selectedLayerId);
                  if (!sel || sel.locked || !sel.visible || !isOverlayMovableLayer(sel)) return null;
                  if (!freeTransformActive && isFullCanvasBaseLayer(sel)) {
                    return null;
                  }
                  const box = getLayerBoundingBox(sel, activeDoc.width, activeDoc.height);
                  const transformCss = [
                    sel.rotation ? `rotate(${sel.rotation}deg)` : '',
                    sel.skewX || sel.skewY ? `skew(${sel.skewX ?? 0}deg, ${sel.skewY ?? 0}deg)` : '',
                  ]
                    .filter(Boolean)
                    .join(' ');
                  return (
                    <div
                      className={`absolute border-2 ${freeTransformActive ? 'border-cyan-400' : 'border-dashed border-amber-400'} pointer-events-none z-20`}
                      style={{
                        left: `${box.left * 100}%`,
                        top: `${box.top * 100}%`,
                        width: `${box.width * 100}%`,
                        height: `${box.height * 100}%`,
                        transform: transformCss || undefined,
                      }}
                    >
                      {freeTransformActive && (
                        <div
                          onPointerDown={(e) => {
                            e.stopPropagation();
                            const { nx, ny } = getNormalizedCoords(e.clientX, e.clientY);
                            setIsDraggingCanvas(true);
                            dragOrigin.current = {
                              x: nx,
                              y: ny,
                              startX: sel.x ?? 0.5,
                              startY: sel.y ?? 0.5,
                              startRotation: sel.rotation ?? 0,
                              mode: 'rotate-layer',
                              targetId: sel.id,
                              moved: false,
                            };
                          }}
                          title="Drag rotation handle (Shift = 15° snap)"
                          className="absolute -top-6 left-1/2 -translate-x-1/2 w-3.5 h-3.5 rounded-full bg-cyan-400 border border-zinc-950 pointer-events-auto cursor-grab shadow"
                        />
                      )}
                      {(['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'] as CropHandleKind[]).map((handle) => {
                        const posClass =
                          handle === 'nw'
                            ? '-top-1.5 -left-1.5 cursor-nwse-resize'
                            : handle === 'ne'
                              ? '-top-1.5 -right-1.5 cursor-nesw-resize'
                              : handle === 'sw'
                                ? '-bottom-1.5 -left-1.5 cursor-nesw-resize'
                                : handle === 'se'
                                  ? '-bottom-1.5 -right-1.5 cursor-nwse-resize'
                                  : handle === 'n'
                                    ? '-top-1.5 left-1/2 -translate-x-1/2 cursor-ns-resize'
                                    : handle === 's'
                                      ? '-bottom-1.5 left-1/2 -translate-x-1/2 cursor-ns-resize'
                                      : handle === 'w'
                                        ? 'top-1/2 -left-1.5 -translate-y-1/2 cursor-ew-resize'
                                        : 'top-1/2 -right-1.5 -translate-y-1/2 cursor-ew-resize';
                        return (
                          <div
                            key={handle}
                            onPointerDown={(e) => {
                              e.stopPropagation();
                              const { nx, ny } = getNormalizedCoords(e.clientX, e.clientY);
                              setIsDraggingCanvas(true);
                              dragOrigin.current = {
                                x: nx,
                                y: ny,
                                startX: sel.x ?? box.left,
                                startY: sel.y ?? box.top,
                                startW: sel.width ?? box.width,
                                startH: sel.height ?? box.height,
                                startFontSize: sel.fontSize ?? 48,
                                startSkewX: sel.skewX ?? 0,
                                startSkewY: sel.skewY ?? 0,
                                resizeHandle: handle,
                                mode: 'resize-layer',
                                targetId: sel.id,
                                moved: false,
                              };
                            }}
                            title={`Drag ${handle.toUpperCase()} handle (Shift=Aspect, Alt=Center, Ctrl=Skew)`}
                            className={`absolute w-3 h-3 rounded-sm ${freeTransformActive ? 'bg-cyan-400' : 'bg-amber-500'} border border-zinc-950 pointer-events-auto shadow ${posClass}`}
                          />
                        );
                      })}
                    </div>
                  );
                })()}

              {/* On-Canvas Inline Text Editor */}
              {inlineTextEdit && (
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="absolute z-30 -translate-x-1/2 -translate-y-1/2"
                  style={{ left: `${inlineTextEdit.x * 100}%`, top: `${inlineTextEdit.y * 100}%` }}
                >
                  <input
                    autoFocus
                    type="text"
                    value={inlineTextEdit.value}
                    onChange={(e) => setInlineTextEdit({ ...inlineTextEdit, value: e.target.value })}
                    onBlur={() => {
                      updateLayerProps(inlineTextEdit.layerId, { textContent: inlineTextEdit.value }, true);
                      setInlineTextEdit(null);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        updateLayerProps(inlineTextEdit.layerId, { textContent: inlineTextEdit.value }, true);
                        setInlineTextEdit(null);
                      } else if (e.key === 'Escape') {
                        setInlineTextEdit(null);
                      }
                    }}
                    className="px-2.5 py-1 rounded bg-zinc-950/90 text-white border-2 border-amber-500 text-sm shadow-2xl min-w-[180px]"
                  />
                </div>
              )}

              {/* Color Sampler Crosshair Readout Badges */}
              {colorSamplers.map((sp, idx) => (
                <div
                  key={sp.id}
                  data-testid="color-sampler-pin"
                  className="absolute z-20 pointer-events-none -translate-x-1/2 -translate-y-1/2 flex items-center gap-1"
                  style={{ left: `${sp.x * 100}%`, top: `${sp.y * 100}%` }}
                >
                  <span className="w-3.5 h-3.5 rounded-full border border-white bg-zinc-950/80 flex items-center justify-center text-[8px] font-bold text-amber-300 shadow">
                    {idx + 1}
                  </span>
                  <span className="px-1 py-0.5 rounded bg-zinc-950/90 border border-zinc-700 text-[9px] font-mono-nums text-zinc-100 whitespace-nowrap">
                    #{idx + 1} {sp.hex.toUpperCase()}
                  </span>
                </div>
              ))}

              {/* Count Tool Numbered Badges */}
              {countPins.map((cp) => (
                <div
                  key={cp.id}
                  data-testid="count-marker-pin"
                  className="absolute z-20 pointer-events-none -translate-x-1/2 -translate-y-1/2 w-5 h-5 rounded-full bg-emerald-500 border-2 border-zinc-950 text-zinc-950 font-bold text-[10px] flex items-center justify-center shadow"
                  style={{ left: `${cp.x * 100}%`, top: `${cp.y * 100}%` }}
                >
                  {cp.num}
                </div>
              ))}

              {/* Export Slice Boxes & Draft Slice Preview */}
              {canvasSlices.map((sl, idx) => {
                const isSel = selectedSliceId === sl.id;
                return (
                  <div
                    key={sl.id}
                    data-testid="canvas-slice-box"
                    className={`absolute z-20 pointer-events-none border-2 ${
                      isSel ? 'border-amber-400 bg-amber-400/15' : 'border-cyan-400 bg-cyan-400/10'
                    }`}
                    style={{
                      left: `${sl.x * 100}%`,
                      top: `${sl.y * 100}%`,
                      width: `${sl.width * 100}%`,
                      height: `${sl.height * 100}%`,
                    }}
                  >
                    <span className="inline-block px-1 py-0.2 bg-cyan-500 text-zinc-950 text-[9px] font-bold">
                      S{idx + 1}
                    </span>
                  </div>
                );
              })}
              {draftSlice && (
                <div
                  className="absolute z-20 pointer-events-none border-2 border-dashed border-cyan-300 bg-cyan-400/15"
                  style={{
                    left: `${draftSlice.x * 100}%`,
                    top: `${draftSlice.y * 100}%`,
                    width: `${draftSlice.width * 100}%`,
                    height: `${draftSlice.height * 100}%`,
                  }}
                />
              )}

              {/* Multi-Artboard Frames */}
              {(activeDoc.artboards?.length ?? 0) > 0 &&
                activeDoc.artboards!.map((ab) => {
                  const isActiveAb = activeDoc.activeArtboardId === ab.id;
                  const isNorm = ab.width <= 1 && ab.height <= 1;
                  const leftPct = Math.max(0, Math.min(100, isNorm ? ab.x * 100 : (ab.x / Math.max(1, activeDoc.width)) * 100));
                  const topPct = Math.max(0, Math.min(100, isNorm ? ab.y * 100 : (ab.y / Math.max(1, activeDoc.height)) * 100));
                  const wPct = Math.max(2, Math.min(100 - leftPct, isNorm ? ab.width * 100 : (ab.width / Math.max(1, activeDoc.width)) * 100));
                  const hPct = Math.max(2, Math.min(100 - topPct, isNorm ? ab.height * 100 : (ab.height / Math.max(1, activeDoc.height)) * 100));
                  const labelW = isNorm ? Math.round(ab.width * activeDoc.width) : Math.round(ab.width);
                  const labelH = isNorm ? Math.round(ab.height * activeDoc.height) : Math.round(ab.height);
                  return (
                    <div
                      key={ab.id}
                      data-testid="canvas-artboard-frame"
                      className={`absolute z-10 pointer-events-none border ${
                        isActiveAb
                          ? 'border-sky-400 shadow-[inset_0_0_0_1px_rgba(56,189,248,0.35)]'
                          : 'border-dashed border-zinc-400/80'
                      }`}
                      style={{
                        left: `${leftPct}%`,
                        top: `${topPct}%`,
                        width: `${wPct}%`,
                        height: `${hPct}%`,
                      }}
                    >
                      <span
                        className={`inline-block px-1.5 py-0.5 text-[9px] font-semibold tracking-tight ${
                          isActiveAb ? 'bg-sky-500 text-white' : 'bg-zinc-900/80 text-zinc-200'
                        }`}
                      >
                        {ab.name} ({labelW}×{labelH})
                      </span>
                    </div>
                  );
                })}

              {/* Annotation Notes Pins & Inline Editor */}
              {canvasNotes.map((note, idx) => (
                <div
                  key={note.id}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    setEditingNoteId(editingNoteId === note.id ? null : note.id);
                  }}
                  className="absolute z-30 -translate-x-1/2 -translate-y-1/2"
                  style={{ left: `${note.x * 100}%`, top: `${note.y * 100}%` }}
                >
                  <button
                    type="button"
                    data-testid="canvas-note-pin"
                    title={note.text}
                    className="w-5 h-5 rounded bg-amber-400 border border-zinc-950 text-zinc-950 text-[9px] font-bold shadow cursor-pointer"
                  >
                    N{idx + 1}
                  </button>
                  {editingNoteId === note.id && (
                    <div
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={(e) => e.stopPropagation()}
                      className="mt-1 p-1.5 rounded bg-zinc-900 border border-amber-500/70 shadow-xl w-44"
                    >
                      <textarea
                        autoFocus
                        rows={2}
                        value={note.text}
                        onChange={(e) =>
                          setCanvasNotes((prev) =>
                            prev.map((n) => (n.id === note.id ? { ...n, text: e.target.value } : n))
                          )
                        }
                        className="w-full text-[11px] bg-zinc-950 text-zinc-100 border border-zinc-700 rounded p-1 outline-none"
                      />
                      <div className="flex justify-end gap-1 mt-1">
                        <button
                          type="button"
                          onClick={() => {
                            setCanvasNotes((prev) => prev.filter((n) => n.id !== note.id));
                            setEditingNoteId(null);
                          }}
                          className="px-1.5 py-0.5 rounded bg-red-600/80 text-white text-[10px]"
                        >
                          Delete
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingNoteId(null)}
                          className="px-1.5 py-0.5 rounded bg-amber-500 text-zinc-950 font-semibold text-[10px]"
                        >
                          Done
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ))}

              {/* On-Canvas Type Mask Prompt (Horizontal / Vertical Type Mask Tool) */}
              {typeMaskPrompt && (
                <div
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={(e) => e.stopPropagation()}
                  className="absolute z-30 -translate-x-1/2 -translate-y-1/2 bg-zinc-950/95 border-2 border-rose-500 rounded-md p-2 shadow-2xl flex items-center gap-1.5"
                  style={{ left: `${typeMaskPrompt.x * 100}%`, top: `${typeMaskPrompt.y * 100}%` }}
                >
                  <input
                    autoFocus
                    type="text"
                    aria-label="Type Mask Text"
                    value={typeMaskPrompt.value}
                    onChange={(e) => setTypeMaskPrompt({ ...typeMaskPrompt, value: e.target.value })}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        commitTypeMaskSelection(typeMaskPrompt);
                      } else if (e.key === 'Escape') {
                        setTypeMaskPrompt(null);
                      }
                    }}
                    className="px-2 py-1 rounded bg-zinc-900 text-white border border-zinc-700 text-xs w-36 outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => commitTypeMaskSelection(typeMaskPrompt)}
                    className="px-2 py-1 rounded bg-rose-500 text-white text-[10px] font-semibold"
                  >
                    Mask
                  </button>
                  <button
                    type="button"
                    onClick={() => setTypeMaskPrompt(null)}
                    className="px-1.5 py-1 rounded bg-zinc-800 text-zinc-300 text-[10px]"
                  >
                    ×
                  </button>
                </div>
              )}

            {/* Draggable Local Adjustment Mask Handle */}
            {(() => {
              const masks = activeDoc.manualAdjustments.localMasks ?? [];
              const activeMask =
                masks.find((m) => m.id === activeLocalMaskId) ?? (activeLocalMaskId ? masks[0] : null);
              if (!activeMask || !activeMask.enabled) return null;
              return (
                <div
                  className="absolute pointer-events-none z-20"
                  style={{
                    left: `${activeMask.x * 100}%`,
                    top: `${activeMask.y * 100}%`,
                  }}
                >
                  {activeMask.kind === 'radial' && (
                    <div
                      className="border border-dashed border-amber-400/80 rounded-full -translate-x-1/2 -translate-y-1/2"
                      style={{
                        width: `${Math.max(40, activeMask.radiusX * renderSize.w * 2)}px`,
                        height: `${Math.max(40, activeMask.radiusY * renderSize.h * 2)}px`,
                      }}
                    />
                  )}
                  <button
                    type="button"
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      const { nx, ny } = getNormalizedCoords(e.clientX, e.clientY);
                      setIsPreviewDragging(true);
                      setIsDraggingCanvas(true);
                      dragOrigin.current = {
                        x: nx,
                        y: ny,
                        startX: activeMask.x,
                        startY: activeMask.y,
                        mode: 'drag-mask',
                        targetId: activeMask.id,
                        moved: false,
                      };
                    }}
                    title={`Drag to move ${activeMask.name}`}
                    className="absolute top-0 left-0 -translate-x-1/2 -translate-y-1/2 w-5 h-5 rounded-full bg-amber-500/90 border-2 border-zinc-950 shadow-md pointer-events-auto cursor-move flex items-center justify-center"
                  >
                    <span className="w-1.5 h-1.5 rounded-full bg-zinc-950" />
                  </button>
                </div>
              );
            })()}

            {/* Split-Screen Draggable Divider */}
            {comparisonMode === 'split' && !isHoldingOriginal && (
              <div
                onPointerDown={(e) => {
                  e.stopPropagation();
                  setIsDraggingSplit(true);
                }}
                className="absolute top-0 bottom-0 w-0.5 bg-amber-400 cursor-ew-resize z-20"
                style={{ left: `${splitPosition}%` }}
              >
                <div className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-7 h-7 rounded-full bg-amber-500 text-zinc-950 flex items-center justify-center shadow-lg">
                  <SplitSquareHorizontal className="w-3.5 h-3.5" />
                </div>
              </div>
            )}
          </div>
        </div>

          {/* 2-Up Secondary Open Document View */}
          {workspaceArrangement === 'split-vertical' && documents.length > 1 && (() => {
            const secondDoc = documents.find((d) => d.id !== activeDoc.id);
            if (!secondDoc) return null;
            return (
              <div
                onClick={() => setActiveDocId(secondDoc.id)}
                title={`Click to switch active document to ${secondDoc.name}`}
                className="hidden lg:flex flex-col items-center gap-1.5 cursor-pointer opacity-80 hover:opacity-100 transition-opacity"
              >
                <span className="text-[11px] font-medium text-zinc-400 px-2 py-0.5 rounded bg-zinc-900/80 border border-zinc-700">
                  2-Up Reference · {secondDoc.name}
                </span>
                <canvas
                  ref={secondaryDocCanvasRef}
                  className="max-w-[34vw] max-h-[64vh] rounded-sm shadow-2xl alpha-checkerboard border border-zinc-700"
                />
              </div>
            );
          })()}
        </div>
      )}

      {/* Ruler Measure Floating HUD */}
      {rulerMeasure && (activeTool === 'ruler' || Math.hypot(rulerMeasure.x2 - rulerMeasure.x1, rulerMeasure.y2 - rulerMeasure.y1) > 0.005) && (() => {
        const dx = Math.round((rulerMeasure.x2 - rulerMeasure.x1) * activeDoc.width);
        const dy = Math.round((rulerMeasure.y2 - rulerMeasure.y1) * activeDoc.height);
        const len = Math.round(Math.hypot(dx, dy));
        const angle = Math.round((Math.atan2(dy, dx) * 180) / Math.PI);
        const unit = activeDoc.displayUnit ?? 'px';
        const dpi = activeDoc.dpi ?? DEFAULT_DOCUMENT_DPI;
        return (
          <div className="absolute bottom-3 left-3 z-30 flex items-center gap-2 px-3 py-1 rounded-md bg-zinc-900/90 text-xs text-sky-300 border border-sky-500/40 font-mono-nums shadow-lg">
            <span>ΔX {dx}px</span>
            <span>ΔY {dy}px</span>
            <span className="text-white font-semibold">
              L {len}px{unit !== 'px' ? ` (${formatUnitValue(len, unit, dpi)})` : ''}
            </span>
            <span>{angle}°</span>
            {len >= 4 && (
              <button
                type="button"
                onClick={() => window.dispatchEvent(new CustomEvent('photomaster-straighten-from-ruler'))}
                className="px-1.5 py-0.5 rounded bg-sky-500 hover:bg-sky-400 text-zinc-950 font-sans font-semibold text-[11px]"
              >
                Straighten
              </button>
            )}
            <button
              type="button"
              onClick={() => setRulerMeasure(null)}
              title="Clear Ruler (Esc)"
              className="text-zinc-400 hover:text-white ml-1"
            >
              ×
            </button>
          </div>
        );
      })()}

      {/* 20K Tiled Pyramid LOD Indicator */}
      {tileHudInfo && (
        <div
          data-testid="tiled-pyramid-badge"
          className="absolute bottom-3 left-1/2 -translate-x-1/2 z-20 px-2.5 py-0.5 rounded bg-zinc-900/85 border border-zinc-700 text-[10px] font-mono-nums text-cyan-300 pointer-events-none"
        >
          {tileHudInfo.label} · {tileHudInfo.visible}/{tileHudInfo.total} tiles
        </div>
      )}

      {/* Live CAD Numeric Dimension Entry HUD */}
      {(activeTool === 'shape' || activeTool === 'ruler' || activeTool === 'pen') && (() => {
        const unit = activeDoc.displayUnit ?? 'px';
        const dpi = activeDoc.dpi ?? DEFAULT_DOCUMENT_DPI;
        const unitToPxFactor =
          unit === 'in'
            ? dpi
            : unit === 'pt'
              ? dpi / 72
              : unit === 'mm'
                ? dpi / 25.4
                : unit === 'cm'
                  ? dpi / 2.54
                  : 1;

        const commitCadDimensions = () => {
          const wVal = Math.max(1, parseFloat(cadDimWidth) || 0);
          const hVal = Math.max(1, parseFloat(cadDimHeight) || 0);
          const angDeg = parseFloat(cadDimAngle) || 0;
          const wPx = wVal * unitToPxFactor;
          const hPx = hVal * unitToPxFactor;
          const nw = Math.max(0.01, Math.min(1, wPx / Math.max(1, activeDoc.width)));
          const nh = Math.max(0.01, Math.min(1, hPx / Math.max(1, activeDoc.height)));
          const rad = (angDeg * Math.PI) / 180;

          if (activeTool === 'ruler') {
            const ox = rulerMeasure?.x1 ?? 0.25;
            const oy = rulerMeasure?.y1 ?? 0.5;
            const ex = Math.max(0, Math.min(1, ox + (Math.cos(rad) * wPx) / Math.max(1, activeDoc.width)));
            const ey = Math.max(0, Math.min(1, oy + (Math.sin(rad) * wPx) / Math.max(1, activeDoc.height)));
            setRulerMeasure({ x1: ox, y1: oy, x2: ex, y2: ey });
            showToast(`Measured ${wVal} ${unit} @ ${angDeg}°`);
          } else if (activeTool === 'pen') {
            const base = penAnchors[penAnchors.length - 1] ?? { x: 0.25, y: 0.5 };
            const nxEnd = Math.max(0, Math.min(1, base.x + (Math.cos(rad) * wPx) / Math.max(1, activeDoc.width)));
            const nyEnd = Math.max(0, Math.min(1, base.y + (Math.sin(rad) * wPx) / Math.max(1, activeDoc.height)));
            const nextPts = penAnchors.length === 0 ? [base, { x: nxEnd, y: nyEnd }] : [...penAnchors, { x: nxEnd, y: nyEnd }];
            setPenAnchors(nextPts);
            showToast(`Added pen node at ${wVal} ${unit} ∠ ${angDeg}°`);
          } else {
            if (shapeKindChoice === 'line') {
              const dx = (Math.cos(rad) * wPx) / Math.max(1, activeDoc.width);
              const dy = (Math.sin(rad) * wPx) / Math.max(1, activeDoc.height);
              const sx = Math.max(0.05, Math.min(0.85, hoverPos?.nx ?? 0.25));
              const sy = Math.max(0.05, Math.min(0.85, hoverPos?.ny ?? 0.5));
              addLayer('shape', {
                name: `CAD Line (${wVal}${unit})`,
                shapeKind: 'line',
                fillColor: brushColor,
                strokeColor: '#ffffff',
                strokeWidth: Math.max(2, Math.round(brushSize * 0.25)),
                x: sx,
                y: sy,
                width: dx,
                height: dy,
              });
            } else {
              const sx = Math.max(0.02, Math.min(0.95 - nw, (hoverPos?.nx ?? 0.5) - nw / 2));
              const sy = Math.max(0.02, Math.min(0.95 - nh, (hoverPos?.ny ?? 0.5) - nh / 2));
              addLayer('shape', {
                name: `CAD ${shapeKindChoice} (${wVal}×${hVal}${unit})`,
                shapeKind: shapeKindChoice,
                fillColor: brushColor,
                strokeColor: '#ffffff',
                strokeWidth: 2,
                rotation: angDeg,
                x: sx,
                y: sy,
                width: nw,
                height: shapeKindChoice === 'circle' ? nw : nh,
              });
            }
            showToast(`Placed exact CAD ${shapeKindChoice} (${wVal}×${hVal} ${unit})`);
          }
        };

        return (
          <form
            data-testid="cad-dimension-hud"
            onSubmit={(e) => {
              e.preventDefault();
              commitCadDimensions();
            }}
            className="absolute bottom-3 right-3 z-30 flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-zinc-900/95 border border-cyan-500/40 text-[11px] text-zinc-100 shadow-xl font-mono-nums"
          >
            <span className="text-cyan-400 font-sans font-semibold uppercase tracking-wide text-[10px]">
              CAD ({unit})
            </span>
            <label className="flex items-center gap-1">
              <span className="text-zinc-400">{shapeKindChoice === 'line' || activeTool !== 'shape' ? 'L' : 'W'}</span>
              <input
                type="number"
                step="any"
                aria-label="CAD Width or Length"
                value={cadDimWidth}
                onChange={(e) => setCadDimWidth(e.target.value)}
                className="w-16 px-1.5 py-0.5 rounded bg-zinc-800 border border-zinc-700 text-zinc-100 text-[11px]"
              />
            </label>
            {activeTool === 'shape' && shapeKindChoice !== 'line' && (
              <label className="flex items-center gap-1">
                <span className="text-zinc-400">H</span>
                <input
                  type="number"
                  step="any"
                  aria-label="CAD Height"
                  value={cadDimHeight}
                  onChange={(e) => setCadDimHeight(e.target.value)}
                  className="w-16 px-1.5 py-0.5 rounded bg-zinc-800 border border-zinc-700 text-zinc-100 text-[11px]"
                />
              </label>
            )}
            <label className="flex items-center gap-1">
              <span className="text-zinc-400">∠</span>
              <input
                type="number"
                step="any"
                aria-label="CAD Angle"
                value={cadDimAngle}
                onChange={(e) => setCadDimAngle(e.target.value)}
                className="w-14 px-1.5 py-0.5 rounded bg-zinc-800 border border-zinc-700 text-zinc-100 text-[11px]"
              />
              <span className="text-zinc-500">°</span>
            </label>
            <button
              type="submit"
              className="px-2 py-0.5 rounded bg-cyan-500 hover:bg-cyan-400 text-zinc-950 font-sans font-semibold text-[10px]"
            >
              Apply
            </button>
          </form>
        );
      })()}

      {/* Active Layer Mask Painting Indicator Bar */}
      {isPaintingMask && (
        <div className="absolute top-3 left-1/2 -translate-x-1/2 z-30 flex items-center gap-2 px-3 py-1.5 rounded-lg bg-zinc-900/95 border border-amber-500/60 text-xs text-zinc-100 shadow-xl">
          <Paintbrush className="w-3.5 h-3.5 text-amber-400" />
          <span className="font-medium whitespace-nowrap">Painting Mask:</span>
          <button
            type="button"
            onClick={() => setMaskPaintMode('reveal')}
            className={`px-2 py-0.5 rounded text-[11px] font-medium ${
              maskPaintMode === 'reveal' ? 'bg-white text-zinc-950 font-semibold' : 'bg-zinc-800 text-zinc-300'
            }`}
          >
            Reveal
          </button>
          <button
            type="button"
            onClick={() => setMaskPaintMode('hide')}
            className={`px-2 py-0.5 rounded text-[11px] font-medium ${
              maskPaintMode === 'hide' ? 'bg-zinc-950 border border-zinc-600 text-white font-semibold' : 'bg-zinc-800 text-zinc-300'
            }`}
          >
            Hide
          </button>
          <button
            type="button"
            onClick={() => setIsPaintingMask(false)}
            className="px-2 py-0.5 rounded bg-amber-500 text-zinc-950 font-semibold hover:bg-amber-400"
          >
            Done
          </button>
        </div>
      )}

      {/* Floating Crop, Transform, Straighten & Perspective Keystone Bar */}
      {(activeTool === 'crop' || activeTool === 'perspective-crop') && (() => {
        const tr = { ...DEFAULT_TRANSFORM, ...(activeDoc.transform ?? {}) };
        const hasTransformChanges =
          tr.rotation90 !== 0 ||
          tr.flipH ||
          tr.flipV ||
          Math.abs(tr.straighten) > 0.1 ||
          Math.abs(tr.perspectiveV) > 0.1 ||
          Math.abs(tr.perspectiveH) > 0.1 ||
          Boolean(tr.perspectiveQuad);
        return (
          <div className="absolute top-3 left-1/2 -translate-x-1/2 z-30 max-w-[95%] flex flex-col items-center gap-1.5">
            <div className="flex items-center flex-wrap gap-1.5 px-3 py-1.5 rounded-lg bg-zinc-900/95 border border-zinc-700 text-xs text-zinc-100 shadow-xl">
              <span className="text-zinc-300 whitespace-nowrap mr-1">
                {autoCropSubject
                  ? `Subject: ${autoCropSubject}`
                  : activeTool === 'perspective-crop'
                    ? 'Perspective Crop'
                    : 'Crop & Transform'}
              </span>
              <button
                type="button"
                onClick={() =>
                  updateTransform(
                    { rotation90: (((tr.rotation90 + 270) % 360) as 0 | 90 | 180 | 270) },
                    'Rotate -90°'
                  )
                }
                title="Rotate 90° Counter-Clockwise"
                className="p-1.5 rounded bg-zinc-800 hover:bg-zinc-700 text-zinc-200"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() =>
                  updateTransform(
                    { rotation90: (((tr.rotation90 + 90) % 360) as 0 | 90 | 180 | 270) },
                    'Rotate +90°'
                  )
                }
                title="Rotate 90° Clockwise"
                className="p-1.5 rounded bg-zinc-800 hover:bg-zinc-700 text-zinc-200"
              >
                <RotateCw className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => updateTransform({ flipH: !tr.flipH }, 'Flip Horizontal')}
                title="Flip Horizontal"
                className={`p-1.5 rounded ${
                  tr.flipH ? 'bg-amber-500 text-zinc-950' : 'bg-zinc-800 hover:bg-zinc-700 text-zinc-200'
                }`}
              >
                <FlipHorizontal className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => updateTransform({ flipV: !tr.flipV }, 'Flip Vertical')}
                title="Flip Vertical"
                className={`p-1.5 rounded ${
                  tr.flipV ? 'bg-amber-500 text-zinc-950' : 'bg-zinc-800 hover:bg-zinc-700 text-zinc-200'
                }`}
              >
                <FlipVertical className="w-3.5 h-3.5" />
              </button>

              <label className="flex items-center gap-1.5 text-[11px] bg-zinc-800/80 px-2 py-1 rounded">
                <span className="text-zinc-400">Straighten</span>
                <input
                  type="range"
                  aria-label="Straighten"
                  min={-45}
                  max={45}
                  value={tr.straighten}
                  onPointerDown={() => setIsPreviewDragging(true)}
                  onChange={(e) => updateTransform({ straighten: Number(e.target.value) })}
                  onPointerUp={() => {
                    setIsPreviewDragging(false);
                    updateTransform({}, 'Adjust Horizon Straighten');
                  }}
                  className="w-20 studio-slider"
                />
                <span className="font-mono-nums w-8 text-right">{tr.straighten}°</span>
              </label>

              <label className="flex items-center gap-1.5 text-[11px] bg-zinc-800/80 px-2 py-1 rounded">
                <span className="text-zinc-400">Tilt V</span>
                <input
                  type="range"
                  aria-label="Vertical Keystone"
                  min={-30}
                  max={30}
                  value={tr.perspectiveV}
                  onPointerDown={() => setIsPreviewDragging(true)}
                  onChange={(e) => updateTransform({ perspectiveV: Number(e.target.value) })}
                  onPointerUp={() => {
                    setIsPreviewDragging(false);
                    updateTransform({}, 'Adjust Vertical Keystone');
                  }}
                  className="w-16 studio-slider"
                />
              </label>

              <label className="flex items-center gap-1.5 text-[11px] bg-zinc-800/80 px-2 py-1 rounded">
                <span className="text-zinc-400">Tilt H</span>
                <input
                  type="range"
                  aria-label="Horizontal Keystone"
                  min={-30}
                  max={30}
                  value={tr.perspectiveH}
                  onPointerDown={() => setIsPreviewDragging(true)}
                  onChange={(e) => updateTransform({ perspectiveH: Number(e.target.value) })}
                  onPointerUp={() => {
                    setIsPreviewDragging(false);
                    updateTransform({}, 'Adjust Horizontal Keystone');
                  }}
                  className="w-16 studio-slider"
                />
              </label>

              {activeTool === 'perspective-crop' && perspectiveQuad && (
                <button
                  type="button"
                  onClick={() => {
                    updateTransform({ perspectiveQuad }, 'Perspective Crop Rectify');
                    showToast('Applied 4-corner perspective rectification');
                  }}
                  className="flex items-center gap-1 px-2.5 py-1 rounded bg-amber-500 text-zinc-950 font-medium hover:bg-amber-400 whitespace-nowrap"
                >
                  <Check className="w-3.5 h-3.5" /> Apply Perspective
                </button>
              )}

              <button
                type="button"
                onClick={() => runAutoCropAnalysis()}
                className="flex items-center gap-1 px-2.5 py-1 rounded bg-amber-500/20 hover:bg-amber-500/30 text-amber-400 font-medium whitespace-nowrap"
              >
                <Sparkles className="w-3.5 h-3.5" /> Suggest Crops
              </button>
              {draftCrop && (
                <button
                  type="button"
                  onClick={() => {
                    applyCropRect(clampCropRect(draftCrop));
                    setDraftCrop(null);
                  }}
                  className="flex items-center gap-1 px-2.5 py-1 rounded bg-amber-500 text-zinc-950 font-medium hover:bg-amber-400 whitespace-nowrap"
                >
                  <Check className="w-3.5 h-3.5" /> Apply Crop
                </button>
              )}
              {(activeDoc.crop || hasTransformChanges) && (
                <button
                  type="button"
                  onClick={() => {
                    applyCropRect(null);
                    updateTransform({ ...DEFAULT_TRANSFORM, perspectiveQuad: null }, 'Reset Crop & Transform');
                    setDraftCrop(null);
                    if (activeTool === 'perspective-crop') {
                      setPerspectiveQuad({ ...DEFAULT_PERSP_QUAD });
                    }
                  }}
                  className="flex items-center gap-1 px-2 py-1 rounded bg-zinc-800 text-zinc-200 hover:bg-zinc-700 whitespace-nowrap"
                >
                  <RotateCcw className="w-3.5 h-3.5" /> Reset
                </button>
              )}
            </div>

            {autoCropSuggestions.length > 0 && (
              <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-zinc-900/95 border border-zinc-700/90 shadow-xl overflow-x-auto max-w-full">
                {autoCropSuggestions.slice(0, 4).map((sug) => (
                  <button
                    key={sug.id}
                    type="button"
                    onClick={() => {
                      applyAutoCropSuggestion(sug);
                      setDraftCrop(null);
                    }}
                    title={sug.reason}
                    className="px-2.5 py-1 rounded bg-zinc-800 hover:bg-amber-500 hover:text-zinc-950 text-[11px] text-zinc-200 transition-colors whitespace-nowrap flex items-center gap-1.5"
                  >
                    <span className="font-semibold">{sug.aspectRatio}</span>
                    <span className="opacity-75">{sug.platformHint}</span>
                    <span className="font-mono-nums text-[10px] opacity-70">{sug.confidence}%</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        );
      })()}

      {/* Contextual Selection Action Bar (Mask-Aware for Rect, Lasso, and Magic Wand) */}
      {selection && !isDrawing && (
        <div className="absolute top-3 left-1/2 -translate-x-1/2 z-30 flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-zinc-900/95 border border-zinc-700 text-xs text-zinc-100 shadow-xl max-w-[95vw] overflow-x-auto">
          <button
            type="button"
            onClick={() => void copySelectionToClipboard(false)}
            title="Copy Selection (Ctrl+C)"
            className="flex items-center gap-1 px-2 py-1 rounded bg-zinc-800 hover:bg-zinc-700 whitespace-nowrap"
          >
            <Copy className="w-3.5 h-3.5" /> Copy
          </button>
          <button
            type="button"
            onClick={() => void cutSelectionToClipboard()}
            title="Cut Selection (Ctrl+X)"
            className="flex items-center gap-1 px-2 py-1 rounded bg-zinc-800 hover:bg-zinc-700 whitespace-nowrap"
          >
            <Scissors className="w-3.5 h-3.5" /> Cut
          </button>
          {clipboard && (
            <button
              type="button"
              onClick={() => void pasteClipboard({ inPlace: false })}
              title="Paste as New Layer (Ctrl+V)"
              className="flex items-center gap-1 px-2 py-1 rounded bg-zinc-800 hover:bg-zinc-700 whitespace-nowrap"
            >
              <ClipboardPaste className="w-3.5 h-3.5" /> Paste
            </button>
          )}
          <button
            type="button"
            onClick={() => void copySelectionToLayer()}
            title="Layer via Copy (Ctrl+J)"
            className="flex items-center gap-1 px-2 py-1 rounded bg-zinc-800 hover:bg-zinc-700 whitespace-nowrap"
          >
            <Layers className="w-3.5 h-3.5" /> To Layer
          </button>
          <button
            type="button"
            onClick={() => performObjectRemoval()}
            className="flex items-center gap-1 px-2 py-1 rounded bg-amber-500 text-zinc-950 font-medium hover:bg-amber-400 whitespace-nowrap"
          >
            <Eraser className="w-3.5 h-3.5" /> AI Remove
          </button>
          <button
            type="button"
            onClick={() => {
              void fillSelectionArea(brushColor);
              setSelection(null);
            }}
            title="Fill with Foreground Color (Alt+Backspace)"
            className="flex items-center gap-1 px-2 py-1 rounded bg-zinc-800 hover:bg-zinc-700 whitespace-nowrap"
          >
            <PaintBucket className="w-3.5 h-3.5" /> Fill
          </button>
          <button
            type="button"
            onClick={handleClearSelectionArea}
            title="Clear Selected Pixels (Del)"
            className="flex items-center gap-1 px-2 py-1 rounded bg-zinc-800 hover:bg-zinc-700 whitespace-nowrap"
          >
            <Trash2 className="w-3.5 h-3.5" /> Clear
          </button>
          <button
            type="button"
            onClick={() => {
              applyCropRect({
                x: selection.x,
                y: selection.y,
                width: selection.width,
                height: selection.height,
              });
              setSelection(null);
            }}
            className="flex items-center gap-1 px-2 py-1 rounded bg-zinc-800 hover:bg-zinc-700 whitespace-nowrap"
          >
            <Crop className="w-3.5 h-3.5" /> Crop
          </button>
          <button
            type="button"
            onClick={() => setSelectAndMaskModalOpen(true)}
            className="flex items-center gap-1 px-2 py-1 rounded bg-zinc-800 hover:bg-zinc-700 whitespace-nowrap"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" /> Select & Mask
          </button>
          <button
            type="button"
            onClick={() => setSelection(null)}
            className="p-1 rounded hover:bg-zinc-800 text-zinc-400 hover:text-zinc-100"
            title="Deselect (Ctrl+D / Esc)"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Right-Click Canvas Selection & Clipboard Context Menu */}
      {contextMenu && activeDoc && (() => {
        const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
        const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
        const menuW = 248;
        const menuH = selection ? 520 : 320;
        const left = Math.max(8, Math.min(contextMenu.x, vw - menuW - 8));
        const top = Math.max(8, Math.min(contextMenu.y, vh - menuH - 8));
        const activeLayerObj = activeDoc.layers.find((l) => l.id === activeDoc.selectedLayerId);
        const closeMenu = () => setContextMenu(null);

        type CtxMenuItem =
          | { kind: 'divider'; key: string }
          | {
              kind: 'action';
              key: string;
              label: string;
              shortcut?: string;
              disabled?: boolean;
              danger?: boolean;
              onSelect: () => void;
            };

        const menuItems: CtxMenuItem[] = selection
          ? [
              { kind: 'action', key: 'deselect', label: 'Deselect', shortcut: 'Ctrl+D', onSelect: () => setSelection(null) },
              { kind: 'action', key: 'inverse', label: 'Select Inverse', shortcut: 'Ctrl+Shift+I', onSelect: () => invertActiveSelection() },
              { kind: 'action', key: 'select-all', label: 'Select All', shortcut: 'Ctrl+A', onSelect: () => setSelection({ x: 0, y: 0, width: 1, height: 1, shape: 'rect' }) },
              { kind: 'action', key: 'select-mask', label: 'Select & Mask...', shortcut: 'Alt+Ctrl+R', onSelect: () => setSelectAndMaskModalOpen(true) },
              { kind: 'action', key: 'feather', label: `Feather (+4px · now ${selectionFeather}px)`, onSelect: () => setSelectionFeather(Math.min(48, selectionFeather + 4)) },
              { kind: 'action', key: 'expand', label: 'Expand (+8px)', onSelect: () => modifyActiveSelection(8) },
              { kind: 'action', key: 'contract', label: 'Contract (-8px)', onSelect: () => modifyActiveSelection(-8) },
              { kind: 'action', key: 'save-ch', label: 'Save Selection Channel', onSelect: () => saveActiveSelectionChannel() },
              { kind: 'divider', key: 'd1' },
              { kind: 'action', key: 'copy', label: 'Copy', shortcut: 'Ctrl+C', onSelect: () => void copySelectionToClipboard(false) },
              { kind: 'action', key: 'copy-merged', label: 'Copy Merged', shortcut: 'Ctrl+Shift+C', onSelect: () => void copySelectionToClipboard(true) },
              { kind: 'action', key: 'cut', label: 'Cut', shortcut: 'Ctrl+X', onSelect: () => void cutSelectionToClipboard() },
              { kind: 'action', key: 'paste', label: 'Paste', shortcut: 'Ctrl+V', disabled: !clipboard, onSelect: () => void pasteClipboard({ inPlace: false }) },
              { kind: 'action', key: 'paste-in-place', label: 'Paste in Place', shortcut: 'Ctrl+Shift+V', disabled: !clipboard, onSelect: () => void pasteClipboard({ inPlace: true }) },
              { kind: 'action', key: 'paste-into', label: 'Paste Into Selection', disabled: !clipboard, onSelect: () => void pasteClipboard({ intoSelection: true }) },
              { kind: 'divider', key: 'd2' },
              { kind: 'action', key: 'layer-copy', label: 'Layer via Copy', shortcut: 'Ctrl+J', onSelect: () => void copySelectionToLayer() },
              { kind: 'action', key: 'layer-cut', label: 'Layer via Cut', shortcut: 'Ctrl+Shift+J', onSelect: () => void cutSelectionToLayer() },
              { kind: 'action', key: 'free-transform', label: 'Free Transform', shortcut: 'Ctrl+T', onSelect: () => setFreeTransformActive(!freeTransformActive) },
              { kind: 'divider', key: 'd3' },
              { kind: 'action', key: 'fill-fg', label: 'Fill with Foreground', shortcut: 'Alt+Bksp', onSelect: () => void fillSelectionArea(brushColor) },
              { kind: 'action', key: 'fill-bg', label: 'Fill with Background', shortcut: 'Ctrl+Bksp', onSelect: () => void fillSelectionArea(backgroundColor) },
              { kind: 'action', key: 'stroke-sel', label: 'Stroke Selection', onSelect: () => void strokeSelectionBorder() },
              { kind: 'action', key: 'clear-px', label: 'Clear Selected Pixels', shortcut: 'Del', danger: true, onSelect: () => handleClearSelectionArea() },
              {
                kind: 'action',
                key: 'crop-sel',
                label: 'Crop to Selection',
                onSelect: () => {
                  applyCropRect({
                    x: selection.x,
                    y: selection.y,
                    width: selection.width,
                    height: selection.height,
                  });
                  setSelection(null);
                },
              },
              { kind: 'action', key: 'ai-remove', label: 'AI Remove Object', onSelect: () => performObjectRemoval() },
            ]
          : [
              { kind: 'action', key: 'select-all', label: 'Select All Canvas', shortcut: 'Ctrl+A', onSelect: () => setSelection({ x: 0, y: 0, width: 1, height: 1, shape: 'rect' }) },
              { kind: 'divider', key: 'd0' },
              { kind: 'action', key: 'copy', label: 'Copy Layer', shortcut: 'Ctrl+C', onSelect: () => void copySelectionToClipboard(false) },
              { kind: 'action', key: 'copy-merged', label: 'Copy Merged', shortcut: 'Ctrl+Shift+C', onSelect: () => void copySelectionToClipboard(true) },
              { kind: 'action', key: 'cut', label: 'Cut Layer', shortcut: 'Ctrl+X', onSelect: () => void cutSelectionToClipboard() },
              { kind: 'action', key: 'paste', label: 'Paste Layer', shortcut: 'Ctrl+V', disabled: !clipboard, onSelect: () => void pasteClipboard({ inPlace: false }) },
              { kind: 'action', key: 'paste-in-place', label: 'Paste in Place', shortcut: 'Ctrl+Shift+V', disabled: !clipboard, onSelect: () => void pasteClipboard({ inPlace: true }) },
              { kind: 'divider', key: 'd1' },
              { kind: 'action', key: 'layer-copy', label: 'Duplicate Visible Layer', shortcut: 'Ctrl+J', onSelect: () => void copySelectionToLayer() },
              { kind: 'action', key: 'free-transform', label: 'Free Transform Layer', shortcut: 'Ctrl+T', onSelect: () => setFreeTransformActive(!freeTransformActive) },
              { kind: 'action', key: 'fill-fg', label: 'Fill Canvas (Foreground)', shortcut: 'Alt+Bksp', onSelect: () => void fillSelectionArea(brushColor) },
              { kind: 'divider', key: 'd2' },
              { kind: 'action', key: 'fit-100', label: 'Actual Pixels (100%)', shortcut: 'Ctrl+0', onSelect: () => { setZoom(1); setPan({ x: 0, y: 0 }); } },
              { kind: 'action', key: 'toggle-rulers', label: showRulers ? 'Hide Rulers' : 'Show Rulers', shortcut: 'Ctrl+R', onSelect: () => setShowRulers(!showRulers) },
            ];

        return (
          <div
            role="menu"
            aria-label="Canvas Context Menu"
            data-testid="canvas-context-menu"
            style={{ left, top, width: menuW }}
            onPointerDown={(e) => e.stopPropagation()}
            onContextMenu={(e) => e.preventDefault()}
            className="fixed z-50 rounded-lg bg-[#232327]/95 backdrop-blur-md border border-zinc-700/90 shadow-2xl py-1 text-[11px] text-zinc-100 max-h-[82vh] overflow-y-auto"
          >
            <div className="px-3 py-1 border-b border-zinc-700/70 flex items-center justify-between text-[10px] text-zinc-400">
              <span className="truncate font-semibold text-zinc-200">
                {selection ? `Selection (${selection.shape})` : 'Canvas & Layer'}
              </span>
              <span className="truncate max-w-[110px] ml-2">
                {activeLayerObj?.name ?? 'Layer'}
              </span>
            </div>
            {menuItems.map((item) => {
              if (item.kind === 'divider') {
                return <div key={item.key} className="my-1 border-t border-zinc-700/60" />;
              }
              return (
                <button
                  key={item.key}
                  type="button"
                  role="menuitem"
                  disabled={item.disabled}
                  onClick={() => {
                    if (item.disabled) return;
                    item.onSelect();
                    closeMenu();
                  }}
                  className={`w-full px-3 py-1.5 flex items-center justify-between gap-2 text-left transition-colors ${
                    item.disabled
                      ? 'opacity-40 cursor-not-allowed'
                      : item.danger
                        ? 'hover:bg-rose-600/80 text-rose-200 hover:text-white'
                        : 'hover:bg-sky-600 hover:text-white'
                  }`}
                >
                  <span className="truncate">{item.label}</span>
                  {item.shortcut && (
                    <span className="text-[10px] opacity-65 font-mono-nums shrink-0">
                      {item.shortcut}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        );
      })()}

      {/* Press-and-Hold Original Button (Always accessible on canvas corner) */}
      <button
        onPointerDown={() => setIsHoldingOriginal(true)}
        onPointerUp={() => setIsHoldingOriginal(false)}
        onPointerLeave={() => setIsHoldingOriginal(false)}
        className="absolute bottom-3 right-3 z-20 px-3 py-1.5 rounded-md text-xs font-medium bg-zinc-900/85 hover:bg-zinc-800 text-zinc-100 border border-zinc-700/80 backdrop-blur-sm transition-colors whitespace-nowrap"
      >
        {isHoldingOriginal ? 'Viewing Original' : 'Hold for Original'}
      </button>
    </div>
  );
};
