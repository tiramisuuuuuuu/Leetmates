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
import { AppVariables } from '../types/variables';
import { and, eq, or } from 'drizzle-orm';
import { updateUserSchema } from '../types/user';
import { DatabaseError } from 'pg';
import { updateActivitySharing } from '../websocket/presence-handler';

const userRoutes = new Hono<{ Variables: AppVariables }>();
const LEGAL_DOCUMENT_VERSION = '2026-12-03';

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
function generateFriendCode(length = 8): string {
  let code = '';
  for (let i = 0; i < length; i++) {
    code += ALPHABET[Math.floor(Math.random() * ALPHABET.length)];
  }
  return code;
}

userRoutes.post('/create', async (c) => {
  const id = c.get('uid');
  const body = await c.req.json();
  const { username } = body;

  if (
    typeof username !== 'string' ||
    !username.trim() ||
    body.legalVersion !== LEGAL_DOCUMENT_VERSION ||
    body.acceptedLegalDocuments !== true ||
    body.acknowledgedActivitySharing !== true
  ) {
    return c.json({ error: 'Legal agreement is required' }, 400);
  }

  const MAX_RETRIES = 5;

  for (let attempt = 0; attempt < MAX_RETRIES; attempt++) {
    const friendCode = generateFriendCode();
    try {
      const newUser = await db
        .insert(usersTable)
        .values({
          id,
          username: username.trim(),
          legalVersion: LEGAL_DOCUMENT_VERSION,
          friendCode,
        })
        .returning();

      return c.json(newUser, 201);
    } catch (error) {
      if (
        error instanceof DatabaseError &&
        error.code === '23505' &&
        error.constraint === 'users_friend_code_unique'
      ) {
        continue;
      }

      throw error;
    }
  }

  const newUser = await db
    .insert(usersTable)
    .values({
      id,
      username: username.trim(),
      legalVersion: LEGAL_DOCUMENT_VERSION,
    })
    .returning();

  return c.json(newUser, 201);
});

userRoutes.post('/update', async (c) => {
  const id = c.get('uid');
  const body = await c.req.json();
  const parsed = updateUserSchema.safeParse(body);

  if (!parsed.success) {
    console.log('Error ', parsed.error.issues);
    return c.text('Bad request body', 400);
  }

  const [user] = await db
    .update(usersTable)
    .set(parsed.data)
    .where(eq(usersTable.id, id))
    .returning();

  if (!user) {
    return c.text('Database error', 400);
  }

  if (typeof parsed.data.activitySharing === 'boolean') {
    await updateActivitySharing(id, parsed.data.activitySharing);
  }

  return c.json(user, 200);
});

userRoutes.delete('/account', async (c) => {
  const id = c.get('uid');
  const supabaseUrl = process.env.SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !serviceRoleKey) {
    console.error(
      'Account deletion requires SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY'
    );
    return c.json({ error: 'Account deletion is not configured' }, 500);
  }

  const adminHeaders = {
    apikey: serviceRoleKey,
    Authorization: `Bearer ${serviceRoleKey}`,
    'Content-Type': 'application/json',
  };

  // Profile images are stored beneath a directory named after the auth user id.
  const listResponse = await fetch(
    `${supabaseUrl}/storage/v1/object/list/profile_pictures`,
    {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({ prefix: `${id}/`, limit: 1000, offset: 0 }),
    }
  );
  if (!listResponse.ok) {
    console.error(
      'Failed to list account profile images:',
      await listResponse.text()
    );
    return c.json({ error: 'Could not remove account images' }, 502);
  }
  const imageObjects = (await listResponse.json()) as { name: string }[];
  const imagePaths = imageObjects.map(({ name }) => `${id}/${name}`);
  if (imagePaths.length > 0) {
    const removeResponse = await fetch(
      `${supabaseUrl}/storage/v1/object/profile_pictures`,
      {
        method: 'DELETE',
        headers: adminHeaders,
        body: JSON.stringify({ prefixes: imagePaths }),
      }
    );
    if (!removeResponse.ok) {
      console.error(
        'Failed to remove account profile images:',
        await removeResponse.text()
      );
      return c.json({ error: 'Could not remove account images' }, 502);
    }
  }

  const authResponse = await fetch(`${supabaseUrl}/auth/v1/admin/users/${id}`, {
    method: 'DELETE',
    headers: adminHeaders,
  });
  if (!authResponse.ok) {
    console.error(
      'Failed to delete Supabase Auth user:',
      await authResponse.text()
    );
    return c.json({ error: 'Could not delete Supabase account' }, 502);
  }

  await db.transaction(async (tx) => {
    await tx
      .delete(dismissedMatchesTable)
      .where(
        or(
          eq(dismissedMatchesTable.userId, id),
          eq(dismissedMatchesTable.dismissedUserId, id)
        )
      );
    await tx
      .delete(pushLogsTable)
      .where(
        or(eq(pushLogsTable.senderId, id), eq(pushLogsTable.recipientId, id))
      );
    await tx
      .delete(userReportsTable)
      .where(
        or(
          eq(userReportsTable.reporterId, id),
          eq(userReportsTable.reportedUserId, id)
        )
      );
    await tx
      .delete(pushSubscriptionsTable)
      .where(eq(pushSubscriptionsTable.userId, id));
    await tx
      .delete(friendRequestsTable)
      .where(
        or(
          eq(friendRequestsTable.senderId, id),
          eq(friendRequestsTable.recipientId, id)
        )
      );
    await tx
      .delete(friendsTable)
      .where(or(eq(friendsTable.user1Id, id), eq(friendsTable.user2Id, id)));
    await tx.delete(usersTable).where(eq(usersTable.id, id));
  });

  return c.json({ message: 'Account deleted' }, 200);
});

userRoutes.get('/:friendCode', async (c) => {
  const id = c.get('uid');
  const { friendCode } = c.req.param();

  const [user] = await db
    .select({
      id: usersTable.id,
      username: usersTable.username,
      profilePath: usersTable.profilePath,
    })
    .from(usersTable)
    .where(eq(usersTable.friendCode, friendCode))
    .limit(1);

  if (!user) {
    return c.text('User not found', 400);
  }

  let friendStatus = null;
  const recipientUid = user.id;
  const comparison = id.localeCompare(recipientUid);

  const [existingFriend] = await db
    .select()
    .from(friendsTable)
    .where(
      and(
        eq(friendsTable.user1Id, comparison < 0 ? id : recipientUid),
        eq(friendsTable.user2Id, comparison > 0 ? id : recipientUid)
      )
    )
    .limit(1);

  if (existingFriend) {
    friendStatus = 'Friends';
  } else {
    const [existingFriendRequest] = await db
      .select()
      .from(friendRequestsTable)
      .where(
        or(
          and(
            eq(friendRequestsTable.senderId, id),
            eq(friendRequestsTable.recipientId, recipientUid)
          ),
          and(
            eq(friendRequestsTable.senderId, recipientUid),
            eq(friendRequestsTable.recipientId, id)
          )
        )
      )
      .limit(1);

    if (existingFriendRequest) {
      if (existingFriendRequest.senderId === id) {
        friendStatus = 'Requested';
      } else {
        friendStatus = 'Incoming request';
      }
    }
  }

  return c.json({ ...user, friendStatus }, 201);
});

userRoutes.get('/', async (c) => {
  const id = c.get('uid');

  const [user] = await db
    .select({
      username: usersTable.username,
      profilePath: usersTable.profilePath,
      countryCode: usersTable.countryCode,
      currentStatus: usersTable.currentStatus,
      matchingPreference: usersTable.matchingPreference,
      activitySharing: usersTable.activitySharing,
      friendCode: usersTable.friendCode,
    })
    .from(usersTable)
    .where(eq(usersTable.id, id))
    .limit(1);

  if (!user) {
    return c.text('User not found', 400);
  }

  return c.json(user, 201);
});

export default userRoutes;
