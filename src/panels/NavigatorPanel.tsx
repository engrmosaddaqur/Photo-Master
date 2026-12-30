import React from 'react';
import { useEditor } from '../state/EditorContext';
import { translate } from '../i18n/translations';
export const NavigatorPanel: React.FC = React.memo(() => {
  const { activeDoc, zoom, setZoom, setPan, language } = useEditor();
  if (!activeDoc) return null;

  const zoomPct = Math.round(zoom * 100);
  const boxScale = Math.max(0.22, Math.min(1, 1 / Math.max(1, zoom)));

  return (
    <div className="ps-panel p-2.5 space-y-2.5 text-[11px] h-full select-none">
      <div className="font-semibold text-[10px] uppercase tracking-wider text-[var(--ps-panel-muted)]">
        {translate(language, 'panel.navigator')}
      </div>
      <div className="aspect-video rounded-xs overflow-hidden bg-[#2c2c2c] flex items-center justify-center border border-[var(--ps-panel-border-strong)] p-1 relative">
        <div className="relative h-full flex items-center justify-center">
          <img
            src={activeDoc.originalDataUrl}
            alt={activeDoc.name}
            className="max-w-full max-h-full object-contain"
          />
          <div
            style={{
              width: `${Math.round(boxScale * 100)}%`,
              height: `${Math.round(boxScale * 100)}%`,
            }}
            className="absolute border-2 border-red-500 pointer-events-none"
          />
        </div>
      </div>
      <div className="space-y-1">
        <div className="flex justify-between text-[10px]">
          <span className="text-[var(--ps-panel-muted)]">{translate(language, 'panel.canvasZoom')}</span>
          <span className="font-mono-nums text-sky-400">{zoomPct}%</span>
        </div>
        <input
          type="range"
          aria-label={translate(language, 'panel.canvasZoom')}
          min={25}
          max={400}
          value={zoomPct}
          onChange={(e) => setZoom(Number(e.target.value) / 100)}
          className="w-full studio-slider"
        />
      </div>
      <div className="grid grid-cols-3 gap-1">
        <button
          onClick={() => {
            setZoom(1);
            setPan({ x: 0, y: 0 });
          }}
          className="py-1 rounded-xs bg-[var(--ps-panel-surface)] border border-[var(--ps-panel-border)] hover:bg-[var(--ps-panel-row-hover)] text-[10px]"
        >
          {translate(language, 'panel.fit100')}
        </button>
        <button
          onClick={() => setZoom(1.5)}
          className="py-1 rounded-xs bg-[var(--ps-panel-surface)] border border-[var(--ps-panel-border)] hover:bg-[var(--ps-panel-row-hover)] text-[10px]"
        >
          150%
        </button>
        <button
          onClick={() => setZoom(2)}
          className="py-1 rounded-xs bg-[var(--ps-panel-surface)] border border-[var(--ps-panel-border)] hover:bg-[var(--ps-panel-row-hover)] text-[10px]"
        >
          200%
        </button>
      </div>
    </div>
  );
});

