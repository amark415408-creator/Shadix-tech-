import {
  boolean,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull().unique(),
  passwordHash: text('password_hash'),
  displayName: text('display_name').notNull(),
  ign: text('ign'),
  ffUid: text('ff_uid'),
  phone: text('phone'),
  role: text('role').notNull().default('participant'), // 'participant' | 'captain' | 'moderator' | 'admin'
  authProvider: text('auth_provider').notNull().default('password'),
  walletBalance: integer('wallet_balance').notNull().default(0),
  winningTotal: integer('winning_total').notNull().default(0),
  referralCode: text('referral_code'),
  referredBy: text('referred_by'),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const sessions = pgTable('sessions', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  tokenHash: text('token_hash').notNull().unique(),
  expiresAt: timestamp('expires_at').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const passwordResetTokens = pgTable('password_reset_tokens', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  codeHash: text('code_hash').notNull(),
  expiresAt: timestamp('expires_at').notNull(),
  usedAt: timestamp('used_at'),
  attempts: integer('attempts').notNull().default(0),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const teams = pgTable('teams', {
  id: serial('id').primaryKey(),
  name: text('name').notNull().unique(),
  tag: text('tag').notNull(),
  captainUserId: integer('captain_user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  inviteCode: text('invite_code'),
  region: text('region').notNull().default('India'),
  logoColor: text('logo_color').notNull().default('#9333EA'),
  membersJson: text('members_json').notNull().default('[]'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const tournaments = pgTable('tournaments', {
  id: serial('id').primaryKey(),
  title: text('title').notNull(),
  slug: text('slug').notNull().unique(),
  mode: text('mode').notNull().default('Squad'), // 'Squad' | 'Duo' | 'Solo' | 'Clash Squad' | 'Lone Wolf 1v1'
  mapName: text('map_name').notNull().default('Bermuda'),
  imageUrl: text('image_url').notNull(),
  entryFee: integer('entry_fee').notNull().default(0),
  prizePool: integer('prize_pool').notNull().default(0),
  maxSlots: integer('max_slots').notNull().default(12),
  startsAt: timestamp('starts_at').notNull(),
  status: text('status').notNull().default('upcoming'), // 'upcoming' | 'live' | 'completed' | 'cancelled'
  rules: text('rules').notNull().default(''),
  upiId: text('upi_id').notNull().default('shadixesports@upi'),
  roomId: text('room_id'),
  roomPassword: text('room_password'),
  roomPublished: boolean('room_published').notNull().default(false),
  roomEarlyOverride: boolean('room_early_override').notNull().default(false),
  roomOpensNote: text('room_opens_note').notNull().default('Unlocks 15 minutes before match start'),
  winnerTeamName: text('winner_team_name'),
  winnerUserId: integer('winner_user_id').references(() => users.id, {
    onDelete: 'set null',
  }),
  createdByUserId: integer('created_by_user_id').references(() => users.id, {
    onDelete: 'set null',
  }),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const registrations = pgTable(
  'registrations',
  {
    id: serial('id').primaryKey(),
    tournamentId: integer('tournament_id')
      .references(() => tournaments.id, { onDelete: 'cascade' })
      .notNull(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    teamId: integer('team_id').references(() => teams.id, { onDelete: 'set null' }),
    teamNameSnapshot: text('team_name_snapshot').notNull(),
    captainIgn: text('captain_ign').notNull().default(''),
    captainFfUid: text('captain_ff_uid').notNull().default(''),
    slotNumber: integer('slot_number'),
    paymentAmount: integer('payment_amount').notNull().default(0),
    paymentUtr: text('payment_utr'),
    paymentMethod: text('payment_method').notNull().default('UPI'), // 'UPI' | 'WALLET' | 'FREE'
    paymentNote: text('payment_note'),
    paymentProofUrl: text('payment_proof_url'),
    paymentStatus: text('payment_status').notNull().default('pending'), // 'pending' | 'approved' | 'rejected' | 'free'
    reviewedByUserId: integer('reviewed_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    reviewedAt: timestamp('reviewed_at'),
    rejectionReason: text('rejection_reason'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('registrations_tournament_user_unique').on(table.tournamentId, table.userId),
  ],
);

export const walletTransactions = pgTable('wallet_transactions', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  type: text('type').notNull(), // 'deposit' | 'withdrawal' | 'entry_fee' | 'prize_payout' | 'referral_bonus' | 'refund'
  amount: integer('amount').notNull(),
  status: text('status').notNull().default('pending'), // 'pending' | 'approved' | 'rejected' | 'completed'
  upiId: text('upi_id'),
  utr: text('utr'),
  proofUrl: text('proof_url'),
  note: text('note'),
  rejectionReason: text('rejection_reason'),
  reviewedByUserId: integer('reviewed_by_user_id').references(() => users.id, {
    onDelete: 'set null',
  }),
  reviewedAt: timestamp('reviewed_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const notifications = pgTable('notifications', {
  id: serial('id').primaryKey(),
  userId: integer('user_id').references(() => users.id, { onDelete: 'cascade' }), // null for broadcasts
  targetRole: text('target_role').notNull().default('all'), // 'all' | 'captain' | 'participant' | 'moderator' | 'user'
  title: text('title').notNull(),
  message: text('message').notNull(),
  type: text('type').notNull().default('info'), // 'info' | 'room' | 'wallet' | 'tournament' | 'winner'
  createdByUserId: integer('created_by_user_id').references(() => users.id, {
    onDelete: 'set null',
  }),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const notificationReads = pgTable(
  'notification_reads',
  {
    id: serial('id').primaryKey(),
    notificationId: integer('notification_id')
      .references(() => notifications.id, { onDelete: 'cascade' })
      .notNull(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    readAt: timestamp('read_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('notification_reads_unique').on(table.notificationId, table.userId),
  ],
);

export const supportTickets = pgTable('support_tickets', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  category: text('category').notNull().default('General'),
  subject: text('subject').notNull(),
  message: text('message').notNull(),
  status: text('status').notNull().default('open'), // 'open' | 'in_progress' | 'resolved'
  adminReply: text('admin_reply'),
  repliedByUserId: integer('replied_by_user_id').references(() => users.id, {
    onDelete: 'set null',
  }),
  repliedAt: timestamp('replied_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const appConfig = pgTable('app_config', {
  key: text('key').primaryKey(),
  value: text('value').notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const matchResults = pgTable('match_results', {
  id: serial('id').primaryKey(),
  tournamentId: integer('tournament_id')
    .references(() => tournaments.id, { onDelete: 'cascade' })
    .notNull(),
  matchNumber: integer('match_number').notNull().default(1),
  teamId: integer('team_id').references(() => teams.id, { onDelete: 'set null' }),
  teamName: text('team_name').notNull(),
  teamTag: text('team_tag').notNull().default('SDX'),
  placement: integer('placement').notNull(),
  kills: integer('kills').notNull().default(0),
  placementPoints: integer('placement_points').notNull().default(0),
  killPoints: integer('kill_points').notNull().default(0),
  totalPoints: integer('total_points').notNull().default(0),
  isBooyah: boolean('is_booyah').notNull().default(false),
  updatedByUserId: integer('updated_by_user_id').references(() => users.id, {
    onDelete: 'set null',
  }),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const auditLogs = pgTable('audit_logs', {
  id: serial('id').primaryKey(),
  actorUserId: integer('actor_user_id').references(() => users.id, { onDelete: 'set null' }),
  action: text('action').notNull(),
  targetType: text('target_type').notNull(),
  targetId: text('target_id').notNull(),
  details: text('details'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});
