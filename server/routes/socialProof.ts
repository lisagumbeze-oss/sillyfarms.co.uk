import { Router } from 'express';
import { z } from 'zod';
import { getServerEnv } from '../config/env.ts';
import { getClientIp } from '../middleware/adminAuth.ts';
import { checkPersistentRateLimit, recordRateLimitFailure } from '../services/rateLimiter.ts';
import {
  getSocialProofFeed,
  recordSocialProofEvent,
} from '../services/socialProofService.ts';

export const socialProofRouter = Router();

const eventSchema = z.object({
  event: z.enum(['view', 'click', 'dismiss']),
});

function isAllowedOrigin(originHeader: string | undefined): boolean {
  if (!originHeader) return true;
  try {
    const parsed = new URL(originHeader);
    const env = getServerEnv();
    const configured = new URL(env.appUrl);
    if (parsed.origin === configured.origin) return true;
    if (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1') return true;
    if (parsed.hostname.endsWith('.vercel.app')) return true;
    return false;
  } catch {
    return false;
  }
}

socialProofRouter.get('/social-proof', async (req, res, next) => {
  try {
    const origin = req.header('origin');
    if (!isAllowedOrigin(origin)) {
      res.status(403).json({ error: 'Cross-origin social proof requests are not permitted.' });
      return;
    }

    if (origin) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
    }

    const ip = getClientIp(req) ?? 'unknown';
    const rate = await checkPersistentRateLimit('social_proof_feed', ip);
    if (!rate.allowed) {
      res.status(429).json({ error: 'Rate limit exceeded.' });
      return;
    }

    await recordRateLimitFailure({
      scope: 'social_proof_feed',
      key: ip,
      maxAttemptsBeforeLock: 60,
      windowMs: 60_000,
      lockoutMs: 60_000,
    });

    const payload = await getSocialProofFeed();
    res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=3600');
    res.json(payload);
  } catch (err) {
    next(err);
  }
});

socialProofRouter.post('/social-proof/events', (req, res) => {
  const origin = req.header('origin');
  if (!isAllowedOrigin(origin)) {
    res.status(403).json({ error: 'Cross-origin requests are not permitted.' });
    return;
  }
  const parsed = eventSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid event payload.' });
    return;
  }
  recordSocialProofEvent(parsed.data.event);
  res.status(204).end();
});
