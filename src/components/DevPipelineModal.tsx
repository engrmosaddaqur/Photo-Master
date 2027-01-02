import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useModalEscape } from '../hooks/useModalEscape';
import { useAccessibleDialog } from '../hooks/useAccessibleDialog';
import { translate } from '../i18n/translations';
import {
  Check,
  Code2,
  Copy,
  Database,
  Download,
  FileImage,
  Grid,
  Layers,
  LayoutGrid,
  Link2,
  Palette,
  Scissors,
  Shapes,
  X,
} from 'lucide-react';
import { useEditor } from '../state/EditorContext';
import {
  ARTBOARD_SCREEN_PRESETS,
  LayoutGuidePresetId,
  applyDataSetToLayers,
  buildLayoutGuidePositions,
  collectDocumentAssetSpecs,
  generateLayerCss,
  generateLayerSvg,
  parseCsvDataSets,
  syncLinkedAssetLayers,
} from '../services/devAssetPipeline';
import { triggerBlobDownload } from '../export/exporter';
import { ProofProfile, SoftProofIntent } from '../types/editor';

export type DevPipelineTab =
  | 'code'
  | 'assets'
  | 'variables'
  | 'artboards'
  | 'linked'
  | 'guides'
  | 'color'
  | 'slices';

const TABS: Array<{ id: DevPipelineTab; label: string; icon: React.ReactNode }> = [
  { id: 'code', label: 'Copy CSS / SVG', icon: <Code2 className="w-3.5 h-3.5" /> },
  { id: 'assets', label: 'Image Assets', icon: <FileImage className="w-3.5 h-3.5" /> },
  { id: 'variables', label: 'Variables (CSV)', icon: <Database className="w-3.5 h-3.5" /> },
  { id: 'artboards', label: 'Artboards', icon: <LayoutGrid className="w-3.5 h-3.5" /> },
  { id: 'linked', label: 'Linked Assets', icon: <Link2 className="w-3.5 h-3.5" /> },
  { id: 'guides', label: 'Layout Guides', icon: <Grid className="w-3.5 h-3.5" /> },
  { id: 'color', label: 'Color Profiles', icon: <Palette className="w-3.5 h-3.5" /> },
  { id: 'slices', label: 'Shapes & Slices', icon: <Scissors className="w-3.5 h-3.5" /> },
];

const SAMPLE_CSV = `headline,cta,badge
"Summer Launch 2026","Shop Now","NEW"
"Pro Creator Kit","Get Started","SAVE 20%"
"Dark Mode Update","Try Free","v2.4"`;

export const DevPipelineModal: React.FC<{
  open: boolean;
  initialTab?: DevPipelineTab;
  onClose: () => void;
}> = ({ open, initialTab = 'code', onClose }) => {
  const {
    activeDoc,
    addLayer,
    addArtboard,
    addCanvasGuide,
    clearCanvasGuides,
    updateLayerProps,
    renameLayer,
    setActiveTool,
    setShowGrid,
    showGrid,
    proofProfile,
    setProofProfile,
    softProofIntent,
    setSoftProofIntent,
    blackPointCompensation,
    setBlackPointCompensation,
    showGamutWarning,
    setShowGamutWarning,
    showToast,
    language,
  } = useEditor();

  const [tab, setTab] = useState<DevPipelineTab>(initialTab);
  const [copiedKind, setCopiedKind] = useState<'css' | 'svg' | null>(null);
  const [csvText, setCsvText] = useState<string>(SAMPLE_CSV);
  const [linkTag, setLinkTag] = useState<string>('brand-logo');
  const [linkColor, setLinkColor] = useState<string>('#38bdf8');
  const csvInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab, open]);

  useModalEscape(open, onClose);
  const dialogRef = useAccessibleDialog<HTMLDivElement>(open);

  const selectedLayer = useMemo(
    () =>
      activeDoc?.layers.find((l) => l.id === activeDoc.selectedLayerId) ??
      activeDoc?.layers[0] ??
      null,
    [activeDoc]
  );

  const cssCode = useMemo(
    () => (selectedLayer && activeDoc ? generateLayerCss(selectedLayer, activeDoc.width, activeDoc.height) : ''),
    [selectedLayer, activeDoc]
  );

  const svgCode = useMemo(
    () => (selectedLayer && activeDoc ? generateLayerSvg(selectedLayer, activeDoc.width, activeDoc.height) : ''),
    [selectedLayer, activeDoc]
  );

  const detectedAssets = useMemo(
    () => (activeDoc ? collectDocumentAssetSpecs(activeDoc.layers) : []),
    [activeDoc]
  );

  const parsedCsv = useMemo(() => parseCsvDataSets(csvText), [csvText]);

  const linkedGroups = useMemo(() => {
    if (!activeDoc) return [] as Array<{ id: string; count: number }>;
    const map = new Map<string, number>();
    activeDoc.layers.forEach((l) => {
      if (l.linkedAssetId) map.set(l.linkedAssetId, (map.get(l.linkedAssetId) ?? 0) + 1);
    });
    return Array.from(map.entries()).map(([id, count]) => ({ id, count }));
  }, [activeDoc]);

  if (!open || !activeDoc) return null;

  const copyText = async (text: string, kind: 'css' | 'svg') => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // Fallback in sandboxed environments
    }
    setCopiedKind(kind);
    showToast(`Copied ${kind.toUpperCase()} for "${selectedLayer?.name ?? 'layer'}"`);
    setTimeout(() => setCopiedKind((prev) => (prev === kind ? null : prev)), 1800);
  };

  const handleExportAssets = () => {
    if (detectedAssets.length === 0) {
      showToast('Rename a layer ending in .png, .jpg, .webp, or .svg first');
      return;
    }
    for (const spec of detectedAssets) {
      const layer = activeDoc.layers.find((l) => l.id === spec.layerId);
      if (!layer) continue;
      if (spec.format === 'svg') {
        const svg = generateLayerSvg(layer, activeDoc.width * spec.scale, activeDoc.height * spec.scale);
        triggerBlobDownload(new Blob([svg], { type: 'image/svg+xml' }), spec.outputName);
      } else {
        const w = Math.max(8, Math.round((layer.width ?? 1) * activeDoc.width * spec.scale));
        const h = Math.max(8, Math.round((layer.height ?? 1) * activeDoc.height * spec.scale));
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        const ctx = c.getContext('2d');
        if (ctx) {
          if (spec.format === 'jpg') {
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, w, h);
          }
          if (layer.type === 'shape') {
            ctx.fillStyle = layer.fillColor ?? '#38bdf8';
            ctx.fillRect(0, 0, w, h);
          } else if (layer.type === 'text') {
            ctx.fillStyle = layer.textColor ?? '#ffffff';
            ctx.font = `${layer.fontWeight ?? 'bold'} ${Math.round((layer.fontSize ?? 32) * spec.scale)}px sans-serif`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(layer.textContent ?? layer.name, w / 2, h / 2);
          } else {
            ctx.fillStyle = '#27272a';
            ctx.fillRect(0, 0, w, h);
          }
          const mime = spec.format === 'jpg' ? 'image/jpeg' : spec.format === 'webp' ? 'image/webp' : 'image/png';
          c.toBlob((b) => {
            if (b) triggerBlobDownload(b, spec.outputName);
          }, mime, 0.92);
        }
      }
    }
    showToast(`Generated ${detectedAssets.length} image asset(s)`);
  };

  const applyGuidePreset = (preset: LayoutGuidePresetId, label: string) => {
    clearCanvasGuides();
    const guides = buildLayoutGuidePositions(preset);
    guides.forEach((g) => addCanvasGuide(g.axis, g.position));
    showToast(`Applied ${label} (${guides.length} guides)`);
  };

  const applyRowToDoc = (row: Record<string, string>) => {
    const nextLayers = applyDataSetToLayers(activeDoc.layers, row);
    nextLayers.forEach((nl, i) => {
      const old = activeDoc.layers[i];
      if (nl.textContent !== old.textContent) {
        updateLayerProps(nl.id, { textContent: nl.textContent });
      }
    });
    showToast(`Applied CSV Data Set row to canvas text layers`);
  };

  const handleSyncLinked = () => {
    const targetId = linkTag.trim();
    if (!targetId) return;
    const synced = syncLinkedAssetLayers(activeDoc.layers, targetId, {
      fillColor: linkColor,
      textContent: selectedLayer?.type === 'text' ? selectedLayer.textContent : undefined,
    });
    let updated = 0;
    synced.forEach((nl, i) => {
      if (nl !== activeDoc.layers[i]) {
        updateLayerProps(nl.id, { fillColor: nl.fillColor });
        updated++;
      }
    });
    showToast(updated > 0 ? `Synced ${updated} linked instance(s) of "${targetId}"` : `No layers linked with "${targetId}" yet`);
  };

  return (
    <div
      ref={dialogRef}
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[2px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={translate(language, 'modal.devPipeline')}
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-3xl max-h-[90vh] rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 shadow-2xl overflow-hidden flex flex-col text-zinc-900 dark:text-zinc-100"
      >
        <div className="px-4 py-3 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Code2 className="w-4 h-4 text-sky-400" />
            <h2 className="text-sm font-display font-semibold">{translate(language, 'modal.devPipeline')}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={translate(language, 'modal.close')}
            className="p-1.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-500"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-3 pt-2 pb-1 flex flex-wrap gap-1 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950/60">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`px-2.5 py-1.5 rounded-lg text-[11px] font-medium flex items-center gap-1.5 transition-colors ${
                tab === t.id
                  ? 'bg-sky-500 text-zinc-950 font-semibold'
                  : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-200 dark:hover:bg-zinc-800'
              }`}
            >
              {t.icon}
              <span>{t.label}</span>
            </button>
          ))}
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-4 text-xs">
          {tab === 'code' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-zinc-500">
                  Target layer: <strong className="text-zinc-900 dark:text-zinc-100">{selectedLayer?.name ?? 'None'}</strong>
                </span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => void copyText(cssCode, 'css')}
                    className="px-3 py-1.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-zinc-950 font-semibold flex items-center gap-1"
                  >
                    {copiedKind === 'css' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />} Copy CSS
                  </button>
                  <button
                    type="button"
                    onClick={() => void copyText(svgCode, 'svg')}
                    className="px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-100 font-semibold flex items-center gap-1"
                  >
                    {copiedKind === 'svg' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />} Copy SVG
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">CSS Properties</span>
                  <pre className="p-3 rounded-xl bg-zinc-950 border border-zinc-800 text-[11px] font-mono text-sky-300 overflow-x-auto max-h-60">
                    {cssCode}
                  </pre>
                </div>
                <div className="space-y-1">
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">SVG Markup</span>
                  <pre className="p-3 rounded-xl bg-zinc-950 border border-zinc-800 text-[11px] font-mono text-emerald-300 overflow-x-auto max-h-60">
                    {svgCode}
                  </pre>
                </div>
              </div>
            </div>
          )}

          {tab === 'assets' && (
            <div className="space-y-3">
              <p className="text-[11px] text-zinc-500">
                Name any visible layer like <code className="text-sky-400">hero.png, hero@2x.png, 50% thumb.jpg, icon.svg</code> to automatically generate multi-scale assets.
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={!selectedLayer}
                  onClick={() => {
                    if (!selectedLayer) return;
                    const base = selectedLayer.name.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'asset';
                    renameLayer(selectedLayer.id, `${base}.png, ${base}@2x.png, ${base}.svg`);
                    showToast(`Enabled multi-scale export naming on "${base}"`);
                  }}
                  className="px-3 py-1.5 rounded-lg border border-zinc-300 dark:border-zinc-700 hover:border-sky-500 font-medium"
                >
                  Auto-Tag Selected Layer (@1x/@2x/.svg)
                </button>
                <button
                  type="button"
                  onClick={handleExportAssets}
                  className="px-3.5 py-1.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-zinc-950 font-semibold flex items-center gap-1"
                >
                  <Download className="w-3.5 h-3.5" /> Generate {detectedAssets.length} Assets
                </button>
              </div>
              <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 divide-y divide-zinc-200 dark:divide-zinc-800">
                {detectedAssets.length === 0 ? (
                  <div className="p-4 text-center text-zinc-500">
                    No layers currently end with .png, .jpg, .webp, or .svg. Click &quot;Auto-Tag Selected Layer&quot; above to try it.
                  </div>
                ) : (
                  detectedAssets.map((a, i) => (
                    <div key={`${a.layerId}-${i}`} className="px-3 py-2 flex items-center justify-between">
                      <span className="font-mono text-sky-400">{a.outputName}</span>
                      <span className="text-[10px] text-zinc-500 uppercase">
                        {a.format} · {a.scale}x
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {tab === 'variables' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] text-zinc-500">
                  Bind text layers using <code className="text-sky-400">{'{{column}}'}</code> placeholders or exact layer names matching CSV columns.
                </p>
                <button
                  type="button"
                  onClick={() => csvInputRef.current?.click()}
                  className="px-2.5 py-1 rounded-lg border border-zinc-300 dark:border-zinc-700 hover:border-sky-500 shrink-0"
                >
                  Load .CSV
                </button>
                <input
                  ref={csvInputRef}
                  type="file"
                  accept=".csv,.txt"
                  className="hidden"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    if (f) setCsvText(await f.text());
                    e.target.value = '';
                  }}
                />
              </div>
              <textarea
                value={csvText}
                onChange={(e) => setCsvText(e.target.value)}
                rows={4}
                className="w-full p-2.5 rounded-xl bg-zinc-950 border border-zinc-800 font-mono text-[11px] text-zinc-200"
              />
              <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 overflow-x-auto">
                <table className="w-full text-[11px]">
                  <thead className="bg-zinc-100 dark:bg-zinc-800/80 text-zinc-500">
                    <tr>
                      {parsedCsv.headers.map((h) => (
                        <th key={h} className="px-2.5 py-1.5 text-left font-medium">{h}</th>
                      ))}
                      <th className="px-2.5 py-1.5 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
                    {parsedCsv.rows.map((row, idx) => (
                      <tr key={idx}>
                        {parsedCsv.headers.map((h) => (
                          <td key={h} className="px-2.5 py-1.5">{row[h]}</td>
                        ))}
                        <td className="px-2.5 py-1.5 text-right">
                          <button
                            type="button"
                            onClick={() => applyRowToDoc(row)}
                            className="px-2 py-0.5 rounded bg-sky-500/20 text-sky-400 hover:bg-sky-500/30 font-medium"
                          >
                            Apply Row
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {tab === 'artboards' && (
            <div className="space-y-3">
              <p className="text-[11px] text-zinc-500">
                Design multiple screens &amp; device states side-by-side inside one document.
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {ARTBOARD_SCREEN_PRESETS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      addArtboard(p.label, p.widthRatio, p.heightRatio);
                      showToast(`Added artboard "${p.label}" (${p.device})`);
                    }}
                    className="p-3 rounded-xl border border-zinc-200 dark:border-zinc-700 hover:border-sky-500 text-left space-y-1 transition-colors"
                  >
                    <div className="font-semibold text-xs">{p.label}</div>
                    <div className="text-[10px] text-zinc-500">{p.device}</div>
                  </button>
                ))}
              </div>
              <div className="text-[11px] text-zinc-500 pt-1">
                Active artboards in document: <strong>{(activeDoc.artboards ?? []).length}</strong>
              </div>
            </div>
          )}

          {tab === 'linked' && (
            <div className="space-y-3">
              <p className="text-[11px] text-zinc-500">
                Tag icons, badges, or banners with the same Linked Asset ID so updating color/content propagates to every screen instantly.
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={linkTag}
                  onChange={(e) => setLinkTag(e.target.value)}
                  placeholder="Linked Asset ID (e.g. brand-logo)"
                  className="px-3 py-1.5 rounded-lg bg-zinc-100 dark:bg-zinc-800 border border-zinc-300 dark:border-zinc-700 text-xs flex-1 min-w-[160px]"
                />
                <button
                  type="button"
                  disabled={!selectedLayer}
                  onClick={() => {
                    if (!selectedLayer || !linkTag.trim()) return;
                    updateLayerProps(selectedLayer.id, { linkedAssetId: linkTag.trim() });
                    showToast(`Linked "${selectedLayer.name}" → ${linkTag.trim()}`);
                  }}
                  className="px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-100 font-medium"
                >
                  Link Selected Layer
                </button>
              </div>
              <div className="flex items-center gap-2">
                <label className="flex items-center gap-2 text-[11px]">
                  <span>Sync Color</span>
                  <input
                    type="color"
                    value={linkColor}
                    onChange={(e) => setLinkColor(e.target.value)}
                    className="w-7 h-7 rounded cursor-pointer bg-transparent"
                  />
                </label>
                <button
                  type="button"
                  onClick={handleSyncLinked}
                  className="px-3 py-1.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-zinc-950 font-semibold flex items-center gap-1"
                >
                  <Layers className="w-3.5 h-3.5" /> Update All Linked Instances
                </button>
              </div>
              {linkedGroups.length > 0 && (
                <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 divide-y divide-zinc-200 dark:divide-zinc-800">
                  {linkedGroups.map((g) => (
                    <div key={g.id} className="px-3 py-2 flex items-center justify-between">
                      <span className="font-mono text-sky-400">{g.id}</span>
                      <span className="text-[10px] text-zinc-500">{g.count} linked layer(s)</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'guides' && (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-2">
                {[
                  ['cols-12', '12-Column Grid', 'Responsive UI layout columns'],
                  ['safe-zone-10', 'Safe Zone (10%)', 'Inner title & action safe margin'],
                  ['mobile-safe', 'Mobile Safe Area', 'Notch & home indicator guides'],
                  ['breakpoints', 'Responsive Breakpoints', '390 / 768 / 1024 / 1280px markers'],
                ].map(([id, title, desc]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => applyGuidePreset(id as LayoutGuidePresetId, title)}
                    className="p-3 rounded-xl border border-zinc-200 dark:border-zinc-700 hover:border-sky-500 text-left space-y-0.5"
                  >
                    <div className="font-semibold">{title}</div>
                    <div className="text-[10px] text-zinc-500">{desc}</div>
                  </button>
                ))}
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setShowGrid(!showGrid)}
                  className={`px-3 py-1.5 rounded-lg border text-[11px] font-medium ${
                    showGrid ? 'border-sky-500 bg-sky-500/15 text-sky-400' : 'border-zinc-300 dark:border-zinc-700'
                  }`}
                >
                  Pixel Grid: {showGrid ? 'ON' : 'OFF'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    clearCanvasGuides();
                    showToast('Cleared all layout guides');
                  }}
                  className="px-3 py-1.5 rounded-lg border border-zinc-300 dark:border-zinc-700 hover:border-rose-500 text-[11px]"
                >
                  Clear All Guides
                </button>
              </div>
            </div>
          )}

          {tab === 'color' && (
            <div className="space-y-3">
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {(
                  [
                    ['srgb', 'sRGB', 'Web / Android / Windows'],
                    ['display-p3', 'Display P3', 'Apple / Wide-Gamut UI'],
                    ['adobe-rgb', 'Adobe RGB', 'Photography & Print'],
                    ['prophoto-rgb', 'ProPhoto RGB', 'Ultra-Wide Editing'],
                    ['cmyk-sim', 'CMYK Press Sim', 'Commercial Offset'],
                    ['cmyk-swop', 'US SWOP v2', 'Standard Press Proof'],
                  ] as Array<[ProofProfile, string, string]>
                ).map(([id, label, desc]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => {
                      setProofProfile(id);
                      showToast(`Soft Proof profile set to ${label}`);
                    }}
                    className={`p-2.5 rounded-xl border text-left ${
                      proofProfile === id
                        ? 'border-sky-500 bg-sky-500/15 text-sky-400'
                        : 'border-zinc-200 dark:border-zinc-700'
                    }`}
                  >
                    <div className="font-semibold">{label}</div>
                    <div className="text-[10px] text-zinc-500">{desc}</div>
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <select
                  aria-label="Rendering Intent"
                  value={softProofIntent}
                  onChange={(e) => setSoftProofIntent(e.target.value as SoftProofIntent)}
                  className="px-2.5 py-1.5 rounded-lg bg-zinc-100 dark:bg-zinc-800 border border-zinc-300 dark:border-zinc-700 text-[11px]"
                >
                  <option value="perceptual">Perceptual Intent</option>
                  <option value="relative-colorimetric">Relative Colorimetric</option>
                </select>
                <label className="flex items-center gap-1.5 text-[11px]">
                  <input
                    type="checkbox"
                    checked={blackPointCompensation}
                    onChange={(e) => setBlackPointCompensation(e.target.checked)}
                    className="accent-sky-500"
                  />
                  Black Point Compensation
                </label>
                <label className="flex items-center gap-1.5 text-[11px]">
                  <input
                    type="checkbox"
                    checked={showGamutWarning}
                    onChange={(e) => setShowGamutWarning(e.target.checked)}
                    className="accent-sky-500"
                  />
                  Gamut Warning
                </label>
              </div>
            </div>
          )}

          {tab === 'slices' && (
            <div className="space-y-3">
              <div className="space-y-1.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500 flex items-center gap-1">
                  <Shapes className="w-3.5 h-3.5" /> Quick Vector Shapes (SVG-Friendly)
                </div>
                <div className="flex flex-wrap gap-2">
                  {(
                    [
                      ['rounded', 'Button / Card'],
                      ['circle', 'Avatar / Icon'],
                      ['badge', 'Pill Badge'],
                      ['polygon', 'Star / Crest'],
                      ['line', 'Divider Line'],
                    ] as const
                  ).map(([kind, label]) => (
                    <button
                      key={kind}
                      type="button"
                      onClick={() => {
                        addLayer('shape', {
                          name: label,
                          shapeKind: kind,
                          x: 0.5,
                          y: 0.5,
                          width: kind === 'line' ? 0.45 : 0.24,
                          height: kind === 'line' ? 0.02 : 0.14,
                          fillColor: '#38bdf8',
                          opacity: 100,
                        });
                        showToast(`Inserted scalable vector "${label}"`);
                      }}
                      className="px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 hover:border-sky-500"
                    >
                      + {label}
                    </button>
                  ))}
                </div>
              </div>
              <div className="space-y-1.5 pt-2 border-t border-zinc-200 dark:border-zinc-800">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500 flex items-center gap-1">
                  <Scissors className="w-3.5 h-3.5" /> Web / Email / Sprite Slicing
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTool('slice');
                      onClose();
                      showToast('Slice Tool active — drag across canvas to define slices');
                    }}
                    className="px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-100 font-medium"
                  >
                    Activate Slice Tool
                  </button>
                  <button
                    type="button"
                    onClick={() => window.dispatchEvent(new CustomEvent('photomaster-export-slices'))}
                    className="px-3 py-1.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-zinc-950 font-semibold flex items-center gap-1"
                  >
                    <Download className="w-3.5 h-3.5" /> Export Slices + HTML/JSON
                  </button>
                  <button
                    type="button"
                    onClick={() => window.dispatchEvent(new CustomEvent('photomaster-clear-slices'))}
                    className="px-3 py-1.5 rounded-lg border border-zinc-300 dark:border-zinc-700 hover:border-rose-500"
                  >
                    Clear Slices
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
