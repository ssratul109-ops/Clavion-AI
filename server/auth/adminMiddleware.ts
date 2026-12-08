import type { NextFunction, Request, Response } from 'express';
import {
  extractBearerToken,
  verifyFirebaseIdToken,
  type VerifiedFirebaseUser,
} from './firebaseJwt.ts';
import {
  bootstrapOwnerIfEligible,
  isActiveSuperAdmin,
  recordOperationalEvent,
} from '../store/biStore.ts';

export interface AuthenticatedAdminRequest extends Request {
  authUser?: VerifiedFirebaseUser;
  authToken?: string;
  adminBootstrapped?: boolean;
}

export function getClientIp(req: Request): string {
  return req.ip || req.socket.remoteAddress || 'unknown';
}

export async function resolveOptionalUser(req: Request): Promise<{
  user: VerifiedFirebaseUser | null;
  token: string | null;
  error?: string;
}> {
  const token = extractBearerToken(req.headers.authorization);
  if (!token) {
    return { user: null, token: null };
  }
  try {
    const user = await verifyFirebaseIdToken(token);
    return { user, token };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Invalid Firebase authentication token.';
    recordOperationalEvent({
      category: 'auth_failure',
      severity: 'warning',
      ipAddress: getClientIp(req),
      endpoint: req.path,
      message: `Rejected invalid bearer token: ${message}`,
    });
    return { user: null, token: null, error: message };
  }
}

export async function requireAuthenticatedUser(
  req: AuthenticatedAdminRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  const token = extractBearerToken(req.headers.authorization);
  if (!token) {
    recordOperationalEvent({
      category: 'auth_failure',
      severity: 'info',
      ipAddress: getClientIp(req),
      endpoint: req.originalUrl,
      message: 'Unauthenticated request blocked on protected user route.',
    });
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }

  try {
    const user = await verifyFirebaseIdToken(token);
    req.authUser = user;
    req.authToken = token;
    next();
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Authentication verification failed.';
    recordOperationalEvent({
      category: 'auth_failure',
      severity: 'warning',
      ipAddress: getClientIp(req),
      endpoint: req.originalUrl,
      message: `Invalid token on protected route: ${message}`,
    });
    res.status(401).json({ error: message });
  }
}

export async function requireSuperAdmin(
  req: AuthenticatedAdminRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  const ip = getClientIp(req);
  const token = extractBearerToken(req.headers.authorization);
  if (!token) {
    recordOperationalEvent({
      category: 'unauthorized_admin',
      severity: 'warning',
      ipAddress: ip,
      endpoint: req.originalUrl,
      message: 'Unauthenticated attempt to access Super Admin API.',
    });
    res.status(401).json({ error: 'Super Admin authentication required.' });
    return;
  }

  let user: VerifiedFirebaseUser;
  try {
    user = await verifyFirebaseIdToken(token);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Invalid Firebase ID token.';
    recordOperationalEvent({
      category: 'auth_failure',
      severity: 'critical',
      ipAddress: ip,
      endpoint: req.originalUrl,
      message: `Forged or expired token rejected on Super Admin API: ${message}`,
    });
    res.status(401).json({ error: message });
    return;
  }

  if (!user.emailVerified) {
    recordOperationalEvent({
      category: 'unauthorized_admin',
      severity: 'critical',
      userId: user.uid,
      ipAddress: ip,
      endpoint: req.originalUrl,
      message: `Unverified email account (${user.email || user.uid}) blocked from Super Admin API.`,
    });
    res.status(403).json({ error: 'Verified email address required for administrator access.' });
    return;
  }

  const bootstrap = bootstrapOwnerIfEligible(user);
  const authorized = bootstrap.isSuperAdmin || isActiveSuperAdmin(user.uid);
  if (!authorized) {
    recordOperationalEvent({
      category: 'unauthorized_admin',
      severity: 'critical',
      userId: user.uid,
      ipAddress: ip,
      endpoint: req.originalUrl,
      message: `Unauthorized Super Admin access attempt by ${user.email || user.uid}.`,
    });
    res.status(403).json({ error: 'Super Admin privileges required.' });
    return;
  }

  req.authUser = user;
  req.authToken = token;
  req.adminBootstrapped = bootstrap.bootstrappedNow;
  next();
}

export function validateSensitiveConfirmation(
  req: Request,
  res: Response,
  minReasonLength = 4,
): { ok: true; reason: string } | { ok: false } {
  const body = (req.body || {}) as { confirm?: unknown; reason?: unknown };
  if (body.confirm !== true) {
    res.status(400).json({ error: 'Explicit sensitive action confirmation (confirm: true) is required.' });
    return { ok: false };
  }
  const reason = typeof body.reason === 'string' ? body.reason.trim() : '';
  if (reason.length < minReasonLength) {
    res.status(400).json({
      error: `A documented audit reason (at least ${minReasonLength} characters) is required.`,
    });
    return { ok: false };
  }
  return { ok: true, reason: reason.slice(0, 500) };
}
