import React from 'react';
import { RightPanelTab } from '../types/editor';
import { LayersPanel } from '../panels/LayersPanel';
import { AdjustmentsPanel } from '../panels/AdjustmentsPanel';
import { PresetsPanel } from '../panels/PresetsPanel';
import { ColorPanel, NavigatorPanel, PropertiesPanel } from '../panels/PropertiesHistoryColorPanels';
import { HistoryPanel } from '../panels/HistoryPanel';
import { ActionsPanel, ChannelsPanel, PathsPanel } from '../panels/StudioToolsPanels';
import { BrushSettingsPanel, InfoPanel, NotesPanel } from '../panels/VideoPanels';
import { CloneSourcePanel } from '../panels/PanelChrome';
import { TimelinePanel } from '../panels/TimelinePanel';
import { AiAssistantPanel } from '../panels/AiAssistantPanel';

export const renderStudioPanel = (panelId: RightPanelTab): React.ReactNode => {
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
