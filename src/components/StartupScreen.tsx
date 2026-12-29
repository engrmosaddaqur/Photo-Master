import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Clock,
  FilePlus2,
  FolderOpen,
  Image as ImageIcon,
  Images,
  LayoutGrid,
  List,
  Search,
  SlidersHorizontal,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEditor } from '../state/EditorContext';
import { BRAND_EMBLEM_URL, SAMPLE_PHOTOS } from '../services/samplePhotos';
import { DESIGN_TEMPLATES } from '../templates/catalog';
import { PhotoDocument, TemplateDefinition } from '../types/editor';
import { openUniversalOpenDialog } from './UniversalFileDialog';

type StartupTab = 'recent' | 'templates' | 'samples';

interface BlankQuickStart {
  id: string;
  name: string;
  subtitle: string;
  width: number;
  height: number;
  fill: 'white' | 'dark' | 'transparent';
  sheetClass: string;
}

const BLANK_QUICK_STARTS: BlankQuickStart[] = [
  {
    id: 'qs-square',
    name: 'Untitled-1.pmd',
    subtitle: 'Square Social · 1080×1080',
    width: 1080,
    height: 1080,
    fill: 'white',
    sheetClass: 'aspect-square h-[82%]',
  },
  {
    id: 'qs-hd',
    name: 'Canvas HD.pmd',
    subtitle: 'Widescreen · 1920×1080',
    width: 1920,
    height: 1080,
    fill: 'white',
    sheetClass: 'aspect-[16/9] w-[84%]',
  },
  {
    id: 'qs-a4',
    name: 'A4 Print.pmd',
    subtitle: 'Print 300 DPI · 2480×3508',
    width: 2480,
    height: 3508,
    fill: 'white',
    sheetClass: 'aspect-[210/297] h-[84%]',
  },
  {
    id: 'qs-story',
    name: 'Portrait Story.pmd',
    subtitle: 'Vertical · 1080×1920',
    width: 1080,
    height: 1920,
    fill: 'white',
    sheetClass: 'aspect-[9/16] h-[84%]',
  },
  {
    id: 'qs-thumb',
    name: 'Video Thumb.pmd',
    subtitle: 'YouTube · 1280×720',
    width: 1280,
    height: 720,
    fill: 'dark',
    sheetClass: 'aspect-[16/9] w-[84%]',
  },
];

const TEMPLATE_SAMPLE_INDEX: Record<string, number> = {
  'tpl-ig-editorial': 3,
  'tpl-yt-creator': 4,
  'tpl-fb-cover': 1,
  'tpl-poster-exhibition': 0,
  'tpl-promo-product': 2,
  'tpl-banner-sale': 3,
  'tpl-business-card': 0,
  'tpl-invitation-wed': 1,
  'tpl-collage-duo': 4,
  'tpl-profile-avatar': 0,
};

function formatRecentDate(ts?: number): string {
  if (!ts) return 'Saved locally';
  try {
    return new Date(ts).toLocaleString(undefined, {
      day: 'numeric',
      month: 'short',
      hour: 'numeric',
      minute: '2-digit',
    });
  } catch {
    return 'Saved locally';
  }
}

function getFileFormat(name: string): string {
  const parts = name.split('.');
  const ext = parts.length > 1 ? parts[parts.length - 1].toUpperCase() : 'PMD';
  return ext.length <= 6 ? ext : 'PMD';
}

interface TemplatePreviewCardProps {
  tpl: TemplateDefinition;
  onSelect: (tpl: TemplateDefinition) => void;
}

const TemplatePreviewArt: React.FC<{ tpl: TemplateDefinition }> = ({ tpl }) => {
  const sampleIdx = TEMPLATE_SAMPLE_INDEX[tpl.id] ?? 0;
  const sample = SAMPLE_PHOTOS[sampleIdx] ?? SAMPLE_PHOTOS[0];
  const isWide = tpl.width / tpl.height >= 1.7;
  const isTall = tpl.height / tpl.width >= 1.15;
  const isSquare = !isWide && !isTall && Math.abs(tpl.width - tpl.height) / tpl.width < 0.12;

  if (tpl.layoutStyle === 'minimal-card' && tpl.id === 'tpl-business-card') {
    return (
      <div className="w-[86%] aspect-[1050/600] shadow-md rounded-[2px] overflow-hidden flex bg-white text-zinc-900">
        <div
          className="w-[34%] flex flex-col items-center justify-center p-2 shrink-0"
          style={{ backgroundColor: '#0c1629' }}
        >
          <div
            className="w-8 h-8 rounded-full flex items-center justify-center text-[9px] font-bold text-white shadow-inner"
            style={{ backgroundColor: '#0ea5e9' }}
          >
            PM
          </div>
        </div>
        <div className="flex-1 p-2.5 flex flex-col justify-center min-w-0">
          <div className="text-[10px] font-display font-bold tracking-tight text-zinc-900 truncate">
            Mosaddaq Studio
          </div>
          <div className="text-[6.5px] text-zinc-500 truncate mt-0.5">
            Creative Director · Photo &amp; Brand
          </div>
          <div className="mt-2 h-[1px] w-10 bg-sky-500/70" />
          <div className="mt-1.5 text-[5.5px] font-mono-nums text-zinc-400 space-y-0.5 truncate">
            <div>studio@photomaster.local</div>
            <div>300 DPI · CMYK Ready</div>
          </div>
        </div>
      </div>
    );
  }

  if (tpl.layoutStyle === 'avatar-ring') {
    return (
      <div
        className="w-[64%] aspect-square rounded-[4px] shadow-md relative overflow-hidden flex flex-col items-center justify-center p-2"
        style={{ backgroundColor: tpl.backgroundColor }}
      >
        <div
          className="w-[66%] aspect-square rounded-full overflow-hidden ring-2 shadow-lg"
          style={{ borderColor: tpl.accentColor, boxShadow: `0 0 0 2px ${tpl.accentColor}` }}
        >
          <img
            src={sample.url}
            alt={tpl.name}
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover object-[50%_20%]"
          />
        </div>
        <div className="mt-1.5 text-[6px] font-semibold tracking-wider text-white/90 uppercase truncate max-w-full">
          {tpl.headline}
        </div>
      </div>
    );
  }

  if (tpl.layoutStyle === 'collage-grid') {
    const secondSample = SAMPLE_PHOTOS[(sampleIdx + 1) % SAMPLE_PHOTOS.length] ?? sample;
    return (
      <div
        className="h-[88%] aspect-[4/5] rounded-[2px] shadow-md overflow-hidden relative p-1.5 flex flex-col gap-1"
        style={{ backgroundColor: '#ffffff' }}
      >
        <div className="flex-1 grid grid-cols-2 gap-1 min-h-0">
          <div className="overflow-hidden bg-zinc-200">
            <img src={sample.url} alt="" referrerPolicy="no-referrer" className="w-full h-full object-cover" />
          </div>
          <div className="overflow-hidden bg-zinc-200">
            <img src={secondSample.url} alt="" referrerPolicy="no-referrer" className="w-full h-full object-cover" />
          </div>
        </div>
        <div className="px-1 py-0.5 flex items-center justify-between text-zinc-900">
          <span className="text-[7px] font-display font-bold tracking-tight truncate">{tpl.headline}</span>
          <span className="text-[5.5px] font-mono-nums text-zinc-500 shrink-0">04</span>
        </div>
      </div>
    );
  }

  if (isWide) {
    return (
      <div
        className="w-[88%] aspect-[16/6.5] rounded-[2px] shadow-md overflow-hidden relative flex"
        style={{ backgroundColor: tpl.backgroundColor }}
      >
        <img
          src={sample.url}
          alt={tpl.name}
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover opacity-55"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#090d16]/95 via-[#090d16]/75 to-transparent" />
        <div className="relative z-10 flex-1 p-2.5 flex flex-col justify-center min-w-0">
          <div className="text-[5.5px] font-mono-nums tracking-wider uppercase" style={{ color: tpl.accentColor }}>
            {tpl.badgeText}
          </div>
          <div className="text-[9.5px] font-display font-bold text-white leading-tight mt-0.5 line-clamp-2">
            {tpl.headline}
          </div>
          <div className="text-[6px] text-white/75 truncate mt-0.5">{tpl.subheadline}</div>
        </div>
      </div>
    );
  }

  if (isTall) {
    return (
      <div
        className="h-[88%] aspect-[3/4] rounded-[2px] shadow-md overflow-hidden relative flex flex-col"
        style={{ backgroundColor: tpl.backgroundColor }}
      >
        <img
          src={sample.url}
          alt={tpl.name}
          referrerPolicy="no-referrer"
          className="w-full h-[64%] object-cover object-[50%_22%]"
        />
        <div
          className="flex-1 p-2 flex flex-col justify-between text-white"
          style={{ backgroundColor: tpl.backgroundColor }}
        >
          <div className="text-[5.5px] font-mono-nums tracking-wider uppercase" style={{ color: tpl.accentColor }}>
            {tpl.badgeText}
          </div>
          <div>
            <div className="text-[8.5px] font-display font-bold leading-tight truncate">{tpl.headline}</div>
            <div className="text-[5.5px] text-white/70 truncate mt-0.5">{tpl.subheadline}</div>
          </div>
        </div>
      </div>
    );
  }

  // Square / 16:9 editorial & YouTube thumbnail cards
  return (
    <div
      className={`${isSquare ? 'h-[86%] aspect-square' : 'w-[86%] aspect-[16/9]'} rounded-[2px] shadow-md overflow-hidden relative flex flex-col justify-end`}
      style={{ backgroundColor: tpl.backgroundColor }}
    >
      <img
        src={sample.url}
        alt={tpl.name}
        referrerPolicy="no-referrer"
        className="absolute inset-0 w-full h-full object-cover"
      />
      <div className="absolute inset-0 bg-gradient-to-t from-black/88 via-black/35 to-transparent" />
      <div className="relative z-10 p-2 text-white min-w-0">
        <div className="text-[5.5px] font-mono-nums tracking-wider uppercase" style={{ color: tpl.accentColor }}>
          {tpl.badgeText}
        </div>
        <div className="text-[9px] font-display font-bold leading-tight truncate">{tpl.headline}</div>
        <div className="text-[5.5px] text-white/80 truncate">{tpl.subheadline}</div>
      </div>
    </div>
  );
};

const TemplateCard: React.FC<TemplatePreviewCardProps> = ({ tpl, onSelect }) => (
  <motion.button
    type="button"
    whileHover={{ y: -2 }}
    whileTap={{ scale: 0.985 }}
    transition={{ type: 'spring', stiffness: 460, damping: 32 }}
    onClick={() => onSelect(tpl)}
    className="group text-left rounded-lg overflow-hidden border border-[var(--ws-border)] bg-[var(--ws-surface)] hover:border-sky-500/80 transition-colors flex flex-col focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
  >
    <div className="aspect-[16/10] w-full bg-[#f4f5f7] dark:bg-[#e9ecf0] flex items-center justify-center p-2.5 overflow-hidden relative">
      <TemplatePreviewArt tpl={tpl} />
    </div>
    <div className="px-3.5 py-2.5 flex-1 flex flex-col justify-between gap-0.5 border-t border-[var(--ws-border)] min-w-0">
      <div className="text-xs font-semibold text-[var(--ws-text)] truncate group-hover:text-sky-400 transition-colors">
        {tpl.name}
      </div>
      <div className="text-[11px] text-[var(--ws-muted)] truncate font-mono-nums">
        {tpl.category} · {tpl.width}×{tpl.height}
      </div>
    </div>
  </motion.button>
);

interface RecentCardItem {
  id: string;
  doc: PhotoDocument;
  isOpenInSession: boolean;
  isActiveDoc: boolean;
}

interface StartupScreenProps {
  onOpenWorkspaceManager: () => void;
}

export const StartupScreen: React.FC<StartupScreenProps> = ({ onOpenWorkspaceManager }) => {
  const ed = useEditor();
  const [activeTab, setActiveTab] = useState<StartupTab>('recent');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [isDragOver, setIsDragOver] = useState(false);
  const importInputRef = useRef<HTMLInputElement | null>(null);

  const normalizedQuery = searchQuery.trim().toLowerCase();

  // Combine active session documents and locally saved projects (deduped by id)
  const allRecentItems = useMemo<RecentCardItem[]>(() => {
    const items: RecentCardItem[] = [];
    const seen = new Set<string>();
    for (const doc of ed.documents) {
      seen.add(doc.id);
      items.push({
        id: doc.id,
        doc,
        isOpenInSession: true,
        isActiveDoc: ed.activeDoc?.id === doc.id,
      });
    }
    for (const proj of ed.savedProjects) {
      if (seen.has(proj.id)) continue;
      seen.add(proj.id);
      items.push({
        id: proj.id,
        doc: proj,
        isOpenInSession: false,
        isActiveDoc: false,
      });
    }
    return items;
  }, [ed.documents, ed.activeDoc?.id, ed.savedProjects]);

  const filteredRecentItems = useMemo(() => {
    if (!normalizedQuery) return allRecentItems;
    return allRecentItems.filter((item) => item.doc.name.toLowerCase().includes(normalizedQuery));
  }, [allRecentItems, normalizedQuery]);

  const filteredBlankStarts = useMemo(() => {
    if (!normalizedQuery) return BLANK_QUICK_STARTS;
    return BLANK_QUICK_STARTS.filter(
      (b) =>
        b.name.toLowerCase().includes(normalizedQuery) ||
        b.subtitle.toLowerCase().includes(normalizedQuery)
    );
  }, [normalizedQuery]);

  const templateCategories = useMemo(
    () => ['All', ...Array.from(new Set(DESIGN_TEMPLATES.map((t) => t.category)))],
    []
  );

  const filteredTemplates = useMemo(() => {
    return DESIGN_TEMPLATES.filter((tpl) => {
      if (activeTab === 'templates' && selectedCategory !== 'All' && tpl.category !== selectedCategory) {
        return false;
      }
      if (!normalizedQuery) return true;
      return (
        tpl.name.toLowerCase().includes(normalizedQuery) ||
        tpl.category.toLowerCase().includes(normalizedQuery) ||
        tpl.headline.toLowerCase().includes(normalizedQuery)
      );
    });
  }, [activeTab, selectedCategory, normalizedQuery]);

  const filteredSamples = useMemo(() => {
    if (!normalizedQuery) return SAMPLE_PHOTOS;
    return SAMPLE_PHOTOS.filter(
      (s) =>
        s.name.toLowerCase().includes(normalizedQuery) ||
        s.category.toLowerCase().includes(normalizedQuery) ||
        (s.exif?.cameraMakeModel?.toLowerCase().includes(normalizedQuery) ?? false)
    );
  }, [normalizedQuery]);

  const handleOpenRecent = (item: RecentCardItem) => {
    if (item.isOpenInSession) {
      ed.setActiveDocId(item.doc.id);
      ed.setShowHomeScreen(false);
    } else {
      ed.openProjectRecord(item.doc);
    }
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
    if (e.dataTransfer.files?.length) {
      await ed.importImageFiles(e.dataTransfer.files);
    }
  };

  const headerTitle =
    activeTab === 'recent'
      ? allRecentItems.length > 0
        ? `Recent Files & Active Workspace (${filteredRecentItems.length})`
        : `Quick-Start Canvases (${filteredBlankStarts.length})`
      : activeTab === 'templates'
        ? `Photo & Design Templates (${filteredTemplates.length})`
        : `Sample Photography (${filteredSamples.length})`;

  const quickStartTemplates = filteredTemplates.slice(0, 5);

  return (
    <div
      data-startup-screen="true"
      data-cad-shell="true"
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragOver(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setIsDragOver(false);
      }}
      onDrop={(e) => void handleDrop(e)}
      className="flex-1 min-h-0 flex overflow-hidden bg-[var(--ws-canvas)] text-[var(--ws-text)] relative select-none"
    >
      {/* Hidden multi-format import input */}
      <input
        ref={importInputRef}
        type="file"
        multiple
        accept=".psd,.psb,.svg,.dxf,.dng,.cr2,.cr3,.nef,.arw,.raf,.orf,.rw2,.srw,.pef,.tif,.tiff,.hdr,.exr,.pmd,.pmaster,image/*"
        className="hidden"
        onChange={(e) => {
          const files = e.target.files;
          if (files?.length) {
            void ed.importImageFiles(files);
          }
          e.target.value = '';
        }}
      />

      {/* Drag & drop overlay */}
      <AnimatePresence>
        {isDragOver && (
          <motion.div
            key="startup-drop-overlay"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.12 }}
            className="pointer-events-none absolute inset-4 z-40 rounded-lg border-2 border-dashed border-sky-400 bg-sky-500/12 backdrop-blur-[2px] flex flex-col items-center justify-center gap-2"
          >
            <Upload className="w-8 h-8 text-sky-400" />
            <div className="text-sm font-semibold text-sky-300">
              Drop image, PSD, RAW, SVG, or .pmd project to open
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* LEFT SIDEBAR (Matches reference example structure) */}
      <aside className="w-56 shrink-0 border-r border-[var(--ws-border)] bg-[var(--ws-header)] px-3.5 py-4 flex flex-col">
        {/* Brand Block */}
        <div className="flex items-center gap-2.5 px-1 pb-4 mb-3 border-b border-[var(--ws-border)]">
          <img
            src={BRAND_EMBLEM_URL}
            alt="Photo Master"
            className="w-9 h-9 rounded-lg object-cover shrink-0 shadow-sm border border-[var(--ws-border)]"
          />
          <div className="min-w-0">
            <div className="font-display text-sm font-bold tracking-tight text-[var(--ws-text)] truncate">
              PHOTO MASTER
            </div>
            <div className="text-[11px] text-[var(--ws-muted)] truncate">
              Studio v1.0 · By Mosaddaq
            </div>
          </div>
        </div>

        {/* Navigation Tabs */}
        <nav aria-label="Startup Navigation" className="space-y-1">
          <button
            type="button"
            onClick={() => setActiveTab('recent')}
            className={`w-full px-3 py-2 rounded-md flex items-center gap-2.5 text-xs font-medium transition-colors whitespace-nowrap ${
              activeTab === 'recent'
                ? 'bg-[var(--ws-surface)] text-[var(--ws-text)] border border-[var(--ws-border-strong)]'
                : 'text-[var(--ws-muted)] hover:text-[var(--ws-text)] hover:bg-[var(--ws-hover)] border border-transparent'
            }`}
          >
            <Clock className={`w-3.5 h-3.5 shrink-0 ${activeTab === 'recent' ? 'text-sky-400' : ''}`} />
            <span>Recent</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('templates')}
            className={`w-full px-3 py-2 rounded-md flex items-center gap-2.5 text-xs font-medium transition-colors whitespace-nowrap ${
              activeTab === 'templates'
                ? 'bg-[var(--ws-surface)] text-[var(--ws-text)] border border-[var(--ws-border-strong)]'
                : 'text-[var(--ws-muted)] hover:text-[var(--ws-text)] hover:bg-[var(--ws-hover)] border border-transparent'
            }`}
          >
            <LayoutGrid className={`w-3.5 h-3.5 shrink-0 ${activeTab === 'templates' ? 'text-sky-400' : ''}`} />
            <span>Templates</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('samples')}
            className={`w-full px-3 py-2 rounded-md flex items-center gap-2.5 text-xs font-medium transition-colors whitespace-nowrap ${
              activeTab === 'samples'
                ? 'bg-[var(--ws-surface)] text-[var(--ws-text)] border border-[var(--ws-border-strong)]'
                : 'text-[var(--ws-muted)] hover:text-[var(--ws-text)] hover:bg-[var(--ws-hover)] border border-transparent'
            }`}
          >
            <ImageIcon className={`w-3.5 h-3.5 shrink-0 ${activeTab === 'samples' ? 'text-sky-400' : ''}`} />
            <span>Sample Photos</span>
          </button>
        </nav>

        {/* Primary File Actions */}
        <div className="mt-5 space-y-2">
          <button
            type="button"
            onClick={() => ed.setNewDocModalOpen(true)}
            className="w-full h-9 px-3.5 rounded-full border border-[var(--ws-border-strong)] bg-[var(--ws-surface)] hover:border-sky-500/70 hover:bg-[var(--ws-hover)] text-[var(--ws-text)] text-xs font-medium flex items-center justify-between gap-2 transition-colors whitespace-nowrap"
          >
            <span className="flex items-center gap-2">
              <FilePlus2 className="w-3.5 h-3.5 text-[var(--ws-muted)] shrink-0" />
              <span>New...</span>
            </span>
            <span className="text-[11px] font-mono-nums text-[var(--ws-muted)]">Ctrl+N</span>
          </button>

          <button
            type="button"
            onClick={() => openUniversalOpenDialog('document')}
            className="w-full h-9 px-3.5 rounded-full border border-[var(--ws-border-strong)] bg-[var(--ws-surface)] hover:border-sky-500/70 hover:bg-[var(--ws-hover)] text-[var(--ws-text)] text-xs font-medium flex items-center justify-between gap-2 transition-colors whitespace-nowrap"
          >
            <span className="flex items-center gap-2">
              <FolderOpen className="w-3.5 h-3.5 text-[var(--ws-muted)] shrink-0" />
              <span>Open...</span>
            </span>
            <span className="text-[11px] font-mono-nums text-[var(--ws-muted)]">Ctrl+O</span>
          </button>

          <button
            type="button"
            onClick={() => importInputRef.current?.click()}
            className="w-full py-2 px-3.5 rounded-full border border-[var(--ws-border-strong)] bg-[var(--ws-surface)] hover:border-sky-500/70 hover:bg-[var(--ws-hover)] text-[var(--ws-text)] text-xs font-medium flex items-center justify-center gap-2 transition-colors"
          >
            <Upload className="w-3.5 h-3.5 text-[var(--ws-muted)] shrink-0" />
            <span className="leading-tight text-left">Import PSD / RAW / SVG...</span>
          </button>
        </div>

        {/* Bottom Actions */}
        <div className="mt-auto pt-4 space-y-2 border-t border-[var(--ws-border)]">
          {ed.documents.length > 0 && ed.activeDoc && (
            <button
              type="button"
              onClick={() => ed.setShowHomeScreen(false)}
              className="w-full h-9 px-3.5 rounded-md bg-sky-500 hover:bg-sky-400 text-white text-xs font-semibold flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
            >
              <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
              <span>Back to Active Canvas</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => ed.openBatchModal()}
            className="w-full h-8 px-3 rounded-md border border-[var(--ws-border)] bg-[var(--ws-surface)] hover:bg-[var(--ws-hover)] text-[var(--ws-text)] text-xs font-medium flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
          >
            <Images className="w-3.5 h-3.5 text-[var(--ws-muted)] shrink-0" />
            <span>Batch Studio</span>
          </button>

          <button
            type="button"
            onClick={onOpenWorkspaceManager}
            className="w-full h-8 px-3 rounded-md border border-[var(--ws-border)] bg-[var(--ws-surface)] hover:bg-[var(--ws-hover)] text-[var(--ws-text)] text-xs font-medium flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-[var(--ws-muted)] shrink-0" />
            <span>Workspace Manager</span>
          </button>
        </div>
      </aside>

      {/* RIGHT MAIN CONTENT AREA */}
      <div className="flex-1 min-w-0 flex flex-col overflow-hidden bg-[var(--ws-canvas)]">
        {/* Top Control Bar */}
        <header className="h-12 px-6 border-b border-[var(--ws-border)] flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            {activeTab === 'recent' && (
              <div className="flex items-center rounded-md border border-[var(--ws-border)] bg-[var(--ws-header)] p-0.5 shrink-0">
                <button
                  type="button"
                  aria-label="List View"
                  aria-pressed={viewMode === 'list'}
                  onClick={() => setViewMode('list')}
                  className={`p-1 rounded-xs transition-colors ${
                    viewMode === 'list'
                      ? 'bg-sky-500/20 text-sky-400'
                      : 'text-[var(--ws-muted)] hover:text-[var(--ws-text)]'
                  }`}
                >
                  <List className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  aria-label="Grid View"
                  aria-pressed={viewMode === 'grid'}
                  onClick={() => setViewMode('grid')}
                  className={`p-1 rounded-xs transition-colors ${
                    viewMode === 'grid'
                      ? 'bg-sky-500/20 text-sky-400'
                      : 'text-[var(--ws-muted)] hover:text-[var(--ws-text)]'
                  }`}
                >
                  <LayoutGrid className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            <h1 className="font-display text-sm font-semibold text-[var(--ws-text)] truncate">
              {headerTitle}
            </h1>
          </div>

          <div className="relative w-64 max-w-[42vw] shrink-0">
            <Search className="w-3.5 h-3.5 text-[var(--ws-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              aria-label="Filter recent or templates"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter recent or templates..."
              className="w-full h-8 pl-8 pr-7 rounded-md border border-[var(--ws-border)] bg-[var(--ws-header)] text-xs text-[var(--ws-text)] placeholder:text-[var(--ws-muted)] outline-none focus:border-sky-500/80 transition-colors"
            />
            {searchQuery && (
              <button
                type="button"
                aria-label="Clear filter"
                onClick={() => setSearchQuery('')}
                className="p-0.5 rounded-xs text-[var(--ws-muted)] hover:text-[var(--ws-text)] absolute right-2 top-1/2 -translate-y-1/2"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>
        </header>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto px-6 py-5">
          <AnimatePresence mode="wait" initial={false}>
            {activeTab === 'recent' && (
              <motion.div
                key="startup-tab-recent"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.14 }}
                className="space-y-8 max-w-[1600px]"
              >
                {/* SECTION 1: Recent Files or Quick-Start Canvases */}
                <section aria-label="Recent files and canvases">
                  {allRecentItems.length > 0 ? (
                    filteredRecentItems.length === 0 ? (
                      <div className="rounded-lg border border-dashed border-[var(--ws-border-strong)] p-8 text-center space-y-2">
                        <div className="text-sm font-medium text-[var(--ws-text)]">No matching recent files</div>
                        <p className="text-xs text-[var(--ws-muted)]">
                          Clear your filter to see all active and saved .pmd documents.
                        </p>
                      </div>
                    ) : viewMode === 'grid' ? (
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-5 gap-4">
                        {filteredRecentItems.map((item) => {
                          const doc = item.doc;
                          return (
                            <div
                              key={item.id}
                              onClick={() => handleOpenRecent(item)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' || e.key === ' ') {
                                  e.preventDefault();
                                  handleOpenRecent(item);
                                }
                              }}
                              role="button"
                              tabIndex={0}
                              className={`group text-left rounded-lg overflow-hidden border bg-[var(--ws-surface)] transition-colors cursor-pointer relative focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 ${
                                item.isOpenInSession
                                  ? 'border-sky-500/80'
                                  : 'border-[var(--ws-border)] hover:border-sky-500/70'
                              }`}
                            >
                              <div className="aspect-[4/3] w-full bg-[#e6e8ec] flex items-center justify-center p-2.5 overflow-hidden relative">
                                {doc.originalDataUrl ? (
                                  <img
                                    src={doc.originalDataUrl}
                                    alt={doc.name}
                                    referrerPolicy="no-referrer"
                                    className="max-w-full max-h-full object-contain shadow-sm rounded-[2px] bg-white"
                                  />
                                ) : (
                                  <div className="aspect-square h-[84%] bg-white shadow-sm rounded-[2px]" />
                                )}

                                {item.isOpenInSession && (
                                  <span className="absolute top-2 right-2 px-1.5 py-0.5 rounded-xs bg-sky-500 text-white text-[10px] font-semibold">
                                    Open
                                  </span>
                                )}

                                {!item.isOpenInSession && (
                                  <button
                                    type="button"
                                    aria-label={`Delete ${doc.name}`}
                                    title="Remove from saved projects"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      ed.deleteSavedProject(doc.id);
                                    }}
                                    className="opacity-0 group-hover:opacity-100 absolute top-2 right-2 p-1 rounded-xs bg-black/65 text-white hover:bg-rose-600 transition-all"
                                  >
                                    <Trash2 className="w-3 h-3" />
                                  </button>
                                )}
                              </div>

                              <div className="px-3.5 py-2.5 border-t border-[var(--ws-border)] min-w-0">
                                <div className="text-xs font-semibold text-[var(--ws-text)] truncate">
                                  {doc.name}
                                </div>
                                <div className="text-[11px] text-[var(--ws-muted)] font-mono-nums truncate mt-0.5">
                                  {item.isOpenInSession
                                    ? `Active session · ${doc.width}×${doc.height}`
                                    : `${formatRecentDate(doc.updatedAt || doc.createdAt)} · ${doc.width}×${doc.height}`}
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <div className="rounded-lg border border-[var(--ws-border)] bg-[var(--ws-surface)] overflow-hidden">
                        <div className="grid grid-cols-[1fr_170px_120px_76px_40px] gap-3 px-4 py-2 border-b border-[var(--ws-border)] text-[11px] font-medium text-[var(--ws-muted)]">
                          <span>Name</span>
                          <span className="hidden sm:block">Opened</span>
                          <span className="hidden md:block text-right">Dimensions</span>
                          <span className="text-right">Format</span>
                          <span />
                        </div>
                        <div className="divide-y divide-[var(--ws-border)]">
                          {filteredRecentItems.map((item) => {
                            const doc = item.doc;
                            return (
                              <div
                                key={item.id}
                                onClick={() => handleOpenRecent(item)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter' || e.key === ' ') {
                                    e.preventDefault();
                                    handleOpenRecent(item);
                                  }
                                }}
                                role="button"
                                tabIndex={0}
                                className="grid grid-cols-[1fr_170px_120px_76px_40px] gap-3 px-4 py-2 items-center hover:bg-[var(--ws-hover)] transition-colors cursor-pointer"
                              >
                                <span className="flex items-center gap-3 min-w-0">
                                  <span className="w-10 h-7 rounded-xs overflow-hidden bg-white border border-[var(--ws-border)] shrink-0 flex items-center justify-center">
                                    {doc.originalDataUrl ? (
                                      <img src={doc.originalDataUrl} alt="" className="w-full h-full object-cover" />
                                    ) : (
                                      <span className="text-[8px] font-mono-nums text-zinc-400">PMD</span>
                                    )}
                                  </span>
                                  <span className="text-xs font-medium text-[var(--ws-text)] truncate">
                                    {doc.name}
                                  </span>
                                  {item.isOpenInSession && (
                                    <span className="px-1.5 py-0.5 rounded-xs bg-sky-500/20 text-sky-400 text-[10px] font-semibold shrink-0">
                                      Open
                                    </span>
                                  )}
                                </span>
                                <span className="hidden sm:block text-[11px] text-[var(--ws-muted)] font-mono-nums truncate">
                                  {item.isOpenInSession ? 'Active session' : formatRecentDate(doc.updatedAt || doc.createdAt)}
                                </span>
                                <span className="hidden md:block text-[11px] text-[var(--ws-muted)] font-mono-nums text-right">
                                  {doc.width} × {doc.height}
                                </span>
                                <span className="text-[11px] text-[var(--ws-muted)] font-mono-nums text-right">
                                  {getFileFormat(doc.name)}
                                </span>
                                <span className="flex justify-end">
                                  {!item.isOpenInSession && (
                                    <button
                                      type="button"
                                      aria-label={`Delete ${doc.name}`}
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        ed.deleteSavedProject(doc.id);
                                      }}
                                      className="p-1 rounded-xs text-[var(--ws-muted)] hover:text-rose-400 hover:bg-rose-500/15"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )
                  ) : (
                    /* First-launch clean artboard quick-starts matching the example's white canvas cards */
                    viewMode === 'grid' ? (
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-5 gap-4">
                        {filteredBlankStarts.map((preset, idx) => (
                          <motion.button
                            key={preset.id}
                            type="button"
                            whileHover={{ y: -2 }}
                            whileTap={{ scale: 0.985 }}
                            transition={{ type: 'spring', stiffness: 460, damping: 32 }}
                            onClick={() =>
                              ed.createNewDocument(preset.name, preset.width, preset.height, preset.fill)
                            }
                            className={`group text-left rounded-lg overflow-hidden border bg-[var(--ws-surface)] transition-colors flex flex-col focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 ${
                              idx === 0
                                ? 'border-sky-500/70 hover:border-sky-400'
                                : 'border-[var(--ws-border)] hover:border-sky-500/70'
                            }`}
                          >
                            <div className="aspect-[4/3] w-full bg-[#e6e8ec] flex items-center justify-center p-2.5 overflow-hidden relative">
                              <div
                                className={`${preset.sheetClass} rounded-[2px] shadow-sm transition-transform duration-200 group-hover:scale-[1.03] ${
                                  preset.fill === 'dark' ? 'bg-zinc-900 border border-zinc-700' : 'bg-white'
                                }`}
                              />
                              {idx === 0 && (
                                <span className="absolute top-2 right-2 px-1.5 py-0.5 rounded-xs bg-sky-500 text-white text-[10px] font-semibold">
                                  New
                                </span>
                              )}
                            </div>
                            <div className="px-3.5 py-2.5 border-t border-[var(--ws-border)] min-w-0">
                              <div className="text-xs font-semibold text-[var(--ws-text)] truncate group-hover:text-sky-400 transition-colors">
                                {preset.name}
                              </div>
                              <div className="text-[11px] text-[var(--ws-muted)] font-mono-nums truncate mt-0.5">
                                {preset.subtitle}
                              </div>
                            </div>
                          </motion.button>
                        ))}
                      </div>
                    ) : (
                      <div className="rounded-lg border border-[var(--ws-border)] bg-[var(--ws-surface)] overflow-hidden divide-y divide-[var(--ws-border)]">
                        {filteredBlankStarts.map((preset) => (
                          <button
                            key={preset.id}
                            type="button"
                            onClick={() =>
                              ed.createNewDocument(preset.name, preset.width, preset.height, preset.fill)
                            }
                            className="w-full px-4 py-2.5 flex items-center justify-between gap-4 hover:bg-[var(--ws-hover)] text-left transition-colors"
                          >
                            <span className="flex items-center gap-3 min-w-0">
                              <span
                                className={`w-8 h-6 rounded-[2px] border border-[var(--ws-border-strong)] shrink-0 ${
                                  preset.fill === 'dark' ? 'bg-zinc-900' : 'bg-white'
                                }`}
                              />
                              <span className="text-xs font-semibold text-[var(--ws-text)] truncate">
                                {preset.name}
                              </span>
                            </span>
                            <span className="text-[11px] font-mono-nums text-[var(--ws-muted)] shrink-0">
                              {preset.subtitle}
                            </span>
                          </button>
                        ))}
                      </div>
                    )
                  )}
                </section>

                {/* HAIRLINE DIVIDER */}
                <div className="border-t border-[var(--ws-border)]" />

                {/* SECTION 2: Quick-Start Photo Templates (5-card row matching attached example) */}
                <section aria-label="Quick-start photo templates" className="space-y-3.5">
                  <div className="flex items-center justify-between gap-4">
                    <h2 className="text-xs font-semibold tracking-wider text-[var(--ws-muted)] uppercase">
                      Quick-Start Photo Templates
                    </h2>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedCategory('All');
                        setActiveTab('templates');
                      }}
                      className="text-xs font-medium text-sky-400 hover:text-sky-300 flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors"
                    >
                      <span>Browse All ({DESIGN_TEMPLATES.length})</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {quickStartTemplates.length > 0 ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
                      {quickStartTemplates.map((tpl) => (
                        <TemplateCard
                          key={tpl.id}
                          tpl={tpl}
                          onSelect={(selected) => void ed.applyTemplateToDocument(selected)}
                        />
                      ))}
                    </div>
                  ) : (
                    <div className="rounded-lg border border-dashed border-[var(--ws-border-strong)] p-6 text-center text-xs text-[var(--ws-muted)]">
                      No templates match &ldquo;{searchQuery}&rdquo;.
                    </div>
                  )}
                </section>
              </motion.div>
            )}

            {activeTab === 'templates' && (
              <motion.div
                key="startup-tab-templates"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.14 }}
                className="space-y-5 max-w-[1600px]"
              >
                <div className="flex flex-wrap items-center gap-1.5">
                  {templateCategories.map((cat) => {
                    const active = selectedCategory === cat;
                    return (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setSelectedCategory(cat)}
                        className={`px-3 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap border ${
                          active
                            ? 'bg-sky-500 border-sky-500 text-white'
                            : 'bg-[var(--ws-surface)] border-[var(--ws-border)] text-[var(--ws-muted)] hover:text-[var(--ws-text)] hover:bg-[var(--ws-hover)]'
                        }`}
                      >
                        {cat}
                      </button>
                    );
                  })}
                </div>

                {filteredTemplates.length > 0 ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
                    {filteredTemplates.map((tpl) => (
                      <TemplateCard
                        key={tpl.id}
                        tpl={tpl}
                        onSelect={(selected) => void ed.applyTemplateToDocument(selected)}
                      />
                    ))}
                  </div>
                ) : (
                  <div className="rounded-lg border border-dashed border-[var(--ws-border-strong)] p-10 text-center space-y-2">
                    <div className="text-sm font-medium text-[var(--ws-text)]">No matching templates</div>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedCategory('All');
                        setSearchQuery('');
                      }}
                      className="text-xs font-medium text-sky-400 hover:text-sky-300"
                    >
                      Reset filters
                    </button>
                  </div>
                )}
              </motion.div>
            )}

            {activeTab === 'samples' && (
              <motion.div
                key="startup-tab-samples"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.14 }}
                className="space-y-4 max-w-[1600px]"
              >
                {filteredSamples.length > 0 ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
                    {filteredSamples.map((sample) => (
                      <motion.button
                        key={sample.id}
                        type="button"
                        whileHover={{ y: -2 }}
                        whileTap={{ scale: 0.985 }}
                        transition={{ type: 'spring', stiffness: 460, damping: 32 }}
                        onClick={() => void ed.openSamplePhoto(sample.url, sample.name)}
                        className="group text-left rounded-lg overflow-hidden border border-[var(--ws-border)] bg-[var(--ws-surface)] hover:border-sky-500/80 transition-colors flex flex-col focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
                      >
                        <div className="aspect-[16/10] w-full overflow-hidden bg-zinc-900">
                          <img
                            src={sample.url}
                            alt={sample.name}
                            referrerPolicy="no-referrer"
                            className={`w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-200 ${
                              sample.category === 'Portrait' ? 'object-[50%_20%]' : ''
                            }`}
                          />
                        </div>
                        <div className="px-3.5 py-2.5 border-t border-[var(--ws-border)] min-w-0">
                          <div className="text-xs font-semibold text-[var(--ws-text)] truncate group-hover:text-sky-400 transition-colors">
                            {sample.name}
                          </div>
                          <div className="text-[11px] text-[var(--ws-muted)] font-mono-nums truncate mt-0.5">
                            {sample.category} · {sample.width}×{sample.height}
                          </div>
                        </div>
                      </motion.button>
                    ))}
                  </div>
                ) : (
                  <div className="rounded-lg border border-dashed border-[var(--ws-border-strong)] p-10 text-center space-y-2">
                    <div className="text-sm font-medium text-[var(--ws-text)]">No matching sample photos</div>
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      className="text-xs font-medium text-sky-400 hover:text-sky-300"
                    >
                      Clear filter
                    </button>
                  </div>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
};
