import type { Request, Response, NextFunction } from 'express';
import { adminAuth } from '../lib/firebase-admin.ts';
import { getUserBySessionToken, upsertFirebaseUser } from '../lib/auth-crypto.ts';
import type { users } from '../db/schema.ts';

export type DbUser = typeof users.$inferSelect;

export interface AuthRequest extends Request {
  dbUser?: DbUser;
  authToken?: string;
}

export async function resolveAuthUser(req: AuthRequest): Promise<DbUser | null> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) return null;

  req.authToken = token;

  // 1. Check PostgreSQL hashed session token first (email/password logins)
  if (/^[a-f0-9]{64}$/i.test(token)) {
    try {
      const user = await getUserBySessionToken(token);
      if (user) {
        return user;
      }
    } catch (error) {
      console.error('Session lookup failed:', error);
    }
    return null;
  }

  // 2. Otherwise verify Firebase ID token (Google Sign-In)
  try {
    const decoded = await adminAuth.verifyIdToken(token);
    if (!decoded.email) return null;
    const synced = await upsertFirebaseUser({
      uid: decoded.uid,
      email: decoded.email,
      displayName: decoded.name || decoded.email.split('@')[0],
    });
    if (!synced || !synced.isActive) return null;
    return synced;
  } catch (error) {
    console.error('Firebase token verification failed:', error);
    return null;
  }
}

export const optionalAuth = async (
  req: AuthRequest,
  _res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const user = await resolveAuthUser(req);
    if (user) req.dbUser = user;
  } catch (err) {
    console.error('Optional auth resolution error:', err);
  }
  next();
};

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const user = await resolveAuthUser(req);
    if (!user) {
      res.status(401).json({ error: 'Please sign in to continue.' });
      return;
    }
    req.dbUser = user;
    next();
  } catch (err) {
    console.error('Authentication middleware error:', err);
    res.status(500).json({ error: 'Authentication service unavailable.' });
  }
};

export const requireRoles = (...allowed: string[]) => {
  return (req: AuthRequest, res: Response, next: NextFunction): void => {
    if (!req.dbUser) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!allowed.includes(req.dbUser.role)) {
      res.status(403).json({ error: 'You do not have permission to perform this action.' });
      return;
    }
    next();
  };
};
