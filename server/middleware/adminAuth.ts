import type { NextFunction, Request, Response } from 'express';
import { hasPermission, type AdminPermission } from '../auth/rbac.ts';
import {
  clearSessionCookie,
  constantTimeTokenMatch,
  parseCookieHeader,
  SESSION_COOKIE_NAME,
} from '../auth/session.ts';
import { isDatabaseConfigured } from '../db/client.ts';
import {
  findActiveSession,
  type SafeAdminUser,
} from '../db/repositories/adminRepository.ts';

import {
  checkPersistentRateLimit,
  recordRateLimitFailure,
  resetPersistentRateLimit,
} from '../services/rateLimiter.ts';

export interface AuthenticatedAdminRequest extends Request {
  adminUser?: SafeAdminUser;
  adminSession?: {
    id: string;
    csrfTokenHash: string;
  };
}

const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const MAX_LOGIN_FAILURES = 5;
const LOCKOUT_MS = 15 * 60 * 1000;

export function noStoreCacheMiddleware(
  _req: Request,
  res: Response,
  next: NextFunction
): void {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
  next();
}

export function getClientIp(req: Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.length > 0) {
    return forwarded.split(',')[0]?.trim().slice(0, 80) ?? 'unknown';
  }
  return (req.ip ?? 'unknown').slice(0, 80);
}

export async function checkLoginRateLimit(key: string): Promise<{
  allowed: boolean;
  retryAfterSeconds?: number;
}> {
  return checkPersistentRateLimit('admin_login', key);
}

export async function recordLoginFailure(key: string): Promise<void> {
  await recordRateLimitFailure({
    scope: 'admin_login',
    key,
    maxAttemptsBeforeLock: MAX_LOGIN_FAILURES,
    windowMs: LOGIN_WINDOW_MS,
    lockoutMs: LOCKOUT_MS,
  });
}

export async function clearLoginFailures(key: string): Promise<void> {
  await resetPersistentRateLimit('admin_login', key);
}

export function requireDatabaseReady(
  _req: Request,
  res: Response,
  next: NextFunction
): void {
  if (!isDatabaseConfigured()) {
    res.status(503).json({
      error:
        'Persistent PostgreSQL database is not activated yet (DATABASE_URL is unset).',
      code: 'DATABASE_NOT_CONFIGURED',
    });
    return;
  }
  next();
}

export async function requireAdminSession(
  req: AuthenticatedAdminRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const cookies = parseCookieHeader(req.headers.cookie);
    const rawSessionToken = cookies[SESSION_COOKIE_NAME];

    if (!rawSessionToken) {
      res.status(401).json({
        error: 'Authentication required.',
        code: 'UNAUTHENTICATED',
      });
      return;
    }

    const active = await findActiveSession(rawSessionToken);
    if (!active) {
      clearSessionCookie(req, res);
      res.status(401).json({
        error: 'Session is invalid or has expired.',
        code: 'SESSION_INVALID',
      });
      return;
    }

    req.adminUser = active.user;
    req.adminSession = {
      id: active.session.id,
      csrfTokenHash: active.session.csrfTokenHash,
    };

    next();
  } catch (err) {
    next(err);
  }
}

export function requireCsrf(
  req: AuthenticatedAdminRequest,
  res: Response,
  next: NextFunction
): void {
  if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') {
    next();
    return;
  }

  const origin = req.headers.origin;
  const host = req.headers['x-forwarded-host'] ?? req.headers.host;
  if (origin && host) {
    try {
      const originHost = new URL(origin).host;
      const expectedHost = Array.isArray(host) ? host[0] : host;
      if (originHost !== expectedHost) {
        res.status(403).json({
          error: 'Cross-origin request rejected.',
          code: 'CSRF_ORIGIN_MISMATCH',
        });
        return;
      }
    } catch {
      res.status(403).json({
        error: 'Invalid request origin.',
        code: 'CSRF_ORIGIN_INVALID',
      });
      return;
    }
  }

  const csrfHeader = req.headers['x-csrf-token'];
  if (
    typeof csrfHeader !== 'string' ||
    !req.adminSession ||
    !constantTimeTokenMatch(csrfHeader, req.adminSession.csrfTokenHash)
  ) {
    res.status(403).json({
      error: 'CSRF token missing or invalid.',
      code: 'CSRF_VALIDATION_FAILED',
    });
    return;
  }

  next();
}

export function requirePermission(permission: AdminPermission) {
  return (
    req: AuthenticatedAdminRequest,
    res: Response,
    next: NextFunction
  ): void => {
    if (!req.adminUser) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    if (!hasPermission(req.adminUser.role, permission)) {
      res.status(403).json({
        error: `Insufficient permissions (${permission} required).`,
        code: 'FORBIDDEN',
      });
      return;
    }

    next();
  };
}
