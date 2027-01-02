import React, { useState } from 'react';
import { BookOpen, CheckCircle2, ChevronRight, Play, Sparkles, X } from 'lucide-react';
import { useEditor } from '../state/EditorContext';
import { translate } from '../i18n/translations';
import { SAMPLE_PHOTOS } from '../services/samplePhotos';
import { useAccessibleDialog } from '../hooks/useAccessibleDialog';

export interface GuidedLesson {
  id: string;
  title: string;
  subtitle: string;
  duration: string;
  sampleIndex: number;
  steps: string[];
  actionLabel: string;
  onLaunch: (ctx: ReturnType<typeof useEditor>) => void;
}

export const GUIDED_LESSONS: GuidedLesson[] = [
  {
    id: 'portrait-retouch',
    title: 'Portrait Retouch & Smart Grade',
    subtitle: 'One-click preset + Frequency Separation + skin tone polish',
    duration: '3 min',
    sampleIndex: 0,
    steps: [
      'Open the bundled studio portrait photo.',
      'Apply a balanced preset from the Presets panel.',
      'Switch to Clone / Healing tool and enable Ghost Overlay for clean blemishes.',
      'Add a subtle Unsharp Mask Smart Filter and toggle Invert Mask to sharpen only eyes.',
    ],
    actionLabel: 'Start Portrait Lesson',
    onLaunch: (ctx) => {
      const sample = SAMPLE_PHOTOS[0];
      if (sample) ctx.openSamplePhoto(sample.url, sample.name);
      ctx.setActiveTool('healing');
      ctx.setShowHomeScreen(false);
    },
  },
  {
    id: 'landscape-hdr',
    title: 'Landscape Color & Dynamic Range',
    subtitle: 'Non-destructive grading, rulers, and ICC profile export',
    duration: '4 min',
    sampleIndex: 1,
    steps: [
      'Open the mountain landscape sample.',
      'Adjust Exposure, Vibrance, and Split Toning or load a .cube LUT.',
      'Toggle Before/After split compare to inspect highlights.',
      'Export with sRGB or Display P3 color profile embedded.',
    ],
    actionLabel: 'Start Landscape Lesson',
    onLaunch: (ctx) => {
      const sample = SAMPLE_PHOTOS[1];
      if (sample) ctx.openSamplePhoto(sample.url, sample.name);
      ctx.setActiveTool('move');
      ctx.setShowHomeScreen(false);
    },
  },
  {
    id: 'vector-vertices',
    title: 'Vector Crest & Vertex Editing',
    subtitle: 'Convert shapes into editable Bezier nodes with grid snap',
    duration: '2 min',
    sampleIndex: 2,
    steps: [
      'Add a Shape Layer from the Layer menu or toolbar.',
      'Click "Edit Shape Vertices" to open the interactive Bezier editor.',
      'Drag nodes, toggle Smooth vs Corner, enable Grid Snap, or Flatten to a crisp polygon.',
      'Group shapes inside an Artboard with Clip enabled and export standalone PNG.',
    ],
    actionLabel: 'Start Vector Lesson',
    onLaunch: (ctx) => {
      const sample = SAMPLE_PHOTOS[2];
      if (sample) ctx.openSamplePhoto(sample.url, sample.name);
      ctx.setActiveTool('shape');
      ctx.setShowHomeScreen(false);
    },
  },
  {
    id: 'product-mockup',
    title: 'Product Cutout & 3D Mockup',
    subtitle: 'Smart guides alignment, shadows, and 3D packaging preview',
    duration: '3 min',
    sampleIndex: 3,
    steps: [
      'Open the product sample photo.',
      'Drag layers to watch magnetic Smart Guides snap to centers and thirds.',
      'Preview your artwork wrapped on a device/packaging inside 3D Product Mockup.',
      'Save a custom .pmpack bundle to reuse your workspace presets offline.',
    ],
    actionLabel: 'Start Mockup Lesson',
    onLaunch: (ctx) => {
      const sample = SAMPLE_PHOTOS[3];
      if (sample) ctx.openSamplePhoto(sample.url, sample.name);
      ctx.setActiveTool('move');
      ctx.setShowHomeScreen(false);
    },
  },
];

interface GuidedTourModalProps {
  open: boolean;
  onClose: () => void;
}

export const GuidedTourModal: React.FC<GuidedTourModalProps> = ({ open, onClose }) => {
  const editor = useEditor();
  const [selectedId, setSelectedId] = useState<string>(GUIDED_LESSONS[0].id);
  const [completedIds, setCompletedIds] = useState<string[]>([]);
  const dialogRef = useAccessibleDialog<HTMLDivElement>(open, onClose);

  if (!open) return null;

  const activeLesson = GUIDED_LESSONS.find((l) => l.id === selectedId) ?? GUIDED_LESSONS[0];

  const handleLaunch = () => {
    activeLesson.onLaunch(editor);
    setCompletedIds((prev) => (prev.includes(activeLesson.id) ? prev : [...prev, activeLesson.id]));
    editor.showToast(`Started lesson: ${activeLesson.title}`);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label={translate(editor.language, 'modal.guidedTour')}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl rounded-xl border border-zinc-700 bg-zinc-950 text-zinc-100 shadow-2xl overflow-hidden focus:outline-none"
      >
        <div className="px-4 py-3 border-b border-zinc-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-sky-400" />
            <h2 className="text-sm font-semibold">{translate(editor.language, 'modal.guidedTour')}</h2>
            <span className="text-[10px] px-1.5 py-0.5 rounded bg-zinc-800 text-zinc-400">
              Offline • Bundled Samples
            </span>
          </div>
          <button
            type="button"
            aria-label={translate(editor.language, 'modal.close')}
            onClick={onClose}
            className="p-1 rounded hover:bg-zinc-800 text-zinc-400 hover:text-zinc-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 min-h-[300px]">
          <div className="md:col-span-5 border-b md:border-b-0 md:border-r border-zinc-800 p-2 space-y-1">
            {GUIDED_LESSONS.map((lesson) => {
              const isActive = lesson.id === activeLesson.id;
              const isDone = completedIds.includes(lesson.id);
              return (
                <button
                  key={lesson.id}
                  type="button"
                  onClick={() => setSelectedId(lesson.id)}
                  className={`w-full text-left p-2.5 rounded-lg border transition-colors ${
                    isActive
                      ? 'border-sky-500/60 bg-sky-500/10'
                      : 'border-transparent hover:bg-zinc-900'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-zinc-100">{lesson.title}</span>
                    {isDone ? (
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    ) : (
                      <ChevronRight className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
                    )}
                  </div>
                  <p className="text-[10px] text-zinc-400 mt-0.5">{lesson.subtitle}</p>
                  <span className="inline-block mt-1 text-[9px] uppercase tracking-wider text-sky-400/90">
                    {lesson.duration}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="md:col-span-7 p-4 flex flex-col justify-between gap-4">
            <div>
              <div className="flex items-center gap-1.5 text-sky-400 text-[11px] font-medium mb-1">
                <Sparkles className="w-3.5 h-3.5" />
                <span>Step-by-Step Workflow</span>
              </div>
              <h3 className="text-base font-semibold">{activeLesson.title}</h3>
              <p className="text-xs text-zinc-400 mt-1">{activeLesson.subtitle}</p>
              <ol className="mt-4 space-y-2.5">
                {activeLesson.steps.map((step, i) => (
                  <li key={i} className="flex items-start gap-2.5 text-xs text-zinc-300">
                    <span className="w-5 h-5 rounded-full bg-zinc-800 border border-zinc-700 text-[10px] font-mono flex items-center justify-center shrink-0 text-sky-400">
                      {i + 1}
                    </span>
                    <span className="pt-0.5">{step}</span>
                  </li>
                ))}
              </ol>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-zinc-800">
              <button
                type="button"
                onClick={onClose}
                className="px-3 py-1.5 rounded-md bg-zinc-800 hover:bg-zinc-700 text-xs text-zinc-300"
              >
                Close
              </button>
              <button
                type="button"
                onClick={handleLaunch}
                className="px-3.5 py-1.5 rounded-md bg-sky-500 hover:bg-sky-400 text-zinc-950 font-semibold text-xs flex items-center gap-1.5"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                {activeLesson.actionLabel}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
