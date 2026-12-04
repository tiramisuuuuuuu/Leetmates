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

export async function updateActivitySharing(
  userId: UserId,
  activitySharing: boolean
) {
  const entry = websocketMap[userId];
  if (!entry) return;

  sendToUser(
    userId,
    JSON.stringify({ type: 'activity-sharing:update', activitySharing })
  );
  entry.activitySharing = activitySharing;
  if (activitySharing) {
    const activeProblem = [...entry.connections.values()].find(
      (connection) => connection.leetcodeProblem
    );
    entry.presence.leetcodeProblem = activeProblem?.leetcodeProblem ?? null;
    entry.presence.status = activeProblem ? 'solving' : 'online';
  } else {
    for (const connection of entry.connections.values()) {
      connection.leetcodeProblem = null;
    }
    entry.presence.status = 'offline';
    entry.presence.leetcodeProblem = null;
    // Keep the last saved timestamp. Disabling sharing does not update it.
  }

  await broadcastToFriends(userId, { ...entry.presence }, getFriendList);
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
        activitySharing: user.activitySharing,
        presence: {
          uid: user.id,
          username: user.username,
          profilePath: user.profilePath,
          status: user.activitySharing
            ? ('online' as const)
            : ('offline' as const),
          leetcodeProblem: null,
          lastSeen: user.lastSeen?.toISOString() ?? null,
        },
      };
      entry.activitySharing = user.activitySharing;
      entry.connections.set(connectionId, { websocket: ws, leetcodeProblem });
      websocketMap[userId] = entry;
      const activeProblem = [...entry.connections.values()].find(
        (item) => item.leetcodeProblem
      );
      entry.presence.leetcodeProblem = activeProblem?.leetcodeProblem ?? null;
      entry.presence.status = entry.activitySharing
        ? activeProblem
          ? 'solving'
          : 'online'
        : 'offline';
      if (!entry.activitySharing) entry.presence.leetcodeProblem = null;
      if (!entry.activitySharing) {
        for (const connection of entry.connections.values()) {
          connection.leetcodeProblem = null;
        }
      }
      ready = true;

      const friends = await dependencies.getFriendList(userId);
      if (!hasConnection()) return;

      const snapshot: PresenceSnapshot = {
        type: 'presence:snapshot',
        self: websocketMap[userId]!.presence,
        friends: friends.map(presenceOf),
        activitySharing: websocketMap[userId]!.activitySharing,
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
      if (!message || !ready || !hasConnection()) return;

      const self = websocketMap[userId]!;
      const user = await dependencies.getUserInfo(userId);
      if (!user?.activitySharing) {
        const wasVisible =
          self.activitySharing || self.presence.status !== 'offline';
        self.activitySharing = false;
        leetcodeProblem = null;
        for (const connection of self.connections.values()) {
          connection.leetcodeProblem = null;
        }
        self.presence.status = 'offline';
        self.presence.leetcodeProblem = null;
        if (wasVisible) {
          sendToUser(
            userId,
            JSON.stringify({
              type: 'activity-sharing:update',
              activitySharing: false,
            })
          );
          await broadcastToFriends(
            userId,
            { ...self.presence },
            dependencies.getFriendList
          );
        }
        return;
      }
      if (!self.activitySharing) {
        self.activitySharing = true;
        sendToUser(
          userId,
          JSON.stringify({
            type: 'activity-sharing:update',
            activitySharing: true,
          })
        );
      }
      if (message.type === 'ping') return;

      const problem = message.leetcodeProblem;
      const connection = self.connections.get(connectionId)!;
      if (connection.leetcodeProblem === problem) return;
      leetcodeProblem = problem;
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
      const user = await dependencies.getUserInfo(userId);
      entry.activitySharing = user?.activitySharing ?? false;
      if (entry.connections.size > 0) {
        if (!entry.activitySharing) {
          const wasVisible = entry.presence.status !== 'offline';
          for (const connection of entry.connections.values()) {
            connection.leetcodeProblem = null;
          }
          entry.presence.status = 'offline';
          entry.presence.leetcodeProblem = null;
          if (wasVisible) {
            await broadcastToFriends(
              userId,
              { ...entry.presence },
              dependencies.getFriendList
            );
          }
          return;
        }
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
      let lastSeen = entry.presence.lastSeen;
      if (entry.activitySharing) {
        const disconnectedAt = new Date();
        lastSeen = disconnectedAt.toISOString();
        try {
          await dependencies.saveLastSeen(userId, disconnectedAt);
        } catch (error) {
          console.error('Failed to save last seen:', error);
        }
      }

      await broadcastToFriends(
        userId,
        {
          ...entry.presence,
          status: 'offline',
          leetcodeProblem: null,
          lastSeen,
        },
        dependencies.getFriendList
      );
    },
  };
}
