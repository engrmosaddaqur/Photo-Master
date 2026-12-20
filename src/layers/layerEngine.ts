import {
  BlendMode,
  FillGeneratorConfig,
  LayerItem,
} from '../types/editor';

export interface LayerNode {
  layer: LayerItem;
  id: string;
  depth: number;
  flatIndex: number;
  children: LayerNode[];
  groupIsolation: 'pass-through' | 'normal';
}

export interface DirtyRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface TileCoord {
  tx: number;
  ty: number;
}

export interface TileInvalidationReport {
  dirtyRect: DirtyRect | null;
  tileSize: number;
  tilesX: number;
  tilesY: number;
  invalidatedTiles: TileCoord[];
  changedLayerIds: string[];
  totalTiles: number;
  coveragePct: number;
}

export type LayerArrangeDirection = 'front' | 'forward' | 'backward' | 'back';
export type LayerPermissionAction = 'paint' | 'pixels' | 'transform' | 'delete';

export const CORE_BLEND_MODES: BlendMode[] = [
  'source-over',
  'darken',
  'multiply',
  'color-burn',
  'lighten',
  'screen',
  'color-dodge',
  'overlay',
  'soft-light',
  'hard-light',
  'difference',
  'exclusion',
  'hue',
  'saturation',
  'color',
  'luminosity',
];

const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
const clamp255 = (v: number): number => (v < 0 ? 0 : v > 255 ? 255 : Math.round(v));

// ---------------------------------------------------------------------------
// 1. Node-Based Layer Scene Graph
// ---------------------------------------------------------------------------

/**
 * Builds a hierarchical Scene Graph (LayerNode[]) from flat document LayerItem[].
 * Preserves Z-order and attaches child nodes inside parent group nodes.
 */
export function buildLayerTree(layers: LayerItem[]): LayerNode[] {
  const nodeMap = new Map<string, LayerNode>();
  const roots: LayerNode[] = [];

  layers.forEach((layer, idx) => {
    nodeMap.set(layer.id, {
      layer,
      id: layer.id,
      depth: 0,
      flatIndex: idx,
      children: [],
      groupIsolation:
        layer.type === 'group' ? layer.groupIsolation ?? 'pass-through' : 'normal',
    });
  });

  layers.forEach((layer) => {
    const node = nodeMap.get(layer.id)!;
    const parent = layer.parentId ? nodeMap.get(layer.parentId) : undefined;
    if (parent && parent.id !== node.id) {
      node.depth = parent.depth + 1;
      parent.children.push(node);
    } else {
      roots.push(node);
    }
  });

  // Normalize depths in case children preceded parents in flat array
  const fixDepth = (nodes: LayerNode[], d: number) => {
    for (const n of nodes) {
      n.depth = d;
      if (n.children.length > 0) fixDepth(n.children, d + 1);
    }
  };
  fixDepth(roots, 0);
  return roots;
}

export function flattenLayerTree(nodes: LayerNode[]): LayerNode[] {
  const out: LayerNode[] = [];
  const visit = (list: LayerNode[]) => {
    for (const n of list) {
      out.push(n);
      if (n.children.length > 0) visit(n.children);
    }
  };
  visit(nodes);
  return out;
}

// ---------------------------------------------------------------------------
// 2. Pre-multiplied Alpha Compositing & 16 Photoshop Blend Modes
// ---------------------------------------------------------------------------

/**
 * Converts straight RGBA (0..255) into premultiplied Float32 RGBA (0..1)
 * to eliminate black/white fringing halos along soft edges.
 */
export function premultiplyRgba(src: Uint8ClampedArray): Float32Array<ArrayBuffer> {
  const out = new Float32Array(new ArrayBuffer(src.length * 4));
  for (let i = 0; i < src.length; i += 4) {
    const a = src[i + 3] / 255;
    out[i] = (src[i] / 255) * a;
    out[i + 1] = (src[i + 1] / 255) * a;
    out[i + 2] = (src[i + 2] / 255) * a;
    out[i + 3] = a;
  }
  return out;
}

export function unpremultiplyRgba(src: Float32Array): Uint8ClampedArray<ArrayBuffer> {
  const out = new Uint8ClampedArray(new ArrayBuffer(src.length));
  for (let i = 0; i < src.length; i += 4) {
    const a = clamp01(src[i + 3]);
    if (a <= 0.0001) {
      out[i] = 0;
      out[i + 1] = 0;
      out[i + 2] = 0;
      out[i + 3] = 0;
    } else {
      out[i] = clamp255((src[i] / a) * 255);
      out[i + 1] = clamp255((src[i + 1] / a) * 255);
      out[i + 2] = clamp255((src[i + 2] / a) * 255);
      out[i + 3] = clamp255(a * 255);
    }
  }
  return out;
}

function lumOf(r: number, g: number, b: number): number {
  return 0.3 * r + 0.59 * g + 0.11 * b;
}

function clipColor(r: number, g: number, b: number): [number, number, number] {
  const l = lumOf(r, g, b);
  const n = Math.min(r, g, b);
  const x = Math.max(r, g, b);
  if (n < 0) {
    const f = l / Math.max(0.0001, l - n);
    r = l + (r - l) * f;
    g = l + (g - l) * f;
    b = l + (b - l) * f;
  }
  if (x > 1) {
    const f = (1 - l) / Math.max(0.0001, x - l);
    r = l + (r - l) * f;
    g = l + (g - l) * f;
    b = l + (b - l) * f;
  }
  return [clamp01(r), clamp01(g), clamp01(b)];
}

function setLum(r: number, g: number, b: number, targetL: number): [number, number, number] {
  const d = targetL - lumOf(r, g, b);
  return clipColor(r + d, g + d, b + d);
}

function satOf(r: number, g: number, b: number): number {
  return Math.max(r, g, b) - Math.min(r, g, b);
}

function setSat(r: number, g: number, b: number, s: number): [number, number, number] {
  const arr: Array<{ i: number; v: number }> = [
    { i: 0, v: r },
    { i: 1, v: g },
    { i: 2, v: b },
  ].sort((a, b2) => a.v - b2.v);
  const out = [0, 0, 0];
  if (arr[2].v > arr[0].v) {
    out[arr[1].i] = ((arr[1].v - arr[0].v) * s) / (arr[2].v - arr[0].v);
    out[arr[2].i] = s;
  }
  return [out[0], out[1], out[2]];
}

function blendChannel(b: number, s: number, mode: BlendMode): number {
  switch (mode) {
    case 'darken':
    case 'darker-color':
      return Math.min(b, s);
    case 'multiply':
      return b * s;
    case 'color-burn':
      return b >= 1 ? 1 : s <= 0 ? 0 : 1 - Math.min(1, (1 - b) / s);
    case 'linear-burn':
      return clamp01(b + s - 1);
    case 'lighten':
    case 'lighter-color':
      return Math.max(b, s);
    case 'screen':
      return b + s - b * s;
    case 'color-dodge':
      return b <= 0 ? 0 : s >= 1 ? 1 : Math.min(1, b / (1 - s));
    case 'linear-dodge':
      return clamp01(b + s);
    case 'overlay':
      return b <= 0.5 ? 2 * b * s : 1 - 2 * (1 - b) * (1 - s);
    case 'soft-light':
      return s <= 0.5
        ? b - (1 - 2 * s) * b * (1 - b)
        : b + (2 * s - 1) * ((b <= 0.25 ? ((16 * b - 12) * b + 4) * b : Math.sqrt(b)) - b);
    case 'hard-light':
      return s <= 0.5 ? 2 * b * s : 1 - 2 * (1 - b) * (1 - s);
    case 'difference':
      return Math.abs(b - s);
    case 'exclusion':
      return b + s - 2 * b * s;
    case 'subtract':
      return clamp01(b - s);
    case 'divide':
      return s <= 0.0001 ? 1 : clamp01(b / s);
    default:
      return s;
  }
}

function blendRgb(
  br: number,
  bg: number,
  bb: number,
  sr: number,
  sg: number,
  sb: number,
  mode: BlendMode
): [number, number, number] {
  if (mode === 'hue') {
    const [r, g, b] = setSat(sr, sg, sb, satOf(br, bg, bb));
    return setLum(r, g, b, lumOf(br, bg, bb));
  }
  if (mode === 'saturation') {
    const [r, g, b] = setSat(br, bg, bb, satOf(sr, sg, sb));
    return setLum(r, g, b, lumOf(br, bg, bb));
  }
  if (mode === 'color') {
    return setLum(sr, sg, sb, lumOf(br, bg, bb));
  }
  if (mode === 'luminosity') {
    return setLum(br, bg, bb, lumOf(sr, sg, sb));
  }
  return [
    blendChannel(br, sr, mode),
    blendChannel(bg, sg, mode),
    blendChannel(bb, sb, mode),
  ];
}

/**
 * Composites a premultiplied source buffer onto a premultiplied base buffer
 * using Porter-Duff Source-Over + W3C separable/non-separable Blend Mode math.
 * Distinguishes Opacity (scales entire layer+FX) from Fill (scales content only),
 * and supports Clipping Mask (out alpha gated by base.alpha).
 */
export function compositeLayerPairPremul(
  basePremul: Float32Array,
  srcPremul: Float32Array,
  opts: {
    mode: BlendMode;
    opacity?: number; // 0..100
    fill?: number; // 0..100
    clippingMask?: boolean;
    clipBaseAlpha?: Float32Array;
  }
): Float32Array<ArrayBuffer> {
  const out = new Float32Array(new ArrayBuffer(basePremul.length * 4));
  const op = clamp01((opts.opacity ?? 100) / 100);
  const fl = clamp01((opts.fill ?? 100) / 100);
  const effScale = op * fl;

  for (let i = 0; i < basePremul.length; i += 4) {
    const ba = clamp01(basePremul[i + 3]);
    let sa = clamp01(srcPremul[i + 3] * effScale);
    if (opts.clippingMask) {
      const ca = opts.clipBaseAlpha ? opts.clipBaseAlpha[i >> 2] : ba;
      sa *= clamp01(ca);
    }
    if (sa <= 0.0001) {
      out[i] = basePremul[i];
      out[i + 1] = basePremul[i + 1];
      out[i + 2] = basePremul[i + 2];
      out[i + 3] = ba;
      continue;
    }
    const br = ba > 0.0001 ? clamp01(basePremul[i] / ba) : 0;
    const bg = ba > 0.0001 ? clamp01(basePremul[i + 1] / ba) : 0;
    const bb = ba > 0.0001 ? clamp01(basePremul[i + 2] / ba) : 0;
    const rawSa = srcPremul[i + 3];
    const sr = rawSa > 0.0001 ? clamp01(srcPremul[i] / rawSa) : 0;
    const sg = rawSa > 0.0001 ? clamp01(srcPremul[i + 1] / rawSa) : 0;
    const sb = rawSa > 0.0001 ? clamp01(srcPremul[i + 2] / rawSa) : 0;

    const [mr, mg, mb] = blendRgb(br, bg, bb, sr, sg, sb, opts.mode);
    const oa = sa + ba * (1 - sa);
    out[i] = sa * (1 - ba) * sr + sa * ba * mr + (1 - sa) * ba * br;
    out[i + 1] = sa * (1 - ba) * sg + sa * ba * mg + (1 - sa) * ba * bg;
    out[i + 2] = sa * (1 - ba) * sb + sa * ba * mb + (1 - sa) * ba * bb;
    out[i + 3] = clamp01(oa);
  }
  return out;
}

/**
 * Evaluates a hierarchical Scene Tree with Group Isolation:
 * - 'pass-through': children blend directly onto the underlying canvas buffer
 * - 'normal': children composite into an isolated offscreen buffer first, then blend onto parent
 */
export function compositeSceneTree(
  tree: LayerNode[],
  buffers: Map<string, Uint8ClampedArray>,
  width: number,
  height: number
): Uint8ClampedArray<ArrayBuffer> {
  const emptyPremul = () => new Float32Array(new ArrayBuffer(width * height * 4 * 4));

  const renderList = (nodes: LayerNode[], target: Float32Array): Float32Array<ArrayBuffer> => {
    let acc = new Float32Array(new ArrayBuffer(target.length * 4));
    acc.set(target);

    for (const node of nodes) {
      if (!node.layer.visible) continue;
      if (node.layer.type === 'group') {
        if (node.groupIsolation === 'pass-through') {
          acc = renderList(node.children, acc);
        } else {
          // Isolated offscreen buffer for Normal / non-Pass-Through group
          const groupBuf = renderList(node.children, emptyPremul());
          acc = compositeLayerPairPremul(acc, groupBuf, {
            mode: node.layer.blendMode,
            opacity: node.layer.opacity,
            fill: node.layer.fillOpacity ?? 100,
          });
        }
        continue;
      }

      const raw = buffers.get(node.id);
      if (!raw) continue;
      const srcPremul = premultiplyRgba(raw);
      acc = compositeLayerPairPremul(acc, srcPremul, {
        mode: node.layer.blendMode,
        opacity: node.layer.opacity,
        fill: node.layer.fillOpacity ?? 100,
        clippingMask: node.layer.clippingMask,
      });
    }
    return acc;
  };

  return unpremultiplyRgba(renderList(tree, emptyPremul()));
}

// ---------------------------------------------------------------------------
// 3. Dirty Rect & Tile Invalidation Tracker
// ---------------------------------------------------------------------------

export function computeLayerBounds(layer: LayerItem, docW: number, docH: number): DirtyRect {
  const w = Math.max(1, docW);
  const h = Math.max(1, docH);
  const lw = layer.width !== undefined ? Math.max(0.05, Math.min(1, layer.width)) * w : w;
  const lh = layer.height !== undefined ? Math.max(0.05, Math.min(1, layer.height)) * h : h;
  const cx = (layer.x ?? 0.5) * w;
  const cy = (layer.y ?? 0.5) * h;
  const isCentered = layer.type === 'text' || layer.type === 'shape';
  const x = isCentered ? cx - lw * 0.5 : layer.x !== undefined ? cx : 0;
  const y = isCentered ? cy - lh * 0.5 : layer.y !== undefined ? cy : 0;
  const fxPad = layer.effects?.dropShadow?.enabled
    ? (layer.effects.dropShadow.blur ?? 0) + Math.abs(layer.effects.dropShadow.offsetX ?? 0) + Math.abs(layer.effects.dropShadow.offsetY ?? 0)
    : layer.effects?.outerGlow?.enabled
      ? (layer.effects.outerGlow.blur ?? 0) * 1.5
      : 0;

  const rx = Math.max(0, Math.floor(x - fxPad));
  const ry = Math.max(0, Math.floor(y - fxPad));
  return {
    x: rx,
    y: ry,
    width: Math.min(w - rx, Math.ceil(lw + fxPad * 2)),
    height: Math.min(h - ry, Math.ceil(lh + fxPad * 2)),
  };
}

export function unionDirtyRects(a: DirtyRect | null, b: DirtyRect | null): DirtyRect | null {
  if (!a) return b;
  if (!b) return a;
  const minX = Math.min(a.x, b.x);
  const minY = Math.min(a.y, b.y);
  const maxX = Math.max(a.x + a.width, b.x + b.width);
  const maxY = Math.max(a.y + a.height, b.y + b.height);
  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
}

function layerRenderSignature(l: LayerItem): string {
  return JSON.stringify([
    l.visible,
    l.opacity,
    l.fillOpacity ?? 100,
    l.blendMode,
    l.groupIsolation ?? 'pass-through',
    l.clippingMask ?? false,
    l.x,
    l.y,
    l.width,
    l.height,
    l.rotation,
    l.effects,
    l.fillGenerator,
    l.maskEnabled,
    l.maskDataUrl?.length ?? 0,
    l.rasterDataUrl?.length ?? 0,
  ]);
}

export function computeInvalidatedTiles(
  prevLayers: LayerItem[],
  nextLayers: LayerItem[],
  docW: number,
  docH: number,
  tileSize = 256
): TileInvalidationReport {
  const prevMap = new Map(prevLayers.map((l) => [l.id, l]));
  const nextMap = new Map(nextLayers.map((l) => [l.id, l]));
  const changedIds = new Set<string>();
  let dirtyRect: DirtyRect | null = null;

  for (const next of nextLayers) {
    const prev = prevMap.get(next.id);
    if (!prev || layerRenderSignature(prev) !== layerRenderSignature(next)) {
      changedIds.add(next.id);
      if (prev) dirtyRect = unionDirtyRects(dirtyRect, computeLayerBounds(prev, docW, docH));
      dirtyRect = unionDirtyRects(dirtyRect, computeLayerBounds(next, docW, docH));
    }
  }
  for (const prev of prevLayers) {
    if (!nextMap.has(prev.id)) {
      changedIds.add(prev.id);
      dirtyRect = unionDirtyRects(dirtyRect, computeLayerBounds(prev, docW, docH));
    }
  }

  const ts = Math.max(32, tileSize);
  const tilesX = Math.max(1, Math.ceil(docW / ts));
  const tilesY = Math.max(1, Math.ceil(docH / ts));
  const invalidatedTiles: TileCoord[] = [];

  if (dirtyRect) {
    const startX = Math.max(0, Math.floor(dirtyRect.x / ts));
    const endX = Math.min(tilesX - 1, Math.floor((dirtyRect.x + dirtyRect.width - 1) / ts));
    const startY = Math.max(0, Math.floor(dirtyRect.y / ts));
    const endY = Math.min(tilesY - 1, Math.floor((dirtyRect.y + dirtyRect.height - 1) / ts));
    for (let ty = startY; ty <= endY; ty++) {
      for (let tx = startX; tx <= endX; tx++) {
        invalidatedTiles.push({ tx, ty });
      }
    }
  }

  const totalTiles = tilesX * tilesY;
  return {
    dirtyRect,
    tileSize: ts,
    tilesX,
    tilesY,
    invalidatedTiles,
    changedLayerIds: Array.from(changedIds),
    totalTiles,
    coveragePct: Math.round((invalidatedTiles.length / totalTiles) * 1000) / 10,
  };
}

// ---------------------------------------------------------------------------
// 4. Procedural Fill Layer Generator (Resolution-Independent)
// ---------------------------------------------------------------------------

function parseHexRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  if (clean.length === 3) {
    return [
      parseInt(clean[0] + clean[0], 16) || 0,
      parseInt(clean[1] + clean[1], 16) || 0,
      parseInt(clean[2] + clean[2], 16) || 0,
    ];
  }
  return [
    parseInt(clean.slice(0, 2), 16) || 0,
    parseInt(clean.slice(2, 4), 16) || 0,
    parseInt(clean.slice(4, 6), 16) || 0,
  ];
}

export function renderFillGeneratorRgba(
  gen: FillGeneratorConfig,
  width: number,
  height: number
): Uint8ClampedArray<ArrayBuffer> {
  const out = new Uint8ClampedArray(new ArrayBuffer(width * height * 4));
  if (gen.kind === 'solid') {
    const [r, g, b] = parseHexRgb(gen.color ?? '#0ea5e9');
    for (let i = 0; i < out.length; i += 4) {
      out[i] = r;
      out[i + 1] = g;
      out[i + 2] = b;
      out[i + 3] = 255;
    }
    return out;
  }

  if (gen.kind === 'gradient') {
    const stops = (gen.gradientStops?.length
      ? [...gen.gradientStops]
      : [
          { offset: 0, color: '#0ea5e9' },
          { offset: 1, color: '#6366f1' },
        ]
    ).sort((a, b) => a.offset - b.offset);
    const parsedStops = stops.map((s) => ({ offset: s.offset, rgb: parseHexRgb(s.color) }));
    const rad = ((gen.angleDeg ?? 90) * Math.PI) / 180;
    const dx = Math.cos(rad);
    const dy = Math.sin(rad);
    for (let y = 0; y < height; y++) {
      const ny = y / Math.max(1, height - 1) - 0.5;
      for (let x = 0; x < width; x++) {
        const nx = x / Math.max(1, width - 1) - 0.5;
        const t = clamp01(nx * dx + ny * dy + 0.5);
        let s0 = parsedStops[0];
        let s1 = parsedStops[parsedStops.length - 1];
        for (let k = 0; k < parsedStops.length - 1; k++) {
          if (t >= parsedStops[k].offset && t <= parsedStops[k + 1].offset) {
            s0 = parsedStops[k];
            s1 = parsedStops[k + 1];
            break;
          }
        }
        const localT =
          s1.offset === s0.offset ? 0 : clamp01((t - s0.offset) / (s1.offset - s0.offset));
        const p = (y * width + x) * 4;
        out[p] = clamp255(s0.rgb[0] * (1 - localT) + s1.rgb[0] * localT);
        out[p + 1] = clamp255(s0.rgb[1] * (1 - localT) + s1.rgb[1] * localT);
        out[p + 2] = clamp255(s0.rgb[2] * (1 - localT) + s1.rgb[2] * localT);
        out[p + 3] = 255;
      }
    }
    return out;
  }

  // Procedural Pattern Fill
  const scale = Math.max(4, Math.round(gen.scale ?? 16));
  const kind = gen.patternKind ?? 'checker';
  const [cr, cg, cb] = parseHexRgb(gen.color ?? '#38bdf8');
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let hit = false;
      if (kind === 'checker') hit = ((Math.floor(x / scale) + Math.floor(y / scale)) & 1) === 0;
      else if (kind === 'stripes') hit = Math.floor((x + y) / scale) % 2 === 0;
      else if (kind === 'grid') hit = x % scale < 2 || y % scale < 2;
      else if (kind === 'dots') {
        const lx = (x % scale) - scale * 0.5;
        const ly = (y % scale) - scale * 0.5;
        hit = Math.hypot(lx, ly) < scale * 0.25;
      } else if (kind === 'crosshatch') {
        hit = (x + y) % scale < 2 || Math.abs(x - y) % scale < 2;
      } else {
        hit = ((x >> 2) + (y >> 2)) % 2 === 0;
      }
      const p = (y * width + x) * 4;
      if (hit) {
        out[p] = cr;
        out[p + 1] = cg;
        out[p + 2] = cb;
        out[p + 3] = 230;
      } else {
        out[p] = 24;
        out[p + 1] = 24;
        out[p + 2] = 28;
        out[p + 3] = 255;
      }
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// 5. Arrange Z-Order, Lock Permission Guards, COW Duplicate & Mask from Alpha
// ---------------------------------------------------------------------------

export function arrangeLayerOrder(
  layers: LayerItem[],
  layerId: string,
  direction: LayerArrangeDirection
): LayerItem[] {
  const idx = layers.findIndex((l) => l.id === layerId);
  if (idx < 0) return layers;
  const copy = [...layers];
  const [item] = copy.splice(idx, 1);

  if (direction === 'front') {
    copy.push(item);
  } else if (direction === 'back') {
    copy.unshift(item);
  } else if (direction === 'forward') {
    copy.splice(Math.min(copy.length, idx + 1), 0, item);
  } else {
    copy.splice(Math.max(0, idx - 1), 0, item);
  }
  return copy;
}

export function canEditLayer(layer: LayerItem, action: LayerPermissionAction): boolean {
  if (layer.locked || layer.lockFlags?.all) return false;
  if (action === 'transform' && layer.lockFlags?.position) return false;
  if ((action === 'paint' || action === 'pixels') && layer.lockFlags?.pixels) return false;
  return true;
}

/**
 * Copy-on-Write (COW) Layer/Group Duplicate:
 * Clones metadata cleanly while sharing immutable raster/mask data references to save RAM.
 */
export function duplicateLayerNodeCow(
  layers: LayerItem[],
  layerId: string,
  idGen: (prefix: string) => string
): { layers: LayerItem[]; newSelectedId: string } {
  const target = layers.find((l) => l.id === layerId);
  if (!target) return { layers, newSelectedId: layerId };

  const newId = idGen('layer');
  const clone: LayerItem = {
    ...target,
    id: newId,
    name: `${target.name} Copy`,
    effects: target.effects ? structuredClone(target.effects) : undefined,
    lockFlags: target.lockFlags ? { ...target.lockFlags } : undefined,
    fillGenerator: target.fillGenerator ? structuredClone(target.fillGenerator) : undefined,
    smartFilters: target.smartFilters ? structuredClone(target.smartFilters) : undefined,
    // COW: rasterDataUrl & maskDataUrl strings are immutable and safely shared by reference
  };

  const clonedChildren: LayerItem[] = [];
  if (target.type === 'group') {
    for (const child of layers) {
      if (child.parentId === target.id) {
        clonedChildren.push({
          ...child,
          id: idGen('layer'),
          parentId: newId,
          effects: child.effects ? structuredClone(child.effects) : undefined,
          lockFlags: child.lockFlags ? { ...child.lockFlags } : undefined,
        });
      }
    }
  }

  const idx = layers.findIndex((l) => l.id === layerId);
  const next = [...layers];
  next.splice(idx + 1, 0, clone, ...clonedChildren);
  return { layers: next, newSelectedId: newId };
}

/**
 * Extracts a grayscale alpha mask buffer from any RGBA layer buffer
 * (Layer Mask > From Transparency).
 */
export function extractMaskFromTransparencyRgba(
  rgba: Uint8ClampedArray,
  width: number,
  height: number
): Uint8ClampedArray<ArrayBuffer> {
  const out = new Uint8ClampedArray(new ArrayBuffer(width * height * 4));
  for (let i = 0; i < width * height; i++) {
    const p = i * 4;
    const a = rgba[p + 3];
    out[p] = a;
    out[p + 1] = a;
    out[p + 2] = a;
    out[p + 3] = 255;
  }
  return out;
}
