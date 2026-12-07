import React from 'react';
import { EditorProvider, useEditor } from './state/EditorContext';
import { DesktopWorkspace } from './components/DesktopWorkspace';
import { AndroidWorkspace } from './components/AndroidWorkspace';
import { BeforeAfterModal } from './components/BeforeAfterModal';
import { ExportModal } from './components/ExportModal';
import { WorkflowModal } from './components/WorkflowModal';
import { AboutModal } from './components/AboutModal';

const WorkspaceRouter: React.FC = () => {
  const { isAndroidLayout, toastMessage } = useEditor();

  return (
    <>
      {isAndroidLayout ? <AndroidWorkspace /> : <DesktopWorkspace />}
      <BeforeAfterModal />
      <ExportModal />
      <WorkflowModal />
      <AboutModal />

      {toastMessage && (
        <div className="fixed bottom-12 left-1/2 -translate-x-1/2 z-[60] px-4 py-2 rounded-xl bg-zinc-900 dark:bg-zinc-100 text-zinc-100 dark:text-zinc-950 text-xs font-medium shadow-2xl border border-zinc-700/40 pointer-events-none">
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
