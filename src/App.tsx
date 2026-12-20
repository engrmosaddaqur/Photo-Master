import React from 'react';
import { EditorProvider, useEditor } from './state/EditorContext';
import { DesktopWorkspace } from './components/DesktopWorkspace';
import { AndroidWorkspace } from './components/AndroidWorkspace';
import { BeforeAfterModal } from './components/BeforeAfterModal';
import { ExportModal } from './components/ExportModal';
import { WorkflowModal } from './components/WorkflowModal';
import { AboutModal } from './components/AboutModal';
import { BatchProcessModal } from './components/BatchProcessModal';
import { ShortcutsModal } from './components/ShortcutsModal';
import { SettingsModal } from './components/SettingsModal';
import { CameraCaptureModal } from './components/CameraCaptureModal';
import { LiquifyModal, NewDocumentModal, CanvasSizeModal, ImageSizeModal } from './components/PhotoshopModals';
import { ResolutionEnhanceModal } from './components/ResolutionEnhanceModal';
import { SelectAndMaskModal } from './components/SelectAndMaskModal';
import { ColorRangeModal, ContentAwareScaleModal, MeshWarpModal } from './components/ColorRangeWarpModals';
import { RawDevelopModal } from './components/RawDevelopModal';
import { MultiPhotoMergeModal } from './components/MultiPhotoMergeModal';
import { VideoExtractModal } from './components/VideoExtractModal';
import { PrintModal } from './components/PrintModal';
import { GlobalShortcuts } from './components/GlobalShortcuts';
import { Mockup3DModal } from './components/Mockup3DModal';
import { OfflineIndicator } from './components/PWAPrompts';
import { UniversalDialogManager } from './components/UniversalDialogManager';
import { UniversalFileDialog } from './components/UniversalFileDialog';

const WorkspaceRouter: React.FC = () => {
  const { isAndroidLayout, toastMessage, mockup3dModalOpen, setMockup3dModalOpen } = useEditor();

  return (
    <>
      <GlobalShortcuts />
      {isAndroidLayout ? <AndroidWorkspace /> : <DesktopWorkspace />}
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
      <Mockup3DModal open={mockup3dModalOpen} onClose={() => setMockup3dModalOpen(false)} />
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
  return (
    <EditorProvider>
      <WorkspaceRouter />
    </EditorProvider>
  );
}
