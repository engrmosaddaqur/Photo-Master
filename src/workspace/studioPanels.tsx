import React, { Suspense, lazy } from 'react';
import { RightPanelTab } from '../types/editor';
import { CanvasErrorBoundary } from '../components/CanvasErrorBoundary';
import { LayersPanel } from '../panels/LayersPanel';
import { AdjustmentsPanel } from '../panels/AdjustmentsPanel';
import { PresetsPanel } from '../panels/PresetsPanel';
import { ColorPanel, NavigatorPanel, PropertiesPanel } from '../panels/PropertiesHistoryColorPanels';
import { HistoryPanel } from '../panels/HistoryPanel';

const ChannelsPanel = lazy(() =>
  import('../panels/StudioToolsPanels').then((m) => ({ default: m.ChannelsPanel }))
);
const PathsPanel = lazy(() =>
  import('../panels/StudioToolsPanels').then((m) => ({ default: m.PathsPanel }))
);
const ActionsPanel = lazy(() =>
  import('../panels/StudioToolsPanels').then((m) => ({ default: m.ActionsPanel }))
);
const BrushSettingsPanel = lazy(() =>
  import('../panels/VideoPanels').then((m) => ({ default: m.BrushSettingsPanel }))
);
const InfoPanel = lazy(() =>
  import('../panels/VideoPanels').then((m) => ({ default: m.InfoPanel }))
);
const NotesPanel = lazy(() =>
  import('../panels/VideoPanels').then((m) => ({ default: m.NotesPanel }))
);
const CloneSourcePanel = lazy(() =>
  import('../panels/PanelChrome').then((m) => ({ default: m.CloneSourcePanel }))
);
const TimelinePanel = lazy(() =>
  import('../panels/TimelinePanel').then((m) => ({ default: m.TimelinePanel }))
);
const AiAssistantPanel = lazy(() =>
  import('../panels/AiAssistantPanel').then((m) => ({ default: m.AiAssistantPanel }))
);

const PanelLoadingFallback: React.FC = () => (
  <div className="flex items-center justify-center py-6 px-3 text-[11px] text-sky-300/80 bg-[#0b1623]/40">
    Loading panel…
  </div>
);

const PANEL_LABELS: Record<RightPanelTab, string> = {
  layers: 'Layers Panel',
  properties: 'Properties Panel',
  adjustments: 'Adjustments Panel',
  presets: 'Presets Panel',
  color: 'Color Panel',
  history: 'History Panel',
  navigator: 'Navigator Panel',
  channels: 'Channels Panel',
  paths: 'Paths Panel',
  'brush-settings': 'Brush Settings Panel',
  actions: 'Actions Panel',
  info: 'Info Panel',
  notes: 'Notes Panel',
  'clone-source': 'Clone Source Panel',
  timeline: 'Timeline Panel',
  'ai-assistant': 'Smart Tools Panel',
};

const renderRawStudioPanel = (panelId: RightPanelTab): React.ReactNode => {
  switch (panelId) {
    case 'layers':
      return <LayersPanel />;
    case 'properties':
      return <PropertiesPanel />;
    case 'adjustments':
      return <AdjustmentsPanel />;
    case 'presets':
      return <PresetsPanel />;
    case 'color':
      return <ColorPanel />;
    case 'history':
      return <HistoryPanel />;
    case 'navigator':
      return <NavigatorPanel />;
    case 'channels':
      return <ChannelsPanel />;
    case 'paths':
      return <PathsPanel />;
    case 'brush-settings':
      return <BrushSettingsPanel />;
    case 'actions':
      return <ActionsPanel />;
    case 'info':
      return <InfoPanel />;
    case 'notes':
      return <NotesPanel />;
    case 'clone-source':
      return <CloneSourcePanel />;
    case 'timeline':
      return <TimelinePanel />;
    case 'ai-assistant':
      return <AiAssistantPanel />;
    default:
      return null;
  }
};

export const renderStudioPanel = (panelId: RightPanelTab): React.ReactNode => {
  const content = renderRawStudioPanel(panelId);
  if (!content) return null;
  return (
    <CanvasErrorBoundary compact label={PANEL_LABELS[panelId] ?? 'Studio Panel'}>
      <Suspense fallback={<PanelLoadingFallback />}>{content}</Suspense>
    </CanvasErrorBoundary>
  );
};
