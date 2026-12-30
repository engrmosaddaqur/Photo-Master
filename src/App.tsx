import React, { Suspense, lazy, useEffect, useState } from 'react';
import { EditorProvider, useEditor } from './state/EditorContext';
import { GlobalShortcuts } from './components/GlobalShortcuts';
import { OfflineIndicator } from './components/PWAPrompts';
import { UniversalDialogManager } from './components/UniversalDialogManager';
import { UniversalFileDialog } from './components/UniversalFileDialog';
import { CanvasErrorBoundary } from './components/CanvasErrorBoundary';
import { useClipboardImagePaste } from './hooks/useClipboardImagePaste';
import { usePwaFileLaunchQueue } from './hooks/usePwaFileLaunchQueue';
import { CanvasProofingOverlay } from './components/CanvasProofingOverlay';

const DesktopWorkspace = lazy(() =>
  import('./components/DesktopWorkspace').then((m) => ({ default: m.DesktopWorkspace }))
);
const AndroidWorkspace = lazy(() =>
  import('./components/AndroidWorkspace').then((m) => ({ default: m.AndroidWorkspace }))
);
const DetachedPanelView = lazy(() =>
  import('./workspace/DetachedPanelView').then((m) => ({ default: m.DetachedPanelView }))
);

const WorkspaceShellFallback: React.FC = () => (
  <div className="min-h-screen w-full bg-[#050b12] flex items-center justify-center text-sky-300 text-xs font-medium tracking-wide">
    Loading studio workspace…
  </div>
);

const BeforeAfterModal = lazy(() =>
  import('./components/BeforeAfterModal').then((m) => ({ default: m.BeforeAfterModal }))
);
const ExportModal = lazy(() =>
  import('./components/ExportModal').then((m) => ({ default: m.ExportModal }))
);
const WorkflowModal = lazy(() =>
  import('./components/WorkflowModal').then((m) => ({ default: m.WorkflowModal }))
);
const AboutModal = lazy(() =>
  import('./components/AboutModal').then((m) => ({ default: m.AboutModal }))
);
const BatchProcessModal = lazy(() =>
  import('./components/BatchProcessModal').then((m) => ({ default: m.BatchProcessModal }))
);
const ShortcutsModal = lazy(() =>
  import('./components/ShortcutsModal').then((m) => ({ default: m.ShortcutsModal }))
);
const SettingsModal = lazy(() =>
  import('./components/SettingsModal').then((m) => ({ default: m.SettingsModal }))
);
const CameraCaptureModal = lazy(() =>
  import('./components/CameraCaptureModal').then((m) => ({ default: m.CameraCaptureModal }))
);
const LiquifyModal = lazy(() =>
  import('./components/PhotoshopModals').then((m) => ({ default: m.LiquifyModal }))
);
const NewDocumentModal = lazy(() =>
  import('./components/PhotoshopModals').then((m) => ({ default: m.NewDocumentModal }))
);
const CanvasSizeModal = lazy(() =>
  import('./components/PhotoshopModals').then((m) => ({ default: m.CanvasSizeModal }))
);
const ImageSizeModal = lazy(() =>
  import('./components/PhotoshopModals').then((m) => ({ default: m.ImageSizeModal }))
);
const ResolutionEnhanceModal = lazy(() =>
  import('./components/ResolutionEnhanceModal').then((m) => ({ default: m.ResolutionEnhanceModal }))
);
const SelectAndMaskModal = lazy(() =>
  import('./components/SelectAndMaskModal').then((m) => ({ default: m.SelectAndMaskModal }))
);
const ColorRangeModal = lazy(() =>
  import('./components/ColorRangeWarpModals').then((m) => ({ default: m.ColorRangeModal }))
);
const ContentAwareScaleModal = lazy(() =>
  import('./components/ColorRangeWarpModals').then((m) => ({ default: m.ContentAwareScaleModal }))
);
const MeshWarpModal = lazy(() =>
  import('./components/ColorRangeWarpModals').then((m) => ({ default: m.MeshWarpModal }))
);
const RawDevelopModal = lazy(() =>
  import('./components/RawDevelopModal').then((m) => ({ default: m.RawDevelopModal }))
);
const MultiPhotoMergeModal = lazy(() =>
  import('./components/MultiPhotoMergeModal').then((m) => ({ default: m.MultiPhotoMergeModal }))
);
const VideoExtractModal = lazy(() =>
  import('./components/VideoExtractModal').then((m) => ({ default: m.VideoExtractModal }))
);
const PrintModal = lazy(() =>
  import('./components/PrintModal').then((m) => ({ default: m.PrintModal }))
);
const Mockup3DModal = lazy(() =>
  import('./components/Mockup3DModal').then((m) => ({ default: m.Mockup3DModal }))
);
const CommandPaletteModal = lazy(() =>
  import('./components/CommandPaletteModal').then((m) => ({ default: m.CommandPaletteModal }))
);
const ComparisonLabModal = lazy(() =>
  import('./components/ComparisonLabModal').then((m) => ({ default: m.ComparisonLabModal }))
);

const WorkspaceRouter: React.FC = () => {
  const {
    isAndroidLayout,
    language,
    toastMessage,
    mockup3dModalOpen,
    setMockup3dModalOpen,
    importImageFiles,
    showToast,
  } = useEditor();

  useClipboardImagePaste((files) => {
    void importImageFiles(files);
    showToast(`Pasted ${files.length} image${files.length === 1 ? '' : 's'} from clipboard`);
  });

  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [comparisonLabOpen, setComparisonLabOpen] = useState(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandPaletteOpen((v) => !v);
      }
    };
    const onOpenLab = () => setComparisonLabOpen(true);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('photomaster-open-comparison-lab', onOpenLab);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('photomaster-open-comparison-lab', onOpenLab);
    };
  }, []);

  usePwaFileLaunchQueue((files) => {
    void importImageFiles(files);
    showToast(`Opened ${files.length} launched file${files.length === 1 ? '' : 's'}`);
  });

  return (
    <>
      <GlobalShortcuts />
      <CanvasErrorBoundary label={isAndroidLayout ? 'Mobile Workspace' : 'Desktop Workspace'}>
        <Suspense fallback={<WorkspaceShellFallback />}>
          {isAndroidLayout ? <AndroidWorkspace /> : <DesktopWorkspace />}
        </Suspense>
      </CanvasErrorBoundary>
      <CanvasErrorBoundary label="Editor Modals" compact>
        <Suspense fallback={null}>
          <BeforeAfterModal />
          <ExportModal />
          <CanvasErrorBoundary compact label="Batch Process Studio">
            <BatchProcessModal />
          </CanvasErrorBoundary>
          <WorkflowModal />
          <AboutModal />
          <ShortcutsModal />
          <SettingsModal />
          <CameraCaptureModal />
          <NewDocumentModal />
          <ImageSizeModal />
          <ResolutionEnhanceModal />
          <CanvasSizeModal />
          <LiquifyModal />
          <MeshWarpModal />
          <ContentAwareScaleModal />
          <ColorRangeModal />
          <CanvasErrorBoundary compact label="Select and Mask Studio">
            <SelectAndMaskModal />
          </CanvasErrorBoundary>
          <CanvasErrorBoundary compact label="RAW Develop Studio">
            <RawDevelopModal />
          </CanvasErrorBoundary>
          <MultiPhotoMergeModal />
          <VideoExtractModal />
          <PrintModal />
        </Suspense>
      </CanvasErrorBoundary>
      {mockup3dModalOpen && (
        <CanvasErrorBoundary
          label="3D Mockup Studio"
          onRecover={() => setMockup3dModalOpen(false)}
        >
          <Suspense fallback={null}>
            <Mockup3DModal open={mockup3dModalOpen} onClose={() => setMockup3dModalOpen(false)} />
          </Suspense>
        </CanvasErrorBoundary>
      )}
      {commandPaletteOpen && (
        <CanvasErrorBoundary compact label="Command Palette" onRecover={() => setCommandPaletteOpen(false)}>
          <Suspense fallback={null}>
            <CommandPaletteModal
              open={commandPaletteOpen}
              onClose={() => setCommandPaletteOpen(false)}
              onOpenComparisonLab={() => setComparisonLabOpen(true)}
            />
          </Suspense>
        </CanvasErrorBoundary>
      )}
      {comparisonLabOpen && (
        <CanvasErrorBoundary compact label="Comparison Lab" onRecover={() => setComparisonLabOpen(false)}>
          <Suspense fallback={null}>
            <ComparisonLabModal open={comparisonLabOpen} onClose={() => setComparisonLabOpen(false)} />
          </Suspense>
        </CanvasErrorBoundary>
      )}
      <CanvasProofingOverlay />
      <UniversalFileDialog />
      <UniversalDialogManager />
      <OfflineIndicator language={language} />

      {toastMessage && (
        <div className="fixed bottom-12 left-1/2 -translate-x-1/2 z-[60] px-4 py-2 rounded-xl bg-zinc-900 dark:bg-zinc-100 text-zinc-100 dark:text-zinc-950 text-xs font-medium shadow-2xl border border-zinc-700/40 pointer-events-none studio-toast-enter">
          {toastMessage}
        </div>
      )}
    </>
  );
};

export default function App() {
  const detachedPanelId =
    typeof window !== 'undefined'
      ? new URLSearchParams(window.location.search).get('detachedPanel')
      : null;

  return (
    <EditorProvider>
      {detachedPanelId ? (
        <CanvasErrorBoundary compact label="Detached Panel">
          <Suspense fallback={<WorkspaceShellFallback />}>
            <DetachedPanelView panelId={detachedPanelId} />
          </Suspense>
        </CanvasErrorBoundary>
      ) : (
        <WorkspaceRouter />
      )}
    </EditorProvider>
  );
}
