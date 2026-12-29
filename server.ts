import crypto from 'node:crypto';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import express, { type Request, type Response } from 'express';
import dotenv from 'dotenv';
import { z } from 'zod';
import { eq, desc, asc, and, sql, or, isNull } from 'drizzle-orm';
import { db } from './src/db/index.ts';
import {
  users,
  teams,
  tournaments,
  registrations,
  matchResults,
  auditLogs,
  sessions,
  walletTransactions,
  notifications,
  notificationReads,
  supportTickets,
  appConfig,
} from './src/db/schema.ts';
import { ensureSeedData } from './src/db/seed.ts';
import {
  hashPassword,
  verifyPassword,
  sanitizeUser,
  generateShortCode,
  createSessionForUser,
  deleteSessionToken,
  hasAnyAdminAccount,
  createPasswordResetCode,
  verifyAndConsumeResetCode,
} from './src/lib/auth-crypto.ts';
import { requireAuth, requireRoles, optionalAuth, type AuthRequest } from './src/middleware/auth.ts';
import { calculateMatchScore, aggregateLeaderboard } from './src/utils/scoring.ts';
import {
  evaluateRoomAccess,
  isValidSafeUrl,
  isValidUpiId,
  slugify,
} from './src/utils/validation.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '1mb' }));

app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

const safeTeamMembersSchema = z
  .array(
    z.object({
      ign: z.string().trim().min(2).max(32),
      ffUid: z.string().trim().regex(/^\d{6,14}$/, 'FF India UID must be 6-14 digits'),
      role: z.enum(['IGL', 'Rusher', 'Sniper', 'Support', 'Sub']).default('Rusher'),
    }),
  )
  .min(1)
  .max(6);

async function logAudit(
  actorUserId: number,
  action: string,
  targetType: string,
  targetId: string | number,
  details?: string,
) {
  try {
    await db.insert(auditLogs).values({
      actorUserId,
      action,
      targetType,
      targetId: String(targetId),
      details: details ?? null,
    });
  } catch (err) {
    console.error('Audit log insert failed:', err);
  }
}

async function createNotification(params: {
  userId?: number | null;
  targetRole?: string;
  title: string;
  message: string;
  type?: string;
  createdByUserId?: number | null;
}) {
  try {
    await db.insert(notifications).values({
      userId: params.userId ?? null,
      targetRole: params.targetRole ?? (params.userId ? 'user' : 'all'),
      title: params.title,
      message: params.message,
      type: params.type ?? 'info',
      createdByUserId: params.createdByUserId ?? null,
    });
  } catch (err) {
    console.error('Notification insert failed:', err);
  }
}

async function getConfigMap(): Promise<Record<string, string>> {
  const rows = await db.select().from(appConfig);
  const map: Record<string, string> = {};
  for (const r of rows) map[r.key] = r.value;
  return map;
}

function handleDbError(res: Response, context: string, error: unknown) {
  console.error(`${context}:`, error);
  res.status(500).json({ error: 'Something went wrong on the server. Please try again.' });
}

// ---------------------------------------------------------------------------
// PUBLIC CONFIG
// ---------------------------------------------------------------------------

app.get('/api/public-config', async (_req: Request, res: Response) => {
  try {
    await ensureSeedData();
    const cfg = await getConfigMap();
    res.json({
      config: {
        defaultUpiId: cfg['default_upi_id'] || 'shadixesports@upi',
        minDeposit: Number(cfg['min_deposit'] || 20),
        minWithdrawal: Number(cfg['min_withdrawal'] || 50),
        referralBonus: Number(cfg['referral_bonus'] || 15),
        supportWhatsapp: cfg['support_whatsapp'] || '+91 98765 43210',
        roomReleaseMinutes: Number(cfg['room_release_minutes'] || 15),
      },
    });
  } catch (err) {
    handleDbError(res, 'Public config failed', err);
  }
});

// ---------------------------------------------------------------------------
// AUTH ROUTES
// ---------------------------------------------------------------------------

app.get('/api/auth/setup-status', async (_req: Request, res: Response) => {
  try {
    const adminExists = await hasAnyAdminAccount();
    const envPasscodeSet = Boolean(process.env['ADMIN_SETUP_PASSCODE']?.trim());
    res.json({
      needsAdminClaim: !adminExists && !envPasscodeSet,
      adminExists,
      emailDeliveryConfigured: Boolean(process.env['SMTP_HOST']),
    });
  } catch (err) {
    handleDbError(res, 'Setup status failed', err);
  }
});

app.post('/api/auth/claim-admin', async (req: Request, res: Response) => {
  const schema = z.object({
    email: z.string().trim().email(),
    displayName: z.string().trim().min(2).max(60),
    password: z.string().min(8).max(128),
    passcode: z.string().optional(),
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid input' });
    return;
  }

  try {
    const envPasscode = process.env['ADMIN_SETUP_PASSCODE']?.trim();
    if (envPasscode) {
      if (!parsed.data.passcode || parsed.data.passcode !== envPasscode) {
        res.status(403).json({ error: 'Invalid admin setup passcode.' });
        return;
      }
    } else {
      const adminExists = await hasAnyAdminAccount();
      if (adminExists) {
        res.status(409).json({
          error: 'An administrator account has already been claimed. Please sign in normally.',
        });
        return;
      }
    }

    const email = parsed.data.email.toLowerCase();
    const passwordHash = hashPassword(parsed.data.password);
    const existing = await db.select().from(users).where(eq(users.email, email)).limit(1);
    let adminUser;

    if (existing.length > 0) {
      const updated = await db
        .update(users)
        .set({
          role: 'admin',
          passwordHash,
          displayName: parsed.data.displayName,
          referralCode: existing[0].referralCode || generateShortCode('SDX'),
          updatedAt: new Date(),
        })
        .where(eq(users.id, existing[0].id))
        .returning();
      adminUser = updated[0];
    } else {
      const inserted = await db
        .insert(users)
        .values({
          uid: `local_${crypto.randomUUID()}`,
          email,
          passwordHash,
          displayName: parsed.data.displayName,
          role: 'admin',
          authProvider: 'password',
          referralCode: generateShortCode('SDX'),
          isActive: true,
        })
        .returning();
      adminUser = inserted[0];
    }

    const session = await createSessionForUser(adminUser.id);
    await logAudit(adminUser.id, 'CLAIM_ADMIN', 'user', adminUser.id, email);
    res.status(201).json({
      user: sanitizeUser(adminUser),
      token: session.token,
      expiresAt: session.expiresAt,
    });
  } catch (err) {
    handleDbError(res, 'Claim admin failed', err);
  }
});

app.post('/api/auth/register', async (req: Request, res: Response) => {
  const schema = z.object({
    email: z.string().trim().email('Enter a valid email address'),
    password: z.string().min(8, 'Password must be at least 8 characters').max(128),
    displayName: z.string().trim().min(2, 'Display name is required').max(60),
    ign: z.string().trim().max(32).optional(),
    ffUid: z
      .string()
      .trim()
      .refine((v) => !v || /^\d{6,14}$/.test(v), 'Free Fire India UID must be 6-14 digits')
      .optional(),
    phone: z.string().trim().max(20).optional(),
    referralCode: z.string().trim().max(20).optional(),
    accountType: z.enum(['participant', 'captain']).default('participant'),
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid registration data' });
    return;
  }

  try {
    const email = parsed.data.email.toLowerCase();
    const existing = await db.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1);
    if (existing.length > 0) {
      res.status(409).json({ error: 'An account with this email already exists. Please sign in.' });
      return;
    }

    const cfg = await getConfigMap();
    const refBonus = Number(cfg['referral_bonus'] || 15);
    const referredByCode = parsed.data.referralCode?.toUpperCase() || null;

    let referrerId: number | null = null;
    if (referredByCode) {
      const refUser = await db
        .select({ id: users.id })
        .from(users)
        .where(eq(users.referralCode, referredByCode))
        .limit(1);
      if (refUser.length > 0) {
        referrerId = refUser[0].id;
      }
    }

    const passwordHash = hashPassword(parsed.data.password);
    const inserted = await db
      .insert(users)
      .values({
        uid: `local_${crypto.randomUUID()}`,
        email,
        passwordHash,
        displayName: parsed.data.displayName,
        ign: parsed.data.ign || null,
        ffUid: parsed.data.ffUid || null,
        phone: parsed.data.phone || null,
        referralCode: generateShortCode('SDX'),
        referredBy: referrerId ? referredByCode : null,
        role: parsed.data.accountType,
        authProvider: 'password',
        isActive: true,
      })
      .returning();

    const newUser = inserted[0];

    // Credit referral bonus to referrer inside safe atomic update
    if (referrerId && refBonus > 0) {
      await db
        .update(users)
        .set({ walletBalance: sql`${users.walletBalance} + ${refBonus}` })
        .where(eq(users.id, referrerId));
      await db.insert(walletTransactions).values({
        userId: referrerId,
        type: 'referral_bonus',
        amount: refBonus,
        status: 'completed',
        note: `Referral bonus for inviting ${newUser.displayName}`,
      });
      await createNotification({
        userId: referrerId,
        title: `Referral Bonus Earned (+₹${refBonus})`,
        message: `${newUser.displayName} joined SHADIX ESPORTS using your referral code.`,
        type: 'wallet',
      });
    }

    await createNotification({
      userId: newUser.id,
      title: 'Welcome to SHADIX ESPORTS!',
      message: 'Set up your Free Fire India IGN/UID, join a squad, and enter upcoming lobbies.',
      type: 'info',
    });

    await logAudit(newUser.id, 'REGISTER_USER', 'user', newUser.id, `${newUser.displayName} (${newUser.role})`);

    const session = await createSessionForUser(newUser.id);
    res.status(201).json({
      user: sanitizeUser(newUser),
      token: session.token,
      expiresAt: session.expiresAt,
    });
  } catch (err) {
    handleDbError(res, 'Registration failed', err);
  }
});

app.post('/api/auth/login', async (req: Request, res: Response) => {
  const schema = z.object({
    email: z.string().trim().email('Enter a valid email address'),
    password: z.string().min(1, 'Password is required').max(128),
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid login input' });
    return;
  }

  try {
    const email = parsed.data.email.toLowerCase();
    const found = await db.select().from(users).where(eq(users.email, email)).limit(1);
    if (!found.length || !verifyPassword(parsed.data.password, found[0].passwordHash)) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }
    if (!found[0].isActive) {
      res.status(403).json({ error: 'This account has been suspended. Contact an administrator.' });
      return;
    }

    let userRow = found[0];
    if (!userRow.referralCode) {
      const updated = await db
        .update(users)
        .set({ referralCode: generateShortCode('SDX') })
        .where(eq(users.id, userRow.id))
        .returning();
      userRow = updated[0];
    }

    const session = await createSessionForUser(userRow.id);
    res.json({
      user: sanitizeUser(userRow),
      token: session.token,
      expiresAt: session.expiresAt,
    });
  } catch (err) {
    handleDbError(res, 'Login failed', err);
  }
});

app.post('/api/auth/firebase-sync', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    let userRow = req.dbUser!;
    if (!userRow.referralCode) {
      const updated = await db
        .update(users)
        .set({ referralCode: generateShortCode('SDX') })
        .where(eq(users.id, userRow.id))
        .returning();
      userRow = updated[0];
    }
    res.json({ user: sanitizeUser(userRow) });
  } catch (err) {
    handleDbError(res, 'Firebase sync failed', err);
  }
});

app.post('/api/auth/forgot-password', async (req: Request, res: Response) => {
  const schema = z.object({ email: z.string().trim().email('Enter a valid email address') });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please provide a valid email address.' });
    return;
  }

  try {
    const email = parsed.data.email.toLowerCase();
    const found = await db.select().from(users).where(eq(users.email, email)).limit(1);
    const baseResponse = {
      ok: true,
      message:
        'If an account exists with that email, a 6-digit password recovery code has been generated (valid for 15 minutes).',
    };

    if (!found.length || !found[0].isActive) {
      res.json(baseResponse);
      return;
    }

    const { code } = await createPasswordResetCode(found[0].id);
    if (!process.env['SMTP_HOST'] && process.env['NODE_ENV'] !== 'production') {
      res.json({ ...baseResponse, previewCode: code });
      return;
    }
    res.json(baseResponse);
  } catch (err) {
    handleDbError(res, 'Forgot password failed', err);
  }
});

app.post('/api/auth/reset-password', async (req: Request, res: Response) => {
  const schema = z.object({
    email: z.string().trim().email(),
    code: z.string().trim().regex(/^\d{6}$/, 'Enter the 6-digit recovery code'),
    newPassword: z.string().min(8, 'New password must be at least 8 characters').max(128),
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid reset input' });
    return;
  }

  try {
    const email = parsed.data.email.toLowerCase();
    const found = await db.select().from(users).where(eq(users.email, email)).limit(1);
    if (!found.length) {
      res.status(400).json({ error: 'Invalid or expired recovery code.' });
      return;
    }
    const ok = await verifyAndConsumeResetCode(found[0].id, parsed.data.code);
    if (!ok) {
      res.status(400).json({ error: 'Invalid or expired recovery code.' });
      return;
    }

    await db
      .update(users)
      .set({ passwordHash: hashPassword(parsed.data.newPassword), updatedAt: new Date() })
      .where(eq(users.id, found[0].id));
    await db.delete(sessions).where(eq(sessions.userId, found[0].id));
    res.json({ ok: true, message: 'Password updated successfully. You can now sign in.' });
  } catch (err) {
    handleDbError(res, 'Reset password failed', err);
  }
});

app.get('/api/auth/me', requireAuth, async (req: AuthRequest, res: Response) => {
  res.json({ user: sanitizeUser(req.dbUser!) });
});

app.patch('/api/auth/profile', requireAuth, async (req: AuthRequest, res: Response) => {
  const schema = z.object({
    displayName: z.string().trim().min(2).max(60),
    ign: z.string().trim().max(32).optional(),
    ffUid: z
      .string()
      .trim()
      .refine((v) => !v || /^\d{6,14}$/.test(v), 'FF India UID must be 6-14 digits')
      .optional(),
    phone: z.string().trim().max(20).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid profile data' });
    return;
  }

  try {
    const updated = await db
      .update(users)
      .set({
        displayName: parsed.data.displayName,
        ign: parsed.data.ign || null,
        ffUid: parsed.data.ffUid || null,
        phone: parsed.data.phone || null,
        updatedAt: new Date(),
      })
      .where(eq(users.id, req.dbUser!.id))
      .returning();
    res.json({ user: sanitizeUser(updated[0]) });
  } catch (err) {
    handleDbError(res, 'Update profile failed', err);
  }
});

app.delete('/api/auth/account', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    if (req.dbUser!.role === 'admin') {
      res.status(400).json({ error: 'Administrator accounts cannot be self-deleted.' });
      return;
    }
    await db.delete(users).where(eq(users.id, req.dbUser!.id));
    res.json({ ok: true });
  } catch (err) {
    handleDbError(res, 'Delete account failed', err);
  }
});

app.post('/api/auth/logout', optionalAuth, async (req: AuthRequest, res: Response) => {
  try {
    if (req.authToken && /^[a-f0-9]{64}$/i.test(req.authToken)) {
      await deleteSessionToken(req.authToken);
    }
    res.json({ ok: true });
  } catch (err) {
    handleDbError(res, 'Logout failed', err);
  }
});

// ---------------------------------------------------------------------------
// WALLET (ADD MONEY / WITHDRAW / TRANSACTIONS)
// ---------------------------------------------------------------------------

app.get('/api/wallet', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const [freshUser] = await db.select().from(users).where(eq(users.id, req.dbUser!.id)).limit(1);
    const txns = await db
      .select()
      .from(walletTransactions)
      .where(eq(walletTransactions.userId, req.dbUser!.id))
      .orderBy(desc(walletTransactions.createdAt))
      .limit(100);

    const cfg = await getConfigMap();
    res.json({
      walletBalance: freshUser?.walletBalance ?? 0,
      winningTotal: freshUser?.winningTotal ?? 0,
      referralCode: freshUser?.referralCode ?? null,
      defaultUpiId: cfg['default_upi_id'] || 'shadixesports@upi',
      minDeposit: Number(cfg['min_deposit'] || 20),
      minWithdrawal: Number(cfg['min_withdrawal'] || 50),
      referralBonus: Number(cfg['referral_bonus'] || 15),
      transactions: txns,
    });
  } catch (err) {
    handleDbError(res, 'Fetch wallet failed', err);
  }
});

app.post('/api/wallet/deposit', requireAuth, async (req: AuthRequest, res: Response) => {
  const schema = z.object({
    amount: z.number().int().min(10).max(100000),
    utr: z.string().trim().regex(/^[A-Za-z0-9]{8,24}$/, 'Enter a valid 8-24 char UPI UTR reference'),
    proofUrl: z.string().trim().max(500).optional(),
    note: z.string().trim().max(200).optional(),
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid deposit request' });
    return;
  }
  if (!isValidSafeUrl(parsed.data.proofUrl)) {
    res.status(400).json({ error: 'Proof URL must start with http:// or https://.' });
    return;
  }

  try {
    const cfg = await getConfigMap();
    const minDeposit = Number(cfg['min_deposit'] || 20);
    if (parsed.data.amount < minDeposit) {
      res.status(400).json({ error: `Minimum add money amount is ₹${minDeposit}.` });
      return;
    }

    // Prevent duplicate UTR submissions
    const dupUtr = await db
      .select({ id: walletTransactions.id })
      .from(walletTransactions)
      .where(and(eq(walletTransactions.type, 'deposit'), eq(walletTransactions.utr, parsed.data.utr)))
      .limit(1);
    if (dupUtr.length > 0) {
      res.status(409).json({ error: 'This UTR reference has already been submitted.' });
      return;
    }

    const [created] = await db
      .insert(walletTransactions)
      .values({
        userId: req.dbUser!.id,
        type: 'deposit',
        amount: parsed.data.amount,
        status: 'pending',
        utr: parsed.data.utr,
        proofUrl: parsed.data.proofUrl || null,
        note: parsed.data.note || 'UPI Add Money Request',
      })
      .returning();

    await logAudit(req.dbUser!.id, 'DEPOSIT_REQUEST', 'wallet', created.id, `₹${parsed.data.amount} UTR ${parsed.data.utr}`);
    res.status(201).json({ transaction: created });
  } catch (err) {
    handleDbError(res, 'Deposit request failed', err);
  }
});

app.post('/api/wallet/withdraw', requireAuth, async (req: AuthRequest, res: Response) => {
  const schema = z.object({
    amount: z.number().int().min(10).max(100000),
    upiId: z.string().trim().min(5).max(100),
    note: z.string().trim().max(200).optional(),
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid withdrawal request' });
    return;
  }
  if (!isValidUpiId(parsed.data.upiId)) {
    res.status(400).json({ error: 'Enter a valid UPI ID (e.g. player@ybl or name@upi).' });
    return;
  }

  try {
    const cfg = await getConfigMap();
    const minWithdrawal = Number(cfg['min_withdrawal'] || 50);
    if (parsed.data.amount < minWithdrawal) {
      res.status(400).json({ error: `Minimum withdrawal amount is ₹${minWithdrawal}.` });
      return;
    }

    // Atomic conditional debit inside transaction so balance can never go negative
    const result = await db.transaction(async (tx) => {
      const debited = await tx
        .update(users)
        .set({
          walletBalance: sql`${users.walletBalance} - ${parsed.data.amount}`,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(users.id, req.dbUser!.id),
            sql`${users.walletBalance} >= ${parsed.data.amount}`,
          ),
        )
        .returning();

      if (!debited.length) {
        return null;
      }

      const [txn] = await tx
        .insert(walletTransactions)
        .values({
          userId: req.dbUser!.id,
          type: 'withdrawal',
          amount: parsed.data.amount,
          status: 'pending',
          upiId: parsed.data.upiId,
          note: parsed.data.note || 'UPI Withdrawal Request',
        })
        .returning();

      return { txn, balance: debited[0].walletBalance };
    });

    if (!result) {
      res.status(400).json({ error: 'Insufficient wallet balance for this withdrawal.' });
      return;
    }

    await logAudit(req.dbUser!.id, 'WITHDRAWAL_REQUEST', 'wallet', result.txn.id, `₹${parsed.data.amount} to ${parsed.data.upiId}`);
    res.status(201).json({ transaction: result.txn, walletBalance: result.balance });
  } catch (err) {
    handleDbError(res, 'Withdrawal request failed', err);
  }
});

// ---------------------------------------------------------------------------
// NOTIFICATIONS
// ---------------------------------------------------------------------------

app.get('/api/notifications', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const userRole = req.dbUser!.role;
    const rows = await db
      .select()
      .from(notifications)
      .where(
        or(
          eq(notifications.userId, req.dbUser!.id),
          and(isNull(notifications.userId), eq(notifications.targetRole, 'all')),
          and(isNull(notifications.userId), eq(notifications.targetRole, userRole)),
        ),
      )
      .orderBy(desc(notifications.createdAt))
      .limit(50);

    const readRows = await db
      .select({ notificationId: notificationReads.notificationId })
      .from(notificationReads)
      .where(eq(notificationReads.userId, req.dbUser!.id));
    const readSet = new Set(readRows.map((r) => r.notificationId));

    const items = rows.map((n) => ({
      id: n.id,
      title: n.title,
      message: n.message,
      type: n.type,
      targetRole: n.targetRole,
      isRead: readSet.has(n.id),
      createdAt: n.createdAt,
    }));

    const unreadCount = items.filter((i) => !i.isRead).length;
    res.json({ notifications: items, unreadCount });
  } catch (err) {
    handleDbError(res, 'Fetch notifications failed', err);
  }
});

app.post('/api/notifications/read', requireAuth, async (req: AuthRequest, res: Response) => {
  const schema = z.object({
    notificationId: z.number().int().positive().optional(),
    markAll: z.boolean().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid payload.' });
    return;
  }

  try {
    if (parsed.data.markAll) {
      const allVisible = await db
        .select({ id: notifications.id })
        .from(notifications)
        .where(
          or(
            eq(notifications.userId, req.dbUser!.id),
            and(isNull(notifications.userId), eq(notifications.targetRole, 'all')),
            and(isNull(notifications.userId), eq(notifications.targetRole, req.dbUser!.role)),
          ),
        );
      for (const n of allVisible) {
        await db
          .insert(notificationReads)
          .values({ notificationId: n.id, userId: req.dbUser!.id })
          .onConflictDoNothing();
      }
    } else if (parsed.data.notificationId) {
      await db
        .insert(notificationReads)
        .values({ notificationId: parsed.data.notificationId, userId: req.dbUser!.id })
        .onConflictDoNothing();
    }
    res.json({ ok: true });
  } catch (err) {
    handleDbError(res, 'Mark notification read failed', err);
  }
});

// ---------------------------------------------------------------------------
// SUPPORT TICKETS (USER SIDE)
// ---------------------------------------------------------------------------

app.get('/api/support', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const rows = await db
      .select()
      .from(supportTickets)
      .where(eq(supportTickets.userId, req.dbUser!.id))
      .orderBy(desc(supportTickets.createdAt));
    res.json({ tickets: rows });
  } catch (err) {
    handleDbError(res, 'Fetch support tickets failed', err);
  }
});

app.post('/api/support', requireAuth, async (req: AuthRequest, res: Response) => {
  const schema = z.object({
    category: z.enum(['Payment', 'Room Access', 'Tournament', 'Withdrawal', 'Account', 'Other']).default('Other'),
    subject: z.string().trim().min(3).max(100),
    message: z.string().trim().min(10).max(1500),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid support ticket.' });
    return;
  }

  try {
    const [created] = await db
      .insert(supportTickets)
      .values({
        userId: req.dbUser!.id,
        category: parsed.data.category,
        subject: parsed.data.subject,
        message: parsed.data.message,
        status: 'open',
      })
      .returning();
    res.status(201).json({ ticket: created });
  } catch (err) {
    handleDbError(res, 'Create support ticket failed', err);
  }
});

// ---------------------------------------------------------------------------
// PUBLIC & PLAYER TOURNAMENT ROUTES
// ---------------------------------------------------------------------------

app.get('/api/tournaments', optionalAuth, async (req: AuthRequest, res: Response) => {
  try {
    await ensureSeedData();
    const rows = await db
      .select()
      .from(tournaments)
      .orderBy(
        sql`CASE ${tournaments.status} WHEN 'live' THEN 0 WHEN 'upcoming' THEN 1 WHEN 'completed' THEN 2 ELSE 3 END`,
        asc(tournaments.startsAt),
      );

    const regCounts = await db
      .select({
        tournamentId: registrations.tournamentId,
        approved: sql<number>`count(*) filter (where ${registrations.paymentStatus} in ('approved', 'free'))::int`,
        pending: sql<number>`count(*) filter (where ${registrations.paymentStatus} = 'pending')::int`,
      })
      .from(registrations)
      .groupBy(registrations.tournamentId);

    const countMap = new Map(regCounts.map((r) => [r.tournamentId, r]));
    const isStaff = req.dbUser?.role === 'admin' || req.dbUser?.role === 'moderator';

    const result = rows.map((t) => {
      const c = countMap.get(t.id);
      return {
        id: t.id,
        title: t.title,
        slug: t.slug,
        mode: t.mode,
        mapName: t.mapName,
        imageUrl: t.imageUrl,
        entryFee: t.entryFee,
        prizePool: t.prizePool,
        maxSlots: t.maxSlots,
        approvedSlots: c?.approved ?? 0,
        pendingSlots: c?.pending ?? 0,
        startsAt: t.startsAt,
        status: t.status,
        rules: t.rules,
        upiId: t.upiId,
        roomPublished: t.roomPublished,
        roomEarlyOverride: t.roomEarlyOverride,
        roomOpensNote: t.roomOpensNote,
        winnerTeamName: t.winnerTeamName,
        ...(isStaff ? { roomId: t.roomId, roomPassword: t.roomPassword } : {}),
      };
    });

    res.json({ tournaments: result });
  } catch (err) {
    handleDbError(res, 'Fetch tournaments failed', err);
  }
});

app.get('/api/tournaments/:id/leaderboard', async (req: Request, res: Response) => {
  const tournamentId = Number(req.params.id);
  if (!Number.isInteger(tournamentId) || tournamentId <= 0) {
    res.status(400).json({ error: 'Invalid tournament ID.' });
    return;
  }

  try {
    await ensureSeedData();
    const rows = await db
      .select()
      .from(matchResults)
      .where(eq(matchResults.tournamentId, tournamentId))
      .orderBy(asc(matchResults.matchNumber), asc(matchResults.placement));

    const standings = aggregateLeaderboard(
      rows.map((r) => ({
        tournamentId: r.tournamentId,
        matchNumber: r.matchNumber,
        teamName: r.teamName,
        teamTag: r.teamTag,
        placement: r.placement,
        kills: r.kills,
        placementPoints: r.placementPoints,
        killPoints: r.killPoints,
        totalPoints: r.totalPoints,
        isBooyah: r.isBooyah,
      })),
    );
    res.json({ standings, matches: rows });
  } catch (err) {
    handleDbError(res, 'Fetch leaderboard failed', err);
  }
});

app.post('/api/tournaments/:id/register', requireAuth, async (req: AuthRequest, res: Response) => {
  const tournamentId = Number(req.params.id);
  if (!Number.isInteger(tournamentId) || tournamentId <= 0) {
    res.status(400).json({ error: 'Invalid tournament ID.' });
    return;
  }

  const schema = z.object({
    teamId: z.number().int().positive().nullable().optional(),
    teamName: z.string().trim().min(2, 'Team or player name is required').max(50),
    captainIgn: z.string().trim().min(2, 'In-game name is required').max(32),
    captainFfUid: z.string().trim().regex(/^\d{6,14}$/, 'Free Fire India UID must be 6-14 digits'),
    paymentMode: z.enum(['upi', 'wallet']).default('upi'),
    paymentUtr: z.string().trim().max(32).optional(),
    paymentNote: z.string().trim().max(200).optional(),
    paymentProofUrl: z.string().trim().max(500).optional(),
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid registration details' });
    return;
  }
  if (!isValidSafeUrl(parsed.data.paymentProofUrl)) {
    res.status(400).json({ error: 'Payment proof URL must start with http:// or https://.' });
    return;
  }

  try {
    const [tournament] = await db
      .select()
      .from(tournaments)
      .where(eq(tournaments.id, tournamentId))
      .limit(1);
    if (!tournament) {
      res.status(404).json({ error: 'Tournament not found.' });
      return;
    }
    if (tournament.status === 'completed' || tournament.status === 'cancelled') {
      res.status(400).json({ error: 'Registration is closed for this tournament.' });
      return;
    }

    const dup = await db
      .select({ id: registrations.id })
      .from(registrations)
      .where(and(eq(registrations.tournamentId, tournamentId), eq(registrations.userId, req.dbUser!.id)))
      .limit(1);
    if (dup.length > 0) {
      res.status(409).json({ error: 'You have already registered for this tournament.' });
      return;
    }

    const [approvedCount] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(registrations)
      .where(
        and(
          eq(registrations.tournamentId, tournamentId),
          sql`${registrations.paymentStatus} in ('approved', 'free')`,
        ),
      );
    const taken = approvedCount?.count ?? 0;
    if (taken >= tournament.maxSlots) {
      res.status(409).json({ error: 'All slots for this tournament are currently full.' });
      return;
    }

    const isFree = tournament.entryFee <= 0;
    const payByWallet = !isFree && parsed.data.paymentMode === 'wallet';

    if (!isFree && !payByWallet) {
      if (!parsed.data.paymentUtr || !/^[A-Za-z0-9]{8,24}$/.test(parsed.data.paymentUtr)) {
        res.status(400).json({ error: 'Enter a valid 8–24 character UPI UTR reference.' });
        return;
      }
    }

    let resolvedTeamId: number | null = null;
    if (parsed.data.teamId) {
      const [tm] = await db.select().from(teams).where(eq(teams.id, parsed.data.teamId)).limit(1);
      if (tm && (tm.captainUserId === req.dbUser!.id || req.dbUser!.role === 'admin' || req.dbUser!.role === 'moderator')) {
        resolvedTeamId = tm.id;
      }
    }

    if (payByWallet) {
      const result = await db.transaction(async (tx) => {
        const debited = await tx
          .update(users)
          .set({
            walletBalance: sql`${users.walletBalance} - ${tournament.entryFee}`,
            updatedAt: new Date(),
          })
          .where(
            and(
              eq(users.id, req.dbUser!.id),
              sql`${users.walletBalance} >= ${tournament.entryFee}`,
            ),
          )
          .returning();

        if (!debited.length) return null;

        await tx.insert(walletTransactions).values({
          userId: req.dbUser!.id,
          type: 'entry_fee',
          amount: tournament.entryFee,
          status: 'completed',
          note: `Entry fee for ${tournament.title}`,
        });

        const [reg] = await tx
          .insert(registrations)
          .values({
            tournamentId,
            userId: req.dbUser!.id,
            teamId: resolvedTeamId,
            teamNameSnapshot: parsed.data.teamName,
            captainIgn: parsed.data.captainIgn,
            captainFfUid: parsed.data.captainFfUid,
            slotNumber: taken + 1,
            paymentAmount: tournament.entryFee,
            paymentUtr: 'WALLET_PAY',
            paymentMethod: 'WALLET',
            paymentStatus: 'approved',
            reviewedAt: new Date(),
          })
          .returning();

        return reg;
      });

      if (!result) {
        res.status(400).json({ error: 'Insufficient wallet balance. Add money via UPI first.' });
        return;
      }

      await createNotification({
        userId: req.dbUser!.id,
        title: `Slot #${result.slotNumber} Confirmed`,
        message: `You joined ${tournament.title} via wallet. Room ID unlocks 15 mins before match start.`,
        type: 'tournament',
      });
      res.status(201).json({ registration: result });
      return;
    }

    const [inserted] = await db
      .insert(registrations)
      .values({
        tournamentId,
        userId: req.dbUser!.id,
        teamId: resolvedTeamId,
        teamNameSnapshot: parsed.data.teamName,
        captainIgn: parsed.data.captainIgn,
        captainFfUid: parsed.data.captainFfUid,
        slotNumber: isFree ? taken + 1 : null,
        paymentAmount: tournament.entryFee,
        paymentUtr: isFree ? 'FREE_ENTRY' : parsed.data.paymentUtr || null,
        paymentMethod: isFree ? 'FREE' : 'UPI',
        paymentNote: parsed.data.paymentNote || null,
        paymentProofUrl: parsed.data.paymentProofUrl || null,
        paymentStatus: isFree ? 'free' : 'pending',
      })
      .returning();

    await logAudit(req.dbUser!.id, 'JOIN_TOURNAMENT', 'tournament', tournamentId, `${parsed.data.teamName} (${inserted.paymentStatus})`);
    res.status(201).json({ registration: inserted });
  } catch (err) {
    handleDbError(res, 'Tournament registration failed', err);
  }
});

// MY MATCHES — STRICT 15-MINUTE PRE-MATCH ROOM ID & PASSWORD GATE
app.get('/api/my-matches', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const rows = await db
      .select({ reg: registrations, t: tournaments })
      .from(registrations)
      .innerJoin(tournaments, eq(registrations.tournamentId, tournaments.id))
      .where(eq(registrations.userId, req.dbUser!.id))
      .orderBy(desc(registrations.createdAt));

    const result = rows.map(({ reg, t }) => {
      const access = evaluateRoomAccess({
        paymentStatus: reg.paymentStatus,
        roomPublished: t.roomPublished,
        roomEarlyOverride: t.roomEarlyOverride,
        startsAt: t.startsAt,
        userRole: req.dbUser!.role,
      });

      return {
        id: reg.id,
        tournamentId: t.id,
        tournamentTitle: t.title,
        mode: t.mode,
        mapName: t.mapName,
        imageUrl: t.imageUrl,
        startsAt: t.startsAt,
        tournamentStatus: t.status,
        teamName: reg.teamNameSnapshot,
        captainIgn: reg.captainIgn,
        captainFfUid: reg.captainFfUid,
        slotNumber: reg.slotNumber,
        paymentAmount: reg.paymentAmount,
        paymentMethod: reg.paymentMethod,
        paymentUtr: reg.paymentUtr,
        paymentStatus: reg.paymentStatus,
        rejectionReason: reg.rejectionReason,
        roomPublished: t.roomPublished,
        roomEarlyOverride: t.roomEarlyOverride,
        roomOpensNote: t.roomOpensNote,
        canViewRoom: access.allowed,
        roomAccessReason: access.reason,
        unlockAtIso: access.unlockAtIso,
        msRemaining: access.msRemaining,
        roomId: access.allowed ? t.roomId : null,
        roomPassword: access.allowed ? t.roomPassword : null,
        createdAt: reg.createdAt,
      };
    });

    res.json({ matches: result });
  } catch (err) {
    handleDbError(res, 'Fetch my matches failed', err);
  }
});

// ---------------------------------------------------------------------------
// TEAM CAPTAIN ROUTES (+ INVITE CODE JOIN)
// ---------------------------------------------------------------------------

app.get('/api/teams', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const isStaff = req.dbUser!.role === 'admin' || req.dbUser!.role === 'moderator';
    const rows = isStaff
      ? await db
          .select({ team: teams, captainName: users.displayName })
          .from(teams)
          .leftJoin(users, eq(teams.captainUserId, users.id))
          .orderBy(desc(teams.createdAt))
      : await db
          .select({ team: teams, captainName: users.displayName })
          .from(teams)
          .leftJoin(users, eq(teams.captainUserId, users.id))
          .where(eq(teams.captainUserId, req.dbUser!.id))
          .orderBy(desc(teams.createdAt));

    res.json({
      teams: rows.map(({ team, captainName }) => {
        let members = [];
        try {
          members = JSON.parse(team.membersJson);
        } catch {
          members = [];
        }
        return {
          id: team.id,
          name: team.name,
          tag: team.tag,
          captainUserId: team.captainUserId,
          captainName: captainName ?? 'Captain',
          inviteCode: team.inviteCode,
          region: team.region,
          logoColor: team.logoColor,
          members,
          createdAt: team.createdAt,
        };
      }),
    });
  } catch (err) {
    handleDbError(res, 'Fetch teams failed', err);
  }
});

app.post('/api/teams', requireAuth, async (req: AuthRequest, res: Response) => {
  const schema = z.object({
    name: z.string().trim().min(2).max(40),
    tag: z.string().trim().min(2).max(5).regex(/^[A-Za-z0-9]+$/),
    region: z.string().trim().min(2).max(30).default('India'),
    logoColor: z.string().trim().regex(/^#[0-9A-Fa-f]{6}$/).default('#9333EA'),
    members: safeTeamMembersSchema,
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid team data' });
    return;
  }

  try {
    const dup = await db
      .select({ id: teams.id })
      .from(teams)
      .where(sql`lower(${teams.name}) = ${parsed.data.name.toLowerCase()}`)
      .limit(1);
    if (dup.length > 0) {
      res.status(409).json({ error: 'A team with that name already exists.' });
      return;
    }

    const inviteCode = generateShortCode('TM');
    const [inserted] = await db
      .insert(teams)
      .values({
        name: parsed.data.name,
        tag: parsed.data.tag.toUpperCase(),
        captainUserId: req.dbUser!.id,
        inviteCode,
        region: parsed.data.region,
        logoColor: parsed.data.logoColor,
        membersJson: JSON.stringify(parsed.data.members),
      })
      .returning();

    if (req.dbUser!.role === 'participant') {
      await db.update(users).set({ role: 'captain', updatedAt: new Date() }).where(eq(users.id, req.dbUser!.id));
    }
    await logAudit(req.dbUser!.id, 'CREATE_TEAM', 'team', inserted.id, inserted.name);

    res.status(201).json({
      team: { ...inserted, members: parsed.data.members },
      promotedToCaptain: req.dbUser!.role === 'participant',
    });
  } catch (err) {
    handleDbError(res, 'Create team failed', err);
  }
});

app.post('/api/teams/join', requireAuth, async (req: AuthRequest, res: Response) => {
  const schema = z.object({
    inviteCode: z.string().trim().min(4).max(20),
    ign: z.string().trim().min(2).max(32),
    ffUid: z.string().trim().regex(/^\d{6,14}$/, 'FF India UID must be 6-14 digits'),
    role: z.enum(['Rusher', 'Sniper', 'Support', 'Sub']).default('Sub'),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid invite code details' });
    return;
  }

  try {
    const [tm] = await db
      .select()
      .from(teams)
      .where(eq(teams.inviteCode, parsed.data.inviteCode.toUpperCase()))
      .limit(1);
    if (!tm) {
      res.status(404).json({ error: 'No squad found with that invite code.' });
      return;
    }

    let members: Array<{ ign: string; ffUid: string; role: string }> = [];
    try {
      members = JSON.parse(tm.membersJson);
    } catch {
      members = [];
    }
    if (members.length >= 6) {
      res.status(409).json({ error: 'This squad roster is already full (6/6).' });
      return;
    }
    if (members.some((m) => m.ffUid === parsed.data.ffUid)) {
      res.status(409).json({ error: 'This Free Fire India UID is already on the roster.' });
      return;
    }

    members.push({ ign: parsed.data.ign, ffUid: parsed.data.ffUid, role: parsed.data.role });
    await db
      .update(teams)
      .set({ membersJson: JSON.stringify(members), updatedAt: new Date() })
      .where(eq(teams.id, tm.id));

    await createNotification({
      userId: tm.captainUserId,
      title: `New Player Joined ${tm.name}`,
      message: `${parsed.data.ign} (UID ${parsed.data.ffUid}) joined your squad using your invite code.`,
      type: 'info',
    });

    res.json({ ok: true, teamName: tm.name });
  } catch (err) {
    handleDbError(res, 'Join team failed', err);
  }
});

app.patch('/api/teams/:id', requireAuth, async (req: AuthRequest, res: Response) => {
  const teamId = Number(req.params.id);
  if (!Number.isInteger(teamId) || teamId <= 0) {
    res.status(400).json({ error: 'Invalid team ID.' });
    return;
  }
  const schema = z.object({
    name: z.string().trim().min(2).max(40),
    tag: z.string().trim().min(2).max(5).regex(/^[A-Za-z0-9]+$/),
    region: z.string().trim().min(2).max(30).default('India'),
    members: safeTeamMembersSchema,
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid team update' });
    return;
  }
  try {
    const [existing] = await db.select().from(teams).where(eq(teams.id, teamId)).limit(1);
    if (!existing) {
      res.status(404).json({ error: 'Team not found.' });
      return;
    }
    const isStaff = req.dbUser!.role === 'admin' || req.dbUser!.role === 'moderator';
    if (existing.captainUserId !== req.dbUser!.id && !isStaff) {
      res.status(403).json({ error: 'Only the team captain or staff can edit this team.' });
      return;
    }
    const [updated] = await db
      .update(teams)
      .set({
        name: parsed.data.name,
        tag: parsed.data.tag.toUpperCase(),
        region: parsed.data.region,
        membersJson: JSON.stringify(parsed.data.members),
        updatedAt: new Date(),
      })
      .where(eq(teams.id, teamId))
      .returning();
    res.json({ team: { ...updated, members: parsed.data.members } });
  } catch (err) {
    handleDbError(res, 'Update team failed', err);
  }
});

app.delete('/api/teams/:id', requireAuth, async (req: AuthRequest, res: Response) => {
  const teamId = Number(req.params.id);
  if (!Number.isInteger(teamId) || teamId <= 0) {
    res.status(400).json({ error: 'Invalid team ID.' });
    return;
  }
  try {
    const [existing] = await db.select().from(teams).where(eq(teams.id, teamId)).limit(1);
    if (!existing) {
      res.status(404).json({ error: 'Team not found.' });
      return;
    }
    const isStaff = req.dbUser!.role === 'admin' || req.dbUser!.role === 'moderator';
    if (existing.captainUserId !== req.dbUser!.id && !isStaff) {
      res.status(403).json({ error: 'Permission denied.' });
      return;
    }
    await db.delete(teams).where(eq(teams.id, teamId));
    res.json({ ok: true });
  } catch (err) {
    handleDbError(res, 'Delete team failed', err);
  }
});

// ---------------------------------------------------------------------------
// ADMIN & MODERATOR ROUTES
// ---------------------------------------------------------------------------

app.get(
  '/api/admin/overview',
  requireAuth,
  requireRoles('moderator', 'admin'),
  async (_req: AuthRequest, res: Response) => {
    try {
      const [tCount] = await db
        .select({
          total: sql<number>`count(*)::int`,
          live: sql<number>`count(*) filter (where ${tournaments.status} = 'live')::int`,
        })
        .from(tournaments);

      const [rCount] = await db
        .select({
          pending: sql<number>`count(*) filter (where ${registrations.paymentStatus} = 'pending')::int`,
          approved: sql<number>`count(*) filter (where ${registrations.paymentStatus} in ('approved', 'free'))::int`,
          revenue: sql<number>`coalesce(sum(${registrations.paymentAmount}) filter (where ${registrations.paymentStatus} = 'approved'), 0)::int`,
        })
        .from(registrations);

      const [wCount] = await db
        .select({
          pendingDeposits: sql<number>`count(*) filter (where ${walletTransactions.type} = 'deposit' and ${walletTransactions.status} = 'pending')::int`,
          pendingWithdrawals: sql<number>`count(*) filter (where ${walletTransactions.type} = 'withdrawal' and ${walletTransactions.status} = 'pending')::int`,
          payouts: sql<number>`coalesce(sum(${walletTransactions.amount}) filter (where ${walletTransactions.type} = 'prize_payout'), 0)::int`,
        })
        .from(walletTransactions);

      const [tmCount] = await db.select({ total: sql<number>`count(*)::int` }).from(teams);
      const [uCount] = await db.select({ total: sql<number>`count(*)::int` }).from(users);
      const [mCount] = await db.select({ total: sql<number>`count(*)::int` }).from(matchResults);
      const [sCount] = await db
        .select({ open: sql<number>`count(*) filter (where ${supportTickets.status} != 'resolved')::int` })
        .from(supportTickets);

      const recentLogs = await db
        .select({
          log: auditLogs,
          actorName: users.displayName,
        })
        .from(auditLogs)
        .leftJoin(users, eq(auditLogs.actorUserId, users.id))
        .orderBy(desc(auditLogs.createdAt))
        .limit(8);

      res.json({
        overview: {
          totalTournaments: tCount?.total ?? 0,
          liveTournaments: tCount?.live ?? 0,
          pendingPayments: rCount?.pending ?? 0,
          pendingDeposits: wCount?.pendingDeposits ?? 0,
          pendingWithdrawals: wCount?.pendingWithdrawals ?? 0,
          openTickets: sCount?.open ?? 0,
          approvedRegistrations: rCount?.approved ?? 0,
          totalTeams: tmCount?.total ?? 0,
          totalUsers: uCount?.total ?? 0,
          totalMatches: mCount?.total ?? 0,
          totalEntryRevenue: rCount?.revenue ?? 0,
          totalPrizePayouts: wCount?.payouts ?? 0,
        },
        recentActivities: recentLogs.map(({ log, actorName }) => ({
          id: log.id,
          actorName: actorName ?? 'System',
          action: log.action,
          targetType: log.targetType,
          targetId: log.targetId,
          details: log.details,
          createdAt: log.createdAt,
        })),
      });
    } catch (err) {
      handleDbError(res, 'Admin overview failed', err);
    }
  },
);

app.get(
  '/api/admin/wallet-transactions',
  requireAuth,
  requireRoles('moderator', 'admin'),
  async (req: AuthRequest, res: Response) => {
    try {
      const typeFilter = typeof req.query.type === 'string' ? req.query.type : 'all';
      const rows = await db
        .select({
          txn: walletTransactions,
          userName: users.displayName,
          userEmail: users.email,
        })
        .from(walletTransactions)
        .innerJoin(users, eq(walletTransactions.userId, users.id))
        .where(typeFilter !== 'all' ? eq(walletTransactions.type, typeFilter) : undefined)
        .orderBy(
          sql`CASE ${walletTransactions.status} WHEN 'pending' THEN 0 ELSE 1 END`,
          desc(walletTransactions.createdAt),
        );

      res.json({
        transactions: rows.map(({ txn, userName, userEmail }) => ({
          ...txn,
          userName,
          userEmail,
        })),
      });
    } catch (err) {
      handleDbError(res, 'Fetch wallet transactions failed', err);
    }
  },
);

app.patch(
  '/api/admin/wallet-transactions/:id/review',
  requireAuth,
  requireRoles('moderator', 'admin'),
  async (req: AuthRequest, res: Response) => {
    const txnId = Number(req.params.id);
    if (!Number.isInteger(txnId) || txnId <= 0) {
      res.status(400).json({ error: 'Invalid transaction ID.' });
      return;
    }

    const schema = z.object({
      decision: z.enum(['approved', 'rejected']),
      utr: z.string().trim().max(40).optional(),
      rejectionReason: z.string().trim().max(240).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid decision payload.' });
      return;
    }

    try {
      const outcome = await db.transaction(async (tx) => {
        const [txn] = await tx
          .select()
          .from(walletTransactions)
          .where(eq(walletTransactions.id, txnId))
          .limit(1);
        if (!txn) return { error: 'Transaction not found.', status: 404 as const };
        if (txn.status !== 'pending') {
          return { error: 'This transaction has already been processed.', status: 409 as const };
        }

        if (txn.type === 'deposit' && parsed.data.decision === 'approved') {
          await tx
            .update(users)
            .set({
              walletBalance: sql`${users.walletBalance} + ${txn.amount}`,
              updatedAt: new Date(),
            })
            .where(eq(users.id, txn.userId));
        }

        // Refund user's balance if withdrawal request is rejected
        if (txn.type === 'withdrawal' && parsed.data.decision === 'rejected') {
          await tx
            .update(users)
            .set({
              walletBalance: sql`${users.walletBalance} + ${txn.amount}`,
              updatedAt: new Date(),
            })
            .where(eq(users.id, txn.userId));
        }

        const [updated] = await tx
          .update(walletTransactions)
          .set({
            status: parsed.data.decision,
            utr: parsed.data.utr?.trim() || txn.utr,
            rejectionReason:
              parsed.data.decision === 'rejected'
                ? parsed.data.rejectionReason || 'Verification failed.'
                : null,
            reviewedByUserId: req.dbUser!.id,
            reviewedAt: new Date(),
          })
          .where(eq(walletTransactions.id, txnId))
          .returning();

        return { updated };
      });

      if ('error' in outcome) {
        res.status(outcome.status ?? 400).json({ error: outcome.error });
        return;
      }

      const txRow = outcome.updated;
      await createNotification({
        userId: txRow.userId,
        title:
          txRow.type === 'deposit'
            ? `Add Money ${parsed.data.decision === 'approved' ? 'Approved' : 'Rejected'} (₹${txRow.amount})`
            : `Withdrawal ${parsed.data.decision === 'approved' ? 'Sent' : 'Refunded'} (₹${txRow.amount})`,
        message:
          parsed.data.decision === 'approved'
            ? txRow.type === 'deposit'
              ? `₹${txRow.amount} has been credited to your SHADIX ESPORTS wallet.`
              : `₹${txRow.amount} has been transferred to ${txRow.upiId ?? 'your UPI ID'}.`
            : parsed.data.rejectionReason || 'Contact support if you need help with this transaction.',
        type: 'wallet',
        createdByUserId: req.dbUser!.id,
      });

      await logAudit(
        req.dbUser!.id,
        `WALLET_${txRow.type.toUpperCase()}_${parsed.data.decision.toUpperCase()}`,
        'wallet',
        txnId,
        `₹${txRow.amount}`,
      );

      res.json({ transaction: txRow });
    } catch (err) {
      handleDbError(res, 'Wallet review failed', err);
    }
  },
);

app.get(
  '/api/admin/registrations',
  requireAuth,
  requireRoles('moderator', 'admin'),
  async (req: AuthRequest, res: Response) => {
    try {
      const statusFilter = typeof req.query.status === 'string' ? req.query.status : 'all';
      const rows = await db
        .select({
          reg: registrations,
          tTitle: tournaments.title,
          uEmail: users.email,
          uName: users.displayName,
        })
        .from(registrations)
        .innerJoin(tournaments, eq(registrations.tournamentId, tournaments.id))
        .innerJoin(users, eq(registrations.userId, users.id))
        .where(statusFilter !== 'all' ? eq(registrations.paymentStatus, statusFilter) : undefined)
        .orderBy(
          sql`CASE ${registrations.paymentStatus} WHEN 'pending' THEN 0 WHEN 'approved' THEN 1 WHEN 'free' THEN 2 ELSE 3 END`,
          desc(registrations.createdAt),
        );

      res.json({
        registrations: rows.map(({ reg, tTitle, uEmail, uName }) => ({
          id: reg.id,
          tournamentId: reg.tournamentId,
          tournamentTitle: tTitle,
          userId: reg.userId,
          userEmail: uEmail,
          userName: uName,
          teamNameSnapshot: reg.teamNameSnapshot,
          captainIgn: reg.captainIgn,
          captainFfUid: reg.captainFfUid,
          slotNumber: reg.slotNumber,
          paymentAmount: reg.paymentAmount,
          paymentUtr: reg.paymentUtr,
          paymentMethod: reg.paymentMethod,
          paymentNote: reg.paymentNote,
          paymentProofUrl: reg.paymentProofUrl,
          paymentStatus: reg.paymentStatus,
          rejectionReason: reg.rejectionReason,
          createdAt: reg.createdAt,
        })),
      });
    } catch (err) {
      handleDbError(res, 'Fetch registrations failed', err);
    }
  },
);

app.patch(
  '/api/admin/registrations/:id/review',
  requireAuth,
  requireRoles('moderator', 'admin'),
  async (req: AuthRequest, res: Response) => {
    const regId = Number(req.params.id);
    if (!Number.isInteger(regId) || regId <= 0) {
      res.status(400).json({ error: 'Invalid registration ID.' });
      return;
    }

    const schema = z.object({
      decision: z.enum(['approved', 'rejected']),
      slotNumber: z.number().int().positive().max(100).nullable().optional(),
      rejectionReason: z.string().trim().max(240).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid review decision' });
      return;
    }

    try {
      const [found] = await db.select().from(registrations).where(eq(registrations.id, regId)).limit(1);
      if (!found) {
        res.status(404).json({ error: 'Registration not found.' });
        return;
      }
      let slot = parsed.data.slotNumber ?? found.slotNumber;
      if (parsed.data.decision === 'approved' && !slot) {
        const [maxRow] = await db
          .select({ maxSlot: sql<number>`coalesce(max(${registrations.slotNumber}), 0)::int` })
          .from(registrations)
          .where(eq(registrations.tournamentId, found.tournamentId));
        slot = (maxRow?.maxSlot ?? 0) + 1;
      }

      const [updated] = await db
        .update(registrations)
        .set({
          paymentStatus: parsed.data.decision,
          slotNumber: parsed.data.decision === 'approved' ? slot : null,
          rejectionReason:
            parsed.data.decision === 'rejected'
              ? parsed.data.rejectionReason || 'Payment reference could not be verified.'
              : null,
          reviewedByUserId: req.dbUser!.id,
          reviewedAt: new Date(),
        })
        .where(eq(registrations.id, regId))
        .returning();

      await createNotification({
        userId: found.userId,
        title: parsed.data.decision === 'approved' ? `Slot #${slot} Confirmed!` : 'Entry Verification Rejected',
        message:
          parsed.data.decision === 'approved'
            ? `Your entry for ${found.teamNameSnapshot} is approved. Room ID unlocks 15 minutes before match start.`
            : parsed.data.rejectionReason || 'Your submitted UTR could not be verified.',
        type: 'tournament',
        createdByUserId: req.dbUser!.id,
      });

      await logAudit(req.dbUser!.id, `PAYMENT_${parsed.data.decision.toUpperCase()}`, 'registration', regId, `Slot ${slot ?? 'none'}`);
      res.json({ registration: updated });
    } catch (err) {
      handleDbError(res, 'Payment review failed', err);
    }
  },
);

app.post(
  '/api/admin/tournaments',
  requireAuth,
  requireRoles('moderator', 'admin'),
  async (req: AuthRequest, res: Response) => {
    const schema = z.object({
      title: z.string().trim().min(3).max(90),
      mode: z.enum(['Squad', 'Duo', 'Solo', 'Clash Squad', 'Lone Wolf 1v1']).default('Squad'),
      mapName: z.enum(['Bermuda', 'Purgatory', 'Kalahari', 'Alpine', 'NeXTerra']).default('Bermuda'),
      entryFee: z.number().int().min(0).max(50000).default(0),
      prizePool: z.number().int().min(0).max(5000000).default(0),
      maxSlots: z.number().int().min(2).max(1000).default(12),
      startsAt: z.string().min(1),
      status: z.enum(['upcoming', 'live', 'completed', 'cancelled']).default('upcoming'),
      rules: z.string().trim().max(2000).default('Official Free Fire India Esports rules apply.'),
      upiId: z.string().trim().min(3).max(100).default('shadixesports@upi'),
      roomOpensNote: z.string().trim().max(120).default('Unlocks 15 minutes before match start'),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid tournament details' });
      return;
    }

    const startDate = new Date(parsed.data.startsAt);
    if (Number.isNaN(startDate.getTime())) {
      res.status(400).json({ error: 'Invalid start date/time.' });
      return;
    }

    const mapImages: Record<string, string> = {
      Bermuda: '/src/assets/images/map_bermuda_tactical_1798522071126.jpg',
      Purgatory: '/src/assets/images/map_purgatory_tactical_1798522069571.jpg',
      Kalahari: '/src/assets/images/map_kalahari_tactical_1798522070809.jpg',
      Alpine: '/src/assets/images/map_purgatory_tactical_1798522069571.jpg',
      NeXTerra: '/src/assets/images/hero_esports_arena_1798522071006.jpg',
    };

    try {
      const [inserted] = await db
        .insert(tournaments)
        .values({
          title: parsed.data.title,
          slug: `${slugify(parsed.data.title)}-${Date.now().toString(36)}`,
          mode: parsed.data.mode,
          mapName: parsed.data.mapName,
          imageUrl: mapImages[parsed.data.mapName] ?? mapImages.Bermuda,
          entryFee: parsed.data.entryFee,
          prizePool: parsed.data.prizePool,
          maxSlots: parsed.data.maxSlots,
          startsAt: startDate,
          status: parsed.data.status,
          rules: parsed.data.rules,
          upiId: parsed.data.upiId,
          roomOpensNote: parsed.data.roomOpensNote,
          createdByUserId: req.dbUser!.id,
        })
        .returning();

      await createNotification({
        targetRole: 'all',
        title: `New Tournament: ${inserted.title}`,
        message: `${inserted.mode} on ${inserted.mapName} · Prize Pool ₹${inserted.prizePool.toLocaleString('en-IN')}. Register your slot now!`,
        type: 'tournament',
        createdByUserId: req.dbUser!.id,
      });

      await logAudit(req.dbUser!.id, 'CREATE_TOURNAMENT', 'tournament', inserted.id, inserted.title);
      res.status(201).json({ tournament: inserted });
    } catch (err) {
      handleDbError(res, 'Create tournament failed', err);
    }
  },
);

app.patch(
  '/api/admin/tournaments/:id',
  requireAuth,
  requireRoles('moderator', 'admin'),
  async (req: AuthRequest, res: Response) => {
    const tournamentId = Number(req.params.id);
    if (!Number.isInteger(tournamentId) || tournamentId <= 0) {
      res.status(400).json({ error: 'Invalid tournament ID.' });
      return;
    }
    const schema = z.object({
      title: z.string().trim().min(3).max(90).optional(),
      status: z.enum(['upcoming', 'live', 'completed', 'cancelled']).optional(),
      entryFee: z.number().int().min(0).max(50000).optional(),
      prizePool: z.number().int().min(0).max(5000000).optional(),
      maxSlots: z.number().int().min(2).max(1000).optional(),
      startsAt: z.string().optional(),
      upiId: z.string().trim().min(3).max(100).optional(),
      roomId: z.string().trim().max(40).nullable().optional(),
      roomPassword: z.string().trim().max(40).nullable().optional(),
      roomPublished: z.boolean().optional(),
      roomEarlyOverride: z.boolean().optional(),
      roomOpensNote: z.string().trim().max(120).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid update payload' });
      return;
    }

    try {
      const patchValues: Record<string, unknown> = { ...parsed.data, updatedAt: new Date() };
      if (parsed.data.startsAt) {
        const dt = new Date(parsed.data.startsAt);
        if (!Number.isNaN(dt.getTime())) patchValues.startsAt = dt;
        else delete patchValues.startsAt;
      }

      const [updated] = await db
        .update(tournaments)
        .set(patchValues)
        .where(eq(tournaments.id, tournamentId))
        .returning();
      if (!updated) {
        res.status(404).json({ error: 'Tournament not found.' });
        return;
      }

      if (parsed.data.roomPublished === true && updated.roomId) {
        const approvedRegs = await db
          .select({ userId: registrations.userId })
          .from(registrations)
          .where(
            and(
              eq(registrations.tournamentId, tournamentId),
              sql`${registrations.paymentStatus} in ('approved', 'free')`,
            ),
          );
        for (const r of approvedRegs) {
          await createNotification({
            userId: r.userId,
            title: `Room Ready: ${updated.title}`,
            message: 'Room ID & password are scheduled. Open My Matches to view them 15 minutes before start.',
            type: 'room',
            createdByUserId: req.dbUser!.id,
          });
        }
      }

      await logAudit(req.dbUser!.id, 'UPDATE_ROOM_TOURNAMENT', 'tournament', tournamentId, updated.title);
      res.json({ tournament: updated });
    } catch (err) {
      handleDbError(res, 'Update tournament failed', err);
    }
  },
);

app.post(
  '/api/admin/tournaments/:id/winner',
  requireAuth,
  requireRoles('moderator', 'admin'),
  async (req: AuthRequest, res: Response) => {
    const tournamentId = Number(req.params.id);
    if (!Number.isInteger(tournamentId) || tournamentId <= 0) {
      res.status(400).json({ error: 'Invalid tournament ID.' });
      return;
    }

    const schema = z.object({
      winnerTeamName: z.string().trim().min(2).max(60),
      winnerUserId: z.number().int().positive().nullable().optional(),
      payoutAmount: z.number().int().min(0).max(500000).default(0),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid winner details.' });
      return;
    }

    try {
      const [t] = await db.select().from(tournaments).where(eq(tournaments.id, tournamentId)).limit(1);
      if (!t) {
        res.status(404).json({ error: 'Tournament not found.' });
        return;
      }

      await db.transaction(async (tx) => {
        await tx
          .update(tournaments)
          .set({
            winnerTeamName: parsed.data.winnerTeamName,
            winnerUserId: parsed.data.winnerUserId ?? null,
            status: 'completed',
            updatedAt: new Date(),
          })
          .where(eq(tournaments.id, tournamentId));

        if (parsed.data.winnerUserId && parsed.data.payoutAmount > 0) {
          await tx
            .update(users)
            .set({
              walletBalance: sql`${users.walletBalance} + ${parsed.data.payoutAmount}`,
              winningTotal: sql`${users.winningTotal} + ${parsed.data.payoutAmount}`,
              updatedAt: new Date(),
            })
            .where(eq(users.id, parsed.data.winnerUserId));

          await tx.insert(walletTransactions).values({
            userId: parsed.data.winnerUserId,
            type: 'prize_payout',
            amount: parsed.data.payoutAmount,
            status: 'completed',
            note: `Prize payout for winning ${t.title}`,
            reviewedByUserId: req.dbUser!.id,
            reviewedAt: new Date(),
          });
        }
      });

      await createNotification({
        targetRole: 'all',
        title: `Winner Crowned: ${parsed.data.winnerTeamName}`,
        message: `${parsed.data.winnerTeamName} won ${t.title}!${parsed.data.payoutAmount > 0 ? ` Prize ₹${parsed.data.payoutAmount.toLocaleString('en-IN')} credited.` : ''}`,
        type: 'winner',
        createdByUserId: req.dbUser!.id,
      });

      await logAudit(req.dbUser!.id, 'ANNOUNCE_WINNER', 'tournament', tournamentId, `${parsed.data.winnerTeamName} (₹${parsed.data.payoutAmount})`);
      res.json({ ok: true });
    } catch (err) {
      handleDbError(res, 'Winner payout failed', err);
    }
  },
);

app.delete(
  '/api/admin/tournaments/:id',
  requireAuth,
  requireRoles('admin'),
  async (req: AuthRequest, res: Response) => {
    const tournamentId = Number(req.params.id);
    if (!Number.isInteger(tournamentId) || tournamentId <= 0) {
      res.status(400).json({ error: 'Invalid tournament ID.' });
      return;
    }
    try {
      const deleted = await db.delete(tournaments).where(eq(tournaments.id, tournamentId)).returning({ id: tournaments.id });
      if (!deleted.length) {
        res.status(404).json({ error: 'Tournament not found.' });
        return;
      }
      await logAudit(req.dbUser!.id, 'DELETE_TOURNAMENT', 'tournament', tournamentId);
      res.json({ ok: true });
    } catch (err) {
      handleDbError(res, 'Delete tournament failed', err);
    }
  },
);

app.post(
  '/api/admin/tournaments/:id/results',
  requireAuth,
  requireRoles('moderator', 'admin'),
  async (req: AuthRequest, res: Response) => {
    const tournamentId = Number(req.params.id);
    if (!Number.isInteger(tournamentId) || tournamentId <= 0) {
      res.status(400).json({ error: 'Invalid tournament ID.' });
      return;
    }
    const schema = z.object({
      matchNumber: z.number().int().min(1).max(20).default(1),
      teamName: z.string().trim().min(2).max(50),
      teamTag: z.string().trim().min(2).max(5).default('SDX'),
      placement: z.number().int().min(1).max(50),
      kills: z.number().int().min(0).max(50),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid score entry' });
      return;
    }
    try {
      const score = calculateMatchScore(parsed.data.placement, parsed.data.kills);
      const [inserted] = await db
        .insert(matchResults)
        .values({
          tournamentId,
          matchNumber: parsed.data.matchNumber,
          teamName: parsed.data.teamName,
          teamTag: parsed.data.teamTag.toUpperCase(),
          placement: parsed.data.placement,
          kills: parsed.data.kills,
          placementPoints: score.placementPoints,
          killPoints: score.killPoints,
          totalPoints: score.totalPoints,
          isBooyah: score.isBooyah,
          updatedByUserId: req.dbUser!.id,
        })
        .returning();
      await logAudit(req.dbUser!.id, 'ADD_MATCH_RESULT', 'tournament', tournamentId, `M${parsed.data.matchNumber} ${parsed.data.teamName} (${score.totalPoints} pts)`);
      res.status(201).json({ result: inserted });
    } catch (err) {
      handleDbError(res, 'Add match result failed', err);
    }
  },
);

app.delete(
  '/api/admin/results/:id',
  requireAuth,
  requireRoles('moderator', 'admin'),
  async (req: AuthRequest, res: Response) => {
    const resultId = Number(req.params.id);
    if (!Number.isInteger(resultId) || resultId <= 0) {
      res.status(400).json({ error: 'Invalid result ID.' });
      return;
    }
    try {
      await db.delete(matchResults).where(eq(matchResults.id, resultId));
      res.json({ ok: true });
    } catch (err) {
      handleDbError(res, 'Delete match result failed', err);
    }
  },
);

app.post(
  '/api/admin/notifications',
  requireAuth,
  requireRoles('moderator', 'admin'),
  async (req: AuthRequest, res: Response) => {
    const schema = z.object({
      title: z.string().trim().min(3).max(90),
      message: z.string().trim().min(5).max(500),
      targetRole: z.enum(['all', 'captain', 'participant', 'moderator', 'user']).default('all'),
      userId: z.number().int().positive().nullable().optional(),
      type: z.enum(['info', 'room', 'wallet', 'tournament', 'winner']).default('info'),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid notification' });
      return;
    }

    try {
      await createNotification({
        userId: parsed.data.targetRole === 'user' ? parsed.data.userId ?? null : null,
        targetRole: parsed.data.targetRole,
        title: parsed.data.title,
        message: parsed.data.message,
        type: parsed.data.type,
        createdByUserId: req.dbUser!.id,
      });
      await logAudit(req.dbUser!.id, 'SEND_NOTIFICATION', 'notification', parsed.data.targetRole, parsed.data.title);
      res.status(201).json({ ok: true });
    } catch (err) {
      handleDbError(res, 'Send notification failed', err);
    }
  },
);

app.get(
  '/api/admin/support',
  requireAuth,
  requireRoles('moderator', 'admin'),
  async (_req: AuthRequest, res: Response) => {
    try {
      const rows = await db
        .select({
          ticket: supportTickets,
          userName: users.displayName,
          userEmail: users.email,
        })
        .from(supportTickets)
        .innerJoin(users, eq(supportTickets.userId, users.id))
        .orderBy(
          sql`CASE ${supportTickets.status} WHEN 'open' THEN 0 WHEN 'in_progress' THEN 1 ELSE 2 END`,
          desc(supportTickets.createdAt),
        );
      res.json({
        tickets: rows.map(({ ticket, userName, userEmail }) => ({
          ...ticket,
          userName,
          userEmail,
        })),
      });
    } catch (err) {
      handleDbError(res, 'Fetch support tickets failed', err);
    }
  },
);

app.patch(
  '/api/admin/support/:id',
  requireAuth,
  requireRoles('moderator', 'admin'),
  async (req: AuthRequest, res: Response) => {
    const ticketId = Number(req.params.id);
    if (!Number.isInteger(ticketId) || ticketId <= 0) {
      res.status(400).json({ error: 'Invalid ticket ID.' });
      return;
    }
    const schema = z.object({
      status: z.enum(['open', 'in_progress', 'resolved']),
      adminReply: z.string().trim().min(2).max(1000),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Provide a reply message.' });
      return;
    }
    try {
      const [updated] = await db
        .update(supportTickets)
        .set({
          status: parsed.data.status,
          adminReply: parsed.data.adminReply,
          repliedByUserId: req.dbUser!.id,
          repliedAt: new Date(),
          updatedAt: new Date(),
        })
        .where(eq(supportTickets.id, ticketId))
        .returning();
      if (!updated) {
        res.status(404).json({ error: 'Ticket not found.' });
        return;
      }

      await createNotification({
        userId: updated.userId,
        title: `Support Reply: ${updated.subject}`,
        message: parsed.data.adminReply,
        type: 'info',
        createdByUserId: req.dbUser!.id,
      });

      await logAudit(req.dbUser!.id, 'REPLY_SUPPORT', 'ticket', ticketId, parsed.data.status);
      res.json({ ticket: updated });
    } catch (err) {
      handleDbError(res, 'Reply support failed', err);
    }
  },
);

app.get(
  '/api/admin/users',
  requireAuth,
  requireRoles('moderator', 'admin'),
  async (_req: AuthRequest, res: Response) => {
    try {
      const rows = await db.select().from(users).orderBy(desc(users.createdAt));
      res.json({ users: rows.map(sanitizeUser) });
    } catch (err) {
      handleDbError(res, 'Fetch users failed', err);
    }
  },
);

app.patch(
  '/api/admin/users/:id/role',
  requireAuth,
  requireRoles('admin'),
  async (req: AuthRequest, res: Response) => {
    const userId = Number(req.params.id);
    if (!Number.isInteger(userId) || userId <= 0) {
      res.status(400).json({ error: 'Invalid user ID.' });
      return;
    }
    const schema = z.object({
      role: z.enum(['participant', 'captain', 'moderator', 'admin']).optional(),
      isActive: z.boolean().optional(),
      walletDelta: z.number().int().min(-50000).max(50000).optional(),
      walletNote: z.string().trim().max(150).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid user update.' });
      return;
    }
    try {
      if (userId === req.dbUser!.id && parsed.data.isActive === false) {
        res.status(400).json({ error: 'You cannot deactivate your own admin account.' });
        return;
      }

      const [updated] = await db
        .update(users)
        .set({
          ...(parsed.data.role ? { role: parsed.data.role } : {}),
          ...(typeof parsed.data.isActive === 'boolean' ? { isActive: parsed.data.isActive } : {}),
          ...(parsed.data.walletDelta
            ? { walletBalance: sql`GREATEST(0, ${users.walletBalance} + ${parsed.data.walletDelta})` }
            : {}),
          updatedAt: new Date(),
        })
        .where(eq(users.id, userId))
        .returning();

      if (!updated) {
        res.status(404).json({ error: 'User not found.' });
        return;
      }

      if (parsed.data.walletDelta) {
        await db.insert(walletTransactions).values({
          userId,
          type: parsed.data.walletDelta > 0 ? 'deposit' : 'refund',
          amount: Math.abs(parsed.data.walletDelta),
          status: 'completed',
          note: parsed.data.walletNote || 'Manual Admin Wallet Adjustment',
          reviewedByUserId: req.dbUser!.id,
          reviewedAt: new Date(),
        });
      }

      await logAudit(req.dbUser!.id, 'UPDATE_USER', 'user', userId, JSON.stringify(parsed.data));
      res.json({ user: sanitizeUser(updated) });
    } catch (err) {
      handleDbError(res, 'Update user failed', err);
    }
  },
);

app.get(
  '/api/admin/audit-logs',
  requireAuth,
  requireRoles('moderator', 'admin'),
  async (_req: AuthRequest, res: Response) => {
    try {
      const rows = await db
        .select({ log: auditLogs, actorName: users.displayName })
        .from(auditLogs)
        .leftJoin(users, eq(auditLogs.actorUserId, users.id))
        .orderBy(desc(auditLogs.createdAt))
        .limit(100);
      res.json({
        logs: rows.map(({ log, actorName }) => ({
          id: log.id,
          actorName: actorName ?? 'System',
          action: log.action,
          targetType: log.targetType,
          targetId: log.targetId,
          details: log.details,
          createdAt: log.createdAt,
        })),
      });
    } catch (err) {
      handleDbError(res, 'Fetch audit logs failed', err);
    }
  },
);

app.get(
  '/api/admin/config',
  requireAuth,
  requireRoles('admin'),
  async (_req: AuthRequest, res: Response) => {
    try {
      res.json({ config: await getConfigMap() });
    } catch (err) {
      handleDbError(res, 'Fetch config failed', err);
    }
  },
);

app.put(
  '/api/admin/config',
  requireAuth,
  requireRoles('admin'),
  async (req: AuthRequest, res: Response) => {
    const schema = z.record(z.string().max(60), z.string().max(500));
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid config values.' });
      return;
    }
    try {
      const allowedKeys = [
        'default_upi_id',
        'min_deposit',
        'min_withdrawal',
        'referral_bonus',
        'support_whatsapp',
        'room_release_minutes',
      ];
      for (const key of allowedKeys) {
        if (typeof parsed.data[key] === 'string') {
          await db
            .insert(appConfig)
            .values({ key, value: parsed.data[key].trim(), updatedAt: new Date() })
            .onConflictDoUpdate({
              target: appConfig.key,
              set: { value: parsed.data[key].trim(), updatedAt: new Date() },
            });
        }
      }
      await logAudit(req.dbUser!.id, 'UPDATE_SETTINGS', 'config', 'global');
      res.json({ config: await getConfigMap() });
    } catch (err) {
      handleDbError(res, 'Save config failed', err);
    }
  },
);

// ---------------------------------------------------------------------------
// VITE DEV MIDDLEWARE / PRODUCTION STATIC
// ---------------------------------------------------------------------------

async function start() {
  const port = Number(process.env['PORT']) || 3000;
  const isProd = process.env['NODE_ENV'] === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`SHADIX ESPORTS server listening on http://0.0.0.0:${port}`);
  });
}

start().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
