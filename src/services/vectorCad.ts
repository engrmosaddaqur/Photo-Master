import { LayerItem, PhotoDocument, VectorPathItem } from '../types/editor';

export function isDxfFilename(fileName: string): boolean {
  return fileName.trim().toLowerCase().endsWith('.dxf');
}

function uint8ToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, Math.min(bytes.length, i + chunkSize));
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

function escapeXml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function sanitizeDxfText(s: string): string {
  return s.replace(/[\r\n]+/g, ' ').replace(/[^\x20-\x7e]/g, '?').slice(0, 120);
}

/**
 * Exports visible vector shapes, text labels, and vector pen paths to valid AutoCAD ASCII DXF.
 * Coordinates use CAD Y-up convention in document pixel/unit dimensions.
 */
export function exportDocumentToDxf(doc: PhotoDocument): string {
  const w = Math.max(1, doc.width);
  const h = Math.max(1, doc.height);
  const unit = doc.displayUnit ?? 'px';
  const insUnits = unit === 'in' ? 1 : unit === 'mm' ? 4 : unit === 'cm' ? 5 : 0;

  const lines: string[] = [
    '0',
    'SECTION',
    '2',
    'HEADER',
    '9',
    '$ACADVER',
    '1',
    'AC1015',
    '9',
    '$INSUNITS',
    '70',
    String(insUnits),
    '9',
    '$EXTMIN',
    '10',
    '0.0',
    '20',
    '0.0',
    '30',
    '0.0',
    '9',
    '$EXTMAX',
    '10',
    w.toFixed(2),
    '20',
    h.toFixed(2),
    '30',
    '0.0',
    '0',
    'ENDSEC',
    '0',
    'SECTION',
    '2',
    'ENTITIES',
  ];

  // Outer frame boundary
  lines.push(
    '0',
    'LWPOLYLINE',
    '8',
    'ARTBOARD_FRAME',
    '90',
    '4',
    '70',
    '1',
    '10',
    '0.00',
    '20',
    '0.00',
    '10',
    w.toFixed(2),
    '20',
    '0.00',
    '10',
    w.toFixed(2),
    '20',
    h.toFixed(2),
    '10',
    '0.00',
    '20',
    h.toFixed(2)
  );

  for (const lyr of [...doc.layers].reverse()) {
    if (!lyr.visible || lyr.type === 'group' || lyr.type === 'adjustment') continue;
    const dxfLayerName = sanitizeDxfText(lyr.name || 'LAYER_0').replace(/\s+/g, '_').slice(0, 31) || 'LAYER_0';

    if (lyr.type === 'shape') {
      const lx = (lyr.x ?? 0.2) * w;
      const ly = (lyr.y ?? 0.2) * h;
      const lw = (lyr.width ?? 0.25) * w;
      const lh = (lyr.height ?? 0.2) * h;

      if (lyr.shapeKind === 'line') {
        lines.push(
          '0',
          'LINE',
          '8',
          dxfLayerName,
          '10',
          lx.toFixed(3),
          '20',
          (h - ly).toFixed(3),
          '30',
          '0.0',
          '11',
          (lx + lw).toFixed(3),
          '21',
          (h - (ly + lh)).toFixed(3),
          '31',
          '0.0'
        );
      } else if (lyr.shapeKind === 'circle') {
        const cx = lx + lw / 2;
        const cy = h - (ly + lh / 2);
        const radius = Math.max(1, Math.min(Math.abs(lw), Math.abs(lh)) / 2);
        lines.push(
          '0',
          'CIRCLE',
          '8',
          dxfLayerName,
          '10',
          cx.toFixed(3),
          '20',
          cy.toFixed(3),
          '30',
          '0.0',
          '40',
          radius.toFixed(3)
        );
      } else if (lyr.shapeKind === 'triangle') {
        const yTop = h - ly;
        const yBot = h - (ly + lh);
        lines.push(
          '0',
          'LWPOLYLINE',
          '8',
          dxfLayerName,
          '90',
          '3',
          '70',
          '1',
          '10',
          (lx + lw / 2).toFixed(3),
          '20',
          yTop.toFixed(3),
          '10',
          (lx + lw).toFixed(3),
          '20',
          yBot.toFixed(3),
          '10',
          lx.toFixed(3),
          '20',
          yBot.toFixed(3)
        );
      } else if (lyr.shapeKind === 'polygon') {
        const cx = lx + lw / 2;
        const cy = h - (ly + lh / 2);
        const rx = lw / 2;
        const ry = lh / 2;
        lines.push('0', 'LWPOLYLINE', '8', dxfLayerName, '90', '6', '70', '1');
        for (let k = 0; k < 6; k++) {
          const ang = (Math.PI / 3) * k - Math.PI / 2;
          lines.push(
            '10',
            (cx + Math.cos(ang) * rx).toFixed(3),
            '20',
            (cy - Math.sin(ang) * ry).toFixed(3)
          );
        }
      } else {
        const yTop = h - ly;
        const yBot = h - (ly + lh);
        lines.push(
          '0',
          'LWPOLYLINE',
          '8',
          dxfLayerName,
          '90',
          '4',
          '70',
          '1',
          '10',
          lx.toFixed(3),
          '20',
          yTop.toFixed(3),
          '10',
          (lx + lw).toFixed(3),
          '20',
          yTop.toFixed(3),
          '10',
          (lx + lw).toFixed(3),
          '20',
          yBot.toFixed(3),
          '10',
          lx.toFixed(3),
          '20',
          yBot.toFixed(3)
        );
      }
    } else if (lyr.type === 'text' && lyr.textContent) {
      const tx = (lyr.x ?? 0.5) * w;
      const ty = h - (lyr.y ?? 0.5) * h;
      lines.push(
        '0',
        'TEXT',
        '8',
        dxfLayerName,
        '10',
        tx.toFixed(3),
        '20',
        ty.toFixed(3),
        '30',
        '0.0',
        '40',
        String(Math.max(8, lyr.fontSize ?? 36)),
        '1',
        sanitizeDxfText(lyr.textContent)
      );
    }
  }

  for (const vp of doc.savedPaths ?? []) {
    if (vp.points.length < 2) continue;
    lines.push(
      '0',
      'LWPOLYLINE',
      '8',
      sanitizeDxfText(vp.name || 'VECTOR_PATH').replace(/\s+/g, '_').slice(0, 31) || 'VECTOR_PATH',
      '90',
      String(vp.points.length),
      '70',
      vp.closed ? '1' : '0'
    );
    for (const pt of vp.points) {
      lines.push('10', (pt.x * w).toFixed(3), '20', (h - pt.y * h).toFixed(3));
    }
  }

  lines.push('0', 'ENDSEC', '0', 'EOF');
  return lines.join('\n');
}

interface ParsedDxfLine {
  kind: 'line';
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  layer: string;
}

interface ParsedDxfCircle {
  kind: 'circle';
  cx: number;
  cy: number;
  r: number;
  layer: string;
}

interface ParsedDxfPoly {
  kind: 'poly';
  pts: Array<{ x: number; y: number }>;
  closed: boolean;
  layer: string;
}

interface ParsedDxfText {
  kind: 'text';
  x: number;
  y: number;
  height: number;
  text: string;
  layer: string;
}

type ParsedDxfEntity = ParsedDxfLine | ParsedDxfCircle | ParsedDxfPoly | ParsedDxfText;

/**
 * Parses AutoCAD ASCII DXF ENTITIES section (LINE, LWPOLYLINE, CIRCLE, ARC, TEXT/MTEXT)
 * into editable Studio Shape/Text Layers, saved VectorPathItems, and an SVG backdrop preview.
 */
export function parseDxfEntities(
  dxfText: string,
  fileName: string
): {
  width: number;
  height: number;
  originalDataUrl: string;
  layers: LayerItem[];
  savedPaths: VectorPathItem[];
} {
  const rawLines = dxfText.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
  const pairs: Array<{ code: number; value: string }> = [];
  for (let i = 0; i + 1 < rawLines.length; i += 2) {
    const code = parseInt(rawLines[i].trim(), 10);
    if (Number.isNaN(code)) continue;
    pairs.push({ code, value: rawLines[i + 1].trim() });
  }

  let inEntities = false;
  const entities: ParsedDxfEntity[] = [];

  let i = 0;
  while (i < pairs.length) {
    const { code, value } = pairs[i];
    if (code === 2 && value.toUpperCase() === 'ENTITIES') {
      inEntities = true;
      i++;
      continue;
    }
    if (!inEntities) {
      i++;
      continue;
    }
    if (code === 0 && value.toUpperCase() === 'ENDSEC') {
      break;
    }
    if (code === 0) {
      const entityType = value.toUpperCase();
      i++;
      const props: Array<{ code: number; value: string }> = [];
      while (i < pairs.length && pairs[i].code !== 0) {
        props.push(pairs[i]);
        i++;
      }

      const getNum = (c: number, fallback = 0) => {
        const hit = props.find((p) => p.code === c);
        const n = hit ? parseFloat(hit.value) : NaN;
        return Number.isFinite(n) ? n : fallback;
      };
      const getStr = (c: number, fallback = '') => props.find((p) => p.code === c)?.value ?? fallback;
      const layer = getStr(8, 'DXF');

      if (entityType === 'LINE') {
        entities.push({
          kind: 'line',
          x1: getNum(10),
          y1: getNum(20),
          x2: getNum(11),
          y2: getNum(21),
          layer,
        });
      } else if (entityType === 'CIRCLE') {
        const r = Math.max(0.001, Math.abs(getNum(40, 10)));
        entities.push({
          kind: 'circle',
          cx: getNum(10),
          cy: getNum(20),
          r,
          layer,
        });
      } else if (entityType === 'ARC') {
        const cx = getNum(10);
        const cy = getNum(20);
        const r = Math.max(0.001, Math.abs(getNum(40, 10)));
        const a1 = (getNum(50, 0) * Math.PI) / 180;
        let a2 = (getNum(51, 180) * Math.PI) / 180;
        if (a2 <= a1) a2 += Math.PI * 2;
        const pts: Array<{ x: number; y: number }> = [];
        const steps = 16;
        for (let k = 0; k <= steps; k++) {
          const ang = a1 + ((a2 - a1) * k) / steps;
          pts.push({ x: cx + Math.cos(ang) * r, y: cy + Math.sin(ang) * r });
        }
        entities.push({ kind: 'poly', pts, closed: false, layer });
      } else if (entityType === 'LWPOLYLINE') {
        const pts: Array<{ x: number; y: number }> = [];
        let curX: number | null = null;
        for (const p of props) {
          if (p.code === 10) curX = parseFloat(p.value);
          else if (p.code === 20 && curX !== null) {
            const curY = parseFloat(p.value);
            if (Number.isFinite(curX) && Number.isFinite(curY)) {
              pts.push({ x: curX, y: curY });
            }
            curX = null;
          }
        }
        if (pts.length >= 2) {
          const flags = Math.round(getNum(70, 0));
          entities.push({ kind: 'poly', pts, closed: (flags & 1) === 1, layer });
        }
      } else if (entityType === 'TEXT' || entityType === 'MTEXT') {
        const txt = getStr(1).replace(/\\[A-Za-z][^;]*;/g, '').trim();
        if (txt) {
          entities.push({
            kind: 'text',
            x: getNum(10),
            y: getNum(20),
            height: Math.max(4, getNum(40, 24)),
            text: txt,
            layer,
          });
        }
      }
      continue;
    }
    i++;
  }

  // Compute entity bounding box
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  const expand = (x: number, y: number) => {
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
  };

  for (const ent of entities) {
    if (ent.kind === 'line') {
      expand(ent.x1, ent.y1);
      expand(ent.x2, ent.y2);
    } else if (ent.kind === 'circle') {
      expand(ent.cx - ent.r, ent.cy - ent.r);
      expand(ent.cx + ent.r, ent.cy + ent.r);
    } else if (ent.kind === 'poly') {
      for (const p of ent.pts) expand(p.x, p.y);
    } else if (ent.kind === 'text') {
      expand(ent.x, ent.y);
      expand(ent.x + ent.text.length * ent.height * 0.6, ent.y + ent.height);
    }
  }

  if (!Number.isFinite(minX) || !Number.isFinite(maxX)) {
    minX = 0;
    minY = 0;
    maxX = 1200;
    maxY = 800;
  }

  const rawSpanX = Math.max(1e-3, maxX - minX);
  const rawSpanY = Math.max(1e-3, maxY - minY);
  const padX = rawSpanX * 0.08;
  const padY = rawSpanY * 0.08;
  const bx0 = minX - padX;
  const by0 = minY - padY;
  const spanX = rawSpanX + padX * 2;
  const spanY = rawSpanY + padY * 2;

  const aspect = Math.max(0.25, Math.min(4, spanX / spanY));
  const width = aspect >= 1 ? 1600 : Math.max(400, Math.round(1600 * aspect));
  const height = aspect >= 1 ? Math.max(400, Math.round(1600 / aspect)) : 1600;

  // Map CAD (X right, Y up) -> Normalized Studio Canvas (X right, Y down)
  const normX = (x: number) => Math.max(0, Math.min(1, (x - bx0) / spanX));
  const normY = (y: number) => Math.max(0, Math.min(1, 1 - (y - by0) / spanY));

  const layers: LayerItem[] = [
    {
      id: `dxf-bg-${Date.now()}`,
      name: `${fileName} CAD Base`,
      type: 'image',
      visible: true,
      locked: false,
      opacity: 100,
      blendMode: 'source-over',
    },
  ];
  const savedPaths: VectorPathItem[] = [];
  const svgShapes: string[] = [];

  entities.slice(0, 60).forEach((ent, idx) => {
    if (ent.kind === 'line') {
      const x1 = normX(ent.x1);
      const y1 = normY(ent.y1);
      const x2 = normX(ent.x2);
      const y2 = normY(ent.y2);
      svgShapes.push(
        `<line x1="${(x1 * width).toFixed(1)}" y1="${(y1 * height).toFixed(1)}" x2="${(x2 * width).toFixed(1)}" y2="${(y2 * height).toFixed(1)}" stroke="#38bdf8" stroke-width="2" />`
      );
      if (idx < 28) {
        layers.unshift({
          id: `dxf-line-${Date.now()}-${idx}`,
          name: `${ent.layer} Line ${idx + 1}`,
          type: 'shape',
          visible: true,
          locked: false,
          opacity: 100,
          blendMode: 'source-over',
          shapeKind: 'line',
          x: x1,
          y: y1,
          width: x2 - x1,
          height: y2 - y1,
          fillColor: '#38bdf8',
          strokeColor: '#38bdf8',
          strokeWidth: 2,
        });
      }
    } else if (ent.kind === 'circle') {
      const cx = normX(ent.cx);
      const cy = normY(ent.cy);
      const rx = ent.r / spanX;
      const ry = ent.r / spanY;
      svgShapes.push(
        `<ellipse cx="${(cx * width).toFixed(1)}" cy="${(cy * height).toFixed(1)}" rx="${(rx * width).toFixed(1)}" ry="${(ry * height).toFixed(1)}" fill="none" stroke="#f59e0b" stroke-width="2" />`
      );
      if (idx < 28) {
        layers.unshift({
          id: `dxf-circle-${Date.now()}-${idx}`,
          name: `${ent.layer} Circle ${idx + 1}`,
          type: 'shape',
          visible: true,
          locked: false,
          opacity: 100,
          blendMode: 'source-over',
          shapeKind: 'circle',
          x: Math.max(0, cx - rx),
          y: Math.max(0, cy - ry),
          width: rx * 2,
          height: ry * 2,
          fillColor: 'rgba(245,158,11,0.08)',
          strokeColor: '#f59e0b',
          strokeWidth: 2,
        });
      }
    } else if (ent.kind === 'poly') {
      const pts = ent.pts.map((p) => ({ x: normX(p.x), y: normY(p.y) }));
      const cmds = pts.map((p, k) => `${k === 0 ? 'M' : 'L'} ${(p.x * width).toFixed(1)} ${(p.y * height).toFixed(1)}`);
      if (ent.closed) cmds.push('Z');
      svgShapes.push(`<path d="${cmds.join(' ')}" fill="none" stroke="#34d399" stroke-width="2" />`);
      savedPaths.push({
        id: `dxf-path-${Date.now()}-${idx}`,
        name: `${ent.layer} Poly ${idx + 1}`,
        closed: ent.closed,
        points: pts,
        createdAt: Date.now(),
      });
      // If 4-vertex closed axis-aligned rectangle (like artboard frame), expose editable rect layer too
      if (ent.closed && pts.length === 4 && idx < 24) {
        const xs = pts.map((p) => p.x);
        const ys = pts.map((p) => p.y);
        const rx0 = Math.min(...xs);
        const ry0 = Math.min(...ys);
        const rw = Math.max(...xs) - rx0;
        const rh = Math.max(...ys) - ry0;
        if (rw > 0.02 && rh > 0.02 && !(rw > 0.85 && rh > 0.85 && rx0 < 0.1 && ry0 < 0.1)) {
          layers.unshift({
            id: `dxf-rect-${Date.now()}-${idx}`,
            name: `${ent.layer} Rect ${idx + 1}`,
            type: 'shape',
            visible: true,
            locked: false,
            opacity: 100,
            blendMode: 'source-over',
            shapeKind: 'rectangle',
            x: rx0,
            y: ry0,
            width: rw,
            height: rh,
            fillColor: 'rgba(52,211,153,0.08)',
            strokeColor: '#34d399',
            strokeWidth: 2,
          });
        }
      }
    } else if (ent.kind === 'text') {
      const tx = normX(ent.x);
      const ty = normY(ent.y);
      const fontSize = Math.max(14, Math.min(96, Math.round((ent.height / spanY) * height)));
      svgShapes.push(
        `<text x="${(tx * width).toFixed(1)}" y="${(ty * height).toFixed(1)}" fill="#f4f4f5" font-size="${fontSize}" font-family="monospace">${escapeXml(ent.text)}</text>`
      );
      if (idx < 28) {
        layers.unshift({
          id: `dxf-text-${Date.now()}-${idx}`,
          name: `Text: ${ent.text.slice(0, 18)}`,
          type: 'text',
          visible: true,
          locked: false,
          opacity: 100,
          blendMode: 'source-over',
          textContent: ent.text,
          x: tx,
          y: ty,
          fontSize,
          fontFamily: 'JetBrains Mono',
          textColor: '#f4f4f5',
          textAlign: 'left',
        });
      }
    }
  });

  const svg = [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">`,
    `  <rect width="${width}" height="${height}" fill="#111216" />`,
    ...svgShapes.map((s) => `  ${s}`),
    `</svg>`,
  ].join('\n');

  const dataUrl = `data:image/svg+xml;base64,${uint8ToBase64(new TextEncoder().encode(svg))}`;
  return { width, height, originalDataUrl: dataUrl, layers, savedPaths };
}
