/**
 * Smart Magnetic Alignment Guides
 * Computes horizontal and vertical snap guides when dragging layers, artboards, or vertices
 * against document center, outer edges, rule-of-thirds lines, and sibling layer bounds.
 */

export interface SnapTargetRect {
  id: string;
  x: number; // normalized [0..1]
  y: number;
  width?: number;
  height?: number;
}

export interface SmartGuideLine {
  axis: 'x' | 'y';
  position: number; // normalized [0..1]
  label: string;
  kind: 'center' | 'edge' | 'third' | 'sibling';
}

export interface SmartSnapResult {
  x: number;
  y: number;
  snappedX: boolean;
  snappedY: boolean;
  guides: SmartGuideLine[];
}

export function computeSmartSnap(
  targetX: number,
  targetY: number,
  siblings: SnapTargetRect[] = [],
  options?: {
    enabled?: boolean;
    thresholdNorm?: number;
    includeThirds?: boolean;
  }
): SmartSnapResult {
  const enabled = options?.enabled ?? true;
  if (!enabled) {
    return { x: targetX, y: targetY, snappedX: false, snappedY: false, guides: [] };
  }

  const threshold = Math.max(0.004, Math.min(0.05, options?.thresholdNorm ?? 0.015));
  const includeThirds = options?.includeThirds ?? true;

  const candidatesX: SmartGuideLine[] = [
    { axis: 'x', position: 0, label: 'Left Edge', kind: 'edge' },
    { axis: 'x', position: 0.5, label: 'Center X', kind: 'center' },
    { axis: 'x', position: 1, label: 'Right Edge', kind: 'edge' },
  ];
  const candidatesY: SmartGuideLine[] = [
    { axis: 'y', position: 0, label: 'Top Edge', kind: 'edge' },
    { axis: 'y', position: 0.5, label: 'Center Y', kind: 'center' },
    { axis: 'y', position: 1, label: 'Bottom Edge', kind: 'edge' },
  ];

  if (includeThirds) {
    candidatesX.push(
      { axis: 'x', position: 1 / 3, label: '1/3', kind: 'third' },
      { axis: 'x', position: 2 / 3, label: '2/3', kind: 'third' }
    );
    candidatesY.push(
      { axis: 'y', position: 1 / 3, label: '1/3', kind: 'third' },
      { axis: 'y', position: 2 / 3, label: '2/3', kind: 'third' }
    );
  }

  for (const sib of siblings) {
    candidatesX.push({ axis: 'x', position: sib.x, label: 'Layer X', kind: 'sibling' });
    candidatesY.push({ axis: 'y', position: sib.y, label: 'Layer Y', kind: 'sibling' });
  }

  let bestX: SmartGuideLine | null = null;
  let bestDx = threshold;
  for (const c of candidatesX) {
    const d = Math.abs(targetX - c.position);
    if (d <= bestDx) {
      bestDx = d;
      bestX = c;
    }
  }

  let bestY: SmartGuideLine | null = null;
  let bestDy = threshold;
  for (const c of candidatesY) {
    const d = Math.abs(targetY - c.position);
    if (d <= bestDy) {
      bestDy = d;
      bestY = c;
    }
  }

  const guides: SmartGuideLine[] = [];
  if (bestX) guides.push(bestX);
  if (bestY) guides.push(bestY);

  return {
    x: bestX ? bestX.position : targetX,
    y: bestY ? bestY.position : targetY,
    snappedX: Boolean(bestX),
    snappedY: Boolean(bestY),
    guides,
  };
}

/**
 * Snaps a normalized coordinate onto a uniform grid spacing (e.g., 0.05 = 5% steps).
 */
export function snapPointToGrid(x: number, y: number, stepNorm = 0.05): { x: number; y: number } {
  const s = Math.max(0.005, Math.min(0.25, stepNorm));
  return {
    x: Math.max(0, Math.min(1, Number((Math.round(x / s) * s).toFixed(4)))),
    y: Math.max(0, Math.min(1, Number((Math.round(y / s) * s).toFixed(4)))),
  };
}
