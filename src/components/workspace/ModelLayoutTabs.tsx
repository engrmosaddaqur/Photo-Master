import React from 'react';
import { FileText, Layout, MonitorPlay, Printer } from 'lucide-react';

export type WorkspaceViewMode = 'model' | 'layout-01' | 'layout-02' | 'presentation' | 'print-preview';

interface ModelLayoutTabsProps {
  mode: WorkspaceViewMode;
  onChangeMode: (mode: WorkspaceViewMode) => void;
  onOpenPrintStudio: () => void;
}

const TABS: Array<{ id: WorkspaceViewMode; label: string; icon: React.ReactNode; title: string }> = [
  { id: 'model', label: 'Model', icon: <FileText className="w-3 h-3" />, title: 'Model Workspace — Full Canvas Editing' },
  { id: 'layout-01', label: 'Layout 01', icon: <Layout className="w-3 h-3" />, title: 'Print Layout 01 — A4 Portrait Sheet' },
  { id: 'layout-02', label: 'Layout 02', icon: <Layout className="w-3 h-3" />, title: 'Print Layout 02 — A4 Landscape Sheet' },
  { id: 'presentation', label: 'Presentation', icon: <MonitorPlay className="w-3 h-3" />, title: 'Clean Presentation Preview' },
  { id: 'print-preview', label: 'Print Preview', icon: <Printer className="w-3 h-3" />, title: 'Open Universal Print Preview Studio' },
];

export const ModelLayoutTabs: React.FC<ModelLayoutTabsProps> = ({
  mode,
  onChangeMode,
  onOpenPrintStudio,
}) => {
  return (
    <div
      role="tablist"
      aria-label="Model and Layout Tabs"
      className="h-6 px-2 flex items-center gap-1 border-t border-[var(--ps-panel-border)] bg-[var(--ps-panel-tabbar)] shrink-0 overflow-x-auto select-none"
    >
      {TABS.map((t) => {
        const active = mode === t.id;
        return (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={active}
            title={t.title}
            onClick={() => {
              if (t.id === 'print-preview') {
                onOpenPrintStudio();
              } else {
                onChangeMode(t.id);
              }
            }}
            className={`h-5 px-2 rounded-t-xs flex items-center gap-1 text-[10px] font-medium whitespace-nowrap transition-colors border-t border-x ${
              active
                ? 'bg-[var(--ps-panel-bg)] border-[var(--ps-panel-border-strong)] text-sky-400 font-semibold'
                : 'border-transparent text-[var(--ps-panel-muted)] hover:text-white hover:bg-white/5'
            }`}
          >
            {t.icon}
            <span>{t.label}</span>
          </button>
        );
      })}
    </div>
  );
};
