import React, { useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Check,
  ChevronRight,
  Copy,
  Download,
  FolderOpen,
  Home,
  Image as ImageIcon,
  Images,
  LayoutGrid,
  LayoutTemplate,
  Lightbulb,
  List,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Star,
  Tag,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useEditor } from '../state/EditorContext';
import { BRAND_EMBLEM_URL, SAMPLE_PHOTOS } from '../services/samplePhotos';
import { DESIGN_TEMPLATES } from '../templates/catalog';
import {
  createPmPackBundle,
  downloadPmPackBundle,
  parsePmPackBundle,
} from '../services/bundlePackager';
import { GuidedTourModal } from './GuidedTourModal';
import { translate } from '../i18n/translations';
import { RightPanelTab, ToolId } from '../types/editor';

type HomeNavSection = 'home' | 'learn' | 'your-files' | 'sample-photos' | 'templates';

interface StudioTutorial {
  id: string;
  title: string;
  description: string;
  duration: string;
  sampleIndex: number;
  targetTool: ToolId;
  targetPanel: RightPanelTab;
  toastHint: string;
}

const HANDS_ON_TUTORIALS: StudioTutorial[] = [
  {
    id: 'tut-workspace',
    title: 'Get to know the workspace',
    description: 'Explore tools, non-destructive presets, and quick canvas navigation.',
    duration: '3m',
    sampleIndex: 0,
    targetTool: 'move',
    targetPanel: 'presets',
    toastHint: 'Workspace ready — try switching tools on the left dock or presets on the right.',
  },
  {
    id: 'tut-layers',
    title: 'Get to know layers',
    description: 'Stack images, blend modes, opacity, clipping masks, and layer styles.',
    duration: '6m',
    sampleIndex: 1,
    targetTool: 'move',
    targetPanel: 'layers',
    toastHint: 'Layers panel opened — add paint, text, adjustment layers, or stack images.',
  },
  {
    id: 'tut-selections',
    title: 'Get to know selections',
    description: 'Isolate subjects cleanly with Marquee, Lasso, Magic Wand & Select and Mask.',
    duration: '5m',
    sampleIndex: 3,
    targetTool: 'lasso',
    targetPanel: 'layers',
    toastHint: 'Lasso Select armed — drag around any area or open Select & Mask.',
  },
  {
    id: 'tut-retouch',
    title: 'How to retouch & enhance',
    description: 'Clean blemishes with Spot Healing, Clone Stamp, and precision tone curves.',
    duration: '4m',
    sampleIndex: 4,
    targetTool: 'healing',
    targetPanel: 'adjustments',
    toastHint: 'Spot Healing Brush armed — paint over areas to retouch seamlessly.',
  },
];

const MORE_TUTORIALS: StudioTutorial[] = [
  {
    id: 'tut-brush',
    title: 'Paint with the brush tool',
    description: 'Explore brush size, hardness, flow dynamics, blend modes, and color.',
    duration: '4m',
    sampleIndex: 2,
    targetTool: 'brush',
    targetPanel: 'color',
    toastHint: 'Brush Tool armed — adjust size, blend mode & Dynamics in the top options bar.',
  },
  {
    id: 'tut-color-grade',
    title: 'Color grade with Curves & HSL',
    description: 'Dial in cinematic tones with RGB curves, color mixer sliders, and LUTs.',
    duration: '6m',
    sampleIndex: 1,
    targetTool: 'eyedropper',
    targetPanel: 'adjustments',
    toastHint: 'Adjustments studio opened — fine-tune exposure, curves, and HSL color bands.',
  },
  {
    id: 'tut-typography',
    title: 'Design posters with Typography',
    description: 'Place crisp editable headline layers, vector shapes, and alignments.',
    duration: '5m',
    sampleIndex: 2,
    targetTool: 'text',
    targetPanel: 'properties',
    toastHint: 'Type Tool armed — click anywhere on the canvas to add editable typography.',
  },
  {
    id: 'tut-crop-straighten',
    title: 'Crop, straighten & reframe',
    description: 'Use aspect presets, Perspective Crop pins, or smart composition rules.',
    duration: '3m',
    sampleIndex: 4,
    targetTool: 'crop',
    targetPanel: 'navigator',
    toastHint: 'Crop Tool armed — drag handles or pick an aspect ratio in the top bar.',
  },
];

const QUICK_BLANK_PRESETS = [
  { id: 'blank-1080', label: 'Square Social', dims: '1080 × 1080 px', width: 1080, height: 1080, fill: 'white' as const },
  { id: 'blank-hd', label: 'HD Widescreen', dims: '1920 × 1080 px', width: 1920, height: 1080, fill: 'dark' as const },
  { id: 'blank-a4', label: 'A4 Print (300 DPI)', dims: '2480 × 3508 px · 210×297 mm', width: 2480, height: 3508, fill: 'white' as const },
  { id: 'blank-20k', label: '20K Ultra Master', dims: '20,000 × 20,000 px', width: 20000, height: 20000, fill: 'transparent' as const },
];

interface HomeScreenProps {
  onOpenFileDialog: () => void;
}

export const HomeScreen: React.FC<HomeScreenProps> = ({ onOpenFileDialog }) => {
  const {
    documents,
    activeDoc,
    savedProjects,
    setShowHomeScreen,
    setNewDocModalOpen,
    openSamplePhoto,
    openProjectRecord,
    deleteSavedProject,
    toggleProjectFavorite,
    renameSavedProject,
    duplicateSavedProject,
    updateProjectTags,
    createNewDocument,
    importImageFiles,
    applyTemplateToDocument,
    setActiveTool,
    setRightPanelTab,
    setRightPanelCollapsed,
    openBatchModal,
    language,
    showToast,
  } = useEditor();

  const [navSection, setNavSection] = useState<HomeNavSection>('home');
  const [recentViewMode, setRecentViewMode] = useState<'list' | 'grid'>('list');
  const [isDragOver, setIsDragOver] = useState(false);
  const [vaultQuery, setVaultQuery] = useState('');
  const [vaultSort, setVaultSort] = useState<'newest' | 'name' | 'favorites'>('newest');
  const [guidedTourOpen, setGuidedTourOpen] = useState(false);
  const [vaultFilterMode, setVaultFilterMode] = useState<'all' | 'favorites'>('all');
  const [editingProjectId, setEditingProjectId] = useState<string | null>(null);
  const [editingProjectName, setEditingProjectName] = useState('');
  const [taggingProjectId, setTaggingProjectId] = useState<string | null>(null);
  const [newTagText, setNewTagText] = useState('');

  const formatOpenedAgo = (ts?: number) => {
    if (!ts) return 'Recently';
    const diffMs = Math.max(0, Date.now() - ts);
    const mins = Math.floor(diffMs / 60000);
    if (mins < 1) return 'Just now';
    if (mins < 60) return `${mins}m ago`;
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return `${hrs}h ago`;
    const days = Math.floor(hrs / 24);
    if (days < 7) return `${days}d ago`;
    return new Date(ts).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  };

  const filteredVaultProjects = React.useMemo(() => {
    const q = vaultQuery.trim().toLowerCase();
    const list = savedProjects.filter((proj) => {
      if (vaultFilterMode === 'favorites' && !proj.isFavorite) return false;
      if (!q) return true;
      const inName = proj.name.toLowerCase().includes(q);
      const inTags = (proj.tags ?? []).some((t) => t.toLowerCase().includes(q));
      return inName || inTags;
    });
    return [...list].sort((a, b) => {
      if (vaultSort === 'name') return a.name.localeCompare(b.name);
      if (vaultSort === 'favorites') {
        const favDiff = Number(Boolean(b.isFavorite)) - Number(Boolean(a.isFavorite));
        if (favDiff !== 0) return favDiff;
      }
      return (b.updatedAt || b.createdAt || 0) - (a.updatedAt || a.createdAt || 0);
    });
  }, [savedProjects, vaultQuery, vaultSort, vaultFilterMode]);

  const launchTutorial = async (tut: StudioTutorial) => {
    const sample = SAMPLE_PHOTOS[tut.sampleIndex] ?? SAMPLE_PHOTOS[0];
    await openSamplePhoto(sample.url, sample.name);
    setActiveTool(tut.targetTool);
    setRightPanelCollapsed(false);
    setRightPanelTab(tut.targetPanel);
    showToast(tut.toastHint);
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
    if (e.dataTransfer.files?.length) {
      await importImageFiles(e.dataTransfer.files);
    }
  };

  return (
    <div
      data-cad-shell="true"
      className="flex-1 flex min-h-0 overflow-hidden bg-zinc-100 dark:bg-[#19191b] text-zinc-900 dark:text-zinc-100 relative"
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragOver(true);
      }}
      onDragLeave={() => setIsDragOver(false)}
      onDrop={handleDrop}
    >
      {isDragOver && (
        <div className="absolute inset-4 z-30 rounded-lg border-2 border-dashed border-sky-500 bg-sky-500/10 flex flex-col items-center justify-center gap-2 pointer-events-none">
          <Upload className="w-7 h-7 text-sky-400" />
          <span className="text-sm font-medium text-sky-500">Drop image or .pmd project to open in workspace</span>
        </div>
      )}

      {/* LEFT PHOTOSHOP HOME SIDEBAR */}
      <aside className="w-52 sm:w-56 border-r border-zinc-200 dark:border-[#323237] bg-white dark:bg-[#232326] px-3.5 py-5 flex flex-col shrink-0 select-none">
        <div className="flex items-center gap-2.5 px-1 pb-4 mb-3 border-b border-zinc-200 dark:border-[#35353a]">
          <img
            src={BRAND_EMBLEM_URL}
            alt="PHOTO MASTER"
            className="w-9 h-9 rounded-xl object-cover shrink-0 shadow-sm border border-zinc-200/70 dark:border-zinc-700/70"
          />
          <div className="min-w-0">
            <div className="font-display font-bold text-sm tracking-tight text-zinc-900 dark:text-zinc-100 truncate">
              PHOTO MASTER
            </div>
            <div className="text-[10px] text-zinc-500 dark:text-zinc-400 truncate">
              AI Photo Studio v1.0
            </div>
          </div>
        </div>

        <div className="space-y-1.5">
          <button
            type="button"
            onClick={() => setNewDocModalOpen(true)}
            className="w-full py-2 px-4 rounded-full bg-[#1473e6] hover:bg-[#0d66d0] text-white text-xs font-semibold transition-colors shadow-xs"
          >
            {translate(language, 'home.newFile')}
          </button>
          <button
            type="button"
            onClick={onOpenFileDialog}
            className="w-full py-1.5 px-4 rounded-full text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-[#323237] text-xs font-medium transition-colors"
          >
            {translate(language, 'home.open')}
          </button>
        </div>

        <div className="my-3.5 border-t border-zinc-200 dark:border-[#35353a]" />

        {documents.length > 0 && activeDoc && (
          <button
            type="button"
            onClick={() => setShowHomeScreen(false)}
            className="mb-2 w-full px-3 py-2 rounded-md bg-sky-500/12 hover:bg-sky-500/20 text-sky-600 dark:text-sky-400 text-xs font-semibold flex items-center gap-2 transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">Back to {activeDoc.name}</span>
          </button>
        )}

        <nav aria-label="Home Navigation" className="space-y-0.5 text-xs">
          <button
            type="button"
            onClick={() => setNavSection('home')}
            className={`w-full px-3 py-2 rounded-md flex items-center gap-2.5 transition-colors ${
              navSection === 'home'
                ? 'bg-zinc-200/80 dark:bg-[#343439] text-zinc-900 dark:text-white font-semibold'
                : 'text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-[#2c2c31]'
            }`}
          >
            <Home className="w-4 h-4 shrink-0" />
            <span>{translate(language, 'home.navHome')}</span>
          </button>
          <button
            type="button"
            onClick={() => setNavSection('learn')}
            className={`w-full px-3 py-2 rounded-md flex items-center gap-2.5 transition-colors ${
              navSection === 'learn'
                ? 'bg-zinc-200/80 dark:bg-[#343439] text-zinc-900 dark:text-white font-semibold'
                : 'text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-[#2c2c31]'
            }`}
          >
            <Lightbulb className="w-4 h-4 shrink-0" />
            <span>{translate(language, 'home.navLearn')}</span>
          </button>

          <div className="pt-4 pb-1.5 px-3 text-[10px] font-semibold uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
            {translate(language, 'home.filesSection')}
          </div>

          <button
            type="button"
            onClick={() => setNavSection('your-files')}
            className={`w-full px-3 py-2 rounded-md flex items-center justify-between transition-colors ${
              navSection === 'your-files'
                ? 'bg-zinc-200/80 dark:bg-[#343439] text-zinc-900 dark:text-white font-semibold'
                : 'text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-[#2c2c31]'
            }`}
          >
            <span className="flex items-center gap-2.5">
              <FolderOpen className="w-4 h-4 shrink-0" />
              <span>{translate(language, 'home.yourFiles')}</span>
            </span>
            {savedProjects.length > 0 && (
              <span className="text-[10px] font-mono-nums text-zinc-400">{savedProjects.length}</span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setNavSection('sample-photos')}
            className={`w-full px-3 py-2 rounded-md flex items-center gap-2.5 transition-colors ${
              navSection === 'sample-photos'
                ? 'bg-zinc-200/80 dark:bg-[#343439] text-zinc-900 dark:text-white font-semibold'
                : 'text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-[#2c2c31]'
            }`}
          >
            <ImageIcon className="w-4 h-4 shrink-0" />
            <span>{translate(language, 'home.samplePhotos')}</span>
          </button>
          <button
            type="button"
            onClick={() => setNavSection('templates')}
            className={`w-full px-3 py-2 rounded-md flex items-center gap-2.5 transition-colors ${
              navSection === 'templates'
                ? 'bg-zinc-200/80 dark:bg-[#343439] text-zinc-900 dark:text-white font-semibold'
                : 'text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-[#2c2c31]'
            }`}
          >
            <LayoutTemplate className="w-4 h-4 shrink-0" />
            <span>{translate(language, 'home.templates')}</span>
          </button>
          <button
            type="button"
            onClick={() => openBatchModal(activeDoc ? [`doc-${activeDoc.id}`] : [])}
            className="w-full px-3 py-2 rounded-md flex items-center gap-2.5 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-[#2c2c31] transition-colors whitespace-nowrap"
          >
            <Images className="w-4 h-4 shrink-0 text-sky-400" />
            <span>{translate(language, 'home.batchStudio')}</span>
          </button>
          <button
            type="button"
            onClick={() => setGuidedTourOpen(true)}
            className="w-full px-3 py-2 rounded-md flex items-center gap-2.5 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-[#2c2c31] transition-colors whitespace-nowrap"
          >
            <BookOpen className="w-4 h-4 shrink-0 text-sky-500" />
            <span>Guided Lessons</span>
          </button>
          <div className="pt-3 pb-1 px-3 text-[10px] font-semibold uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
            Offline Bundle
          </div>
          <button
            type="button"
            onClick={() => {
              const bundle = createPmPackBundle({
                name: activeDoc ? `${activeDoc.name.replace(/\.[^.]+$/, '')}-pack` : 'studio-pack',
                author: 'PHOTO MASTER Studio',
              });
              downloadPmPackBundle(bundle);
              showToast(`Exported offline bundle "${bundle.name}.pmpack"`);
            }}
            className="w-full px-3 py-1.5 rounded-md flex items-center gap-2.5 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-[#2c2c31] transition-colors whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5 shrink-0 text-emerald-500" />
            <span>Export .pmpack</span>
          </button>
          <label className="w-full px-3 py-1.5 rounded-md flex items-center gap-2.5 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-[#2c2c31] transition-colors whitespace-nowrap cursor-pointer">
            <Upload className="w-3.5 h-3.5 shrink-0 text-violet-500" />
            <span>Import .pmpack</span>
            <input
              type="file"
              accept=".pmpack,.json"
              className="hidden"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (!file) return;
                try {
                  const text = await file.text();
                  const pack = parsePmPackBundle(text);
                  showToast(
                    `Imported bundle "${pack.name}" (${pack.customPresets.length} presets, ${pack.customBrushes.length} brushes)`
                  );
                } catch (err) {
                  showToast(err instanceof Error ? err.message : 'Invalid .pmpack bundle');
                }
              }}
            />
          </label>
        </nav>

        <div className="mt-auto pt-4 border-t border-zinc-200 dark:border-[#323237]">
          <div className="px-2 text-[11px] text-zinc-500 dark:text-zinc-400 leading-relaxed">
            Drag & drop PNG, JPG, SVG, or <span className="font-mono-nums">.pmd</span> files anywhere here to start editing.
          </div>
        </div>
      </aside>

      {/* MAIN CONTENT SURFACE */}
      <div className="flex-1 overflow-y-auto px-6 py-6 sm:px-9 sm:py-7">
        <div className="max-w-6xl mx-auto space-y-8">
          {navSection === 'home' && (
            <>
              {/* Section 1: Hands-on tutorials (matching UI1 4-column top showcase) */}
              <section className="space-y-4">
                <div className="flex items-end justify-between gap-4">
                  <div>
                    <h2 className="text-base sm:text-lg font-display font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
                      Hands-on tutorials
                    </h2>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                      Work with sample files and explore interactive raster editing tools right in the workspace.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setNavSection('learn')}
                    className="text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:text-sky-500 flex items-center gap-0.5 shrink-0 whitespace-nowrap"
                  >
                    <span>View all</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  {HANDS_ON_TUTORIALS.map((tut) => {
                    const sample = SAMPLE_PHOTOS[tut.sampleIndex] ?? SAMPLE_PHOTOS[0];
                    return (
                      <button
                        key={tut.id}
                        type="button"
                        onClick={() => launchTutorial(tut)}
                        className="group text-left rounded-md overflow-hidden bg-white dark:bg-[#232326] border border-zinc-200/80 dark:border-[#303036] hover:border-sky-500/80 transition-colors flex flex-col"
                      >
                        <div className="aspect-[16/10] w-full overflow-hidden bg-zinc-200 dark:bg-zinc-900">
                          <img
                            src={sample.url}
                            alt={tut.title}
                            referrerPolicy="no-referrer"
                            className={`w-full h-full object-cover ${tut.sampleIndex === 0 ? 'object-[50%_22%]' : ''} group-hover:scale-[1.03] transition-transform duration-300`}
                          />
                        </div>
                        <div className="p-3.5 flex-1 flex flex-col justify-between gap-3">
                          <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 leading-snug">
                            {tut.title}
                          </div>
                          <div className="text-[11px] text-zinc-500 dark:text-zinc-400 font-mono-nums">
                            Opens in studio · {tut.duration}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* Section 2: More tutorials / Studio quick-launch cards (matching UI1 2-column horizontal cards) */}
              <section className="space-y-4">
                <div className="flex items-end justify-between gap-4">
                  <div>
                    <h2 className="text-base font-display font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
                      More tutorials
                    </h2>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                      Launch guided tool setups with built-in sample photographs at your own pace.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {MORE_TUTORIALS.map((tut) => {
                    const sample = SAMPLE_PHOTOS[tut.sampleIndex] ?? SAMPLE_PHOTOS[0];
                    return (
                      <button
                        key={tut.id}
                        type="button"
                        onClick={() => launchTutorial(tut)}
                        className="group text-left rounded-md overflow-hidden bg-white dark:bg-[#232326] border border-zinc-200/80 dark:border-[#303036] hover:border-sky-500/80 transition-colors flex items-stretch"
                      >
                        <div className="w-36 sm:w-44 aspect-[16/10] shrink-0 overflow-hidden bg-zinc-200 dark:bg-zinc-900">
                          <img
                            src={sample.url}
                            alt={tut.title}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                          />
                        </div>
                        <div className="p-3.5 flex-1 flex flex-col justify-between min-w-0">
                          <div>
                            <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                              {tut.title}
                            </div>
                            <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-1 line-clamp-2 leading-relaxed">
                              {tut.description}
                            </p>
                          </div>
                          <div className="text-[11px] text-zinc-500 dark:text-zinc-400 font-mono-nums pt-2">
                            Opens in studio · {tut.duration}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* Section 3: Recent Saved Files with Photoshop CC List / Grid Toggle */}
              {savedProjects.length > 0 ? (
                <section className="space-y-3" aria-label="Recent files">
                  <div className="flex items-center justify-between gap-3">
                    <h2 className="text-sm font-display font-semibold text-zinc-900 dark:text-zinc-100">
                      Recent
                    </h2>
                    <div className="flex items-center gap-2">
                      <div className="flex items-center rounded-sm border border-zinc-200 dark:border-[#3a3a40] bg-white dark:bg-[#232326] overflow-hidden">
                        <button
                          type="button"
                          aria-label="Recent List View"
                          aria-pressed={recentViewMode === 'list'}
                          onClick={() => setRecentViewMode('list')}
                          className={`p-1.5 transition-colors ${
                            recentViewMode === 'list'
                              ? 'bg-zinc-200 dark:bg-[#3a3a40] text-zinc-900 dark:text-white'
                              : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200'
                          }`}
                        >
                          <List className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          aria-label="Recent Grid View"
                          aria-pressed={recentViewMode === 'grid'}
                          onClick={() => setRecentViewMode('grid')}
                          className={`p-1.5 transition-colors ${
                            recentViewMode === 'grid'
                              ? 'bg-zinc-200 dark:bg-[#3a3a40] text-zinc-900 dark:text-white'
                              : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200'
                          }`}
                        >
                          <LayoutGrid className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => setNavSection('your-files')}
                        className="text-xs font-medium text-zinc-500 hover:text-sky-500 flex items-center gap-0.5 whitespace-nowrap"
                      >
                        <span>Manage all</span>
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {recentViewMode === 'list' ? (
                    <div className="rounded-md overflow-hidden bg-white dark:bg-[#232326] border border-zinc-200/80 dark:border-[#303036]">
                      <div className="grid grid-cols-[1fr_100px_110px_84px] gap-3 px-3.5 py-2 border-b border-zinc-200 dark:border-[#323237] text-[10px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                        <span>Name</span>
                        <span className="hidden sm:block">Opened</span>
                        <span className="hidden sm:block text-right">Size</span>
                        <span className="text-right">Kind</span>
                      </div>
                      <div className="divide-y divide-zinc-100 dark:divide-[#2c2c31]">
                        {savedProjects.slice(0, 8).map((proj) => {
                          const ext = proj.name.includes('.') ? proj.name.split('.').pop()?.toUpperCase() : 'PMD';
                          return (
                            <button
                              key={proj.id}
                              type="button"
                              onClick={() => openProjectRecord(proj)}
                              className="w-full grid grid-cols-[1fr_100px_110px_84px] gap-3 px-3.5 py-2 items-center text-left hover:bg-zinc-50 dark:hover:bg-[#2c2c31] transition-colors"
                            >
                              <span className="flex items-center gap-2.5 min-w-0">
                                <span className="relative w-9 h-7 rounded-xs overflow-hidden bg-zinc-200 dark:bg-zinc-900 alpha-checkerboard shrink-0 border border-zinc-200/70 dark:border-[#38383f]">
                                  <img
                                    src={proj.originalDataUrl || BRAND_EMBLEM_URL}
                                    alt={proj.name}
                                    className="w-full h-full object-cover"
                                  />
                                  <img
                                    src={BRAND_EMBLEM_URL}
                                    alt=""
                                    aria-hidden="true"
                                    className="absolute bottom-0.5 right-0.5 w-3 h-3 rounded-[2px] object-cover ring-1 ring-black/60 shadow-xs"
                                  />
                                </span>
                                <span className="text-xs font-medium text-zinc-900 dark:text-zinc-100 truncate">
                                  {proj.name}
                                </span>
                              </span>
                              <span className="hidden sm:block text-[11px] text-zinc-500 dark:text-zinc-400 font-mono-nums">
                                {formatOpenedAgo(proj.updatedAt || proj.createdAt)}
                              </span>
                              <span className="hidden sm:block text-[11px] text-zinc-500 dark:text-zinc-400 font-mono-nums text-right">
                                {proj.width} × {proj.height}
                              </span>
                              <span className="text-[11px] text-zinc-500 dark:text-zinc-400 font-mono-nums text-right">
                                {ext} · {proj.layers.length}L
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                      {savedProjects.slice(0, 8).map((proj) => (
                        <button
                          key={proj.id}
                          type="button"
                          onClick={() => openProjectRecord(proj)}
                          className="group text-left rounded-md overflow-hidden bg-white dark:bg-[#232326] border border-zinc-200/80 dark:border-[#303036] hover:border-sky-500/80 transition-colors"
                        >
                          <div className="relative aspect-[16/10] w-full overflow-hidden bg-zinc-200 dark:bg-zinc-900 alpha-checkerboard">
                            <img
                              src={proj.originalDataUrl || BRAND_EMBLEM_URL}
                              alt={proj.name}
                              className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                            />
                            <img
                              src={BRAND_EMBLEM_URL}
                              alt=""
                              aria-hidden="true"
                              className="absolute bottom-1.5 right-1.5 w-5 h-5 rounded-xs object-cover ring-1 ring-black/60 shadow-sm"
                            />
                          </div>
                          <div className="p-3">
                            <div className="text-xs font-semibold truncate">{proj.name}</div>
                            <div className="text-[11px] text-zinc-500 font-mono-nums mt-0.5">
                              {proj.width} × {proj.height} px · {proj.layers.length} layers
                            </div>
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                </section>
              ) : (
                <section className="space-y-3">
                  <h2 className="text-sm font-display font-semibold text-zinc-900 dark:text-zinc-100">
                    Quick blank canvas presets
                  </h2>
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                    {QUICK_BLANK_PRESETS.map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() =>
                          createNewDocument(`${preset.label}.png`, preset.width, preset.height, preset.fill)
                        }
                        className="text-left rounded-md p-3.5 bg-white dark:bg-[#232326] border border-zinc-200/80 dark:border-[#303036] hover:border-sky-500 transition-colors"
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                            {preset.label}
                          </span>
                          <Plus className="w-3.5 h-3.5 text-zinc-400" />
                        </div>
                        <div className="text-[11px] text-zinc-500 font-mono-nums mt-1">{preset.dims}</div>
                      </button>
                    ))}
                  </div>
                </section>
              )}
            </>
          )}

          {navSection === 'learn' && (
            <section className="space-y-4">
              <div>
                <h1 className="text-lg font-display font-semibold">Learn PHOTO MASTER</h1>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                  Click any workflow to launch a sample image with the active tool and studio panel prepared.
                </p>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {[...HANDS_ON_TUTORIALS, ...MORE_TUTORIALS].map((tut) => {
                  const sample = SAMPLE_PHOTOS[tut.sampleIndex] ?? SAMPLE_PHOTOS[0];
                  return (
                    <button
                      key={tut.id}
                      type="button"
                      onClick={() => launchTutorial(tut)}
                      className="group text-left rounded-md overflow-hidden bg-white dark:bg-[#232326] border border-zinc-200/80 dark:border-[#303036] hover:border-sky-500 transition-colors flex items-stretch"
                    >
                      <div className="w-40 aspect-[16/10] shrink-0 overflow-hidden bg-zinc-200 dark:bg-zinc-900">
                        <img
                          src={sample.url}
                          alt={tut.title}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                        />
                      </div>
                      <div className="p-3.5 flex-1 flex flex-col justify-between">
                        <div>
                          <div className="text-xs font-semibold">{tut.title}</div>
                          <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-1 leading-relaxed">
                            {tut.description}
                          </p>
                        </div>
                        <div className="text-[11px] text-zinc-500 font-mono-nums pt-2">
                          Opens in studio · {tut.duration}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {navSection === 'your-files' && (
            <section className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h1 className="text-lg font-display font-semibold">Local Project Vault</h1>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                    Search, organize, tag, rename, and duplicate projects stored locally on this device.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setNewDocModalOpen(true)}
                    className="px-3 py-1.5 rounded-full bg-[#1473e6] hover:bg-[#0d66d0] text-white text-xs font-semibold"
                  >
                    New file
                  </button>
                  <button
                    type="button"
                    onClick={onOpenFileDialog}
                    className="px-3 py-1.5 rounded-full border border-zinc-300 dark:border-[#3e3e44] text-xs font-medium hover:bg-zinc-200/60 dark:hover:bg-[#2c2c31]"
                  >
                    Open from disk
                  </button>
                </div>
              </div>

              {savedProjects.length > 0 && (
                <div className="flex flex-wrap items-center gap-2 p-2.5 rounded-lg bg-white dark:bg-[#232326] border border-zinc-200/80 dark:border-[#303036]">
                  <div className="relative flex-1 min-w-[180px]">
                    <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      aria-label="Search vault projects"
                      value={vaultQuery}
                      onChange={(e) => setVaultQuery(e.target.value)}
                      placeholder="Search projects or tags..."
                      className="w-full pl-8 pr-2.5 py-1.5 rounded-md bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-xs focus:outline-none focus:border-sky-500"
                    />
                  </div>
                  <select
                    aria-label="Sort vault projects"
                    value={vaultSort}
                    onChange={(e) => setVaultSort(e.target.value as 'newest' | 'name' | 'favorites')}
                    className="px-2.5 py-1.5 rounded-md bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-xs"
                  >
                    <option value="newest">Sort: Newest</option>
                    <option value="name">Sort: Name</option>
                    <option value="favorites">Sort: Favorites</option>
                  </select>
                  <div className="flex items-center rounded-md border border-zinc-200 dark:border-zinc-700 overflow-hidden text-xs">
                    <button
                      type="button"
                      onClick={() => setVaultFilterMode('all')}
                      className={`px-2.5 py-1.5 ${
                        vaultFilterMode === 'all'
                          ? 'bg-sky-500 text-white font-semibold'
                          : 'bg-zinc-100 dark:bg-zinc-900 text-zinc-600 dark:text-zinc-300'
                      }`}
                    >
                      All ({savedProjects.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setVaultFilterMode('favorites')}
                      className={`px-2.5 py-1.5 flex items-center gap-1 ${
                        vaultFilterMode === 'favorites'
                          ? 'bg-sky-500 text-white font-semibold'
                          : 'bg-zinc-100 dark:bg-zinc-900 text-zinc-600 dark:text-zinc-300'
                      }`}
                    >
                      <Star className="w-3 h-3" />
                      Favorites
                    </button>
                  </div>
                </div>
              )}

              {savedProjects.length === 0 ? (
                <div className="rounded-lg border border-dashed border-zinc-300 dark:border-[#38383e] bg-white/60 dark:bg-[#232326]/60 p-10 text-center space-y-3">
                  <FolderOpen className="w-8 h-8 text-zinc-400 mx-auto" />
                  <div className="text-sm font-medium">No saved projects yet</div>
                  <p className="text-xs text-zinc-500 max-w-md mx-auto">
                    Create a blank canvas, open an image from your computer, or explore the built-in sample photographs.
                  </p>
                </div>
              ) : filteredVaultProjects.length === 0 ? (
                <div className="rounded-lg border border-dashed border-zinc-300 dark:border-[#38383e] bg-white/60 dark:bg-[#232326]/60 p-8 text-center space-y-2">
                  <div className="text-sm font-medium">No matching projects</div>
                  <p className="text-xs text-zinc-500">
                    Try clearing the search query or switching back to All projects.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  {filteredVaultProjects.map((proj) => {
                    const isRenaming = editingProjectId === proj.id;
                    const isTagging = taggingProjectId === proj.id;
                    const tags = proj.tags ?? [];
                    return (
                      <div
                        key={proj.id}
                        className="rounded-md overflow-hidden bg-white dark:bg-[#232326] border border-zinc-200/80 dark:border-[#303036] hover:border-sky-500/80 transition-colors flex flex-col"
                      >
                        <button
                          type="button"
                          onClick={() => openProjectRecord(proj)}
                          className="aspect-[16/10] w-full overflow-hidden bg-zinc-200 dark:bg-zinc-900 alpha-checkerboard text-left relative"
                        >
                          <img
                            src={proj.originalDataUrl || BRAND_EMBLEM_URL}
                            alt={proj.name}
                            className="w-full h-full object-cover hover:scale-[1.03] transition-transform duration-300"
                          />
                          <img
                            src={BRAND_EMBLEM_URL}
                            alt=""
                            aria-hidden="true"
                            className="absolute bottom-1.5 right-1.5 w-5 h-5 rounded-xs object-cover ring-1 ring-black/60 shadow-sm"
                          />
                        </button>
                        <div className="p-3 space-y-2 flex-1 flex flex-col justify-between">
                          <div>
                            {isRenaming ? (
                              <form
                                onSubmit={(e) => {
                                  e.preventDefault();
                                  const trimmed = editingProjectName.trim();
                                  if (trimmed) {
                                    renameSavedProject(proj.id, trimmed);
                                  }
                                  setEditingProjectId(null);
                                }}
                                className="flex items-center gap-1"
                              >
                                <input
                                  type="text"
                                  aria-label={`Rename ${proj.name}`}
                                  autoFocus
                                  value={editingProjectName}
                                  onChange={(e) => setEditingProjectName(e.target.value)}
                                  className="flex-1 min-w-0 px-2 py-0.5 rounded bg-zinc-100 dark:bg-zinc-900 border border-sky-500 text-xs"
                                />
                                <button
                                  type="submit"
                                  title="Save Name"
                                  aria-label="Save project name"
                                  className="p-1 rounded bg-sky-500 text-white hover:bg-sky-400"
                                >
                                  <Check className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  title="Cancel Rename"
                                  onClick={() => setEditingProjectId(null)}
                                  className="p-1 rounded text-zinc-400 hover:bg-zinc-100 dark:hover:bg-[#323237]"
                                >
                                  <X className="w-3 h-3" />
                                </button>
                              </form>
                            ) : (
                              <button
                                type="button"
                                onClick={() => openProjectRecord(proj)}
                                className="text-left min-w-0 w-full"
                              >
                                <div className="text-xs font-semibold truncate">{proj.name}</div>
                                <div className="text-[11px] text-zinc-500 font-mono-nums">
                                  {proj.width} × {proj.height} · {proj.layers.length} layers
                                </div>
                              </button>
                            )}

                            {tags.length > 0 && (
                              <div className="flex flex-wrap gap-1 mt-1.5">
                                {tags.map((t) => (
                                  <span
                                    key={t}
                                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 text-[10px] text-zinc-600 dark:text-zinc-300"
                                  >
                                    #{t}
                                    <button
                                      type="button"
                                      aria-label={`Remove tag ${t}`}
                                      onClick={() =>
                                        updateProjectTags(
                                          proj.id,
                                          tags.filter((x) => x !== t)
                                        )
                                      }
                                      className="hover:text-rose-500"
                                    >
                                      <X className="w-2.5 h-2.5" />
                                    </button>
                                  </span>
                                ))}
                              </div>
                            )}

                            {isTagging && (
                              <form
                                onSubmit={(e) => {
                                  e.preventDefault();
                                  const cleaned = newTagText.trim().replace(/^#/, '');
                                  if (cleaned && !tags.includes(cleaned)) {
                                    updateProjectTags(proj.id, [...tags, cleaned]);
                                  }
                                  setNewTagText('');
                                  setTaggingProjectId(null);
                                }}
                                className="flex items-center gap-1 mt-1.5"
                              >
                                <input
                                  type="text"
                                  aria-label={`Add tag to ${proj.name}`}
                                  autoFocus
                                  placeholder="Tag name..."
                                  value={newTagText}
                                  onChange={(e) => setNewTagText(e.target.value)}
                                  className="flex-1 min-w-0 px-1.5 py-0.5 rounded bg-zinc-100 dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-700 text-[11px]"
                                />
                                <button
                                  type="submit"
                                  className="px-1.5 py-0.5 rounded bg-sky-500 text-white text-[10px] font-semibold"
                                >
                                  Add
                                </button>
                              </form>
                            )}
                          </div>

                          <div className="flex items-center justify-between gap-1 pt-1 border-t border-zinc-100 dark:border-zinc-800">
                            <div className="flex items-center gap-0.5">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingProjectId(proj.id);
                                  setEditingProjectName(proj.name);
                                }}
                                title="Rename Project"
                                aria-label={`Start rename ${proj.name}`}
                                className="p-1 rounded text-zinc-400 hover:text-sky-500 hover:bg-zinc-100 dark:hover:bg-[#323237]"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => void duplicateSavedProject(proj.id)}
                                title="Duplicate Project"
                                aria-label={`Duplicate ${proj.name}`}
                                className="p-1 rounded text-zinc-400 hover:text-emerald-500 hover:bg-zinc-100 dark:hover:bg-[#323237]"
                              >
                                <Copy className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setTaggingProjectId(isTagging ? null : proj.id);
                                  setNewTagText('');
                                }}
                                title="Add Tag"
                                aria-label={`Tag ${proj.name}`}
                                className="p-1 rounded text-zinc-400 hover:text-sky-400 hover:bg-zinc-100 dark:hover:bg-[#323237]"
                              >
                                <Tag className="w-3.5 h-3.5" />
                              </button>
                            </div>
                            <div className="flex items-center gap-0.5">
                              <button
                                type="button"
                                onClick={() => toggleProjectFavorite(proj.id)}
                                title="Toggle Favorite"
                                aria-label={`Favorite ${proj.name}`}
                                className={`p-1 rounded hover:bg-zinc-100 dark:hover:bg-[#323237] ${
                                  proj.isFavorite ? 'text-sky-400' : 'text-zinc-400'
                                }`}
                              >
                                <Star className="w-3.5 h-3.5" fill={proj.isFavorite ? 'currentColor' : 'none'} />
                              </button>
                              <button
                                type="button"
                                onClick={() => deleteSavedProject(proj.id)}
                                title="Delete Saved Project"
                                aria-label={`Delete ${proj.name}`}
                                className="p-1 rounded text-zinc-400 hover:text-rose-500 hover:bg-zinc-100 dark:hover:bg-[#323237]"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          )}

          {navSection === 'sample-photos' && (
            <section className="space-y-4">
              <div>
                <h1 className="text-lg font-display font-semibold">Sample photos</h1>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                  High-resolution studio practice images with embedded camera EXIF metadata.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {SAMPLE_PHOTOS.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => openSamplePhoto(s.url, s.name)}
                    className="group text-left rounded-md overflow-hidden bg-white dark:bg-[#232326] border border-zinc-200/80 dark:border-[#303036] hover:border-sky-500 transition-colors"
                  >
                    <div className="aspect-[16/10] w-full overflow-hidden bg-zinc-200 dark:bg-zinc-900">
                      <img
                        src={s.url}
                        alt={s.name}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                      />
                    </div>
                    <div className="p-3.5 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold truncate">{s.name}</span>
                        <span className="text-[11px] text-zinc-500 font-mono-nums shrink-0">{s.category}</span>
                      </div>
                      <div className="text-[11px] text-zinc-500 font-mono-nums truncate">
                        {s.width} × {s.height} px
                        {s.exif?.cameraMakeModel ? ` · ${s.exif.cameraMakeModel}` : ''}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </section>
          )}

          {navSection === 'templates' && (
            <section className="space-y-4">
              <div>
                <h1 className="text-lg font-display font-semibold">Design templates</h1>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                  Start with layered social media, poster, product, or cover art compositions.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {DESIGN_TEMPLATES.map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={async () => {
                      await applyTemplateToDocument(tpl);
                      setRightPanelCollapsed(false);
                      setRightPanelTab('properties');
                    }}
                    className="group text-left rounded-md overflow-hidden bg-white dark:bg-[#232326] border border-zinc-200/80 dark:border-[#303036] hover:border-sky-500 transition-colors p-3 space-y-2.5"
                  >
                    <div
                      className="aspect-[4/3] rounded-sm p-3 flex flex-col justify-between text-white"
                      style={{ backgroundColor: tpl.backgroundColor }}
                    >
                      <span
                        className="self-start px-1.5 py-0.5 rounded-xs text-[9px] font-bold text-zinc-950"
                        style={{ backgroundColor: tpl.accentColor }}
                      >
                        {tpl.badgeText}
                      </span>
                      <div>
                        <div className="font-display font-bold text-xs leading-tight">{tpl.headline}</div>
                        <div className="text-[10px] opacity-75 truncate">{tpl.subheadline}</div>
                      </div>
                    </div>
                    <div>
                      <div className="text-xs font-semibold flex items-center justify-between">
                        <span className="truncate">{tpl.name}</span>
                        <Sparkles className="w-3 h-3 text-sky-500 shrink-0 opacity-0 group-hover:opacity-100 transition-opacity" />
                      </div>
                      <div className="text-[11px] text-zinc-500 font-mono-nums mt-0.5">
                        {tpl.category} · {tpl.aspectLabel}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </section>
          )}
        </div>
      </div>
      <GuidedTourModal open={guidedTourOpen} onClose={() => setGuidedTourOpen(false)} />
    </div>
  );
};
