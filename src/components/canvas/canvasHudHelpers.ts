import { LayerItem, SelectionRect } from '../../types/editor';

export interface InteractionHudInput {
  hasDoc: boolean;
  isMiddlePanning: boolean;
  pan: { x: number; y: number };
  zoom: number;
  viewRotationDeg: number;
  liveMoveDelta: { dx: number; dy: number } | null;
  draftCropRect: { x: number; y: number; w: number; h: number } | null;
  rulerLine: { x0: number; y0: number; x1: number; y1: number } | null;
  showBrushHud: boolean;
  brushSize: number;
  isMarqueeDragging: boolean;
  selection: SelectionRect | null;
  freeTransformActive: boolean;
  selectedLayer: LayerItem | null;
  docWidth: number;
  docHeight: number;
}

export interface InteractionHudState {
  visible: boolean;
  label: string;
  zoomPercent?: number;
  widthPx?: number;
  heightPx?: number;
  xPx?: number;
  yPx?: number;
  deltaX?: number;
  deltaY?: number;
  angleDeg?: number;
  scalePercent?: number;
}

/**
 * Computes the prioritized on-canvas readout state for active pan, move,
 * crop, ruler, marquee selection, free transform, brush resize, and view rotation.
 */
export function deriveInteractionHudState(input: InteractionHudInput): InteractionHudState {
  if (!input.hasDoc) {
    return { visible: false, label: '' };
  }

  const zoomPercent = input.zoom * 100;
  const docW = Math.max(1, input.docWidth);
  const docH = Math.max(1, input.docHeight);

  if (input.isMiddlePanning) {
    return {
      visible: true,
      label: 'Pan',
      zoomPercent,
      deltaX: input.pan.x,
      deltaY: input.pan.y,
    };
  }

  if (input.liveMoveDelta) {
    return {
      visible: true,
      label: 'Move',
      zoomPercent,
      deltaX: input.liveMoveDelta.dx,
      deltaY: input.liveMoveDelta.dy,
    };
  }

  if (input.draftCropRect) {
    return {
      visible: true,
      label: 'Crop',
      zoomPercent,
      xPx: input.draftCropRect.x * docW,
      yPx: input.draftCropRect.y * docH,
      widthPx: input.draftCropRect.w * docW,
      heightPx: input.draftCropRect.h * docH,
    };
  }

  if (input.rulerLine) {
    const dx = (input.rulerLine.x1 - input.rulerLine.x0) * docW;
    const dy = (input.rulerLine.y1 - input.rulerLine.y0) * docH;
    const angleDeg = (Math.atan2(dy, dx) * 180) / Math.PI;
    return {
      visible: true,
      label: 'Ruler',
      zoomPercent,
      deltaX: dx,
      deltaY: dy,
      angleDeg,
    };
  }

  if (input.isMarqueeDragging && input.selection) {
    return {
      visible: true,
      label: input.selection.shape === 'ellipse' ? 'Ellipse' : 'Select',
      zoomPercent,
      xPx: input.selection.x * docW,
      yPx: input.selection.y * docH,
      widthPx: input.selection.width * docW,
      heightPx: input.selection.height * docH,
    };
  }

  if (input.freeTransformActive && input.selectedLayer) {
    const layer = input.selectedLayer;
    const lw = (layer.width ?? 1) * docW;
    const lh = (layer.height ?? 1) * docH;
    const rawScale = (layer as { scale?: number }).scale;
    const scalePercent = typeof rawScale === 'number' ? rawScale * 100 : (layer.width ?? 1) * 100;
    const angleDeg = typeof layer.rotation === 'number' ? layer.rotation : 0;
    return {
      visible: true,
      label: 'Transform',
      zoomPercent,
      widthPx: lw,
      heightPx: lh,
      xPx: (layer.x ?? 0) * docW,
      yPx: (layer.y ?? 0) * docH,
      scalePercent,
      angleDeg: angleDeg !== 0 ? angleDeg : undefined,
    };
  }

  if (input.showBrushHud) {
    return {
      visible: true,
      label: 'Brush',
      zoomPercent,
      widthPx: input.brushSize,
      heightPx: input.brushSize,
    };
  }

  if (input.viewRotationDeg !== 0) {
    return {
      visible: true,
      label: 'View',
      zoomPercent,
      angleDeg: input.viewRotationDeg,
    };
  }

  return { visible: false, label: '' };
}
