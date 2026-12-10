import React, { useEffect, useRef, useState } from 'react';
import { useEditor } from '../state/EditorContext';
import { renderDocumentToCanvas } from '../layers/compositor';
import { DEFAULT_TRANSFORM } from '../preset-engine/engine';
import { BezierAnchor, CropRect, LayerItem } from '../types/editor';
import {
  Check,
  Crop,
  Eraser,
  FlipHorizontal,
  FlipVertical,
  PaintBucket,
  Paintbrush,
  RotateCcw,
  RotateCw,
  SlidersHorizontal,
  Sparkles,
  SplitSquareHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import {
  applyFeatherToCanvas,
  computeFloodFillRegion,
  createWandHighlightDataUrl,
  drawBezierPathOnContext,
  isPointInPolygon,
  mapDisplayNormPointsToDocNorm,
  sampleCanvasPixelColor,
  synthesizeHealingLayerBuffer,
  synthesizeRetouchLayerBuffer,
  synthesizeSharpenLayerBuffer,
  synthesizeSmudgeLayerBuffer,
} from '../services/pixelTools';
import {
  applyDodgeBurnStrokeBuffer,
  combineSelections,
  computeSmartSnapGuides,
} from '../services/photoshopOps';

function isOverlayMovableLayer(layer: LayerItem): boolean {
  return (
    layer.type === 'text' ||
    layer.type === 'shape' ||
    (layer.type === 'image' && Boolean(layer.rasterDataUrl)) ||
    (layer.type === 'paint' && Boolean(layer.rasterDataUrl))
  );
}

function getLayerBoundingBox(layer: LayerItem): {
  left: number;
  top: number;
  width: number;
  height: number;
} {
  if (layer.type === 'text') {
    const estW = Math.max(0.22, Math.min(0.75, ((layer.textContent?.length ?? 8) * (layer.fontSize ?? 48)) / 1800));
    const estH = Math.max(0.08, Math.min(0.35, (layer.fontSize ?? 48) / 420));
    return {
      left: Math.max(0, (layer.x ?? 0.5) - estW / 2),
      top: Math.max(0, (layer.y ?? 0.8) - estH / 2),
      width: estW,
      height: estH,
    };
  }
  return {
    left: layer.x ?? 0,
    top: layer.y ?? 0,
    width: layer.width ?? (layer.type === 'paint' ? 1 : 0.8),
    height: layer.height ?? (layer.type === 'paint' ? 1 : 0.8),
  };
}

function findHitOverlayLayer(
  layers: LayerItem[],
  nx: number,
  ny: number,
  preferredTypes?: Array<LayerItem['type']>
): LayerItem | null {
  for (const layer of layers) {
    if (!layer.visible || layer.locked || !isOverlayMovableLayer(layer)) continue;
    if (preferredTypes && !preferredTypes.includes(layer.type)) continue;
    // Skip full-canvas base paint/background layers unless preferred
    if (layer.type === 'paint' && (layer.x ?? 0) === 0 && (layer.y ?? 0) === 0 && (layer.width ?? 1) >= 0.99) {
      continue;
    }
    const box = getLayerBoundingBox(layer);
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

type CropHandleKind = 'move' | 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w';

export const CanvasStage: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const {
    documents,
    activeDoc,
    setActiveDocId,
    activePreset,
    allPresets,
    activeTool,
    brushSize,
    brushColor,
    setBrushColor,
    brushOpacity,
    brushHardness,
    brushFlow,
    brushSpacing,
    brushSmoothing,
    eyedropperSampleSize,
    cloneSampleAllLayers,
    cloneAligned,
    penToolMode,
    autoSelectLayer,
    proofProfile,
    dodgeBurnMode,
    quickMaskMode,
    shapeKindChoice,
    toolTolerance,
    wandContiguous,
    gradientType,
    clonePickMode,
    setClonePickMode,
    selectionMode,
    selectionFeather,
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
    applyCropRect,
    updateTransform,
    freeTransformActive,
    setFreeTransformActive,
    showRulers,
    showGrid,
    snapToGuides,
    addCanvasGuide,
    updateCanvasGuide,
    removeCanvasGuide,
    channelVisibility,
    workspaceArrangement,
    savePenPath,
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
  const containerRef = useRef<HTMLDivElement | null>(null);

  const [isHoldingOriginal, setIsHoldingOriginal] = useState(false);
  const [isDraggingSplit, setIsDraggingSplit] = useState(false);
  const [isDraggingCanvas, setIsDraggingCanvas] = useState(false);
  const [isDrawing, setIsDrawing] = useState(false);
  const [draftCrop, setDraftCrop] = useState<CropRect | null>(null);
  const [draftShapePreview, setDraftShapePreview] = useState<{
    x: number;
    y: number;
    dx: number;
    dy: number;
  } | null>(null);
  const [cloneSource, setCloneSource] = useState<{ x: number; y: number } | null>(null);
  const [hoverPos, setHoverPos] = useState<{ nx: number; ny: number } | null>(null);
  const [spacePressed, setSpacePressed] = useState(false);
  const [modifierAltOrShift, setModifierAltOrShift] = useState(false);
  const [isDragOverFile, setIsDragOverFile] = useState(false);
  const [activeSnapLines, setActiveSnapLines] = useState<Array<{ axis: 'h' | 'v'; position: number }>>([]);
  const [rulerMeasure, setRulerMeasure] = useState<{ x1: number; y1: number; x2: number; y2: number } | null>(null);
  const [inlineTextEdit, setInlineTextEdit] = useState<{ layerId: string; value: string; x: number; y: number } | null>(null);
  const [polyLassoPoints, setPolyLassoPoints] = useState<Array<{ x: number; y: number }>>([]);
  const [penAnchors, setPenAnchors] = useState<BezierAnchor[]>([]);
  const penDraggingIdxRef = useRef<number | null>(null);
  const cloneOffsetRef = useRef<{ dx: number; dy: number } | null>(null);
  const preSelectionRef = useRef<typeof selection>(null);

  const dragOrigin = useRef<{
    x: number;
    y: number;
    startX: number;
    startY: number;
    startW?: number;
    startH?: number;
    startFontSize?: number;
    startRotation?: number;
    startCrop?: CropRect;
    cropHandle?: CropHandleKind;
    resizeHandle?: CropHandleKind;
    multiStarts?: Array<{ id: string; startX: number; startY: number; isText: boolean }>;
    mode?: 'pan' | 'move-layer' | 'resize-layer' | 'rotate-layer' | 'drag-mask' | 'adjust-crop' | 'drag-guide';
    targetId?: string;
    moved?: boolean;
  } | null>(null);
  const drawPoints = useRef<Array<{ x: number; y: number }>>([]);
  const [renderSize, setRenderSize] = useState<{ w: number; h: number }>({ w: 800, h: 600 });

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

  // Support pressing Enter in Crop tool to confirm draft crop
  useEffect(() => {
    const handleApplyCropEvent = () => {
      if ((activeTool === 'crop' || activeTool === 'perspective-crop') && draftCrop) {
        applyCropRect(clampCropRect(draftCrop));
        setDraftCrop(null);
      }
    };
    window.addEventListener('photomaster-apply-crop', handleApplyCropEvent);
    return () => window.removeEventListener('photomaster-apply-crop', handleApplyCropEvent);
  }, [activeTool, applyCropRect, draftCrop]);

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
      if (draftCrop) {
        setDraftCrop(null);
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
      if (penAnchors.length > 0) {
        setPenAnchors([]);
        penDraggingIdxRef.current = null;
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

    window.addEventListener('photomaster-cancel-command', handleCancelCommand);
    window.addEventListener('photomaster-straighten-from-ruler', handleStraightenFromRuler);
    window.addEventListener('photomaster-clear-ruler', handleClearRuler);
    return () => {
      window.removeEventListener('photomaster-cancel-command', handleCancelCommand);
      window.removeEventListener('photomaster-straighten-from-ruler', handleStraightenFromRuler);
      window.removeEventListener('photomaster-clear-ruler', handleClearRuler);
    };
  }, [
    activeDoc,
    activeTool,
    draftCrop,
    draftShapePreview,
    inlineTextEdit,
    isDraggingCanvas,
    isDraggingSplit,
    isDrawing,
    isPreviewDragging,
    penAnchors.length,
    polyLassoPoints.length,
    rulerMeasure,
    setIsPreviewDragging,
    setSelection,
    showToast,
    updateTransform,
  ]);

  // Reset Clone offset whenever Aligned toggle changes
  useEffect(() => {
    if (!cloneAligned) {
      cloneOffsetRef.current = null;
    }
  }, [cloneAligned]);

  // Clear draft polygon or pen path when switching away from their tools
  useEffect(() => {
    if (activeTool !== 'polygonal-lasso' && polyLassoPoints.length > 0) {
      setPolyLassoPoints([]);
    }
    if (activeTool !== 'pen' && penAnchors.length > 0) {
      setPenAnchors([]);
      penDraggingIdxRef.current = null;
    }
  }, [activeTool, penAnchors.length, polyLassoPoints.length]);

  // Initialize or adapt draftCrop when switching to crop tool or changing aspect ratio
  useEffect(() => {
    if (activeTool !== 'crop' && activeTool !== 'perspective-crop') {
      setDraftCrop(null);
      return;
    }
    if (activeDoc?.crop && !draftCrop) {
      setDraftCrop(activeDoc.crop);
    }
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
    let cancelled = false;
    const maxDim = isPreviewDragging ? (compact ? 420 : 540) : compact ? 960 : 1280;

    (async () => {
      await renderDocumentToCanvas(afterCanvasRef.current!, {
        originalDataUrl: activeDoc.originalDataUrl,
        width: activeDoc.width,
        height: activeDoc.height,
        activePreset,
        presetIntensity: activeDoc.presetIntensity,
        manualAdjustments: activeDoc.manualAdjustments,
        layers: activeDoc.layers,
        crop: activeDoc.crop,
        transform: activeDoc.transform,
        channelVisibility,
        proofProfile,
        maxPreviewDim: maxDim,
        applyEdits: true,
      });
      if (cancelled || !afterCanvasRef.current) return;
      setRenderSize({
        w: afterCanvasRef.current.width,
        h: afterCanvasRef.current.height,
      });

      if (beforeCanvasRef.current) {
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
          maxPreviewDim: maxDim,
          applyEdits: false,
        });
      }

      if (workspaceArrangement === 'split-vertical' && secondaryDocCanvasRef.current) {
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
            maxPreviewDim: 680,
            applyEdits: true,
          });
        }
      }
    })();

    return () => {
      cancelled = true;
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
    documents,
    isPreviewDragging,
    proofProfile,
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

  const commitPaintStroke = async (
    displayPoints: Array<{ x: number; y: number }>,
    mode:
      | 'brush'
      | 'pencil'
      | 'eraser'
      | 'healing'
      | 'clone-stamp'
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

    const w = renderSize.w;
    const h = renderSize.h;
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;

    // Map strokes into document coordinates when painting directly onto doc-space masks/layers
    const docPoints = mapDisplayNormPointsToDocNorm(displayPoints, activeDoc.crop, activeDoc.transform);

    // Interactive Layer Mask Painting OR Non-destructive Image Layer Eraser
    const shouldPaintMask =
      selectedLayer &&
      ((isPaintingMask && (mode === 'brush' || mode === 'eraser')) ||
        (mode === 'eraser' && selectedLayer.type === 'image'));

    if (shouldPaintMask && selectedLayer) {
      const effectiveHide =
        mode === 'eraser' ? true : maskPaintMode === 'hide';
      const paintMaskStrokes = () => {
        ctx.save();
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.lineWidth = brushSize;
        ctx.globalAlpha = Math.max(0.08, brushOpacity / 100);
        if (effectiveHide) {
          ctx.globalCompositeOperation = 'destination-out';
          ctx.strokeStyle = 'rgba(0,0,0,1)';
          ctx.fillStyle = 'rgba(0,0,0,1)';
        } else {
          ctx.globalCompositeOperation = 'source-over';
          ctx.strokeStyle = '#ffffff';
          ctx.fillStyle = '#ffffff';
        }
        if (docPoints.length === 1) {
          ctx.beginPath();
          ctx.arc(docPoints[0].x * w, docPoints[0].y * h, Math.max(1, brushSize / 2), 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.beginPath();
          ctx.moveTo(docPoints[0].x * w, docPoints[0].y * h);
          for (let i = 1; i < docPoints.length; i++) {
            ctx.lineTo(docPoints[i].x * w, docPoints[i].y * h);
          }
          ctx.stroke();
        }
        ctx.restore();
        updateLayerProps(
          selectedLayer.id,
          {
            hasMask: true,
            maskEnabled: true,
            maskDataUrl: c.toDataURL('image/png'),
          },
          true
        );
      };

      if (selectedLayer.maskDataUrl) {
        const maskImg = new Image();
        maskImg.onload = () => {
          ctx.drawImage(maskImg, 0, 0, w, h);
          paintMaskStrokes();
        };
        maskImg.src = selectedLayer.maskDataUrl;
      } else {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, w, h);
        paintMaskStrokes();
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
    const smoothRawPoints = (rawPts: Array<{ x: number; y: number }>, smoothingPct: number) => {
      if (smoothingPct < 10 || rawPts.length < 3 || mode === 'gradient' || mode === 'pencil') {
        return rawPts;
      }
      const passes = smoothingPct >= 65 ? 2 : 1;
      let curr = rawPts;
      for (let pass = 0; pass < passes; pass++) {
        const next: Array<{ x: number; y: number }> = [curr[0]];
        for (let i = 1; i < curr.length - 1; i++) {
          const blend = Math.min(0.45, (smoothingPct / 100) * 0.45);
          const avgX = (curr[i - 1].x + curr[i + 1].x) * 0.5;
          const avgY = (curr[i - 1].y + curr[i + 1].y) * 0.5;
          next.push({
            x: curr[i].x * (1 - blend) + avgX * blend,
            y: curr[i].y * (1 - blend) + avgY * blend,
          });
        }
        next.push(curr[curr.length - 1]);
        curr = next;
      }
      return curr;
    };

    const rawPts = useCropAlignedBox ? displayPoints : docPoints;
    const pts = smoothRawPoints(rawPts, brushSmoothing);

    // Prepare sample source canvas for Clone Stamp / Healing (All Layers vs Current Layer)
    let sampleSourceCanvas: HTMLCanvasElement | null = afterCanvasRef.current;
    if ((mode === 'clone-stamp' || mode === 'healing') && !cloneSampleAllLayers && selectedLayer?.rasterDataUrl) {
      const layerCanvas = document.createElement('canvas');
      layerCanvas.width = w;
      layerCanvas.height = h;
      const lCtx = layerCanvas.getContext('2d');
      if (lCtx) {
        await new Promise<void>((resolve) => {
          const lImg = new Image();
          lImg.onload = () => {
            lCtx.drawImage(lImg, 0, 0, w, h);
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
      if (pts.length === 1) {
        targetCtx.beginPath();
        targetCtx.arc(pts[0].x * w, pts[0].y * h, Math.max(0.75, strokeW / 2), 0, Math.PI * 2);
        targetCtx.fillStyle = targetCtx.strokeStyle;
        targetCtx.fill();
        return;
      }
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
    };

    const drawSpacedBrushDabs = (targetCtx: CanvasRenderingContext2D, diameter: number) => {
      const stepPx = Math.max(3, (brushSpacing / 100) * diameter);
      const radius = Math.max(1.5, diameter / 2);
      const stampAt = (px: number, py: number) => {
        targetCtx.beginPath();
        if (brushHardness < 90) {
          const g = targetCtx.createRadialGradient(px, py, radius * (brushHardness / 110), px, py, radius);
          g.addColorStop(0, brushColor);
          g.addColorStop(1, 'transparent');
          targetCtx.fillStyle = g;
        } else {
          targetCtx.fillStyle = brushColor;
        }
        targetCtx.arc(px, py, radius, 0, Math.PI * 2);
        targetCtx.fill();
      };
      stampAt(pts[0].x * w, pts[0].y * h);
      let accum = 0;
      for (let i = 1; i < pts.length; i++) {
        const x0 = pts[i - 1].x * w;
        const y0 = pts[i - 1].y * h;
        const x1 = pts[i].x * w;
        const y1 = pts[i].y * h;
        const seg = Math.hypot(x1 - x0, y1 - y0);
        if (seg < 0.01) continue;
        let d = stepPx - accum;
        while (d <= seg) {
          const t = d / seg;
          stampAt(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t);
          d += stepPx;
        }
        accum = seg - (d - stepPx);
      }
    };

    const finalize = () => {
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.globalAlpha = Math.max(0.05, brushOpacity / 100);

      if (mode === 'eraser') {
        ctx.globalCompositeOperation = 'destination-out';
        ctx.strokeStyle = 'rgba(0,0,0,1)';
        drawDotOrPath(ctx, brushSize);
      } else if (mode === 'gradient') {
        const p0 = pts[0];
        const p1 =
          pts.length >= 2 &&
          (Math.abs(pts[pts.length - 1].x - p0.x) > 0.01 || Math.abs(pts[pts.length - 1].y - p0.y) > 0.01)
            ? pts[pts.length - 1]
            : { x: Math.min(1, p0.x + 0.35), y: Math.min(1, p0.y + 0.35) };

        if (gradientType === 'radial') {
          const radius = Math.max(
            24,
            Math.hypot((p1.x - p0.x) * w, (p1.y - p0.y) * h)
          );
          const grad = ctx.createRadialGradient(p0.x * w, p0.y * h, 2, p0.x * w, p0.y * h, radius);
          grad.addColorStop(0, brushColor);
          grad.addColorStop(1, 'transparent');
          ctx.fillStyle = grad;
        } else {
          const grad = ctx.createLinearGradient(p0.x * w, p0.y * h, p1.x * w, p1.y * h);
          grad.addColorStop(0, brushColor);
          grad.addColorStop(1, 'transparent');
          ctx.fillStyle = grad;
        }
        ctx.fillRect(0, 0, w, h);
      } else if (mode === 'clone-stamp' && sampleSourceCanvas) {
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
        const r = Math.max(4, Math.round(brushSize / 2));
        const stamp = document.createElement('canvas');
        stamp.width = r * 2;
        stamp.height = r * 2;
        const sCtx = stamp.getContext('2d');
        if (sCtx) {
          for (let i = 0; i < displayPoints.length; i++) {
            const sx = Math.max(r, Math.min(w - r, Math.round((displayPoints[i].x + dxNorm) * w)));
            const sy = Math.max(r, Math.min(h - r, Math.round((displayPoints[i].y + dyNorm) * h)));
            const tx = Math.round(pts[Math.min(i, pts.length - 1)].x * w);
            const ty = Math.round(pts[Math.min(i, pts.length - 1)].y * h);
            sCtx.clearRect(0, 0, r * 2, r * 2);
            sCtx.globalCompositeOperation = 'source-over';
            sCtx.drawImage(sampleSourceCanvas, sx - r, sy - r, r * 2, r * 2, 0, 0, r * 2, r * 2);
            sCtx.globalCompositeOperation = 'destination-in';
            const maskGrad = sCtx.createRadialGradient(r, r, r * 0.25, r, r, r);
            maskGrad.addColorStop(0, 'rgba(0,0,0,1)');
            maskGrad.addColorStop(1, 'rgba(0,0,0,0)');
            sCtx.fillStyle = maskGrad;
            sCtx.fillRect(0, 0, r * 2, r * 2);
            ctx.drawImage(stamp, tx - r, ty - r);
          }
        }
      } else if (mode === 'healing' && sampleSourceCanvas) {
        const aCtx = sampleSourceCanvas.getContext('2d');
        if (aCtx) {
          const srcData = aCtx.getImageData(0, 0, w, h);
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
          const healed = synthesizeHealingLayerBuffer(
            srcData.data,
            w,
            h,
            displayPoints,
            brushSize,
            brushOpacity,
            effectiveSource
          );
          const tmp = document.createElement('canvas');
          tmp.width = w;
          tmp.height = h;
          const tCtx = tmp.getContext('2d');
          if (tCtx) {
            tCtx.putImageData(new ImageData(new Uint8ClampedArray(healed), w, h), 0, 0);
            ctx.globalAlpha = 1;
            ctx.drawImage(tmp, 0, 0);
          }
        }
      } else if (mode === 'retouch' && afterCanvasRef.current) {
        const aCtx = afterCanvasRef.current.getContext('2d');
        if (aCtx) {
          const srcData = aCtx.getImageData(0, 0, w, h);
          const softened = synthesizeRetouchLayerBuffer(
            srcData.data,
            w,
            h,
            displayPoints,
            brushSize,
            brushOpacity
          );
          const tmp = document.createElement('canvas');
          tmp.width = w;
          tmp.height = h;
          const tCtx = tmp.getContext('2d');
          if (tCtx) {
            tCtx.putImageData(new ImageData(new Uint8ClampedArray(softened), w, h), 0, 0);
            ctx.globalAlpha = 1;
            ctx.drawImage(tmp, 0, 0);
          }
        }
      } else if (mode === 'sharpen' && afterCanvasRef.current) {
        const aCtx = afterCanvasRef.current.getContext('2d');
        if (aCtx) {
          const srcData = aCtx.getImageData(0, 0, w, h);
          const sharpened = synthesizeSharpenLayerBuffer(
            srcData.data,
            w,
            h,
            displayPoints,
            brushSize,
            brushOpacity
          );
          const tmp = document.createElement('canvas');
          tmp.width = w;
          tmp.height = h;
          const tCtx = tmp.getContext('2d');
          if (tCtx) {
            tCtx.putImageData(new ImageData(new Uint8ClampedArray(sharpened), w, h), 0, 0);
            ctx.globalAlpha = 1;
            ctx.drawImage(tmp, 0, 0);
          }
        }
      } else if (mode === 'smudge' && afterCanvasRef.current) {
        const aCtx = afterCanvasRef.current.getContext('2d');
        if (aCtx) {
          const srcData = aCtx.getImageData(0, 0, w, h);
          const smudged = synthesizeSmudgeLayerBuffer(
            srcData.data,
            w,
            h,
            displayPoints,
            brushSize,
            brushOpacity
          );
          const tmp = document.createElement('canvas');
          tmp.width = w;
          tmp.height = h;
          const tCtx = tmp.getContext('2d');
          if (tCtx) {
            tCtx.putImageData(new ImageData(new Uint8ClampedArray(smudged), w, h), 0, 0);
            ctx.globalAlpha = 1;
            ctx.drawImage(tmp, 0, 0);
          }
        }
      } else if (mode === 'dodge-burn' && afterCanvasRef.current) {
        const aCtx = afterCanvasRef.current.getContext('2d');
        if (aCtx) {
          const srcData = aCtx.getImageData(0, 0, w, h);
          const adjusted = applyDodgeBurnStrokeBuffer(
            srcData.data,
            w,
            h,
            displayPoints,
            brushSize,
            (brushOpacity * brushFlow) / 100,
            dodgeBurnMode
          );
          const tmp = document.createElement('canvas');
          tmp.width = w;
          tmp.height = h;
          const tCtx = tmp.getContext('2d');
          if (tCtx) {
            tCtx.putImageData(new ImageData(new Uint8ClampedArray(adjusted), w, h), 0, 0);
            ctx.globalAlpha = 1;
            ctx.drawImage(tmp, 0, 0);
          }
        }
      } else if (mode === 'pencil') {
        ctx.strokeStyle = brushColor;
        ctx.lineCap = 'square';
        ctx.lineJoin = 'miter';
        drawDotOrPath(ctx, Math.max(1, Math.round(brushSize * 0.3)), false);
      } else if (mode === 'pen') {
        ctx.strokeStyle = brushColor;
        drawDotOrPath(ctx, Math.max(1.5, Math.round(brushSize * 0.3)), true);
        savePenPath(pts, false);
      } else {
        ctx.strokeStyle = brushColor;
        ctx.globalAlpha = Math.max(0.05, ((brushOpacity / 100) * brushFlow) / 100);
        if (brushSpacing >= 30 && pts.length >= 2) {
          drawSpacedBrushDabs(ctx, brushSize);
        } else {
          if (brushHardness < 95) {
            ctx.shadowColor = brushColor;
            ctx.shadowBlur = Math.round(((100 - brushHardness) / 100) * Math.max(2, brushSize * 0.45));
          }
          drawDotOrPath(ctx, brushSize, true);
          ctx.shadowBlur = 0;
        }
      }
      ctx.restore();

      const dataUrl = c.toDataURL('image/png');
      const canMergeIntoSelectedPaint =
        selectedLayer &&
        selectedLayer.type === 'paint' &&
        !useCropAlignedBox &&
        (selectedLayer.x ?? 0) === 0 &&
        (selectedLayer.y ?? 0) === 0;

      if (canMergeIntoSelectedPaint && selectedLayer) {
        updateLayerProps(selectedLayer.id, { rasterDataUrl: dataUrl }, true);
      } else {
        addLayer('paint', {
          name:
            mode === 'gradient'
              ? `${gradientType === 'radial' ? 'Radial' : 'Linear'} Gradient`
              : mode === 'pen'
                ? 'Vector Pen Path'
                : mode === 'clone-stamp'
                  ? 'Clone Stamp'
                  : mode === 'healing'
                    ? 'Spot Healing'
                    : mode === 'dodge-burn'
                      ? `${dodgeBurnMode[0].toUpperCase()}${dodgeBurnMode.slice(1)} Brush`
                      : mode === 'retouch'
                        ? 'Retouch Soften'
                        : mode === 'sharpen'
                          ? 'Sharpen Detail'
                          : mode === 'smudge'
                            ? 'Smudge Push'
                            : mode === 'pencil'
                              ? 'Pencil Sketch'
                              : 'Brush Stroke',
          rasterDataUrl: dataUrl,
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
        finalize();
      };
      img.src = selectedLayer.rasterDataUrl;
    } else {
      finalize();
    }
  };

  const commitPenAnchors = (anchorsToCommit: BezierAnchor[], closed = false) => {
    if (!activeDoc || anchorsToCommit.length < 2) {
      setPenAnchors([]);
      penDraggingIdxRef.current = null;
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
        addLayer('paint', {
          name: 'Vector Shape Layer',
          rasterDataUrl: c.toDataURL('image/png'),
          opacity: 100,
          blendMode: 'source-over',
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
      if (e.key === 'Enter') {
        if (activeTool === 'polygonal-lasso' && polyLassoPoints.length >= 3) {
          e.preventDefault();
          commitPolygonalLasso(polyLassoPoints);
        } else if (activeTool === 'pen' && penAnchors.length >= 2) {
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

  const handlePointerDown = (e: React.PointerEvent) => {
    if (!activeDoc) return;

    // Temporary Spacebar pan OR explicit Hand tool
    if (spacePressed || activeTool === 'hand') {
      setIsDraggingCanvas(true);
      dragOrigin.current = { x: e.clientX, y: e.clientY, startX: pan.x, startY: pan.y, mode: 'pan' };
      return;
    }

    if (activeTool === 'zoom') {
      const zoomOut = e.altKey || e.shiftKey;
      setZoom(zoomOut ? Math.max(0.25, zoom - 0.25) : Math.min(4, zoom + 0.25));
      return;
    }

    const { nx, ny } = getNormalizedCoords(e.clientX, e.clientY);

    if ((activeTool === 'clone-stamp' || activeTool === 'healing') && (e.altKey || clonePickMode)) {
      setCloneSource({ x: nx, y: ny });
      cloneOffsetRef.current = null;
      setClonePickMode(false);
      showToast(activeTool === 'healing' ? 'Healing sample source set' : 'Clone Stamp source point set');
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
          setBrushColor(hex);
          setIsDrawing(true);
          showToast(`Sampled foreground color (${eyedropperSampleSize}) ${hex.toUpperCase()}`);
          return;
        }
      }
    }

    if (activeTool === 'ruler') {
      setIsDrawing(true);
      setRulerMeasure({ x1: nx, y1: ny, x2: nx, y2: ny });
      return;
    }

    if (activeTool === 'move') {
      const hit = autoSelectLayer ? findHitOverlayLayer(activeDoc.layers, nx, ny) : null;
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
        const multiStarts =
          selectedLayerIds.length > 1 && selectedLayerIds.includes(target.id)
            ? selectedLayerIds
                .map((id) => activeDoc.layers.find((l) => l.id === id))
                .filter((l): l is LayerItem => Boolean(l && !l.locked && isOverlayMovableLayer(l)))
                .map((l) => ({
                  id: l.id,
                  startX: l.x ?? (l.type === 'text' ? 0.5 : 0.1),
                  startY: l.y ?? (l.type === 'text' ? 0.8 : 0.1),
                  isText: l.type === 'text',
                }))
            : undefined;
        setIsDraggingCanvas(true);
        dragOrigin.current = {
          x: nx,
          y: ny,
          startX: target.x ?? (target.type === 'text' ? 0.5 : 0.1),
          startY: target.y ?? (target.type === 'text' ? 0.8 : 0.1),
          multiStarts,
          mode: 'move-layer',
          targetId: target.id,
          moved: false,
        };
      }
      return;
    }

    if (activeTool === 'text') {
      const hitText = findHitOverlayLayer(activeDoc.layers, nx, ny, ['text']);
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
      addLayer('text', {
        name: 'Text Layer',
        textContent: 'PHOTO MASTER',
        textColor: brushColor,
        fontSize: Math.max(24, Math.round(activeDoc.width * 0.055)),
        x: nx,
        y: ny,
      });
      showToast('Added text layer — edit text in Top Bar or drag to position');
      return;
    }

    if (activeTool === 'shape') {
      setIsDrawing(true);
      drawPoints.current = [{ x: nx, y: ny }];
      setDraftShapePreview({ x: nx, y: ny, dx: 0, dy: 0 });
      return;
    }

    if (activeTool === 'paint-bucket' && afterCanvasRef.current) {
      const aCtx = afterCanvasRef.current.getContext('2d');
      if (!aCtx) return;
      const w = afterCanvasRef.current.width;
      const h = afterCanvasRef.current.height;
      const imgData = aCtx.getImageData(0, 0, w, h);
      const region = computeFloodFillRegion(imgData.data, w, h, nx * w, ny * h, toolTolerance, wandContiguous);

      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const ctx = c.getContext('2d');
      if (ctx) {
        const out = ctx.createImageData(w, h);
        const cleanHex = brushColor.replace('#', '');
        const num = parseInt(cleanHex, 16) || 0;
        const fr = (num >> 16) & 255;
        const fg = (num >> 8) & 255;
        const fb = num & 255;
        const fa = Math.round((brushOpacity / 100) * 255);
        for (let p = 0; p < region.mask.length; p++) {
          if (region.mask[p]) {
            if (selection) {
              const py = Math.floor(p / w) / h;
              const px = (p % w) / w;
              if (
                px < selection.x ||
                px > selection.x + selection.width ||
                py < selection.y ||
                py > selection.y + selection.height
              ) {
                continue;
              }
              if (selection.shape === 'ellipse') {
                const rx = Math.max(0.0005, selection.width * 0.5);
                const ry = Math.max(0.0005, selection.height * 0.5);
                const cx = selection.x + rx;
                const cy = selection.y + ry;
                if (((px - cx) / rx) ** 2 + ((py - cy) / ry) ** 2 > 1) {
                  continue;
                }
              }
              if (selection.shape === 'lasso' && selection.points && !isPointInPolygon(px, py, selection.points)) {
                continue;
              }
              if (selection.shape === 'wand' && selection.wandMask) {
                const mx = Math.floor(px * selection.wandMask.width);
                const my = Math.floor(py * selection.wandMask.height);
                if (!selection.wandMask.mask[my * selection.wandMask.width + mx]) continue;
              }
            }
            const idx = p * 4;
            out.data[idx] = fr;
            out.data[idx + 1] = fg;
            out.data[idx + 2] = fb;
            out.data[idx + 3] = fa;
          }
        }
        ctx.putImageData(out, 0, 0);
        addLayer('paint', {
          name: 'Flood Fill Layer',
          rasterDataUrl: c.toDataURL('image/png'),
          opacity: 100,
          blendMode: 'source-over',
          ...(activeDoc.crop
            ? {
                x: activeDoc.crop.x,
                y: activeDoc.crop.y,
                width: activeDoc.crop.width,
                height: activeDoc.crop.height,
              }
            : {}),
        });
        showToast(`Filled ${region.pixelCount.toLocaleString()} pixels`);
      }
      return;
    }

    if (activeTool === 'magic-wand' && afterCanvasRef.current) {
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
      const merged = combineSelections(selection, incoming, selectionMode);
      setSelection(merged);
      showToast(`Magic Wand (${selectionMode}) selected ${region.pixelCount.toLocaleString()} px`);
      return;
    }

    if (activeTool === 'marquee' || activeTool === 'elliptical-marquee' || activeTool === 'lasso') {
      preSelectionRef.current = selection;
      setIsDrawing(true);
      drawPoints.current = [{ x: nx, y: ny }];
      const initSel = {
        x: nx,
        y: ny,
        width: 0.01,
        height: 0.01,
        shape:
          activeTool === 'lasso'
            ? ('lasso' as const)
            : activeTool === 'elliptical-marquee'
              ? ('ellipse' as const)
              : ('rect' as const),
        points: activeTool === 'lasso' ? [{ x: nx, y: ny }] : undefined,
      };
      if (selectionMode === 'new') {
        setSelection(initSel);
      }
      return;
    }

    if (activeTool === 'crop' || activeTool === 'perspective-crop') {
      setIsDrawing(true);
      drawPoints.current = [{ x: nx, y: ny }];
      setDraftCrop({ x: nx, y: ny, width: 0.05, height: 0.05 });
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
      setPolyLassoPoints((prev) => [...prev, { x: nx, y: ny }]);
      return;
    }

    if (activeTool === 'pen') {
      if (penAnchors.length >= 3) {
        const first = penAnchors[0];
        if (Math.hypot(nx - first.x, ny - first.y) < 0.025) {
          commitPenAnchors(penAnchors, true);
          return;
        }
      }
      const nextIdx = penAnchors.length;
      penDraggingIdxRef.current = nextIdx;
      setPenAnchors((prev) => [...prev, { x: nx, y: ny }]);
      setIsDrawing(true);
      drawPoints.current = [{ x: nx, y: ny }];
      return;
    }

    if (
      activeTool === 'brush' ||
      activeTool === 'pencil' ||
      activeTool === 'eraser' ||
      activeTool === 'healing' ||
      activeTool === 'clone-stamp' ||
      activeTool === 'retouch' ||
      activeTool === 'sharpen' ||
      activeTool === 'smudge' ||
      activeTool === 'dodge-burn' ||
      activeTool === 'gradient'
    ) {
      setIsDrawing(true);
      drawPoints.current = [{ x: nx, y: ny }];
    }
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    const { nx, ny } = getNormalizedCoords(e.clientX, e.clientY);
    setHoverPos({ nx, ny });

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
      } else if (origin.mode === 'drag-guide' && origin.targetId) {
        const targetGuide = activeDoc?.guides?.find((g) => g.id === origin.targetId);
        if (targetGuide) {
          updateCanvasGuide(origin.targetId, targetGuide.axis === 'v' ? nx : ny);
        }
      } else if (origin.mode === 'rotate-layer' && activeDoc && origin.targetId) {
        const target = activeDoc.layers.find((l) => l.id === origin.targetId);
        if (target) {
          const box = getLayerBoundingBox(target);
          const cx = box.left + box.width / 2;
          const cy = box.top + box.height / 2;
          const deg = Math.round((Math.atan2(ny - cy, nx - cx) * 180) / Math.PI + 90);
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

        if (snapToGuides && movingLayer) {
          const box = getLayerBoundingBox(movingLayer);
          const candidateLeft = movingLayer.type === 'text' ? nextX - box.width / 2 : nextX;
          const candidateTop = movingLayer.type === 'text' ? nextY - box.height / 2 : nextY;
          const siblings = activeDoc.layers
            .filter((l) => l.id !== movingLayer.id && l.visible && isOverlayMovableLayer(l))
            .map((l) => getLayerBoundingBox(l));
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
        if (target?.type === 'text') {
          const handle = origin.resizeHandle ?? 'se';
          const signedDelta = handle.includes('n') || handle.includes('w') ? -dy : dy;
          const nextSize = Math.round(
            Math.max(14, Math.min(220, (origin.startFontSize ?? 48) + signedDelta * 280))
          );
          updateLayerProps(origin.targetId, { fontSize: nextSize });
        } else if (target) {
          const handle = origin.resizeHandle ?? 'se';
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

    if (activeTool === 'pen' && penDraggingIdxRef.current !== null) {
      const idx = penDraggingIdxRef.current;
      setPenAnchors((prev) =>
        prev.map((a, i) => {
          if (i !== idx) return a;
          if (Math.hypot(nx - a.x, ny - a.y) < 0.006) return a;
          return {
            ...a,
            outX: nx,
            outY: ny,
            inX: Math.max(0, Math.min(1, 2 * a.x - nx)),
            inY: Math.max(0, Math.min(1, 2 * a.y - ny)),
          };
        })
      );
      return;
    }

    if (activeTool === 'ruler') {
      setRulerMeasure((prev) => (prev ? { ...prev, x2: nx, y2: ny } : null));
      return;
    }

    const start = drawPoints.current[0];

    if (activeTool === 'marquee' || activeTool === 'elliptical-marquee' || activeTool === 'lasso') {
      drawPoints.current.push({ x: nx, y: ny });
      const draftSel = {
        x: Math.min(start.x, nx),
        y: Math.min(start.y, ny),
        width: Math.max(0.02, Math.abs(nx - start.x)),
        height: Math.max(0.02, Math.abs(ny - start.y)),
        shape:
          activeTool === 'lasso'
            ? ('lasso' as const)
            : activeTool === 'elliptical-marquee'
              ? ('ellipse' as const)
              : ('rect' as const),
        points: activeTool === 'lasso' ? [...drawPoints.current] : undefined,
      };
      if (selectionMode === 'new') {
        setSelection(draftSel);
      }
      return;
    }

    if (activeTool === 'shape') {
      setDraftShapePreview({
        x: start.x,
        y: start.y,
        dx: nx - start.x,
        dy: ny - start.y,
      });
      return;
    }

    if (activeTool === 'crop' || activeTool === 'perspective-crop') {
      const minX = Math.min(start.x, nx);
      const minY = Math.min(start.y, ny);
      let cw = Math.max(0.06, Math.min(1 - minX, Math.abs(nx - start.x)));
      let ch = Math.max(0.06, Math.min(1 - minY, Math.abs(ny - start.y)));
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

    drawPoints.current.push({ x: nx, y: ny });
    // WYSIWYG Live Stroke / Gradient / Vector Preview Overlay
    const overlay = paintOverlayRef.current;
    if (overlay && drawPoints.current.length >= 1) {
      const ctx = overlay.getContext('2d');
      if (ctx) {
        ctx.clearRect(0, 0, overlay.width, overlay.height);
        ctx.save();
        ctx.globalAlpha = Math.max(0.15, brushOpacity / 100);

        if (activeTool === 'gradient') {
          const p0 = drawPoints.current[0];
          const p1 = drawPoints.current[drawPoints.current.length - 1];
          if (gradientType === 'radial') {
            const rad = Math.max(12, Math.hypot((p1.x - p0.x) * overlay.width, (p1.y - p0.y) * overlay.height));
            const grad = ctx.createRadialGradient(p0.x * overlay.width, p0.y * overlay.height, 2, p0.x * overlay.width, p0.y * overlay.height, rad);
            grad.addColorStop(0, brushColor);
            grad.addColorStop(1, 'transparent');
            ctx.fillStyle = grad;
          } else {
            const grad = ctx.createLinearGradient(p0.x * overlay.width, p0.y * overlay.height, p1.x * overlay.width, p1.y * overlay.height);
            grad.addColorStop(0, brushColor);
            grad.addColorStop(1, 'transparent');
            ctx.fillStyle = grad;
          }
          ctx.fillRect(0, 0, overlay.width, overlay.height);

          // Vector direction indicator line
          ctx.globalAlpha = 1;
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
        } else {
          const widthScale = overlay.width / Math.max(1, renderSize.w);
          const effectiveW =
            activeTool === 'pencil' || activeTool === 'pen'
              ? Math.max(1.5, Math.round(brushSize * 0.3))
              : brushSize;
          ctx.strokeStyle = isPaintingMask
            ? maskPaintMode === 'reveal'
              ? '#22c55e'
              : '#ef4444'
            : activeTool === 'eraser'
              ? '#ef4444'
              : activeTool === 'healing'
                ? '#38bdf8'
                : activeTool === 'retouch'
                  ? '#e4e4e7'
                  : activeTool === 'sharpen'
                    ? '#34d399'
                    : activeTool === 'smudge'
                      ? '#c084fc'
                      : brushColor;
          ctx.lineWidth = Math.max(1.5, effectiveW * widthScale);
          ctx.lineCap = activeTool === 'pencil' ? 'square' : 'round';
          ctx.lineJoin = activeTool === 'pencil' ? 'miter' : 'round';
          ctx.beginPath();
          ctx.moveTo(drawPoints.current[0].x * overlay.width, drawPoints.current[0].y * overlay.height);
          for (const p of drawPoints.current) {
            ctx.lineTo(p.x * overlay.width, p.y * overlay.height);
          }
          ctx.stroke();
        }
        ctx.restore();
      }
    }
  };

  const handlePointerUp = () => {
    const finishedOrigin = dragOrigin.current;
    dragOrigin.current = null;
    setIsDraggingSplit(false);
    setIsDraggingCanvas(false);
    setActiveSnapLines([]);
    if (finishedOrigin?.moved) {
      if (finishedOrigin.mode === 'drag-mask') {
        setIsPreviewDragging(false);
        commitAdjustmentHistory('Move Local Mask');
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
    if (activeTool === 'pen') {
      penDraggingIdxRef.current = null;
      if (isDrawing) setIsDrawing(false);
      drawPoints.current = [];
      return;
    }
    if (!isDrawing) return;
    setIsDrawing(false);

    if (paintOverlayRef.current) {
      const ctx = paintOverlayRef.current.getContext('2d');
      ctx?.clearRect(0, 0, paintOverlayRef.current.width, paintOverlayRef.current.height);
    }

    if ((activeTool === 'marquee' || activeTool === 'elliptical-marquee' || activeTool === 'lasso') && selectionMode !== 'new' && drawPoints.current.length > 0) {
      const start = drawPoints.current[0];
      const end = drawPoints.current[drawPoints.current.length - 1];
      const incoming = {
        x: Math.min(start.x, end.x),
        y: Math.min(start.y, end.y),
        width: Math.max(0.02, Math.abs(end.x - start.x)),
        height: Math.max(0.02, Math.abs(end.y - start.y)),
        shape:
          activeTool === 'lasso'
            ? ('lasso' as const)
            : activeTool === 'elliptical-marquee'
              ? ('ellipse' as const)
              : ('rect' as const),
        points: activeTool === 'lasso' ? [...drawPoints.current] : undefined,
      };
      const merged = combineSelections(preSelectionRef.current, incoming, selectionMode);
      setSelection(merged);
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
      activeTool === 'eraser' ||
      activeTool === 'healing' ||
      activeTool === 'clone-stamp' ||
      activeTool === 'retouch' ||
      activeTool === 'sharpen' ||
      activeTool === 'smudge' ||
      activeTool === 'dodge-burn' ||
      activeTool === 'gradient'
    ) {
      void commitPaintStroke(drawPoints.current, activeTool);
    }
    drawPoints.current = [];
  };

  const handleWheel = (e: React.WheelEvent) => {
    if (e.ctrlKey || e.metaKey || activeTool === 'zoom') {
      e.preventDefault();
      const delta = e.deltaY > 0 ? -0.1 : 0.1;
      setZoom(Math.max(0.25, Math.min(4, Number((zoom + delta).toFixed(2)))));
    }
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOverFile(false);
    if (e.dataTransfer.files?.length) {
      await importImageFiles(e.dataTransfer.files);
    }
  };

  const handleClearSelectionArea = () => {
    if (!activeDoc || !selection) return;
    const selectedLayer = activeDoc.layers.find((l) => l.id === activeDoc.selectedLayerId);
    if (!selectedLayer || selectedLayer.locked) {
      showToast('Select an unlocked layer to clear pixels');
      return;
    }

    const w = renderSize.w;
    const h = renderSize.h;
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d');
    if (!ctx) return;

    const applyEraseToCanvas = (targetLayerMaskMode: boolean) => {
      const maskC = document.createElement('canvas');
      maskC.width = w;
      maskC.height = h;
      const mCtx = maskC.getContext('2d');
      if (mCtx) {
        paintSelectionMaskToContext(mCtx, w, h, '#ffffff', 1);
        const featheredMask =
          selectionFeather > 0 ? applyFeatherToCanvas(maskC, selectionFeather) : maskC;
        ctx.save();
        ctx.globalCompositeOperation = 'destination-out';
        ctx.drawImage(featheredMask, 0, 0);
        ctx.restore();
      }
      if (targetLayerMaskMode) {
        updateLayerProps(
          selectedLayer.id,
          { hasMask: true, maskEnabled: true, maskDataUrl: c.toDataURL('image/png') },
          true
        );
      } else {
        updateLayerProps(selectedLayer.id, { rasterDataUrl: c.toDataURL('image/png') }, true);
      }
      setSelection(null);
      showToast(selectionFeather > 0 ? `Cleared selection (${selectionFeather}px feather)` : 'Cleared selected region');
    };

    if (selectedLayer.type === 'image') {
      if (selectedLayer.maskDataUrl) {
        const mImg = new Image();
        mImg.onload = () => {
          ctx.drawImage(mImg, 0, 0, w, h);
          applyEraseToCanvas(true);
        };
        mImg.src = selectedLayer.maskDataUrl;
      } else {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, w, h);
        applyEraseToCanvas(true);
      }
    } else if (selectedLayer.type === 'paint' && selectedLayer.rasterDataUrl) {
      const pImg = new Image();
      pImg.onload = () => {
        ctx.drawImage(pImg, 0, 0, w, h);
        applyEraseToCanvas(false);
      };
      pImg.src = selectedLayer.rasterDataUrl;
    }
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
    activeTool === 'eraser' ||
    activeTool === 'healing' ||
    activeTool === 'clone-stamp' ||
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

  return (
    <div
      ref={containerRef}
      onWheel={handleWheel}
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragOverFile(true);
      }}
      onDragLeave={() => setIsDragOverFile(false)}
      onDrop={handleDrop}
      className="relative flex-1 overflow-hidden flex items-center justify-center select-none bg-zinc-200 dark:bg-[#0d0d10]"
    >
      {/* Subtle drag-and-drop import indicator */}
      {isDragOverFile && (
        <div className="absolute inset-4 z-30 rounded-xl border-2 border-dashed border-amber-500 bg-amber-500/10 flex items-center justify-center pointer-events-none">
          <span className="text-sm font-medium text-amber-400">Drop image or .pmaster file to open</span>
        </div>
      )}

      {/* Side-by-Side Comparison View */}
      {comparisonMode === 'side-by-side' ? (
        <div className="grid grid-cols-2 gap-3 p-4 w-full h-full items-center justify-items-center">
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
        /* Single Interactive Canvas (or 2-Up Vertical Split) + Rulers, Guides, Free Transform */
        <div
          className={`relative flex items-center justify-center ${
            workspaceArrangement === 'split-vertical' && documents.length > 1 ? 'gap-4' : ''
          }`}
        >
          {showRulers && !compact && (
            <>
              <button
                type="button"
                onClick={(e) => {
                  const rect = e.currentTarget.getBoundingClientRect();
                  const pos = Math.max(0.05, Math.min(0.95, (e.clientX - rect.left) / Math.max(1, rect.width)));
                  addCanvasGuide('h', pos > 0.5 ? 0.5 : pos);
                  showToast('Added horizontal guide — drag on canvas or double-click to remove');
                }}
                title="Click top ruler to drop a horizontal guide"
                className="absolute -top-5 left-0 right-0 h-4 bg-zinc-100/90 dark:bg-zinc-900/90 border border-zinc-300 dark:border-zinc-700 text-[9px] font-mono-nums text-zinc-500 flex items-center justify-between px-2 cursor-s-resize z-20"
              >
                <span>0</span>
                <span>{Math.round(activeDoc.width * 0.25)}</span>
                <span>{Math.round(activeDoc.width * 0.5)}</span>
                <span>{Math.round(activeDoc.width * 0.75)}</span>
                <span>{activeDoc.width}px</span>
              </button>
              <button
                type="button"
                onClick={(e) => {
                  const rect = e.currentTarget.getBoundingClientRect();
                  const pos = Math.max(0.05, Math.min(0.95, (e.clientY - rect.top) / Math.max(1, rect.height)));
                  addCanvasGuide('v', pos);
                  showToast('Added vertical guide — drag on canvas or double-click to remove');
                }}
                title="Click left ruler to drop a vertical guide"
                className="absolute -left-5 top-0 bottom-0 w-4 bg-zinc-100/90 dark:bg-zinc-900/90 border border-zinc-300 dark:border-zinc-700 text-[9px] font-mono-nums text-zinc-500 flex flex-col items-center justify-between py-2 cursor-e-resize z-20"
              >
                <span>0</span>
                <span>{Math.round(activeDoc.height / 2)}</span>
                <span>{activeDoc.height}</span>
              </button>
            </>
          )}

          <div
            className="relative flex items-center justify-center transition-transform duration-75"
            style={{
              transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
            }}
          >
            <div
              className="relative shadow-2xl rounded-sm overflow-hidden alpha-checkerboard"
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerLeave={() => {
                setHoverPos(null);
                handlePointerUp();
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
                const hitText = findHitOverlayLayer(activeDoc.layers, nx, ny, ['text']);
                if (hitText) {
                  setInlineTextEdit({
                    layerId: hitText.id,
                    value: hitText.textContent ?? 'PHOTO MASTER',
                    x: hitText.x ?? 0.5,
                    y: hitText.y ?? 0.5,
                  });
                }
              }}
              style={{ cursor: effectiveCursor }}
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

              {/* User Draggable Canvas Guides */}
              {(activeDoc.guides ?? []).map((g) => (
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
                  title="Drag guide to reposition · Double-click to delete"
                  className={`absolute z-20 ${
                    g.axis === 'v'
                      ? 'top-0 bottom-0 w-0.5 bg-cyan-400 cursor-ew-resize'
                      : 'left-0 right-0 h-0.5 bg-cyan-400 cursor-ns-resize'
                  }`}
                  style={
                    g.axis === 'v'
                      ? { left: `${g.position * 100}%` }
                      : { top: `${g.position * 100}%` }
                  }
                />
              ))}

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
              {activeTool === 'pen' && penAnchors.length > 0 && (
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

              {/* Interactive Draft Crop Frame + Rule-of-Thirds + 8 Resize Handles */}
              {draftCrop && (activeTool === 'crop' || activeTool === 'perspective-crop') && (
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
                    {activeTool === 'perspective-crop' && (
                      <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="w-full h-full opacity-45">
                        <line x1="0" y1="0" x2="100" y2="100" stroke="#fbbf24" strokeWidth="0.6" strokeDasharray="3 2" />
                        <line x1="100" y1="0" x2="0" y2="100" stroke="#fbbf24" strokeWidth="0.6" strokeDasharray="3 2" />
                      </svg>
                    )}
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
              {cloneSource && (activeTool === 'clone-stamp' || activeTool === 'healing') && (
                <div
                  className="absolute w-4 h-4 -ml-2 -mt-2 rounded-full border-2 border-amber-400 pointer-events-none flex items-center justify-center"
                  style={{ left: `${cloneSource.x * 100}%`, top: `${cloneSource.y * 100}%` }}
                >
                  <span className="w-1 h-1 rounded-full bg-amber-400" />
                </div>
              )}

              {/* Live Display-Scaled Brush Diameter Cursor Ring */}
              {hoverPos && isBrushLikeTool && !spacePressed && (() => {
                const displayScale =
                  afterCanvasRef.current && afterCanvasRef.current.clientWidth > 0
                    ? afterCanvasRef.current.clientWidth / Math.max(1, renderSize.w)
                    : 1;
                const rawDiameter = activeTool === 'pencil' ? brushSize * 0.3 : brushSize;
                const ringPx = Math.max(6, Math.round(rawDiameter * displayScale));
                return (
                  <div
                    className="absolute rounded-full border border-white/85 shadow-[0_0_0_1px_rgba(0,0,0,0.65)] pointer-events-none z-10 -translate-x-1/2 -translate-y-1/2"
                    style={{
                      left: `${hoverPos.nx * 100}%`,
                      top: `${hoverPos.ny * 100}%`,
                      width: `${ringPx}px`,
                      height: `${ringPx}px`,
                    }}
                  />
                );
              })()}

              {/* Interactive Layer Bounding Box & 8-Handle + Rotation Free Transform Cage */}
              {(activeTool === 'move' || freeTransformActive) &&
                (() => {
                  const sel = activeDoc.layers.find((l) => l.id === activeDoc.selectedLayerId);
                  if (!sel || sel.locked || !sel.visible || !isOverlayMovableLayer(sel)) return null;
                  if (sel.type === 'paint' && (sel.x ?? 0) === 0 && (sel.y ?? 0) === 0 && (sel.width ?? 1) >= 0.99) {
                    return null;
                  }
                  const box = getLayerBoundingBox(sel);
                  return (
                    <div
                      className={`absolute border-2 ${freeTransformActive ? 'border-cyan-400' : 'border-dashed border-amber-400'} pointer-events-none z-20`}
                      style={{
                        left: `${box.left * 100}%`,
                        top: `${box.top * 100}%`,
                        width: `${box.width * 100}%`,
                        height: `${box.height * 100}%`,
                        transform: sel.rotation ? `rotate(${sel.rotation}deg)` : undefined,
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
                          title="Drag rotation handle"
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
                                resizeHandle: handle,
                                mode: 'resize-layer',
                                targetId: sel.id,
                                moved: false,
                              };
                            }}
                            title={`Drag ${handle.toUpperCase()} handle to resize (Shift=Aspect, Alt=Center)`}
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
        return (
          <div className="absolute bottom-3 left-3 z-30 flex items-center gap-2 px-3 py-1 rounded-md bg-zinc-900/90 text-xs text-sky-300 border border-sky-500/40 font-mono-nums shadow-lg">
            <span>ΔX {dx}px</span>
            <span>ΔY {dy}px</span>
            <span className="text-white font-semibold">L {len}px</span>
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
          Math.abs(tr.perspectiveH) > 0.1;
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
                    updateTransform({ ...DEFAULT_TRANSFORM }, 'Reset Crop & Transform');
                    setDraftCrop(null);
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
        <div className="absolute top-3 left-1/2 -translate-x-1/2 z-30 flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-zinc-900/95 border border-zinc-700 text-xs text-zinc-100 shadow-xl">
          <button
            onClick={() => performObjectRemoval()}
            className="flex items-center gap-1 px-2.5 py-1 rounded bg-amber-500 text-zinc-950 font-medium hover:bg-amber-400 whitespace-nowrap"
          >
            <Eraser className="w-3.5 h-3.5" /> AI Remove Object
          </button>
          <button
            onClick={() => {
              const c = document.createElement('canvas');
              c.width = renderSize.w;
              c.height = renderSize.h;
              const ctx = c.getContext('2d');
              if (ctx) {
                paintSelectionMaskToContext(ctx, c.width, c.height, brushColor, brushOpacity / 100);
                addLayer('paint', {
                  name: 'Selection Fill',
                  rasterDataUrl: c.toDataURL('image/png'),
                  ...(activeDoc.crop
                    ? {
                        x: activeDoc.crop.x,
                        y: activeDoc.crop.y,
                        width: activeDoc.crop.width,
                        height: activeDoc.crop.height,
                      }
                    : {}),
                });
              }
              setSelection(null);
            }}
            className="flex items-center gap-1 px-2.5 py-1 rounded bg-zinc-800 hover:bg-zinc-700 whitespace-nowrap"
          >
            <PaintBucket className="w-3.5 h-3.5" /> Fill
          </button>
          <button
            onClick={handleClearSelectionArea}
            className="flex items-center gap-1 px-2.5 py-1 rounded bg-zinc-800 hover:bg-zinc-700 whitespace-nowrap"
          >
            <Trash2 className="w-3.5 h-3.5" /> Clear
          </button>
          <button
            onClick={() => {
              applyCropRect({
                x: selection.x,
                y: selection.y,
                width: selection.width,
                height: selection.height,
              });
              setSelection(null);
            }}
            className="flex items-center gap-1 px-2.5 py-1 rounded bg-zinc-800 hover:bg-zinc-700 whitespace-nowrap"
          >
            <Crop className="w-3.5 h-3.5" /> Crop
          </button>
          <button
            onClick={() => setSelectAndMaskModalOpen(true)}
            className="flex items-center gap-1 px-2.5 py-1 rounded bg-zinc-800 hover:bg-zinc-700 whitespace-nowrap"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" /> Select & Mask
          </button>
          <button
            onClick={() => setSelection(null)}
            className="p-1 rounded hover:bg-zinc-800 text-zinc-400 hover:text-zinc-100"
            title="Deselect (Esc)"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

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
