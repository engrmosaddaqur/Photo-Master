import {
  BezierAnchor,
  LayerItem,
  PhotoDocument,
  SnapModeFlags,
  SnapReferenceLine,
  SnapTargetKind,
} from '../types/editor';

export const DEFAULT_SNAP_MODES: SnapModeFlags = {
  enabled: true,
  endpoint: true,
  midpoint: true,
  intersection: true,
  perpendicular: true,
  center: true,
  tangent: true,
  quadrant: true,
  polar: true,
  polarStepDeg: 45,
  smartSpacing: true,
  grid: false,
  guides: true,
  showReferenceLines: true,
  showRuleOfThirds: false,
  showCenterAxes: false,
  gridDivisions: 12,
  tolerancePx: 12,
};

export interface PrecisionSnapPoint {
  x: number;
  y: number;
}

export interface SnapGeometrySegment {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  source: string;
  isGuide?: boolean;
}

export interface SnapRightAngleMarker {
  x: number;
  y: number;
  ux: number;
  uy: number;
  vx: number;
  vy: number;
}

export interface PrecisionSnapResult {
  snapped: PrecisionSnapPoint;
  didSnap: boolean;
  kind: SnapTargetKind | null;
  label: string;
  referenceLines: SnapReferenceLine[];
  rightAngleAt?: SnapRightAngleMarker;
}

export interface PrecisionSnapContext {
  doc: Pick<PhotoDocument, 'width' | 'height' | 'layers' | 'guides' | 'savedPaths' | 'artboards'>;
  snapModes: SnapModeFlags;
  anchorOrigin?: PrecisionSnapPoint | null;
  movingBox?: { left: number; top: number; width: number; height: number } | null;
  draftPenAnchors?: BezierAnchor[];
  draftPolyPoints?: PrecisionSnapPoint[];
  excludeLayerId?: string;
  renderWidthPx?: number;
  renderHeightPx?: number;
  zoom?: number;
}

interface SnapCandidate {
  x: number;
  y: number;
  kind: SnapTargetKind;
  label: string;
  distPx: number;
  priority: number;
  referenceLines: SnapReferenceLine[];
  rightAngleAt?: SnapRightAngleMarker;
}

const KIND_PRIORITY: Record<SnapTargetKind, number> = {
  intersection: 8,
  endpoint: 7,
  tangent: 6,
  quadrant: 6,
  midpoint: 5,
  perpendicular: 4,
  'smart-spacing': 3.5,
  center: 3,
  polar: 2.5,
  guide: 2,
  grid: 1,
  extension: 1,
};

export function segmentIntersection(
  a1: PrecisionSnapPoint,
  a2: PrecisionSnapPoint,
  b1: PrecisionSnapPoint,
  b2: PrecisionSnapPoint
): PrecisionSnapPoint | null {
  const rdx = a2.x - a1.x;
  const rdy = a2.y - a1.y;
  const sdx = b2.x - b1.x;
  const sdy = b2.y - b1.y;

  const denom = rdx * sdy - rdy * sdx;
  if (Math.abs(denom) < 1e-9) return null;

  const qpx = b1.x - a1.x;
  const qpy = b1.y - a1.y;

  const t = (qpx * sdy - qpy * sdx) / denom;
  const u = (qpx * rdy - qpy * rdx) / denom;

  if (t >= -1e-6 && t <= 1 + 1e-6 && u >= -1e-6 && u <= 1 + 1e-6) {
    return {
      x: Math.max(0, Math.min(1, a1.x + t * rdx)),
      y: Math.max(0, Math.min(1, a1.y + t * rdy)),
    };
  }
  return null;
}

export function projectPointOntoSegment(
  pt: PrecisionSnapPoint,
  a: PrecisionSnapPoint,
  b: PrecisionSnapPoint
): { x: number; y: number; t: number; ux: number; uy: number } | null {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-10) return null;

  const t = ((pt.x - a.x) * dx + (pt.y - a.y) * dy) / lenSq;
  if (t < 0 || t > 1) return null;

  const len = Math.sqrt(lenSq);
  return {
    x: a.x + dx * t,
    y: a.y + dy * t,
    t,
    ux: dx / len,
    uy: dy / len,
  };
}

function resolveLayerBox(
  layer: LayerItem,
  docWidth: number,
  docHeight: number
): { left: number; top: number; width: number; height: number } {
  const x = layer.x ?? (layer.type === 'text' ? 0.5 : 0);
  const y = layer.y ?? (layer.type === 'text' ? 0.8 : 0);
  if (layer.type === 'text') {
    const fSize = layer.fontSize ?? 48;
    const text = layer.textContent ?? 'TEXT';
    const w = Math.max(0.08, Math.min(0.9, (text.length * fSize * 0.56) / Math.max(1, docWidth)));
    const h = Math.max(0.05, Math.min(0.6, (fSize * 1.25) / Math.max(1, docHeight)));
    return { left: x - w / 2, top: y - h / 2, width: w, height: h };
  }
  return {
    left: x,
    top: y,
    width: layer.width ?? 1,
    height: layer.height ?? 1,
  };
}

function buildLayerGeometry(
  doc: Pick<PhotoDocument, 'width' | 'height' | 'layers' | 'guides' | 'savedPaths' | 'artboards'>,
  snapModes: SnapModeFlags,
  draftPenAnchors: BezierAnchor[] = [],
  draftPolyPoints: PrecisionSnapPoint[] = [],
  excludeLayerId?: string
): {
  endpoints: Array<PrecisionSnapPoint & { source: string }>;
  midpoints: Array<PrecisionSnapPoint & { source: string }>;
  centers: Array<PrecisionSnapPoint & { source: string }>;
  circles: Array<{ cx: number; cy: number; rx: number; ry: number; source: string }>;
  siblingBoxes: Array<{ left: number; top: number; width: number; height: number; source: string }>;
  segments: SnapGeometrySegment[];
} {
  const endpoints: Array<PrecisionSnapPoint & { source: string }> = [];
  const midpoints: Array<PrecisionSnapPoint & { source: string }> = [];
  const centers: Array<PrecisionSnapPoint & { source: string }> = [];
  const circles: Array<{ cx: number; cy: number; rx: number; ry: number; source: string }> = [];
  const siblingBoxes: Array<{ left: number; top: number; width: number; height: number; source: string }> = [];
  const segments: SnapGeometrySegment[] = [];

  const pushRect = (left: number, top: number, width: number, height: number, source: string) => {
    const right = left + width;
    const bottom = top + height;
    const cx = left + width / 2;
    const cy = top + height / 2;
    endpoints.push(
      { x: left, y: top, source },
      { x: right, y: top, source },
      { x: right, y: bottom, source },
      { x: left, y: bottom, source }
    );
    midpoints.push(
      { x: cx, y: top, source },
      { x: right, y: cy, source },
      { x: cx, y: bottom, source },
      { x: left, y: cy, source }
    );
    centers.push({ x: cx, y: cy, source });
    segments.push(
      { x1: left, y1: top, x2: right, y2: top, source },
      { x1: right, y1: top, x2: right, y2: bottom, source },
      { x1: right, y1: bottom, x2: left, y2: bottom, source },
      { x1: left, y1: bottom, x2: left, y2: top, source }
    );
  };

  // Canvas outer frame + center
  pushRect(0, 0, 1, 1, 'Canvas');

  // Artboards
  for (const ab of doc.artboards ?? []) {
    const isNorm = ab.width <= 1 && ab.height <= 1;
    const ax = isNorm ? ab.x : ab.x / Math.max(1, doc.width);
    const ay = isNorm ? ab.y : ab.y / Math.max(1, doc.height);
    const aw = isNorm ? ab.width : ab.width / Math.max(1, doc.width);
    const ah = isNorm ? ab.height : ab.height / Math.max(1, doc.height);
    pushRect(ax, ay, aw, ah, ab.name);
  }

  // User Reference Guides
  for (const g of doc.guides ?? []) {
    if (g.axis === 'v') {
      segments.push({ x1: g.position, y1: 0, x2: g.position, y2: 1, source: 'Reference Line', isGuide: true });
      midpoints.push({ x: g.position, y: 0.5, source: 'Reference Line' });
    } else {
      segments.push({ x1: 0, y1: g.position, x2: 1, y2: g.position, source: 'Reference Line', isGuide: true });
      midpoints.push({ x: 0.5, y: g.position, source: 'Reference Line' });
    }
  }

  // Reference Center Axes & Rule of Thirds (when shown as guides)
  if (snapModes.showCenterAxes) {
    segments.push(
      { x1: 0.5, y1: 0, x2: 0.5, y2: 1, source: 'Center Axis V', isGuide: true },
      { x1: 0, y1: 0.5, x2: 1, y2: 0.5, source: 'Center Axis H', isGuide: true }
    );
  }
  if (snapModes.showRuleOfThirds) {
    for (const t of [1 / 3, 2 / 3]) {
      segments.push(
        { x1: t, y1: 0, x2: t, y2: 1, source: 'Rule of Thirds', isGuide: true },
        { x1: 0, y1: t, x2: 1, y2: t, source: 'Rule of Thirds', isGuide: true }
      );
    }
  }

  // Overlay layers (shapes, lines, text, placed paint/image layers)
  for (const l of doc.layers) {
    if (!l.visible || l.id === excludeLayerId) continue;
    if (l.type === 'adjustment' || l.type === 'group') continue;
    // Skip full-frame base image layer since canvas frame already covers 0..1
    const isFullBase =
      (l.type === 'image' || l.type === 'paint') &&
      (l.x ?? 0) === 0 &&
      (l.y ?? 0) === 0 &&
      (l.width ?? 1) === 1 &&
      (l.height ?? 1) === 1;
    if (isFullBase) continue;

    if (l.type === 'shape' && l.shapeKind === 'line') {
      const x1 = l.x ?? 0.2;
      const y1 = l.y ?? 0.2;
      const x2 = x1 + (l.width ?? 0.2);
      const y2 = y1 + (l.height ?? 0);
      endpoints.push({ x: x1, y: y1, source: l.name }, { x: x2, y: y2, source: l.name });
      midpoints.push({ x: (x1 + x2) / 2, y: (y1 + y2) / 2, source: l.name });
      centers.push({ x: (x1 + x2) / 2, y: (y1 + y2) / 2, source: l.name });
      segments.push({ x1, y1, x2, y2, source: l.name });
      continue;
    }

    const box = resolveLayerBox(l, doc.width, doc.height);
    if (box.width < 0.92 || box.height < 0.92) {
      siblingBoxes.push({ ...box, source: l.name });
    }
    if (l.type === 'shape' && l.shapeKind === 'circle') {
      const rx = Math.max(0.005, box.width / 2);
      const ry = Math.max(0.005, box.height / 2);
      const cx = box.left + rx;
      const cy = box.top + ry;
      circles.push({ cx, cy, rx, ry, source: l.name });
      centers.push({ x: cx, y: cy, source: l.name });
      continue;
    }
    if (l.type === 'shape' && l.shapeKind === 'triangle') {
      const cx = box.left + box.width / 2;
      const verts: PrecisionSnapPoint[] = [
        { x: cx, y: box.top },
        { x: box.left + box.width, y: box.top + box.height },
        { x: box.left, y: box.top + box.height },
      ];
      centers.push({ x: cx, y: box.top + box.height * (2 / 3), source: l.name });
      for (let k = 0; k < verts.length; k++) {
        const a = verts[k];
        const b = verts[(k + 1) % verts.length];
        endpoints.push({ x: a.x, y: a.y, source: l.name });
        midpoints.push({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, source: l.name });
        segments.push({ x1: a.x, y1: a.y, x2: b.x, y2: b.y, source: l.name });
      }
      continue;
    }
    if (l.type === 'shape' && l.shapeKind === 'polygon') {
      const cx = box.left + box.width / 2;
      const cy = box.top + box.height / 2;
      const rx = box.width / 2;
      const ry = box.height / 2;
      const verts: PrecisionSnapPoint[] = [];
      for (let k = 0; k < 6; k++) {
        const ang = (Math.PI / 3) * k - Math.PI / 2;
        verts.push({ x: cx + Math.cos(ang) * rx, y: cy + Math.sin(ang) * ry });
      }
      centers.push({ x: cx, y: cy, source: l.name });
      for (let k = 0; k < verts.length; k++) {
        const a = verts[k];
        const b = verts[(k + 1) % verts.length];
        endpoints.push({ x: a.x, y: a.y, source: l.name });
        midpoints.push({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, source: l.name });
        segments.push({ x1: a.x, y1: a.y, x2: b.x, y2: b.y, source: l.name });
      }
      continue;
    }

    pushRect(box.left, box.top, box.width, box.height, l.name);
  }

  // Saved Vector Paths
  for (const path of doc.savedPaths ?? []) {
    const pts = path.points;
    for (let i = 0; i < pts.length; i++) {
      endpoints.push({ x: pts[i].x, y: pts[i].y, source: path.name });
      const nextIdx = i + 1 < pts.length ? i + 1 : path.closed ? 0 : -1;
      if (nextIdx >= 0) {
        const a = pts[i];
        const b = pts[nextIdx];
        midpoints.push({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, source: path.name });
        segments.push({ x1: a.x, y1: a.y, x2: b.x, y2: b.y, source: path.name });
      }
    }
  }

  // Active Draft Pen Path & Poly Lasso vertices
  for (let i = 0; i < draftPenAnchors.length; i++) {
    const a = draftPenAnchors[i];
    endpoints.push({ x: a.x, y: a.y, source: 'Pen Path' });
    if (i > 0) {
      const prev = draftPenAnchors[i - 1];
      midpoints.push({ x: (prev.x + a.x) / 2, y: (prev.y + a.y) / 2, source: 'Pen Path' });
      segments.push({ x1: prev.x, y1: prev.y, x2: a.x, y2: a.y, source: 'Pen Path' });
    }
  }
  for (let i = 0; i < draftPolyPoints.length; i++) {
    const a = draftPolyPoints[i];
    endpoints.push({ x: a.x, y: a.y, source: 'Poly Lasso' });
    if (i > 0) {
      const prev = draftPolyPoints[i - 1];
      midpoints.push({ x: (prev.x + a.x) / 2, y: (prev.y + a.y) / 2, source: 'Poly Lasso' });
      segments.push({ x1: prev.x, y1: prev.y, x2: a.x, y2: a.y, source: 'Poly Lasso' });
    }
  }

  return { endpoints, midpoints, centers, circles, siblingBoxes, segments };
}

export function computePrecisionSnap(
  candidate: PrecisionSnapPoint,
  ctx: PrecisionSnapContext
): PrecisionSnapResult {
  const clamped = {
    x: Math.max(0, Math.min(1, candidate.x)),
    y: Math.max(0, Math.min(1, candidate.y)),
  };

  if (!ctx.snapModes.enabled) {
    return {
      snapped: clamped,
      didSnap: false,
      kind: null,
      label: '',
      referenceLines: [],
    };
  }

  const baseW = Math.max(200, (ctx.renderWidthPx ?? Math.min(1400, ctx.doc.width)) * (ctx.zoom ?? 1));
  const baseH = Math.max(200, (ctx.renderHeightPx ?? Math.min(1400, ctx.doc.height)) * (ctx.zoom ?? 1));
  const tolPx = Math.max(4, Math.min(32, ctx.snapModes.tolerancePx || 12));

  const distInScreenPx = (ax: number, ay: number, bx: number, by: number) =>
    Math.hypot((ax - bx) * baseW, (ay - by) * baseH);

  const { endpoints, midpoints, centers, circles, siblingBoxes, segments } = buildLayerGeometry(
    ctx.doc,
    ctx.snapModes,
    ctx.draftPenAnchors,
    ctx.draftPolyPoints,
    ctx.excludeLayerId
  );

  const hits: SnapCandidate[] = [];

  // 1. Endpoints
  if (ctx.snapModes.endpoint) {
    for (const pt of endpoints) {
      const d = distInScreenPx(clamped.x, clamped.y, pt.x, pt.y);
      if (d <= tolPx) {
        hits.push({
          x: pt.x,
          y: pt.y,
          kind: 'endpoint',
          label: 'Endpoint',
          distPx: d,
          priority: KIND_PRIORITY.endpoint,
          referenceLines: [],
        });
      }
    }
  }

  // 2. Midpoints
  if (ctx.snapModes.midpoint) {
    for (const pt of midpoints) {
      const d = distInScreenPx(clamped.x, clamped.y, pt.x, pt.y);
      if (d <= tolPx) {
        hits.push({
          x: pt.x,
          y: pt.y,
          kind: 'midpoint',
          label: 'Midpoint',
          distPx: d,
          priority: KIND_PRIORITY.midpoint,
          referenceLines: [],
        });
      }
    }
  }

  // 3. Centers
  if (ctx.snapModes.center) {
    for (const pt of centers) {
      const d = distInScreenPx(clamped.x, clamped.y, pt.x, pt.y);
      if (d <= tolPx) {
        hits.push({
          x: pt.x,
          y: pt.y,
          kind: 'center',
          label: 'Center',
          distPx: d,
          priority: KIND_PRIORITY.center,
          referenceLines: [
            { x1: pt.x, y1: 0, x2: pt.x, y2: 1, kind: 'alignment' },
            { x1: 0, y1: pt.y, x2: 1, y2: pt.y, kind: 'alignment' },
          ],
        });
      }
    }
  }

  // 4. Segment-to-Segment & Guide Intersections
  if (ctx.snapModes.intersection) {
    const cappedSegments = segments.slice(0, 64);
    for (let i = 0; i < cappedSegments.length; i++) {
      for (let j = i + 1; j < cappedSegments.length; j++) {
        const s1 = cappedSegments[i];
        const s2 = cappedSegments[j];
        if (s1.source === s2.source && !s1.isGuide && !s2.isGuide) {
          // Skip exact shared vertices on the same shape since endpoint already captures corners
          const shareCorner =
            (Math.hypot(s1.x1 - s2.x1, s1.y1 - s2.y1) < 1e-5) ||
            (Math.hypot(s1.x1 - s2.x2, s1.y1 - s2.y2) < 1e-5) ||
            (Math.hypot(s1.x2 - s2.x1, s1.y2 - s2.y1) < 1e-5) ||
            (Math.hypot(s1.x2 - s2.x2, s1.y2 - s2.y2) < 1e-5);
          if (shareCorner) continue;
        }
        const inter = segmentIntersection(
          { x: s1.x1, y: s1.y1 },
          { x: s1.x2, y: s1.y2 },
          { x: s2.x1, y: s2.y1 },
          { x: s2.x2, y: s2.y2 }
        );
        if (!inter) continue;
        const d = distInScreenPx(clamped.x, clamped.y, inter.x, inter.y);
        if (d <= tolPx) {
          hits.push({
            x: inter.x,
            y: inter.y,
            kind: 'intersection',
            label: 'Intersection',
            distPx: d,
            priority: KIND_PRIORITY.intersection,
            referenceLines: [
              { x1: s1.x1, y1: s1.y1, x2: s1.x2, y2: s1.y2, kind: 'intersection' },
              { x1: s2.x1, y1: s2.y1, x2: s2.x2, y2: s2.y2, kind: 'intersection' },
            ],
          });
        }
      }
    }
  }

  // 5. Perpendicular Projection (from active anchor origin OR direct orthogonal foot onto nearby segment)
  if (ctx.snapModes.perpendicular) {
    const origin = ctx.anchorOrigin;
    for (const seg of segments.slice(0, 64)) {
      if (!origin && seg.isGuide) continue;
      // 5a: Direct orthogonal foot from cursor onto segment (or from origin if present)
      const queryPt = origin ?? clamped;
      const proj = projectPointOntoSegment(queryPt, { x: seg.x1, y: seg.y1 }, { x: seg.x2, y: seg.y2 });
      if (proj) {
        const d = distInScreenPx(clamped.x, clamped.y, proj.x, proj.y);
        if (d <= tolPx) {
          const rayDx = proj.x - queryPt.x;
          const rayDy = proj.y - queryPt.y;
          const rayLen = Math.hypot(rayDx, rayDy);
          const vx = rayLen > 1e-5 ? -rayDx / rayLen : -proj.uy;
          const vy = rayLen > 1e-5 ? -rayDy / rayLen : proj.ux;
          hits.push({
            x: proj.x,
            y: proj.y,
            kind: 'perpendicular',
            label: 'Perpendicular',
            distPx: d,
            priority: origin ? KIND_PRIORITY.perpendicular + 0.5 : KIND_PRIORITY.perpendicular,
            referenceLines: [
              ...(origin
                ? [{ x1: origin.x, y1: origin.y, x2: proj.x, y2: proj.y, kind: 'perpendicular' as const }]
                : [{ x1: clamped.x, y1: clamped.y, x2: proj.x, y2: proj.y, kind: 'perpendicular' as const }]),
              { x1: seg.x1, y1: seg.y1, x2: seg.x2, y2: seg.y2, kind: 'alignment' },
            ],
            rightAngleAt: {
              x: proj.x,
              y: proj.y,
              ux: proj.ux,
              uy: proj.uy,
              vx,
              vy,
            },
          });
        }
      }

      // 5b: Orthogonal ray from active anchorOrigin when user draws perpendicular to an existing line
      if (origin) {
        const cursorProj = projectPointOntoSegment(clamped, { x: seg.x1, y: seg.y1 }, { x: seg.x2, y: seg.y2 });
        if (cursorProj && cursorProj.t > 0.02 && cursorProj.t < 0.98) {
          const d = distInScreenPx(clamped.x, clamped.y, cursorProj.x, cursorProj.y);
          if (d <= tolPx) {
            const perpSign = (origin.x - cursorProj.x) * -cursorProj.uy + (origin.y - cursorProj.y) * cursorProj.ux >= 0 ? 1 : -1;
            hits.push({
              x: cursorProj.x,
              y: cursorProj.y,
              kind: 'perpendicular',
              label: 'Perpendicular',
              distPx: d,
              priority: KIND_PRIORITY.perpendicular,
              referenceLines: [
                {
                  x1: cursorProj.x,
                  y1: cursorProj.y,
                  x2: Math.max(0, Math.min(1, cursorProj.x - cursorProj.uy * perpSign * 0.25)),
                  y2: Math.max(0, Math.min(1, cursorProj.y + cursorProj.ux * perpSign * 0.25)),
                  kind: 'perpendicular',
                },
              ],
              rightAngleAt: {
                x: cursorProj.x,
                y: cursorProj.y,
                ux: cursorProj.ux,
                uy: cursorProj.uy,
                vx: -cursorProj.uy * perpSign,
                vy: cursorProj.ux * perpSign,
              },
            });
          }
        }
      }
    }
  }

  // 6. Guides, Reference Axes & Orthogonal Alignment Extensions
  if (ctx.snapModes.guides) {
    const vLines: number[] = [];
    const hLines: number[] = [];

    for (const g of ctx.doc.guides ?? []) {
      if (g.axis === 'v') vLines.push(g.position);
      else hLines.push(g.position);
    }
    if (ctx.snapModes.showCenterAxes) {
      vLines.push(0.5);
      hLines.push(0.5);
    }
    if (ctx.snapModes.showRuleOfThirds) {
      vLines.push(1 / 3, 2 / 3);
      hLines.push(1 / 3, 2 / 3);
    }
    if (ctx.anchorOrigin) {
      vLines.push(ctx.anchorOrigin.x);
      hLines.push(ctx.anchorOrigin.y);
    }

    let snapX: { pos: number; dist: number; isOriginExt: boolean } | null = null;
    for (const vx of vLines) {
      const d = Math.abs(clamped.x - vx) * baseW;
      if (d <= tolPx && (!snapX || d < snapX.dist)) {
        snapX = { pos: vx, dist: d, isOriginExt: Boolean(ctx.anchorOrigin && Math.abs(vx - ctx.anchorOrigin.x) < 1e-6) };
      }
    }

    let snapY: { pos: number; dist: number; isOriginExt: boolean } | null = null;
    for (const hy of hLines) {
      const d = Math.abs(clamped.y - hy) * baseH;
      if (d <= tolPx && (!snapY || d < snapY.dist)) {
        snapY = { pos: hy, dist: d, isOriginExt: Boolean(ctx.anchorOrigin && Math.abs(hy - ctx.anchorOrigin.y) < 1e-6) };
      }
    }

    if (snapX && snapY) {
      hits.push({
        x: snapX.pos,
        y: snapY.pos,
        kind: 'intersection',
        label: 'Guide Intersection',
        distPx: Math.hypot(snapX.dist, snapY.dist),
        priority: KIND_PRIORITY.guide + 1,
        referenceLines: [
          { x1: snapX.pos, y1: 0, x2: snapX.pos, y2: 1, kind: snapX.isOriginExt ? 'extension' : 'guide' },
          { x1: 0, y1: snapY.pos, x2: 1, y2: snapY.pos, kind: snapY.isOriginExt ? 'extension' : 'guide' },
        ],
      });
    } else if (snapX) {
      hits.push({
        x: snapX.pos,
        y: clamped.y,
        kind: snapX.isOriginExt ? 'extension' : 'guide',
        label: snapX.isOriginExt ? 'Vertical Align' : 'Reference Line V',
        distPx: snapX.dist,
        priority: KIND_PRIORITY.guide,
        referenceLines: [
          { x1: snapX.pos, y1: 0, x2: snapX.pos, y2: 1, kind: snapX.isOriginExt ? 'extension' : 'guide' },
        ],
      });
    } else if (snapY) {
      hits.push({
        x: clamped.x,
        y: snapY.pos,
        kind: snapY.isOriginExt ? 'extension' : 'guide',
        label: snapY.isOriginExt ? 'Horizontal Align' : 'Reference Line H',
        distPx: snapY.dist,
        priority: KIND_PRIORITY.guide,
        referenceLines: [
          { x1: 0, y1: snapY.pos, x2: 1, y2: snapY.pos, kind: snapY.isOriginExt ? 'extension' : 'guide' },
        ],
      });
    }
  }

  // 7b. Circle Quadrant Snap (0°, 90°, 180°, 270° cardinal circle points)
  if (ctx.snapModes.quadrant) {
    for (const c of circles) {
      const quads = [
        { x: c.cx, y: c.cy - c.ry, axis: 'v' as const },
        { x: c.cx + c.rx, y: c.cy, axis: 'h' as const },
        { x: c.cx, y: c.cy + c.ry, axis: 'v' as const },
        { x: c.cx - c.rx, y: c.cy, axis: 'h' as const },
      ];
      for (const q of quads) {
        if (q.x < 0 || q.x > 1 || q.y < 0 || q.y > 1) continue;
        const d = distInScreenPx(clamped.x, clamped.y, q.x, q.y);
        if (d <= tolPx) {
          hits.push({
            x: q.x,
            y: q.y,
            kind: 'quadrant',
            label: 'Quadrant',
            distPx: d,
            priority: KIND_PRIORITY.quadrant,
            referenceLines: [
              { x1: c.cx, y1: c.cy, x2: q.x, y2: q.y, kind: 'alignment' },
            ],
          });
        }
      }
    }
  }

  // 7c. True Circle Tangent Snap from active anchorOrigin
  if (ctx.snapModes.tangent && ctx.anchorOrigin && circles.length > 0) {
    const ox = ctx.anchorOrigin.x * baseW;
    const oy = ctx.anchorOrigin.y * baseH;
    for (const c of circles) {
      const cxp = c.cx * baseW;
      const cyp = c.cy * baseH;
      const rp = (c.rx * baseW + c.ry * baseH) / 2;
      const dx = ox - cxp;
      const dy = oy - cyp;
      const dCenter = Math.hypot(dx, dy);
      if (dCenter > rp + 2 && rp > 2) {
        const theta = Math.atan2(dy, dx);
        const alpha = Math.acos(Math.max(-1, Math.min(1, rp / dCenter)));
        for (const sign of [-1, 1]) {
          const ang = theta + sign * alpha;
          const tx = (cxp + rp * Math.cos(ang)) / baseW;
          const ty = (cyp + rp * Math.sin(ang)) / baseH;
          if (tx < 0 || tx > 1 || ty < 0 || ty > 1) continue;
          const d = distInScreenPx(clamped.x, clamped.y, tx, ty);
          if (d <= tolPx * 1.15) {
            const radLen = Math.hypot(tx - c.cx, ty - c.cy) || 1;
            const tanLen = Math.hypot(ctx.anchorOrigin.x - tx, ctx.anchorOrigin.y - ty) || 1;
            hits.push({
              x: tx,
              y: ty,
              kind: 'tangent',
              label: 'Tangent',
              distPx: d,
              priority: KIND_PRIORITY.tangent,
              referenceLines: [
                { x1: ctx.anchorOrigin.x, y1: ctx.anchorOrigin.y, x2: tx, y2: ty, kind: 'extension' },
                { x1: c.cx, y1: c.cy, x2: tx, y2: ty, kind: 'perpendicular' },
              ],
              rightAngleAt: {
                x: tx,
                y: ty,
                ux: (ctx.anchorOrigin.x - tx) / tanLen,
                uy: (ctx.anchorOrigin.y - ty) / tanLen,
                vx: (c.cx - tx) / radLen,
                vy: (c.cy - ty) / radLen,
              },
            });
          }
        }
      }
    }
  }

  // 7d. Smart Equal Spacing Snapping between sibling layers
  if (ctx.snapModes.smartSpacing && ctx.movingBox && siblingBoxes.length >= 2) {
    const mb = ctx.movingBox;
    const byX = [...siblingBoxes].sort((a, b) => a.left - b.left);
    for (let k = 0; k + 1 < byX.length; k++) {
      const A = byX[k];
      const B = byX[k + 1];
      const gap = B.left - (A.left + A.width);
      if (gap > 0.005 && gap < 0.35) {
        const snapRightLeft = B.left + B.width + gap;
        const dRight = Math.abs(mb.left - snapRightLeft) * baseW;
        if (dRight <= tolPx && snapRightLeft >= 0 && snapRightLeft + mb.width <= 1.05) {
          const midY = mb.top + mb.height / 2;
          const gapPx = Math.round(gap * ctx.doc.width);
          hits.push({
            x: snapRightLeft,
            y: mb.top,
            kind: 'smart-spacing',
            label: `Equal Spacing (${gapPx}px)`,
            distPx: dRight,
            priority: KIND_PRIORITY['smart-spacing'],
            referenceLines: [
              { x1: A.left + A.width, y1: A.top + A.height / 2, x2: B.left, y2: A.top + A.height / 2, kind: 'spacing', label: `${gapPx}px` },
              { x1: B.left + B.width, y1: midY, x2: snapRightLeft, y2: midY, kind: 'spacing', label: `${gapPx}px` },
            ],
          });
        }
        const snapLeftEdge = A.left - gap - mb.width;
        const dLeft = Math.abs(mb.left - snapLeftEdge) * baseW;
        if (dLeft <= tolPx && snapLeftEdge >= -0.05) {
          const midY = mb.top + mb.height / 2;
          const gapPx = Math.round(gap * ctx.doc.width);
          hits.push({
            x: snapLeftEdge,
            y: mb.top,
            kind: 'smart-spacing',
            label: `Equal Spacing (${gapPx}px)`,
            distPx: dLeft,
            priority: KIND_PRIORITY['smart-spacing'],
            referenceLines: [
              { x1: snapLeftEdge + mb.width, y1: midY, x2: A.left, y2: midY, kind: 'spacing', label: `${gapPx}px` },
              { x1: A.left + A.width, y1: B.top + B.height / 2, x2: B.left, y2: B.top + B.height / 2, kind: 'spacing', label: `${gapPx}px` },
            ],
          });
        }
      }
    }

    const byY = [...siblingBoxes].sort((a, b) => a.top - b.top);
    for (let k = 0; k + 1 < byY.length; k++) {
      const A = byY[k];
      const B = byY[k + 1];
      const gap = B.top - (A.top + A.height);
      if (gap > 0.005 && gap < 0.35) {
        const snapBelowTop = B.top + B.height + gap;
        const dBelow = Math.abs(mb.top - snapBelowTop) * baseH;
        if (dBelow <= tolPx && snapBelowTop >= 0 && snapBelowTop + mb.height <= 1.05) {
          const midX = mb.left + mb.width / 2;
          const gapPx = Math.round(gap * ctx.doc.height);
          hits.push({
            x: mb.left,
            y: snapBelowTop,
            kind: 'smart-spacing',
            label: `Equal Spacing (${gapPx}px)`,
            distPx: dBelow,
            priority: KIND_PRIORITY['smart-spacing'],
            referenceLines: [
              { x1: A.left + A.width / 2, y1: A.top + A.height, x2: A.left + A.width / 2, y2: B.top, kind: 'spacing', label: `${gapPx}px` },
              { x1: midX, y1: B.top + B.height, x2: midX, y2: snapBelowTop, kind: 'spacing', label: `${gapPx}px` },
            ],
          });
        }
      }
    }
  }

  // 7e. Polar Angle Tracking Rays from anchorOrigin (e.g., 15°, 30°, 45°, 90°)
  if (ctx.snapModes.polar && ctx.anchorOrigin) {
    const ox = ctx.anchorOrigin.x;
    const oy = ctx.anchorOrigin.y;
    const dxPx = (clamped.x - ox) * baseW;
    const dyPx = (clamped.y - oy) * baseH;
    const distFromOrigin = Math.hypot(dxPx, dyPx);
    if (distFromOrigin > 10) {
      const step = Math.max(5, Math.min(90, ctx.snapModes.polarStepDeg || 45));
      const rawDeg = (Math.atan2(dyPx, dxPx) * 180) / Math.PI;
      const snappedDeg = Math.round(rawDeg / step) * step;
      const rad = (snappedDeg * Math.PI) / 180;
      const ux = Math.cos(rad);
      const uy = Math.sin(rad);
      const perpPx = Math.abs(-dxPx * uy + dyPx * ux);
      if (perpPx <= tolPx) {
        const projLen = dxPx * ux + dyPx * uy;
        const px = Math.max(0, Math.min(1, ox + (projLen * ux) / baseW));
        const py = Math.max(0, Math.min(1, oy + (projLen * uy) / baseH));
        const rayEx = Math.max(0, Math.min(1, ox + (ux * 1800) / baseW));
        const rayEy = Math.max(0, Math.min(1, oy + (uy * 1800) / baseH));
        const displayDeg = ((Math.round(snappedDeg) % 360) + 360) % 360;
        hits.push({
          x: px,
          y: py,
          kind: 'polar',
          label: `${displayDeg}° Polar`,
          distPx: perpPx,
          priority: KIND_PRIORITY.polar,
          referenceLines: [
            {
              x1: ox,
              y1: oy,
              x2: rayEx,
              y2: rayEy,
              kind: 'polar',
              label: `${displayDeg}°`,
            },
          ],
        });
      }
    }
  }

  // 7. Grid Snap
  if (ctx.snapModes.grid) {
    const divs = Math.max(2, Math.min(64, Math.round(ctx.snapModes.gridDivisions || 12)));
    const gx = Math.round(clamped.x * divs) / divs;
    const gy = Math.round(clamped.y * divs) / divs;
    const d = distInScreenPx(clamped.x, clamped.y, gx, gy);
    if (d <= tolPx) {
      hits.push({
        x: gx,
        y: gy,
        kind: 'grid',
        label: 'Grid',
        distPx: d,
        priority: KIND_PRIORITY.grid,
        referenceLines: [
          { x1: gx, y1: 0, x2: gx, y2: 1, kind: 'alignment' },
          { x1: 0, y1: gy, x2: 1, y2: gy, kind: 'alignment' },
        ],
      });
    }
  }

  if (hits.length === 0) {
    return {
      snapped: clamped,
      didSnap: false,
      kind: null,
      label: '',
      referenceLines: [],
    };
  }

  // Select best candidate: higher priority wins when close (within 6px), otherwise nearest
  hits.sort((a, b) => {
    const distDiff = a.distPx - b.distPx;
    if (Math.abs(distDiff) <= 6 && a.priority !== b.priority) {
      return b.priority - a.priority;
    }
    return distDiff;
  });

  const best = hits[0];
  return {
    snapped: {
      x: Math.max(0, Math.min(1, best.x)),
      y: Math.max(0, Math.min(1, best.y)),
    },
    didSnap: true,
    kind: best.kind,
    label: best.label,
    referenceLines: ctx.snapModes.showReferenceLines ? best.referenceLines : [],
    rightAngleAt: best.rightAngleAt,
  };
}
