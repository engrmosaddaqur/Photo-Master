import React, { useRef, useState } from 'react';
import { BezierAnchor, ToolId } from '../../types/editor';
import {
  bezierAnchorsToSvgPathD,
  deleteVertexAt,
  findClosestSegmentForInsert,
  hitTestVertexOrHandle,
  insertVertexAtSegment,
  moveVertexOrHandle,
  toggleVertexCusp,
} from '../../services/vertexGeometry';
import { snapPointToGrid } from '../../services/smartGuides';

interface VertexPathEditorProps {
  vertices: BezierAnchor[];
  closed: boolean;
  docWidth: number;
  docHeight: number;
  activeTool: ToolId;
  selectedVertexIndex: number | null;
  onSelectVertex: (idx: number | null) => void;
  onChangeVertices: (next: BezierAnchor[], commitHistory?: boolean) => void;
  onDone?: () => void;
  onResetShape?: () => void;
  label?: string;
}

export const VertexPathEditor: React.FC<VertexPathEditorProps> = ({
  vertices,
  closed,
  docWidth,
  docHeight,
  activeTool,
  selectedVertexIndex,
  onSelectVertex,
  onChangeVertices,
  onDone,
  onResetShape,
  label = 'Vertex Edit Mode',
}) => {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [dragTarget, setDragTarget] = useState<{
    index: number;
    kind: 'vertex' | 'in' | 'out';
  } | null>(null);
  const [hoverEdgePt, setHoverEdgePt] = useState<{
    segIndex: number;
    t: number;
    x: number;
    y: number;
  } | null>(null);
  const [gridSnapEnabled, setGridSnapEnabled] = useState(false);

  if (vertices.length === 0) return null;

  const w = Math.max(100, docWidth);
  const h = Math.max(100, docHeight);
  const pathD = bezierAnchorsToSvgPathD(vertices, closed, w, h);

  const toNorm = (clientX: number, clientY: number) => {
    const el = svgRef.current;
    if (!el) return { x: 0.5, y: 0.5 };
    const r = el.getBoundingClientRect();
    return {
      x: (clientX - r.left) / Math.max(1, r.width),
      y: (clientY - r.top) / Math.max(1, r.height),
    };
  };

  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (e.button !== 0) return;
    const { x, y } = toNorm(e.clientX, e.clientY);
    const hit = hitTestVertexOrHandle(vertices, x, y, 0.022);

    if (hit) {
      e.stopPropagation();
      if (activeTool === 'delete-anchor' || (e.altKey && hit.kind === 'vertex')) {
        const next = deleteVertexAt(vertices, hit.index, closed);
        if (next !== vertices) {
          onChangeVertices(next, true);
          onSelectVertex(Math.max(0, Math.min(hit.index, next.length - 1)));
        }
        return;
      }
      if (activeTool === 'convert-point' && hit.kind === 'vertex') {
        const next = toggleVertexCusp(vertices, hit.index);
        onChangeVertices(next, true);
        onSelectVertex(hit.index);
        return;
      }
      onSelectVertex(hit.index);
      setDragTarget({ index: hit.index, kind: hit.kind });
      e.currentTarget.setPointerCapture(e.pointerId);
      return;
    }

    // Check segment hit to insert a new Bezier vertex (De Casteljau split)
    const segHit = findClosestSegmentForInsert(vertices, closed, x, y, 0.025);
    if (
      segHit &&
      (activeTool === 'add-anchor' ||
        activeTool === 'pen' ||
        activeTool === 'direct-select' ||
        e.shiftKey)
    ) {
      e.stopPropagation();
      const { vertices: next, insertedIndex } = insertVertexAtSegment(
        vertices,
        segHit.segIndex,
        segHit.t,
        closed
      );
      onChangeVertices(next, true);
      onSelectVertex(insertedIndex);
      setDragTarget({ index: insertedIndex, kind: 'vertex' });
      e.currentTarget.setPointerCapture(e.pointerId);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const { x, y } = toNorm(e.clientX, e.clientY);
    if (dragTarget) {
      e.stopPropagation();
      const snapped = gridSnapEnabled ? snapPointToGrid(x, y, 0.05) : { x, y };
      const next = moveVertexOrHandle(
        vertices,
        dragTarget.index,
        dragTarget.kind,
        snapped.x,
        snapped.y,
        {
          altBreakSymmetry: e.altKey,
          shiftSnap45: e.shiftKey,
        }
      );
      onChangeVertices(next, false);
      return;
    }

    const hit = hitTestVertexOrHandle(vertices, x, y, 0.022);
    if (hit) {
      setHoverEdgePt(null);
      return;
    }
    const segHit = findClosestSegmentForInsert(vertices, closed, x, y, 0.022);
    if (segHit) {
      setHoverEdgePt({ segIndex: segHit.segIndex, t: segHit.t, x: x * w, y: y * h });
    } else {
      setHoverEdgePt(null);
    }
  };

  const handlePointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!dragTarget) return;
    e.stopPropagation();
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    onChangeVertices(vertices, true);
    setDragTarget(null);
  };

  const selectedPt =
    selectedVertexIndex !== null && selectedVertexIndex >= 0 && selectedVertexIndex < vertices.length
      ? vertices[selectedVertexIndex]
      : null;

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (selectedVertexIndex === null || !vertices[selectedVertexIndex]) return;
    const step = (e.shiftKey ? 10 : 1) / Math.max(100, Math.min(w, h));
    let dx = 0;
    let dy = 0;
    if (e.key === 'ArrowLeft') dx = -step;
    else if (e.key === 'ArrowRight') dx = step;
    else if (e.key === 'ArrowUp') dy = -step;
    else if (e.key === 'ArrowDown') dy = step;
    else if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault();
      e.stopPropagation();
      const next = deleteVertexAt(vertices, selectedVertexIndex, closed);
      if (next !== vertices) {
        onChangeVertices(next, true);
        onSelectVertex(Math.max(0, Math.min(selectedVertexIndex, next.length - 1)));
      }
      return;
    } else return;
    e.preventDefault();
    e.stopPropagation();
    const cur = vertices[selectedVertexIndex];
    const nx = Math.max(0, Math.min(1, cur.x + dx));
    const ny = Math.max(0, Math.min(1, cur.y + dy));
    onChangeVertices(moveVertexOrHandle(vertices, selectedVertexIndex, 'vertex', nx, ny), true);
  };

  const handleFlattenToPolygon = () => {
    const flat = vertices.map((v) => ({
      x: v.x,
      y: v.y,
      cusp: true,
    }));
    onChangeVertices(flat, true);
  };

  return (
    <div
      data-testid="vertex-path-editor-overlay"
      role="region"
      aria-label="Interactive Bezier Vertex Path Editor"
      tabIndex={0}
      onKeyDown={handleKeyDown}
      className="absolute inset-0 z-25 pointer-events-none select-none focus:outline-none"
    >
      <svg
        ref={svgRef}
        viewBox={`0 0 ${w} ${h}`}
        preserveAspectRatio="none"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        className="w-full h-full pointer-events-auto cursor-crosshair"
      >
        {/* Editable Vector Outline */}
        <path
          d={pathD}
          fill="none"
          stroke="#38bdf8"
          strokeWidth={Math.max(1.5, Math.min(w, h) * 0.0028)}
          strokeLinejoin="round"
        />

        {/* Hover preview point on curve edge for inserting a vertex */}
        {hoverEdgePt && (
          <circle
            cx={hoverEdgePt.x}
            cy={hoverEdgePt.y}
            r={Math.max(4, Math.min(w, h) * 0.006)}
            fill="#fbbf24"
            stroke="#09090b"
            strokeWidth={1.5}
          />
        )}

        {/* Control Handles & Vertex Nodes */}
        {vertices.map((pt, idx) => {
          const px = pt.x * w;
          const py = pt.y * h;
          const isSelected = idx === selectedVertexIndex;
          const nodeR = Math.max(4.5, Math.min(w, h) * 0.0065);
          const handleR = Math.max(3.5, Math.min(w, h) * 0.005);
          return (
            <g key={idx}>
              {pt.inX !== undefined && pt.inY !== undefined && (
                <>
                  <line
                    x1={px}
                    y1={py}
                    x2={pt.inX * w}
                    y2={pt.inY * h}
                    stroke="#f59e0b"
                    strokeWidth={Math.max(1, Math.min(w, h) * 0.0018)}
                    strokeDasharray="3 2"
                  />
                  <circle
                    cx={pt.inX * w}
                    cy={pt.inY * h}
                    r={handleR}
                    fill="#fbbf24"
                    stroke="#09090b"
                    strokeWidth={1.2}
                  />
                </>
              )}
              {pt.outX !== undefined && pt.outY !== undefined && (
                <>
                  <line
                    x1={px}
                    y1={py}
                    x2={pt.outX * w}
                    y2={pt.outY * h}
                    stroke="#f59e0b"
                    strokeWidth={Math.max(1, Math.min(w, h) * 0.0018)}
                    strokeDasharray="3 2"
                  />
                  <circle
                    cx={pt.outX * w}
                    cy={pt.outY * h}
                    r={handleR}
                    fill="#fbbf24"
                    stroke="#09090b"
                    strokeWidth={1.2}
                  />
                </>
              )}
              {pt.cusp ? (
                <rect
                  x={px - nodeR}
                  y={py - nodeR}
                  width={nodeR * 2}
                  height={nodeR * 2}
                  fill={isSelected ? '#f59e0b' : '#ffffff'}
                  stroke="#0284c7"
                  strokeWidth={Math.max(1.5, Math.min(w, h) * 0.0022)}
                  onDoubleClick={(ev) => {
                    ev.stopPropagation();
                    onChangeVertices(toggleVertexCusp(vertices, idx), true);
                    onSelectVertex(idx);
                  }}
                />
              ) : (
                <circle
                  cx={px}
                  cy={py}
                  r={nodeR}
                  fill={isSelected ? '#f59e0b' : '#ffffff'}
                  stroke="#0284c7"
                  strokeWidth={Math.max(1.5, Math.min(w, h) * 0.0022)}
                  onDoubleClick={(ev) => {
                    ev.stopPropagation();
                    onChangeVertices(toggleVertexCusp(vertices, idx), true);
                    onSelectVertex(idx);
                  }}
                />
              )}
            </g>
          );
        })}
      </svg>

      {/* Compact On-Canvas Vertex Inspector Bar */}
      <div
        onPointerDown={(e) => e.stopPropagation()}
        className="pointer-events-auto absolute top-3 left-1/2 -translate-x-1/2 flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-zinc-950/90 border border-sky-500/40 text-[10px] text-zinc-100 shadow-lg backdrop-blur-md"
      >
        <span className="font-semibold text-sky-400">{label}</span>
        <span className="text-zinc-500">({vertices.length} pts)</span>
        {dragTarget && vertices[dragTarget.index] && (() => {
          const v = vertices[dragTarget.index];
          const px =
            dragTarget.kind === 'in' && v.inX !== undefined
              ? v.inX * w
              : dragTarget.kind === 'out' && v.outX !== undefined
                ? v.outX * w
                : v.x * w;
          const py =
            dragTarget.kind === 'in' && v.inY !== undefined
              ? v.inY * h
              : dragTarget.kind === 'out' && v.outY !== undefined
                ? v.outY * h
                : v.y * h;
          return (
            <span
              data-testid="vertex-live-coords"
              className="font-mono tabular-nums px-1.5 py-0.5 rounded bg-sky-500/20 text-sky-300 border border-sky-400/30"
            >
              {dragTarget.kind === 'vertex' ? `P${dragTarget.index + 1}` : dragTarget.kind} · X {Math.round(px)} Y {Math.round(py)}
            </span>
          );
        })()}
        <button
          type="button"
          onClick={() => {
            const targetSeg = Math.max(0, selectedVertexIndex ?? 0);
            const { vertices: next, insertedIndex } = insertVertexAtSegment(
              vertices,
              targetSeg,
              0.5,
              closed
            );
            onChangeVertices(next, true);
            onSelectVertex(insertedIndex);
          }}
          className="px-1.5 py-0.5 rounded bg-zinc-800 hover:bg-zinc-700 text-zinc-200"
          title="Split segment & add vertex"
        >
          + Vertex
        </button>
        {selectedPt && (
          <>
            <button
              type="button"
              onClick={() => {
                if (selectedVertexIndex === null) return;
                onChangeVertices(toggleVertexCusp(vertices, selectedVertexIndex), true);
              }}
              className="px-1.5 py-0.5 rounded bg-zinc-800 hover:bg-sky-500/30 text-sky-300"
              title="Toggle Smooth Bezier vs Sharp Corner"
            >
              {selectedPt.cusp ? 'Make Smooth' : 'Make Corner'}
            </button>
            <button
              type="button"
              disabled={vertices.length <= (closed ? 3 : 2)}
              onClick={() => {
                if (selectedVertexIndex === null) return;
                const next = deleteVertexAt(vertices, selectedVertexIndex, closed);
                onChangeVertices(next, true);
                onSelectVertex(Math.max(0, Math.min(selectedVertexIndex, next.length - 1)));
              }}
              className="px-1.5 py-0.5 rounded bg-zinc-800 hover:bg-rose-500/30 text-rose-300 disabled:opacity-40"
              title="Delete selected vertex"
            >
              Delete Pt
            </button>
          </>
        )}
        <button
          type="button"
          aria-pressed={gridSnapEnabled}
          onClick={() => setGridSnapEnabled((prev) => !prev)}
          className={`px-1.5 py-0.5 rounded ${
            gridSnapEnabled
              ? 'bg-emerald-500/30 text-emerald-300 border border-emerald-500/40'
              : 'bg-zinc-800 hover:bg-zinc-700 text-zinc-300'
          }`}
          title="Snap dragged vertices to 5% document grid"
        >
          Grid Snap
        </button>
        <button
          type="button"
          onClick={handleFlattenToPolygon}
          className="px-1.5 py-0.5 rounded bg-zinc-800 hover:bg-sky-500/30 text-sky-200"
          title="Convert all Bezier curves into crisp straight polygon corners"
        >
          Flatten
        </button>
        {onResetShape && (
          <button
            type="button"
            onClick={onResetShape}
            className="px-1.5 py-0.5 rounded bg-zinc-800 hover:bg-zinc-700 text-zinc-300"
          >
            Reset
          </button>
        )}
        {onDone && (
          <button
            type="button"
            onClick={onDone}
            className="px-2 py-0.5 rounded bg-sky-500 hover:bg-sky-400 text-zinc-950 font-semibold"
          >
            Done
          </button>
        )}
      </div>
    </div>
  );
};
