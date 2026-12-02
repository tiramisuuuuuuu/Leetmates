import { create } from "zustand";

type Pair<K, V> = [K, V];

interface FriendsCanvasState {
  friendToIndex: Record<string, number>;
  worldPositions: Pair<string, number[]>[];
  latestX: number;
  activeFriendIds: string[];
  activeMatchIds: string[];
  addFriend: (uid: string) => void;
  removeFriend: (uid: string) => void;
  clearFriends: () => void;
  syncFriends: (friendIds: string[]) => void;
  syncMatches: (matchIds: string[]) => void;
}

const INITIAL_X = 0;
const MIN_Y = 170;
const START_X = 80;
const SLOT_GAP = 280;

function randomY() {
  return Math.floor(Math.random() * 80) + MIN_Y;
}

function compactPositions(positions: Pair<string, number[]>[]) {
  return positions.map(
    ([uid, [, y]], index) =>
      [uid, [START_X + index * SLOT_GAP, y]] as Pair<string, number[]>,
  );
}

function indexPositions(positions: Pair<string, number[]>[]) {
  return Object.fromEntries(positions.map(([uid], index) => [uid, index]));
}

function latestPositionX(positions: Pair<string, number[]>[]) {
  return positions.length ? positions[positions.length - 1][1][0] : INITIAL_X;
}

export const useFriendsCanvas = create<FriendsCanvasState>()((set, get) => {
  const syncPositions = () => {
    const { worldPositions, activeFriendIds, activeMatchIds } = get();
    const activeIds = new Set([...activeFriendIds, ...activeMatchIds]);
    const positions = worldPositions.filter(
      ([uid]) => uid === "self" || activeIds.has(uid),
    );
    const existingIds = new Set(positions.map(([uid]) => uid));

    for (const uid of activeIds) {
      if (!existingIds.has(uid)) positions.push([uid, [0, randomY()]]);
    }

    if (
      positions.length === worldPositions.length &&
      positions.every(([uid], index) => uid === worldPositions[index][0])
    ) {
      return;
    }

    const compacted = compactPositions(positions);
    set({
      friendToIndex: indexPositions(compacted),
      worldPositions: compacted,
      latestX: latestPositionX(compacted),
    });
  };

  return {
    friendToIndex: {},
    worldPositions: [],
    latestX: INITIAL_X,
    activeFriendIds: [],
    activeMatchIds: [],
    addFriend: (uid) => {
      const { friendToIndex, worldPositions } = get();
      if (Object.hasOwn(friendToIndex, uid)) return;

      const positions = compactPositions([
        ...worldPositions,
        [uid, [0, randomY()]],
      ]);
      set({
        friendToIndex: indexPositions(positions),
        worldPositions: positions,
        latestX: latestPositionX(positions),
      });
    },
    removeFriend: (uid) => {
      const { friendToIndex, worldPositions } = get();
      if (!Object.hasOwn(friendToIndex, uid)) return;

      const positions = compactPositions(
        worldPositions.filter(([id]) => id !== uid),
      );
      set({
        friendToIndex: indexPositions(positions),
        worldPositions: positions,
        latestX: latestPositionX(positions),
      });
    },
    clearFriends: () =>
      set({
        friendToIndex: {},
        worldPositions: [],
        latestX: INITIAL_X,
        activeFriendIds: [],
        activeMatchIds: [],
      }),
    syncFriends: (friendIds) => {
      set({ activeFriendIds: friendIds });
      syncPositions();
    },
    syncMatches: (matchIds) => {
      set({ activeMatchIds: matchIds });
      syncPositions();
    },
  };
});
