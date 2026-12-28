import { ThemeMode, ToolId } from '../types/editor';

export const MULTI_WINDOW_SYNC_CHANNEL = 'photomaster-multi-window-sync-v1';

export type MultiWindowSyncPayload =
  | { type: 'select-layer'; layerId: string | null }
  | { type: 'select-doc'; docId: string }
  | { type: 'active-tool'; tool: ToolId }
  | { type: 'brush-color'; color: string }
  | { type: 'background-color'; color: string }
  | { type: 'brush-size'; size: number }
  | { type: 'brush-opacity'; opacity: number }
  | { type: 'theme'; theme: ThemeMode }
  | { type: 'layer-props'; layerId: string; patch: Record<string, unknown> }
  | { type: 'history-sync'; direction: 'undo' | 'redo' };

export interface MultiWindowSyncMessage {
  senderId: string;
  timestamp: number;
  payload: MultiWindowSyncPayload;
}

export interface MultiWindowSyncTransport {
  postMessage: (msg: MultiWindowSyncMessage) => void;
  close: () => void;
  onmessage: ((event: MessageEvent<MultiWindowSyncMessage>) => void) | null;
}

function createInstanceId(): string {
  return `win-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

/**
 * Echo-safe BroadcastChannel hub for live state synchronization between
 * the primary editor window and detached multi-monitor panel windows.
 */
export function createMultiWindowSyncHub(
  onRemoteMessage: (payload: MultiWindowSyncPayload, meta: { senderId: string; timestamp: number }) => void,
  options?: {
    channelName?: string;
    instanceId?: string;
    transportFactory?: (name: string) => MultiWindowSyncTransport | null;
  }
): {
  instanceId: string;
  broadcast: (payload: MultiWindowSyncPayload) => boolean;
  dispose: () => void;
} {
  const instanceId = options?.instanceId ?? createInstanceId();
  const channelName = options?.channelName ?? MULTI_WINDOW_SYNC_CHANNEL;

  let channel: MultiWindowSyncTransport | null = null;
  try {
    if (options?.transportFactory) {
      channel = options.transportFactory(channelName);
    } else if (typeof BroadcastChannel !== 'undefined') {
      channel = new BroadcastChannel(channelName) as unknown as MultiWindowSyncTransport;
    }
  } catch {
    channel = null;
  }

  if (channel) {
    channel.onmessage = (event: MessageEvent<MultiWindowSyncMessage>) => {
      const data = event?.data;
      if (!data || typeof data !== 'object' || !data.payload) return;
      if (data.senderId === instanceId) return;
      onRemoteMessage(data.payload, {
        senderId: data.senderId,
        timestamp: typeof data.timestamp === 'number' ? data.timestamp : Date.now(),
      });
    };
  }

  return {
    instanceId,
    broadcast(payload: MultiWindowSyncPayload): boolean {
      if (!channel) return false;
      try {
        channel.postMessage({
          senderId: instanceId,
          timestamp: Date.now(),
          payload,
        });
        return true;
      } catch {
        return false;
      }
    },
    dispose(): void {
      if (!channel) return;
      try {
        channel.onmessage = null;
        channel.close();
      } catch {
        // Ignore teardown errors
      }
      channel = null;
    },
  };
}
