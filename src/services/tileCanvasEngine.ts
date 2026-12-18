export const VIRTUAL_TILE_SIZE = 256;

export interface TileCoord {
  mipLevel: number;
  tx: number;
  ty: number;
}

export interface TilePyramidStats {
  width: number;
  height: number;
  tileSize: number;
  maxMipLevel: number;
  allocatedTiles: number;
  totalPossibleBaseTiles: number;
  allocatedBytes: number;
}

function tileKey(mipLevel: number, tx: number, ty: number): string {
  return `${mipLevel}:${tx}:${ty}`;
}

/**
 * Sparse 256x256 Tiled Virtual Canvas & 2x Mipmap Pyramid for zero-lag 20,000 x 20,000 px
 * documents on browser, Windows desktop, and Android tablet memory budgets.
 */
export class VirtualTilePyramid {
  readonly width: number;
  readonly height: number;
  readonly tileSize: number;
  readonly maxMipLevel: number;
  private tiles = new Map<string, Uint8ClampedArray>();

  constructor(width: number, height: number, tileSize = VIRTUAL_TILE_SIZE) {
    this.width = Math.max(1, Math.round(width));
    this.height = Math.max(1, Math.round(height));
    this.tileSize = Math.max(64, tileSize);
    const maxDim = Math.max(this.width, this.height);
    let levels = 0;
    while ((maxDim >> levels) > this.tileSize && levels < 6) {
      levels++;
    }
    this.maxMipLevel = levels;
  }

  getLevelDimensions(mipLevel: number): { width: number; height: number } {
    const lvl = Math.max(0, Math.min(this.maxMipLevel, mipLevel));
    return {
      width: Math.max(1, Math.ceil(this.width / (1 << lvl))),
      height: Math.max(1, Math.ceil(this.height / (1 << lvl))),
    };
  }

  selectMipLevelForZoom(zoomScale: number): number {
    if (zoomScale >= 0.75) return 0;
    const desired = Math.floor(Math.log2(1 / Math.max(0.02, zoomScale)));
    return Math.max(0, Math.min(this.maxMipLevel, desired));
  }

  getOrCreateTile(mipLevel: number, tx: number, ty: number): Uint8ClampedArray {
    const key = tileKey(mipLevel, tx, ty);
    let tile = this.tiles.get(key);
    if (!tile) {
      tile = new Uint8ClampedArray(this.tileSize * this.tileSize * 4);
      this.tiles.set(key, tile);
    }
    return tile;
  }

  getTileIfAllocated(mipLevel: number, tx: number, ty: number): Uint8ClampedArray | null {
    return this.tiles.get(tileKey(mipLevel, tx, ty)) ?? null;
  }

  /**
   * Loads an RGBA pixel buffer into L0 sparse 256x256 tiles (skipping fully transparent tiles)
   * and generates downsampled L1..Ln mipmap tiles.
   */
  ingestRgbaBuffer(src: Uint8ClampedArray, srcWidth = this.width, srcHeight = this.height): void {
    const ts = this.tileSize;
    const cols = Math.ceil(srcWidth / ts);
    const rows = Math.ceil(srcHeight / ts);

    for (let ty = 0; ty < rows; ty++) {
      const y0 = ty * ts;
      const copyH = Math.min(ts, srcHeight - y0);
      for (let tx = 0; tx < cols; tx++) {
        const x0 = tx * ts;
        const copyW = Math.min(ts, srcWidth - x0);
        let hasOpaque = false;
        for (let y = 0; y < copyH && !hasOpaque; y++) {
          const rowBase = ((y0 + y) * srcWidth + x0) * 4;
          for (let x = 0; x < copyW; x++) {
            if (src[rowBase + x * 4 + 3] > 0) {
              hasOpaque = true;
              break;
            }
          }
        }
        if (!hasOpaque) continue;

        const tile = this.getOrCreateTile(0, tx, ty);
        for (let y = 0; y < copyH; y++) {
          const srcOff = ((y0 + y) * srcWidth + x0) * 4;
          const dstOff = y * ts * 4;
          tile.set(src.subarray(srcOff, srcOff + copyW * 4), dstOff);
        }
      }
    }

    this.rebuildMipmaps();
  }

  /**
   * 2x2 box-filter downsampling from each allocated level L to L+1.
   */
  rebuildMipmaps(): void {
    const ts = this.tileSize;
    for (let lvl = 0; lvl < this.maxMipLevel; lvl++) {
      const dimsNext = this.getLevelDimensions(lvl + 1);
      const colsNext = Math.ceil(dimsNext.width / ts);
      const rowsNext = Math.ceil(dimsNext.height / ts);

      for (let ty = 0; ty < rowsNext; ty++) {
        for (let tx = 0; tx < colsNext; tx++) {
          const c00 = this.getTileIfAllocated(lvl, tx * 2, ty * 2);
          const c10 = this.getTileIfAllocated(lvl, tx * 2 + 1, ty * 2);
          const c01 = this.getTileIfAllocated(lvl, tx * 2, ty * 2 + 1);
          const c11 = this.getTileIfAllocated(lvl, tx * 2 + 1, ty * 2 + 1);
          if (!c00 && !c10 && !c01 && !c11) continue;

          const dst = this.getOrCreateTile(lvl + 1, tx, ty);
          const halfTs = ts >> 1;

          const sampleQuadrant = (srcTile: Uint8ClampedArray | null, qx: number, qy: number) => {
            if (!srcTile) return;
            const ox = qx * halfTs;
            const oy = qy * halfTs;
            for (let y = 0; y < halfTs; y++) {
              const sy = y * 2;
              for (let x = 0; x < halfTs; x++) {
                const sx = x * 2;
                const i00 = (sy * ts + sx) * 4;
                const i10 = (sy * ts + sx + 1) * 4;
                const i01 = ((sy + 1) * ts + sx) * 4;
                const i11 = ((sy + 1) * ts + sx + 1) * 4;
                const di = ((oy + y) * ts + (ox + x)) * 4;
                dst[di] = (srcTile[i00] + srcTile[i10] + srcTile[i01] + srcTile[i11] + 2) >> 2;
                dst[di + 1] =
                  (srcTile[i00 + 1] + srcTile[i10 + 1] + srcTile[i01 + 1] + srcTile[i11 + 1] + 2) >> 2;
                dst[di + 2] =
                  (srcTile[i00 + 2] + srcTile[i10 + 2] + srcTile[i01 + 2] + srcTile[i11 + 2] + 2) >> 2;
                dst[di + 3] =
                  (srcTile[i00 + 3] + srcTile[i10 + 3] + srcTile[i01 + 3] + srcTile[i11 + 3] + 2) >> 2;
              }
            }
          };

          sampleQuadrant(c00, 0, 0);
          sampleQuadrant(c10, 1, 0);
          sampleQuadrant(c01, 0, 1);
          sampleQuadrant(c11, 1, 1);
        }
      }
    }
  }

  /**
   * Returns only the tile coordinates intersecting a normalized [0..1] viewport rectangle.
   */
  getVisibleTiles(
    viewportNorm: { x: number; y: number; width: number; height: number },
    mipLevel = 0
  ): TileCoord[] {
    const lvl = Math.max(0, Math.min(this.maxMipLevel, mipLevel));
    const dims = this.getLevelDimensions(lvl);
    const ts = this.tileSize;
    const x0 = Math.max(0, Math.floor(viewportNorm.x * dims.width));
    const y0 = Math.max(0, Math.floor(viewportNorm.y * dims.height));
    const x1 = Math.min(dims.width - 1, Math.floor((viewportNorm.x + viewportNorm.width) * dims.width));
    const y1 = Math.min(dims.height - 1, Math.floor((viewportNorm.y + viewportNorm.height) * dims.height));

    const tx0 = Math.floor(x0 / ts);
    const tx1 = Math.floor(Math.max(x0, x1) / ts);
    const ty0 = Math.floor(y0 / ts);
    const ty1 = Math.floor(Math.max(y0, y1) / ts);

    const visible: TileCoord[] = [];
    for (let ty = ty0; ty <= ty1; ty++) {
      for (let tx = tx0; tx <= tx1; tx++) {
        visible.push({ mipLevel: lvl, tx, ty });
      }
    }
    return visible;
  }

  /**
   * Reads a sub-region out of the sparse tile pyramid at the selected mip level.
   */
  readRegionRgba(
    rx: number,
    ry: number,
    rw: number,
    rh: number,
    mipLevel = 0
  ): Uint8ClampedArray {
    const w = Math.max(1, Math.round(rw));
    const h = Math.max(1, Math.round(rh));
    const out = new Uint8ClampedArray(w * h * 4);
    const ts = this.tileSize;
    const lvl = Math.max(0, Math.min(this.maxMipLevel, mipLevel));

    for (let y = 0; y < h; y++) {
      const py = ry + y;
      const ty = Math.floor(py / ts);
      const localY = py - ty * ts;
      for (let x = 0; x < w; x++) {
        const px = rx + x;
        const tx = Math.floor(px / ts);
        const tile = this.getTileIfAllocated(lvl, tx, ty);
        if (!tile) continue;
        const localX = px - tx * ts;
        const si = (localY * ts + localX) * 4;
        const di = (y * w + x) * 4;
        out[di] = tile[si];
        out[di + 1] = tile[si + 1];
        out[di + 2] = tile[si + 2];
        out[di + 3] = tile[si + 3];
      }
    }
    return out;
  }

  getStats(): TilePyramidStats {
    const cols = Math.ceil(this.width / this.tileSize);
    const rows = Math.ceil(this.height / this.tileSize);
    const perTileBytes = this.tileSize * this.tileSize * 4;
    return {
      width: this.width,
      height: this.height,
      tileSize: this.tileSize,
      maxMipLevel: this.maxMipLevel,
      allocatedTiles: this.tiles.size,
      totalPossibleBaseTiles: cols * rows,
      allocatedBytes: this.tiles.size * perTileBytes,
    };
  }
}

export function estimateTilePyramidGeometry(width: number, height: number): {
  tileSize: number;
  cols: number;
  rows: number;
  totalTiles: number;
  mipLevels: number;
  recommendedTiledMode: boolean;
} {
  const w = Math.max(1, Math.round(width));
  const h = Math.max(1, Math.round(height));
  const cols = Math.ceil(w / VIRTUAL_TILE_SIZE);
  const rows = Math.ceil(h / VIRTUAL_TILE_SIZE);
  const maxDim = Math.max(w, h);
  let mipLevels = 0;
  while ((maxDim >> mipLevels) > VIRTUAL_TILE_SIZE && mipLevels < 6) {
    mipLevels++;
  }
  return {
    tileSize: VIRTUAL_TILE_SIZE,
    cols,
    rows,
    totalTiles: cols * rows,
    mipLevels: mipLevels + 1,
    recommendedTiledMode: w * h > 4096 * 4096 || maxDim > 4096,
  };
}

export interface DirtyTileStats {
  totalTiles: number;
  dirtyCount: number;
  cleanCount: number;
  maxCachedTiles: number;
  cacheHitRatio: number;
}

/**
 * Localized dirty-region tile tracker + LRU cache index for high-DPI canvas redraws.
 */
export class DirtyTileCache {
  readonly width: number;
  readonly height: number;
  readonly tileSize: number;
  readonly cols: number;
  readonly rows: number;
  readonly maxCachedTiles: number;
  private dirtySet = new Set<string>();
  private lruOrder: string[] = [];
  private hits = 0;
  private misses = 0;

  constructor(width: number, height: number, tileSize = VIRTUAL_TILE_SIZE, maxCachedTiles = 256) {
    this.width = Math.max(1, Math.round(width));
    this.height = Math.max(1, Math.round(height));
    this.tileSize = Math.max(64, tileSize);
    this.cols = Math.ceil(this.width / this.tileSize);
    this.rows = Math.ceil(this.height / this.tileSize);
    this.maxCachedTiles = Math.max(16, maxCachedTiles);
    this.invalidateAll();
  }

  invalidateAll(): void {
    this.dirtySet.clear();
    for (let ty = 0; ty < this.rows; ty++) {
      for (let tx = 0; tx < this.cols; tx++) {
        this.dirtySet.add(tileKey(0, tx, ty));
      }
    }
  }

  /** Marks only tiles intersecting normalized rect [0..1] as dirty for localized re-compositing. */
  invalidateRegion(normRect: { x: number; y: number; width: number; height: number }): TileCoord[] {
    const x0 = Math.max(0, Math.floor(normRect.x * this.width));
    const y0 = Math.max(0, Math.floor(normRect.y * this.height));
    const x1 = Math.min(this.width - 1, Math.ceil((normRect.x + normRect.width) * this.width));
    const y1 = Math.min(this.height - 1, Math.ceil((normRect.y + normRect.height) * this.height));
    const tx0 = Math.floor(x0 / this.tileSize);
    const tx1 = Math.floor(Math.max(x0, x1) / this.tileSize);
    const ty0 = Math.floor(y0 / this.tileSize);
    const ty1 = Math.floor(Math.max(y0, y1) / this.tileSize);
    const invalidated: TileCoord[] = [];
    for (let ty = ty0; ty <= ty1; ty++) {
      for (let tx = tx0; tx <= tx1; tx++) {
        const k = tileKey(0, tx, ty);
        this.dirtySet.add(k);
        invalidated.push({ mipLevel: 0, tx, ty });
      }
    }
    return invalidated;
  }

  isTileDirty(tx: number, ty: number): boolean {
    const dirty = this.dirtySet.has(tileKey(0, tx, ty));
    if (dirty) this.misses++;
    else this.hits++;
    return dirty;
  }

  markTileClean(tx: number, ty: number): void {
    const k = tileKey(0, tx, ty);
    this.dirtySet.delete(k);
    const existingIdx = this.lruOrder.indexOf(k);
    if (existingIdx >= 0) this.lruOrder.splice(existingIdx, 1);
    this.lruOrder.push(k);
    while (this.lruOrder.length > this.maxCachedTiles) {
      const evicted = this.lruOrder.shift();
      if (evicted) this.dirtySet.add(evicted);
    }
  }

  getDirtyTiles(): TileCoord[] {
    const out: TileCoord[] = [];
    for (const k of this.dirtySet) {
      const [, txS, tyS] = k.split(':');
      out.push({ mipLevel: 0, tx: Number(txS), ty: Number(tyS) });
    }
    return out;
  }

  getStats(): DirtyTileStats {
    const total = this.cols * this.rows;
    const totalLookups = this.hits + this.misses;
    return {
      totalTiles: total,
      dirtyCount: this.dirtySet.size,
      cleanCount: Math.max(0, total - this.dirtySet.size),
      maxCachedTiles: this.maxCachedTiles,
      cacheHitRatio: totalLookups > 0 ? Math.round((this.hits / totalLookups) * 1000) / 1000 : 1,
    };
  }
}
