import crypto from 'crypto';
import type { Request, Response } from 'express';

export const SESSION_COOKIE_NAME = 'sf_admin_session';
export const SESSION_TTL_MS = 8 * 60 * 60 * 1000; // 8 hours

export function hashToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

export function generateSessionTokens(): {
  rawSessionToken: string;
  sessionTokenHash: string;
  rawCsrfToken: string;
  csrfTokenHash: string;
  expiresAt: Date;
} {
  const rawSessionToken = crypto.randomBytes(32).toString('hex');
  const rawCsrfToken = crypto.randomBytes(32).toString('hex');
  return {
    rawSessionToken,
    sessionTokenHash: hashToken(rawSessionToken),
    rawCsrfToken,
    csrfTokenHash: hashToken(rawCsrfToken),
    expiresAt: new Date(Date.now() + SESSION_TTL_MS),
  };
}

export function constantTimeTokenMatch(rawCandidate: string, expectedHash: string): boolean {
  try {
    const candidateHash = Buffer.from(hashToken(rawCandidate), 'hex');
    const expectedBuf = Buffer.from(expectedHash, 'hex');
    if (candidateHash.length !== expectedBuf.length) {
      return false;
    }
    return crypto.timingSafeEqual(candidateHash, expectedBuf);
  } catch {
    return false;
  }
}

export function parseCookieHeader(cookieHeader: string | undefined): Record<string, string> {
  if (!cookieHeader) return {};
  const result: Record<string, string> = {};
  for (const part of cookieHeader.split(';')) {
    const eqIndex = part.indexOf('=');
    if (eqIndex <= 0) continue;
    const key = part.slice(0, eqIndex).trim();
    const val = part.slice(eqIndex + 1).trim();
    if (key) {
      result[key] = decodeURIComponent(val);
    }
  }
  return result;
}

function isHttpsRequest(req: Request): boolean {
  if (req.secure) return true;
  const forwarded = req.headers['x-forwarded-proto'];
  if (typeof forwarded === 'string') {
    return forwarded.split(',')[0]?.trim().toLowerCase() === 'https';
  }
  return false;
}

export function setSessionCookie(req: Request, res: Response, rawToken: string): void {
  const maxAgeSeconds = Math.floor(SESSION_TTL_MS / 1000);
  const https = isHttpsRequest(req);
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(rawToken)}`,
    'Path=/',
    'HttpOnly',
    `Max-Age=${maxAgeSeconds}`,
  ];

  if (https) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }

  res.append('Set-Cookie', parts.join('; '));
}

export function clearSessionCookie(req: Request, res: Response): void {
  const https = isHttpsRequest(req);
  const parts = [
    `${SESSION_COOKIE_NAME}=`,
    'Path=/',
    'HttpOnly',
    'Max-Age=0',
    'Expires=Thu, 01 Jan 1970 00:00:00 GMT',
  ];

  if (https) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }

  res.append('Set-Cookie', parts.join('; '));
}
