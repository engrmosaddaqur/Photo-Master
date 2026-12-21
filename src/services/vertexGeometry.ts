import { BezierAnchor, LayerItem } from '../types/editor';

const KAPPA = 0.5522847498;

function clamp01(v: number): number {
  return Math.max(-0.5, Math.min(1.5, v));
}

/**
 * Converts any vector Shape Layer primitive into editable normalized Bezier vertex points.
 */
export function convertShapeLayerToVertices(layer: LayerItem): BezierAnchor[] {
  if (layer.shapeVertices && layer.shapeVertices.length >= 2) {
    return layer.shapeVertices.map((pt) => ({ ...pt }));
  }

  const x = layer.x ?? 0.2;
  const y = layer.y ?? 0.2;
  const w = Math.max(0.02, layer.width ?? 0.3);
  const h = Math.max(0.02, layer.height ?? 0.2);
  const kind = layer.shapeKind ?? 'rounded';

  if (kind === 'line') {
    return [
      { x, y, cusp: true },
      { x: x + w, y: y + h, cusp: true },
    ];
  }

  if (kind === 'circle') {
    const cx = x + w / 2;
    const cy = y + h / 2;
    const rx = w / 2;
    const ry = h / 2;
    const kx = rx * KAPPA;
    const ky = ry * KAPPA;
    return [
      { x: cx, y: cy - ry, inX: cx - kx, inY: cy - ry, outX: cx + kx, outY: cy - ry, cusp: false },
      { x: cx + rx, y: cy, inX: cx + rx, inY: cy - ky, outX: cx + rx, outY: cy + ky, cusp: false },
      { x: cx, y: cy + ry, inX: cx + kx, inY: cy + ry, outX: cx - kx, outY: cy + ry, cusp: false },
      { x: cx - rx, y: cy, inX: cx - rx, inY: cy + ky, outX: cx - rx, outY: cy - ky, cusp: false },
    ];
  }

  if (kind === 'triangle') {
    return [
      { x: x + w / 2, y, cusp: true },
      { x: x + w, y: y + h, cusp: true },
      { x, y: y + h, cusp: true },
    ];
  }

  if (kind === 'polygon') {
    const cx = x + w / 2;
    const cy = y + h / 2;
    const rx = w / 2;
    const ry = h / 2;
    const sides = 6;
    const pts: BezierAnchor[] = [];
    for (let s = 0; s < sides; s++) {
      const ang = (s * Math.PI * 2) / sides - Math.PI / 2;
      pts.push({
        x: cx + Math.cos(ang) * rx,
        y: cy + Math.sin(ang) * ry,
        cusp: true,
      });
    }
    return pts;
  }

  // rectangle / rounded / badge
  const rawCorner =
    kind === 'rectangle'
      ? 0
      : Math.min(w * 0.35, h * 0.35, Math.max(0.01, ((layer.shapeCornerRadius ?? 18) / 1000)));
  if (rawCorner <= 0.002) {
    return [
      { x, y, cusp: true },
      { x: x + w, y, cusp: true },
      { x: x + w, y: y + h, cusp: true },
      { x, y: y + h, cusp: true },
    ];
  }

  const r = rawCorner;
  const k = r * KAPPA;
  return [
    { x: x + r, y, inX: x + r - k, inY: y, outX: x + r + 0.0001, outY: y, cusp: true },
    { x: x + w - r, y, inX: x + w - r - 0.0001, inY: y, outX: x + w - r + k, outY: y, cusp: true },
    { x: x + w, y: y + r, inX: x + w, inY: y + r - k, outX: x + w, outY: y + r + 0.0001, cusp: true },
    { x: x + w, y: y + h - r, inX: x + w, inY: y + h - r - 0.0001, outX: x + w, outY: y + h - r + k, cusp: true },
    { x: x + w - r, y: y + h, inX: x + w - r + k, inY: y + h, outX: x + w - r - 0.0001, outY: y + h, cusp: true },
    { x: x + r, y: y + h, inX: x + r + 0.0001, inY: y + h, outX: x + r - k, outY: y + h, cusp: true },
    { x, y: y + h - r, inX: x, inY: y + h - r + k, outX: x, outY: y + h - r - 0.0001, cusp: true },
    { x, y: y + r, inX: x, inY: y + r + 0.0001, outX: x, outY: y + r - k, cusp: true },
  ].map((pt) => ({ x: pt.x, y: pt.y, inX: pt.inX, inY: pt.inY, outX: pt.outX, outY: pt.outY, cusp: pt.cusp }));
}

export function traceBezierVerticesToContext(
  ctx: CanvasRenderingContext2D,
  vertices: BezierAnchor[],
  closed: boolean,
  renderW: number,
  renderH: number
): void {
  if (vertices.length === 0) return;
  ctx.beginPath();
  ctx.moveTo(vertices[0].x * renderW, vertices[0].y * renderH);
  const segCount = closed ? vertices.length : vertices.length - 1;
  for (let i = 0; i < segCount; i++) {
    const a = vertices[i];
    const b = vertices[(i + 1) % vertices.length];
    const hasHandle =
      a.outX !== undefined || a.outY !== undefined || b.inX !== undefined || b.inY !== undefined;
    if (hasHandle) {
      ctx.bezierCurveTo(
        (a.outX ?? a.x) * renderW,
        (a.outY ?? a.y) * renderH,
        (b.inX ?? b.x) * renderW,
        (b.inY ?? b.y) * renderH,
        b.x * renderW,
        b.y * renderH
      );
    } else {
      ctx.lineTo(b.x * renderW, b.y * renderH);
    }
  }
  if (closed) ctx.closePath();
}

export function bezierAnchorsToSvgPathD(
  vertices: BezierAnchor[],
  closed: boolean,
  w = 1000,
  h = 1000
): string {
  if (vertices.length === 0) return '';
  const fmt = (n: number) => n.toFixed(2);
  let d = `M ${fmt(vertices[0].x * w)} ${fmt(vertices[0].y * h)}`;
  const segCount = closed ? vertices.length : vertices.length - 1;
  for (let i = 0; i < segCount; i++) {
    const a = vertices[i];
    const b = vertices[(i + 1) % vertices.length];
    const hasHandle =
      a.outX !== undefined || a.outY !== undefined || b.inX !== undefined || b.inY !== undefined;
    if (hasHandle) {
      d += ` C ${fmt((a.outX ?? a.x) * w)} ${fmt((a.outY ?? a.y) * h)}, ${fmt((b.inX ?? b.x) * w)} ${fmt((b.inY ?? b.y) * h)}, ${fmt(b.x * w)} ${fmt(b.y * h)}`;
    } else {
      d += ` L ${fmt(b.x * w)} ${fmt(b.y * h)}`;
    }
  }
  if (closed) d += ' Z';
  return d;
}

export interface VertexHitTarget {
  kind: 'vertex' | 'in' | 'out';
  index: number;
  distance: number;
}

export function hitTestVertexOrHandle(
  vertices: BezierAnchor[],
  normX: number,
  normY: number,
  tolNorm = 0.02
): VertexHitTarget | null {
  let best: VertexHitTarget | null = null;
  for (let i = 0; i < vertices.length; i++) {
    const pt = vertices[i];
    const dVertex = Math.hypot(pt.x - normX, pt.y - normY);
    if (dVertex <= tolNorm && (!best || dVertex < best.distance)) {
      best = { kind: 'vertex', index: i, distance: dVertex };
    }
    if (pt.inX !== undefined && pt.inY !== undefined) {
      const dIn = Math.hypot(pt.inX - normX, pt.inY - normY);
      if (dIn <= tolNorm * 0.9 && (!best || dIn < best.distance)) {
        best = { kind: 'in', index: i, distance: dIn };
      }
    }
    if (pt.outX !== undefined && pt.outY !== undefined) {
      const dOut = Math.hypot(pt.outX - normX, pt.outY - normY);
      if (dOut <= tolNorm * 0.9 && (!best || dOut < best.distance)) {
        best = { kind: 'out', index: i, distance: dOut };
      }
    }
  }
  return best;
}

export function moveVertexOrHandle(
  vertices: BezierAnchor[],
  index: number,
  targetKind: 'vertex' | 'in' | 'out',
  rawX: number,
  rawY: number,
  opts?: { altBreakSymmetry?: boolean; shiftSnap45?: boolean }
): BezierAnchor[] {
  if (index < 0 || index >= vertices.length) return vertices;
  const nx = clamp01(rawX);
  const ny = clamp01(rawY);

  return vertices.map((pt, i) => {
    if (i !== index) return pt;
    if (targetKind === 'vertex') {
      const dx = nx - pt.x;
      const dy = ny - pt.y;
      return {
        ...pt,
        x: nx,
        y: ny,
        inX: pt.inX !== undefined ? clamp01(pt.inX + dx) : undefined,
        inY: pt.inY !== undefined ? clamp01(pt.inY + dy) : undefined,
        outX: pt.outX !== undefined ? clamp01(pt.outX + dx) : undefined,
        outY: pt.outY !== undefined ? clamp01(pt.outY + dy) : undefined,
      };
    }

    let hx = nx;
    let hy = ny;
    if (opts?.shiftSnap45) {
      const ang = Math.atan2(hy - pt.y, hx - pt.x);
      const snappedAng = Math.round(ang / (Math.PI / 4)) * (Math.PI / 4);
      const len = Math.hypot(hx - pt.x, hy - pt.y);
      hx = clamp01(pt.x + Math.cos(snappedAng) * len);
      hy = clamp01(pt.y + Math.sin(snappedAng) * len);
    }

    if (targetKind === 'out') {
      const mirror = !pt.cusp && !opts?.altBreakSymmetry;
      return {
        ...pt,
        outX: hx,
        outY: hy,
        ...(mirror
          ? {
              inX: clamp01(pt.x * 2 - hx),
              inY: clamp01(pt.y * 2 - hy),
            }
          : {}),
      };
    }

    // targetKind === 'in'
    const mirror = !pt.cusp && !opts?.altBreakSymmetry;
    return {
      ...pt,
      inX: hx,
      inY: hy,
      ...(mirror
        ? {
            outX: clamp01(pt.x * 2 - hx),
            outY: clamp01(pt.y * 2 - hy),
          }
        : {}),
    };
  });
}

function evalCubicPoint(
  a: BezierAnchor,
  b: BezierAnchor,
  t: number
): { x: number; y: number } {
  const mt = 1 - t;
  const c1x = a.outX ?? a.x;
  const c1y = a.outY ?? a.y;
  const c2x = b.inX ?? b.x;
  const c2y = b.inY ?? b.y;
  return {
    x: mt ** 3 * a.x + 3 * mt ** 2 * t * c1x + 3 * mt * t ** 2 * c2x + t ** 3 * b.x,
    y: mt ** 3 * a.y + 3 * mt ** 2 * t * c1y + 3 * mt * t ** 2 * c2y + t ** 3 * b.y,
  };
}

export function findClosestSegmentForInsert(
  vertices: BezierAnchor[],
  closed: boolean,
  normX: number,
  normY: number,
  maxDistNorm = 0.025
): { segIndex: number; t: number; distance: number } | null {
  if (vertices.length < 2) return null;
  const segCount = closed ? vertices.length : vertices.length - 1;
  let best: { segIndex: number; t: number; distance: number } | null = null;
  const steps = 24;

  for (let i = 0; i < segCount; i++) {
    const a = vertices[i];
    const b = vertices[(i + 1) % vertices.length];
    for (let s = 1; s < steps; s++) {
      const t = s / steps;
      const p = evalCubicPoint(a, b, t);
      const d = Math.hypot(p.x - normX, p.y - normY);
      if (d <= maxDistNorm && (!best || d < best.distance)) {
        best = { segIndex: i, t, distance: d };
      }
    }
  }
  return best;
}

/**
 * Splits segment `segIndex` at parameter `t` using exact De Casteljau subdivision.
 */
export function insertVertexAtSegment(
  vertices: BezierAnchor[],
  segIndex: number,
  t = 0.5,
  closed = true
): { vertices: BezierAnchor[]; insertedIndex: number } {
  if (vertices.length < 2) {
    return { vertices, insertedIndex: -1 };
  }
  const segCount = closed ? vertices.length : vertices.length - 1;
  const idx = Math.max(0, Math.min(segCount - 1, segIndex));
  const nextIdx = (idx + 1) % vertices.length;
  const a = vertices[idx];
  const b = vertices[nextIdx];
  const clampedT = Math.max(0.05, Math.min(0.95, t));

  const hasCubic =
    a.outX !== undefined || a.outY !== undefined || b.inX !== undefined || b.inY !== undefined;

  if (!hasCubic) {
    const mid: BezierAnchor = {
      x: a.x + (b.x - a.x) * clampedT,
      y: a.y + (b.y - a.y) * clampedT,
      cusp: true,
    };
    const next = [...vertices];
    next.splice(idx + 1, 0, mid);
    return { vertices: next, insertedIndex: idx + 1 };
  }

  // De Casteljau cubic subdivision
  const p0x = a.x;
  const p0y = a.y;
  const p1x = a.outX ?? a.x;
  const p1y = a.outY ?? a.y;
  const p2x = b.inX ?? b.x;
  const p2y = b.inY ?? b.y;
  const p3x = b.x;
  const p3y = b.y;

  const lerp = (u: number, v: number) => u + (v - u) * clampedT;
  const q0x = lerp(p0x, p1x);
  const q0y = lerp(p0y, p1y);
  const q1x = lerp(p1x, p2x);
  const q1y = lerp(p1y, p2y);
  const q2x = lerp(p2x, p3x);
  const q2y = lerp(p2y, p3y);

  const r0x = lerp(q0x, q1x);
  const r0y = lerp(q0y, q1y);
  const r1x = lerp(q1x, q2x);
  const r1y = lerp(q1y, q2y);

  const sx = lerp(r0x, r1x);
  const sy = lerp(r0y, r1y);

  const next = vertices.map((v) => ({ ...v }));
  next[idx] = { ...next[idx], outX: q0x, outY: q0y };
  next[nextIdx] = { ...next[nextIdx], inX: q2x, inY: q2y };
  const inserted: BezierAnchor = {
    x: sx,
    y: sy,
    inX: r0x,
    inY: r0y,
    outX: r1x,
    outY: r1y,
    cusp: false,
  };
  next.splice(idx + 1, 0, inserted);
  return { vertices: next, insertedIndex: idx + 1 };
}

export function deleteVertexAt(
  vertices: BezierAnchor[],
  index: number,
  closed = true
): BezierAnchor[] {
  const minCount = closed ? 3 : 2;
  if (vertices.length <= minCount || index < 0 || index >= vertices.length) {
    return vertices;
  }
  return vertices.filter((_, i) => i !== index);
}

export function toggleVertexCusp(
  vertices: BezierAnchor[],
  index: number
): BezierAnchor[] {
  if (index < 0 || index >= vertices.length) return vertices;
  const prev = vertices[(index - 1 + vertices.length) % vertices.length];
  const next = vertices[(index + 1) % vertices.length];
  return vertices.map((pt, i) => {
    if (i !== index) return pt;
    const willBeCusp = !pt.cusp;
    if (willBeCusp) {
      return {
        x: pt.x,
        y: pt.y,
        cusp: true,
      };
    }
    // Convert sharp corner into smooth mirrored Bezier tangents aligned along prev->next chord
    const tx = (next.x - prev.x) * 0.18;
    const ty = (next.y - prev.y) * 0.18;
    return {
      ...pt,
      inX: pt.x - tx,
      inY: pt.y - ty,
      outX: pt.x + tx,
      outY: pt.y + ty,
      cusp: false,
    };
  });
}

export function computeVerticesBoundingBox(
  vertices: BezierAnchor[]
): { x: number; y: number; width: number; height: number } {
  if (vertices.length === 0) return { x: 0.2, y: 0.2, width: 0.2, height: 0.2 };
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const v of vertices) {
    minX = Math.min(minX, v.x);
    minY = Math.min(minY, v.y);
    maxX = Math.max(maxX, v.x);
    maxY = Math.max(maxY, v.y);
  }
  return {
    x: minX,
    y: minY,
    width: Math.max(0.01, maxX - minX),
    height: Math.max(0.01, maxY - minY),
  };
}
