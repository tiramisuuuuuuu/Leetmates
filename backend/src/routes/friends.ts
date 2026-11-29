import { Hono } from 'hono';
import { db } from '../db';
import {
  friendRequestsTable,
  friendsTable,
  pushSubscriptionsTable,
  userReportsTable,
  usersTable,
} from '../db/schema';
import { and, eq, exists, or, sql } from 'drizzle-orm';
import { AppVariables } from '../types/variables';
import { notifyNewFriendship } from '../websocket/presence-handler';

const friendRoutes = new Hono<{ Variables: AppVariables }>();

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

export default friendRoutes;
