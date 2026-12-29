import React from 'react';
import { Compass, Crosshair, Grid3x3, Magnet, Moon, Ruler, Sun } from 'lucide-react';
import { AppLanguage, SnapModeFlags, ThemeMode } from '../types/editor';
import { clampZoomLevel, formatCursorCoordinate } from './canvas/canvasViewportMath';
import { translate } from '../i18n/translations';

export interface DraftingStatusBarProps {
  activeTool: string;
  docWidth: number | null;
  docHeight: number | null;
  dpi?: number;
  bitDepth?: number;
  layerCount?: number;
  estDocSizeMb: string;
  cursorCoords: { x: number; y: number } | null;
  showRulers: boolean;
  onToggleRulers: () => void;
  showGrid: boolean;
  onToggleGrid: () => void;
  snapToGuides: boolean;
  onToggleSnapToGuides: () => void;
  snapModes: SnapModeFlags;
  onTogglePolar: () => void;
  onToggleOsnap: () => void;
  theme: ThemeMode;
  onCycleTheme: () => void;
  zoom: number;
  hasActiveDoc: boolean;
  onZoomChange: (nextZoom: number) => void;
  onResetZoom: () => void;
  language?: AppLanguage;
}

const statusToggleCls = (on: boolean) =>
  `p-1 lg:px-1.5 lg:py-0.5 rounded-[4px] border flex items-center gap-1 transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-sky-400 ${
    on
      ? 'bg-sky-500/20 border-sky-400/50 text-sky-300'
      : 'border-transparent hover:bg-[var(--ws-hover)] text-[var(--ws-muted)] hover:text-[var(--ws-text)]'
  }`;

/**
 * Modular bottom CAD Blueprint status bar displaying live tool/document metrics,
 * cursor coordinates, interactive drafting aid toggles (Rulers/Grid/Snap/Polar/OSNAP),
 * theme cycle, and zoom controls.
 */
export const DraftingStatusBar: React.FC<DraftingStatusBarProps> = ({
  activeTool,
  docWidth,
  docHeight,
  dpi = 300,
  bitDepth = 8,
  layerCount = 0,
  estDocSizeMb,
  cursorCoords,
  showRulers,
  onToggleRulers,
  showGrid,
  onToggleGrid,
  snapToGuides,
  onToggleSnapToGuides,
  snapModes,
  onTogglePolar,
  onToggleOsnap,
  theme,
  onCycleTheme,
  zoom,
  hasActiveDoc,
  onZoomChange,
  onResetZoom,
  language = 'en',
}) => (
  <footer
    data-testid="drafting-status-bar"
    className="h-7 px-2 sm:px-3 border-t border-[var(--ws-border)] bg-[var(--ws-header)] flex items-center justify-between gap-2 text-[10px] text-[var(--ws-muted)] shrink-0 overflow-hidden"
  >
    <div className="flex items-center gap-1.5 sm:gap-2 flex-1 min-w-0 font-mono-nums whitespace-nowrap overflow-hidden">
      <span className="text-[var(--ws-text)] capitalize font-medium truncate">
        {activeTool.replace(/-/g, ' ')}
      </span>
      {hasActiveDoc && docWidth !== null && docHeight !== null && (
        <>
          <span aria-hidden="true" className="hidden sm:inline">·</span>
          <span className="hidden sm:inline shrink-0">{docWidth}×{docHeight}</span>
        </>
      )}
      <span aria-hidden="true" className="hidden md:inline">·</span>
      <span className="hidden md:inline shrink-0">
        X:{formatCursorCoordinate(cursorCoords?.x)} Y:{formatCursorCoordinate(cursorCoords?.y)}
      </span>
      {hasActiveDoc && (
        <>
          <span aria-hidden="true" className="hidden lg:inline">·</span>
          <span className="hidden lg:inline shrink-0">{dpi} DPI</span>
          <span aria-hidden="true" className="hidden lg:inline">·</span>
          <span className="hidden lg:inline shrink-0">RGB/{bitDepth}</span>
          <span aria-hidden="true" className="hidden xl:inline">·</span>
          <span className="hidden xl:inline shrink-0">{estDocSizeMb} MB</span>
          <span aria-hidden="true" className="hidden xl:inline">·</span>
          <span className="hidden xl:inline shrink-0">
            {layerCount} {translate(language, 'drafting.layers').toLowerCase()}
          </span>
        </>
      )}
    </div>

    <div className="flex items-center gap-1 shrink-0 whitespace-nowrap">
      <button
        type="button"
        aria-label="Toggle Rulers"
        aria-pressed={showRulers}
        onClick={onToggleRulers}
        title="Toggle Rulers (Ctrl+R)"
        className={statusToggleCls(showRulers)}
      >
        <Ruler className="w-3 h-3" />
        <span className="hidden lg:inline">{translate(language, 'drafting.rulers')}</span>
      </button>
      <button
        type="button"
        aria-label="Toggle Grid"
        aria-pressed={showGrid}
        onClick={onToggleGrid}
        title="Toggle Grid (Ctrl+')"
        className={statusToggleCls(showGrid)}
      >
        <Grid3x3 className="w-3 h-3" />
        <span className="hidden lg:inline">{translate(language, 'drafting.grid')}</span>
      </button>
      <button
        type="button"
        aria-label="Toggle Snap"
        aria-pressed={snapToGuides}
        onClick={onToggleSnapToGuides}
        title="Toggle Snap to Grid & Guides"
        className={statusToggleCls(snapToGuides)}
      >
        <Magnet className="w-3 h-3" />
        <span className="hidden lg:inline">{translate(language, 'drafting.snap')}</span>
      </button>
      <button
        type="button"
        aria-label="Toggle Polar Tracking"
        aria-pressed={snapModes.polar}
        onClick={onTogglePolar}
        title="Toggle Polar Angle Tracking"
        className={`hidden sm:flex ${statusToggleCls(snapModes.polar)}`}
      >
        <Compass className="w-3 h-3" />
        <span className="hidden xl:inline">{translate(language, 'drafting.polar')}</span>
      </button>
      <button
        type="button"
        aria-label="Toggle Object Snap"
        aria-pressed={snapModes.endpoint}
        onClick={onToggleOsnap}
        title="Toggle Object Snap (OSNAP)"
        className={`hidden sm:flex ${statusToggleCls(snapModes.endpoint)}`}
      >
        <Crosshair className="w-3 h-3" />
        <span className="hidden xl:inline">{translate(language, 'drafting.osnap')}</span>
      </button>
      <button
        type="button"
        aria-label="Switch Theme"
        onClick={onCycleTheme}
        title={`Theme: ${theme} (click to cycle)`}
        className="p-1 lg:px-1.5 lg:py-0.5 rounded-[4px] flex items-center gap-1 hover:bg-[var(--ws-hover)] capitalize shrink-0 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-sky-400"
      >
        {theme === 'light' ? <Sun className="w-3 h-3" /> : <Moon className="w-3 h-3" />}
        <span className="hidden lg:inline">{theme}</span>
      </button>
      <span aria-hidden="true" className="hidden sm:inline text-[var(--ws-border-strong)]">|</span>
      <div className="flex items-center gap-0.5 font-mono-nums shrink-0">
        <button
          type="button"
          aria-label="Zoom Out"
          disabled={!hasActiveDoc}
          onClick={() => onZoomChange(clampZoomLevel(zoom / 1.25))}
          className="px-1 rounded-[4px] hover:bg-[var(--ws-hover)] disabled:opacity-35 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-sky-400"
        >
          -
        </button>
        <button
          type="button"
          title="Reset zoom to 100% (Ctrl+0)"
          disabled={!hasActiveDoc}
          onClick={onResetZoom}
          className="w-9 text-center text-[var(--ws-text)] hover:text-sky-400 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-sky-400 rounded-[4px]"
        >
          {Math.round(zoom * 100)}%
        </button>
        <button
          type="button"
          aria-label="Zoom In"
          disabled={!hasActiveDoc}
          onClick={() => onZoomChange(clampZoomLevel(zoom * 1.25))}
          className="px-1 rounded-[4px] hover:bg-[var(--ws-hover)] disabled:opacity-35 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-sky-400"
        >
          +
        </button>
      </div>
    </div>
  </footer>
);
