import React, { useState } from 'react';
import {
  CheckCircle2,
  Circle,
  Maximize2,
  Minimize2,
  Minus,
  Settings,
  User,
  X,
} from 'lucide-react';
import { BRAND_EMBLEM_URL } from '../../services/samplePhotos';
import { useEditor } from '../../state/EditorContext';
import { WorkspaceLayoutPreset } from '../../services/workspaceLayout';

interface MasterTitleBarProps {
  workspaceName: string;
  savedLayouts: WorkspaceLayoutPreset[];
  onSelectWorkspace: (name: string) => void;
  onMinimizeHint?: () => void;
  onCloseDocument?: () => void;
}

function getFileFormatBadge(name?: string): string {
  if (!name) return 'PMD';
  const ext = name.split('.').pop()?.toUpperCase();
  if (ext && ['PSD', 'PSB', 'PNG', 'JPG', 'JPEG', 'TIFF', 'TIF', 'WEBP', 'BMP', 'PDF', 'SVG', 'PMD', 'PMASTER'].includes(ext)) {
    return ext === 'JPEG' ? 'JPG' : ext === 'TIF' ? 'TIFF' : ext;
  }
  return 'PMD';
}

export const MasterTitleBar: React.FC<MasterTitleBarProps> = ({
  workspaceName,
  savedLayouts,
  onSelectWorkspace,
  onMinimizeHint,
  onCloseDocument,
}) => {
  const { activeDoc, canUndo, setSettingsModalOpen, showToast } = useEditor();
  const [isFullscreen, setIsFullscreen] = useState(false);

  const fmt = getFileFormatBadge(activeDoc?.name);
  const hasUnsaved = Boolean(activeDoc && canUndo);

  const handleToggleMaximize = async () => {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
        setIsFullscreen(false);
      } else if (document.documentElement.requestFullscreen) {
        await document.documentElement.requestFullscreen();
        setIsFullscreen(true);
      } else {
        setIsFullscreen((v) => !v);
      }
    } catch {
      setIsFullscreen((v) => !v);
    }
  };

  return (
    <header
      aria-label="Application Title Bar"
      className="h-7 px-2 flex items-center justify-between gap-2 bg-[#161618] dark:bg-[#161618] border-b border-zinc-800 dark:border-[#2e2e32] text-[11px] text-zinc-200 shrink-0 select-none z-50"
      style={{
        backgroundColor: 'var(--ps-panel-border-strong)',
        borderColor: 'var(--ps-panel-border)',
        color: 'var(--ps-panel-text)',
      }}
    >
      {/* Left: Logo + App Name + Current Document + Format + Save Status */}
      <div className="flex items-center gap-2 min-w-0">
        <img
          src={BRAND_EMBLEM_URL}
          alt="PHOTO MASTER"
          className="w-4 h-4 rounded-[3px] object-cover shrink-0"
        />
        <span className="font-display font-bold tracking-wide text-[11px] text-white whitespace-nowrap">
          PHOTO MASTER
        </span>
        <span className="text-[10px] text-zinc-500 hidden sm:inline">v1.0</span>

        {activeDoc && (
          <>
            <span className="text-zinc-600">|</span>
            <span
              title={`Active Document: ${activeDoc.name} (${fmt})`}
              className="truncate max-w-[180px] md:max-w-[260px] text-zinc-200 font-medium"
            >
              {activeDoc.name} ({fmt})
            </span>
            <span
              title={hasUnsaved ? 'Unsaved changes (Ctrl+S to save)' : 'All changes saved locally'}
              className={`hidden sm:inline-flex items-center gap-1 text-[10px] shrink-0 ${
                hasUnsaved ? 'text-amber-400' : 'text-emerald-400'
              }`}
            >
              {hasUnsaved ? (
                <>
                  <Circle className="w-2 h-2 fill-amber-400" />
                  <span>Unsaved</span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-2.5 h-2.5" />
                  <span>Saved</span>
                </>
              )}
            </span>
          </>
        )}
      </div>

      {/* Right: Workspace Selector + Profile + Quick Settings + Window Controls */}
      <div className="flex items-center gap-1.5 shrink-0">
        <select
          aria-label="Title Bar Workspace Switcher"
          value={workspaceName}
          onChange={(e) => onSelectWorkspace(e.target.value)}
          title="Switch Workspace Layout Preset"
          className="h-5 px-1.5 rounded-xs bg-white/5 border border-white/15 text-[10px] text-zinc-200 outline-none hidden md:block cursor-pointer"
        >
          {savedLayouts.map((l) => (
            <option key={l.name} value={l.name} className="bg-zinc-900 text-zinc-100">
              {l.name}
            </option>
          ))}
        </select>

        <button
          type="button"
          onClick={() => showToast('Offline Studio Profile: Mosaddaq (Local Engine)')}
          title="User Profile — Mosaddaq (Offline Studio)"
          className="hidden sm:flex items-center gap-1 px-1.5 h-5 rounded-xs bg-white/5 hover:bg-white/10 border border-white/10 text-[10px] text-zinc-300"
        >
          <User className="w-2.5 h-2.5 text-sky-400" />
          <span>Mosaddaq</span>
        </button>

        <button
          type="button"
          onClick={() => setSettingsModalOpen(true)}
          title="Quick Settings & Theme (Dark / Light / Midnight Blue)"
          aria-label="Quick Settings"
          className="w-6 h-5 rounded-xs flex items-center justify-center text-zinc-400 hover:text-white hover:bg-white/10 transition-colors"
        >
          <Settings className="w-3 h-3" />
        </button>

        <div className="h-3.5 w-px bg-white/15 mx-0.5 hidden sm:block" />

        <div className="hidden sm:flex items-center">
          <button
            type="button"
            onClick={() => {
              onMinimizeHint?.();
              showToast('Minimize window (native desktop build)');
            }}
            title="Minimize"
            aria-label="Minimize Window"
            className="w-7 h-6 flex items-center justify-center text-zinc-400 hover:text-white hover:bg-white/10 transition-colors"
          >
            <Minus className="w-3 h-3" />
          </button>
          <button
            type="button"
            onClick={() => void handleToggleMaximize()}
            title={isFullscreen ? 'Restore Window' : 'Maximize / Fullscreen'}
            aria-label={isFullscreen ? 'Restore Window' : 'Maximize Window'}
            className="w-7 h-6 flex items-center justify-center text-zinc-400 hover:text-white hover:bg-white/10 transition-colors"
          >
            {isFullscreen ? <Minimize2 className="w-2.5 h-2.5" /> : <Maximize2 className="w-2.5 h-2.5" />}
          </button>
          <button
            type="button"
            onClick={() => {
              if (onCloseDocument) {
                onCloseDocument();
              } else {
                showToast('Close window (native desktop build)');
              }
            }}
            title={activeDoc ? 'Close Active Document' : 'Close Window'}
            aria-label="Close Active Document"
            className="w-7 h-6 flex items-center justify-center text-zinc-400 hover:text-white hover:bg-rose-600 transition-colors"
          >
            <X className="w-3 h-3" />
          </button>
        </div>
      </div>
    </header>
  );
};
