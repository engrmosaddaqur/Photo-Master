import React, { useEffect, useState } from 'react';
import {
  Crosshair,
  Ruler,
  StickyNote,
  Trash2,
  Sliders,
  FlipHorizontal2,
  Sparkles,
  Check,
  FileDown,
  ShieldCheck,
  AlertTriangle,
  Copy,
} from 'lucide-react';
import { useEditor } from '../state/EditorContext';
import { translate } from '../i18n/translations';
import { downloadProofingReport } from '../services/proofingReport';
import { auditDocumentMetadata } from '../services/metadataAudit';
import { DocumentUnit, PressureCurveMode } from '../types/editor';
import { formatRulerCoord } from '../services/rulerEngine';

interface RulerMetrics {
  x0?: number;
  y0?: number;
  x1?: number;
  y1?: number;
  dx: number;
  dy: number;
  distance: number;
  angle: number;
  unit?: DocumentUnit;
  dpi?: number;
}

interface SyncedNotePin {
  id: string;
  x: number;
  y: number;
  text: string;
}

function rgbToCmyk(r: number, g: number, b: number): [number, number, number, number] {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const k = 1 - Math.max(rn, gn, bn);
  if (k >= 0.999) return [0, 0, 0, 100];
  const c = ((1 - rn - k) / (1 - k)) * 100;
  const m = ((1 - gn - k) / (1 - k)) * 100;
  const y = ((1 - bn - k) / (1 - k)) * 100;
  return [Math.round(c), Math.round(m), Math.round(y), Math.round(k * 100)];
}

/**
 * Photoshop CC Info Panel — displays live cursor X/Y, document metrics,
 * Color Sampler probes (#1..#10 RGB/CMYK/HEX), and Ruler distance/angle.
 */
export const InfoPanel: React.FC = React.memo(() => {
  const { activeDoc, colorSamplerProbes, sampledColor, brushColor, showToast, language } = useEditor();
  const [cursor, setCursor] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [ruler, setRuler] = useState<RulerMetrics | null>(null);
  const [copiedAudit, setCopiedAudit] = useState(false);

  useEffect(() => {
    const onCursor = (ev: Event) => {
      const detail = (ev as CustomEvent<{ x: number; y: number }>).detail;
      if (detail) setCursor(detail);
    };
    const onRuler = (ev: Event) => {
      const detail = (ev as CustomEvent<RulerMetrics | null>).detail;
      setRuler(detail ?? null);
    };
    window.addEventListener('photomaster-cursor-sync', onCursor);
    window.addEventListener('photomaster-ruler-sync', onRuler);
    return () => {
      window.removeEventListener('photomaster-cursor-sync', onCursor);
      window.removeEventListener('photomaster-ruler-sync', onRuler);
    };
  }, []);

  const activeHex = sampledColor || brushColor || '#000000';
  const cleanHex = activeHex.replace('#', '');
  const ar = parseInt(cleanHex.slice(0, 2), 16) || 0;
  const ag = parseInt(cleanHex.slice(2, 4), 16) || 0;
  const ab = parseInt(cleanHex.slice(4, 6), 16) || 0;
  const [ac, am, ay, ak] = rgbToCmyk(ar, ag, ab);
  const metaAudit = auditDocumentMetadata(activeDoc);

  const handleCopyAudit = async () => {
    try {
      await navigator.clipboard?.writeText(metaAudit.summaryText);
      setCopiedAudit(true);
      showToast('Copied metadata audit summary');
      window.setTimeout(() => setCopiedAudit(false), 1800);
    } catch {
      showToast('Clipboard unavailable');
    }
  };

  return (
    <div className="ps-panel h-full overflow-y-auto p-2.5 space-y-2.5 text-[11px] select-none">
      {/* Live Color Readout */}
      <div className="grid grid-cols-2 gap-2 pb-2 border-b border-zinc-200 dark:border-[#34343a]">
        <div className="space-y-0.5 font-mono-nums">
          <div className="flex items-center gap-1.5 mb-1">
            <span
              className="w-3.5 h-3.5 rounded-xs border border-zinc-400/70 shrink-0"
              style={{ backgroundColor: activeHex }}
            />
            <span className="text-[10px] font-semibold uppercase tracking-wide text-zinc-500">
              Color
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-zinc-500">R:</span>
            <span>{ar}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-zinc-500">G:</span>
            <span>{ag}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-zinc-500">B:</span>
            <span>{ab}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-zinc-500">HEX:</span>
            <span className="uppercase">{activeHex}</span>
          </div>
        </div>
        <div className="space-y-0.5 font-mono-nums border-l border-zinc-200 dark:border-[#34343a] pl-2">
          <div className="text-[10px] font-semibold uppercase tracking-wide text-zinc-500 mb-1">
            CMYK
          </div>
          <div className="flex justify-between">
            <span className="text-zinc-500">C:</span>
            <span>{ac}%</span>
          </div>
          <div className="flex justify-between">
            <span className="text-zinc-500">M:</span>
            <span>{am}%</span>
          </div>
          <div className="flex justify-between">
            <span className="text-zinc-500">Y:</span>
            <span>{ay}%</span>
          </div>
          <div className="flex justify-between">
            <span className="text-zinc-500">K:</span>
            <span>{ak}%</span>
          </div>
        </div>
      </div>

      {/* Cursor & Document Size */}
      <div className="grid grid-cols-2 gap-2 pb-2 border-b border-zinc-200 dark:border-[#34343a] font-mono-nums">
        <div className="space-y-0.5">
          <div className="flex justify-between">
            <span className="text-zinc-500">X:</span>
            <span>{cursor.x} px</span>
          </div>
          <div className="flex justify-between">
            <span className="text-zinc-500">Y:</span>
            <span>{cursor.y} px</span>
          </div>
        </div>
        <div className="space-y-0.5 border-l border-zinc-200 dark:border-[#34343a] pl-2">
          <div className="flex justify-between">
            <span className="text-zinc-500">W:</span>
            <span>{activeDoc?.width ?? 0} px</span>
          </div>
          <div className="flex justify-between">
            <span className="text-zinc-500">H:</span>
            <span>{activeDoc?.height ?? 0} px</span>
          </div>
        </div>
      </div>

      {/* Ruler Measurement */}
      <div className="space-y-1 pb-2 border-b border-zinc-200 dark:border-[#34343a]">
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-zinc-500">
            <Ruler className="w-3 h-3" />
            {translate(language, 'panel.ruler')}
          </span>
          {ruler && (
            <button
              type="button"
              onClick={() => window.dispatchEvent(new CustomEvent('photomaster-clear-ruler'))}
              className="text-[10px] text-zinc-500 hover:text-rose-400"
            >
              Clear
            </button>
          )}
        </div>
        {ruler ? (
          <div className="grid grid-cols-2 gap-x-2 gap-y-0.5 font-mono-nums text-[10px]">
            {ruler.x0 !== undefined && ruler.y0 !== undefined && (
              <>
                <div className="flex justify-between">
                  <span className="text-zinc-500">X:</span>
                  <span>
                    {formatRulerCoord(
                      ruler.x0,
                      activeDoc?.displayUnit ?? ruler.unit ?? 'px',
                      activeDoc?.dpi ?? ruler.dpi ?? 300
                    )}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-zinc-500">Y:</span>
                  <span>
                    {formatRulerCoord(
                      ruler.y0,
                      activeDoc?.displayUnit ?? ruler.unit ?? 'px',
                      activeDoc?.dpi ?? ruler.dpi ?? 300
                    )}
                  </span>
                </div>
              </>
            )}
            <div className="flex justify-between">
              <span className="text-zinc-500">D1:</span>
              <span>
                {formatRulerCoord(
                  ruler.distance,
                  activeDoc?.displayUnit ?? ruler.unit ?? 'px',
                  activeDoc?.dpi ?? ruler.dpi ?? 300
                )}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-zinc-500">A:</span>
              <span>{ruler.angle.toFixed(1)}°</span>
            </div>
            <div className="flex justify-between">
              <span className="text-zinc-500">ΔW:</span>
              <span>
                {formatRulerCoord(
                  ruler.dx,
                  activeDoc?.displayUnit ?? ruler.unit ?? 'px',
                  activeDoc?.dpi ?? ruler.dpi ?? 300
                )}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-zinc-500">ΔH:</span>
              <span>
                {formatRulerCoord(
                  ruler.dy,
                  activeDoc?.displayUnit ?? ruler.unit ?? 'px',
                  activeDoc?.dpi ?? ruler.dpi ?? 300
                )}
              </span>
            </div>
          </div>
        ) : (
          <div className="text-[10px] text-zinc-500">
            Drag with the Ruler Tool (I) to measure distance and angle. Hold Shift to snap 45°.
          </div>
        )}
      </div>

      {/* Color Sampler Probes */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-zinc-500">
            <Crosshair className="w-3 h-3" />
            {translate(language, 'panel.colorSamplers')} ({colorSamplerProbes.length})
          </span>
          {colorSamplerProbes.length > 0 && (
            <button
              type="button"
              onClick={() => window.dispatchEvent(new CustomEvent('photomaster-clear-samplers'))}
              className="text-[10px] text-zinc-500 hover:text-rose-400"
            >
              Clear All
            </button>
          )}
        </div>
        {colorSamplerProbes.length === 0 ? (
          <div className="text-[10px] text-zinc-500">
            Click canvas with the Color Sampler Tool (I) to pin live RGB/CMYK readouts.
          </div>
        ) : (
          <div className="space-y-1">
            {colorSamplerProbes.map((probe, idx) => {
              const [c, m, y, k] = rgbToCmyk(probe.rgb[0], probe.rgb[1], probe.rgb[2]);
              return (
                <div
                  key={probe.id}
                  className="flex items-center justify-between px-2 py-1 rounded bg-zinc-100 dark:bg-[#1e1e22] border border-zinc-200 dark:border-[#34343a] font-mono-nums text-[10px]"
                >
                  <div className="flex items-center gap-1.5">
                    <span className="font-semibold text-sky-500">#{idx + 1}</span>
                    <span
                      className="w-3 h-3 rounded-xs border border-zinc-400/60"
                      style={{ backgroundColor: probe.hex }}
                    />
                    <span className="uppercase">{probe.hex}</span>
                  </div>
                  <span className="text-zinc-500">
                    {probe.rgb[0]},{probe.rgb[1]},{probe.rgb[2]} · {c}/{m}/{y}/{k}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Metadata & Privacy Audit Inspector */}
      {activeDoc && (
        <div
          data-testid="metadata-audit-card"
          className="pt-2 border-t border-zinc-200 dark:border-[#34343a] space-y-1.5"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-zinc-500">
              {metaAudit.riskLevel === 'sensitive' ? (
                <AlertTriangle className="w-3 h-3 text-rose-400" />
              ) : (
                <ShieldCheck className="w-3 h-3 text-sky-400" />
              )}
              {translate(language, 'panel.metadataPrivacy')}
            </span>
            <span
              data-testid="metadata-audit-risk"
              className={`px-1.5 py-0.5 rounded text-[9px] font-semibold uppercase tracking-wide ${
                metaAudit.riskLevel === 'sensitive'
                  ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                  : metaAudit.riskLevel === 'info'
                    ? 'bg-amber-500/15 text-amber-300 border border-amber-500/35'
                    : 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/35'
              }`}
            >
              {metaAudit.riskLevel === 'sensitive'
                ? `${translate(language, 'panel.sensitive')} (${metaAudit.sensitiveCount})`
                : metaAudit.riskLevel === 'info'
                  ? `Info (${metaAudit.sensitiveCount})`
                  : translate(language, 'panel.clean')}
            </span>
          </div>

          <div className="space-y-1 rounded bg-zinc-100 dark:bg-[#0e1c2c]/70 border border-zinc-200 dark:border-[#1c334c] p-2">
            {metaAudit.items.map((item) => (
              <div key={item.label} className="flex items-center justify-between gap-2 text-[10px]">
                <span className="text-zinc-500 shrink-0">{item.label}</span>
                <span
                  className={`truncate font-mono-nums text-right ${
                    item.sensitive ? 'text-rose-300 font-medium' : 'text-zinc-800 dark:text-slate-200'
                  }`}
                  title={item.value}
                >
                  {item.value}
                </span>
              </div>
            ))}
          </div>

          <button
            type="button"
            onClick={() => void handleCopyAudit()}
            className="w-full py-1 px-2 rounded bg-zinc-100 dark:bg-[#0e1c2c] hover:bg-sky-500/20 border border-zinc-200 dark:border-[#1c334c] text-[10px] font-medium text-sky-400 inline-flex items-center justify-center gap-1"
          >
            {copiedAudit ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
            {copiedAudit ? translate(language, 'panel.summaryCopied') : translate(language, 'panel.copyAuditSummary')}
          </button>
        </div>
      )}

      {/* Document Profile Line */}
      {activeDoc && (
        <div className="pt-1.5 border-t border-zinc-200 dark:border-[#34343a] flex justify-between font-mono-nums text-[10px] text-zinc-500">
          <span>{activeDoc.dpi ?? 72} PPI</span>
          <span>{activeDoc.bitDepth ?? 8}-bit RGB</span>
        </div>
      )}
    </div>
  );
});

/**
 * Photoshop CC Notes Panel — edit author, text, delete individual pins, and Clear All.
 */
export const NotesPanel: React.FC = React.memo(() => {
  const { activeDoc, showToast } = useEditor();
  const [notes, setNotes] = useState<SyncedNotePin[]>([]);
  const [author, setAuthor] = useState<string>('Designer');
  const [noteColor, setNoteColor] = useState<string>('#facc15');

  const handleExportProof = () => {
    downloadProofingReport({
      documentName: activeDoc?.name ?? 'Untitled Project',
      author,
      noteColor,
      width: activeDoc?.width,
      height: activeDoc?.height,
      previewDataUrl: activeDoc?.originalDataUrl ?? null,
      notes,
    });
    showToast(`Exported proofing review sheet (${notes.length} pin${notes.length === 1 ? '' : 's'})`);
  };

  useEffect(() => {
    const onSync = (ev: Event) => {
      const list = (ev as CustomEvent<SyncedNotePin[]>).detail;
      if (Array.isArray(list)) setNotes(list);
    };
    const onExportReq = () => {
      handleExportProof();
    };
    window.addEventListener('photomaster-notes-sync', onSync);
    window.addEventListener('photomaster-export-proof-sheet', onExportReq);
    window.dispatchEvent(new CustomEvent('photomaster-request-notes'));
    return () => {
      window.removeEventListener('photomaster-notes-sync', onSync);
      window.removeEventListener('photomaster-export-proof-sheet', onExportReq);
    };
  }, [activeDoc, author, noteColor, notes]);

  return (
    <div className="ps-panel h-full overflow-y-auto p-2.5 space-y-2.5 text-[11px]">
      <div className="flex items-center justify-between gap-2 pb-2 border-b border-zinc-200 dark:border-[#34343a]">
        <label className="flex items-center gap-1.5 text-[10px] text-zinc-500 flex-1 min-w-0">
          Author
          <input
            type="text"
            value={author}
            onChange={(e) => setAuthor(e.target.value)}
            className="flex-1 min-w-0 px-1.5 py-0.5 rounded bg-zinc-100 dark:bg-[#1e1e22] border border-zinc-300 dark:border-[#3a3a40] text-[11px] text-zinc-800 dark:text-zinc-100"
          />
        </label>
        <input
          type="color"
          value={noteColor}
          onChange={(e) => setNoteColor(e.target.value)}
          title="Note Pin Color"
          className="w-5 h-5 rounded cursor-pointer bg-transparent shrink-0"
        />
        <button
          type="button"
          onClick={handleExportProof}
          title="Export printable client proofing review sheet (HTML)"
          aria-label="Export Client Proofing Review Sheet"
          className="px-1.5 py-0.5 rounded bg-sky-600/90 hover:bg-sky-500 text-white text-[10px] font-medium inline-flex items-center gap-1 whitespace-nowrap shrink-0"
        >
          <FileDown className="w-3 h-3" />
          Proof
        </button>
        {notes.length > 0 && (
          <button
            type="button"
            onClick={() => window.dispatchEvent(new CustomEvent('photomaster-clear-notes'))}
            className="px-1.5 py-0.5 rounded bg-zinc-200/80 dark:bg-[#323237] hover:bg-rose-500 hover:text-white text-[10px] whitespace-nowrap"
          >
            Clear All
          </button>
        )}
      </div>

      {notes.length === 0 ? (
        <div className="py-6 text-center space-y-1.5 text-zinc-500">
          <StickyNote className="w-5 h-5 mx-auto opacity-50" />
          <div className="text-[11px]">No notes on this canvas yet.</div>
          <div className="text-[10px]">
            Select the Note Tool (I) and click anywhere on the image to leave a pin.
          </div>
        </div>
      ) : (
        <div className="space-y-2 max-h-64 overflow-y-auto pr-0.5">
          {notes.map((note, idx) => (
            <div
              key={note.id}
              className="rounded border border-zinc-200 dark:border-[#3a3a40] bg-zinc-50 dark:bg-[#1e1e22] overflow-hidden"
            >
              <div
                className="flex items-center justify-between px-2 py-1 text-[10px] font-semibold text-zinc-950"
                style={{ backgroundColor: noteColor }}
              >
                <span>
                  #{idx + 1} · {author || 'Note'}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    window.dispatchEvent(new CustomEvent('photomaster-delete-note', { detail: note.id }))
                  }
                  aria-label={`Delete note ${idx + 1}`}
                  className="p-0.5 rounded hover:bg-black/15"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
              <textarea
                value={note.text}
                onChange={(e) =>
                  window.dispatchEvent(
                    new CustomEvent('photomaster-update-note', {
                      detail: { id: note.id, text: e.target.value },
                    })
                  )
                }
                rows={2}
                className="w-full px-2 py-1.5 text-[11px] bg-transparent outline-none resize-none text-zinc-800 dark:text-zinc-100"
                placeholder="Write annotation..."
              />
            </div>
          ))}
        </div>
      )}
    </div>
  );
});

/**
 * Photoshop CC Brush Settings Panel — wired directly to EditorContext's live brush engine.
 */
export const BrushSettingsPanel: React.FC = React.memo(() => {
  const {
    brushPresets,
    activeBrushPresetId,
    applyBrushPreset,
    brushSize,
    setBrushSize,
    brushHardness,
    setBrushHardness,
    brushOpacity,
    setBrushOpacity,
    brushFlow,
    setBrushFlow,
    brushSpacing,
    setBrushSpacing,
    brushSmoothing,
    setBrushSmoothing,
    brushScatter,
    setBrushScatter,
    brushSizeJitter,
    setBrushSizeJitter,
    brushHueJitter,
    setBrushHueJitter,
    brushDualTip,
    setBrushDualTip,
    brushAngleFollowStroke,
    setBrushAngleFollowStroke,
    pressureSensitivity,
    setPressureSensitivity,
    pressureCurve,
    setPressureCurve,
  } = useEditor();

  // Compute live SVG wave preview dots along a bezier stroke
  const previewDots = Array.from({ length: 18 }).map((_, i) => {
    const t = i / 17;
    const x = 14 + t * 232;
    const y = 26 + Math.sin(t * Math.PI * 2) * 10;
    const scatterOff = brushScatter > 0 ? Math.sin(i * 4.7) * Math.min(10, brushScatter * 0.14) : 0;
    const rBase = Math.max(2, Math.min(11, (brushSize / 16) * (0.65 + (pressureSensitivity ? Math.sin(t * Math.PI) * 0.5 : 0.35))));
    const rJitter = brushSizeJitter > 0 ? 1 + Math.cos(i * 3.1) * (brushSizeJitter / 250) : 1;
    return { x, y: y + scatterOff, r: Math.max(1.5, rBase * rJitter) };
  });

  return (
    <div className="ps-panel h-full overflow-y-auto p-2.5 space-y-2.5 text-[11px] select-none">
      {/* Live Stroke Preview */}
      <div className="rounded border border-zinc-200 dark:border-[#34343a] bg-[#18181b] overflow-hidden">
        <svg viewBox="0 0 260 52" className="w-full h-12 block">
          <path
            d="M 14 26 Q 72 4 130 26 T 246 26"
            fill="none"
            stroke="rgba(255,255,255,0.12)"
            strokeWidth={1}
          />
          {previewDots.map((d, i) => (
            <circle
              key={i}
              cx={d.x}
              cy={d.y}
              r={d.r}
              fill={`rgba(244,244,245,${Math.max(0.25, (brushOpacity / 100) * (brushFlow / 100))})`}
              style={{
                filter: brushHardness < 60 ? `blur(${Math.max(0, (60 - brushHardness) / 30)}px)` : undefined,
              }}
            />
          ))}
        </svg>
      </div>

      {/* Tip Presets */}
      <div className="space-y-1">
        <div className="flex items-center justify-between text-[10px] uppercase tracking-wide font-semibold text-zinc-500">
          <span className="inline-flex items-center gap-1">
            <Sliders className="w-3 h-3" />
            Brush Tip Shape
          </span>
          <span className="font-mono-nums">{brushPresets.length}</span>
        </div>
        <div className="grid grid-cols-3 gap-1 max-h-24 overflow-y-auto pr-0.5">
          {brushPresets.slice(0, 9).map((preset) => {
            const isActive = preset.id === activeBrushPresetId;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => applyBrushPreset(preset.id)}
                className={`px-1.5 py-1 rounded text-[10px] truncate border text-left transition-colors ${
                  isActive
                    ? 'bg-[#1473e6]/20 border-[#1473e6] text-white font-medium'
                    : 'bg-zinc-100 dark:bg-[#1e1e22] border-zinc-200 dark:border-[#34343a] text-zinc-600 dark:text-zinc-300 hover:border-zinc-400'
                }`}
                title={`${preset.name} (${preset.size}px)`}
              >
                {preset.name}
              </button>
            );
          })}
        </div>
      </div>

      {/* Core Tip Sliders */}
      <div className="space-y-1.5 pt-1.5 border-t border-zinc-200 dark:border-[#34343a]">
        {([
          ['Size', brushSize, 1, 220, 'px', setBrushSize],
          ['Hardness', brushHardness, 0, 100, '%', setBrushHardness],
          ['Spacing', brushSpacing, 1, 100, '%', setBrushSpacing],
          ['Opacity', brushOpacity, 5, 100, '%', setBrushOpacity],
          ['Flow', brushFlow, 5, 100, '%', setBrushFlow],
          ['Smoothing', brushSmoothing, 0, 100, '%', setBrushSmoothing],
        ] as Array<[string, number, number, number, string, (v: number) => void]>).map(
          ([label, val, min, max, unit, setter]) => (
            <label key={label} className="block space-y-0.5">
              <div className="flex justify-between text-[10px]">
                <span className="text-zinc-500">{label}</span>
                <span className="font-mono-nums">
                  {Math.round(val)}
                  {unit}
                </span>
              </div>
              <input
                type="range"
                min={min}
                max={max}
                value={val}
                onChange={(e) => setter(Number(e.target.value))}
                className="w-full studio-slider"
              />
            </label>
          )
        )}
      </div>

      {/* Dynamics Toggles (matching Photoshop left rail) */}
      <div className="space-y-1.5 pt-1.5 border-t border-zinc-200 dark:border-[#34343a]">
        <div className="text-[10px] uppercase tracking-wide font-semibold text-zinc-500">
          Dynamics & Scattering
        </div>
        {([
          ['Size Jitter', brushSizeJitter, setBrushSizeJitter],
          ['Scattering', brushScatter, setBrushScatter],
          ['Color Dynamics (Hue)', brushHueJitter, setBrushHueJitter],
        ] as Array<[string, number, (v: number) => void]>).map(([label, val, setter]) => (
          <label key={label} className="block space-y-0.5">
            <div className="flex justify-between text-[10px]">
              <span className="text-zinc-500">{label}</span>
              <span className="font-mono-nums">{Math.round(val)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              value={val}
              onChange={(e) => setter(Number(e.target.value))}
              className="w-full studio-slider"
            />
          </label>
        ))}

        <div className="grid grid-cols-2 gap-1 pt-1">
          <button
            type="button"
            onClick={() => setBrushDualTip(!brushDualTip)}
            className={`px-2 py-1 rounded text-[10px] inline-flex items-center gap-1 border ${
              brushDualTip
                ? 'bg-[#1473e6]/20 border-[#1473e6] text-white'
                : 'bg-zinc-100 dark:bg-[#1e1e22] border-zinc-200 dark:border-[#34343a] text-zinc-500'
            }`}
          >
            {brushDualTip ? <Check className="w-3 h-3" /> : <Sparkles className="w-3 h-3" />}
            Dual Brush
          </button>
          <button
            type="button"
            onClick={() => setBrushAngleFollowStroke(!brushAngleFollowStroke)}
            className={`px-2 py-1 rounded text-[10px] inline-flex items-center gap-1 border ${
              brushAngleFollowStroke
                ? 'bg-[#1473e6]/20 border-[#1473e6] text-white'
                : 'bg-zinc-100 dark:bg-[#1e1e22] border-zinc-200 dark:border-[#34343a] text-zinc-500'
            }`}
          >
            <FlipHorizontal2 className="w-3 h-3" />
            Follow Stroke
          </button>
        </div>

        <div className="flex items-center justify-between gap-2 pt-1">
          <label className="inline-flex items-center gap-1.5 text-[10px] cursor-pointer">
            <input
              type="checkbox"
              checked={pressureSensitivity}
              onChange={(e) => setPressureSensitivity(e.target.checked)}
              className="accent-[#1473e6]"
            />
            Pen Pressure
          </label>
          <select
            value={pressureCurve}
            onChange={(e) => setPressureCurve(e.target.value as PressureCurveMode)}
            aria-label="Pen Pressure Curve"
            className="px-1.5 py-0.5 rounded bg-zinc-100 dark:bg-[#1e1e22] border border-zinc-200 dark:border-[#34343a] text-[10px]"
          >
            <option value="linear">Linear</option>
            <option value="soft">Soft</option>
            <option value="firm">Firm</option>
          </select>
        </div>
      </div>
    </div>
  );
});
