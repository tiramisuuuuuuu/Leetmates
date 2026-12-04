import type { PushSubscription } from 'web-push';
import { Hono } from 'hono';
import { AppVariables } from '../types/variables';
import { db } from '../db';
import {
  friendsTable,
  pushLogsTable,
  pushSubscriptionsTable,
  usersTable,
} from '../db/schema';
import { and, desc, eq } from 'drizzle-orm';
import webpush from 'web-push';

webpush.setVapidDetails(
  process.env.VAPID_SUBJECT!,
  process.env.VAPID_PUBLIC_KEY!,
  process.env.VAPID_PRIVATE_KEY!
);

const pushRoutes = new Hono<{ Variables: AppVariables }>();

pushRoutes.get('/public-key', (c) => {
  return c.json(
    {
      publicKey: process.env.VAPID_PUBLIC_KEY,
    },
    200
  );
});

pushRoutes.post('/check-subscription', async (c) => {
  const uid = c.get('uid');
  const { endpoint } = await c.req.json();

  const subscriptions = await db
    .select()
    .from(pushSubscriptionsTable)
    .where(
      and(
        eq(pushSubscriptionsTable.userId, uid),
        eq(pushSubscriptionsTable.endpoint, endpoint)
      )
    );

  if (subscriptions.length === 0) {
    return c.json('No push subscription found', 404);
  }

  return c.json(
    {
      message: 'Success',
    },
    200
  );
});

pushRoutes.post('/subscribe', async (c) => {
  const uid = c.get('uid');
  const subscription = (await c.req.json()) as PushSubscription;

  if (
    !subscription.endpoint ||
    !subscription.keys?.p256dh ||
    !subscription.keys?.auth
  ) {
    return c.json('Invalid subscription', 400);
  }

  await db.insert(pushSubscriptionsTable).values({
    userId: uid,
    endpoint: subscription.endpoint,
    subscription,
  });

  return c.json(
    {
      message: 'Success',
    },
    200
  );
});

pushRoutes.post('/delete', async (c) => {
  const uid = c.get('uid');
  const { endpoint } = await c.req.json();

  await db
    .delete(pushSubscriptionsTable)
    .where(
      and(
        eq(pushSubscriptionsTable.userId, uid),
        eq(pushSubscriptionsTable.endpoint, endpoint)
      )
    );

  const subscriptions = await db
    .select()
    .from(pushSubscriptionsTable)
    .where(and(eq(pushSubscriptionsTable.endpoint, endpoint)));
  console.log('endpoint has x subscribers: ', subscriptions.length);

  return c.json(
    {
      endpointSubscriptions: subscriptions.length,
    },
    200
  );
});

pushRoutes.post('/test', async (c) => {
  const uid = c.get('uid');

  const subscriptions = await db
    .select()
    .from(pushSubscriptionsTable)
    .where(eq(pushSubscriptionsTable.userId, uid));

  if (subscriptions.length === 0) {
    return c.json('No push subscription found', 404);
  }

  const results = await Promise.allSettled(
    subscriptions.map(({ subscription }) =>
      webpush.sendNotification(
        subscription as PushSubscription,
        JSON.stringify({
          title: 'Leetmates',
          body: 'Your Web Push test worked!',
        })
      )
    )
  );

  for (const [index, result] of results.entries()) {
    if (result.status === 'fulfilled') {
      console.log('Push sent:', result.value.statusCode);
    } else {
      if (
        result.status === 'rejected' &&
        (result.reason?.statusCode === 404 || result.reason?.statusCode === 410)
      ) {
        // subscription became invalid for some reason
        await db
          .delete(pushSubscriptionsTable)
          .where(eq(pushSubscriptionsTable.id, subscriptions[index].id));
      } else {
        console.error('Push failed:', result.reason);
      }
    }
  }

  const sent = results.filter((result) => result.status === 'fulfilled').length;

  return c.json({ sent, total: subscriptions.length }, 200);
});

const RATE_LIMIT_MS = 5 * 60 * 1000;

pushRoutes.post('/ping', async (c) => {
  const uid = c.get('uid');
  const { friendUid } = await c.req.json();

  // fetch user to use their username
  const [user] = await db
    .select()
    .from(usersTable)
    .where(eq(usersTable.id, uid))
    .limit(1);

  if (!user) {
    return c.text('User not found', 400);
  }

  const comparison = uid.localeCompare(friendUid);

  const [existingFriend] = await db
    .select()
    .from(friendsTable)
    .where(
      and(
        eq(friendsTable.user1Id, comparison < 0 ? uid : friendUid),
        eq(friendsTable.user2Id, comparison > 0 ? uid : friendUid)
      )
    )
    .limit(1);

  if (!existingFriend) {
    return c.json('Friend relation not established', 404);
  }

  const [lastPush] = await db
    .select()
    .from(pushLogsTable)
    .where(
      and(
        eq(pushLogsTable.senderId, uid),
        eq(pushLogsTable.recipientId, friendUid),
        eq(pushLogsTable.type, 'ping')
      )
    )
    .orderBy(desc(pushLogsTable.createdAt))
    .limit(1);

  if (lastPush) {
    const elapsed = Date.now() - lastPush.createdAt.getTime();

    if (elapsed < RATE_LIMIT_MS) {
      return c.json(
        {
          message: 'Last ping was less than 5 minutes ago',
          timeLeftMs: RATE_LIMIT_MS - elapsed,
        },
        429
      );
    }
  }

  const subscriptions = await db
    .select()
    .from(pushSubscriptionsTable)
    .where(eq(pushSubscriptionsTable.userId, friendUid));

  if (subscriptions.length === 0) {
    return c.json('No push subscription found', 404);
  }

  await db.insert(pushLogsTable).values({
    senderId: uid,
    recipientId: friendUid,
    type: 'ping',
  });

  const activeSubscriptions = subscriptions.filter((s) => s.loggedIn);

  if (activeSubscriptions.length === 0) {
    // user is not currently logged in on any of the endpoint devices
    // TODO: notify user via email
    return c.json({ sent: 1, total: subscriptions.length }, 200);
  }

  const results = await Promise.allSettled(
    activeSubscriptions.map(({ subscription }) =>
      webpush.sendNotification(
        subscription as PushSubscription,
        JSON.stringify({
          title: 'Leetmates',
          body: user.username + ' is pinging you to do Leetcode',
        })
      )
    )
  );

  for (const [index, result] of results.entries()) {
    if (result.status === 'fulfilled') {
      console.log('Push sent:', result.value.statusCode);
    } else {
      if (
        result.status === 'rejected' &&
        (result.reason?.statusCode === 404 || result.reason?.statusCode === 410)
      ) {
        // subscription became invalid for some reason
        await db
          .delete(pushSubscriptionsTable)
          .where(eq(pushSubscriptionsTable.id, subscriptions[index].id));
      } else {
        console.error('Push failed:', result.reason);
      }
    }
  }

  const sent = results.filter((result) => result.status === 'fulfilled').length;

  return c.json({ sent, total: subscriptions.length }, 200);
});

pushRoutes.post('/sync-auth', async (c) => {
  const uid = c.get('uid');
  const { endpoint, loggedIn } = await c.req.json();

  const [subscription] = await db
    .update(pushSubscriptionsTable)
    .set({ loggedIn })
    .where(
      and(
        eq(pushSubscriptionsTable.userId, uid),
        eq(pushSubscriptionsTable.endpoint, endpoint)
      )
    )
    .returning();

  if (!subscription) {
    return c.text('Invalid endpoint', 400);
  }

  return c.json(
    {
      message: 'Success',
    },
    200
  );
});

export default pushRoutes;
