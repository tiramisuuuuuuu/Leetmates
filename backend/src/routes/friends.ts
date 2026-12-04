import { Hono } from 'hono';
import { db } from '../db';
import {
  dismissedMatchesTable,
  friendRequestsTable,
  friendsTable,
  pushLogsTable,
  pushSubscriptionsTable,
  userReportsTable,
  usersTable,
} from '../db/schema';
import {
  and,
  desc,
  eq,
  exists,
  gt,
  ne,
  notExists,
  notInArray,
  or,
  sql,
} from 'drizzle-orm';
import { AppVariables } from '../types/variables';
import {
  notifyFriendshipRemoved,
  notifyNewFriendship,
} from '../websocket/presence-handler';
import { sendToUser, websocketMap } from '../websocket/map';
import webpush, { type PushSubscription } from 'web-push';

const friendRoutes = new Hono<{ Variables: AppVariables }>();
const FRIEND_REQUEST_COOLDOWN_MS = 24 * 60 * 60 * 1000;
const DISMISSED_MATCH_HOLD_MONTHS = 2;

async function notifyFriendRequest(
  sender: { id: string; username: string },
  recipientId: string
) {
  const cutoff = new Date(Date.now() - FRIEND_REQUEST_COOLDOWN_MS);
  const [recentNotification] = await db
    .select({ id: pushLogsTable.id })
    .from(pushLogsTable)
    .where(
      and(
        eq(pushLogsTable.senderId, sender.id),
        eq(pushLogsTable.recipientId, recipientId),
        eq(pushLogsTable.type, 'friend_request'),
        gt(pushLogsTable.createdAt, cutoff)
      )
    )
    .orderBy(desc(pushLogsTable.createdAt))
    .limit(1);
  const connected = websocketMap[recipientId];
  if (connected && connected.connections.size > 0) {
    try {
      if (!recentNotification) {
        await db
          .insert(pushLogsTable)
          .values({ senderId: sender.id, recipientId, type: 'friend_request' });
      }
      sendToUser(
        recipientId,
        JSON.stringify({
          type: 'friend-request',
          senderId: sender.id,
          username: sender.username,
          showToast: !recentNotification,
        })
      );
      return;
    } catch (error) {
      console.error('Failed to send friend request over websocket:', error);
    }
  }

  if (recentNotification) return;

  const subscriptions = await db
    .select()
    .from(pushSubscriptionsTable)
    .where(eq(pushSubscriptionsTable.userId, recipientId));
  if (subscriptions.length === 0) return;

  await db
    .insert(pushLogsTable)
    .values({ senderId: sender.id, recipientId, type: 'friend_request' });
  const results = await Promise.allSettled(
    subscriptions.map(({ subscription }) =>
      webpush.sendNotification(
        subscription as PushSubscription,
        JSON.stringify({
          title: 'Leetmates',
          body: `${sender.username} sent you a friend request`,
        })
      )
    )
  );
  for (const [index, result] of results.entries()) {
    if (result.status !== 'rejected') continue;
    if (
      result.reason?.statusCode === 404 ||
      result.reason?.statusCode === 410
    ) {
      await db
        .delete(pushSubscriptionsTable)
        .where(eq(pushSubscriptionsTable.id, subscriptions[index].id));
    } else {
      console.error('Friend request push failed:', result.reason);
    }
  }
}

friendRoutes.post('/remove', async (c) => {
  const uid = c.get('uid');
  const { friendUid } = await c.req.json<{ friendUid: string }>();

  if (!friendUid || friendUid === uid) {
    return c.text('Invalid friend', 400);
  }

  const comparison = uid.localeCompare(friendUid);
  const [removedFriendship] = await db
    .delete(friendsTable)
    .where(
      and(
        eq(friendsTable.user1Id, comparison < 0 ? uid : friendUid),
        eq(friendsTable.user2Id, comparison > 0 ? uid : friendUid)
      )
    )
    .returning({ id: friendsTable.id });

  if (!removedFriendship) {
    return c.text('Friendship not found', 404);
  }

  await notifyFriendshipRemoved(uid, friendUid);

  return c.json({ message: 'Friend removed' }, 200);
});

friendRoutes.post('/report', async (c) => {
  const uid = c.get('uid');
  const { friendUid } = await c.req.json<{ friendUid: string }>();

  if (!friendUid || friendUid === uid) {
    return c.text('Invalid user to report', 400);
  }

  const [reportedUser] = await db
    .select({ id: usersTable.id })
    .from(usersTable)
    .where(eq(usersTable.id, friendUid))
    .limit(1);

  if (!reportedUser) {
    return c.text('User not found', 404);
  }

  await db.insert(userReportsTable).values({
    reporterId: uid,
    reportedUserId: friendUid,
  });

  return c.json({ message: 'Report submitted' }, 201);
});

async function createFriendship(uid: string, senderUid: string) {
  await db
    .delete(friendRequestsTable)
    .where(eq(friendRequestsTable.senderId, senderUid));

  const comparison = uid.localeCompare(senderUid);

  await db
    .insert(friendsTable)
    .values({
      user1Id: comparison < 0 ? uid : senderUid,
      user2Id: comparison > 0 ? uid : senderUid,
    })
    .returning();

  notifyNewFriendship(uid, senderUid).catch((err) =>
    console.error('Failed to notify new friendship:', err)
  );
}

friendRoutes.post('/request', async (c) => {
  const uid = c.get('uid');
  const { recipientUid } = await c.req.json();

  const existingUsers = await db
    .select()
    .from(usersTable)
    .where(or(eq(usersTable.id, uid), eq(usersTable.id, recipientUid)));

  if (existingUsers.length < 2) {
    return c.text('Sender/Recipient not found', 400);
  }

  const [existingFriendRequest] = await db
    .select()
    .from(friendRequestsTable)
    .where(
      or(
        and(
          eq(friendRequestsTable.senderId, uid),
          eq(friendRequestsTable.recipientId, recipientUid)
        ),
        and(
          eq(friendRequestsTable.senderId, recipientUid),
          eq(friendRequestsTable.recipientId, uid)
        )
      )
    )
    .limit(1);

  if (existingFriendRequest) {
    if (existingFriendRequest.recipientId === uid) {
      await createFriendship(uid, recipientUid);
      return c.json(
        {
          message: 'Friends',
        },
        201
      );
    } else {
      return c.text('Friend request already exists', 400);
    }
  }

  const comparison = uid.localeCompare(recipientUid);

  const [existingFriend] = await db
    .select()
    .from(friendsTable)
    .where(
      and(
        eq(friendsTable.user1Id, comparison < 0 ? uid : recipientUid),
        eq(friendsTable.user2Id, comparison > 0 ? uid : recipientUid)
      )
    )
    .limit(1);

  if (existingFriend) {
    return c.text('Already friends', 400);
  }

  await db
    .insert(friendRequestsTable)
    .values({ senderId: uid, recipientId: recipientUid })
    .returning();

  const sender = existingUsers.find((user) => user.id === uid)!;
  void notifyFriendRequest(sender, recipientUid).catch((err) =>
    console.error('Failed to notify friend request:', err)
  );

  return c.json(
    {
      message: 'Requested',
    },
    201
  );
});

friendRoutes.post('/delete-request', async (c) => {
  const uid = c.get('uid');
  const { recipientUid } = await c.req.json();

  const [existingFriendRequest] = await db
    .select()
    .from(friendRequestsTable)
    .where(
      or(
        and(
          eq(friendRequestsTable.senderId, uid),
          eq(friendRequestsTable.recipientId, recipientUid)
        ),
        and(
          eq(friendRequestsTable.senderId, recipientUid),
          eq(friendRequestsTable.recipientId, uid)
        )
      )
    )
    .limit(1);

  if (!existingFriendRequest) {
    return c.text('Friend request not found', 400);
  }

  await db
    .delete(friendRequestsTable)
    .where(eq(friendRequestsTable.id, existingFriendRequest.id));

  return c.json(
    {
      message: 'Success',
    },
    200
  );
});

friendRoutes.post('/accept', async (c) => {
  const uid = c.get('uid');
  const { senderUid } = await c.req.json();

  const [existingFriendRequest] = await db
    .select()
    .from(friendRequestsTable)
    .where(
      and(
        eq(friendRequestsTable.senderId, senderUid),
        eq(friendRequestsTable.recipientId, uid)
      )
    )
    .limit(1);

  if (!existingFriendRequest) {
    return c.text('Friend request not found', 400);
  }

  // Skip check for existing friendship, since friend-request api should have already done that

  await createFriendship(uid, senderUid);

  return c.json({ message: 'Success' }, 201);
});

friendRoutes.get('/incoming-requests', async (c) => {
  const uid = c.get('uid');

  const senders = await db
    .select({
      id: usersTable.id,
      username: usersTable.username,
      profilePath: usersTable.profilePath,
    })
    .from(friendRequestsTable)
    .innerJoin(usersTable, eq(friendRequestsTable.senderId, usersTable.id))
    .where(eq(friendRequestsTable.recipientId, uid));

  return c.json(senders, 200);
});

friendRoutes.get('/', async (c) => {
  const id = c.get('uid');

  const friends = await db
    .select({
      id: usersTable.id,
      username: usersTable.username,
      profilePath: usersTable.profilePath,
      notificationsEnabled: exists(
        db
          .select()
          .from(pushSubscriptionsTable)
          .where(eq(pushSubscriptionsTable.userId, usersTable.id))
      ),
    })
    .from(friendsTable)
    .innerJoin(
      usersTable,
      sql`${usersTable.id} = CASE
        WHEN ${friendsTable.user1Id} = ${id}
        THEN ${friendsTable.user2Id}
        ELSE ${friendsTable.user1Id}
      END`
    )
    .where(or(eq(friendsTable.user1Id, id), eq(friendsTable.user2Id, id)));

  return c.json(friends, 200);
});

async function getRequestorInfo(uid: string) {
  const [requester] = await db
    .select({
      countryCode: usersTable.countryCode,
      currentStatus: usersTable.currentStatus,
      matchingPreference: usersTable.matchingPreference,
      activitySharing: usersTable.activitySharing,
    })
    .from(usersTable)
    .where(eq(usersTable.id, uid))
    .limit(1);

  return requester;
}

async function getCandidateInfo(
  uid: string,
  countryCode: string | null,
  currentStatus: string | null,
  excludedIds: string[]
) {
  const matchConditions = [];
  if (countryCode)
    matchConditions.push(eq(usersTable.countryCode, countryCode));
  if (currentStatus)
    matchConditions.push(eq(usersTable.currentStatus, currentStatus));

  if (matchConditions.length === 0) return [];

  const sameCountry = countryCode
    ? eq(usersTable.countryCode, countryCode)
    : undefined;
  const sameStatus = currentStatus
    ? eq(usersTable.currentStatus, currentStatus)
    : undefined;

  return db
    .select({
      id: usersTable.id,
      username: usersTable.username,
      profilePath: usersTable.profilePath,
      countryCode: usersTable.countryCode,
      currentStatus: usersTable.currentStatus,
    })
    .from(usersTable)
    .where(
      and(
        ne(usersTable.id, uid), // exclude self
        eq(usersTable.matchingPreference, 'everyone'), // only include users who are open to matching with everyone
        eq(usersTable.activitySharing, true), // only include users who share their activity
        or(...matchConditions), // match any profile fields the requester has provided
        excludedIds.length > 0
          ? notInArray(usersTable.id, excludedIds) // exclude recently dismissed matches
          : undefined,
        notExists(
          // exclude existing friends
          db
            .select()
            .from(friendsTable)
            .where(
              or(
                and(
                  eq(friendsTable.user1Id, uid),
                  eq(friendsTable.user2Id, usersTable.id)
                ),
                and(
                  eq(friendsTable.user2Id, uid),
                  eq(friendsTable.user1Id, usersTable.id)
                )
              )
            )
        ),
        notExists(
          // exclude pending friend requests
          db
            .select()
            .from(friendRequestsTable)
            .where(
              or(
                and(
                  eq(friendRequestsTable.senderId, uid),
                  eq(friendRequestsTable.recipientId, usersTable.id)
                ),
                and(
                  eq(friendRequestsTable.senderId, usersTable.id),
                  eq(friendRequestsTable.recipientId, uid)
                )
              )
            )
        )
      )
    )
    .orderBy(
      sameCountry && sameStatus
        ? sql`CASE WHEN ${sameCountry} AND ${sameStatus} THEN 0 ELSE 1 END`
        : sql`0`,
      sql`random()`
    )
    .limit(5);
}

friendRoutes.post('/dismiss-match', async (c) => {
  const uid = c.get('uid');
  const { matchUid } = await c.req.json<{ matchUid: string }>();

  if (!matchUid || matchUid === uid) {
    return c.text('Invalid match', 400);
  }

  const [matchedUser] = await db
    .select({ id: usersTable.id })
    .from(usersTable)
    .where(eq(usersTable.id, matchUid))
    .limit(1);

  if (!matchedUser) {
    return c.text('User not found', 404);
  }

  // Re-dismissing someone restarts their hold period
  await db
    .insert(dismissedMatchesTable)
    .values({ userId: uid, dismissedUserId: matchUid })
    .onConflictDoUpdate({
      target: [
        dismissedMatchesTable.userId,
        dismissedMatchesTable.dismissedUserId,
      ],
      set: { dismissedAt: sql`now()` },
    });

  return c.json({ message: 'Match dismissed' }, 200);
});

// Users the requester dismissed within the hold period
async function getDismissedMatchIds(uid: string) {
  const cutoff = new Date();
  cutoff.setMonth(cutoff.getMonth() - DISMISSED_MATCH_HOLD_MONTHS);

  const dismissed = await db
    .select({ id: dismissedMatchesTable.dismissedUserId })
    .from(dismissedMatchesTable)
    .where(
      and(
        eq(dismissedMatchesTable.userId, uid),
        gt(dismissedMatchesTable.dismissedAt, cutoff)
      )
    );

  return dismissed.map(({ id }) => id);
}

friendRoutes.get('/matches', async (c) => {
  const uid = c.get('uid');
  const requester = await getRequestorInfo(uid);

  if (!requester) return c.text('User not found', 404);
  // Intentionally no fallback for users with neither country nor status: every match needs a reason
  if (
    requester.matchingPreference !== 'everyone' ||
    !requester.activitySharing ||
    (!requester.countryCode && !requester.currentStatus)
  )
    return c.json([], 200);

  const dismissedIds = await getDismissedMatchIds(uid);
  const candidates = await getCandidateInfo(
    uid,
    requester.countryCode,
    requester.currentStatus,
    dismissedIds
  );

  return c.json(
    candidates.map(
      ({ id, username, profilePath, countryCode, currentStatus }) => ({
        id,
        username,
        profilePath,
        matchReason: [
          requester.countryCode && countryCode === requester.countryCode
            ? 'country'
            : null,
          requester.currentStatus && currentStatus === requester.currentStatus
            ? 'currentStatus'
            : null,
        ].filter(Boolean),
      })
    ),
    200
  );
});

export default friendRoutes;
