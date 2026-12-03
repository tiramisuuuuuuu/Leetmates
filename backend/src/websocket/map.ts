import type { UserId, WebsocketElement } from '../types/websocket';

export const websocketMap: Record<UserId, WebsocketElement> = {};

export function sendToUser(userId: UserId, message: string) {
  const entry = websocketMap[userId];
  if (!entry) return;

  for (const { websocket } of entry.connections.values()) {
    try {
      websocket.send(message);
    } catch (error) {
      console.error('Failed to send websocket message:', error);
    }
  }
}
