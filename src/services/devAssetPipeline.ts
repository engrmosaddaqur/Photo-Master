import { LayerItem, PhotoDocument } from '../types/editor';

export interface LayerAssetSpec {
  layerId: string;
  layerName: string;
  rawToken: string;
  outputName: string;
  format: 'png' | 'jpg' | 'webp' | 'svg';
  scale: number; // e.g., 1, 2, 3, or 0.5
}

const ASSET_TOKEN_REGEX =
  /^\s*(?:(\d+(?:\.\d+)?)%\s+)?(?:(\d+)x\d+\s+)?([^,]+?)(?:@(\d(?:\.\d+)?)x)?\.(png|jpe?g|webp|svg)\s*$/i;

/**
 * Parses Photoshop-style layer asset export specs from a layer name.
 * Examples:
 * - "hero.png" -> [{ outputName: "hero.png", format: "png", scale: 1 }]
 * - "icon.png, icon@2x.png, icon@3x.png" -> 3 multi-scale PNG specs
 * - "50% thumb.jpg, logo.svg" -> 0.5x JPG and 1x SVG specs
 */
export function parseLayerAssetSpecs(layerId: string, layerName: string): LayerAssetSpec[] {
  const parts = layerName.split(',');
  const results: LayerAssetSpec[] = [];

  for (const part of parts) {
    const match = part.match(ASSET_TOKEN_REGEX);
    if (!match) continue;
    const pct = match[1] ? Number(match[1]) / 100 : null;
    const baseName = match[3].trim().replace(/\s+/g, '-');
    const atScale = match[4] ? Number(match[4]) : null;
    const extRaw = match[5].toLowerCase();
    const format: LayerAssetSpec['format'] =
      extRaw === 'jpeg' || extRaw === 'jpg'
        ? 'jpg'
        : extRaw === 'webp'
          ? 'webp'
          : extRaw === 'svg'
            ? 'svg'
            : 'png';
    const scale = Math.max(0.1, Math.min(8, pct ?? atScale ?? 1));
    const scaleSuffix = atScale ? `@${atScale}x` : '';
    const outputName = `${baseName}${scaleSuffix}.${format}`;
    results.push({
      layerId,
      layerName,
      rawToken: part.trim(),
      outputName,
      format,
      scale,
    });
  }

  return results;
}

export function collectDocumentAssetSpecs(layers: LayerItem[]): LayerAssetSpec[] {
  const all: LayerAssetSpec[] = [];
  for (const layer of layers) {
    if (!layer.visible) continue;
    all.push(...parseLayerAssetSpecs(layer.id, layer.name));
  }
  return all;
}

/**
 * Generates clean, copy-ready CSS for any selected layer/shape/text.
 */
export function generateLayerCss(
  layer: LayerItem,
  docWidth: number,
  docHeight: number
): string {
  const wPx = Math.round((layer.width ?? (layer.type === 'shape' ? 0.25 : 0.4)) * docWidth);
  const hPx = Math.round((layer.height ?? (layer.type === 'shape' ? 0.12 : 0.1)) * docHeight);
  const xPx = Math.round((layer.x ?? 0.5) * docWidth);
  const yPx = Math.round((layer.y ?? 0.5) * docHeight);

  const lines: string[] = [
    `/* Layer: ${layer.name} (${layer.type}) */`,
    `.${layer.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'layer'} {`,
    `  position: absolute;`,
    `  left: ${xPx}px;`,
    `  top: ${yPx}px;`,
    `  width: ${wPx}px;`,
    `  height: ${hPx}px;`,
  ];

  if (layer.opacity < 100) {
    lines.push(`  opacity: ${(layer.opacity / 100).toFixed(2)};`);
  }
  if (layer.blendMode && layer.blendMode !== 'source-over') {
    lines.push(`  mix-blend-mode: ${layer.blendMode};`);
  }

  const transforms: string[] = [];
  if (layer.rotation) transforms.push(`rotate(${layer.rotation}deg)`);
  if (layer.skewX) transforms.push(`skewX(${layer.skewX}deg)`);
  if (layer.skewY) transforms.push(`skewY(${layer.skewY}deg)`);
  if (transforms.length > 0) {
    lines.push(`  transform: ${transforms.join(' ')};`);
  }

  if (layer.type === 'shape') {
    if (layer.shapeGradient?.enabled && layer.shapeGradient.stops.length >= 2) {
      const stops = layer.shapeGradient.stops
        .map((s) => `${s.color} ${Math.round(s.offset * 100)}%`)
        .join(', ');
      lines.push(`  background: linear-gradient(${layer.shapeGradient.angleDeg}deg, ${stops});`);
    } else if (layer.fillColor) {
      lines.push(`  background-color: ${layer.fillColor};`);
    }
    if (layer.shapeKind === 'circle') {
      lines.push(`  border-radius: 9999px;`);
    } else if (layer.shapeCornerRadius) {
      lines.push(`  border-radius: ${layer.shapeCornerRadius}px;`);
    } else if (layer.shapeKind === 'rounded') {
      lines.push(`  border-radius: 12px;`);
    }
    if (layer.strokeWidth && layer.strokeColor) {
      const style = layer.shapeDashed ? 'dashed' : 'solid';
      lines.push(`  border: ${layer.strokeWidth}px ${style} ${layer.strokeColor};`);
    }
  }

  if (layer.type === 'text') {
    lines.push(`  color: ${layer.textColor ?? '#ffffff'};`);
    lines.push(`  font-family: "${layer.fontFamily ?? 'Inter'}", sans-serif;`);
    lines.push(`  font-size: ${layer.fontSize ?? 32}px;`);
    lines.push(`  font-weight: ${layer.fontWeight ?? 'normal'};`);
    if (layer.fontStyle === 'italic') lines.push(`  font-style: italic;`);
    if (layer.textAlign) lines.push(`  text-align: ${layer.textAlign};`);
    if (layer.letterSpacing) lines.push(`  letter-spacing: ${layer.letterSpacing}px;`);
    if (layer.lineHeight) lines.push(`  line-height: ${layer.lineHeight};`);
    if (layer.textTransform && layer.textTransform !== 'none') {
      lines.push(`  text-transform: ${layer.textTransform};`);
    }
  }

  if (layer.effects?.dropShadow?.enabled) {
    const ds = layer.effects.dropShadow;
    lines.push(
      `  box-shadow: ${ds.offsetX}px ${ds.offsetY}px ${ds.blur}px ${ds.color};`
    );
  }

  lines.push(`}`);
  return lines.join('\n');
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Generates clean, scalable SVG markup for a layer (vector shapes, text, or placeholder frame).
 */
export function generateLayerSvg(
  layer: LayerItem,
  docWidth: number,
  docHeight: number
): string {
  const w = Math.max(8, Math.round((layer.width ?? 0.3) * docWidth));
  const h = Math.max(8, Math.round((layer.height ?? 0.16) * docHeight));
  const opacityAttr = layer.opacity < 100 ? ` opacity="${(layer.opacity / 100).toFixed(2)}"` : '';
  const defs: string[] = [];
  let body = '';

  if (layer.type === 'shape') {
    let fill = layer.fillColor ?? '#38bdf8';
    if (layer.shapeGradient?.enabled && layer.shapeGradient.stops.length >= 2) {
      const gradId = 'pm-grad';
      const stops = layer.shapeGradient.stops
        .map((s) => `<stop offset="${Math.round(s.offset * 100)}%" stop-color="${s.color}" />`)
        .join('');
      defs.push(`<linearGradient id="${gradId}" x1="0%" y1="0%" x2="100%" y2="100%">${stops}</linearGradient>`);
      fill = `url(#${gradId})`;
    }
    const stroke =
      layer.strokeWidth && layer.strokeColor
        ? ` stroke="${layer.strokeColor}" stroke-width="${layer.strokeWidth}"`
        : '';

    if (layer.shapeKind === 'circle') {
      body = `<ellipse cx="${w / 2}" cy="${h / 2}" rx="${w / 2}" ry="${h / 2}" fill="${fill}"${stroke}${opacityAttr} />`;
    } else if (layer.shapeKind === 'line') {
      body = `<line x1="0" y1="${h / 2}" x2="${w}" y2="${h / 2}" stroke="${layer.strokeColor ?? fill}" stroke-width="${layer.strokeWidth ?? 3}"${opacityAttr} />`;
    } else if (layer.shapeKind === 'triangle') {
      body = `<polygon points="${w / 2},0 ${w},${h} 0,${h}" fill="${fill}"${stroke}${opacityAttr} />`;
    } else if (layer.shapeKind === 'polygon') {
      const pts = `${w / 2},0 ${w},${h * 0.38} ${w * 0.82},${h} ${w * 0.18},${h} 0,${h * 0.38}`;
      body = `<polygon points="${pts}" fill="${fill}"${stroke}${opacityAttr} />`;
    } else {
      const rx = layer.shapeCornerRadius ?? (layer.shapeKind === 'rounded' || layer.shapeKind === 'badge' ? 12 : 0);
      body = `<rect width="${w}" height="${h}" rx="${rx}" fill="${fill}"${stroke}${opacityAttr} />`;
    }
  } else if (layer.type === 'text') {
    const content = escapeXml(layer.textContent ?? layer.name);
    const fs = layer.fontSize ?? 32;
    const fc = layer.textColor ?? '#ffffff';
    const ff = escapeXml(layer.fontFamily ?? 'Inter, sans-serif');
    body = `<text x="${w / 2}" y="${h / 2}" fill="${fc}" font-family="${ff}" font-size="${fs}" font-weight="${layer.fontWeight ?? 'normal'}" text-anchor="middle" dominant-baseline="middle"${opacityAttr}>${content}</text>`;
  } else {
    body = `<rect width="${w}" height="${h}" rx="4" fill="#18181b" stroke="#3f3f46" stroke-dasharray="4 4"${opacityAttr} />`;
  }

  const defsBlock = defs.length > 0 ? `<defs>${defs.join('')}</defs>` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${defsBlock}${body}</svg>`;
}

export interface ParsedDataSetTable {
  headers: string[];
  rows: Record<string, string>[];
}

function splitCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      out.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  out.push(cur.trim());
  return out;
}

/**
 * Parses CSV text into column headers and typed key/value row records for Variables & Data Sets.
 */
export function parseCsvDataSets(csvText: string): ParsedDataSetTable {
  const lines = csvText
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
  if (lines.length === 0) return { headers: [], rows: [] };
  const headers = splitCsvLine(lines[0]).filter(Boolean);
  const rows: Record<string, string>[] = [];
  for (let i = 1; i < lines.length; i++) {
    const vals = splitCsvLine(lines[i]);
    const row: Record<string, string> = {};
    headers.forEach((h, idx) => {
      row[h] = vals[idx] ?? '';
    });
    rows.push(row);
  }
  return { headers, rows };
}

/**
 * Replaces {{column}} placeholders inside text layers (and matches layer names case-insensitively).
 */
export function applyDataSetToLayers(
  layers: LayerItem[],
  row: Record<string, string>
): LayerItem[] {
  const lowerMap = new Map<string, string>();
  Object.entries(row).forEach(([k, v]) => lowerMap.set(k.toLowerCase(), v));

  return layers.map((layer) => {
    if (layer.type !== 'text') return layer;
    const baseText = layer.textContent ?? '';
    let nextText = baseText.replace(/\{\{\s*([^}]+?)\s*\}\}/g, (_, key: string) => {
      const hit = lowerMap.get(key.trim().toLowerCase());
      return hit !== undefined ? hit : `{{${key}}}`;
    });
    // Also allow exact layer name binding (e.g. layer named "headline" binds to CSV column "headline")
    if (nextText === baseText && lowerMap.has(layer.name.toLowerCase())) {
      nextText = lowerMap.get(layer.name.toLowerCase()) ?? nextText;
    }
    return nextText !== baseText ? { ...layer, textContent: nextText } : layer;
  });
}

/**
 * Syncs content across every layer sharing the same linkedAssetId.
 */
export function syncLinkedAssetLayers(
  layers: LayerItem[],
  linkedAssetId: string,
  patch: Partial<Pick<LayerItem, 'rasterDataUrl' | 'fillColor' | 'strokeColor' | 'textContent' | 'shapeKind'>>
): LayerItem[] {
  return layers.map((layer) =>
    layer.linkedAssetId === linkedAssetId ? { ...layer, ...patch } : layer
  );
}

export interface ArtboardScreenPreset {
  id: string;
  label: string;
  device: string;
  widthPx: number;
  heightPx: number;
  widthRatio: number;
  heightRatio: number;
}

export const ARTBOARD_SCREEN_PRESETS: ArtboardScreenPreset[] = [
  { id: 'login-mobile', label: 'Login Screen', device: 'Mobile 390×844', widthPx: 390, heightPx: 844, widthRatio: 0.45, heightRatio: 0.9 },
  { id: 'home-mobile', label: 'Home Screen', device: 'Mobile 390×844', widthPx: 390, heightPx: 844, widthRatio: 0.45, heightRatio: 0.9 },
  { id: 'dark-mode', label: 'Dark Mode Variant', device: 'Mobile 390×844', widthPx: 390, heightPx: 844, widthRatio: 0.45, heightRatio: 0.9 },
  { id: 'error-state', label: 'Error / Empty State', device: 'Mobile 390×844', widthPx: 390, heightPx: 844, widthRatio: 0.45, heightRatio: 0.9 },
  { id: 'tablet-ui', label: 'Tablet Layout', device: 'Tablet 768×1024', widthPx: 768, heightPx: 1024, widthRatio: 0.72, heightRatio: 0.92 },
  { id: 'desktop-ui', label: 'Desktop Web', device: 'Desktop 1440×900', widthPx: 1440, heightPx: 900, widthRatio: 1, heightRatio: 0.85 },
];

export type LayoutGuidePresetId = 'cols-12' | 'safe-zone-10' | 'mobile-safe' | 'breakpoints';

export function buildLayoutGuidePositions(
  preset: LayoutGuidePresetId
): Array<{ axis: 'h' | 'v'; position: number }> {
  if (preset === 'cols-12') {
    const out: Array<{ axis: 'h' | 'v'; position: number }> = [];
    for (let i = 1; i < 12; i++) {
      out.push({ axis: 'v', position: Number((i / 12).toFixed(4)) });
    }
    return out;
  }
  if (preset === 'safe-zone-10') {
    return [
      { axis: 'v', position: 0.1 },
      { axis: 'v', position: 0.9 },
      { axis: 'h', position: 0.1 },
      { axis: 'h', position: 0.9 },
    ];
  }
  if (preset === 'mobile-safe') {
    return [
      { axis: 'h', position: 0.06 }, // Status bar / notch
      { axis: 'h', position: 0.92 }, // Home indicator
      { axis: 'v', position: 0.05 },
      { axis: 'v', position: 0.95 },
    ];
  }
  // Responsive breakpoints normalized against 1440px reference
  return [
    { axis: 'v', position: Number((390 / 1440).toFixed(4)) },
    { axis: 'v', position: Number((768 / 1440).toFixed(4)) },
    { axis: 'v', position: Number((1024 / 1440).toFixed(4)) },
    { axis: 'v', position: Number((1280 / 1440).toFixed(4)) },
  ];
}

export interface SliceExportEntry {
  index: number;
  name: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * Generates an HTML email / legacy slice table layout snippet and JSON sprite manifest.
 */
export function buildSliceHtmlManifest(
  doc: Pick<PhotoDocument, 'name' | 'width' | 'height'>,
  slices: SliceExportEntry[]
): { json: string; html: string } {
  const manifest = {
    source: doc.name,
    width: doc.width,
    height: doc.height,
    slices: slices.map((s) => ({
      name: s.name,
      x: Math.round(s.x * doc.width),
      y: Math.round(s.y * doc.height),
      width: Math.round(s.w * doc.width),
      height: Math.round(s.h * doc.height),
    })),
  };

  const htmlRows = slices
    .map(
      (s) =>
        `  <!-- Slice ${s.index}: ${s.name} -->\n  <tr><td><img src="images/${s.name}" width="${Math.round(
          s.w * doc.width
        )}" height="${Math.round(s.h * doc.height)}" alt="${escapeXml(s.name)}" style="display:block;border:0;" /></td></tr>`
    )
    .join('\n');

  const html = `<table border="0" cellpadding="0" cellspacing="0" width="${doc.width}">\n${htmlRows}\n</table>`;
  return { json: JSON.stringify(manifest, null, 2), html };
}
