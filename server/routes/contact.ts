import crypto from 'crypto';
import { eq } from 'drizzle-orm';
import { Router } from 'express';
import { getServerEnv } from '../config/env.ts';
import { getDb } from '../db/client.ts';
import { contactSubmissions } from '../db/schema/contact.ts';
import { getClientIp } from '../middleware/adminAuth.ts';
import { sanitizePlainText } from '../middleware/security.ts';
import { emailService } from '../services/email/emailService.ts';
import {
  buildContactAcknowledgementEmail,
  buildContactAdminNotificationEmail,
} from '../services/email/templates/index.ts';
import { consumeRequestRateLimit } from '../services/rateLimiter.ts';

export const contactRouter = Router();

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const CONTACT_WINDOW_MS = 15 * 60 * 1000;
const CONTACT_MAX_REQUESTS = 5;

function resolveIdempotencyKey(raw: unknown): string {
  if (typeof raw === 'string') {
    const cleaned = raw.trim().replace(/[^a-zA-Z0-9._:-]/g, '').slice(0, 120);
    if (cleaned.length >= 8) {
      return cleaned;
    }
  }
  return crypto.randomUUID();
}

contactRouter.post('/contact', async (req, res, next) => {
  try {
    const clientIp = getClientIp(req);
    const rate = await consumeRequestRateLimit({
      scope: 'contact_submit',
      key: clientIp,
      maxRequests: CONTACT_MAX_REQUESTS,
      windowMs: CONTACT_WINDOW_MS,
    });

    if (!rate.allowed) {
      res.setHeader('Retry-After', String(rate.retryAfterSeconds ?? 900));
      res.status(429).json({
        accepted: false,
        error: 'Too many enquiries submitted recently. Please wait before trying again.',
        code: 'RATE_LIMITED',
      });
      return;
    }

    const body = req.body as Record<string, unknown> | undefined;

    const name = sanitizePlainText(body?.name, 100);
    const email = sanitizePlainText(body?.email, 160).toLowerCase();
    const subject = sanitizePlainText(body?.subject, 140);
    const message = sanitizePlainText(body?.message, 2000);
    const idempotencyKey = resolveIdempotencyKey(
      req.get('Idempotency-Key') ?? body?.idempotencyKey
    );

    const errors: Record<string, string> = {};

    if (name.length < 2) {
      errors.name = 'Please enter your name (at least 2 characters).';
    }
    if (!EMAIL_PATTERN.test(email)) {
      errors.email = 'Please provide a valid email address.';
    }
    if (subject.length < 3) {
      errors.subject = 'Please provide a brief enquiry subject.';
    }
    if (message.length < 10) {
      errors.message = 'Please enter a message of at least 10 characters.';
    }

    if (Object.keys(errors).length > 0) {
      res.status(400).json({
        accepted: false,
        errors,
      });
      return;
    }

    const env = getServerEnv();
    const db = getDb();

    if (!db) {
      res.status(202).json({
        accepted: true,
        persisted: false,
        submissionId: null,
        submissionStatus: 'RECEIVED',
        emailDeliveryStatus: 'DISABLED',
        deduplicated: false,
        previewModeNotice:
          'Your enquiry passed validation in Preview Mode (database persistence is not active in this environment). For direct correspondence, email info@sillyfarms.co.uk.',
        receivedAt: new Date().toISOString(),
      });
      return;
    }

    const [existing] = await db
      .select()
      .from(contactSubmissions)
      .where(eq(contactSubmissions.idempotencyKey, idempotencyKey))
      .limit(1);

    if (existing) {
      res.status(200).json({
        accepted: true,
        persisted: true,
        submissionId: existing.id,
        submissionStatus: existing.submissionStatus,
        emailDeliveryStatus:
          existing.submissionStatus === 'EMAIL_ACCEPTED'
            ? 'PROVIDER_ACCEPTED'
            : existing.submissionStatus === 'EMAIL_FAILED'
            ? 'FAILED'
            : 'DISABLED',
        deduplicated: true,
        previewModeNotice: `Your enquiry (${existing.id}) was already recorded. For urgent correspondence, email ${env.businessEmail}.`,
        receivedAt: existing.createdAt.toISOString(),
      });
      return;
    }

    const [created] = await db
      .insert(contactSubmissions)
      .values({
        name,
        email,
        subject,
        message,
        submissionStatus: 'RECEIVED',
        idempotencyKey,
      })
      .returning();

    const ackEmail = buildContactAcknowledgementEmail({
      submissionId: created.id,
      name,
      subject,
    });
    const adminEmail = buildContactAdminNotificationEmail({
      submissionId: created.id,
      name,
      email,
      subject,
      message,
    });

    const [ackResult, adminResult] = await Promise.all([
      emailService.sendTransactionalEmail({
        to: email,
        replyTo: env.businessEmail,
        templateName: 'contact_acknowledgement',
        idempotencyKey: `contact-ack:${created.id}`,
        subject: ackEmail.subject,
        html: ackEmail.html,
        text: ackEmail.text,
      }),
      emailService.sendTransactionalEmail({
        to: env.businessEmail,
        replyTo: email,
        templateName: 'contact_admin_notification',
        idempotencyKey: `contact-admin:${created.id}`,
        subject: adminEmail.subject,
        html: adminEmail.html,
        text: adminEmail.text,
      }),
    ]);

    let finalSubmissionStatus: 'RECEIVED' | 'EMAIL_ACCEPTED' | 'EMAIL_FAILED' =
      'RECEIVED';
    let emailDeliveryStatus: 'DISABLED' | 'PROVIDER_ACCEPTED' | 'FAILED' = 'DISABLED';

    if (
      ackResult.status === 'PROVIDER_ACCEPTED' ||
      adminResult.status === 'PROVIDER_ACCEPTED'
    ) {
      finalSubmissionStatus = 'EMAIL_ACCEPTED';
      emailDeliveryStatus = 'PROVIDER_ACCEPTED';
    } else if (ackResult.status === 'FAILED' || adminResult.status === 'FAILED') {
      finalSubmissionStatus = 'EMAIL_FAILED';
      emailDeliveryStatus = 'FAILED';
    }

    if (finalSubmissionStatus !== 'RECEIVED') {
      await db
        .update(contactSubmissions)
        .set({
          submissionStatus: finalSubmissionStatus,
          updatedAt: new Date(),
        })
        .where(eq(contactSubmissions.id, created.id));
    }

    const notice =
      emailDeliveryStatus === 'PROVIDER_ACCEPTED'
        ? `Your enquiry has been recorded (reference ${created.id}) and queued with our email provider for delivery.`
        : emailDeliveryStatus === 'FAILED'
        ? `Your enquiry has been recorded (reference ${created.id}), although automated email dispatch could not be completed. Please email ${env.businessEmail} if your matter is urgent.`
        : `Your enquiry has been recorded (reference ${created.id}). Email notifications are currently disabled in Preview Mode; for urgent correspondence, email ${env.businessEmail}.`;

    res.status(201).json({
      accepted: true,
      persisted: true,
      submissionId: created.id,
      submissionStatus: finalSubmissionStatus,
      emailDeliveryStatus,
      deduplicated: false,
      previewModeNotice: notice,
      receivedAt: created.createdAt.toISOString(),
    });
  } catch (err) {
    next(err);
  }
});
