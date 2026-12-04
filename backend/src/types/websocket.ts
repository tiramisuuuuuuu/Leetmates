import type { WSContext } from 'hono/ws';

export type UserId = string;

// offline: no open connection
// online:  connected, browsing LeetCode
// solving: connected, currently on a LeetCode problem page
export type PresenceStatus = 'offline' | 'online' | 'solving';

export interface FriendPresence {
  uid: UserId;
  username: string;
  profilePath: string | null;
  status: PresenceStatus;
  leetcodeProblem: string | null; // problem slug, e.g. "two-sum"
  lastSeen: string | null; // ISO timestamp of last disconnect
}

export interface WebsocketElement {
  connections: Map<
    number,
    { websocket: WSContext; leetcodeProblem: string | null }
  >;
  presence: FriendPresence;
  activitySharing: boolean;
}

export interface PresenceSnapshot {
  type: 'presence:snapshot';
  self: FriendPresence;
  friends: FriendPresence[];
  activitySharing: boolean;
}

export interface ActivitySharingUpdate {
  type: 'activity-sharing:update';
  activitySharing: boolean;
}

export interface PresenceUpdate {
  type: 'presence:update';
  friend: FriendPresence;
}

export interface FriendRequestNotification {
  type: 'friend-request';
  senderId: UserId;
  username: string;
  showToast: boolean;
}

export interface FriendshipAdded {
  type: 'friendship:added';
  friend: FriendPresence;
  notificationsEnabled: boolean;
}

export interface FriendshipRemoved {
  type: 'friendship:removed';
  friendId: UserId;
}

export interface ErrorMessage {
  type: 'error';
  code: string;
  message: string;
}

export type ServerMessage =
  | PresenceSnapshot
  | ActivitySharingUpdate
  | PresenceUpdate
  | FriendRequestNotification
  | FriendshipAdded
  | FriendshipRemoved
  | ErrorMessage;

export interface LeetcodeStatusMessage {
  type: 'leetcode:status';
  leetcodeProblem: string | null;
}

export interface PingMessage {
  type: 'ping';
}

export type ClientMessage = LeetcodeStatusMessage | PingMessage;
