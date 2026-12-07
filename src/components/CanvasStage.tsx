import React, { useEffect, useRef, useState } from 'react';
import { useEditor } from '../state/EditorContext';
import { renderDocumentToCanvas } from '../layers/compositor';
import { DEFAULT_TRANSFORM } from '../preset-engine/engine';
import { CropRect, LayerItem } from '../types/editor';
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
  Sparkles,
  SplitSquareHorizontal,
  X,
} from 'lucide-react';
import { computeFloodFillRegion } from '../services/pixelTools';

function isOverlayMovableLayer(layer: LayerItem): boolean {
  return (
    layer.type === 'text' ||
    layer.type === 'shape' ||
    (layer.type === 'image' && Boolean(layer.rasterDataUrl))
  );
}

export const CanvasStage: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const {
    activeDoc,
    activePreset,
    activeTool,
    brushSize,
    brushColor,
    brushOpacity,
    shapeKindChoice,
    toolTolerance,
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
    autoCropSuggestions,
    autoCropSubject,
    runAutoCropAnalysis,
    applyAutoCropSuggestion,
    addLayer,
    selectLayer,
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
    importImageFiles,
    performObjectRemoval,
    showToast,
  } = useEditor();

  const afterCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const beforeCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const paintOverlayRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const [isHoldingOriginal, setIsHoldingOriginal] = useState(false);
  const [isDraggingSplit, setIsDraggingSplit] = useState(false);
  const [isDraggingCanvas, setIsDraggingCanvas] = useState(false);
  const [isDrawing, setIsDrawing] = useState(false);
  const [draftCrop, setDraftCrop] = useState<CropRect | null>(null);
  const [cloneSource, setCloneSource] = useState<{ x: number; y: number } | null>(null);
  const [isDragOverFile, setIsDragOverFile] = useState(false);

  const dragOrigin = useRef<{
    x: number;
    y: number;
    startX: number;
    startY: number;
    startW?: number;
    startH?: number;
    startFontSize?: number;
    mode?: 'pan' | 'move-layer' | 'resize-layer' | 'drag-mask';
    targetId?: string;
    moved?: boolean;
  } | null>(null);
  const drawPoints = useRef<Array<{ x: number; y: number }>>([]);
  const [renderSize, setRenderSize] = useState<{ w: number; h: number }>({ w: 800, h: 600 });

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
    compact,
    isPreviewDragging,
  ]);

  const getNormalizedCoords = (clientX: number, clientY: number) => {
    const canvas = afterCanvasRef.current;
    if (!canvas) return { nx: 0.5, ny: 0.5 };
    const rect = canvas.getBoundingClientRect();
    const nx = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
    const ny = Math.max(0, Math.min(1, (clientY - rect.top) / Math.max(1, rect.height)));
    return { nx, ny };
  };

  const commitPaintStroke = (
    points: Array<{ x: number; y: number }>,
    mode: 'brush' | 'pencil' | 'eraser' | 'healing' | 'clone-stamp' | 'retouch' | 'gradient' | 'pen'
  ) => {
    if (!activeDoc || points.length === 0) return;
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
    const ctx = c.getContext('2d');
    if (!ctx) return;

    // Interactive Layer Mask Painting Mode (Reveal = white alpha, Hide = erase alpha)
    if (isPaintingMask && selectedLayer && (mode === 'brush' || mode === 'eraser')) {
      const paintMaskStrokes = () => {
        ctx.save();
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.lineWidth = brushSize;
        ctx.globalAlpha = Math.max(0.08, brushOpacity / 100);
        const effectiveHide = maskPaintMode === 'hide' || mode === 'eraser';
        if (effectiveHide) {
          ctx.globalCompositeOperation = 'destination-out';
          ctx.strokeStyle = 'rgba(0,0,0,1)';
        } else {
          ctx.globalCompositeOperation = 'source-over';
          ctx.strokeStyle = '#ffffff';
        }
        ctx.beginPath();
        ctx.moveTo(points[0].x * w, points[0].y * h);
        for (let i = 1; i < points.length; i++) {
          ctx.lineTo(points[i].x * w, points[i].y * h);
        }
        if (points.length === 1) {
          ctx.lineTo(points[0].x * w + 0.5, points[0].y * h + 0.5);
        }
        ctx.stroke();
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

    const finalize = (targetLayerIsImageErase = false) => {
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.globalAlpha = Math.max(0.05, brushOpacity / 100);

      if (mode === 'eraser') {
        ctx.globalCompositeOperation = 'destination-out';
        ctx.strokeStyle = 'rgba(0,0,0,1)';
        ctx.lineWidth = brushSize;
      } else if (mode === 'gradient' && points.length >= 2) {
        const p0 = points[0];
        const p1 = points[points.length - 1];
        const grad = ctx.createLinearGradient(p0.x * w, p0.y * h, p1.x * w, p1.y * h);
        grad.addColorStop(0, brushColor);
        grad.addColorStop(1, 'transparent');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);
      } else if (mode === 'clone-stamp' && afterCanvasRef.current) {
        const srcNorm = cloneSource ?? {
          x: Math.max(0.05, points[0].x - 0.12),
          y: Math.max(0.05, points[0].y - 0.08),
        };
        const dxNorm = srcNorm.x - points[0].x;
        const dyNorm = srcNorm.y - points[0].y;
        const r = Math.max(4, Math.round(brushSize / 2));
        for (let i = 0; i < points.length; i++) {
          const sx = Math.max(r, Math.min(w - r, Math.round((points[i].x + dxNorm) * w)));
          const sy = Math.max(r, Math.min(h - r, Math.round((points[i].y + dyNorm) * h)));
          const tx = Math.round(points[i].x * w);
          const ty = Math.round(points[i].y * h);
          ctx.save();
          ctx.beginPath();
          ctx.arc(tx, ty, r, 0, Math.PI * 2);
          ctx.clip();
          ctx.drawImage(afterCanvasRef.current, sx - r, sy - r, r * 2, r * 2, tx - r, ty - r, r * 2, r * 2);
          ctx.restore();
        }
      } else if ((mode === 'healing' || mode === 'retouch') && afterCanvasRef.current) {
        const aCtx = afterCanvasRef.current.getContext('2d');
        const sx = Math.max(0, Math.min(w - 1, Math.round(points[0].x * w)));
        const sy = Math.max(0, Math.min(h - 1, Math.round(points[0].y * h)));
        const pix = aCtx ? aCtx.getImageData(sx, sy, 1, 1).data : [215, 200, 190];
        const alpha = mode === 'retouch' ? 0.25 : 0.55;
        const tone = `rgba(${pix[0]}, ${pix[1]}, ${pix[2]}, ${alpha})`;
        ctx.strokeStyle = tone;
        ctx.lineWidth = brushSize * 1.1;
        ctx.shadowColor = tone;
        ctx.shadowBlur = 10;
      } else {
        ctx.strokeStyle = brushColor;
        ctx.lineWidth = mode === 'pencil' ? Math.max(1, Math.round(brushSize * 0.25)) : mode === 'pen' ? 3 : brushSize;
      }

      if (mode !== 'gradient' && mode !== 'clone-stamp') {
        ctx.beginPath();
        ctx.moveTo(points[0].x * w, points[0].y * h);
        for (let i = 1; i < points.length; i++) {
          ctx.lineTo(points[i].x * w, points[i].y * h);
        }
        ctx.stroke();
      }
      ctx.restore();

      const dataUrl = c.toDataURL('image/png');
      if (targetLayerIsImageErase && selectedLayer) {
        updateLayerProps(selectedLayer.id, { rasterDataUrl: dataUrl }, true);
      } else if (selectedLayer && selectedLayer.type === 'paint') {
        updateLayerProps(selectedLayer.id, { rasterDataUrl: dataUrl }, true);
      } else {
        addLayer('paint', {
          name:
            mode === 'gradient'
              ? 'Gradient Fill'
              : mode === 'pen'
                ? 'Vector Pen Stroke'
                : mode === 'clone-stamp'
                  ? 'Clone Stamp Layer'
                  : `Brush (${mode})`,
          rasterDataUrl: dataUrl,
        });
      }
    };

    if (mode === 'eraser' && selectedLayer?.type === 'image') {
      const srcImg = new Image();
      srcImg.onload = () => {
        ctx.drawImage(srcImg, 0, 0, w, h);
        finalize(true);
      };
      srcImg.src = selectedLayer.rasterDataUrl ?? activeDoc.originalDataUrl;
    } else if (selectedLayer?.type === 'paint' && selectedLayer.rasterDataUrl) {
      const img = new Image();
      img.onload = () => {
        ctx.drawImage(img, 0, 0, w, h);
        finalize(false);
      };
      img.src = selectedLayer.rasterDataUrl;
    } else {
      finalize(false);
    }
  };

  const handlePointerDown = (e: React.PointerEvent) => {
    if (!activeDoc) return;

    if (activeTool === 'hand') {
      setIsDraggingCanvas(true);
      dragOrigin.current = { x: e.clientX, y: e.clientY, startX: pan.x, startY: pan.y, mode: 'pan' };
      return;
    }

    if (activeTool === 'zoom') {
      setZoom(e.shiftKey ? Math.max(0.25, zoom - 0.25) : Math.min(4, zoom + 0.25));
      return;
    }

    const { nx, ny } = getNormalizedCoords(e.clientX, e.clientY);

    if (activeTool === 'clone-stamp' && e.altKey && afterCanvasRef.current) {
      setCloneSource({ x: nx, y: ny });
      showToast('Clone Stamp source point set');
      return;
    }

    if (afterCanvasRef.current) {
      const ctx = afterCanvasRef.current.getContext('2d');
      if (ctx) {
        const px = Math.floor(nx * (afterCanvasRef.current.width - 1));
        const py = Math.floor(ny * (afterCanvasRef.current.height - 1));
        const pix = ctx.getImageData(px, py, 1, 1).data;
        const hex = `#${[pix[0], pix[1], pix[2]].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
        setSampledColor(hex);
      }
    }

    if (activeTool === 'move') {
      const selectedLayer = activeDoc.layers.find((l) => l.id === activeDoc.selectedLayerId);
      if (selectedLayer && !selectedLayer.locked && isOverlayMovableLayer(selectedLayer)) {
        setIsDraggingCanvas(true);
        dragOrigin.current = {
          x: nx,
          y: ny,
          startX: selectedLayer.x ?? (selectedLayer.type === 'text' ? 0.5 : 0.1),
          startY: selectedLayer.y ?? (selectedLayer.type === 'text' ? 0.8 : 0.1),
          mode: 'move-layer',
          targetId: selectedLayer.id,
          moved: false,
        };
      } else {
        const movable = activeDoc.layers.find((l) => l.visible && !l.locked && isOverlayMovableLayer(l));
        if (movable) {
          selectLayer(movable.id);
          setIsDraggingCanvas(true);
          dragOrigin.current = {
            x: nx,
            y: ny,
            startX: movable.x ?? (movable.type === 'text' ? 0.5 : 0.1),
            startY: movable.y ?? (movable.type === 'text' ? 0.8 : 0.1),
            mode: 'move-layer',
            targetId: movable.id,
            moved: false,
          };
        }
      }
      return;
    }

    if (activeTool === 'text') {
      addLayer('text', {
        name: 'Headline Text',
        textContent: 'PHOTO MASTER',
        textColor: brushColor,
        fontSize: Math.round(activeDoc.width * 0.055),
        x: nx,
        y: ny,
      });
      showToast('Added text layer — edit text in Top Bar or Properties');
      return;
    }

    if (activeTool === 'shape') {
      addLayer('shape', {
        name: `Shape (${shapeKindChoice})`,
        shapeKind: shapeKindChoice,
        fillColor: brushColor,
        strokeColor: '#ffffff',
        strokeWidth: 2,
        x: Math.max(0, nx - 0.12),
        y: Math.max(0, ny - 0.08),
        width: 0.24,
        height: shapeKindChoice === 'circle' ? 0.24 : 0.16,
      });
      showToast(`Added ${shapeKindChoice} shape layer`);
      return;
    }

    if (activeTool === 'paint-bucket' && afterCanvasRef.current) {
      const aCtx = afterCanvasRef.current.getContext('2d');
      if (!aCtx) return;
      const w = afterCanvasRef.current.width;
      const h = afterCanvasRef.current.height;
      const imgData = aCtx.getImageData(0, 0, w, h);
      const region = computeFloodFillRegion(imgData.data, w, h, nx * w, ny * h, toolTolerance);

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
          opacity: 75,
          blendMode: 'source-over',
        });
        showToast(`Filled ${region.pixelCount.toLocaleString()} connected pixels`);
      }
      return;
    }

    if (activeTool === 'magic-wand' && afterCanvasRef.current) {
      const aCtx = afterCanvasRef.current.getContext('2d');
      if (!aCtx) return;
      const w = afterCanvasRef.current.width;
      const h = afterCanvasRef.current.height;
      const imgData = aCtx.getImageData(0, 0, w, h);
      const region = computeFloodFillRegion(imgData.data, w, h, nx * w, ny * h, toolTolerance);
      setSelection({
        ...region.bounds,
        shape: 'wand',
      });
      showToast(`Magic Wand selected ${region.pixelCount.toLocaleString()} px`);
      return;
    }

    if (activeTool === 'marquee' || activeTool === 'lasso') {
      setIsDrawing(true);
      drawPoints.current = [{ x: nx, y: ny }];
      setSelection({ x: nx, y: ny, width: 0.01, height: 0.01, shape: activeTool === 'lasso' ? 'lasso' : 'rect' });
      return;
    }

    if (activeTool === 'crop' || activeTool === 'perspective-crop') {
      setIsDrawing(true);
      drawPoints.current = [{ x: nx, y: ny }];
      setDraftCrop({ x: nx, y: ny, width: 0.05, height: 0.05 });
      return;
    }

    if (
      activeTool === 'brush' ||
      activeTool === 'pencil' ||
      activeTool === 'eraser' ||
      activeTool === 'healing' ||
      activeTool === 'clone-stamp' ||
      activeTool === 'retouch' ||
      activeTool === 'gradient' ||
      activeTool === 'pen'
    ) {
      setIsDrawing(true);
      drawPoints.current = [{ x: nx, y: ny }];
    }
  };

  const handlePointerMove = (e: React.PointerEvent) => {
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
      } else if (origin.mode === 'move-layer' && activeDoc && origin.targetId) {
        const { nx, ny } = getNormalizedCoords(e.clientX, e.clientY);
        const dx = nx - origin.x;
        const dy = ny - origin.y;
        origin.moved = true;
        updateLayerProps(origin.targetId, {
          x: Math.max(0.02, Math.min(0.95, origin.startX + dx)),
          y: Math.max(0.02, Math.min(0.95, origin.startY + dy)),
        });
      } else if (origin.mode === 'resize-layer' && activeDoc && origin.targetId) {
        const { nx, ny } = getNormalizedCoords(e.clientX, e.clientY);
        const dx = nx - origin.x;
        const dy = ny - origin.y;
        origin.moved = true;
        const target = activeDoc.layers.find((l) => l.id === origin.targetId);
        if (target?.type === 'text') {
          const nextSize = Math.round(Math.max(14, Math.min(220, (origin.startFontSize ?? 48) + dy * 280)));
          updateLayerProps(origin.targetId, { fontSize: nextSize });
        } else if (target) {
          updateLayerProps(origin.targetId, {
            width: Math.max(0.06, Math.min(1, (origin.startW ?? 0.3) + dx)),
            height: Math.max(0.06, Math.min(1, (origin.startH ?? 0.3) + dy)),
          });
        }
      } else if (origin.mode === 'drag-mask' && activeDoc && origin.targetId) {
        const { nx, ny } = getNormalizedCoords(e.clientX, e.clientY);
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
      }
      return;
    }

    if (!isDrawing) return;
    const { nx, ny } = getNormalizedCoords(e.clientX, e.clientY);
    const start = drawPoints.current[0];

    if (activeTool === 'marquee' || activeTool === 'lasso') {
      drawPoints.current.push({ x: nx, y: ny });
      setSelection({
        x: Math.min(start.x, nx),
        y: Math.min(start.y, ny),
        width: Math.max(0.02, Math.abs(nx - start.x)),
        height: Math.max(0.02, Math.abs(ny - start.y)),
        shape: activeTool === 'lasso' ? 'lasso' : 'rect',
        points: activeTool === 'lasso' ? [...drawPoints.current] : undefined,
      });
      return;
    }

    if (activeTool === 'crop' || activeTool === 'perspective-crop') {
      let cw = Math.max(0.08, Math.abs(nx - start.x));
      let ch = Math.max(0.08, Math.abs(ny - start.y));
      if (cropAspectRatio !== 'free' && renderSize.w > 0 && renderSize.h > 0) {
        const ratioMap: Record<string, number> = {
          '1:1': 1,
          '4:5': 4 / 5,
          '16:9': 16 / 9,
          '3:4': 3 / 4,
        };
        const targetAspect = ratioMap[cropAspectRatio] ?? 1;
        const imgAspect = renderSize.w / renderSize.h;
        ch = Math.max(0.08, Math.min(1 - Math.min(start.y, ny), (cw * imgAspect) / targetAspect));
      }
      setDraftCrop({
        x: Math.min(start.x, nx),
        y: Math.min(start.y, ny),
        width: cw,
        height: ch,
      });
      return;
    }

    drawPoints.current.push({ x: nx, y: ny });
    // Live stroke preview on overlay canvas
    const overlay = paintOverlayRef.current;
    if (overlay && drawPoints.current.length > 1) {
      const ctx = overlay.getContext('2d');
      if (ctx) {
        ctx.clearRect(0, 0, overlay.width, overlay.height);
        ctx.strokeStyle = isPaintingMask
          ? maskPaintMode === 'reveal'
            ? '#22c55e'
            : '#ef4444'
          : activeTool === 'eraser'
            ? '#ef4444'
            : brushColor;
        ctx.lineWidth = Math.max(2, brushSize * (overlay.width / Math.max(1, renderSize.w)));
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(drawPoints.current[0].x * overlay.width, drawPoints.current[0].y * overlay.height);
        for (const p of drawPoints.current) {
          ctx.lineTo(p.x * overlay.width, p.y * overlay.height);
        }
        ctx.stroke();
      }
    }
  };

  const handlePointerUp = () => {
    const finishedOrigin = dragOrigin.current;
    dragOrigin.current = null;
    setIsDraggingSplit(false);
    setIsDraggingCanvas(false);
    if (finishedOrigin?.moved) {
      if (finishedOrigin.mode === 'drag-mask') {
        setIsPreviewDragging(false);
        commitAdjustmentHistory('Move Local Mask');
      } else if (
        (finishedOrigin.mode === 'move-layer' || finishedOrigin.mode === 'resize-layer') &&
        finishedOrigin.targetId
      ) {
        updateLayerProps(
          finishedOrigin.targetId,
          {},
          true
        );
      }
    }
    if (!isDrawing) return;
    setIsDrawing(false);

    if (paintOverlayRef.current) {
      const ctx = paintOverlayRef.current.getContext('2d');
      ctx?.clearRect(0, 0, paintOverlayRef.current.width, paintOverlayRef.current.height);
    }

    if (
      activeTool === 'brush' ||
      activeTool === 'pencil' ||
      activeTool === 'eraser' ||
      activeTool === 'healing' ||
      activeTool === 'clone-stamp' ||
      activeTool === 'retouch' ||
      activeTool === 'gradient' ||
      activeTool === 'pen'
    ) {
      commitPaintStroke(drawPoints.current, activeTool);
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

  if (!activeDoc) {
    return (
      <div className="flex-1 flex items-center justify-center bg-zinc-100 dark:bg-zinc-950 text-zinc-500 text-sm">
        Loading workspace photo...
      </div>
    );
  }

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
        /* Single Interactive Canvas + Split Slider / Hold Comparison */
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
            onPointerLeave={handlePointerUp}
            style={{
              cursor:
                activeTool === 'hand'
                  ? 'grab'
                  : activeTool === 'zoom'
                    ? 'zoom-in'
                    : activeTool === 'move'
                      ? 'default'
                      : 'crosshair',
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

            {/* Live Brush Stroke Preview Overlay */}
            <canvas
              ref={paintOverlayRef}
              width={renderSize.w}
              height={renderSize.h}
              className="absolute inset-0 w-full h-full pointer-events-none"
            />

            {/* Selection Marquee Overlay */}
            {selection && (
              <div
                className="absolute border border-dashed border-amber-400 bg-amber-400/10 pointer-events-none"
                style={{
                  left: `${selection.x * 100}%`,
                  top: `${selection.y * 100}%`,
                  width: `${selection.width * 100}%`,
                  height: `${selection.height * 100}%`,
                  borderRadius: selection.shape === 'lasso' ? '999px' : '2px',
                }}
              />
            )}

            {/* Draft Crop Overlay */}
            {draftCrop && (
              <div
                className="absolute border-2 border-amber-400 bg-black/25 pointer-events-none"
                style={{
                  left: `${draftCrop.x * 100}%`,
                  top: `${draftCrop.y * 100}%`,
                  width: `${draftCrop.width * 100}%`,
                  height: `${draftCrop.height * 100}%`,
                }}
              />
            )}

            {/* Clone Stamp Source Marker */}
            {cloneSource && activeTool === 'clone-stamp' && (
              <div
                className="absolute w-4 h-4 -ml-2 -mt-2 rounded-full border-2 border-amber-400 pointer-events-none"
                style={{ left: `${cloneSource.x * 100}%`, top: `${cloneSource.y * 100}%` }}
              />
            )}

            {/* Interactive Layer Bounding Box & Resize Handle (Move Tool) */}
            {activeTool === 'move' &&
              (() => {
                const sel = activeDoc.layers.find((l) => l.id === activeDoc.selectedLayerId);
                if (!sel || sel.locked || !sel.visible || !isOverlayMovableLayer(sel)) return null;
                const box =
                  sel.type === 'text'
                    ? {
                        left: Math.max(0.02, (sel.x ?? 0.5) - 0.18),
                        top: Math.max(0.02, (sel.y ?? 0.8) - 0.08),
                        width: 0.36,
                        height: 0.14,
                      }
                    : {
                        left: sel.x ?? 0.1,
                        top: sel.y ?? 0.1,
                        width: sel.width ?? 0.8,
                        height: sel.height ?? 0.8,
                      };
                return (
                  <div
                    className="absolute border-2 border-dashed border-amber-400 pointer-events-none z-20"
                    style={{
                      left: `${box.left * 100}%`,
                      top: `${box.top * 100}%`,
                      width: `${box.width * 100}%`,
                      height: `${box.height * 100}%`,
                    }}
                  >
                    <div
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        const { nx, ny } = getNormalizedCoords(e.clientX, e.clientY);
                        setIsDraggingCanvas(true);
                        dragOrigin.current = {
                          x: nx,
                          y: ny,
                          startX: sel.x ?? 0.1,
                          startY: sel.y ?? 0.1,
                          startW: sel.width ?? box.width,
                          startH: sel.height ?? box.height,
                          startFontSize: sel.fontSize ?? 48,
                          mode: 'resize-layer',
                          targetId: sel.id,
                          moved: false,
                        };
                      }}
                      title="Drag corner to resize layer"
                      className="absolute -bottom-1.5 -right-1.5 w-3.5 h-3.5 rounded-sm bg-amber-500 border border-zinc-950 pointer-events-auto cursor-nwse-resize shadow"
                    />
                  </div>
                );
              })()}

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
      )}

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
                {autoCropSubject ? `Subject: ${autoCropSubject}` : 'Crop & Transform'}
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
                    applyCropRect(draftCrop);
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
                    onClick={() => applyAutoCropSuggestion(sug)}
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

      {/* Contextual Selection Action Bar */}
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
                ctx.fillStyle = brushColor;
                ctx.globalAlpha = brushOpacity / 100;
                ctx.fillRect(
                  selection.x * c.width,
                  selection.y * c.height,
                  selection.width * c.width,
                  selection.height * c.height
                );
                addLayer('paint', {
                  name: 'Selection Fill',
                  rasterDataUrl: c.toDataURL('image/png'),
                });
              }
              setSelection(null);
            }}
            className="flex items-center gap-1 px-2.5 py-1 rounded bg-zinc-800 hover:bg-zinc-700 whitespace-nowrap"
          >
            <PaintBucket className="w-3.5 h-3.5" /> Fill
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
