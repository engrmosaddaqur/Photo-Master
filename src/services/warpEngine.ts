import { MeshWarpGrid, PuppetWarpPin } from '../types/editor';

export function createDefaultMeshWarpGrid(rows = 3, cols = 3): MeshWarpGrid {
  const points: Array<{ x: number; y: number }> = [];
  for (let r = 0; r <= rows; r++) {
    for (let c = 0; c <= cols; c++) {
      points.push({ x: c / cols, y: r / rows });
    }
  }
  return { rows, cols, points };
}

function sampleBilinearRgba(
  src: Uint8ClampedArray,
  w: number,
  h: number,
  sx: number,
  sy: number
): [number, number, number, number] {
  if (sx < 0 || sy < 0 || sx > w - 1 || sy > h - 1) {
    return [0, 0, 0, 0];
  }
  const x0 = Math.floor(sx);
  const y0 = Math.floor(sy);
  const x1 = Math.min(w - 1, x0 + 1);
  const y1 = Math.min(h - 1, y0 + 1);
  const fx = sx - x0;
  const fy = sy - y0;

  const p00 = (y0 * w + x0) * 4;
  const p10 = (y0 * w + x1) * 4;
  const p01 = (y1 * w + x0) * 4;
  const p11 = (y1 * w + x1) * 4;

  const w00 = (1 - fx) * (1 - fy);
  const w10 = fx * (1 - fy);
  const w01 = (1 - fx) * fy;
  const w11 = fx * fy;

  return [
    Math.round(src[p00] * w00 + src[p10] * w10 + src[p01] * w01 + src[p11] * w11),
    Math.round(src[p00 + 1] * w00 + src[p10 + 1] * w10 + src[p01 + 1] * w01 + src[p11 + 1] * w11),
    Math.round(src[p00 + 2] * w00 + src[p10 + 2] * w10 + src[p01 + 2] * w01 + src[p11 + 2] * w11),
    Math.round(src[p00 + 3] * w00 + src[p10 + 3] * w10 + src[p01 + 3] * w01 + src[p11 + 3] * w11),
  ];
}

function evalCatmullRom1D(p0: number, p1: number, p2: number, p3: number, t: number): number {
  const t2 = t * t;
  const t3 = t2 * t;
  return (
    0.5 *
    (2 * p1 +
      (-p0 + p2) * t +
      (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
      (-p0 + 3 * p1 - 3 * p2 + p3) * t3)
  );
}

/**
 * Evaluates smooth forward displacement at normalized (u, v) on a bicubic Catmull-Rom grid.
 */
function evalMeshGridPosition(grid: MeshWarpGrid, u: number, v: number): { x: number; y: number } {
  const { rows, cols, points } = grid;
  const stride = cols + 1;
  const gx = u * cols;
  const gy = v * rows;
  const c = Math.max(0, Math.min(cols - 1, Math.floor(gx)));
  const r = Math.max(0, Math.min(rows - 1, Math.floor(gy)));
  const tx = gx - c;
  const ty = gy - r;

  const getPt = (rr: number, cc: number) => {
    const cr = Math.max(0, Math.min(rows, rr));
    const ccc = Math.max(0, Math.min(cols, cc));
    return points[cr * stride + ccc] ?? { x: ccc / cols, y: cr / rows };
  };

  const rowX: number[] = [];
  const rowY: number[] = [];
  for (let dr = -1; dr <= 2; dr++) {
    const p0 = getPt(r + dr, c - 1);
    const p1 = getPt(r + dr, c);
    const p2 = getPt(r + dr, c + 1);
    const p3 = getPt(r + dr, c + 2);
    rowX.push(evalCatmullRom1D(p0.x, p1.x, p2.x, p3.x, tx));
    rowY.push(evalCatmullRom1D(p0.y, p1.y, p2.y, p3.y, tx));
  }

  return {
    x: evalCatmullRom1D(rowX[0], rowX[1], rowX[2], rowX[3], ty),
    y: evalCatmullRom1D(rowY[0], rowY[1], rowY[2], rowY[3], ty),
  };
}

export function isMeshWarpIdentity(grid?: MeshWarpGrid | null): boolean {
  if (!grid || !grid.points?.length) return true;
  const { rows, cols, points } = grid;
  for (let r = 0; r <= rows; r++) {
    for (let c = 0; c <= cols; c++) {
      const pt = points[r * (cols + 1) + c];
      if (!pt) continue;
      if (Math.abs(pt.x - c / cols) > 0.0015 || Math.abs(pt.y - r / rows) > 0.0015) {
        return false;
      }
    }
  }
  return true;
}

/**
 * Pure-TS bicubic Envelope Mesh Warp operating on an RGBA pixel buffer.
 * Uses iterative Newton inverse-mapping against the forward Bezier/Catmull-Rom grid
 * so curved folds and organic envelopes remain crisp and hole-free.
 */
export function applyMeshWarpBuffer(
  src: Uint8ClampedArray,
  width: number,
  height: number,
  grid: MeshWarpGrid
): Uint8ClampedArray {
  if (isMeshWarpIdentity(grid)) return new Uint8ClampedArray(src);
  const out = new Uint8ClampedArray(src.length);

  // Coarse lookup table (24x24) for instant initial guess + 3 Newton refinement steps
  const lutN = 24;
  const lutU = new Float32Array((lutN + 1) * (lutN + 1));
  const lutV = new Float32Array((lutN + 1) * (lutN + 1));
  // Invert coarse samples via nearest bucket splat
  const bestDist = new Float32Array((lutN + 1) * (lutN + 1)).fill(1e9);
  for (let sy = 0; sy <= lutN * 2; sy++) {
    const v = sy / (lutN * 2);
    for (let sx = 0; sx <= lutN * 2; sx++) {
      const u = sx / (lutN * 2);
      const mapped = evalMeshGridPosition(grid, u, v);
      const lx = Math.max(0, Math.min(lutN, Math.round(mapped.x * lutN)));
      const ly = Math.max(0, Math.min(lutN, Math.round(mapped.y * lutN)));
      const idx = ly * (lutN + 1) + lx;
      const d = (mapped.x - lx / lutN) ** 2 + (mapped.y - ly / lutN) ** 2;
      if (d < bestDist[idx]) {
        bestDist[idx] = d;
        lutU[idx] = u;
        lutV[idx] = v;
      }
    }
  }

  const eps = 0.002;
  for (let y = 0; y < height; y++) {
    const ny = (y + 0.5) / height;
    const ly = Math.max(0, Math.min(lutN, Math.round(ny * lutN)));
    for (let x = 0; x < width; x++) {
      const nx = (x + 0.5) / width;
      const lx = Math.max(0, Math.min(lutN, Math.round(nx * lutN)));
      const lutIdx = ly * (lutN + 1) + lx;
      let u = bestDist[lutIdx] < 1e8 ? lutU[lutIdx] : nx;
      let v = bestDist[lutIdx] < 1e8 ? lutV[lutIdx] : ny;

      for (let iter = 0; iter < 3; iter++) {
        const f = evalMeshGridPosition(grid, u, v);
        const ex = f.x - nx;
        const ey = f.y - ny;
        if (Math.abs(ex) + Math.abs(ey) < 0.0005) break;
        const du = u + eps <= 1 ? eps : -eps;
        const dv = v + eps <= 1 ? eps : -eps;
        const fu = evalMeshGridPosition(grid, u + du, v);
        const fv = evalMeshGridPosition(grid, u, v + dv);
        const dudx = (fu.x - f.x) / du;
        const dvdx = (fv.x - f.x) / dv;
        const dudy = (fu.y - f.y) / du;
        const dvdy = (fv.y - f.y) / dv;
        const det = dudx * dvdy - dvdx * dudy;
        if (Math.abs(det) < 1e-5) break;
        u = Math.max(-0.05, Math.min(1.05, u - (dvdy * ex - dvdx * ey) / det));
        v = Math.max(-0.05, Math.min(1.05, v - (-dudy * ex + dudx * ey) / det));
      }

      const [r, g, b, a] = sampleBilinearRgba(src, width, height, u * (width - 1), v * (height - 1));
      const p = (y * width + x) * 4;
      out[p] = r;
      out[p + 1] = g;
      out[p + 2] = b;
      out[p + 3] = a;
    }
  }
  return out;
}

/**
 * Pure-TS Multi-Pin Puppet Warp engine using inverse-distance Shepard RBF interpolation
 * with optional pin rotation (rigid handle bend) and smooth zero-pin boundary anchoring.
 */
export function applyPuppetWarpBuffer(
  src: Uint8ClampedArray,
  width: number,
  height: number,
  pins: PuppetWarpPin[],
  rigidity = 50
): Uint8ClampedArray {
  const activePins = pins.filter(
    (p) => Math.abs(p.dx) > 0.0005 || Math.abs(p.dy) > 0.0005 || Math.abs(p.rotationDeg ?? 0) > 0.1
  );
  if (activePins.length === 0) return new Uint8ClampedArray(src);

  const out = new Uint8ClampedArray(src.length);
  const power = 1.6 + (Math.max(0, Math.min(100, rigidity)) / 100) * 1.4;
  // Unmoved boundary/anchor pins pin corners slightly only when <= 1 pin so edges stay natural
  const allPins = pins.length > 0 ? pins : activePins;
  const maxRad = 0.55;

  for (let y = 0; y < height; y++) {
    const ny = (y + 0.5) / height;
    for (let x = 0; x < width; x++) {
      const nx = (x + 0.5) / width;

      let totalW = 0;
      let shiftX = 0;
      let shiftY = 0;

      for (const pin of allPins) {
        const px = pin.x + pin.dx;
        const py = pin.y + pin.dy;
        const dist = Math.hypot(nx - px, ny - py);
        const w = 1 / Math.pow(Math.max(0.012, dist), power);
        let vx = pin.dx;
        let vy = pin.dy;
        const rot = ((pin.rotationDeg ?? 0) * Math.PI) / 180;
        if (Math.abs(rot) > 0.001 && dist < maxRad) {
          const falloff = 1 - dist / maxRad;
          const rx = nx - px;
          const ry = ny - py;
          const rotatedX = rx * Math.cos(-rot) - ry * Math.sin(-rot);
          const rotatedY = rx * Math.sin(-rot) + ry * Math.cos(-rot);
          vx += (rx - rotatedX) * falloff;
          vy += (ry - rotatedY) * falloff;
        }
        shiftX += vx * w;
        shiftY += vy * w;
        totalW += w;
      }

      const sx = (nx - (totalW > 0 ? shiftX / totalW : 0)) * (width - 1);
      const sy = (ny - (totalW > 0 ? shiftY / totalW : 0)) * (height - 1);
      const [r, g, b, a] = sampleBilinearRgba(src, width, height, sx, sy);
      const p = (y * width + x) * 4;
      out[p] = r;
      out[p + 1] = g;
      out[p + 2] = b;
      out[p + 3] = a;
    }
  }
  return out;
}
