import type { WSContext } from 'hono/ws';
import { sendToUser, websocketMap } from './map';
import {
  ClientMessage,
  FriendPresence,
  PresenceSnapshot,
  PresenceUpdate,
  ServerMessage,
  UserId,
} from '../types/websocket';
import { getUserInfo, getFriendList, saveLastSeen } from './db-access';

const PROBLEM_SLUG_REGEX = /^[a-z0-9-]{1,100}$/;

let nextConnectionId = 1;

type PresenceDependencies = {
  getUserInfo: typeof getUserInfo;
  getFriendList: typeof getFriendList;
  saveLastSeen: typeof saveLastSeen;
};

function parseClientMessage(value: unknown): ClientMessage | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;

  const message = value as Record<string, unknown>;
  if (message.type === 'ping') return { type: 'ping' };
  if (message.type !== 'leetcode:status') return null;

  const problem = message.leetcodeProblem;
  if (
    problem !== null &&
    (typeof problem !== 'string' || !PROBLEM_SLUG_REGEX.test(problem))
  ) {
    return null;
  }

  return { type: 'leetcode:status', leetcodeProblem: problem };
}

function send(ws: WSContext, message: ServerMessage) {
  try {
    ws.send(JSON.stringify(message));
  } catch (err) {
    console.error('Failed to send websocket message:', err);
  }
}

function presenceOf(user: {
  id: UserId;
  username: string;
  profilePath: string | null;
  lastSeen: Date | null;
}): FriendPresence {
  const entry = websocketMap[user.id];
  if (entry) return { ...entry.presence };

  return {
    uid: user.id,
    username: user.username,
    profilePath: user.profilePath,
    status: 'offline',
    leetcodeProblem: null,
    lastSeen: user.lastSeen?.toISOString() ?? null,
  };
}

async function broadcastToFriends(
  userId: UserId,
  presence: FriendPresence,
  getFriends: PresenceDependencies['getFriendList']
) {
  const friends = await getFriends(userId);
  const update: PresenceUpdate = { type: 'presence:update', friend: presence };

  friends.forEach((friend) => {
    sendToUser(friend.id, JSON.stringify(update));
  });
}

// Called when a friendship is created so both users see each other immediately.
export async function notifyNewFriendship(uidA: UserId, uidB: UserId) {
  const [userA, userB] = await Promise.all([
    getUserInfo(uidA),
    getUserInfo(uidB),
  ]);
  if (!userA || !userB) return;

  if (websocketMap[uidA]) {
    sendToUser(
      uidA,
      JSON.stringify({
        type: 'friendship:added',
        friend: presenceOf(userB),
        notificationsEnabled: userB.notificationsEnabled,
      })
    );
  }
  if (websocketMap[uidB]) {
    sendToUser(
      uidB,
      JSON.stringify({
        type: 'friendship:added',
        friend: presenceOf(userA),
        notificationsEnabled: userA.notificationsEnabled,
      })
    );
  }
}

export async function notifyFriendshipRemoved(uidA: UserId, uidB: UserId) {
  sendToUser(
    uidA,
    JSON.stringify({ type: 'friendship:removed', friendId: uidB })
  );
  sendToUser(
    uidB,
    JSON.stringify({ type: 'friendship:removed', friendId: uidA })
  );
}

export function createPresenceHandler(
  userId: UserId,
  dependencies: PresenceDependencies = {
    getUserInfo,
    getFriendList,
    saveLastSeen,
  }
) {
  const connectionId = nextConnectionId++;
  // Latest problem reported by the client; may arrive before onOpen finishes.
  let leetcodeProblem: string | null = null;
  let ready = false;

  const hasConnection = () =>
    websocketMap[userId]?.connections.has(connectionId) ?? false;

  return {
    async onOpen(_event: Event, ws: WSContext) {
      const user = await dependencies.getUserInfo(userId);
      if (!user) {
        send(ws, {
          type: 'error',
          code: 'user_not_found',
          message: 'Complete your profile first',
        });
        ws.close(4004, 'User not found');
        return;
      }

      const existing = websocketMap[userId];
      const entry = existing ?? {
        connections: new Map(),
        presence: {
          uid: user.id,
          username: user.username,
          profilePath: user.profilePath,
          status: 'online' as const,
          leetcodeProblem: null,
          lastSeen: user.lastSeen?.toISOString() ?? null,
        },
      };
      entry.connections.set(connectionId, { websocket: ws, leetcodeProblem });
      websocketMap[userId] = entry;
      const activeProblem = [...entry.connections.values()].find(
        (item) => item.leetcodeProblem
      );
      entry.presence.leetcodeProblem = activeProblem?.leetcodeProblem ?? null;
      entry.presence.status = activeProblem ? 'solving' : 'online';
      ready = true;

      const friends = await dependencies.getFriendList(userId);
      if (!hasConnection()) return;

      const snapshot: PresenceSnapshot = {
        type: 'presence:snapshot',
        self: websocketMap[userId]!.presence,
        friends: friends.map(presenceOf),
      };
      send(ws, snapshot);

      await broadcastToFriends(
        userId,
        websocketMap[userId]!.presence,
        dependencies.getFriendList
      );
    },

    async onMessage(event: MessageEvent) {
      if (typeof event.data !== 'string') return;

      let rawMessage: unknown;
      try {
        rawMessage = JSON.parse(event.data);
      } catch {
        return;
      }

      const message = parseClientMessage(rawMessage);
      if (!message || message.type !== 'leetcode:status') return;

      const problem = message.leetcodeProblem;

      if (problem === leetcodeProblem) return;
      leetcodeProblem = problem;

      if (!ready || !hasConnection()) return;

      const self = websocketMap[userId]!;
      const connection = self.connections.get(connectionId)!;
      connection.leetcodeProblem = problem;
      const activeProblem = [...self.connections.values()].find(
        (item) => item.leetcodeProblem
      );
      self.presence.leetcodeProblem = activeProblem?.leetcodeProblem ?? null;
      self.presence.status = activeProblem ? 'solving' : 'online';

      await broadcastToFriends(
        userId,
        { ...self.presence },
        dependencies.getFriendList
      );
    },

    async onClose() {
      if (!hasConnection()) return;

      const entry = websocketMap[userId]!;
      entry.connections.delete(connectionId);
      if (entry.connections.size > 0) {
        const activeProblem = [...entry.connections.values()].find(
          (item) => item.leetcodeProblem
        );
        entry.presence.leetcodeProblem = activeProblem?.leetcodeProblem ?? null;
        entry.presence.status = activeProblem ? 'solving' : 'online';
        await broadcastToFriends(
          userId,
          { ...entry.presence },
          dependencies.getFriendList
        );
        return;
      }

      delete websocketMap[userId];
      const lastSeen = new Date();
      try {
        await dependencies.saveLastSeen(userId, lastSeen);
      } catch (error) {
        console.error('Failed to save last seen:', error);
      }

      await broadcastToFriends(
        userId,
        {
          ...entry.presence,
          status: 'offline',
          leetcodeProblem: null,
          lastSeen: lastSeen.toISOString(),
        },
        dependencies.getFriendList
      );
    },
  };
}
