import { db } from '../db';
import { usersTable, friendsTable, pushSubscriptionsTable } from '../db/schema';
import { eq, or, inArray, exists } from 'drizzle-orm';
import type { UserId } from '../types/websocket';

export async function getUserInfo(uid: UserId) {
  const [user] = await db
    .select({
      id: usersTable.id,
      username: usersTable.username,
      profilePath: usersTable.profilePath,
      lastSeen: usersTable.lastSeen,
      activitySharing: usersTable.activitySharing,
      notificationsEnabled: exists(
        db
          .select()
          .from(pushSubscriptionsTable)
          .where(eq(pushSubscriptionsTable.userId, usersTable.id))
      ),
    })
    .from(usersTable)
    .where(eq(usersTable.id, uid))
    .limit(1);

  return user
    ? { ...user, notificationsEnabled: Boolean(user.notificationsEnabled) }
    : undefined;
}

export async function getFriendList(uid: UserId) {
  const friendships = await db
    .select()
    .from(friendsTable)
    .where(or(eq(friendsTable.user1Id, uid), eq(friendsTable.user2Id, uid)));

  const friendIds = friendships.map((friendship) =>
    friendship.user1Id === uid ? friendship.user2Id : friendship.user1Id
  );

  if (friendIds.length === 0) {
    return [];
  }

  return await db
    .select({
      id: usersTable.id,
      username: usersTable.username,
      profilePath: usersTable.profilePath,
      lastSeen: usersTable.lastSeen,
    })
    .from(usersTable)
    .where(inArray(usersTable.id, friendIds));
}

export async function saveLastSeen(uid: UserId, lastSeen: Date) {
  await db.update(usersTable).set({ lastSeen }).where(eq(usersTable.id, uid));
}
