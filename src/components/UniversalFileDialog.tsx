import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowUp,
  ChevronRight,
  Clock,
  FileImage,
  Folder,
  FolderOpen,
  FolderPlus,
  HardDrive,
  Image as ImageIcon,
  Layers,
  Save,
  Trash2,
  Upload,
} from 'lucide-react';
import { useEditor } from '../state/EditorContext';
import { UniversalDialog } from './UniversalDialog';
import {
  DEFAULT_PROJECT_EXTENSION,
  ExportFormat,
  exportDocumentBlob,
  isPmdProjectFilename,
} from '../export/exporter';
import { saveNativeBinaryOrDownload } from '../services/nativeBridge';
import { BRAND_EMBLEM_URL } from '../services/samplePhotos';
import {
  VirtualFsState,
  checkVirtualFileExists,
  createVirtualFolder,
  getFolderBreadcrumbs,
  listFolderEntries,
  loadVirtualFs,
  matchesOpenExtensionFilter,
  saveVirtualFs,
  upsertVirtualFile,
} from '../services/universalFileSystem';

export type UniversalSaveFormat =
  | 'pmd'
  | 'psd'
  | 'png'
  | 'jpg'
  | 'webp'
  | 'tiff'
  | 'bmp'
  | 'pdf'
  | 'svg';

export type UniversalOpenFilter = 'all' | 'images' | 'projects' | 'raw-psd' | 'vector';

export interface UniversalFileDialogRequest {
  mode: 'open' | 'save';
  format?: UniversalSaveFormat;
  target?: 'document' | 'layer';
}

const LAST_FORMAT_KEY = 'photomaster_last_save_format_v1';

const OPEN_FILTERS: Array<{ id: UniversalOpenFilter; label: string; accept: string }> = [
  {
    id: 'all',
    label: 'All Supported',
    accept:
      'image/*,.pmd,.pmaster,.psd,.svg,.dxf,.dng,.cr2,.cr3,.nef,.arw,.raf,.orf,.rw2,.srw,.pef,.pmsync',
  },
  { id: 'images', label: 'Images', accept: 'image/*,.png,.jpg,.jpeg,.webp,.bmp,.gif,.tif,.tiff' },
  { id: 'projects', label: 'Projects (.pmd)', accept: '.pmd,.pmaster,.pmsync' },
  {
    id: 'raw-psd',
    label: 'RAW & PSD',
    accept: '.psd,.dng,.cr2,.cr3,.nef,.arw,.raf,.orf,.rw2,.srw,.pef',
  },
  { id: 'vector', label: 'Vector', accept: '.svg,.dxf' },
];

interface SaveFormatMeta {
  id: UniversalSaveFormat;
  ext: string;
  label: string;
  group: 'Project' | 'Image' | 'Document & Vector';
  desc: string;
  lossy?: boolean;
  alpha?: boolean;
  mime: string;
}

const SAVE_FORMATS: SaveFormatMeta[] = [
  {
    id: 'pmd',
    ext: '.pmd',
    label: 'PMD Project',
    group: 'Project',
    desc: 'Default · Layers, masks & history',
    mime: 'application/json',
  },
  {
    id: 'psd',
    ext: '.psd',
    label: 'PSD Master',
    group: 'Project',
    desc: 'Layered Photoshop format',
    mime: 'image/vnd.adobe.photoshop',
  },
  {
    id: 'png',
    ext: '.png',
    label: 'PNG',
    group: 'Image',
    desc: 'Lossless with transparency',
    alpha: true,
    mime: 'image/png',
  },
  {
    id: 'jpg',
    ext: '.jpg',
    label: 'JPEG',
    group: 'Image',
    desc: 'Compact high-quality photo',
    lossy: true,
    mime: 'image/jpeg',
  },
  {
    id: 'webp',
    ext: '.webp',
    label: 'WebP',
    group: 'Image',
    desc: 'Modern web size + alpha',
    lossy: true,
    alpha: true,
    mime: 'image/webp',
  },
  {
    id: 'tiff',
    ext: '.tiff',
    label: 'TIFF',
    group: 'Image',
    desc: 'Archival & print raster',
    mime: 'image/tiff',
  },
  {
    id: 'bmp',
    ext: '.bmp',
    label: 'BMP',
    group: 'Image',
    desc: 'Uncompressed bitmap',
    mime: 'image/bmp',
  },
  {
    id: 'pdf',
    ext: '.pdf',
    label: 'PDF',
    group: 'Document & Vector',
    desc: 'Print-ready document',
    mime: 'application/pdf',
  },
  {
    id: 'svg',
    ext: '.svg',
    label: 'SVG',
    group: 'Document & Vector',
    desc: 'Scalable vector graphic',
    mime: 'image/svg+xml',
  },
];

export function openUniversalOpenDialog(target: 'document' | 'layer' = 'document'): void {
  window.dispatchEvent(
    new CustomEvent<UniversalFileDialogRequest>('photomaster-open-file-dialog', {
      detail: { mode: 'open', target },
    })
  );
}

export function openUniversalSaveDialog(format?: UniversalSaveFormat): void {
  window.dispatchEvent(
    new CustomEvent<UniversalFileDialogRequest>('photomaster-open-file-dialog', {
      detail: { mode: 'save', format },
    })
  );
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function loadRememberedFormat(): UniversalSaveFormat {
  try {
    const raw = window.localStorage.getItem(LAST_FORMAT_KEY);
    if (raw && SAVE_FORMATS.some((f) => f.id === raw)) return raw as UniversalSaveFormat;
  } catch {
    // ignore storage failures
  }
  return 'pmd';
}

interface StagedFile {
  id: string;
  file: File;
  previewUrl: string | null;
}

export const UniversalFileDialog: React.FC = () => {
  const {
    activeDoc,
    activePreset,
    savedProjects,
    importImageFiles,
    importImagesAsLayers,
    openProjectRecord,
    saveCurrentProject,
    exportPmasterFile,
    showToast,
  } = useEditor();

  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<'open' | 'save'>('open');
  const [openTarget, setOpenTarget] = useState<'document' | 'layer'>('document');
  const [openFilter, setOpenFilter] = useState<UniversalOpenFilter>('all');
  const [stagedFiles, setStagedFiles] = useState<StagedFile[]>([]);
  const [isDragOver, setIsDragOver] = useState(false);
  const [isBusy, setIsBusy] = useState(false);

  // Save state
  const [saveFormat, setSaveFormat] = useState<UniversalSaveFormat>(loadRememberedFormat);
  const [filenameStem, setFilenameStem] = useState('Untitled');
  const [quality, setQuality] = useState(92);
  const [transparentBg, setTransparentBg] = useState(false);
  const [alsoSaveVault, setAlsoSaveVault] = useState(true);

  // Virtual directory browser & overwrite confirmation state
  const [vfs, setVfs] = useState<VirtualFsState>(() => loadVirtualFs());
  const [currentFolderId, setCurrentFolderId] = useState<string>('folder-projects');
  const [creatingFolder, setCreatingFolder] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [folderError, setFolderError] = useState<string | null>(null);
  const [overwriteTargetName, setOverwriteTargetName] = useState<string | null>(null);

  const browseInputRef = useRef<HTMLInputElement | null>(null);

  const releaseStagedPreviews = useCallback((items: StagedFile[]) => {
    items.forEach((item) => {
      if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
    });
  }, []);

  const closeDialog = useCallback(() => {
    setOpen(false);
    setIsDragOver(false);
    setIsBusy(false);
    setCreatingFolder(false);
    setNewFolderName('');
    setFolderError(null);
    setOverwriteTargetName(null);
    setStagedFiles((prev) => {
      releaseStagedPreviews(prev);
      return [];
    });
  }, [releaseStagedPreviews]);

  // Listen to universal dialog open/save event
  useEffect(() => {
    const onRequest = (e: Event) => {
      const detail = (e as CustomEvent<UniversalFileDialogRequest>).detail;
      const nextMode = detail?.mode ?? 'open';
      if (nextMode === 'save' && !activeDoc) {
        showToast('Open or create a document before saving.');
        return;
      }
      setMode(nextMode);
      setOpenTarget(detail?.target ?? 'document');
      setVfs(loadVirtualFs());
      setCreatingFolder(false);
      setNewFolderName('');
      setFolderError(null);
      setOverwriteTargetName(null);
      if (nextMode === 'save' && activeDoc) {
        const stem = activeDoc.name.replace(/\.[^.]+$/, '') || 'Untitled';
        setFilenameStem(stem);
        const fmt = detail?.format ?? loadRememberedFormat();
        setSaveFormat(fmt);
        setCurrentFolderId(fmt === 'pmd' ? 'folder-projects' : 'folder-exports');
      } else {
        setStagedFiles((prev) => {
          releaseStagedPreviews(prev);
          return [];
        });
      }
      setOpen(true);
    };
    window.addEventListener('photomaster-open-file-dialog', onRequest);
    return () => window.removeEventListener('photomaster-open-file-dialog', onRequest);
  }, [activeDoc, releaseStagedPreviews, showToast]);

  const currentFilterMeta = useMemo(
    () => OPEN_FILTERS.find((f) => f.id === openFilter) ?? OPEN_FILTERS[0],
    [openFilter]
  );

  const currentSaveMeta = useMemo(
    () => SAVE_FORMATS.find((f) => f.id === saveFormat) ?? SAVE_FORMATS[0],
    [saveFormat]
  );

  const addFilesToStage = useCallback((list: FileList | File[]) => {
    const arr = Array.from(list);
    if (arr.length === 0) return;
    const next: StagedFile[] = arr.map((file) => {
      const isImg =
        file.type.startsWith('image/') ||
        /\.(png|jpe?g|webp|gif|bmp|svg)$/i.test(file.name);
      let previewUrl: string | null = null;
      if (isImg && typeof URL.createObjectURL === 'function') {
        try {
          previewUrl = URL.createObjectURL(file);
        } catch {
          previewUrl = null;
        }
      }
      return {
        id: `${file.name}-${file.size}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        file,
        previewUrl,
      };
    });
    setStagedFiles((prev) => [...prev, ...next]);
  }, []);

  const handleBrowseDevice = useCallback(async () => {
    const w = window as unknown as {
      showOpenFilePicker?: (opts: Record<string, unknown>) => Promise<Array<{ getFile: () => Promise<File> }>>;
    };
    if (typeof w.showOpenFilePicker === 'function') {
      try {
        const acceptMap: Record<string, string[]> =
          openFilter === 'projects'
            ? { 'application/json': ['.pmd', '.pmaster', '.pmsync'] }
            : openFilter === 'images'
              ? { 'image/*': ['.png', '.jpg', '.jpeg', '.webp', '.bmp', '.gif', '.tif', '.tiff'] }
              : openFilter === 'vector'
                ? { 'image/svg+xml': ['.svg'], 'application/dxf': ['.dxf'] }
                : openFilter === 'raw-psd'
                  ? {
                      'application/octet-stream': [
                        '.psd',
                        '.dng',
                        '.cr2',
                        '.cr3',
                        '.nef',
                        '.arw',
                        '.raf',
                        '.orf',
                        '.rw2',
                        '.srw',
                        '.pef',
                      ],
                    }
                  : {
                      'image/*': ['.png', '.jpg', '.jpeg', '.webp', '.bmp', '.gif', '.tif', '.tiff', '.svg'],
                      'application/json': ['.pmd', '.pmaster', '.pmsync'],
                      'application/octet-stream': ['.psd', '.dxf', '.dng', '.cr2', '.cr3', '.nef', '.arw', '.raf'],
                    };
        const handles = await w.showOpenFilePicker({
          multiple: true,
          types: [{ description: currentFilterMeta.label, accept: acceptMap }],
        });
        const files = await Promise.all(handles.map((h) => h.getFile()));
        addFilesToStage(files);
        return;
      } catch (err) {
        // User cancelled native picker
        if (err instanceof DOMException && err.name === 'AbortError') return;
        // Restricted iframe or unsupported -> fall through to file input
      }
    }
    browseInputRef.current?.click();
  }, [addFilesToStage, currentFilterMeta.label, openFilter]);

  const handleConfirmOpen = useCallback(async () => {
    if (stagedFiles.length === 0) {
      await handleBrowseDevice();
      return;
    }
    setIsBusy(true);
    try {
      const files = stagedFiles.map((s) => s.file);
      if (openTarget === 'layer' && activeDoc) {
        await importImagesAsLayers(files);
        showToast(`Placed ${files.length} file${files.length > 1 ? 's' : ''} as layer${files.length > 1 ? 's' : ''}`);
      } else {
        await importImageFiles(files);
      }
      closeDialog();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to open selected file(s).');
      setIsBusy(false);
    }
  }, [activeDoc, closeDialog, handleBrowseDevice, importImageFiles, importImagesAsLayers, openTarget, showToast, stagedFiles]);

  const executeSave = useCallback(
    async (cleanStem: string, targetName: string) => {
      if (!activeDoc) return;
      setIsBusy(true);
      setOverwriteTargetName(null);
      try {
        try {
          window.localStorage.setItem(LAST_FORMAT_KEY, saveFormat);
        } catch {
          // ignore storage errors
        }

        let writtenBytes = 0;
        if (saveFormat === 'pmd') {
          const json = exportPmasterFile();
          if (!json) {
            throw new Error('Could not serialize project.');
          }
          if (alsoSaveVault) {
            await saveCurrentProject();
          }
          const blob = new Blob([json], { type: 'application/json' });
          writtenBytes = blob.size;
          const method = await saveNativeBinaryOrDownload(blob, targetName);
          showToast(
            method === 'fs-picker' || method === 'tauri-fs'
              ? `Saved ${targetName} to device`
              : `Downloaded ${targetName}`
          );
        } else {
          const result = await exportDocumentBlob(activeDoc, activePreset, {
            format: saveFormat as ExportFormat,
            quality,
            transparentBackground: currentSaveMeta.alpha ? transparentBg : false,
            filenameTemplate: cleanStem,
            dpi: activeDoc.dpi ?? 300,
          });
          writtenBytes = result.blob.size;
          const method = await saveNativeBinaryOrDownload(result.blob, targetName);
          showToast(
            method === 'fs-picker' || method === 'tauri-fs'
              ? `Saved ${targetName} to device`
              : `Exported ${targetName}`
          );
        }

        const nextVfs = upsertVirtualFile(
          vfs,
          currentFolderId,
          targetName,
          writtenBytes,
          saveFormat === 'pmd' ? activeDoc.id : undefined
        );
        setVfs(nextVfs);
        saveVirtualFs(nextVfs);
        closeDialog();
      } catch (err) {
        showToast(err instanceof Error ? err.message : `Failed to save ${targetName}.`);
        setIsBusy(false);
      }
    },
    [
      activeDoc,
      activePreset,
      alsoSaveVault,
      closeDialog,
      currentFolderId,
      currentSaveMeta.alpha,
      exportPmasterFile,
      quality,
      saveCurrentProject,
      saveFormat,
      showToast,
      transparentBg,
      vfs,
    ]
  );

  const handleConfirmSave = useCallback(async () => {
    if (!activeDoc) return;
    const cleanStem =
      filenameStem.trim().replace(/[\\/:*?"<>|]+/g, '-').replace(/\.[^.]+$/, '') || 'Untitled';
    const targetName = `${cleanStem}${currentSaveMeta.ext}`;

    const existing = checkVirtualFileExists(vfs, currentFolderId, targetName);
    if (existing && overwriteTargetName !== targetName) {
      setOverwriteTargetName(targetName);
      return;
    }
    await executeSave(cleanStem, targetName);
  }, [
    activeDoc,
    currentFolderId,
    currentSaveMeta.ext,
    executeSave,
    filenameStem,
    overwriteTargetName,
    vfs,
  ]);

  const handleCreateFolder = useCallback(() => {
    const result = createVirtualFolder(vfs, currentFolderId, newFolderName);
    if (result.error || !result.folder) {
      setFolderError(result.error ?? 'Could not create folder.');
      return;
    }
    setVfs(result.nextState);
    saveVirtualFs(result.nextState);
    setCurrentFolderId(result.folder.id);
    setNewFolderName('');
    setFolderError(null);
    setCreatingFolder(false);
    showToast(`Created folder "${result.folder.name}"`);
  }, [currentFolderId, newFolderName, showToast, vfs]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !(e.target instanceof HTMLButtonElement)) {
      e.preventDefault();
      if (mode === 'open') {
        void handleConfirmOpen();
      } else {
        void handleConfirmSave();
      }
    }
  };

  const recentList = useMemo(() => savedProjects.slice(0, 6), [savedProjects]);
  const saveGroups: Array<SaveFormatMeta['group']> = ['Project', 'Image', 'Document & Vector'];
  const fullSaveFilename = `${filenameStem.trim().replace(/\.[^.]+$/, '') || 'Untitled'}${currentSaveMeta.ext}`;
  const breadcrumbs = useMemo(() => getFolderBreadcrumbs(vfs, currentFolderId), [currentFolderId, vfs]);
  const currentEntries = useMemo(() => {
    const raw = listFolderEntries(vfs, currentFolderId);
    if (mode === 'open') {
      return {
        folders: raw.folders,
        files: raw.files.filter((f) => matchesOpenExtensionFilter(f.name, openFilter)),
      };
    }
    return raw;
  }, [currentFolderId, mode, openFilter, vfs]);
  const currentParentId = breadcrumbs.length > 1 ? breadcrumbs[breadcrumbs.length - 2].id : null;

  return (
    <UniversalDialog
      open={open}
      onClose={closeDialog}
      title={mode === 'open' ? 'Open from Device' : 'Save to Device'}
      subtitle={
        mode === 'open'
          ? `Images, RAW, PSD, SVG & ${DEFAULT_PROJECT_EXTENSION} projects`
          : activeDoc
            ? `${activeDoc.width} × ${activeDoc.height} px · ${activeDoc.layers.length} layer${activeDoc.layers.length === 1 ? '' : 's'}`
            : 'Choose name and file format'
      }
      icon={
        mode === 'open' ? (
          <FolderOpen className="w-4 h-4 text-sky-500" />
        ) : (
          <Save className="w-4 h-4 text-emerald-500" />
        )
      }
      maxWidthClass="max-w-2xl"
      testId="universal-file-dialog"
      headerExtras={
        activeDoc ? (
          <div className="flex items-center rounded-lg bg-zinc-200/80 dark:bg-zinc-800 p-0.5 mr-1">
            <button
              type="button"
              onClick={() => setMode('open')}
              className={`px-2 py-0.5 rounded-md text-[11px] font-medium transition-colors ${
                mode === 'open'
                  ? 'bg-white dark:bg-zinc-700 text-zinc-900 dark:text-zinc-100 shadow-xs'
                  : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
              }`}
            >
              Open
            </button>
            <button
              type="button"
              onClick={() => {
                const stem = activeDoc.name.replace(/\.[^.]+$/, '') || 'Untitled';
                setFilenameStem(stem);
                setMode('save');
              }}
              className={`px-2 py-0.5 rounded-md text-[11px] font-medium transition-colors ${
                mode === 'save'
                  ? 'bg-white dark:bg-zinc-700 text-zinc-900 dark:text-zinc-100 shadow-xs'
                  : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
              }`}
            >
              Save
            </button>
          </div>
        ) : null
      }
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-[11px] text-zinc-500 dark:text-zinc-400">
            <HardDrive className="w-3.5 h-3.5" />
            {mode === 'open'
              ? `${stagedFiles.length} file${stagedFiles.length === 1 ? '' : 's'} ready · Drag title bar to move`
              : `Output: ${fullSaveFilename}`}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={closeDialog}
              className="px-3.5 py-1.5 rounded-lg border border-zinc-300 dark:border-zinc-700 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200/60 dark:hover:bg-zinc-800 transition-colors"
            >
              Cancel
            </button>
            {mode === 'open' ? (
              <button
                type="button"
                disabled={isBusy}
                onClick={() => void handleConfirmOpen()}
                className="px-4 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 disabled:opacity-60 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors"
              >
                <FolderOpen className="w-3.5 h-3.5" />
                {isBusy
                  ? 'Opening...'
                  : stagedFiles.length > 0
                    ? `Open (${stagedFiles.length})`
                    : 'Browse Device...'}
              </button>
            ) : (
              <button
                type="button"
                disabled={isBusy || !activeDoc}
                onClick={() => void handleConfirmSave()}
                className="px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors"
              >
                {saveFormat === 'pmd' ? (
                  <img
                    src={BRAND_EMBLEM_URL}
                    alt=""
                    aria-hidden="true"
                    className="w-3.5 h-3.5 rounded-xs object-cover shrink-0"
                  />
                ) : (
                  <Save className="w-3.5 h-3.5" />
                )}
                {isBusy ? 'Saving...' : `Save ${currentSaveMeta.ext}`}
              </button>
            )}
          </div>
        </div>
      }
    >
      <div className="p-4 sm:p-5 space-y-4" onKeyDown={handleKeyDown}>
        {/* Shared Virtual Directory Navigation, Breadcrumb Bar & Folder Browser */}
        <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/50 overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 px-2.5 py-2 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-100/80 dark:bg-zinc-800/60">
            <div className="flex items-center gap-1 min-w-0 flex-1 overflow-x-auto" aria-label="Directory Breadcrumbs">
              <button
                type="button"
                aria-label="Go to parent folder"
                disabled={!currentParentId}
                onClick={() => {
                  if (currentParentId) setCurrentFolderId(currentParentId);
                  setOverwriteTargetName(null);
                }}
                className="p-1 rounded-md hover:bg-zinc-200 dark:hover:bg-zinc-700 text-zinc-600 dark:text-zinc-300 disabled:opacity-30 shrink-0"
              >
                <ArrowUp className="w-3.5 h-3.5" />
              </button>
              {breadcrumbs.map((crumb, idx) => (
                <React.Fragment key={crumb.id}>
                  {idx > 0 && <ChevronRight className="w-3 h-3 text-zinc-400 shrink-0" />}
                  <button
                    type="button"
                    onClick={() => {
                      setCurrentFolderId(crumb.id);
                      setOverwriteTargetName(null);
                    }}
                    className={`px-1.5 py-0.5 rounded text-[11px] font-medium whitespace-nowrap transition-colors ${
                      idx === breadcrumbs.length - 1
                        ? 'bg-sky-500/15 text-sky-600 dark:text-sky-400'
                        : 'text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-700'
                    }`}
                  >
                    {crumb.name}
                  </button>
                </React.Fragment>
              ))}
            </div>
            <button
              type="button"
              onClick={() => {
                setCreatingFolder((prev) => !prev);
                setFolderError(null);
              }}
              className="px-2 py-1 rounded-md border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-700 text-[11px] font-medium text-zinc-700 dark:text-zinc-200 flex items-center gap-1 shrink-0"
            >
              <FolderPlus className="w-3.5 h-3.5 text-amber-500" />
              <span>New Folder</span>
            </button>
          </div>

          {creatingFolder && (
            <div className="px-2.5 py-2 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 space-y-1">
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={newFolderName}
                  onChange={(e) => {
                    setNewFolderName(e.target.value);
                    setFolderError(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      e.stopPropagation();
                      handleCreateFolder();
                    } else if (e.key === 'Escape') {
                      e.preventDefault();
                      e.stopPropagation();
                      setCreatingFolder(false);
                      setFolderError(null);
                    }
                  }}
                  placeholder="Folder name..."
                  aria-label="New folder name"
                  className="flex-1 min-w-0 px-2.5 py-1 rounded-md border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 text-xs text-zinc-900 dark:text-zinc-100 outline-none focus:ring-2 focus:ring-sky-500/50"
                />
                <button
                  type="button"
                  onClick={handleCreateFolder}
                  className="px-2.5 py-1 rounded-md bg-sky-600 hover:bg-sky-500 text-white text-xs font-medium"
                >
                  Create
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCreatingFolder(false);
                    setNewFolderName('');
                    setFolderError(null);
                  }}
                  className="px-2 py-1 rounded-md text-xs text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200"
                >
                  Cancel
                </button>
              </div>
              {folderError && <p className="text-[11px] text-rose-500">{folderError}</p>}
            </div>
          )}

          <div className="p-2 max-h-28 overflow-y-auto">
            {currentEntries.folders.length === 0 && currentEntries.files.length === 0 ? (
              <div className="py-2 text-center text-[11px] text-zinc-500 dark:text-zinc-400">
                No {mode === 'open' ? 'matching ' : ''}items in {breadcrumbs[breadcrumbs.length - 1]?.name ?? 'Workspace'}.
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                {currentEntries.folders.map((folder) => (
                  <button
                    key={folder.id}
                    type="button"
                    onClick={() => {
                      setCurrentFolderId(folder.id);
                      setOverwriteTargetName(null);
                    }}
                    className="flex items-center gap-2 px-2 py-1.5 rounded-lg border border-transparent hover:border-amber-500/40 hover:bg-amber-500/10 text-left transition-colors"
                  >
                    <Folder className="w-4 h-4 text-amber-500 shrink-0" />
                    <span className="text-[11px] font-medium truncate text-zinc-800 dark:text-zinc-100">
                      {folder.name}
                    </span>
                  </button>
                ))}
                {currentEntries.files.map((file) => (
                  <button
                    key={file.id}
                    type="button"
                    onClick={() => {
                      if (mode === 'save') {
                        const dot = file.name.lastIndexOf('.');
                        setFilenameStem(dot > 0 ? file.name.slice(0, dot) : file.name);
                        setOverwriteTargetName(null);
                      } else if (file.projectId) {
                        const match = savedProjects.find((p) => p.id === file.projectId);
                        if (match) {
                          openProjectRecord(match);
                          closeDialog();
                          return;
                        }
                        showToast(`Selected ${file.name} — browse device to open external file.`);
                      } else {
                        showToast(`Selected ${file.name} — browse device to open external copy.`);
                      }
                    }}
                    className="flex items-center gap-2 px-2 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700/70 bg-white dark:bg-zinc-800/70 hover:border-sky-500/60 text-left transition-colors"
                  >
                    <FileImage className="w-3.5 h-3.5 text-sky-500 shrink-0" />
                    <div className="min-w-0 flex-1">
                      <div className="text-[11px] font-medium truncate text-zinc-800 dark:text-zinc-100">
                        {file.name}
                      </div>
                      <div className="text-[9px] font-mono-nums text-zinc-500 dark:text-zinc-400">
                        {formatBytes(file.sizeBytes)}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* In-app Overwrite Confirmation (zero window.confirm) */}
        {mode === 'save' && overwriteTargetName && (
          <div
            role="alertdialog"
            aria-label="Confirm File Overwrite"
            className="rounded-xl border border-amber-500/60 bg-amber-500/10 p-3 flex flex-wrap items-center justify-between gap-2"
          >
            <div className="flex items-center gap-2 text-xs text-amber-800 dark:text-amber-200">
              <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0" />
              <span>
                <strong>{overwriteTargetName}</strong> already exists in this folder. Replace it?
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setOverwriteTargetName(null)}
                className="px-2.5 py-1 rounded-md border border-zinc-300 dark:border-zinc-700 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-200/60 dark:hover:bg-zinc-800"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  const cleanStem =
                    filenameStem.trim().replace(/[\\/:*?"<>|]+/g, '-').replace(/\.[^.]+$/, '') || 'Untitled';
                  void executeSave(cleanStem, overwriteTargetName);
                }}
                className="px-2.5 py-1 rounded-md bg-amber-600 hover:bg-amber-500 text-white text-xs font-semibold"
              >
                Overwrite
              </button>
            </div>
          </div>
        )}

        {mode === 'open' ? (
          <>
            {/* Filter Tabs */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1">
                {OPEN_FILTERS.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setOpenFilter(f.id)}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors ${
                      openFilter === f.id
                        ? 'bg-sky-600 text-white'
                        : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-700'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              {activeDoc && (
                <div className="flex items-center gap-1 rounded-md border border-zinc-200 dark:border-zinc-700 p-0.5 text-[11px]">
                  <button
                    type="button"
                    onClick={() => setOpenTarget('document')}
                    className={`px-2 py-0.5 rounded flex items-center gap-1 ${
                      openTarget === 'document'
                        ? 'bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 font-medium'
                        : 'text-zinc-500 dark:text-zinc-400'
                    }`}
                  >
                    <ImageIcon className="w-3 h-3" /> Document
                  </button>
                  <button
                    type="button"
                    onClick={() => setOpenTarget('layer')}
                    className={`px-2 py-0.5 rounded flex items-center gap-1 ${
                      openTarget === 'layer'
                        ? 'bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 font-medium'
                        : 'text-zinc-500 dark:text-zinc-400'
                    }`}
                  >
                    <Layers className="w-3 h-3" /> As Layer
                  </button>
                </div>
              )}
            </div>

            {/* Drag & Drop + Browse Device Zone */}
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragOver(true);
              }}
              onDragLeave={() => setIsDragOver(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragOver(false);
                if (e.dataTransfer.files?.length) addFilesToStage(e.dataTransfer.files);
              }}
              onClick={() => void handleBrowseDevice()}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  void handleBrowseDevice();
                }
              }}
              className={`rounded-xl border-2 border-dashed px-4 py-7 text-center cursor-pointer transition-colors ${
                isDragOver
                  ? 'border-sky-500 bg-sky-500/10'
                  : 'border-zinc-300 dark:border-zinc-700 hover:border-sky-500/70 hover:bg-zinc-50 dark:hover:bg-zinc-800/50'
              }`}
            >
              <Upload className="w-7 h-7 mx-auto mb-2 text-sky-500" />
              <p className="text-sm font-medium text-zinc-800 dark:text-zinc-100">
                Click to browse your device or drag & drop files here
              </p>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-1">
                Supports PNG, JPG, WebP, TIFF, BMP, SVG, DXF, RAW, PSD, .pmd &amp; legacy .pmaster
              </p>
            </div>

            {/* Staged Files Queue */}
            {stagedFiles.length > 0 && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                  <span>Selected Files ({stagedFiles.length})</span>
                  <button
                    type="button"
                    onClick={() => {
                      releaseStagedPreviews(stagedFiles);
                      setStagedFiles([]);
                    }}
                    className="text-rose-500 hover:text-rose-400"
                  >
                    Clear All
                  </button>
                </div>
                <div className="max-h-40 overflow-y-auto space-y-1 pr-1">
                  {stagedFiles.map((item) => {
                    const isProject = isPmdProjectFilename(item.file.name);
                    return (
                      <div
                        key={item.id}
                        className="flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg bg-zinc-100 dark:bg-zinc-800/80 border border-zinc-200 dark:border-zinc-700/70"
                      >
                        <div className="w-9 h-9 rounded-md overflow-hidden shrink-0 bg-zinc-200 dark:bg-zinc-900 flex items-center justify-center">
                          {item.previewUrl ? (
                            <img
                              src={item.previewUrl}
                              alt={item.file.name}
                              className="w-full h-full object-cover"
                            />
                          ) : isProject ? (
                            <img
                              src={BRAND_EMBLEM_URL}
                              alt=""
                              aria-hidden="true"
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <FileImage className="w-4 h-4 text-sky-500" />
                          )}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="text-xs font-medium truncate text-zinc-900 dark:text-zinc-100">
                            {item.file.name}
                          </div>
                          <div className="text-[10px] text-zinc-500 dark:text-zinc-400 font-mono-nums">
                            {formatBytes(item.file.size)}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
                            setStagedFiles((prev) => prev.filter((s) => s.id !== item.id));
                          }}
                          aria-label={`Remove ${item.file.name}`}
                          className="p-1 rounded hover:bg-zinc-200 dark:hover:bg-zinc-700 text-zinc-400 hover:text-rose-500"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Recent Local Projects */}
            {recentList.length > 0 && (
              <div className="space-y-2 pt-1 border-t border-zinc-200 dark:border-zinc-800">
                <div className="flex items-center gap-1.5 text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                  <Clock className="w-3.5 h-3.5" /> Recent Local Projects
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                  {recentList.map((proj) => (
                    <button
                      key={proj.id}
                      type="button"
                      onClick={() => {
                        openProjectRecord(proj);
                        closeDialog();
                      }}
                      className="flex items-center gap-2.5 p-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 hover:border-sky-500/60 hover:bg-zinc-50 dark:hover:bg-zinc-800/70 text-left transition-colors"
                    >
                      <div className="w-9 h-9 rounded-md overflow-hidden bg-zinc-200 dark:bg-zinc-900 shrink-0 flex items-center justify-center">
                        {proj.originalDataUrl ? (
                          <img
                            src={proj.originalDataUrl}
                            alt={proj.name}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <img
                            src={BRAND_EMBLEM_URL}
                            alt=""
                            aria-hidden="true"
                            className="w-full h-full object-cover"
                          />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-medium truncate text-zinc-900 dark:text-zinc-100">
                          {proj.name}
                        </div>
                        <div className="text-[10px] text-zinc-500 dark:text-zinc-400 font-mono-nums">
                          {proj.width}×{proj.height} px
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}

            <input
              ref={browseInputRef}
              type="file"
              multiple
              accept={currentFilterMeta.accept}
              onChange={(e) => {
                if (e.target.files?.length) addFilesToStage(e.target.files);
                e.target.value = '';
              }}
              className="hidden"
            />
          </>
        ) : (
          <>
            {/* File Name Row */}
            <div className="space-y-1.5">
              <label
                htmlFor="universal-save-filename"
                className="block text-[11px] font-semibold uppercase tracking-wide text-zinc-500 dark:text-zinc-400"
              >
                File Name
              </label>
              <div className="flex items-stretch gap-0 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 overflow-hidden focus-within:ring-2 focus-within:ring-emerald-500/60">
                <input
                  id="universal-save-filename"
                  type="text"
                  value={filenameStem}
                  onChange={(e) => setFilenameStem(e.target.value)}
                  placeholder="Enter file name"
                  className="flex-1 min-w-0 px-3 py-2 text-sm bg-transparent text-zinc-900 dark:text-zinc-100 outline-none"
                />
                <span className="px-3 py-2 text-sm font-mono-nums font-medium bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 border-l border-zinc-300 dark:border-zinc-700">
                  {currentSaveMeta.ext}
                </span>
              </div>
            </div>

            {/* Grouped Format Picker */}
            <div className="space-y-3">
              {saveGroups.map((group) => {
                const items = SAVE_FORMATS.filter((f) => f.group === group);
                return (
                  <div key={group} className="space-y-1.5">
                    <div className="text-[11px] font-semibold uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
                      {group}
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                      {items.map((fmt) => {
                        const selected = saveFormat === fmt.id;
                        return (
                          <button
                            key={fmt.id}
                            type="button"
                            onClick={() => setSaveFormat(fmt.id)}
                            className={`text-left px-3 py-2 rounded-lg border transition-colors ${
                              selected
                                ? 'border-emerald-500 bg-emerald-500/10 text-zinc-900 dark:text-zinc-50'
                                : 'border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-800/40 hover:border-zinc-300 dark:hover:border-zinc-600 text-zinc-700 dark:text-zinc-300'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1">
                              <span className="flex items-center gap-1.5 text-xs font-semibold">
                                {fmt.id === 'pmd' && (
                                  <img
                                    src={BRAND_EMBLEM_URL}
                                    alt=""
                                    aria-hidden="true"
                                    className="w-3.5 h-3.5 rounded-xs object-cover shrink-0"
                                  />
                                )}
                                {fmt.label}
                              </span>
                              <span className="text-[10px] font-mono-nums text-zinc-500 dark:text-zinc-400">
                                {fmt.ext}
                              </span>
                            </div>
                            <div className="text-[10px] text-zinc-500 dark:text-zinc-400 truncate mt-0.5">
                              {fmt.desc}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Format Options */}
            <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-800/40 p-3 space-y-2.5">
              {currentSaveMeta.lossy && (
                <div className="flex items-center justify-between gap-3">
                  <label htmlFor="universal-save-quality" className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                    Quality
                  </label>
                  <div className="flex items-center gap-2.5 flex-1 max-w-xs">
                    <input
                      id="universal-save-quality"
                      type="range"
                      min={10}
                      max={100}
                      value={quality}
                      onChange={(e) => setQuality(Number(e.target.value))}
                      className="studio-slider flex-1"
                    />
                    <span className="text-xs font-mono-nums w-9 text-right text-zinc-700 dark:text-zinc-300">
                      {quality}%
                    </span>
                  </div>
                </div>
              )}

              {currentSaveMeta.alpha && (
                <label className="flex items-center gap-2 text-xs text-zinc-700 dark:text-zinc-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={transparentBg}
                    onChange={(e) => setTransparentBg(e.target.checked)}
                    className="rounded border-zinc-400 accent-emerald-600"
                  />
                  Preserve transparent background
                </label>
              )}

              {saveFormat === 'pmd' && (
                <label className="flex items-center gap-2 text-xs text-zinc-700 dark:text-zinc-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={alsoSaveVault}
                    onChange={(e) => setAlsoSaveVault(e.target.checked)}
                    className="rounded border-zinc-400 accent-emerald-600"
                  />
                  Also save a copy in Local Vault for quick reopening
                </label>
              )}

              <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                Choose your exact destination folder on supported desktop browsers, or save directly via Downloads.
              </p>
            </div>
          </>
        )}
      </div>
    </UniversalDialog>
  );
};
