import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useModalEscape } from '../hooks/useModalEscape';
import { useAccessibleDialog } from '../hooks/useAccessibleDialog';
import {
  Command,
  CornerDownLeft,
  Download,
  Eye,
  FileText,
  Layers,
  LayoutGrid,
  Search,
  Settings,
  Sparkles,
  Wrench,
  X,
} from 'lucide-react';
import { useEditor } from '../state/EditorContext';
import { translate } from '../i18n/translations';
import { RightPanelTab, ToolId } from '../types/editor';
import { openUniversalOpenDialog, openUniversalSaveDialog } from './UniversalFileDialog';
import { VISION_SIM_PRESETS } from '../services/visionSim';
import { SOCIAL_SAFE_ZONE_PRESETS } from '../services/socialSafeZones';
import {
  BUILTIN_WORKSPACE_PROFILES,
  loadCustomWorkspaceProfiles,
} from '../services/workspaceProfilesStore';

export interface PaletteCommand {
  id: string;
  label: string;
  category: 'Actions' | 'Modals' | 'Panels' | 'Tools' | 'Presets';
  keywords: string;
  shortcut?: string;
  run: () => void;
}

export function filterPaletteCommands(
  commands: PaletteCommand[],
  query: string
): PaletteCommand[] {
  const q = query.trim().toLowerCase();
  if (!q) return commands;
  const tokens = q.split(/\s+/).filter(Boolean);
  return commands
    .map((cmd) => {
      const label = cmd.label.toLowerCase();
      const haystack = `${label} ${cmd.category.toLowerCase()} ${cmd.keywords.toLowerCase()}`;
      if (!tokens.every((t) => haystack.includes(t))) return null;
      let score = 0;
      if (label === q) score += 100;
      else if (label.startsWith(q)) score += 60;
      else if (label.includes(q)) score += 30;
      if (cmd.category === 'Actions' || cmd.category === 'Modals') score += 5;
      return { cmd, score };
    })
    .filter((item): item is { cmd: PaletteCommand; score: number } => item !== null)
    .sort((a, b) => b.score - a.score)
    .map((item) => item.cmd);
}

const TOOL_ENTRIES: Array<{ id: ToolId; label: string; key?: string }> = [
  { id: 'move', label: 'Move Tool', key: 'V' },
  { id: 'marquee', label: 'Rectangular Marquee', key: 'M' },
  { id: 'lasso', label: 'Lasso Select', key: 'L' },
  { id: 'magic-wand', label: 'Magic Wand', key: 'W' },
  { id: 'crop', label: 'Crop Tool', key: 'C' },
  { id: 'eyedropper', label: 'Eyedropper', key: 'I' },
  { id: 'brush', label: 'Brush Tool', key: 'B' },
  { id: 'pencil', label: 'Pencil Tool', key: 'N' },
  { id: 'eraser', label: 'Eraser Tool', key: 'E' },
  { id: 'clone-stamp', label: 'Clone Stamp', key: 'S' },
  { id: 'healing', label: 'Healing Brush', key: 'J' },
  { id: 'retouch', label: 'Blur / Soften Retouch', key: 'R' },
  { id: 'sharpen', label: 'Sharpen Brush', key: 'Y' },
  { id: 'dodge-burn', label: 'Dodge / Burn / Sponge', key: 'O' },
  { id: 'gradient', label: 'Gradient Fill', key: 'G' },
  { id: 'paint-bucket', label: 'Paint Bucket', key: 'K' },
  { id: 'pen', label: 'Pen Path', key: 'P' },
  { id: 'shape', label: 'Shape Tool', key: 'U' },
  { id: 'text', label: 'Text Tool', key: 'T' },
  { id: 'hand', label: 'Hand Pan', key: 'H' },
  { id: 'zoom', label: 'Zoom Tool', key: 'Z' },
];

const PANEL_ENTRIES: Array<{ id: RightPanelTab; label: string }> = [
  { id: 'layers', label: 'Layers Panel' },
  { id: 'properties', label: 'Properties Panel' },
  { id: 'adjustments', label: 'Adjustments & Color Wheels' },
  { id: 'presets', label: 'Presets Panel' },
  { id: 'color', label: 'Color, Harmony & WCAG Contrast' },
  { id: 'history', label: 'History Panel' },
  { id: 'navigator', label: 'Navigator Panel' },
  { id: 'channels', label: 'Channels Panel' },
  { id: 'paths', label: 'Paths Panel' },
  { id: 'actions', label: 'Actions Panel' },
  { id: 'info', label: 'Info Panel' },
  { id: 'notes', label: 'Notes & Client Proofing Panel' },
  { id: 'timeline', label: 'Timeline Panel' },
  { id: 'ai-assistant', label: 'Smart Tools Panel' },
];

interface CommandPaletteModalProps {
  open: boolean;
  onClose: () => void;
  onOpenComparisonLab: () => void;
}

export const CommandPaletteModal: React.FC<CommandPaletteModalProps> = ({
  open,
  onClose,
  onOpenComparisonLab,
}) => {
  const ed = useEditor();
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);
  useModalEscape(open, onClose);
  const dialogRef = useAccessibleDialog<HTMLDivElement>(open);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setSelectedIndex(0);
    const id = window.setTimeout(() => inputRef.current?.focus(), 20);
    return () => window.clearTimeout(id);
  }, [open]);

  const commands = useMemo<PaletteCommand[]>(() => {
    const items: PaletteCommand[] = [
      {
        id: 'act-compare-lab',
        label: 'Open Multi-View Comparison Lab (2-Up / 4-Up)',
        category: 'Modals',
        keywords: 'compare split grid preset snapshot zoom sync lab before after',
        run: () => onOpenComparisonLab(),
      },
      {
        id: 'act-export-proof',
        label: 'Export Client Proofing Review Sheet (HTML)',
        category: 'Actions',
        keywords: 'proof review notes annotations client html print report signoff',
        run: () => {
          window.dispatchEvent(new CustomEvent('photomaster-export-proof-sheet'));
        },
      },
      {
        id: 'act-open-file',
        label: 'Open File from Device…',
        category: 'Actions',
        keywords: 'import load image psd raw pmd',
        shortcut: 'Ctrl+O',
        run: () => openUniversalOpenDialog(),
      },
      {
        id: 'act-save-doc',
        label: 'Save Project…',
        category: 'Actions',
        keywords: 'save pmd project',
        shortcut: 'Ctrl+S',
        run: () => openUniversalSaveDialog(),
      },
      {
        id: 'act-undo',
        label: 'Undo Last Change',
        category: 'Actions',
        keywords: 'step back revert',
        shortcut: 'Ctrl+Z',
        run: () => ed.undo(),
      },
      {
        id: 'act-redo',
        label: 'Redo Change',
        category: 'Actions',
        keywords: 'step forward',
        shortcut: 'Ctrl+Shift+Z',
        run: () => ed.redo(),
      },
      {
        id: 'act-reset-all',
        label: 'Reset All Adjustments',
        category: 'Actions',
        keywords: 'clear revert original',
        shortcut: 'Shift+Backspace',
        run: () => ed.resetAllEdits(),
      },
      {
        id: 'act-toggle-rulers',
        label: 'Toggle Rulers & Guides',
        category: 'Actions',
        keywords: 'measure snap grid drafting',
        shortcut: 'Ctrl+R',
        run: () => ed.setShowRulers(!ed.showRulers),
      },
      {
        id: 'act-toggle-split',
        label: 'Toggle Before / After Split',
        category: 'Actions',
        keywords: 'compare original preview',
        shortcut: '\\',
        run: () => ed.setComparisonMode('fullscreen'),
      },
      {
        id: 'act-zoom-fit',
        label: 'Reset Zoom & Pan (100%)',
        category: 'Actions',
        keywords: 'fit screen center view',
        shortcut: 'Ctrl+0',
        run: () => {
          ed.setZoom(1);
          ed.setPan({ x: 0, y: 0 });
        },
      },
      {
        id: 'modal-export',
        label: 'Export Photograph…',
        category: 'Modals',
        keywords: 'png jpeg webp pdf psd download presets',
        shortcut: 'Ctrl+E',
        run: () => ed.setExportModalOpen(true),
      },
      {
        id: 'modal-print',
        label: 'Print & Prepress Studio…',
        category: 'Modals',
        keywords: 'pdf contact sheet icc bleed crop marks',
        shortcut: 'Ctrl+P',
        run: () => ed.setPrintModalOpen(true),
      },
      {
        id: 'modal-batch',
        label: 'Batch Process Studio…',
        category: 'Modals',
        keywords: 'bulk resize watermark convert multiple',
        run: () => ed.setBatchModalOpen(true),
      },
      {
        id: 'modal-settings',
        label: 'Studio Settings…',
        category: 'Modals',
        keywords: 'preferences language theme gpu storage recovery',
        run: () => ed.setSettingsModalOpen(true),
      },
      {
        id: 'modal-shortcuts',
        label: 'Keyboard Shortcuts & Cheat Sheet…',
        category: 'Modals',
        keywords: 'hotkeys remap html download',
        shortcut: '?',
        run: () => ed.setShortcutsModalOpen(true),
      },
      {
        id: 'modal-raw',
        label: 'Camera RAW Develop Studio…',
        category: 'Modals',
        keywords: 'dng cr2 nef raw negative develop',
        run: () => ed.setRawDevelopModalOpen(true),
      },
      {
        id: 'modal-select-mask',
        label: 'Select & Mask Studio…',
        category: 'Modals',
        keywords: 'hair edge refine cutout matte',
        run: () => ed.setSelectAndMaskModalOpen(true),
      },
      {
        id: 'modal-mockup-3d',
        label: '3D Product Mockup Studio…',
        category: 'Modals',
        keywords: 'three render scene perspective',
        run: () => ed.setMockup3dModalOpen(true),
      },
      {
        id: 'modal-new-doc',
        label: 'New Blank Document…',
        category: 'Modals',
        keywords: 'canvas create width height artboard',
        shortcut: 'Ctrl+N',
        run: () => ed.setNewDocModalOpen(true),
      },
    ];

    for (const p of PANEL_ENTRIES) {
      items.push({
        id: `panel-${p.id}`,
        label: `Show ${p.label}`,
        category: 'Panels',
        keywords: `panel open focus ${p.id}`,
        run: () => {
          ed.setRightPanelCollapsed(false);
          ed.setRightPanelTab(p.id);
        },
      });
    }

    for (const t of TOOL_ENTRIES) {
      items.push({
        id: `tool-${t.id}`,
        label: t.label,
        category: 'Tools',
        keywords: `tool select ${t.id}`,
        shortcut: t.key,
        run: () => ed.setActiveTool(t.id),
      });
    }

    for (const preset of ed.allPresets.slice(0, 80)) {
      items.push({
        id: `preset-${preset.id}`,
        label: `Apply Preset: ${preset.name}`,
        category: 'Presets',
        keywords: `look filter grade ${preset.category} ${preset.tags?.join(' ') ?? ''}`,
        run: () => ed.applyPreset(preset.id),
      });
    }

    for (const sim of VISION_SIM_PRESETS) {
      items.push({
        id: `vision-${sim.id}`,
        label:
          sim.id === 'none'
            ? 'Vision Proofing: Reset Normal Vision'
            : `Vision Proofing: ${sim.label}`,
        category: 'Actions',
        keywords: `color blind blindness accessibility protanopia deuteranopia tritanopia achromatopsia grayscale proof ${sim.id}`,
        run: () => {
          window.dispatchEvent(
            new CustomEvent('photomaster-set-vision-sim', { detail: sim.id })
          );
        },
      });
    }

    for (const zone of SOCIAL_SAFE_ZONE_PRESETS) {
      items.push({
        id: `safezone-${zone.id}`,
        label:
          zone.id === 'none'
            ? 'Safe Zone Overlay: Hide Guide'
            : `Safe Zone Overlay: ${zone.label} (${zone.aspectRatio})`,
        category: 'Actions',
        keywords: `social media safe zone guide instagram reels story tiktok youtube linkedin twitter x banner header crop ${zone.id}`,
        run: () => {
          window.dispatchEvent(
            new CustomEvent('photomaster-set-safe-zone', { detail: zone.id })
          );
        },
      });
    }

    items.push(
      {
        id: 'clip-shadows-on',
        label: 'Exposure Clipping: Show Crushed Shadows (Blue)',
        category: 'Actions',
        keywords: 'exposure clipping shadows black crushed overlay warning histogram blue',
        run: () => {
          window.dispatchEvent(
            new CustomEvent('photomaster-set-clipping-preview', {
              detail: { shadows: true },
            })
          );
        },
      },
      {
        id: 'clip-highlights-on',
        label: 'Exposure Clipping: Show Blown Highlights (Red)',
        category: 'Actions',
        keywords: 'exposure clipping highlights white blown overexposed overlay warning histogram red',
        run: () => {
          window.dispatchEvent(
            new CustomEvent('photomaster-set-clipping-preview', {
              detail: { highlights: true },
            })
          );
        },
      },
      {
        id: 'clip-both-on',
        label: 'Exposure Clipping: Show Shadows & Highlights',
        category: 'Actions',
        keywords: 'exposure clipping both zebra warning overlay shadows highlights',
        run: () => {
          window.dispatchEvent(
            new CustomEvent('photomaster-set-clipping-preview', {
              detail: { shadows: true, highlights: true },
            })
          );
        },
      },
      {
        id: 'clip-off',
        label: 'Exposure Clipping: Hide Warnings',
        category: 'Actions',
        keywords: 'exposure clipping off hide clear reset warning overlay',
        run: () => {
          window.dispatchEvent(
            new CustomEvent('photomaster-set-clipping-preview', {
              detail: { shadows: false, highlights: false },
            })
          );
        },
      }
    );

    const workspaceProfiles = [
      ...BUILTIN_WORKSPACE_PROFILES,
      ...loadCustomWorkspaceProfiles(),
    ];
    for (const profile of workspaceProfiles) {
      items.push({
        id: `workspace-profile-${profile.id}`,
        label: `Workspace Profile: ${profile.name}`,
        category: 'Actions',
        keywords: `workspace layout profile desk preset ${profile.name} ${profile.description}`,
        run: () => {
          ed.setPlatformMode(profile.platformMode);
          ed.setShowLeftToolbar(profile.showLeftToolbar);
          ed.setShowBottomFilmstrip(profile.showBottomFilmstrip);
          ed.setRightPanelCollapsed(false);
          ed.setRightPanelTab(profile.rightPanelTab);
          if (profile.visionMode) {
            window.dispatchEvent(
              new CustomEvent('photomaster-set-vision-sim', { detail: profile.visionMode })
            );
          }
          if (profile.safeZoneId) {
            window.dispatchEvent(
              new CustomEvent('photomaster-set-safe-zone', { detail: profile.safeZoneId })
            );
          }
          ed.showToast(`Applied workspace profile "${profile.name}"`);
        },
      });
    }

    return items;
  }, [ed, onOpenComparisonLab]);

  const matches = useMemo(
    () => filterPaletteCommands(commands, query).slice(0, 40),
    [commands, query]
  );

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  useEffect(() => {
    if (!open) return;
    const activeEl = listRef.current?.querySelector<HTMLElement>(`[data-idx="${selectedIndex}"]`);
    activeEl?.scrollIntoView?.({ block: 'nearest' });
  }, [open, selectedIndex]);

  if (!open) return null;

  const execute = (cmd?: PaletteCommand) => {
    if (!cmd) return;
    onClose();
    cmd.run();
  };

  const renderCategoryIcon = (cat: PaletteCommand['category']) => {
    switch (cat) {
      case 'Modals':
        return <LayoutGrid className="w-3.5 h-3.5 text-sky-400" />;
      case 'Panels':
        return <Layers className="w-3.5 h-3.5 text-cyan-400" />;
      case 'Tools':
        return <Wrench className="w-3.5 h-3.5 text-amber-400" />;
      case 'Presets':
        return <Sparkles className="w-3.5 h-3.5 text-violet-400" />;
      default:
        return <Command className="w-3.5 h-3.5 text-sky-300" />;
    }
  };

  return (
    <div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-label={translate(ed.language, 'modal.commandPalette')}
      onClick={onClose}
      className="fixed inset-0 z-[70] bg-black/65 backdrop-blur-xs flex items-start justify-center pt-[12vh] px-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.preventDefault();
            onClose();
          } else if (e.key === 'ArrowDown') {
            e.preventDefault();
            setSelectedIndex((i) => Math.min(matches.length - 1, i + 1));
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setSelectedIndex((i) => Math.max(0, i - 1));
          } else if (e.key === 'Enter' && matches[selectedIndex]) {
            e.preventDefault();
            execute(matches[selectedIndex]);
          }
        }}
        className="w-full max-w-xl rounded-2xl bg-[#0b1623] border border-[#1c334c] shadow-2xl overflow-hidden text-slate-100"
      >
        <div className="flex items-center gap-2.5 px-4 py-3 border-b border-[#1c334c] bg-[#0e1c2c]">
          <Search className="w-4 h-4 text-sky-400 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search tools, presets, panels, modals, or actions…"
            aria-label={translate(ed.language, 'modal.commandSearch')}
            className="flex-1 bg-transparent text-sm text-slate-100 placeholder:text-slate-400 focus:outline-none"
          />
          <kbd className="hidden sm:inline-flex px-1.5 py-0.5 rounded bg-[#050b12] border border-[#1c334c] text-[10px] font-mono-nums text-slate-400">
            ESC
          </kbd>
          <button
            type="button"
            onClick={onClose}
            aria-label={translate(ed.language, 'modal.close')}
            className="p-1 rounded-lg hover:bg-[#1c334c]/60 text-slate-400 hover:text-slate-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div ref={listRef} role="listbox" className="max-h-[55vh] overflow-y-auto divide-y divide-[#1c334c]/40">
          {matches.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-400 space-y-1">
              <Eye className="w-5 h-5 mx-auto opacity-50" />
              <div>No commands match “{query}”.</div>
            </div>
          ) : (
            matches.map((cmd, idx) => {
              const active = idx === selectedIndex;
              return (
                <button
                  key={cmd.id}
                  type="button"
                  role="option"
                  aria-selected={active}
                  data-idx={idx}
                  onMouseEnter={() => setSelectedIndex(idx)}
                  onClick={() => execute(cmd)}
                  className={`w-full px-4 py-2.5 flex items-center justify-between gap-3 text-left transition-colors ${
                    active ? 'bg-[#0284c7]/25 text-white' : 'text-slate-200 hover:bg-[#1c334c]/40'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {renderCategoryIcon(cmd.category)}
                    <div className="min-w-0">
                      <div className="text-xs font-medium truncate">{cmd.label}</div>
                      <div className="text-[10px] text-slate-400">{cmd.category}</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {cmd.shortcut && (
                      <kbd className="px-1.5 py-0.5 rounded bg-[#050b12] border border-[#1c334c] font-mono-nums text-[10px] text-sky-300">
                        {cmd.shortcut}
                      </kbd>
                    )}
                    {active && <CornerDownLeft className="w-3.5 h-3.5 text-sky-400" />}
                  </div>
                </button>
              );
            })
          )}
        </div>

        <div className="px-4 py-2 border-t border-[#1c334c] bg-[#050b12] flex items-center justify-between text-[10px] text-slate-400">
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1">
              <FileText className="w-3 h-3 text-sky-400" /> {matches.length} results
            </span>
            <span>↑↓ navigate · ↵ run</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1">
              <Settings className="w-3 h-3" /> Ctrl+K
            </span>
            <span className="inline-flex items-center gap-1">
              <Download className="w-3 h-3" /> 100% Offline
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
