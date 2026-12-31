import { Router } from 'express';
import { getClientIp } from '../middleware/adminAuth.ts';
import { sanitizePlainText } from '../middleware/security.ts';
import {
  buildContactRedirect,
  recordAggregateContactClick,
  type ContactChannel,
  type ContactRedirectQuery,
} from '../services/contactChannelsService.ts';
import { consumeRequestRateLimit } from '../services/rateLimiter.ts';

export const contactChannelsRouter = Router();

const REDIRECT_WINDOW_MS = 10 * 60 * 1000;
const REDIRECT_MAX_REQUESTS = 60;

async function handleContactRedirect(
  channel: ContactChannel,
  req: import('express').Request,
  res: import('express').Response
): Promise<void> {
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  res.setHeader('Referrer-Policy', 'no-referrer');

  const clientIp = getClientIp(req) ?? 'unknown';
  const rate = await consumeRequestRateLimit({
    scope: 'contact_redirect',
    key: clientIp,
    maxRequests: REDIRECT_MAX_REQUESTS,
    windowMs: REDIRECT_WINDOW_MS,
  });

  if (!rate.allowed) {
    res.setHeader('Retry-After', String(rate.retryAfterSeconds ?? 60));
    res.status(429).type('text/plain').send('Too many requests. Please try again shortly.');
    return;
  }

  const q = req.query as Record<string, unknown>;
  const query: ContactRedirectQuery = {
    p: typeof q.p === 'string' ? q.p : undefined,
    v: typeof q.v === 'string' ? q.v : undefined,
    q: typeof q.q === 'string' ? q.q : undefined,
    ctx: typeof q.ctx === 'string' ? q.ctx : undefined,
    items: typeof q.items === 'string' ? q.items : undefined,
    inv: typeof q.inv === 'string' ? q.inv : undefined,
    cat: typeof q.cat === 'string' ? q.cat : undefined,
    ot: typeof q.ot === 'string' ? q.ot : undefined,
    path: typeof q.path === 'string' ? q.path : undefined,
    pt: typeof q.pt === 'string' ? q.pt : undefined,
    loc: typeof q.loc === 'string' ? q.loc : undefined,
  };

  const result = await buildContactRedirect(channel, query);
  if (!result.ok || !result.redirectUrl) {
    res.redirect(302, '/contact');
    return;
  }

  res.redirect(302, result.redirectUrl);
}

contactChannelsRouter.get('/contact/whatsapp', (req, res, next) => {
  handleContactRedirect('whatsapp', req, res).catch(next);
});

contactChannelsRouter.get('/contact/telegram', (req, res, next) => {
  handleContactRedirect('telegram', req, res).catch(next);
});

contactChannelsRouter.post('/api/contact-channels/events', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const body = req.body as Record<string, unknown> | undefined;
  const rawChannel = sanitizePlainText(body?.channel, 16).toLowerCase();
  if (rawChannel !== 'whatsapp' && rawChannel !== 'telegram') {
    res.status(400).json({ ok: false });
    return;
  }
  const location = sanitizePlainText(body?.location, 32) || 'unknown';
  const productId = sanitizePlainText(body?.product_id, 64) || null;
  const category = sanitizePlainText(body?.category, 64) || null;
  const pageType = sanitizePlainText(body?.page_type, 32) || null;

  recordAggregateContactClick({
    channel: rawChannel,
    location,
    productId,
    category,
    pageType,
  });

  res.status(204).end();
});
