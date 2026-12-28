import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useEditor } from '../state/EditorContext';
import { renderDocumentToCanvas } from '../layers/compositor';
import { buildOnionSkinLayers, evaluateLayersAtFrame } from '../services/animationEngine';
import {
  applyAntiAliasedFloodFillRgba,
  computeFloodFillRegion,
  isPointInSelection,
  isSelectionTool,
  mapDisplayNormToDocNorm,
  renderGradientOnContext,
  renderPatternTileCanvas,
  sampleCanvasPixelColor,
  translateSelectionRect,
} from '../services/pixelTools';
import {
  applyRedEyeCorrectionRgba,
  computeNormalizedFloodSelection,
  DIRECT_VERTEX_TOOL_IDS,
  getUniversalToolCursorStyle,
  isStrokePaintTool,
  shouldShowBrushCursorRing,
  VECTOR_PATH_TOOL_IDS,
} from '../workspace/universalToolSystem';
import { toCanvas2dBlendMode } from '../services/blendEngine';
import { extractCoalescedStylusSamples } from '../services/stylusHardware';
import { convertShapeLayerToVertices } from '../services/vertexGeometry';
import { computeSmartSnap, SmartGuideLine } from '../services/smartGuides';
import { applySmartObjectBoxSelect } from '../services/generativeOffline';
import { buildSliceHtmlManifest } from '../services/devAssetPipeline';
import { triggerBlobDownload } from '../export/exporter';
import { planVisibleTiles } from '../layers/tiledPyramid';
import { VertexPathEditor } from './canvas/VertexPathEditor';
import { CanvasMetrics, CanvasRulers } from './canvas/CanvasRulers';
import { CanvasInteractionHud } from './canvas/CanvasInteractionHud';
import { FreeTransformOverlay } from './canvas/FreeTransformOverlay';
import { deriveInteractionHudState } from './canvas/canvasHudHelpers';
import { hexToRgbTuple, shiftHexHue } from './canvas/canvasColorUtils';
import { sharedCanvasRenderScheduler } from '../layers/renderScheduler';
import { recordRasterLayerDelta } from '../layers/rasterHistoryHelper';
import { NewGuideModal } from './canvas/NewGuideModal';
import {
  constrainRulerAngle,
  formatRulerCoord,
  RULER_UNIT_CYCLE,
  RulerOrigin,
  snapNormToRulerTick,
} from '../services/rulerEngine';
import { DocumentUnit, LayerItem, PerspectiveQuad, SelectionRect } from '../types/editor';
import {
  ChevronLeft,
  ChevronRight,
  Columns2,
  Eye,
  EyeOff,
  Grid3x3,
  Maximize2,
  Minimize2,
  RotateCcw,
  RotateCw,
  Ruler,
  Scan,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';

type CanvasBackdropMode = 'dark' | 'neutral' | 'checker';
const BACKDROP_STORAGE_KEY = 'pm-canvas-backdrop';

export interface CanvasStageProps {
  compact?: boolean;
  isFullScreen?: boolean;
  onToggleFullScreen?: () => void;
}


const UNIT_CYCLE: DocumentUnit[] = RULER_UNIT_CYCLE;

interface CountMarker {
  id: string;
  index: number;
  x: number;
  y: number;
}

interface CanvasNotePin {
  id: string;
  x: number;
  y: number;
  text: string;
}

interface CanvasContextMenuState {
  x: number;
  y: number;
}

export const CanvasStage: React.FC<CanvasStageProps> = ({
  compact = false,
  isFullScreen = false,
  onToggleFullScreen,
}) => {
  const {
    activeDoc,
    activePreset,
    manualAdjustments,
    isPreviewDragging,
    activeTool,
    setActiveTool,
    brushSize,
    brushColor,
    setBrushColor,
    backgroundColor,
    brushOpacity,
    brushHardness,
    brushFlow,
    brushSpacing,
    brushBlendMode,
    brushSymmetryCount,
    brushScatter,
    brushHueJitter,
    brushSizeJitter,
    brushAngleFollowStroke,
    pressureSensitivity,
    clonePickMode,
    setClonePickMode,
    cloneAligned,
    cloneShowOverlay,
    editingShapeLayerId,
    setEditingShapeLayerId,
    selectedVertexIndex,
    setSelectedVertexIndex,
    updateShapeVertices,
    isPaintingMask,
    maskPaintMode,
    toolTolerance,
    wandContiguous,
    gradientType,
    gradientColorMode,
    patternPreset,
    shapeKindChoice,
    quickMaskMode,
    selection,
    setSelection,
    copySelectionToClipboard,
    cutSelectionToClipboard,
    pasteClipboard,
    clearSelectionPixels,
    copySelectionToLayer,
    cutSelectionToLayer,
    fillSelectionArea,
    strokeSelectionBorder,
    setSelectAndMaskModalOpen,
    cropAspectRatio,
    applyCropRect,
    updateTransform,
    freeTransformActive,
    setFreeTransformActive,
    zoom,
    setZoom,
    pan,
    setPan,
    comparisonMode,
    setComparisonMode,
    splitPosition,
    setSplitPosition,
    showRulers,
    setShowRulers,
    showGrid,
    setShowGrid,
    snapModes,
    toggleSnapModeFlag,
    addCanvasGuide,
    updateCanvasGuide,
    removeCanvasGuide,
    clearCanvasGuides,
    setActiveDocumentUnit,
    channelVisibility,
    proofProfile,
    softProofIntent,
    blackPointCompensation,
    showGamutWarning,
    showTacWarning,
    customIccProfile,
    setSampledColor,
    applyPreset,
    addLayer,
    updateLayerProps,
    selectLayer,
    selectArtboard,
    addArtboard,
    eyedropperSampleSize,
    importImagesAsLayers,
    activeAnimationFrame,
    colorSamplerProbes,
    setColorSamplerProbes,
    showToast,
  } = useEditor();

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const beforeCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const strokeOverlayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const brushCursorRef = useRef<HTMLDivElement | null>(null);
  const lastStrokePtRef = useRef<{ x: number; y: number } | null>(null);
  const isDrawingRef = useRef(false);
  const touchPointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchStateRef = useRef<{ initialDistance: number; initialZoom: number } | null>(null);
  const dragModeRef = useRef<
    null | 'pan' | 'rotate-view' | 'paint' | 'move-layer' | 'move-selection' | 'marquee' | 'lasso' | 'gradient' | 'crop' | 'ruler' | 'slice'
  >(null);
  const rotateViewOriginRef = useRef<{
    centerX: number;
    centerY: number;
    startAngleDeg: number;
    baseRotationDeg: number;
  } | null>(null);
  const dragStartRef = useRef<{
    clientX: number;
    clientY: number;
    normX: number;
    normY: number;
    panX: number;
    panY: number;
    layerX: number;
    layerY: number;
    origSelection?: SelectionRect | null;
  }>({ clientX: 0, clientY: 0, normX: 0, normY: 0, panX: 0, panY: 0, layerX: 0, layerY: 0 });

  const [isDragFileOver, setIsDragFileOver] = useState(false);
  const [isHoveringSelection, setIsHoveringSelection] = useState(false);
  const [isMiddlePanning, setIsMiddlePanning] = useState(false);
  const [isAltHeld, setIsAltHeld] = useState(false);
  const [isSpacePanHeld, setIsSpacePanHeld] = useState(false);
  const middlePanOriginRef = useRef<{
    clientX: number;
    clientY: number;
    panX: number;
    panY: number;
  } | null>(null);
  const [cloneSource, setCloneSource] = useState<{ x: number; y: number } | null>(null);
  const [cloneGhostUrl, setCloneGhostUrl] = useState<string | null>(null);
  const [draftLassoPts, setDraftLassoPts] = useState<Array<{ x: number; y: number }>>([]);
  const [draftCropRect, setDraftCropRect] = useState<{ x: number; y: number; w: number; h: number } | null>(
    null
  );
  const [perspQuad, setPerspQuad] = useState<PerspectiveQuad>({
    tl: { x: 0.08, y: 0.08 },
    tr: { x: 0.92, y: 0.08 },
    br: { x: 0.92, y: 0.92 },
    bl: { x: 0.08, y: 0.92 },
  });
  const [renderSize, setRenderSize] = useState<{ w: number; h: number }>({ w: 800, h: 600 });
  const [contextMenu, setContextMenu] = useState<CanvasContextMenuState | null>(null);
  const [countMarkers, setCountMarkers] = useState<CountMarker[]>([]);
  const [notePins, setNotePins] = useState<CanvasNotePin[]>([]);
  const [cadWidthPx, setCadWidthPx] = useState<number>(240);
  const [cadHeightPx, setCadHeightPx] = useState<number>(180);
  const [cadAngleDeg, setCadAngleDeg] = useState<number>(0);
  const [rulerLine, setRulerLine] = useState<{ x0: number; y0: number; x1: number; y1: number } | null>(null);
  const [rulerOrigin, setRulerOrigin] = useState<RulerOrigin>({ x: 0, y: 0 });
  const [viewRotationDeg, setViewRotationDeg] = useState<number>(0);
  const [liveMoveDelta, setLiveMoveDelta] = useState<{ dx: number; dy: number } | null>(null);
  const [isMarqueeDragging, setIsMarqueeDragging] = useState<boolean>(false);
  const [showBrushHud, setShowBrushHud] = useState<boolean>(false);
  const brushHudMountRef = useRef(true);
  const [hudCollapsed, setHudCollapsed] = useState<boolean>(false);
  const [canvasBackdrop, setCanvasBackdrop] = useState<CanvasBackdropMode>(() => {
    try {
      const saved = window.localStorage.getItem(BACKDROP_STORAGE_KEY);
      if (saved === 'dark' || saved === 'neutral' || saved === 'checker') return saved;
    } catch {
      // ignore storage errors
    }
    return 'dark';
  });
  const [guidesLocked, setGuidesLocked] = useState<boolean>(false);
  const [cursorScreen, setCursorScreen] = useState<{ x: number; y: number } | null>(null);
  const [canvasMetrics, setCanvasMetrics] = useState<CanvasMetrics>({
    viewportW: 800,
    viewportH: 600,
    canvasLeft: 100,
    canvasTop: 60,
    canvasWidth: 600,
    canvasHeight: 480,
  });
  const [newGuideModal, setNewGuideModal] = useState<{
    open: boolean;
    axis: 'h' | 'v';
    norm: number;
    editingGuideId: string | null;
  }>({ open: false, axis: 'v', norm: 0.5, editingGuideId: null });
  const [draggingGuide, setDraggingGuide] = useState<{
    id: string;
    axis: 'h' | 'v';
    norm: number;
    outside: boolean;
  } | null>(null);
  const [guideMenu, setGuideMenu] = useState<{
    x: number;
    y: number;
    id: string;
    axis: 'h' | 'v';
    norm: number;
  } | null>(null);
  const [sliceRects, setSliceRects] = useState<Array<{ id: string; x: number; y: number; w: number; h: number }>>([]);

  useEffect(() => {
    const onClearSlices = () => {
      setSliceRects([]);
      setDraftSliceRect(null);
      showToast('Cleared all canvas slices');
    };
    const onExportSlices = () => {
      if (!activeDoc) return;
      if (sliceRects.length === 0) {
        showToast('Draw slices with the Slice Tool first');
        return;
      }
      const entries = sliceRects.map((s, i) => ({
        index: i + 1,
        name: `slice-${String(i + 1).padStart(2, '0')}.png`,
        x: s.x,
        y: s.y,
        w: s.w,
        h: s.h,
      }));
      const canvas = canvasRef.current;
      if (canvas) {
        for (const sl of entries) {
          const sx = Math.round(sl.x * canvas.width);
          const sy = Math.round(sl.y * canvas.height);
          const sw = Math.max(2, Math.round(sl.w * canvas.width));
          const sh = Math.max(2, Math.round(sl.h * canvas.height));
          const out = document.createElement('canvas');
          out.width = sw;
          out.height = sh;
          const octx = out.getContext('2d');
          if (octx) {
            octx.drawImage(canvas, sx, sy, sw, sh, 0, 0, sw, sh);
            out.toBlob((b) => {
              if (b) triggerBlobDownload(b, sl.name);
            }, 'image/png');
          }
        }
      }
      const manifest = buildSliceHtmlManifest(activeDoc, entries);
      triggerBlobDownload(new Blob([manifest.json], { type: 'application/json' }), 'slices-manifest.json');
      triggerBlobDownload(new Blob([manifest.html], { type: 'text/html' }), 'slices-layout.html');
      showToast(`Exported ${entries.length} slice(s) + HTML/JSON manifest`);
    };
    window.addEventListener('photomaster-clear-slices', onClearSlices);
    window.addEventListener('photomaster-export-slices', onExportSlices);
    return () => {
      window.removeEventListener('photomaster-clear-slices', onClearSlices);
      window.removeEventListener('photomaster-export-slices', onExportSlices);
    };
  }, [activeDoc, showToast, sliceRects]);

  // Sync Notes, Counts, Samplers & Ruler with Options Bar and Info/Notes studio panels
  useEffect(() => {
    window.dispatchEvent(new CustomEvent('photomaster-notes-sync', { detail: notePins }));
  }, [notePins]);

  // Reset custom ruler origin & viewport rotation when switching documents
  useEffect(() => {
    setRulerOrigin({ x: 0, y: 0 });
    setViewRotationDeg(0);
  }, [activeDoc?.id]);

  // Persist chosen canvas workspace backdrop
  const cycleBackdrop = useCallback(() => {
    setCanvasBackdrop((prev) => {
      const next: CanvasBackdropMode =
        prev === 'dark' ? 'neutral' : prev === 'neutral' ? 'checker' : 'dark';
      try {
        window.localStorage.setItem(BACKDROP_STORAGE_KEY, next);
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }, []);

  // Smart Fit Screen inside the unobstructed Canvas Workspace ① bounds
  const handleFitToViewport = useCallback(() => {
    const vp = viewportRef.current;
    const cv = canvasRef.current;
    setPan({ x: 0, y: 0 });
    setViewRotationDeg(0);
    if (!vp || !cv || cv.offsetWidth <= 0 || cv.offsetHeight <= 0) {
      setZoom(1);
      return;
    }
    const rulerInset = showRulers && !compact ? 20 : 0;
    const availW = Math.max(120, vp.clientWidth - rulerInset - 40);
    const availH = Math.max(120, vp.clientHeight - rulerInset - 48);
    const scale = Math.min(availW / cv.offsetWidth, availH / cv.offsetHeight);
    setZoom(Math.max(0.1, Math.min(8, Number(scale.toFixed(2)))));
  }, [compact, setPan, setZoom, showRulers]);

  // Measure viewport & rendered canvas bounding box for zoom/pan-synced rulers
  const measureCanvasMetrics = useCallback(() => {
    const vp = viewportRef.current;
    const cv = canvasRef.current;
    if (!vp) return;
    const vpRect = vp.getBoundingClientRect();
    if (!cv) {
      setCanvasMetrics((prev) => {
        const nextViewportW = vpRect.width || prev.viewportW;
        const nextViewportH = vpRect.height || prev.viewportH;
        if (
          Math.abs(prev.viewportW - nextViewportW) < 0.5 &&
          Math.abs(prev.viewportH - nextViewportH) < 0.5
        ) {
          return prev;
        }
        return {
          ...prev,
          viewportW: nextViewportW,
          viewportH: nextViewportH,
        };
      });
      return;
    }
    const cvRect = cv.getBoundingClientRect();
    const nextViewportW = vpRect.width || 800;
    const nextViewportH = vpRect.height || 600;
    const nextCanvasLeft = cvRect.left - vpRect.left;
    const nextCanvasTop = cvRect.top - vpRect.top;
    const nextCanvasWidth = cvRect.width || activeDoc?.width || 600;
    const nextCanvasHeight = cvRect.height || activeDoc?.height || 480;
    setCanvasMetrics((prev) => {
      if (
        Math.abs(prev.viewportW - nextViewportW) < 0.5 &&
        Math.abs(prev.viewportH - nextViewportH) < 0.5 &&
        Math.abs(prev.canvasLeft - nextCanvasLeft) < 0.5 &&
        Math.abs(prev.canvasTop - nextCanvasTop) < 0.5 &&
        Math.abs(prev.canvasWidth - nextCanvasWidth) < 0.5 &&
        Math.abs(prev.canvasHeight - nextCanvasHeight) < 0.5
      ) {
        return prev;
      }
      return {
        viewportW: nextViewportW,
        viewportH: nextViewportH,
        canvasLeft: nextCanvasLeft,
        canvasTop: nextCanvasTop,
        canvasWidth: nextCanvasWidth,
        canvasHeight: nextCanvasHeight,
      };
    });
  }, [activeDoc?.width, activeDoc?.height]);

  useEffect(() => {
    let rafId = 0;
    const scheduleMeasure = () => {
      if (rafId) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = 0;
        measureCanvasMetrics();
      });
    };
    measureCanvasMetrics();
    scheduleMeasure();
    const vp = viewportRef.current;
    const cv = canvasRef.current;
    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(scheduleMeasure);
      if (vp) observer.observe(vp);
      if (cv) observer.observe(cv);
    }
    window.addEventListener('resize', scheduleMeasure);
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      observer?.disconnect();
      window.removeEventListener('resize', scheduleMeasure);
    };
  }, [measureCanvasMetrics, zoom, pan.x, pan.y, viewRotationDeg, showRulers, compact, activeDoc?.id]);

  // Close guide context menu on outside pointerdown or Escape
  useEffect(() => {
    if (!guideMenu) return;
    const onDown = () => setGuideMenu(null);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setGuideMenu(null);
    };
    window.addEventListener('pointerdown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [guideMenu]);

  useEffect(() => {
    if (brushHudMountRef.current) {
      brushHudMountRef.current = false;
      return;
    }
    setShowBrushHud(true);
    const t = window.setTimeout(() => setShowBrushHud(false), 1100);
    return () => window.clearTimeout(t);
  }, [brushSize]);

  useEffect(() => {
    if (!activeDoc || !rulerLine) {
      window.dispatchEvent(new CustomEvent('photomaster-ruler-sync', { detail: null }));
      return;
    }
    const dxPx = (rulerLine.x1 - rulerLine.x0) * activeDoc.width;
    const dyPx = (rulerLine.y1 - rulerLine.y0) * activeDoc.height;
    window.dispatchEvent(
      new CustomEvent('photomaster-ruler-sync', {
        detail: {
          x0: (rulerLine.x0 - rulerOrigin.x) * activeDoc.width,
          y0: (rulerLine.y0 - rulerOrigin.y) * activeDoc.height,
          x1: (rulerLine.x1 - rulerOrigin.x) * activeDoc.width,
          y1: (rulerLine.y1 - rulerOrigin.y) * activeDoc.height,
          dx: dxPx,
          dy: dyPx,
          distance: Math.hypot(dxPx, dyPx),
          angle: (Math.atan2(dyPx, dxPx) * 180) / Math.PI,
          unit: activeDoc.displayUnit ?? 'px',
          dpi: activeDoc.dpi ?? 300,
        },
      })
    );
  }, [activeDoc, rulerLine, rulerOrigin]);

  useEffect(() => {
    const onClearNotes = () => {
      setNotePins([]);
      showToast('Cleared all notes');
    };
    const onRequestNotes = () => {
      window.dispatchEvent(new CustomEvent('photomaster-notes-sync', { detail: notePins }));
    };
    const onUpdateNote = (ev: Event) => {
      const detail = (ev as CustomEvent<{ id: string; text: string }>).detail;
      if (!detail?.id) return;
      setNotePins((prev) => prev.map((n) => (n.id === detail.id ? { ...n, text: detail.text } : n)));
    };
    const onDeleteNote = (ev: Event) => {
      const id = (ev as CustomEvent<string>).detail;
      setNotePins((prev) => prev.filter((n) => n.id !== id));
    };
    const onClearCounts = () => {
      setCountMarkers([]);
      showToast('Cleared all count markers');
    };
    const onClearSamplers = () => {
      setColorSamplerProbes([]);
      showToast('Cleared color sampler probes');
    };
    const onClearRuler = () => {
      setRulerLine(null);
      showToast('Cleared ruler measurement');
    };
    const onStraighten = () => {
      if (!rulerLine || !activeDoc) {
        showToast('Drag a line with the Ruler Tool first');
        return;
      }
      const dxPx = (rulerLine.x1 - rulerLine.x0) * activeDoc.width;
      const dyPx = (rulerLine.y1 - rulerLine.y0) * activeDoc.height;
      const angle = (Math.atan2(dyPx, dxPx) * 180) / Math.PI;
      const curSelected = activeDoc.layers.find((l) => l.id === activeDoc.selectedLayerId) ?? null;
      if (curSelected && !curSelected.locked) {
        const nextRot = (curSelected.rotation ?? 0) - angle;
        updateLayerProps(curSelected.id, { rotation: Number(nextRot.toFixed(2)) }, true);
        showToast(`Straightened layer by ${(-angle).toFixed(1)}°`);
      } else {
        const clamped = Math.max(-45, Math.min(45, Number((-angle).toFixed(1))));
        updateTransform({ straighten: clamped }, 'Straighten Canvas');
        showToast(`Straightened canvas by ${clamped}°`);
      }
    };
    const onOpenNewGuide = () => {
      setNewGuideModal({ open: true, axis: 'v', norm: 0.5, editingGuideId: null });
    };
    const onResetOrigin = () => {
      setRulerOrigin({ x: 0, y: 0 });
      showToast('Ruler origin reset to (0, 0)');
    };
    const onToggleGuidesLock = () => {
      setGuidesLocked((prev) => {
        const next = !prev;
        showToast(next ? 'Guides locked' : 'Guides unlocked');
        window.dispatchEvent(new CustomEvent('photomaster-guides-lock-sync', { detail: next }));
        return next;
      });
    };
    window.addEventListener('photomaster-clear-notes', onClearNotes);
    window.addEventListener('photomaster-request-notes', onRequestNotes);
    window.addEventListener('photomaster-update-note', onUpdateNote);
    window.addEventListener('photomaster-delete-note', onDeleteNote);
    window.addEventListener('photomaster-clear-counts', onClearCounts);
    window.addEventListener('photomaster-clear-samplers', onClearSamplers);
    window.addEventListener('photomaster-clear-ruler', onClearRuler);
    window.addEventListener('photomaster-straighten-from-ruler', onStraighten);
    window.addEventListener('photomaster-open-new-guide', onOpenNewGuide);
    window.addEventListener('photomaster-reset-ruler-origin', onResetOrigin);
    window.addEventListener('photomaster-toggle-guides-lock', onToggleGuidesLock);
    return () => {
      window.removeEventListener('photomaster-clear-notes', onClearNotes);
      window.removeEventListener('photomaster-request-notes', onRequestNotes);
      window.removeEventListener('photomaster-update-note', onUpdateNote);
      window.removeEventListener('photomaster-delete-note', onDeleteNote);
      window.removeEventListener('photomaster-clear-counts', onClearCounts);
      window.removeEventListener('photomaster-clear-samplers', onClearSamplers);
      window.removeEventListener('photomaster-clear-ruler', onClearRuler);
      window.removeEventListener('photomaster-straighten-from-ruler', onStraighten);
      window.removeEventListener('photomaster-open-new-guide', onOpenNewGuide);
      window.removeEventListener('photomaster-reset-ruler-origin', onResetOrigin);
      window.removeEventListener('photomaster-toggle-guides-lock', onToggleGuidesLock);
    };
  }, [activeDoc, notePins, rulerLine, setColorSamplerProbes, showToast, updateLayerProps, updateTransform]);

  const [draftSliceRect, setDraftSliceRect] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const [activeSmartGuides, setActiveSmartGuides] = useState<SmartGuideLine[]>([]);

  const tilePlan = useMemo(() => {
    if (!activeDoc) return null;
    return planVisibleTiles(activeDoc.width, activeDoc.height, zoom, pan.x, pan.y, 1280, 720);
  }, [activeDoc, zoom, pan.x, pan.y]);

  // Close right-click canvas context menu first when Escape triggers photomaster-cancel-command
  useEffect(() => {
    const handleCancel = (e: Event) => {
      const detail = (e as CustomEvent<{ cancelled?: string[] }>).detail;
      if (contextMenu) {
        setContextMenu(null);
        detail?.cancelled?.push('Context Menu');
      }
    };
    window.addEventListener('photomaster-cancel-command', handleCancel);
    return () => window.removeEventListener('photomaster-cancel-command', handleCancel);
  }, [contextMenu]);

  // Dismiss context menu on global click
  useEffect(() => {
    if (!contextMenu) return;
    const dismiss = () => setContextMenu(null);
    window.addEventListener('pointerdown', dismiss);
    return () => window.removeEventListener('pointerdown', dismiss);
  }, [contextMenu]);

  const selectedLayer = useMemo(
    () => activeDoc?.layers.find((l) => l.id === activeDoc.selectedLayerId) ?? null,
    [activeDoc]
  );

  const effectiveLayers = useMemo<LayerItem[]>(() => {
    if (!activeDoc) return [];
    const anim = activeDoc.animation;
    if (!anim || anim.tracks.length === 0) return activeDoc.layers;
    if (anim.onionSkin && activeAnimationFrame > 0) {
      return buildOnionSkinLayers(activeDoc.layers, anim, activeAnimationFrame);
    }
    return evaluateLayersAtFrame(activeDoc.layers, anim, activeAnimationFrame);
  }, [activeDoc, activeAnimationFrame]);

  // Render composite document canvas whenever doc/preset/adjustments/layers/frame change
  // Coalesced through sharedCanvasRenderScheduler so rapid drag bursts cancel superseded frames
  useEffect(() => {
    if (!activeDoc || !canvasRef.current) return;
    let disposed = false;
    const localCancel = { cancelled: false };
    const maxDim = isPreviewDragging ? 1100 : compact ? 1280 : 1800;

    sharedCanvasRenderScheduler.schedule(async ({ signal }) => {
      if (disposed || !canvasRef.current) return;
      const mergedCancel = {
        get cancelled() {
          return disposed || localCancel.cancelled || signal.cancelled;
        },
        set cancelled(_v: boolean) {
          localCancel.cancelled = true;
        },
      };

      const mainTask = renderDocumentToCanvas(canvasRef.current, {
        originalDataUrl: activeDoc.originalDataUrl,
        width: activeDoc.width,
        height: activeDoc.height,
        activePreset,
        presetIntensity: activeDoc.presetIntensity,
        manualAdjustments,
        layers: effectiveLayers,
        crop: activeDoc.crop,
        transform: activeDoc.transform,
        maxPreviewDim: maxDim,
        applyEdits: true,
        channelVisibility,
        proofProfile,
        softProofIntent,
        blackPointCompensation,
        showGamutWarning,
        showTacWarning,
        customIccProfile,
        savedPaths: activeDoc.savedPaths,
        artboards: activeDoc.artboards,
        docWidth: activeDoc.width,
        docHeight: activeDoc.height,
        bitDepth: activeDoc.bitDepth,
        cancelSignal: mergedCancel,
      })
        .then(() => {
          if (!mergedCancel.cancelled && canvasRef.current) {
            const nextW = canvasRef.current.width || activeDoc.width;
            const nextH = canvasRef.current.height || activeDoc.height;
            setRenderSize((prev) =>
              prev.w === nextW && prev.h === nextH ? prev : { w: nextW, h: nextH }
            );
          }
        })
        .catch(() => {
          // Ignore transient jsdom/canvas decode errors
        });

      const beforeTask =
        comparisonMode === 'split' && beforeCanvasRef.current
          ? renderDocumentToCanvas(beforeCanvasRef.current, {
              originalDataUrl: activeDoc.originalDataUrl,
              width: activeDoc.width,
              height: activeDoc.height,
              activePreset: null,
              presetIntensity: 0,
              manualAdjustments: {},
              layers: activeDoc.layers.slice(-1),
              crop: activeDoc.crop,
              transform: activeDoc.transform,
              maxPreviewDim: maxDim,
              applyEdits: false,
              cancelSignal: mergedCancel,
            }).catch(() => {})
          : Promise.resolve();

      await Promise.all([mainTask, beforeTask]);
    });

    return () => {
      disposed = true;
      localCancel.cancelled = true;
      sharedCanvasRenderScheduler.cancel();
    };
  }, [
    activeDoc,
    activePreset,
    manualAdjustments,
    effectiveLayers,
    isPreviewDragging,
    compact,
    comparisonMode,
    channelVisibility,
    proofProfile,
    softProofIntent,
    blackPointCompensation,
    showGamutWarning,
    showTacWarning,
    customIccProfile,
  ]);

  const updateCloneGhostThumbnail = useCallback(
    (normX: number, normY: number) => {
      const src = canvasRef.current;
      if (!src || !src.width || !src.height) return;
      try {
        const size = Math.max(24, Math.min(128, Math.round(brushSize * 2)));
        const crop = document.createElement('canvas');
        crop.width = size;
        crop.height = size;
        const cctx = crop.getContext('2d');
        if (!cctx) return;
        const sx = Math.round(normX * src.width - size / 2);
        const sy = Math.round(normY * src.height - size / 2);
        cctx.drawImage(src, sx, sy, size, size, 0, 0, size, size);
        setCloneGhostUrl(crop.toDataURL('image/png'));
      } catch {
        // ignore in headless canvas
      }
    },
    [brushSize]
  );

  const clientToDocNorm = useCallback((clientX: number, clientY: number) => {
    const el = canvasRef.current;
    if (!el) return { x: 0.5, y: 0.5 };
    const rect = el.getBoundingClientRect();
    const x = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
    const y = Math.max(0, Math.min(1, (clientY - rect.top) / Math.max(1, rect.height)));
    return { x, y };
  }, []);

  const drawSpacedBrushDabs = useCallback(
    (
      ctx: CanvasRenderingContext2D,
      fromX: number,
      fromY: number,
      toX: number,
      toY: number,
      pressure = 1
    ) => {
      const w = ctx.canvas.width;
      const h = ctx.canvas.height;
      const dx = toX - fromX;
      const dy = toY - fromY;
      const dist = Math.hypot(dx, dy);
      const spacingPx = Math.max(1.5, brushSize * Math.max(0.05, brushSpacing / 100));
      const steps = Math.max(1, Math.ceil(dist / spacingPx));
      const angle = brushAngleFollowStroke ? Math.atan2(dy, dx) : 0;

      ctx.save();
      if (activeTool === 'eraser') {
        ctx.globalCompositeOperation = 'destination-out';
      } else {
        ctx.globalCompositeOperation = toCanvas2dBlendMode(brushBlendMode);
      }

      const sym = Math.max(1, Math.min(12, brushSymmetryCount));
      const cx = w / 2;
      const cy = h / 2;

      for (let i = 0; i <= steps; i++) {
        const t = steps === 0 ? 1 : i / steps;
        const baseX = fromX + dx * t;
        const baseY = fromY + dy * t;

        const scatterRad = (brushScatter / 100) * brushSize * 1.6;
        const jitterX = scatterRad > 0 ? (Math.random() * 2 - 1) * scatterRad : 0;
        const jitterY = scatterRad > 0 ? (Math.random() * 2 - 1) * scatterRad : 0;

        const sizeMult =
          brushSizeJitter > 0
            ? Math.max(0.2, 1 + (Math.random() * 2 - 1) * (brushSizeJitter / 100))
            : 1;
        const radius = Math.max(
          1,
          (brushSize / 2) * sizeMult * (pressureSensitivity ? Math.max(0.2, pressure) : 1)
        );

        const dabHex = isPaintingMask
          ? maskPaintMode === 'reveal'
            ? '#ffffff'
            : '#000000'
          : brushHueJitter > 0
            ? shiftHexHue(brushColor, (Math.random() * 2 - 1) * brushHueJitter * 1.8)
            : brushColor;

        const alpha = Math.max(
          0.02,
          Math.min(1, (brushOpacity / 100) * (brushFlow / 100) * (pressureSensitivity ? pressure : 1))
        );

        for (let s = 0; s < sym; s++) {
          const rot = (s * Math.PI * 2) / sym;
          const rx = baseX + jitterX - cx;
          const ry = baseY + jitterY - cy;
          const px = cx + rx * Math.cos(rot) - ry * Math.sin(rot);
          const py = cy + rx * Math.sin(rot) + ry * Math.cos(rot);

          ctx.save();
          ctx.translate(px, py);
          if (brushAngleFollowStroke) {
            ctx.rotate(angle + rot);
            ctx.scale(1.25, 0.78);
          }
          ctx.globalAlpha = alpha;
          if (brushHardness >= 95) {
            ctx.fillStyle = dabHex;
            ctx.beginPath();
            ctx.arc(0, 0, radius, 0, Math.PI * 2);
            ctx.fill();
          } else {
            const inner = radius * Math.max(0, Math.min(0.95, brushHardness / 100));
            const grad = ctx.createRadialGradient(0, 0, inner, 0, 0, radius);
            grad.addColorStop(0, dabHex);
            grad.addColorStop(1, 'rgba(0,0,0,0)');
            ctx.fillStyle = grad;
            ctx.beginPath();
            ctx.arc(0, 0, radius, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();
        }
      }
      ctx.restore();
    },
    [
      activeTool,
      brushAngleFollowStroke,
      brushBlendMode,
      brushColor,
      brushFlow,
      brushHardness,
      brushHueJitter,
      brushOpacity,
      brushScatter,
      brushSize,
      brushSizeJitter,
      brushSpacing,
      brushSymmetryCount,
      isPaintingMask,
      maskPaintMode,
      pressureSensitivity,
    ]
  );

  const commitStrokeOverlayToLayer = useCallback(() => {
    if (!activeDoc || !strokeOverlayCanvasRef.current) return;
    const overlay = strokeOverlayCanvasRef.current;
    const dataUrl = overlay.toDataURL('image/png');
    const octx = overlay.getContext('2d');
    octx?.clearRect(0, 0, overlay.width, overlay.height);

    if (isPaintingMask && selectedLayer) {
      updateLayerProps(selectedLayer.id, { hasMask: true, maskEnabled: true, maskDataUrl: dataUrl }, true);
      return;
    }

    if (
      selectedLayer &&
      (selectedLayer.type === 'paint' || selectedLayer.type === 'image') &&
      !selectedLayer.locked
    ) {
      const merged = document.createElement('canvas');
      merged.width = overlay.width;
      merged.height = overlay.height;
      const mctx = merged.getContext('2d');
      if (mctx) {
        const finalize = () => {
          const im2 = new Image();
          im2.onload = () => {
            mctx.drawImage(im2, 0, 0, merged.width, merged.height);
            void recordRasterLayerDelta(activeDoc.id, selectedLayer.id, activeTool, merged);
            updateLayerProps(selectedLayer.id, { rasterDataUrl: merged.toDataURL('image/png') }, true);
          };
          im2.src = dataUrl;
        };
        if (selectedLayer.rasterDataUrl) {
          const im1 = new Image();
          im1.onload = () => {
            mctx.drawImage(im1, 0, 0, merged.width, merged.height);
            finalize();
          };
          im1.onerror = finalize;
          im1.src = selectedLayer.rasterDataUrl;
        } else {
          finalize();
        }
      }
      return;
    }

    addLayer('paint', { name: 'Brush Stroke Layer', rasterDataUrl: dataUrl });
  }, [activeDoc, isPaintingMask, selectedLayer, updateLayerProps, addLayer]);

  const handleViewportDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragFileOver(false);

    const droppedColor = e.dataTransfer?.getData?.('application/x-pm-color');
    if (droppedColor) {
      setBrushColor(droppedColor);
      showToast(`Set Foreground Color to ${droppedColor.toUpperCase()}`);
      return;
    }

    const droppedPresetId = e.dataTransfer?.getData?.('application/x-pm-preset');
    if (droppedPresetId) {
      applyPreset(droppedPresetId);
      showToast('Applied dropped preset');
      return;
    }

    if (e.dataTransfer?.files?.length) {
      await importImagesAsLayers(e.dataTransfer.files);
    }
  };

  const handleViewportWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (!activeDoc) return;
    const rawDelta = e.deltaMode === 1 ? e.deltaY * 32 : e.deltaY;
    if (rawDelta === 0) return;
    const factor = rawDelta < 0 ? 1.12 : 1 / 1.12;
    const nextZoom = Math.max(0.15, Math.min(8, Number((zoom * factor).toFixed(3))));
    setZoom(nextZoom);
  };

  const handleViewportContextMenu = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!activeDoc) return;
    e.preventDefault();
    setContextMenu({ x: e.clientX, y: e.clientY });
  };

  // Track Alt (zoom-out cursor) and Spacebar (temporary Hand pan cursor) cleanly
  useEffect(() => {
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Alt') setIsAltHeld(true);
      if (ev.code === 'Space' && !ev.repeat) {
        const tag = (ev.target as HTMLElement | null)?.tagName;
        if (tag !== 'INPUT' && tag !== 'TEXTAREA' && tag !== 'SELECT' && !(ev.target as HTMLElement | null)?.isContentEditable) {
          setIsSpacePanHeld(true);
        }
      }
    };
    const onKeyUp = (ev: KeyboardEvent) => {
      if (ev.key === 'Alt') setIsAltHeld(false);
      if (ev.code === 'Space') setIsSpacePanHeld(false);
    };
    const onBlur = () => {
      setIsAltHeld(false);
      setIsSpacePanHeld(false);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, []);

  // Global listeners keep middle-mouse wheel panning smooth + grabbing hand cursor active everywhere
  useEffect(() => {
    if (!isMiddlePanning) return;
    document.documentElement.classList.add('pm-pan-grabbing');
    const onMove = (ev: PointerEvent) => {
      const origin = middlePanOriginRef.current;
      if (!origin) return;
      setPan({
        x: origin.panX + (ev.clientX - origin.clientX),
        y: origin.panY + (ev.clientY - origin.clientY),
      });
    };
    const endPan = () => {
      middlePanOriginRef.current = null;
      dragModeRef.current = null;
      document.documentElement.classList.remove('pm-pan-grabbing');
      setIsMiddlePanning(false);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', endPan);
    window.addEventListener('pointercancel', endPan);
    window.addEventListener('mouseup', endPan);
    window.addEventListener('blur', endPan);
    return () => {
      document.documentElement.classList.remove('pm-pan-grabbing');
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', endPan);
      window.removeEventListener('pointercancel', endPan);
      window.removeEventListener('mouseup', endPan);
      window.removeEventListener('blur', endPan);
    };
  }, [isMiddlePanning, setPan]);

  const handleViewportMiddlePanCapture = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!activeDoc || e.button !== 1) return;
    e.preventDefault();
    e.stopPropagation();
    if (contextMenu) setContextMenu(null);
    middlePanOriginRef.current = {
      clientX: e.clientX,
      clientY: e.clientY,
      panX: pan.x,
      panY: pan.y,
    };
    dragModeRef.current = 'pan';
    setIsMiddlePanning(true);
  };

  const handleViewportPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!activeDoc) return;
    if (e.pointerType === 'touch') {
      touchPointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (touchPointersRef.current.size === 2) {
        const pts = Array.from(touchPointersRef.current.values());
        const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
        pinchStateRef.current = { initialDistance: Math.max(1, dist), initialZoom: zoom };
        dragModeRef.current = null;
        isDrawingRef.current = false;
        return;
      }
    }

    if (e.target === e.currentTarget && e.button !== 2) {
      if (contextMenu) setContextMenu(null);
      if (activeTool === 'zoom') {
        setZoom(Math.max(0.15, Math.min(8, Number((e.altKey ? zoom / 1.25 : zoom * 1.25).toFixed(3)))));
        return;
      }
      if (e.button === 1 || activeTool === 'hand') {
        dragModeRef.current = 'pan';
        dragStartRef.current = {
          clientX: e.clientX,
          clientY: e.clientY,
          normX: 0,
          normY: 0,
          panX: pan.x,
          panY: pan.y,
          layerX: 0,
          layerY: 0,
        };
        e.currentTarget.setPointerCapture?.(e.pointerId);
      }
    }
  };

  const handleViewportPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const vpRect = e.currentTarget.getBoundingClientRect();
    if (vpRect.width > 0 && vpRect.height > 0) {
      setCursorScreen({ x: e.clientX - vpRect.left, y: e.clientY - vpRect.top });
    }
    if (e.pointerType === 'touch' && touchPointersRef.current.has(e.pointerId)) {
      touchPointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (touchPointersRef.current.size === 2 && pinchStateRef.current) {
        const pts = Array.from(touchPointersRef.current.values());
        const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
        const scale = dist / pinchStateRef.current.initialDistance;
        const nextZoom = Math.max(
          0.15,
          Math.min(8, Number((pinchStateRef.current.initialZoom * scale).toFixed(3)))
        );
        setZoom(nextZoom);
        return;
      }
    }
    if (e.target === e.currentTarget && dragModeRef.current === 'pan') {
      setPan({
        x: dragStartRef.current.panX + (e.clientX - dragStartRef.current.clientX),
        y: dragStartRef.current.panY + (e.clientY - dragStartRef.current.clientY),
      });
    }
  };

  const handleViewportPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'touch') {
      touchPointersRef.current.delete(e.pointerId);
      if (touchPointersRef.current.size < 2) {
        pinchStateRef.current = null;
      }
    }
    if (e.target === e.currentTarget && dragModeRef.current === 'pan') {
      dragModeRef.current = null;
      if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!activeDoc || e.button === 2) return;
    if (e.pointerType === 'touch' && touchPointersRef.current.size >= 1) return;
    if (contextMenu) setContextMenu(null);

    if (e.button === 1 || activeTool === 'hand') {
      dragModeRef.current = 'pan';
      dragStartRef.current = {
        clientX: e.clientX,
        clientY: e.clientY,
        normX: 0,
        normY: 0,
        panX: pan.x,
        panY: pan.y,
        layerX: 0,
        layerY: 0,
      };
      e.currentTarget.setPointerCapture?.(e.pointerId);
      return;
    }

    const norm = clientToDocNorm(e.clientX, e.clientY);
    const docNorm = mapDisplayNormToDocNorm(norm.x, norm.y, activeDoc.crop, activeDoc.transform);

    if (activeTool === 'zoom') {
      setZoom(Math.max(0.15, Math.min(8, e.altKey ? zoom / 1.25 : zoom * 1.25)));
      return;
    }

    if (activeTool === 'rotate-view') {
      if (e.altKey) {
        setViewRotationDeg(0);
        showToast('View rotation reset to 0°');
        return;
      }
      const rect = e.currentTarget.getBoundingClientRect();
      const centerX = rect.left + rect.width / 2;
      const centerY = rect.top + rect.height / 2;
      const startAngleDeg = (Math.atan2(e.clientY - centerY, e.clientX - centerX) * 180) / Math.PI;
      dragModeRef.current = 'rotate-view';
      rotateViewOriginRef.current = {
        centerX,
        centerY,
        startAngleDeg,
        baseRotationDeg: viewRotationDeg,
      };
      e.currentTarget.setPointerCapture?.(e.pointerId);
      return;
    }

    // Drag inside an existing selection with any selection tool to move the selection outline
    // (works even when the underlying layer, such as Background, is locked).
    if (
      isSelectionTool(activeTool) &&
      selection &&
      !e.shiftKey &&
      !e.altKey &&
      isPointInSelection(norm.x, norm.y, selection)
    ) {
      dragModeRef.current = 'move-selection';
      dragStartRef.current = {
        clientX: e.clientX,
        clientY: e.clientY,
        normX: norm.x,
        normY: norm.y,
        panX: 0,
        panY: 0,
        layerX: 0,
        layerY: 0,
        origSelection: selection,
      };
      setIsHoveringSelection(true);
      e.currentTarget.setPointerCapture?.(e.pointerId);
      return;
    }

    if (activeTool === 'single-row-marquee') {
      setSelection({
        x: 0,
        y: norm.y,
        width: 1,
        height: Math.max(0.004, 1 / Math.max(1, activeDoc.height)),
        shape: 'rect',
      });
      showToast('Selected single pixel row');
      return;
    }

    if (activeTool === 'single-column-marquee') {
      setSelection({
        x: norm.x,
        y: 0,
        width: Math.max(0.004, 1 / Math.max(1, activeDoc.width)),
        height: 1,
        shape: 'rect',
      });
      showToast('Selected single pixel column');
      return;
    }

    if (activeTool === 'count') {
      setCountMarkers((prev) => [
        ...prev,
        { id: `cnt-${Date.now()}-${prev.length}`, index: prev.length + 1, x: norm.x, y: norm.y },
      ]);
      return;
    }

    if (activeTool === 'note') {
      setNotePins((prev) => [
        ...prev,
        { id: `note-${Date.now()}-${prev.length}`, x: norm.x, y: norm.y, text: `Note ${prev.length + 1}` },
      ]);
      showToast('Added canvas note pin');
      return;
    }

    if (activeTool === 'eyedropper' && canvasRef.current) {
      const ctx = canvasRef.current.getContext('2d', { willReadFrequently: true });
      if (ctx) {
        const px = norm.x * Math.max(0, canvasRef.current.width - 1);
        const py = norm.y * Math.max(0, canvasRef.current.height - 1);
        const sampleMode =
          eyedropperSampleSize === '3x3' || eyedropperSampleSize === '5x5'
            ? eyedropperSampleSize
            : eyedropperSampleSize === 'point'
              ? 'point'
              : '5x5';
        const hex = sampleCanvasPixelColor(ctx, px, py, sampleMode);
        setSampledColor(hex);
        setBrushColor(hex);
        showToast(`Sampled ${hex.toUpperCase()} (${eyedropperSampleSize})`);
      }
      return;
    }

    if (activeTool === 'color-sampler' && canvasRef.current) {
      const ctx = canvasRef.current.getContext('2d', { willReadFrequently: true });
      if (ctx) {
        const px = norm.x * Math.max(0, canvasRef.current.width - 1);
        const py = norm.y * Math.max(0, canvasRef.current.height - 1);
        const sampleMode =
          eyedropperSampleSize === '3x3' || eyedropperSampleSize === '5x5'
            ? eyedropperSampleSize
            : eyedropperSampleSize === 'point'
              ? 'point'
              : '5x5';
        const hex = sampleCanvasPixelColor(ctx, px, py, sampleMode);
        const rgb = hexToRgbTuple(hex);
        setColorSamplerProbes((prev) => [
          ...prev.slice(-9),
          {
            id: `probe-${Date.now()}`,
            label: `#${prev.length + 1}`,
            x: norm.x,
            y: norm.y,
            hex,
            rgb,
          },
        ]);
      }
      return;
    }

    if (
      (activeTool === 'clone-stamp' || activeTool === 'healing' || activeTool === 'healing-brush') &&
      (e.altKey || clonePickMode)
    ) {
      setCloneSource({ x: norm.x, y: norm.y });
      setClonePickMode(false);
      updateCloneGhostThumbnail(norm.x, norm.y);
      showToast('Clone source point set');
      return;
    }

    if (activeTool === 'text') {
      addLayer('text', {
        name: 'Text Overlay',
        textContent: 'Double-click to edit',
        textColor: brushColor,
        x: norm.x,
        y: norm.y,
        fontSize: Math.max(24, Math.round(activeDoc.height * 0.06)),
      });
      return;
    }

    if (activeTool === 'shape') {
      addLayer('shape', {
        name: `Shape (${shapeKindChoice})`,
        shapeKind: shapeKindChoice,
        fillColor: brushColor,
        x: Math.max(0.02, norm.x - 0.12),
        y: Math.max(0.02, norm.y - 0.09),
        width: Math.max(0.02, Math.min(0.95, cadWidthPx / Math.max(1, activeDoc.width))),
        height: Math.max(0.02, Math.min(0.95, cadHeightPx / Math.max(1, activeDoc.height))),
        rotation: cadAngleDeg,
      });
      return;
    }

    if (activeTool === 'paint-bucket' && canvasRef.current) {
      const ctx = canvasRef.current.getContext('2d', { willReadFrequently: true });
      if (ctx) {
        const w = canvasRef.current.width;
        const h = canvasRef.current.height;
        const imgData = ctx.getImageData(0, 0, w, h);
        const filled = applyAntiAliasedFloodFillRgba(
          imgData.data,
          w,
          h,
          Math.round(norm.x * (w - 1)),
          Math.round(norm.y * (h - 1)),
          hexToRgbTuple(brushColor),
          toolTolerance,
          wandContiguous,
          selection
        );
        if (filled.filledCount > 0) {
          const out = document.createElement('canvas');
          out.width = w;
          out.height = h;
          const octx = out.getContext('2d');
          if (octx) {
            octx.putImageData(new ImageData(new Uint8ClampedArray(filled.data), w, h), 0, 0);
            addLayer('paint', { name: 'Color Fill Layer', rasterDataUrl: out.toDataURL('image/png') });
          }
        }
      }
      return;
    }

    if (activeTool === 'pattern-drop') {
      const tile = renderPatternTileCanvas(brushColor, backgroundColor, patternPreset, 24);
      if (tile) {
        const out = document.createElement('canvas');
        out.width = renderSize.w;
        out.height = renderSize.h;
        const octx = out.getContext('2d');
        if (octx) {
          const pat = octx.createPattern(tile, 'repeat');
          if (pat) {
            octx.save();
            if (selection) {
              octx.beginPath();
              const sx = selection.x * out.width;
              const sy = selection.y * out.height;
              const sw = selection.width * out.width;
              const sh = selection.height * out.height;
              if (selection.shape === 'ellipse') {
                octx.ellipse(sx + sw / 2, sy + sh / 2, sw / 2, sh / 2, 0, 0, Math.PI * 2);
              } else if (selection.shape === 'lasso' && selection.points && selection.points.length >= 3) {
                octx.moveTo(selection.points[0].x * out.width, selection.points[0].y * out.height);
                for (let i = 1; i < selection.points.length; i++) {
                  octx.lineTo(selection.points[i].x * out.width, selection.points[i].y * out.height);
                }
                octx.closePath();
              } else {
                octx.rect(sx, sy, sw, sh);
              }
              octx.clip();
            }
            octx.fillStyle = pat;
            octx.fillRect(0, 0, out.width, out.height);
            octx.restore();
            addLayer('paint', {
              name: `Pattern Fill (${patternPreset})`,
              rasterDataUrl: out.toDataURL('image/png'),
            });
            showToast(`Applied ${patternPreset} pattern fill`);
          }
        }
      }
      return;
    }

    if (activeTool === 'move' && selectedLayer) {
      if (selectedLayer.locked || selectedLayer.lockFlags?.all || selectedLayer.lockFlags?.position) {
        showToast(
          selectedLayer.name === 'Background'
            ? 'Background layer is locked — unlock it in Layers to move.'
            : `"${selectedLayer.name}" is locked — unlock it in Layers to move.`
        );
        return;
      }
      dragModeRef.current = 'move-layer';
      dragStartRef.current = {
        clientX: e.clientX,
        clientY: e.clientY,
        normX: norm.x,
        normY: norm.y,
        panX: pan.x,
        panY: pan.y,
        layerX: selectedLayer.x ?? 0,
        layerY: selectedLayer.y ?? 0,
      };
      e.currentTarget.setPointerCapture?.(e.pointerId);
      return;
    }

    if (activeTool === 'marquee' || activeTool === 'elliptical-marquee') {
      dragModeRef.current = 'marquee';
      setIsMarqueeDragging(true);
      dragStartRef.current = {
        clientX: e.clientX,
        clientY: e.clientY,
        normX: norm.x,
        normY: norm.y,
        panX: 0,
        panY: 0,
        layerX: 0,
        layerY: 0,
      };
      setSelection({
        x: norm.x,
        y: norm.y,
        width: 0.01,
        height: 0.01,
        shape: activeTool === 'elliptical-marquee' ? 'ellipse' : 'rect',
      });
      e.currentTarget.setPointerCapture?.(e.pointerId);
      return;
    }

    if (activeTool === 'lasso' || activeTool === 'polygonal-lasso' || activeTool === 'magnetic-lasso') {
      dragModeRef.current = 'lasso';
      setDraftLassoPts([{ x: norm.x, y: norm.y }]);
      e.currentTarget.setPointerCapture?.(e.pointerId);
      return;
    }

    if (activeTool === 'crop') {
      dragModeRef.current = 'crop';
      dragStartRef.current = {
        clientX: e.clientX,
        clientY: e.clientY,
        normX: norm.x,
        normY: norm.y,
        panX: 0,
        panY: 0,
        layerX: 0,
        layerY: 0,
      };
      setDraftCropRect({ x: norm.x, y: norm.y, w: 0.01, h: 0.01 });
      e.currentTarget.setPointerCapture?.(e.pointerId);
      return;
    }

    if (activeTool === 'gradient') {
      dragModeRef.current = 'gradient';
      dragStartRef.current = {
        clientX: e.clientX,
        clientY: e.clientY,
        normX: docNorm.x,
        normY: docNorm.y,
        panX: 0,
        panY: 0,
        layerX: 0,
        layerY: 0,
      };
      e.currentTarget.setPointerCapture?.(e.pointerId);
      return;
    }

    if (activeTool === 'magic-wand' || activeTool === 'quick-selection' || activeTool === 'object-select') {
      if (activeTool === 'object-select') {
        const canvas = canvasRef.current;
        const ctx = canvas?.getContext('2d');
        const box = {
          x: Math.max(0, norm.x - 0.18),
          y: Math.max(0, norm.y - 0.22),
          width: Math.min(0.36, 1 - Math.max(0, norm.x - 0.18)),
          height: Math.min(0.44, 1 - Math.max(0, norm.y - 0.22)),
        };
        if (canvas && ctx) {
          try {
            const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
            const detected = applySmartObjectBoxSelect(img.data, canvas.width, canvas.height, box);
            setSelection(detected);
            showToast('Object Selection locked onto subject (use Remove BG or Select & Mask)');
            return;
          } catch {
            // Fall through to default subject box
          }
        }
        setSelection({ ...box, shape: 'ellipse' });
        showToast('Object Selection armed (refine in Select & Mask)');
        return;
      }
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d', { willReadFrequently: true });
      if (canvas && ctx) {
        try {
          const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
          const tol =
            activeTool === 'quick-selection'
              ? Math.max(18, Math.min(96, toolTolerance + 14))
              : toolTolerance;
          const { selection: floodSel, pixelCount } = computeNormalizedFloodSelection(
            img.data,
            canvas.width,
            canvas.height,
            norm.x,
            norm.y,
            tol,
            activeTool === 'quick-selection' ? true : wandContiguous,
            'wand'
          );
          if (pixelCount > 0) {
            setSelection(floodSel);
            showToast(
              activeTool === 'quick-selection'
                ? `Quick-selected ${pixelCount.toLocaleString()} matching pixels`
                : `Magic Wand selected ${pixelCount.toLocaleString()} pixels (tol ${tol})`
            );
            return;
          }
        } catch {
          // Fall through to fallback radius box in headless environments
        }
      }
      const r = activeTool === 'quick-selection' ? 0.14 : 0.11;
      setSelection({
        x: Math.max(0, norm.x - r),
        y: Math.max(0, norm.y - r),
        width: Math.min(1, r * 2),
        height: Math.min(1, r * 2),
        shape: activeTool === 'quick-selection' ? 'ellipse' : 'rect',
      });
      showToast(
        activeTool === 'quick-selection'
          ? 'Quick-selected subject region (refine in Select & Mask)'
          : 'Magic Wand sampled matching tone region'
      );
      return;
    }

    if (activeTool === 'magic-eraser') {
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d', { willReadFrequently: true });
      if (canvas && ctx) {
        const w = canvas.width;
        const h = canvas.height;
        const px = Math.max(0, Math.min(w - 1, Math.round(norm.x * (w - 1))));
        const py = Math.max(0, Math.min(h - 1, Math.round(norm.y * (h - 1))));
        try {
          const img = ctx.getImageData(0, 0, w, h);
          const region = computeFloodFillRegion(
            img.data,
            w,
            h,
            px,
            py,
            toolTolerance,
            wandContiguous
          );
          if (region.pixelCount > 0) {
            const nextPixels = new Uint8ClampedArray(img.data);
            for (let i = 0; i < region.mask.length; i++) {
              if (region.mask[i] === 1) {
                nextPixels[i * 4 + 3] = 0;
              }
            }
            const out = document.createElement('canvas');
            out.width = w;
            out.height = h;
            const octx = out.getContext('2d');
            if (octx) {
              octx.putImageData(new ImageData(nextPixels, w, h), 0, 0);
              addLayer('paint', {
                name: 'Magic Eraser Cutout',
                rasterDataUrl: out.toDataURL('image/png'),
              });
              showToast(`Magic Eraser knocked out ${region.pixelCount.toLocaleString()} matching pixels`);
              return;
            }
          }
        } catch {
          showToast('Magic Eraser could not read canvas pixels');
          return;
        }
      }
      showToast('Magic Eraser armed — click a solid color area to erase it');
      return;
    }

    if (activeTool === 'red-eye') {
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d', { willReadFrequently: true });
      if (canvas && ctx) {
        const w = canvas.width;
        const h = canvas.height;
        const cx = norm.x * (w - 1);
        const cy = norm.y * (h - 1);
        const radiusPx = Math.max(12, brushSize * 0.85);
        try {
          const img = ctx.getImageData(0, 0, w, h);
          const res = applyRedEyeCorrectionRgba(img.data, w, h, cx, cy, radiusPx, 0.58);
          if (res.correctedCount > 0) {
            const out = document.createElement('canvas');
            out.width = w;
            out.height = h;
            const octx = out.getContext('2d');
            if (octx) {
              octx.putImageData(new ImageData(new Uint8ClampedArray(res.data), w, h), 0, 0);
              addLayer('paint', {
                name: 'Red-Eye Correction',
                rasterDataUrl: out.toDataURL('image/png'),
              });
              showToast(`Corrected ${res.correctedCount.toLocaleString()} red-eye pixels`);
              return;
            }
          }
          showToast('No strong flash red-eye pixels detected — try clicking directly on the pupil');
          return;
        } catch {
          // Fall through
        }
      }
      showToast('Red-Eye tool ready — click directly over a red flash pupil');
      return;
    }

    if (activeTool === 'ruler') {
      dragModeRef.current = 'ruler';
      setRulerLine({ x0: norm.x, y0: norm.y, x1: norm.x, y1: norm.y });
      e.currentTarget.setPointerCapture?.(e.pointerId);
      return;
    }

    if (activeTool === 'slice' || activeTool === 'slice-select') {
      dragModeRef.current = 'slice';
      dragStartRef.current = {
        clientX: e.clientX,
        clientY: e.clientY,
        normX: norm.x,
        normY: norm.y,
        panX: 0,
        panY: 0,
        layerX: 0,
        layerY: 0,
      };
      setDraftSliceRect({ x: norm.x, y: norm.y, w: 0.01, h: 0.01 });
      e.currentTarget.setPointerCapture?.(e.pointerId);
      return;
    }

    if (activeTool === 'artboard') {
      addArtboard(`Artboard ${(activeDoc.artboards?.length ?? 1) + 1}`, 1, 1);
      showToast('Added adjacent artboard');
      return;
    }

    if (activeTool === 'frame') {
      const frameShape = shapeKindChoice === 'circle' ? 'circle' : 'rectangle';
      addLayer('shape', {
        name: frameShape === 'circle' ? 'Elliptical Frame' : 'Rectangular Frame',
        shapeKind: frameShape,
        fillColor: 'rgba(148,163,184,0.16)',
        strokeColor: '#1473e6',
        strokeWidth: 2,
        shapeDashed: true,
        x: Math.max(0.05, norm.x - 0.16),
        y: Math.max(0.05, norm.y - 0.14),
        width: 0.32,
        height: 0.28,
      });
      showToast('Created placeholder frame — drop or paste an image inside');
      return;
    }

    if (VECTOR_PATH_TOOL_IDS.has(activeTool)) {
      if (selectedLayer && selectedLayer.type === 'shape') {
        setEditingShapeLayerId(selectedLayer.id);
        showToast(
          activeTool === 'curvature-pen'
            ? `Curvature Pen active on "${selectedLayer.name}"`
            : `Editing Bezier vertices on "${selectedLayer.name}"`
        );
      } else {
        const isCurve = activeTool === 'curvature-pen';
        addLayer('shape', {
          name: isCurve ? 'Curvature Path' : 'Vector Path',
          shapeKind: isCurve ? 'circle' : 'rounded',
          x: Math.max(0.05, norm.x - 0.12),
          y: Math.max(0.05, norm.y - 0.1),
          width: 0.32,
          height: 0.24,
          fillColor: brushColor,
          opacity: 100,
        });
        showToast(
          isCurve
            ? 'Created smooth curvature path — drag nodes to bend curves'
            : 'Created vector path — use Direct Selection or Add/Delete Anchor to sculpt nodes'
        );
      }
      return;
    }

    if (DIRECT_VERTEX_TOOL_IDS.has(activeTool)) {
      const targetShape =
        selectedLayer?.type === 'shape'
          ? selectedLayer
          : activeDoc.layers.find((l) => l.type === 'shape' && l.visible);
      if (targetShape) {
        selectLayer(targetShape.id);
        setEditingShapeLayerId(targetShape.id);
        showToast(`Vertex editing active on "${targetShape.name}" (${activeTool})`);
      } else {
        showToast('Create a Shape or Pen path first to edit anchor points');
      }
      return;
    }

    if (activeTool === 'vertical-text') {
      addLayer('text', {
        name: 'Vertical Type',
        textContent: 'V\nE\nR\nT',
        x: norm.x,
        y: norm.y,
        fontSize: 36,
        fontWeight: 700,
        textColor: brushColor,
        opacity: 100,
      });
      showToast('Added vertical typography layer');
      return;
    }

    if (activeTool === 'text-mask' || activeTool === 'vertical-text-mask') {
      setSelection({
        x: Math.max(0, norm.x - (activeTool === 'vertical-text-mask' ? 0.05 : 0.22)),
        y: Math.max(0, norm.y - (activeTool === 'vertical-text-mask' ? 0.24 : 0.06)),
        width: activeTool === 'vertical-text-mask' ? 0.1 : 0.44,
        height: activeTool === 'vertical-text-mask' ? 0.48 : 0.12,
        shape: 'rect',
      });
      showToast('Created typographic mask selection region');
      return;
    }

    if (isStrokePaintTool(activeTool) || isPaintingMask) {
      const overlay = strokeOverlayCanvasRef.current;
      if (!overlay) return;
      if (overlay.width !== renderSize.w || overlay.height !== renderSize.h) {
        overlay.width = renderSize.w;
        overlay.height = renderSize.h;
      }
      const octx = overlay.getContext('2d');
      if (!octx) return;
      isDrawingRef.current = true;
      dragModeRef.current = 'paint';
      const px = norm.x * overlay.width;
      const py = norm.y * overlay.height;
      lastStrokePtRef.current = { x: px, y: py };
      drawSpacedBrushDabs(octx, px, py, px, py, e.pressure || 1);
      e.currentTarget.setPointerCapture?.(e.pointerId);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const norm = clientToDocNorm(e.clientX, e.clientY);

    if (brushCursorRef.current && canvasRef.current) {
      const rect = canvasRef.current.getBoundingClientRect();
      brushCursorRef.current.style.left = `${e.clientX - rect.left}px`;
      brushCursorRef.current.style.top = `${e.clientY - rect.top}px`;
    }

    if (activeDoc) {
      window.dispatchEvent(
        new CustomEvent('photomaster-cursor-sync', {
          detail: {
            x: Math.round(norm.x * activeDoc.width),
            y: Math.round(norm.y * activeDoc.height),
          },
        })
      );
    }

    if (!activeDoc || !dragModeRef.current) {
      if (isSelectionTool(activeTool) && selection) {
        const inside = isPointInSelection(norm.x, norm.y, selection);
        setIsHoveringSelection((prev) => (prev === inside ? prev : inside));
      } else {
        setIsHoveringSelection((prev) => (prev ? false : prev));
      }
      return;
    }

    if (dragModeRef.current === 'pan') {
      setPan({
        x: dragStartRef.current.panX + (e.clientX - dragStartRef.current.clientX),
        y: dragStartRef.current.panY + (e.clientY - dragStartRef.current.clientY),
      });
      return;
    }

    if (dragModeRef.current === 'rotate-view' && rotateViewOriginRef.current) {
      const { centerX, centerY, startAngleDeg, baseRotationDeg } = rotateViewOriginRef.current;
      const curAngleDeg = (Math.atan2(e.clientY - centerY, e.clientX - centerX) * 180) / Math.PI;
      let nextDeg = (baseRotationDeg + (curAngleDeg - startAngleDeg)) % 360;
      if (nextDeg < 0) nextDeg += 360;
      if (e.shiftKey) {
        nextDeg = Math.round(nextDeg / 15) * 15;
      } else {
        nextDeg = Math.round(nextDeg);
      }
      setViewRotationDeg(nextDeg % 360);
      return;
    }

    if (dragModeRef.current === 'move-layer' && selectedLayer && activeDoc) {
      if (selectedLayer.locked || selectedLayer.lockFlags?.all || selectedLayer.lockFlags?.position) {
        dragModeRef.current = null;
        return;
      }
      const dx = norm.x - dragStartRef.current.normX;
      const dy = norm.y - dragStartRef.current.normY;
      const rawX = dragStartRef.current.layerX + dx;
      const rawY = dragStartRef.current.layerY + dy;
      const siblings = activeDoc.layers
        .filter((l) => l.id !== selectedLayer.id && l.visible)
        .map((l) => ({ id: l.id, x: l.x ?? 0.5, y: l.y ?? 0.5 }));
      const snapped = computeSmartSnap(rawX, rawY, siblings, {
        enabled: snapModes.enabled && !e.altKey,
        includeThirds: snapModes.showRuleOfThirds,
      });
      setActiveSmartGuides(snapped.guides);
      setLiveMoveDelta({
        dx: (snapped.x - dragStartRef.current.layerX) * activeDoc.width,
        dy: (snapped.y - dragStartRef.current.layerY) * activeDoc.height,
      });
      updateLayerProps(
        selectedLayer.id,
        {
          x: snapped.x,
          y: snapped.y,
        },
        false
      );
      return;
    }

    if (dragModeRef.current === 'move-selection' && dragStartRef.current.origSelection) {
      const dx = norm.x - dragStartRef.current.normX;
      const dy = norm.y - dragStartRef.current.normY;
      setSelection(translateSelectionRect(dragStartRef.current.origSelection, dx, dy));
      return;
    }

    if (dragModeRef.current === 'marquee') {
      const sx = dragStartRef.current.normX;
      const sy = dragStartRef.current.normY;
      let w = Math.abs(norm.x - sx);
      let h = Math.abs(norm.y - sy);
      if (e.shiftKey) {
        const s = Math.max(w, h);
        w = s;
        h = s;
      }
      setSelection({
        x: Math.min(sx, norm.x),
        y: Math.min(sy, norm.y),
        width: Math.max(0.01, w),
        height: Math.max(0.01, h),
        shape: activeTool === 'elliptical-marquee' ? 'ellipse' : 'rect',
      });
      return;
    }

    if (dragModeRef.current === 'lasso') {
      setDraftLassoPts((prev) => [...prev, { x: norm.x, y: norm.y }]);
      return;
    }

    if (dragModeRef.current === 'crop') {
      const sx = dragStartRef.current.normX;
      const sy = dragStartRef.current.normY;
      let w = Math.abs(norm.x - sx);
      let h = Math.abs(norm.y - sy);
      if (cropAspectRatio !== 'free') {
        const [arW, arH] = cropAspectRatio.split(':').map(Number);
        const docAr = activeDoc.width / Math.max(1, activeDoc.height);
        h = (w * docAr) / (arW / arH);
      }
      setDraftCropRect({ x: Math.min(sx, norm.x), y: Math.min(sy, norm.y), w, h });
      return;
    }

    if (dragModeRef.current === 'ruler') {
      setRulerLine((prev) => {
        if (!prev) return null;
        if (e.shiftKey) {
          const snapped = constrainRulerAngle(
            prev.x0,
            prev.y0,
            norm.x,
            norm.y,
            activeDoc.width,
            activeDoc.height
          );
          return { ...prev, x1: snapped.x, y1: snapped.y };
        }
        return { ...prev, x1: norm.x, y1: norm.y };
      });
      return;
    }

    if (dragModeRef.current === 'slice') {
      const sx = dragStartRef.current.normX;
      const sy = dragStartRef.current.normY;
      setDraftSliceRect({
        x: Math.min(sx, norm.x),
        y: Math.min(sy, norm.y),
        w: Math.max(0.01, Math.abs(norm.x - sx)),
        h: Math.max(0.01, Math.abs(norm.y - sy)),
      });
      return;
    }

    if (dragModeRef.current === 'paint' && isDrawingRef.current && strokeOverlayCanvasRef.current) {
      const octx = strokeOverlayCanvasRef.current.getContext('2d');
      if (!octx) return;
      const samples = extractCoalescedStylusSamples(e.nativeEvent);
      const rect = strokeOverlayCanvasRef.current.getBoundingClientRect();
      for (const s of samples) {
        const snx = Math.max(0, Math.min(1, (s.clientX - rect.left) / Math.max(1, rect.width)));
        const sny = Math.max(0, Math.min(1, (s.clientY - rect.top) / Math.max(1, rect.height)));
        const px = snx * strokeOverlayCanvasRef.current.width;
        const py = sny * strokeOverlayCanvasRef.current.height;
        const prev = lastStrokePtRef.current ?? { x: px, y: py };
        drawSpacedBrushDabs(octx, prev.x, prev.y, px, py, s.pressure);
        lastStrokePtRef.current = { x: px, y: py };
      }
      if (cloneShowOverlay && cloneAligned && cloneSource) {
        updateCloneGhostThumbnail(cloneSource.x, cloneSource.y);
      }
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const mode = dragModeRef.current;
    dragModeRef.current = null;
    if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }

    if (mode === 'move-layer') {
      setActiveSmartGuides([]);
      setLiveMoveDelta(null);
    }
    if (mode === 'marquee') {
      setIsMarqueeDragging(false);
    }
    if (mode === 'rotate-view') {
      rotateViewOriginRef.current = null;
      return;
    }
    if (mode === 'move-selection') {
      dragStartRef.current.origSelection = null;
      return;
    }
    if (mode === 'ruler' && rulerLine && activeDoc) {
      const dxPx = (rulerLine.x1 - rulerLine.x0) * activeDoc.width;
      const dyPx = (rulerLine.y1 - rulerLine.y0) * activeDoc.height;
      const dist = Math.hypot(dxPx, dyPx).toFixed(1);
      const angle = ((Math.atan2(dyPx, dxPx) * 180) / Math.PI).toFixed(1);
      showToast(`Ruler: ${dist} px · Δx ${dxPx.toFixed(0)} · Δy ${dyPx.toFixed(0)} · ${angle}°`);
      return;
    }
    if (mode === 'slice' && draftSliceRect && draftSliceRect.w > 0.02 && draftSliceRect.h > 0.02) {
      setSliceRects((prev) => [
        ...prev,
        { id: `sl-${Date.now()}-${prev.length}`, ...draftSliceRect },
      ]);
      setDraftSliceRect(null);
      showToast('Created export slice region');
      return;
    }
    if (mode === 'paint' && isDrawingRef.current) {
      isDrawingRef.current = false;
      lastStrokePtRef.current = null;
      commitStrokeOverlayToLayer();
      return;
    }

    if (mode === 'lasso' && draftLassoPts.length >= 3) {
      const xs = draftLassoPts.map((p) => p.x);
      const ys = draftLassoPts.map((p) => p.y);
      const minX = Math.min(...xs);
      const minY = Math.min(...ys);
      const sel: SelectionRect = {
        x: minX,
        y: minY,
        width: Math.max(0.01, Math.max(...xs) - minX),
        height: Math.max(0.01, Math.max(...ys) - minY),
        shape: 'lasso',
        points: draftLassoPts,
      };
      setSelection(sel);
      setDraftLassoPts([]);
      return;
    }

    if (mode === 'crop' && draftCropRect && draftCropRect.w > 0.03 && draftCropRect.h > 0.03) {
      applyCropRect({
        x: draftCropRect.x,
        y: draftCropRect.y,
        width: draftCropRect.w,
        height: draftCropRect.h,
      });
      setDraftCropRect(null);
      showToast('Applied crop region');
      return;
    }

    if (mode === 'gradient' && activeDoc) {
      const endNorm = clientToDocNorm(e.clientX, e.clientY);
      const out = document.createElement('canvas');
      out.width = renderSize.w;
      out.height = renderSize.h;
      const octx = out.getContext('2d');
      if (octx) {
        renderGradientOnContext(
          octx,
          out.width,
          out.height,
          { x: dragStartRef.current.normX, y: dragStartRef.current.normY },
          { x: endNorm.x, y: endNorm.y },
          gradientType,
          gradientColorMode,
          brushColor,
          backgroundColor
        );
        addLayer('paint', { name: 'Gradient Fill Layer', rasterDataUrl: out.toDataURL('image/png') });
      }
    }
  };

  if (!activeDoc) {
    return (
      <div
        data-testid="canvas-stage-viewport"
        style={{ touchAction: 'none' }}
        className="flex-1 flex items-center justify-center bg-zinc-200 dark:bg-[#19191b] text-zinc-500 text-xs"
      >
        Open or create a document to begin editing.
      </div>
    );
  }

  const activeUnit = activeDoc.displayUnit ?? 'px';
  const showBrushRing = shouldShowBrushCursorRing(activeTool, isPaintingMask);

  return (
    <div
      ref={viewportRef}
      data-testid="canvas-stage-viewport"
      data-tile-lod={tilePlan?.lod.label ?? '1:1 Full'}
      data-tile-saved-pct={tilePlan?.memoryReductionPct ?? 0}
      style={{
        touchAction: 'none',
        cursor: getUniversalToolCursorStyle(activeTool, {
          isMiddlePanning,
          isHoveringSelection,
          isAltHeld,
          isSpacePanHeld,
          isDraggingRotate: dragModeRef.current === 'rotate-view',
          isPaintingMask,
        }),
      }}
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragFileOver(true);
      }}
      onDragLeave={() => setIsDragFileOver(false)}
      onDrop={handleViewportDrop}
      onWheel={handleViewportWheel}
      onMouseDown={(e) => {
        if (e.button === 1) e.preventDefault();
      }}
      onAuxClick={(e) => {
        if (e.button === 1) e.preventDefault();
      }}
      onContextMenu={handleViewportContextMenu}
      onPointerDownCapture={handleViewportMiddlePanCapture}
      onPointerDown={handleViewportPointerDown}
      onPointerMove={handleViewportPointerMove}
      onPointerLeave={() => setCursorScreen(null)}
      onPointerUp={handleViewportPointerUp}
      onPointerCancel={handleViewportPointerUp}
      className={`relative isolate z-0 flex-1 min-h-0 min-w-0 overflow-hidden flex items-center justify-center select-none transition-colors ${
        canvasBackdrop === 'checker'
          ? 'alpha-checkerboard bg-[#202024]'
          : canvasBackdrop === 'neutral'
            ? 'bg-[#2c2d31]'
            : 'bg-zinc-300/80 dark:bg-[var(--ws-canvas)]'
      } ${showRulers && !compact ? 'pt-5 pl-5' : ''} ${
        isDragFileOver ? 'ring-2 ring-inset ring-sky-500' : ''
      }`}
    >
      {isMiddlePanning && (
        <div
          data-testid="middle-pan-indicator"
          className="pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 z-50 px-2.5 py-1 rounded bg-sky-500/90 text-white text-[11px] font-medium shadow-lg"
        >
          Pan Active · Release wheel to return
        </div>
      )}
      <CanvasInteractionHud
        {...deriveInteractionHudState({
          hasDoc: Boolean(activeDoc),
          isMiddlePanning,
          pan,
          zoom,
          viewRotationDeg,
          liveMoveDelta,
          draftCropRect,
          rulerLine,
          showBrushHud,
          brushSize,
          isMarqueeDragging,
          selection,
          freeTransformActive,
          selectedLayer,
          docWidth: activeDoc?.width ?? 1,
          docHeight: activeDoc?.height ?? 1,
        })}
        positionClass={showRulers && !compact ? 'top-7 left-7' : 'top-3 left-3'}
      />
      {/* Floating CAD Numeric Dimension HUD on Shape & Crop tools */}
      {(activeTool === 'shape' || activeTool === 'crop') && (
        <div
          data-testid="cad-dimension-hud"
          className="absolute top-7 right-4 z-30 flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-zinc-950/90 border border-cyan-500/40 text-[10px] text-zinc-100 shadow-lg backdrop-blur-md"
        >
          <label className="flex items-center gap-1">
            <span className="text-cyan-400">W</span>
            <input
              type="number"
              aria-label="CAD Width or Length"
              value={cadWidthPx}
              onChange={(e) => setCadWidthPx(Math.max(1, Number(e.target.value) || 1))}
              className="w-14 px-1 py-0.5 rounded bg-zinc-900 border border-zinc-700 font-mono-nums"
            />
          </label>
          <label className="flex items-center gap-1">
            <span className="text-cyan-400">H</span>
            <input
              type="number"
              aria-label="CAD Height"
              value={cadHeightPx}
              onChange={(e) => setCadHeightPx(Math.max(1, Number(e.target.value) || 1))}
              className="w-14 px-1 py-0.5 rounded bg-zinc-900 border border-zinc-700 font-mono-nums"
            />
          </label>
          <label className="flex items-center gap-1">
            <span className="text-cyan-400">∠</span>
            <input
              type="number"
              aria-label="CAD Angle"
              value={cadAngleDeg}
              onChange={(e) => setCadAngleDeg(Number(e.target.value) || 0)}
              className="w-12 px-1 py-0.5 rounded bg-zinc-900 border border-zinc-700 font-mono-nums"
            />
          </label>
        </div>
      )}

      {/* Floating Selection Quick Action Bar */}
      {selection && (
        <div
          onPointerDown={(e) => e.stopPropagation()}
          className="absolute bottom-3 left-1/2 -translate-x-1/2 z-30 flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-zinc-950/90 border border-zinc-700 text-[11px] text-zinc-100 shadow-lg backdrop-blur-md"
        >
          {isSelectionTool(activeTool) && (
            <span
              data-testid="selection-move-hint"
              className="px-1.5 py-0.5 rounded bg-zinc-800/80 text-zinc-300 text-[10px] font-medium select-none"
            >
              Drag / Arrows to move
            </span>
          )}
          <button
            type="button"
            onClick={() => setSelectAndMaskModalOpen(true)}
            className="px-2 py-0.5 rounded bg-sky-500 hover:bg-sky-400 text-zinc-950 font-semibold"
          >
            Select & Mask
          </button>
          <button
            type="button"
            onClick={() => void fillSelectionArea()}
            className="px-2 py-0.5 rounded bg-zinc-800 hover:bg-zinc-700 text-zinc-200"
          >
            Fill
          </button>
          <button
            type="button"
            onClick={() => setSelection(null)}
            className="px-2 py-0.5 rounded bg-zinc-800 hover:bg-zinc-700 text-zinc-400"
          >
            Deselect
          </button>
        </div>
      )}

      <div
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={() => {
          if (!dragModeRef.current) setIsHoveringSelection(false);
        }}
        style={{
          transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom}) rotate(${viewRotationDeg}deg)`,
          transformOrigin: 'center center',
          cursor: getUniversalToolCursorStyle(activeTool, {
            isMiddlePanning,
            isHoveringSelection,
            isAltHeld,
            isSpacePanHeld,
            isDraggingRotate: dragModeRef.current === 'rotate-view',
            isPaintingMask,
          }),
        }}
        className="relative inline-flex items-center justify-center shadow-[0_18px_48px_rgba(0,0,0,0.45)] ring-1 ring-white/10 alpha-checkerboard touch-none"
      >
        <canvas
          ref={canvasRef}
          width={activeDoc.width}
          height={activeDoc.height}
          className="block max-w-[82vw] max-h-[76vh] w-auto h-auto"
        />

        {/* Before / After Split Compare Overlay */}
        {comparisonMode === 'split' && (
          <>
            <div
              className="pointer-events-none absolute inset-0 overflow-hidden"
              style={{ clipPath: `inset(0 ${100 - splitPosition}% 0 0)` }}
            >
              <canvas
                ref={beforeCanvasRef}
                width={activeDoc.width}
                height={activeDoc.height}
                className="w-full h-full object-contain"
              />
            </div>
            <div
              onPointerDown={(e) => {
                e.stopPropagation();
                const startX = e.clientX;
                const startPos = splitPosition;
                const width = e.currentTarget.parentElement?.getBoundingClientRect().width || 400;
                const onMove = (me: PointerEvent) => {
                  const pct = startPos + ((me.clientX - startX) / width) * 100;
                  setSplitPosition(Math.max(2, Math.min(98, pct)));
                };
                const onUp = () => {
                  window.removeEventListener('pointermove', onMove);
                  window.removeEventListener('pointerup', onUp);
                };
                window.addEventListener('pointermove', onMove);
                window.addEventListener('pointerup', onUp);
              }}
              style={{ left: `${splitPosition}%` }}
              className="absolute top-0 bottom-0 w-0.5 bg-sky-400 shadow-[0_0_8px_rgba(56,189,248,0.8)] cursor-ew-resize z-20"
            />
            <span className="pointer-events-none absolute top-2 left-2 z-20 px-1.5 py-0.5 rounded-xs bg-zinc-950/80 border border-white/10 text-[9px] font-mono-nums uppercase tracking-wider text-zinc-200">
              Before
            </span>
            <span className="pointer-events-none absolute top-2 right-2 z-20 px-1.5 py-0.5 rounded-xs bg-zinc-950/80 border border-sky-500/40 text-[9px] font-mono-nums uppercase tracking-wider text-sky-300">
              After
            </span>
          </>
        )}

        {/* Active Stroke Overlay Canvas */}
        <canvas
          ref={strokeOverlayCanvasRef}
          width={renderSize.w}
          height={renderSize.h}
          className="pointer-events-none absolute inset-0 w-full h-full"
        />

        {/* Pixel Grid Overlay */}
        {showGrid && (
          <div
            className="pointer-events-none absolute inset-0 opacity-25"
            style={{
              backgroundImage:
                'linear-gradient(to right, rgba(148,163,184,0.6) 1px, transparent 1px), linear-gradient(to bottom, rgba(148,163,184,0.6) 1px, transparent 1px)',
              backgroundSize: '32px 32px',
            }}
          />
        )}

        {/* Live Smart Snap Alignment Guides during layer drag */}
        {activeSmartGuides.length > 0 && (
          <div data-testid="smart-snap-guides-overlay" className="pointer-events-none absolute inset-0 z-25">
            {activeSmartGuides.map((g, i) => (
              <div
                key={`${g.axis}-${g.position}-${i}`}
                style={
                  g.axis === 'x'
                    ? { left: `${g.position * 100}%`, top: 0, bottom: 0, width: 1 }
                    : { top: `${g.position * 100}%`, left: 0, right: 0, height: 1 }
                }
                className="absolute bg-fuchsia-400/90 shadow-[0_0_6px_rgba(232,121,249,0.75)]"
              />
            ))}
          </div>
        )}

        {/* Interactive Ruler Measurement Line Overlay */}
        {rulerLine && activeDoc && (
          <div data-testid="ruler-measure-overlay" className="pointer-events-none absolute inset-0 z-25">
            <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="w-full h-full">
              <line
                x1={rulerLine.x0 * 100}
                y1={rulerLine.y0 * 100}
                x2={rulerLine.x1 * 100}
                y2={rulerLine.y1 * 100}
                stroke="rgba(0,0,0,0.65)"
                strokeWidth="0.9"
                vectorEffect="non-scaling-stroke"
              />
              <line
                x1={rulerLine.x0 * 100}
                y1={rulerLine.y0 * 100}
                x2={rulerLine.x1 * 100}
                y2={rulerLine.y1 * 100}
                stroke="#f59e0b"
                strokeWidth="1.25"
                strokeDasharray="4 2"
                vectorEffect="non-scaling-stroke"
              />
            </svg>
            <span
              style={{ left: `${rulerLine.x0 * 100}%`, top: `${rulerLine.y0 * 100}%` }}
              className="absolute -translate-x-1/2 -translate-y-1/2 w-2.5 h-2.5 rounded-full border border-sky-400 bg-zinc-950/80 shadow"
            />
            <span
              style={{ left: `${rulerLine.x1 * 100}%`, top: `${rulerLine.y1 * 100}%` }}
              className="absolute -translate-x-1/2 -translate-y-1/2 w-2.5 h-2.5 rounded-full border border-sky-300 bg-sky-500/80 shadow"
            />
            <div
              style={{
                left: `${((rulerLine.x0 + rulerLine.x1) * 0.5) * 100}%`,
                top: `${((rulerLine.y0 + rulerLine.y1) * 0.5) * 100}%`,
              }}
              className="absolute -translate-x-1/2 -translate-y-6 px-1.5 py-0.5 rounded bg-zinc-950/92 border border-sky-500/70 text-[10px] font-mono-nums text-sky-300 whitespace-nowrap shadow-md"
            >
              {formatRulerCoord(
                Math.hypot(
                  (rulerLine.x1 - rulerLine.x0) * activeDoc.width,
                  (rulerLine.y1 - rulerLine.y0) * activeDoc.height
                ),
                activeUnit,
                activeDoc.dpi ?? 300
              )}{' '}
              ·{' '}
              {(
                (Math.atan2(
                  (rulerLine.y1 - rulerLine.y0) * activeDoc.height,
                  (rulerLine.x1 - rulerLine.x0) * activeDoc.width
                ) *
                  180) /
                Math.PI
              ).toFixed(1)}
              °
            </div>
          </div>
        )}

        {/* Export Slice Overlay */}
        {(sliceRects.length > 0 || draftSliceRect) && (
          <div data-testid="slice-overlay" className="pointer-events-none absolute inset-0 z-20">
            {[...sliceRects, ...(draftSliceRect ? [{ id: 'draft', ...draftSliceRect }] : [])].map((sl, i) => (
              <div
                key={sl.id}
                style={{
                  left: `${sl.x * 100}%`,
                  top: `${sl.y * 100}%`,
                  width: `${sl.w * 100}%`,
                  height: `${sl.h * 100}%`,
                }}
                className="absolute border border-dashed border-sky-400 bg-sky-500/10"
              >
                <span className="absolute top-0 left-0 px-1 py-0 text-[9px] font-mono bg-sky-500 text-zinc-950 font-semibold">
                  {String(i + 1).padStart(2, '0')}
                </span>
              </div>
            ))}
          </div>
        )}

        {/* Live Brush Symmetry Radial Guide Preview */}
        {showBrushRing && brushSymmetryCount > 1 && (
          <svg
            data-testid="brush-symmetry-overlay"
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            className="pointer-events-none absolute inset-0 w-full h-full z-15 opacity-55"
          >
            {Array.from({ length: Math.min(12, brushSymmetryCount) }).map((_, idx) => {
              const angle = (idx * Math.PI) / Math.min(12, brushSymmetryCount);
              const dx = Math.cos(angle) * 70;
              const dy = Math.sin(angle) * 70;
              return (
                <line
                  key={idx}
                  x1={50 - dx}
                  y1={50 - dy}
                  x2={50 + dx}
                  y2={50 + dy}
                  stroke="#38bdf8"
                  strokeWidth="0.35"
                  strokeDasharray="1.5 1.5"
                />
              );
            })}
          </svg>
        )}

        {/* CAD Reference Lines, Interactive Draggable Guides & Custom Origin Marker */}
        {snapModes.showReferenceLines && (
          <div data-testid="reference-lines-overlay" className="pointer-events-none absolute inset-0 z-10">
            {snapModes.showCenterAxes && (
              <>
                <div className="absolute left-1/2 top-0 bottom-0 w-px bg-cyan-400/50" />
                <div className="absolute top-1/2 left-0 right-0 h-px bg-cyan-400/50" />
              </>
            )}
            {snapModes.showRuleOfThirds && (
              <>
                <div className="absolute left-1/3 top-0 bottom-0 w-px bg-sky-400/40" />
                <div className="absolute left-2/3 top-0 bottom-0 w-px bg-sky-400/40" />
                <div className="absolute top-1/3 left-0 right-0 h-px bg-sky-400/40" />
                <div className="absolute top-2/3 left-0 right-0 h-px bg-sky-400/40" />
              </>
            )}
            {(Math.abs(rulerOrigin.x) > 0.001 || Math.abs(rulerOrigin.y) > 0.001) && (
              <div
                data-testid="ruler-origin-marker"
                style={{ left: `${rulerOrigin.x * 100}%`, top: `${rulerOrigin.y * 100}%` }}
                className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 w-3.5 h-3.5"
              >
                <div className="absolute inset-x-0 top-1/2 h-px bg-[#4a9eff]" />
                <div className="absolute inset-y-0 left-1/2 w-px bg-[#4a9eff]" />
                <div className="absolute inset-0.5 rounded-full border border-[#4a9eff]/80" />
              </div>
            )}
            {(activeDoc.guides ?? []).map((g) => {
              const isDraggingThis = draggingGuide?.id === g.id;
              const livePos = isDraggingThis ? draggingGuide.norm : g.position;
              const isOutside = isDraggingThis && draggingGuide.outside;
              const isLocked = guidesLocked || Boolean(g.locked);
              const dim = g.axis === 'h' ? activeDoc.height : activeDoc.width;
              const orig = g.axis === 'h' ? rulerOrigin.y : rulerOrigin.x;
              return (
                <div
                  key={g.id}
                  data-testid="canvas-guide-line"
                  role="separator"
                  aria-orientation={g.axis === 'h' ? 'horizontal' : 'vertical'}
                  aria-label={`${g.axis === 'h' ? 'Horizontal' : 'Vertical'} Guide`}
                  title={
                    isLocked
                      ? `Locked guide (${formatRulerCoord((g.position - orig) * dim, activeUnit, activeDoc.dpi ?? 300)})`
                      : `Drag to move (Shift snaps to ruler ticks · drag off canvas to delete · double-click to edit)`
                  }
                  onPointerDown={(e) => {
                    if (e.button !== 0 || isLocked) return;
                    e.stopPropagation();
                    const container = e.currentTarget.parentElement;
                    if (!container) return;
                    const rect = container.getBoundingClientRect();
                    const onMove = (me: PointerEvent) => {
                      let next =
                        g.axis === 'h'
                          ? (me.clientY - rect.top) / Math.max(1, rect.height)
                          : (me.clientX - rect.left) / Math.max(1, rect.width);
                      const outside = next < 0 || next > 1;
                      if (!outside && me.shiftKey) {
                        const scale =
                          g.axis === 'h'
                            ? rect.height / Math.max(1, activeDoc.height)
                            : rect.width / Math.max(1, activeDoc.width);
                        next = snapNormToRulerTick(
                          next,
                          dim,
                          scale,
                          orig,
                          activeUnit,
                          activeDoc.dpi ?? 300
                        );
                      }
                      const clamped = Math.max(0.005, Math.min(0.995, next));
                      setDraggingGuide({ id: g.id, axis: g.axis, norm: clamped, outside });
                      if (!outside) {
                        updateCanvasGuide(g.id, clamped);
                      }
                    };
                    const onUp = (ue: PointerEvent) => {
                      window.removeEventListener('pointermove', onMove);
                      window.removeEventListener('pointerup', onUp);
                      const finalNorm =
                        g.axis === 'h'
                          ? (ue.clientY - rect.top) / Math.max(1, rect.height)
                          : (ue.clientX - rect.left) / Math.max(1, rect.width);
                      if (finalNorm < 0 || finalNorm > 1) {
                        removeCanvasGuide(g.id);
                        showToast('Removed guide');
                      }
                      setDraggingGuide(null);
                    };
                    window.addEventListener('pointermove', onMove);
                    window.addEventListener('pointerup', onUp);
                  }}
                  onDoubleClick={(e) => {
                    e.stopPropagation();
                    if (isLocked) return;
                    setNewGuideModal({
                      open: true,
                      axis: g.axis,
                      norm: g.position,
                      editingGuideId: g.id,
                    });
                  }}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setGuideMenu({ x: e.clientX, y: e.clientY, id: g.id, axis: g.axis, norm: g.position });
                  }}
                  style={
                    g.axis === 'h'
                      ? { top: `${livePos * 100}%`, left: 0, right: 0, height: 7, marginTop: -3 }
                      : { left: `${livePos * 100}%`, top: 0, bottom: 0, width: 7, marginLeft: -3 }
                  }
                  className={`pointer-events-auto absolute group ${
                    isLocked
                      ? 'cursor-default'
                      : g.axis === 'h'
                        ? 'cursor-ns-resize'
                        : 'cursor-ew-resize'
                  }`}
                >
                  <div
                    className={`absolute ${
                      g.axis === 'h'
                        ? 'left-0 right-0 top-[3px] h-px'
                        : 'top-0 bottom-0 left-[3px] w-px'
                    } ${
                      isOutside
                        ? 'bg-rose-500/80'
                        : isDraggingThis
                          ? 'bg-cyan-300 shadow-[0_0_6px_rgba(34,211,238,0.9)]'
                          : isLocked
                            ? 'bg-cyan-400/50'
                            : 'bg-cyan-400/85 group-hover:bg-cyan-200'
                    }`}
                  />
                  {isDraggingThis && (
                    <span
                      style={g.axis === 'h' ? { top: 8, left: 10 } : { left: 8, top: 10 }}
                      className={`absolute px-1.5 py-0.5 rounded-xs text-[9px] font-mono-nums whitespace-nowrap shadow border ${
                        isOutside
                          ? 'bg-rose-950/95 border-rose-500/80 text-rose-200'
                          : 'bg-[#1e1e1e]/95 border-cyan-500/70 text-cyan-200'
                      }`}
                    >
                      {isOutside
                        ? 'Release to delete'
                        : `${g.axis === 'h' ? 'Y' : 'X'}: ${formatRulerCoord(
                            (livePos - orig) * dim,
                            activeUnit,
                            activeDoc.dpi ?? 300
                          )}`}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* Quick Mask Rubylith Overlay */}
        {quickMaskMode && (
          <div className="pointer-events-none absolute inset-0 bg-rose-500/20 mix-blend-multiply" />
        )}

        {/* Artboard Focus Pills */}
        {(activeDoc.artboards ?? []).map((ab) => (
          <button
            key={ab.id}
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              selectArtboard(ab.id);
            }}
            onDoubleClick={(e) => {
              e.stopPropagation();
              selectArtboard(ab.id);
              const targetScale = Math.max(
                0.5,
                Math.min(
                  3,
                  Math.min(activeDoc.width / Math.max(1, ab.width), activeDoc.height / Math.max(1, ab.height)) *
                    0.85
                )
              );
              setZoom(targetScale);
              showToast(`Focused Artboard "${ab.name}"`);
            }}
            style={{
              left: `${(ab.x / Math.max(1, activeDoc.width)) * 100}%`,
              top: `${Math.max(0, (ab.y / Math.max(1, activeDoc.height)) * 100)}%`,
            }}
            className={`absolute -translate-y-full px-1.5 py-0.5 rounded-t text-[9px] font-medium border ${
              activeDoc.activeArtboardId === ab.id
                ? 'bg-sky-500 text-white border-sky-400'
                : 'bg-zinc-900/80 text-zinc-200 border-zinc-700'
            }`}
          >
            {ab.name}
          </button>
        ))}

        {/* Draft Lasso Preview while dragging */}
        {draftLassoPts.length >= 2 && (
          <svg
            className="pointer-events-none absolute inset-0 h-full w-full"
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
          >
            <polyline
              points={draftLassoPts.map((pt) => `${pt.x * 100},${pt.y * 100}`).join(' ')}
              fill="rgba(56,189,248,0.12)"
              stroke="rgba(0,0,0,0.85)"
              strokeWidth="1.5"
              vectorEffect="non-scaling-stroke"
            />
            <polyline
              points={draftLassoPts.map((pt) => `${pt.x * 100},${pt.y * 100}`).join(' ')}
              fill="none"
              stroke="#ffffff"
              strokeWidth="1.5"
              strokeDasharray="6 6"
              className="marching-ants-stroke"
              vectorEffect="non-scaling-stroke"
            />
          </svg>
        )}

        {/* Active Selection Marching Ants (non-destructive UI overlay) */}
        {selection && (
          <div className="pointer-events-none absolute inset-0 overflow-hidden">
            {selection.maskDataUrl && (
              <img
                src={selection.maskDataUrl}
                alt=""
                aria-hidden="true"
                style={{
                  transform:
                    selection.maskOffsetX || selection.maskOffsetY
                      ? `translate(${(selection.maskOffsetX ?? 0) * 100}%, ${(selection.maskOffsetY ?? 0) * 100}%)`
                      : undefined,
                }}
                className="absolute inset-0 h-full w-full object-fill opacity-75"
              />
            )}
            {selection.shape === 'lasso' && selection.points && selection.points.length >= 3 ? (
              <svg
                className="absolute inset-0 h-full w-full"
                viewBox="0 0 100 100"
                preserveAspectRatio="none"
              >
                <polygon
                  points={selection.points.map((pt) => `${pt.x * 100},${pt.y * 100}`).join(' ')}
                  fill="none"
                  stroke="rgba(0,0,0,0.85)"
                  strokeWidth="1.5"
                  vectorEffect="non-scaling-stroke"
                />
                <polygon
                  points={selection.points.map((pt) => `${pt.x * 100},${pt.y * 100}`).join(' ')}
                  fill="none"
                  stroke="#ffffff"
                  strokeWidth="1.5"
                  strokeDasharray="6 6"
                  className="marching-ants-stroke"
                  vectorEffect="non-scaling-stroke"
                />
              </svg>
            ) : (
              <svg
                className="absolute"
                style={{
                  left: `${selection.x * 100}%`,
                  top: `${selection.y * 100}%`,
                  width: `${selection.width * 100}%`,
                  height: `${selection.height * 100}%`,
                }}
                viewBox="0 0 100 100"
                preserveAspectRatio="none"
              >
                {selection.shape === 'ellipse' ? (
                  <>
                    <ellipse cx="50" cy="50" rx="49.5" ry="49.5" fill="none" stroke="rgba(0,0,0,0.85)" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
                    <ellipse cx="50" cy="50" rx="49.5" ry="49.5" fill="none" stroke="#ffffff" strokeWidth="1.5" strokeDasharray="6 6" className="marching-ants-stroke" vectorEffect="non-scaling-stroke" />
                  </>
                ) : (
                  <>
                    <rect x="0.5" y="0.5" width="99" height="99" fill="none" stroke="rgba(0,0,0,0.85)" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
                    <rect x="0.5" y="0.5" width="99" height="99" fill="none" stroke="#ffffff" strokeWidth="1.5" strokeDasharray="6 6" className="marching-ants-stroke" vectorEffect="non-scaling-stroke" />
                  </>
                )}
              </svg>
            )}
          </div>
        )}

        {/* Draft Crop Overlay */}
        {draftCropRect && (
          <div
            className="pointer-events-none absolute border-2 border-sky-400 bg-sky-400/10"
            style={{
              left: `${draftCropRect.x * 100}%`,
              top: `${draftCropRect.y * 100}%`,
              width: `${draftCropRect.w * 100}%`,
              height: `${draftCropRect.h * 100}%`,
            }}
          />
        )}

        {activeTool === 'crop' && (
          <div
            onPointerDown={(e) => e.stopPropagation()}
            className="absolute bottom-2 left-1/2 -translate-x-1/2 z-30 flex items-center gap-1.5 px-2 py-1 rounded bg-zinc-900/95 border border-zinc-700 text-[11px] text-zinc-100 shadow-lg"
          >
            <span className="text-sky-300 font-medium px-1">Crop</span>
            <button
              type="button"
              onClick={() => {
                if (draftCropRect && draftCropRect.w > 0.03 && draftCropRect.h > 0.03) {
                  applyCropRect({
                    x: draftCropRect.x,
                    y: draftCropRect.y,
                    width: draftCropRect.w,
                    height: draftCropRect.h,
                  });
                  setDraftCropRect(null);
                  showToast('Applied crop region');
                } else {
                  applyCropRect({ x: 0.05, y: 0.05, width: 0.9, height: 0.9 });
                  showToast('Applied crop region');
                }
              }}
              className="px-2 py-0.5 rounded bg-sky-600 hover:bg-sky-500 text-white font-medium"
            >
              Apply Crop
            </button>
            <button
              type="button"
              onClick={() => {
                setDraftCropRect(null);
                setActiveTool('move');
              }}
              className="px-2 py-0.5 rounded bg-zinc-800 hover:bg-zinc-700 text-zinc-300"
            >
              Cancel
            </button>
          </div>
        )}

        {/* Interactive 4-Corner Perspective Crop Quad Overlay */}
        {activeTool === 'perspective-crop' && (
          <div className="pointer-events-none absolute inset-0 z-20">
            <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="w-full h-full">
              <polygon
                points={`${perspQuad.tl.x * 100},${perspQuad.tl.y * 100} ${perspQuad.tr.x * 100},${perspQuad.tr.y * 100} ${perspQuad.br.x * 100},${perspQuad.br.y * 100} ${perspQuad.bl.x * 100},${perspQuad.bl.y * 100}`}
                fill="rgba(56,189,248,0.12)"
                stroke="#38bdf8"
                strokeWidth="0.6"
              />
            </svg>
            {(['tl', 'tr', 'br', 'bl'] as const).map((corner) => (
              <button
                key={corner}
                type="button"
                aria-label={`Perspective pin ${corner}`}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  const onMove = (me: PointerEvent) => {
                    const n = clientToDocNorm(me.clientX, me.clientY);
                    setPerspQuad((q) => ({ ...q, [corner]: n }));
                  };
                  const onUp = () => {
                    window.removeEventListener('pointermove', onMove);
                    window.removeEventListener('pointerup', onUp);
                    updateTransform({ perspectiveQuad: perspQuad }, 'Perspective Crop');
                  };
                  window.addEventListener('pointermove', onMove);
                  window.addEventListener('pointerup', onUp);
                }}
                style={{ left: `${perspQuad[corner].x * 100}%`, top: `${perspQuad[corner].y * 100}%` }}
                className="pointer-events-auto absolute -translate-x-1/2 -translate-y-1/2 w-3 h-3 rounded-full bg-sky-400 border-2 border-zinc-950 cursor-move"
              />
            ))}
          </div>
        )}

        {/* Interactive Free Transform Bounding Box with 8 resize handles & rotation handle */}
        {freeTransformActive && selectedLayer && activeDoc && (
          <FreeTransformOverlay
            layer={selectedLayer}
            docWidth={activeDoc.width}
            docHeight={activeDoc.height}
            onUpdate={(patch, commit) => updateLayerProps(selectedLayer.id, patch, commit)}
            onCommit={() => {
              updateLayerProps(
                selectedLayer.id,
                {
                  x: selectedLayer.x,
                  y: selectedLayer.y,
                  width: selectedLayer.width,
                  height: selectedLayer.height,
                  rotation: selectedLayer.rotation,
                },
                true
              );
              setFreeTransformActive(false);
            }}
            onCancel={(orig) => {
              updateLayerProps(selectedLayer.id, orig, false);
              setFreeTransformActive(false);
            }}
          />
        )}

        {/* Count Tool Markers */}
        {countMarkers.map((m) => (
          <span
            key={m.id}
            data-testid="count-marker-pin"
            style={{ left: `${m.x * 100}%`, top: `${m.y * 100}%` }}
            className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 w-5 h-5 rounded-full bg-sky-600 text-white text-[10px] font-bold flex items-center justify-center shadow-md border border-zinc-950"
          >
            {m.index}
          </span>
        ))}

        {/* Note Tool Pins */}
        {notePins.map((pin) => (
          <span
            key={pin.id}
            data-testid="canvas-note-pin"
            title={pin.text}
            style={{ left: `${pin.x * 100}%`, top: `${pin.y * 100}%` }}
            className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 px-1.5 py-0.5 rounded bg-yellow-300 text-zinc-950 text-[9px] font-bold shadow-md border border-sky-700"
          >
            {pin.text}
          </span>
        ))}

        {/* Color Sampler Probe Pins */}
        {colorSamplerProbes.map((probe, idx) => (
          <div
            key={probe.id}
            style={{ left: `${probe.x * 100}%`, top: `${probe.y * 100}%` }}
            className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 px-1 py-0.5 rounded bg-zinc-950/85 border border-sky-400 text-[9px] font-mono-nums text-sky-300"
          >
            #{idx + 1} {probe.hex}
          </div>
        ))}

        {/* Floating Brush Cursor with Clone Source Ghost Overlay */}
        {showBrushRing && (
          <div
            ref={brushCursorRef}
            style={{
              width: `${Math.max(10, brushSize)}px`,
              height: `${Math.max(10, brushSize)}px`,
            }}
            className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/90 shadow-[0_0_0_1px_rgba(0,0,0,0.6)] overflow-hidden z-30 hidden sm:block"
          >
            {cloneShowOverlay &&
              cloneGhostUrl &&
              (activeTool === 'clone-stamp' || activeTool === 'healing' || activeTool === 'healing-brush') && (
                <img
                  data-testid="clone-source-ghost-preview"
                  src={cloneGhostUrl}
                  alt="Clone Source Ghost"
                  className="w-full h-full object-cover opacity-45"
                />
              )}
          </div>
        )}

        {/* Interactive On-Canvas Shape / Path Vertex Editing Overlay */}
        {(() => {
          const activeShapeForVertex =
            (editingShapeLayerId
              ? activeDoc.layers.find((l) => l.id === editingShapeLayerId && l.type === 'shape')
              : null) ??
            (activeTool === 'direct-select' ||
            activeTool === 'add-anchor' ||
            activeTool === 'delete-anchor' ||
            activeTool === 'convert-point'
              ? activeDoc.layers.find(
                  (l) => l.id === activeDoc.selectedLayerId && l.type === 'shape'
                )
              : null);
          if (!activeShapeForVertex) return null;
          const vertices =
            activeShapeForVertex.shapeVertices && activeShapeForVertex.shapeVertices.length >= 2
              ? activeShapeForVertex.shapeVertices
              : convertShapeLayerToVertices(activeShapeForVertex);
          const closed =
            activeShapeForVertex.shapeClosed ?? activeShapeForVertex.shapeKind !== 'line';
          return (
            <VertexPathEditor
              vertices={vertices}
              closed={closed}
              docWidth={activeDoc.width}
              docHeight={activeDoc.height}
              activeTool={activeTool}
              selectedVertexIndex={selectedVertexIndex}
              onSelectVertex={setSelectedVertexIndex}
              onChangeVertices={(nextVerts, commit) =>
                updateShapeVertices(activeShapeForVertex.id, nextVerts, commit, closed)
              }
              onResetShape={() => {
                updateLayerProps(
                  activeShapeForVertex.id,
                  { shapeVertices: undefined },
                  true
                );
                setSelectedVertexIndex(null);
              }}
              onDone={() => {
                setEditingShapeLayerId(null);
                setSelectedVertexIndex(null);
              }}
              label={`Vertices: ${activeShapeForVertex.name}`}
            />
          );
        })()}
      </div>

      {/* Photoshop-grade HiDPI Interactive Rulers (positioned after document canvas so querySelector('canvas') hits main canvas) */}
      {showRulers && !compact && (
        <CanvasRulers
          metrics={canvasMetrics}
          docWidth={activeDoc.width}
          docHeight={activeDoc.height}
          dpi={activeDoc.dpi ?? 300}
          unit={activeUnit}
          origin={rulerOrigin}
          cursorScreen={cursorScreen}
          guidesVisible={snapModes.showReferenceLines}
          guidesLocked={guidesLocked}
          onCycleUnit={() => {
            const idx = UNIT_CYCLE.indexOf(activeUnit);
            setActiveDocumentUnit(UNIT_CYCLE[(idx + 1) % UNIT_CYCLE.length]);
          }}
          onSelectUnit={(u) => {
            setActiveDocumentUnit(u);
            showToast(`Ruler unit set to ${u.toUpperCase()}`);
          }}
          onOriginChange={(next) => {
            setRulerOrigin(next);
            showToast(
              `Ruler origin set to ${formatRulerCoord(next.x * activeDoc.width, activeUnit, activeDoc.dpi ?? 300)}, ${formatRulerCoord(next.y * activeDoc.height, activeUnit, activeDoc.dpi ?? 300)}`
            );
          }}
          onResetOrigin={() => {
            setRulerOrigin({ x: 0, y: 0 });
            showToast('Ruler origin reset to (0, 0)');
          }}
          onAddGuide={(axis, norm) => {
            addCanvasGuide(axis, norm);
            if (!snapModes.showReferenceLines) {
              toggleSnapModeFlag('showReferenceLines');
            }
            const dim = axis === 'h' ? activeDoc.height : activeDoc.width;
            const orig = axis === 'h' ? rulerOrigin.y : rulerOrigin.x;
            showToast(
              `Added ${axis === 'h' ? 'horizontal' : 'vertical'} guide at ${formatRulerCoord(
                (norm - orig) * dim,
                activeUnit,
                activeDoc.dpi ?? 300
              )}`
            );
          }}
          onOpenNewGuideModal={(axis, norm) => {
            setNewGuideModal({ open: true, axis, norm, editingGuideId: null });
          }}
          onToggleGuidesVisible={() => {
            toggleSnapModeFlag('showReferenceLines');
          }}
          onToggleGuidesLocked={() => {
            setGuidesLocked((prev) => {
              const next = !prev;
              showToast(next ? 'Guides locked' : 'Guides unlocked');
              window.dispatchEvent(new CustomEvent('photomaster-guides-lock-sync', { detail: next }));
              return next;
            });
          }}
          onClearGuides={clearCanvasGuides}
          onHideRulers={() => setShowRulers(false)}
        />
      )}

      {/* Compact Canvas Workspace ① Control Strip (Zoom / Fit / Rotate View / Backdrop / Split / Guides / Grid / Rulers / Fullscreen) */}
      {!compact && (
        <div
          data-testid="canvas-viewport-hud"
          aria-label="Canvas Viewport Controls"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => e.stopPropagation()}
          className="absolute bottom-2.5 right-2.5 max-w-[calc(100%-20px)] z-30 flex items-center gap-0.5 px-1 py-1 rounded-sm bg-[var(--ws-header)]/90 border border-[var(--ws-border)] text-[10px] text-[var(--ws-muted)] shadow-lg backdrop-blur-sm select-none overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {!hudCollapsed && (
            <>
              <button
                type="button"
                aria-label="Canvas Zoom Out"
                title="Zoom Out"
                onClick={() => setZoom(Math.max(0.1, Number((zoom / 1.25).toFixed(2))))}
                className="w-6 h-6 rounded-xs flex items-center justify-center hover:bg-[var(--ws-hover)] hover:text-[var(--ws-text)] transition-colors"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                title="Reset Zoom to 100%"
                onClick={() => {
                  setZoom(1);
                  setPan({ x: 0, y: 0 });
                }}
                className="min-w-10 h-6 px-1 rounded-xs font-mono-nums text-[10px] text-[var(--ws-text)] hover:bg-[var(--ws-hover)] hover:text-sky-400 transition-colors"
              >
                {Math.round(zoom * 100)}%
              </button>
              <button
                type="button"
                aria-label="Canvas Zoom In"
                title="Zoom In"
                onClick={() => setZoom(Math.min(8, Number((zoom * 1.25).toFixed(2))))}
                className="w-6 h-6 rounded-xs flex items-center justify-center hover:bg-[var(--ws-hover)] hover:text-[var(--ws-text)] transition-colors"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                aria-label="Fit Canvas to Workspace"
                title="Fit to Screen"
                onClick={handleFitToViewport}
                className="w-6 h-6 rounded-xs flex items-center justify-center hover:bg-[var(--ws-hover)] hover:text-[var(--ws-text)] transition-colors"
              >
                <Scan className="w-3.5 h-3.5" />
              </button>

              <span aria-hidden="true" className="w-px h-3.5 bg-[var(--ws-border)] mx-0.5" />

              <button
                type="button"
                aria-label="Rotate View Left"
                title="Rotate View -15° (Non-destructive)"
                onClick={() => setViewRotationDeg((d) => ((d - 15 + 360) % 360))}
                className="w-6 h-6 rounded-xs flex items-center justify-center hover:bg-[var(--ws-hover)] hover:text-[var(--ws-text)] transition-colors"
              >
                <RotateCcw className="w-3 h-3" />
              </button>
              {viewRotationDeg !== 0 && (
                <button
                  type="button"
                  title="Reset View Rotation (0°)"
                  onClick={() => setViewRotationDeg(0)}
                  className="px-1 h-6 rounded-xs font-mono-nums text-[10px] text-sky-400 bg-sky-500/15 hover:bg-sky-500/25 transition-colors"
                >
                  {viewRotationDeg}°
                </button>
              )}
              <button
                type="button"
                aria-label="Rotate View Right"
                title="Rotate View +15° (Non-destructive)"
                onClick={() => setViewRotationDeg((d) => (d + 15) % 360)}
                className="w-6 h-6 rounded-xs flex items-center justify-center hover:bg-[var(--ws-hover)] hover:text-[var(--ws-text)] transition-colors"
              >
                <RotateCw className="w-3 h-3" />
              </button>

              <span aria-hidden="true" className="w-px h-3.5 bg-[var(--ws-border)] mx-0.5" />

              <button
                type="button"
                aria-label={`Canvas Backdrop: ${canvasBackdrop}`}
                title={`Backdrop: ${canvasBackdrop === 'dark' ? 'Dark' : canvasBackdrop === 'neutral' ? 'Neutral Gray' : 'Transparency Grid'} (click to cycle)`}
                onClick={cycleBackdrop}
                className={`h-6 px-1.5 rounded-xs flex items-center gap-1 transition-colors ${
                  canvasBackdrop === 'checker'
                    ? 'bg-sky-500/20 text-sky-400'
                    : 'hover:bg-[var(--ws-hover)] hover:text-[var(--ws-text)]'
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`w-2.5 h-2.5 rounded-[2px] border border-[var(--ws-border-strong)] ${
                    canvasBackdrop === 'checker'
                      ? 'alpha-checkerboard'
                      : canvasBackdrop === 'neutral'
                        ? 'bg-[#4f5259]'
                        : 'bg-[#141416]'
                  }`}
                />
                <span className="hidden sm:inline capitalize">{canvasBackdrop === 'checker' ? 'Alpha' : canvasBackdrop === 'neutral' ? 'Gray' : 'Dark'}</span>
              </button>

              <span aria-hidden="true" className="w-px h-3.5 bg-[var(--ws-border)] mx-0.5" />

              <button
                type="button"
                aria-label="Toggle Before/After Split View"
                aria-pressed={comparisonMode === 'split'}
                title="Before / After Split Preview"
                onClick={() => setComparisonMode(comparisonMode === 'split' ? 'none' : 'split')}
                className={`w-6 h-6 rounded-xs flex items-center justify-center transition-colors ${
                  comparisonMode === 'split'
                    ? 'bg-sky-500/20 text-sky-400'
                    : 'hover:bg-[var(--ws-hover)] hover:text-[var(--ws-text)]'
                }`}
              >
                <Columns2 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                aria-label="Toggle Guides Visibility"
                aria-pressed={snapModes.showReferenceLines}
                title="Show / Hide Guides"
                onClick={() => toggleSnapModeFlag('showReferenceLines')}
                className={`w-6 h-6 rounded-xs flex items-center justify-center transition-colors ${
                  snapModes.showReferenceLines
                    ? 'bg-sky-500/20 text-sky-400'
                    : 'hover:bg-[var(--ws-hover)] hover:text-[var(--ws-text)]'
                }`}
              >
                {snapModes.showReferenceLines ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
              </button>
              <button
                type="button"
                aria-label="Toggle Canvas Grid"
                aria-pressed={showGrid}
                title="Show / Hide Grid (Ctrl+')"
                onClick={() => setShowGrid(!showGrid)}
                className={`w-6 h-6 rounded-xs flex items-center justify-center transition-colors ${
                  showGrid
                    ? 'bg-sky-500/20 text-sky-400'
                    : 'hover:bg-[var(--ws-hover)] hover:text-[var(--ws-text)]'
                }`}
              >
                <Grid3x3 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                aria-label="Toggle Canvas Rulers"
                aria-pressed={showRulers}
                title="Show / Hide Rulers (Ctrl+R)"
                onClick={() => setShowRulers(!showRulers)}
                className={`w-6 h-6 rounded-xs flex items-center justify-center transition-colors ${
                  showRulers
                    ? 'bg-sky-500/20 text-sky-400'
                    : 'hover:bg-[var(--ws-hover)] hover:text-[var(--ws-text)]'
                }`}
              >
                <Ruler className="w-3.5 h-3.5" />
              </button>
              {onToggleFullScreen && (
                <button
                  type="button"
                  aria-label={isFullScreen ? 'Exit Full Screen Editing' : 'Enter Full Screen Editing'}
                  title={isFullScreen ? 'Exit Full Screen' : 'Full Screen Editing'}
                  onClick={onToggleFullScreen}
                  className={`w-6 h-6 rounded-xs flex items-center justify-center transition-colors ${
                    isFullScreen
                      ? 'bg-sky-500/20 text-sky-400'
                      : 'hover:bg-[var(--ws-hover)] hover:text-[var(--ws-text)]'
                  }`}
                >
                  {isFullScreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
                </button>
              )}

              <span aria-hidden="true" className="w-px h-3.5 bg-[var(--ws-border)] mx-0.5" />
            </>
          )}

          <button
            type="button"
            aria-label={hudCollapsed ? 'Show Canvas Controls' : 'Hide Canvas Controls'}
            title={hudCollapsed ? 'Show Canvas Controls' : 'Collapse Canvas Controls'}
            onClick={() => setHudCollapsed((c) => !c)}
            className="w-5 h-6 rounded-xs flex items-center justify-center hover:bg-[var(--ws-hover)] hover:text-[var(--ws-text)] transition-colors"
          >
            {hudCollapsed ? <ChevronLeft className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
          </button>
        </div>
      )}

      {/* Right-Click Canvas Context Menu */}
      {contextMenu && (
        <div
          role="menu"
          aria-label="Canvas Context Menu"
          onPointerDown={(e) => e.stopPropagation()}
          style={{ left: `${contextMenu.x}px`, top: `${contextMenu.y}px` }}
          className="fixed z-50 w-52 rounded-lg bg-white dark:bg-[#232326] border border-zinc-300 dark:border-zinc-700 shadow-2xl py-1 text-xs text-zinc-800 dark:text-zinc-100"
        >
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              void copySelectionToClipboard(false);
              setContextMenu(null);
            }}
            className="w-full px-3 py-1.5 text-left hover:bg-sky-500 hover:text-white flex items-center justify-between"
          >
            <span>Copy</span>
            <span className="text-[10px] opacity-60">Ctrl+C</span>
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              void copySelectionToClipboard(true);
              setContextMenu(null);
            }}
            className="w-full px-3 py-1.5 text-left hover:bg-sky-500 hover:text-white flex items-center justify-between"
          >
            <span>Copy Merged</span>
            <span className="text-[10px] opacity-60">Ctrl+Shift+C</span>
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              void cutSelectionToClipboard();
              setContextMenu(null);
            }}
            className="w-full px-3 py-1.5 text-left hover:bg-sky-500 hover:text-white flex items-center justify-between"
          >
            <span>Cut</span>
            <span className="text-[10px] opacity-60">Ctrl+X</span>
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              void pasteClipboard();
              setContextMenu(null);
            }}
            className="w-full px-3 py-1.5 text-left hover:bg-sky-500 hover:text-white flex items-center justify-between"
          >
            <span>Paste</span>
            <span className="text-[10px] opacity-60">Ctrl+V</span>
          </button>
          <div className="my-1 border-t border-zinc-200 dark:border-zinc-700" />
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              void copySelectionToLayer();
              setContextMenu(null);
            }}
            className="w-full px-3 py-1.5 text-left hover:bg-sky-500 hover:text-white"
          >
            Layer via Copy
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              void cutSelectionToLayer();
              setContextMenu(null);
            }}
            className="w-full px-3 py-1.5 text-left hover:bg-sky-500 hover:text-white"
          >
            Layer via Cut
          </button>
          <div className="my-1 border-t border-zinc-200 dark:border-zinc-700" />
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              void fillSelectionArea();
              setContextMenu(null);
            }}
            className="w-full px-3 py-1.5 text-left hover:bg-sky-500 hover:text-white"
          >
            Fill with Foreground
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              void strokeSelectionBorder();
              setContextMenu(null);
            }}
            className="w-full px-3 py-1.5 text-left hover:bg-sky-500 hover:text-white"
          >
            Stroke Selection
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              void clearSelectionPixels();
              setContextMenu(null);
            }}
            className="w-full px-3 py-1.5 text-left text-rose-500 hover:bg-rose-500 hover:text-white"
          >
            Clear Selected Pixels
          </button>
        </div>
      )}
      {/* Right-Click Guide Context Menu */}
      {guideMenu && (
        <div
          role="menu"
          aria-label="Guide Context Menu"
          onPointerDown={(e) => e.stopPropagation()}
          style={{
            left: Math.min(window.innerWidth - 180, Math.max(4, guideMenu.x)),
            top: Math.min(window.innerHeight - 160, Math.max(4, guideMenu.y)),
          }}
          className="ps-menu fixed z-50 w-44 rounded-xs py-1 text-[11px]"
        >
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setNewGuideModal({
                open: true,
                axis: guideMenu.axis,
                norm: guideMenu.norm,
                editingGuideId: guideMenu.id,
              });
              setGuideMenu(null);
            }}
            className="w-full px-3 py-1 text-left"
          >
            Edit Guide Position...
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setGuidesLocked((prev) => {
                const next = !prev;
                window.dispatchEvent(new CustomEvent('photomaster-guides-lock-sync', { detail: next }));
                return next;
              });
              setGuideMenu(null);
            }}
            className="w-full px-3 py-1 text-left flex items-center justify-between"
          >
            <span>Lock Guides</span>
            <span className="text-[10px]">{guidesLocked ? '✓' : ''}</span>
          </button>
          <div className="my-1 border-t border-[#505050]" />
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              removeCanvasGuide(guideMenu.id);
              showToast('Removed guide');
              setGuideMenu(null);
            }}
            className="w-full px-3 py-1 text-left text-rose-400"
          >
            Delete Guide
          </button>
        </div>
      )}

      {/* New / Edit Guide Dialog */}
      <NewGuideModal
        open={newGuideModal.open}
        initialAxis={newGuideModal.axis}
        initialNorm={newGuideModal.norm}
        editingGuideId={newGuideModal.editingGuideId}
        docWidth={activeDoc.width}
        docHeight={activeDoc.height}
        dpi={activeDoc.dpi ?? 300}
        defaultUnit={activeUnit}
        originNormX={rulerOrigin.x}
        originNormY={rulerOrigin.y}
        onClose={() => setNewGuideModal((prev) => ({ ...prev, open: false }))}
        onConfirm={(axis, norm, editingId) => {
          if (editingId) {
            removeCanvasGuide(editingId);
          }
          addCanvasGuide(axis, norm);
          if (!snapModes.showReferenceLines) {
            toggleSnapModeFlag('showReferenceLines');
          }
          const dim = axis === 'h' ? activeDoc.height : activeDoc.width;
          const orig = axis === 'h' ? rulerOrigin.y : rulerOrigin.x;
          showToast(
            `${editingId ? 'Updated' : 'Added'} ${axis === 'h' ? 'horizontal' : 'vertical'} guide at ${formatRulerCoord(
              (norm - orig) * dim,
              activeUnit,
              activeDoc.dpi ?? 300
            )}`
          );
        }}
      />
    </div>
  );
};