import React, { Suspense, lazy } from 'react';
import { EditorProvider, useEditor } from './state/EditorContext';
import { DesktopWorkspace } from './components/DesktopWorkspace';
import { AndroidWorkspace } from './components/AndroidWorkspace';
import { GlobalShortcuts } from './components/GlobalShortcuts';
import { OfflineIndicator } from './components/PWAPrompts';
import { UniversalDialogManager } from './components/UniversalDialogManager';
import { UniversalFileDialog } from './components/UniversalFileDialog';
import { CanvasErrorBoundary } from './components/CanvasErrorBoundary';
import { DetachedPanelView } from './workspace/DetachedPanelView';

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

const WorkspaceRouter: React.FC = () => {
  const { isAndroidLayout, toastMessage, mockup3dModalOpen, setMockup3dModalOpen } = useEditor();

  return (
    <>
      <GlobalShortcuts />
      <CanvasErrorBoundary label={isAndroidLayout ? 'Mobile Workspace' : 'Desktop Workspace'}>
        {isAndroidLayout ? <AndroidWorkspace /> : <DesktopWorkspace />}
      </CanvasErrorBoundary>
      <CanvasErrorBoundary label="Editor Modals" compact>
        <Suspense fallback={null}>
          <BeforeAfterModal />
          <ExportModal />
          <BatchProcessModal />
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
          <SelectAndMaskModal />
          <RawDevelopModal />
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
      <UniversalFileDialog />
      <UniversalDialogManager />
      <OfflineIndicator />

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
        <DetachedPanelView panelId={detachedPanelId} />
      ) : (
        <WorkspaceRouter />
      )}
    </EditorProvider>
  );
}
