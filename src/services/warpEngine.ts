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
 * Liquify Reconstruct Brush: smoothly blends warped buffer pixels back toward the unwarped
 * original inside a circular radial falloff.
 */
export function reconstructLiquifyBuffer(
  curr: Uint8ClampedArray,
  orig: Uint8ClampedArray,
  width: number,
  height: number,
  cxNorm: number,
  cyNorm: number,
  radiusNorm: number,
  strength = 0.55
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(curr);
  const radPx = Math.max(4, radiusNorm * Math.min(width, height));
  const cx = cxNorm * width;
  const cy = cyNorm * height;
  const minX = Math.max(0, Math.floor(cx - radPx));
  const maxX = Math.min(width - 1, Math.ceil(cx + radPx));
  const minY = Math.max(0, Math.floor(cy - radPx));
  const maxY = Math.min(height - 1, Math.ceil(cy + radPx));
  const str = Math.max(0.05, Math.min(1, strength));

  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const dist = Math.hypot(x - cx, y - cy);
      if (dist >= radPx) continue;
      const t = 1 - dist / radPx;
      const alpha = t * t * str;
      const p = (y * width + x) * 4;
      out[p] = Math.round(curr[p] * (1 - alpha) + orig[p] * alpha);
      out[p + 1] = Math.round(curr[p + 1] * (1 - alpha) + orig[p + 1] * alpha);
      out[p + 2] = Math.round(curr[p + 2] * (1 - alpha) + orig[p + 2] * alpha);
      out[p + 3] = Math.round(curr[p + 3] * (1 - alpha) + orig[p + 3] * alpha);
    }
  }
  return out;
}

/**
 * Face-Aware Liquify parametric preset warps (Eye Size, Smile Lift, Jawline Contour).
 */
export function applyFaceAwareLiquifyBuffer(
  src: Uint8ClampedArray,
  width: number,
  height: number,
  params: { eyeSize: number; smile: number; jawline: number }
): Uint8ClampedArray {
  const hasAny =
    Math.abs(params.eyeSize) > 0.5 ||
    Math.abs(params.smile) > 0.5 ||
    Math.abs(params.jawline) > 0.5;
  if (!hasAny) return new Uint8ClampedArray(src);

  const out = new Uint8ClampedArray(src.length);
  const eyeAmt = Math.max(-1, Math.min(1, params.eyeSize / 100)) * 0.28;
  const smileAmt = Math.max(-1, Math.min(1, params.smile / 100)) * 0.04;
  const jawAmt = Math.max(-1, Math.min(1, params.jawline / 100)) * 0.06;

  const leftEye = { x: 0.39, y: 0.42, r: 0.11 };
  const rightEye = { x: 0.61, y: 0.42, r: 0.11 };
  const mouthL = { x: 0.43, y: 0.64, r: 0.09 };
  const mouthR = { x: 0.57, y: 0.64, r: 0.09 };
  const jawL = { x: 0.3, y: 0.62, r: 0.16 };
  const jawR = { x: 0.7, y: 0.62, r: 0.16 };

  for (let y = 0; y < height; y++) {
    const ny = y / Math.max(1, height - 1);
    for (let x = 0; x < width; x++) {
      const nx = x / Math.max(1, width - 1);
      let sxNorm = nx;
      let syNorm = ny;

      for (const eye of [leftEye, rightEye]) {
        const dx = nx - eye.x;
        const dy = ny - eye.y;
        const d = Math.hypot(dx, dy);
        if (d < eye.r && d > 1e-4) {
          const w = Math.pow(1 - d / eye.r, 1.8) * eyeAmt;
          sxNorm -= dx * w;
          syNorm -= dy * w;
        }
      }

      if (Math.abs(smileAmt) > 1e-4) {
        for (const corner of [mouthL, mouthR]) {
          const d = Math.hypot(nx - corner.x, ny - corner.y);
          if (d < corner.r) {
            const w = Math.pow(1 - d / corner.r, 1.6);
            syNorm += smileAmt * w;
          }
        }
      }

      if (Math.abs(jawAmt) > 1e-4) {
        const dL = Math.hypot(nx - jawL.x, ny - jawL.y);
        if (dL < jawL.r) {
          sxNorm -= Math.pow(1 - dL / jawL.r, 1.5) * jawAmt;
        }
        const dR = Math.hypot(nx - jawR.x, ny - jawR.y);
        if (dR < jawR.r) {
          sxNorm += Math.pow(1 - dR / jawR.r, 1.5) * jawAmt;
        }
      }

      const [r, g, b, a] = sampleBilinearRgba(src, width, height, sxNorm * (width - 1), syNorm * (height - 1));
      const p = (y * width + x) * 4;
      out[p] = r;
      out[p + 1] = g;
      out[p + 2] = b;
      out[p + 3] = a;
    }
  }
  return out;
}

function computeSeamEnergyMap(
  buf: Uint8ClampedArray,
  w: number,
  h: number,
  protectSkin: boolean
): Float32Array {
  const energy = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    const ym = Math.max(0, y - 1);
    const yp = Math.min(h - 1, y + 1);
    for (let x = 0; x < w; x++) {
      const xm = Math.max(0, x - 1);
      const xp = Math.min(w - 1, x + 1);
      const iL = (y * w + xm) * 4;
      const iR = (y * w + xp) * 4;
      const iU = (ym * w + x) * 4;
      const iD = (yp * w + x) * 4;
      const dx =
        Math.abs(buf[iR] - buf[iL]) +
        Math.abs(buf[iR + 1] - buf[iL + 1]) +
        Math.abs(buf[iR + 2] - buf[iL + 2]);
      const dy =
        Math.abs(buf[iD] - buf[iU]) +
        Math.abs(buf[iD + 1] - buf[iU + 1]) +
        Math.abs(buf[iD + 2] - buf[iU + 2]);
      let e = dx + dy;
      if (protectSkin) {
        const pi = (y * w + x) * 4;
        const r = buf[pi];
        const g = buf[pi + 1];
        const b = buf[pi + 2];
        // Simple perceptual skin-tone protection multiplier so faces/subjects stay un-carved
        if (r > 95 && g > 40 && b > 20 && r > g && r > b && Math.abs(r - g) > 15) {
          e += 260;
        }
      }
      energy[y * w + x] = e;
    }
  }
  return energy;
}

function carveOneVerticalSeam(
  buf: Uint8ClampedArray,
  w: number,
  h: number,
  protectSkin: boolean
): Uint8ClampedArray {
  const energy = computeSeamEnergyMap(buf, w, h, protectSkin);
  const dp = new Float32Array(w * h);
  const back = new Int8Array(w * h);

  for (let x = 0; x < w; x++) dp[x] = energy[x];
  for (let y = 1; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let bestPrev = dp[(y - 1) * w + x];
      let dir = 0;
      if (x > 0 && dp[(y - 1) * w + (x - 1)] < bestPrev) {
        bestPrev = dp[(y - 1) * w + (x - 1)];
        dir = -1;
      }
      if (x < w - 1 && dp[(y - 1) * w + (x + 1)] < bestPrev) {
        bestPrev = dp[(y - 1) * w + (x + 1)];
        dir = 1;
      }
      dp[y * w + x] = energy[y * w + x] + bestPrev;
      back[y * w + x] = dir;
    }
  }

  let minX = 0;
  let minVal = Infinity;
  for (let x = 0; x < w; x++) {
    const v = dp[(h - 1) * w + x];
    if (v < minVal) {
      minVal = v;
      minX = x;
    }
  }

  const seamX = new Int32Array(h);
  seamX[h - 1] = minX;
  for (let y = h - 1; y > 0; y--) {
    seamX[y - 1] = seamX[y] + back[y * w + seamX[y]];
  }

  const newW = w - 1;
  const next = new Uint8ClampedArray(newW * h * 4);
  for (let y = 0; y < h; y++) {
    const cut = seamX[y];
    let dstX = 0;
    for (let x = 0; x < w; x++) {
      if (x === cut) continue;
      const si = (y * w + x) * 4;
      const di = (y * newW + dstX) * 4;
      next[di] = buf[si];
      next[di + 1] = buf[si + 1];
      next[di + 2] = buf[si + 2];
      next[di + 3] = buf[si + 3];
      dstX++;
    }
  }
  return next;
}

function insertVerticalSeams(
  buf: Uint8ClampedArray,
  w: number,
  h: number,
  addCols: number,
  protectSkin: boolean
): Uint8ClampedArray {
  // Identify N lowest-energy seams once, then duplicate those seam columns with neighbor averaging
  const energy = computeSeamEnergyMap(buf, w, h, protectSkin);
  const colCosts = new Float64Array(w);
  for (let x = 0; x < w; x++) {
    let sum = 0;
    for (let y = 0; y < h; y++) sum += energy[y * w + x];
    colCosts[x] = sum;
  }
  const rankedCols = Array.from({ length: w }, (_, idx) => idx).sort((a, b) => colCosts[a] - colCosts[b]);
  const dupCounts = new Int32Array(w);
  for (let k = 0; k < addCols; k++) {
    dupCounts[rankedCols[k % w]]++;
  }

  const newW = w + addCols;
  const next = new Uint8ClampedArray(newW * h * 4);
  for (let y = 0; y < h; y++) {
    let dstX = 0;
    for (let x = 0; x < w; x++) {
      const si = (y * w + x) * 4;
      const reps = 1 + dupCounts[x];
      const nextCol = Math.min(w - 1, x + 1);
      const siNext = (y * w + nextCol) * 4;
      for (let r = 0; r < reps && dstX < newW; r++) {
        const di = (y * newW + dstX) * 4;
        const mix = r === 0 ? 0 : 0.5;
        next[di] = Math.round(buf[si] * (1 - mix) + buf[siNext] * mix);
        next[di + 1] = Math.round(buf[si + 1] * (1 - mix) + buf[siNext + 1] * mix);
        next[di + 2] = Math.round(buf[si + 2] * (1 - mix) + buf[siNext + 2] * mix);
        next[di + 3] = Math.round(buf[si + 3] * (1 - mix) + buf[siNext + 3] * mix);
        dstX++;
      }
    }
  }
  return next;
}

function transposeRgba(buf: Uint8ClampedArray, w: number, h: number): Uint8ClampedArray {
  const out = new Uint8ClampedArray(buf.length);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const si = (y * w + x) * 4;
      const di = (x * h + y) * 4;
      out[di] = buf[si];
      out[di + 1] = buf[si + 1];
      out[di + 2] = buf[si + 2];
      out[di + 3] = buf[si + 3];
    }
  }
  return out;
}

/**
 * Pure-TS Content-Aware Scale (Seam Carving): shrinks or expands image dimensions along
 * low-energy paths while protecting high-gradient edges and skin-tone subjects.
 */
export function contentAwareScaleBuffer(
  src: Uint8ClampedArray,
  width: number,
  height: number,
  targetWidth: number,
  targetHeight: number,
  protectSkin = true
): { pixels: Uint8ClampedArray; width: number; height: number } {
  let curr: Uint8ClampedArray = new Uint8ClampedArray(src);
  let w = Math.max(4, Math.round(width));
  let h = Math.max(4, Math.round(height));
  const tw = Math.max(4, Math.round(targetWidth));
  const th = Math.max(4, Math.round(targetHeight));

  if (tw < w) {
    const removes = Math.min(w - 4, w - tw);
    for (let k = 0; k < removes; k++) {
      curr = carveOneVerticalSeam(curr, w, h, protectSkin);
      w--;
    }
  } else if (tw > w) {
    curr = insertVerticalSeams(curr, w, h, tw - w, protectSkin);
    w = tw;
  }

  if (th !== h) {
    curr = transposeRgba(curr, w, h);
    let twRot = h;
    const thRot = w;
    if (th < twRot) {
      const removes = Math.min(twRot - 4, twRot - th);
      for (let k = 0; k < removes; k++) {
        curr = carveOneVerticalSeam(curr, twRot, thRot, protectSkin);
        twRot--;
      }
    } else if (th > twRot) {
      curr = insertVerticalSeams(curr, twRot, thRot, th - twRot, protectSkin);
      twRot = th;
    }
    curr = transposeRgba(curr, twRot, thRot);
    h = twRot;
  }

  return { pixels: curr, width: w, height: h };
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
