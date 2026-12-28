import React, { useEffect } from 'react';
import { X } from 'lucide-react';
import { RightPanelTab } from '../types/editor';
import { renderStudioPanel } from './studioPanels';
import { getWPanelLabel, W_PANEL_CATALOG } from './workspaceEngine';
import { CanvasErrorBoundary } from '../components/CanvasErrorBoundary';
import { closeDetachedPanelWindow } from '../services/multiWindowManager';

export interface DetachedPanelViewProps {
  panelId: string;
}

function resolveValidPanelId(raw: string): RightPanelTab {
  const match = W_PANEL_CATALOG.find((p) => p.id === raw);
  return match ? match.id : 'layers';
}

/**
 * Standalone studio panel view rendered when a secondary OS window is opened
 * with `/?detachedPanel=<panelId>` (e.g. from Tauri v2 multi-monitor pop-out).
 */
export const DetachedPanelView: React.FC<DetachedPanelViewProps> = ({ panelId }) => {
  const validId = resolveValidPanelId(panelId);
  const label = getWPanelLabel(validId);

  useEffect(() => {
    document.title = `${label} — PHOTO MASTER`;
  }, [label]);

  const handleClose = () => {
    void closeDetachedPanelWindow(validId).then((closed) => {
      if (!closed && typeof window !== 'undefined' && window.history.length > 1) {
        window.history.back();
      }
    });
  };

  return (
    <div
      data-testid="detached-panel-view"
      className="h-screen w-screen flex flex-col bg-[var(--ws-surface)] text-[var(--ws-text)] overflow-hidden"
    >
      <header className="h-9 px-3 border-b border-[var(--ws-border)] bg-[var(--ws-header)] flex items-center justify-between gap-2 shrink-0 select-none">
        <div className="flex items-center gap-2 min-w-0">
          <span
            aria-hidden="true"
            data-grip-line="true"
            className="block w-[2px] h-3.5 rounded-full bg-sky-400 shrink-0"
          />
          <span className="text-xs font-semibold truncate">{label}</span>
        </div>
        <button
          type="button"
          aria-label={`Close detached ${label} panel`}
          onClick={handleClose}
          className="p-1 rounded text-[var(--ws-muted)] hover:text-rose-400 hover:bg-rose-500/15 transition-colors"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </header>
      <main className="flex-1 min-h-0 overflow-auto">
        <CanvasErrorBoundary compact label={label}>
          {renderStudioPanel(validId)}
        </CanvasErrorBoundary>
      </main>
    </div>
  );
};
