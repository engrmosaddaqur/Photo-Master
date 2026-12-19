export const PYRAMID_TILE_SIZE = 512;
export type PyramidLodScale = 1 | 0.25 | 0.0625;

export interface PyramidLodLevel {
  scale: PyramidLodScale;
  label: string;
  width: number;
  height: number;
  cols: number;
  rows: number;
  tileSize: number;
}

export interface TileCoord {
  lod: PyramidLodScale;
  col: number;
  row: number;
  docX: number;
  docY: number;
  docW: number;
  docH: number;
}

export interface VisibleTileWindow {
  lod: PyramidLodLevel;
  colStart: number;
  colEnd: number;
  rowStart: number;
  rowEnd: number;
  visibleTiles: TileCoord[];
  totalLodTiles: number;
  memoryReductionPct: number;
}

export function computePyramidLods(docWidth: number, docHeight: number, tileSize = PYRAMID_TILE_SIZE): PyramidLodLevel[] {
  const safeW = Math.max(16, Math.round(docWidth));
  const safeH = Math.max(16, Math.round(docHeight));
  const scales: Array<{ scale: PyramidLodScale; label: string }> = [
    { scale: 1, label: '1:1 Full' },
    { scale: 0.25, label: '1:4 Medium' },
    { scale: 0.0625, label: '1:16 Overview' },
  ];
  return scales.map(({ scale, label }) => {
    const width = Math.max(16, Math.round(safeW * scale));
    const height = Math.max(16, Math.round(safeH * scale));
    return {
      scale,
      label,
      width,
      height,
      cols: Math.max(1, Math.ceil(width / tileSize)),
      rows: Math.max(1, Math.ceil(height / tileSize)),
      tileSize,
    };
  });
}

export function selectOptimalLod(
  docWidth: number,
  docHeight: number,
  zoom: number,
  _renderMaxDim = 2048
): PyramidLodLevel {
  const lods = computePyramidLods(docWidth, docHeight);
  const longest = Math.max(docWidth, docHeight);
  const safeZoom = Math.max(0.02, zoom);

  if (longest <= 2048 || safeZoom >= 0.65) {
    return lods[0]; // 1:1 full tile level
  }
  if (safeZoom >= 0.16) {
    return lods[1]; // 1:4 mid level
  }
  return lods[2]; // 1:16 overview level
}

/**
 * Computes the minimal subset of 512x512 pyramid tiles intersecting the visible viewport norm rect.
 */
export function computeVisibleTileWindow(
  docWidth: number,
  docHeight: number,
  zoom: number,
  viewportNorm: { x: number; y: number; width: number; height: number },
  renderMaxDim = 2048
): VisibleTileWindow {
  const lod = selectOptimalLod(docWidth, docHeight, zoom, renderMaxDim);
  const vx0 = Math.max(0, Math.min(1, viewportNorm.x));
  const vy0 = Math.max(0, Math.min(1, viewportNorm.y));
  const vx1 = Math.max(vx0, Math.min(1, viewportNorm.x + viewportNorm.width));
  const vy1 = Math.max(vy0, Math.min(1, viewportNorm.y + viewportNorm.height));

  const px0 = vx0 * lod.width;
  const py0 = vy0 * lod.height;
  const px1 = vx1 * lod.width;
  const py1 = vy1 * lod.height;

  const colStart = Math.max(0, Math.min(lod.cols - 1, Math.floor(px0 / lod.tileSize)));
  const colEnd = Math.max(colStart, Math.min(lod.cols - 1, Math.floor(Math.max(0, px1 - 1) / lod.tileSize)));
  const rowStart = Math.max(0, Math.min(lod.rows - 1, Math.floor(py0 / lod.tileSize)));
  const rowEnd = Math.max(rowStart, Math.min(lod.rows - 1, Math.floor(Math.max(0, py1 - 1) / lod.tileSize)));

  const visibleTiles: TileCoord[] = [];
  for (let row = rowStart; row <= rowEnd; row++) {
    for (let col = colStart; col <= colEnd; col++) {
      const lx = col * lod.tileSize;
      const ly = row * lod.tileSize;
      const lw = Math.min(lod.tileSize, lod.width - lx);
      const lh = Math.min(lod.tileSize, lod.height - ly);
      visibleTiles.push({
        lod: lod.scale,
        col,
        row,
        docX: lx / lod.width,
        docY: ly / lod.height,
        docW: lw / lod.width,
        docH: lh / lod.height,
      });
    }
  }

  const totalLodTiles = lod.cols * lod.rows;
  const saved = totalLodTiles > 0 ? Math.max(0, Math.round(((totalLodTiles - visibleTiles.length) / totalLodTiles) * 100)) : 0;

  return {
    lod,
    colStart,
    colEnd,
    rowStart,
    rowEnd,
    visibleTiles,
    totalLodTiles,
    memoryReductionPct: saved,
  };
}

/**
 * LRU-bounded Tile Pyramid Cache rendering crisp viewport sub-regions on massive up to 20,000x20,000 px canvases.
 */
export class TiledImagePyramid {
  private readonly docWidth: number;
  private readonly docHeight: number;
  private readonly maxCachedTiles: number;
  private tileCache = new Map<string, HTMLCanvasElement>();

  constructor(docWidth: number, docHeight: number, maxCachedTiles = 64) {
    this.docWidth = Math.max(16, Math.round(docWidth));
    this.docHeight = Math.max(16, Math.round(docHeight));
    this.maxCachedTiles = Math.max(8, maxCachedTiles);
  }

  getStats(): { cachedTiles: number; docWidth: number; docHeight: number; lods: PyramidLodLevel[] } {
    return {
      cachedTiles: this.tileCache.size,
      docWidth: this.docWidth,
      docHeight: this.docHeight,
      lods: computePyramidLods(this.docWidth, this.docHeight),
    };
  }

  clear(): void {
    this.tileCache.clear();
  }

  getOrBuildTile(
    sourceCanvas: HTMLCanvasElement,
    coord: TileCoord,
    lodLevel: PyramidLodLevel
  ): HTMLCanvasElement | null {
    if (typeof document === 'undefined') return null;
    const key = `${coord.lod}:${coord.col}:${coord.row}`;
    const existing = this.tileCache.get(key);
    if (existing) {
      this.tileCache.delete(key);
      this.tileCache.set(key, existing);
      return existing;
    }

    const tileW = Math.max(1, Math.round(coord.docW * lodLevel.width));
    const tileH = Math.max(1, Math.round(coord.docH * lodLevel.height));
    const tileCanvas = document.createElement('canvas');
    tileCanvas.width = tileW;
    tileCanvas.height = tileH;
    const ctx = tileCanvas.getContext('2d');
    if (!ctx) return null;

    const sx = coord.docX * sourceCanvas.width;
    const sy = coord.docY * sourceCanvas.height;
    const sw = Math.max(1, coord.docW * sourceCanvas.width);
    const sh = Math.max(1, coord.docH * sourceCanvas.height);

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(sourceCanvas, sx, sy, sw, sh, 0, 0, tileW, tileH);

    this.tileCache.set(key, tileCanvas);
    if (this.tileCache.size > this.maxCachedTiles) {
      const oldest = this.tileCache.keys().next().value;
      if (oldest) this.tileCache.delete(oldest);
    }
    return tileCanvas;
  }

  getEstimatedMemoryBytes(): number {
    let bytes = 0;
    for (const c of this.tileCache.values()) {
      bytes += c.width * c.height * 4;
    }
    return bytes;
  }
}

export interface ViewportTilePlan extends VisibleTileWindow {
  viewportBytesEstimate: number;
  fullResBytesEstimate: number;
}

/**
 * High-level viewport planner returning both the visible tile coords and memory savings estimate
 * so CanvasStage can render large 8K-20K px canvases with minimal RAM footprint.
 */
export function planVisibleTiles(
  docWidth: number,
  docHeight: number,
  zoom: number,
  panX: number,
  panY: number,
  viewportWidth: number,
  viewportHeight: number
): ViewportTilePlan {
  const safeZoom = Math.max(0.05, zoom);
  const scaledW = Math.max(1, docWidth * safeZoom);
  const scaledH = Math.max(1, docHeight * safeZoom);
  const viewW = Math.max(1, viewportWidth);
  const viewH = Math.max(1, viewportHeight);

  // Compute normalized rect visible inside centered viewport
  const leftPx = (scaledW - viewW) * 0.5 - panX;
  const topPx = (scaledH - viewH) * 0.5 - panY;
  const normX = Math.max(0, Math.min(1, leftPx / scaledW));
  const normY = Math.max(0, Math.min(1, topPx / scaledH));
  const normW = Math.max(0.02, Math.min(1 - normX, viewW / scaledW));
  const normH = Math.max(0.02, Math.min(1 - normY, viewH / scaledH));

  const window = computeVisibleTileWindow(docWidth, docHeight, safeZoom, {
    x: normX,
    y: normY,
    width: normW,
    height: normH,
  });
  const viewportBytesEstimate = window.visibleTiles.length * PYRAMID_TILE_SIZE * PYRAMID_TILE_SIZE * 4;
  const fullResBytesEstimate = Math.max(1, docWidth) * Math.max(1, docHeight) * 4;
  return { ...window, viewportBytesEstimate, fullResBytesEstimate };
}

