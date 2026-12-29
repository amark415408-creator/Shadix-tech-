import crypto from 'node:crypto';
import { eq, and, gt, isNull, sql } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { users, sessions, passwordResetTokens } from '../db/schema.ts';

const SCRYPT_KEYLEN = 64;
const SESSION_DAYS = 7;
const RESET_TTL_MINUTES = 15;

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, SCRYPT_KEYLEN).toString('hex');
  return `scrypt:${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string | null): boolean {
  if (!storedHash || !storedHash.startsWith('scrypt:')) return false;
  const parts = storedHash.split(':');
  if (parts.length !== 3) return false;
  const [, salt, originalHex] = parts;
  if (!salt || !originalHex) return false;
  const derived = crypto.scryptSync(password, salt, SCRYPT_KEYLEN);
  const original = Buffer.from(originalHex, 'hex');
  if (derived.length !== original.length) return false;
  return crypto.timingSafeEqual(derived, original);
}

export function hashToken(raw: string): string {
  return crypto.createHash('sha256').update(raw).digest('hex');
}

export function sanitizeUser(user: typeof users.$inferSelect) {
  return {
    id: user.id,
    uid: user.uid,
    email: user.email,
    displayName: user.displayName,
    ign: user.ign ?? '',
    ffUid: user.ffUid ?? '',
    phone: user.phone ?? '',
    role: user.role,
    authProvider: user.authProvider,
    walletBalance: user.walletBalance ?? 0,
    winningTotal: user.winningTotal ?? 0,
    referralCode: user.referralCode ?? null,
    referredBy: user.referredBy ?? null,
    isActive: user.isActive,
    createdAt: user.createdAt,
  };
}

export function generateShortCode(prefix: string): string {
  return `${prefix}${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
}

export async function createSessionForUser(userId: number): Promise<{ token: string; expiresAt: Date }> {
  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000);
  await db.insert(sessions).values({
    userId,
    tokenHash,
    expiresAt,
  });
  return { token: rawToken, expiresAt };
}

export async function getUserBySessionToken(rawToken: string) {
  const tokenHash = hashToken(rawToken);
  const rows = await db
    .select({ user: users, session: sessions })
    .from(sessions)
    .innerJoin(users, eq(sessions.userId, users.id))
    .where(and(eq(sessions.tokenHash, tokenHash), gt(sessions.expiresAt, new Date())))
    .limit(1);
  if (!rows.length) return null;
  if (!rows[0].user.isActive) return null;
  return rows[0].user;
}

export async function deleteSessionToken(rawToken: string): Promise<void> {
  const tokenHash = hashToken(rawToken);
  await db.delete(sessions).where(eq(sessions.tokenHash, tokenHash));
}

export async function hasAnyAdminAccount(): Promise<boolean> {
  const existing = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.role, 'admin'))
    .limit(1);
  return existing.length > 0;
}

export async function upsertFirebaseUser(params: {
  uid: string;
  email: string;
  displayName?: string;
}) {
  const normalizedEmail = params.email.trim().toLowerCase();
  const configuredAdminEmail = (process.env['ADMIN_EMAIL'] || 'amark415408@gmail.com')
    .trim()
    .toLowerCase();
  const shouldGrantAdmin = normalizedEmail === configuredAdminEmail;

  const existing = await db
    .select()
    .from(users)
    .where(eq(users.uid, params.uid))
    .limit(1);

  if (existing.length > 0) {
    const updated = await db
      .update(users)
      .set({
        email: normalizedEmail,
        updatedAt: new Date(),
        ...(shouldGrantAdmin && existing[0].role !== 'admin' ? { role: 'admin' } : {}),
      })
      .where(eq(users.id, existing[0].id))
      .returning();
    return updated[0];
  }

  // If an account with the same email already exists via password signup, link uid safely
  const byEmail = await db
    .select()
    .from(users)
    .where(eq(users.email, normalizedEmail))
    .limit(1);

  if (byEmail.length > 0) {
    const updated = await db
      .update(users)
      .set({
        uid: params.uid,
        authProvider: 'google',
        updatedAt: new Date(),
        ...(shouldGrantAdmin ? { role: 'admin' } : {}),
      })
      .where(eq(users.id, byEmail[0].id))
      .returning();
    return updated[0];
  }

  const inserted = await db
    .insert(users)
    .values({
      uid: params.uid,
      email: normalizedEmail,
      displayName: params.displayName?.trim() || normalizedEmail.split('@')[0] || 'Player',
      role: shouldGrantAdmin ? 'admin' : 'participant',
      authProvider: 'google',
      isActive: true,
    })
    .onConflictDoUpdate({
      target: users.uid,
      set: { email: normalizedEmail, updatedAt: new Date() },
    })
    .returning();

  return inserted[0];
}

export async function createPasswordResetCode(userId: number): Promise<{ code: string; expiresAt: Date }> {
  const code = String(crypto.randomInt(100000, 999999));
  const codeHash = hashToken(`${userId}:${code}`);
  const expiresAt = new Date(Date.now() + RESET_TTL_MINUTES * 60 * 1000);
  await db.insert(passwordResetTokens).values({
    userId,
    codeHash,
    expiresAt,
    attempts: 0,
  });
  return { code, expiresAt };
}

export async function verifyAndConsumeResetCode(
  userId: number,
  code: string,
): Promise<boolean> {
  const activeTokens = await db
    .select()
    .from(passwordResetTokens)
    .where(
      and(
        eq(passwordResetTokens.userId, userId),
        isNull(passwordResetTokens.usedAt),
        gt(passwordResetTokens.expiresAt, new Date()),
      ),
    )
    .orderBy(sql`${passwordResetTokens.createdAt} DESC`)
    .limit(1);

  if (!activeTokens.length) return false;
  const tokenRow = activeTokens[0];
  if (tokenRow.attempts >= 5) return false;

  const expectedHash = hashToken(`${userId}:${code.trim()}`);
  const actualBuf = Buffer.from(tokenRow.codeHash, 'hex');
  const expectedBuf = Buffer.from(expectedHash, 'hex');
  const matches = actualBuf.length === expectedBuf.length && crypto.timingSafeEqual(actualBuf, expectedBuf);

  if (!matches) {
    await db
      .update(passwordResetTokens)
      .set({ attempts: tokenRow.attempts + 1 })
      .where(eq(passwordResetTokens.id, tokenRow.id));
    return false;
  }

  await db
    .update(passwordResetTokens)
    .set({ usedAt: new Date() })
    .where(eq(passwordResetTokens.id, tokenRow.id));

  return true;
}
