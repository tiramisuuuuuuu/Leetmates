import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  unique,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';

export const usersTable = pgTable(
  'users',
  {
    id: uuid().primaryKey(),
    username: varchar({ length: 255 }).notNull(),
    countryCode: varchar({ length: 2 }),
    currentStatus: text(),
    lastSeen: timestamp('last_seen', { withTimezone: true }),
    matchingPreference: text().default('everyone'),
    activitySharing: boolean().notNull().default(true),
    legalVersion: varchar({ length: 32 }),
    profilePath: text(),
    friendCode: text(),

    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }),
  },
  (table) => [unique('users_friend_code_unique').on(table.friendCode)]
);

export const friendsTable = pgTable(
  'friends',
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    user1Id: uuid()
      .notNull()
      .references(() => usersTable.id),
    user2Id: uuid()
      .notNull()
      .references(() => usersTable.id),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index('friends_user1Id_idx').on(table.user1Id),
    index('friends_user2Id_idx').on(table.user2Id),
  ]
);

export const friendRequestsTable = pgTable('friendRequests', {
  id: integer().primaryKey().generatedAlwaysAsIdentity(),
  senderId: uuid()
    .notNull()
    .references(() => usersTable.id),
  recipientId: uuid()
    .notNull()
    .references(() => usersTable.id),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const pushSubscriptionsTable = pgTable('pushSubscriptions', {
  id: integer().primaryKey().generatedAlwaysAsIdentity(),
  userId: uuid()
    .notNull()
    .references(() => usersTable.id),
  endpoint: text().notNull(),
  subscription: jsonb().notNull(),
  loggedIn: boolean().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const pushLogsTable = pgTable('pushLogs', {
  id: integer().primaryKey().generatedAlwaysAsIdentity(),
  senderId: uuid()
    .notNull()
    .references(() => usersTable.id),
  recipientId: uuid()
    .notNull()
    .references(() => usersTable.id),
  type: varchar({ length: 32 }).notNull().default('ping'),
  createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' })
    .defaultNow()
    .notNull(),
});

export const userReportsTable = pgTable(
  'userReports',
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    reporterId: uuid()
      .notNull()
      .references(() => usersTable.id),
    reportedUserId: uuid()
      .notNull()
      .references(() => usersTable.id),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index('userReports_reporterId_idx').on(table.reporterId),
    index('userReports_reportedUserId_idx').on(table.reportedUserId),
  ]
);

export const dismissedMatchesTable = pgTable(
  'dismissedMatches',
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    userId: uuid()
      .notNull()
      .references(() => usersTable.id),
    dismissedUserId: uuid()
      .notNull()
      .references(() => usersTable.id),
    dismissedAt: timestamp('dismissed_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    unique('dismissedMatches_user_dismissed_unique').on(
      table.userId,
      table.dismissedUserId
    ),
  ]
);
