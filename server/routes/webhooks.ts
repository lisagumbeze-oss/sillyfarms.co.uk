import { eq } from 'drizzle-orm';
import { Router, type Request, type Response } from 'express';
import { Resend } from 'resend';
import { getServerEnv } from '../config/env.ts';
import { getDb } from '../db/client.ts';
import { emailDeliveryLogs } from '../db/schema/emailLogs.ts';
import { orderUpdates } from '../db/schema/orders.ts';
import type { EmailDeliveryStatus } from '../services/email/emailTypes.ts';

export const webhooksRouter = Router();

export interface VerifiedWebhookOutcome {
  readonly received: boolean;
  readonly duplicate: boolean;
  readonly matched: boolean;
  readonly eventType: string;
  readonly statusUpdatedTo?: EmailDeliveryStatus;
}

function mapResendEventToDeliveryStatus(
  eventType: string
): { status: EmailDeliveryStatus; errorCode?: string; setDeliveredAt?: boolean } | null {
  switch (eventType) {
    case 'email.delivered':
      return { status: 'DELIVERED', setDeliveredAt: true };
    case 'email.bounced':
      return { status: 'BOUNCED', errorCode: 'EMAIL_BOUNCED' };
    case 'email.complained':
      return { status: 'BOUNCED', errorCode: 'EMAIL_COMPLAINED' };
    case 'email.failed':
      return { status: 'FAILED', errorCode: 'EMAIL_FAILED' };
    case 'email.delivery_delayed':
      return { status: 'PROVIDER_ACCEPTED', errorCode: 'DELIVERY_DELAYED' };
    case 'email.sent':
      return { status: 'PROVIDER_ACCEPTED' };
    default:
      return null;
  }
}

export function verifyResendWebhookPayload(input: {
  rawPayload: string;
  svixId: string;
  svixTimestamp: string;
  svixSignature: string;
  webhookSecret: string;
  apiKey?: string | null;
}) {
  // Resend webhooks.verify validates the Svix signature using webhookSecret locally
  const resend = new Resend(input.apiKey || 're_webhook_verification');
  return resend.webhooks.verify({
    payload: input.rawPayload,
    headers: {
      id: input.svixId,
      timestamp: input.svixTimestamp,
      signature: input.svixSignature,
    },
    webhookSecret: input.webhookSecret,
  });
}

export async function recordVerifiedResendWebhookEvent(input: {
  svixId: string;
  eventType: string;
  providerMessageId: string | null;
}): Promise<VerifiedWebhookOutcome> {
  const db = getDb();
  if (!db) {
    const err = new Error(
      'Database is not configured; webhook delivery status could not be persisted.'
    ) as Error & { status?: number; code?: string };
    err.status = 503;
    err.code = 'DATABASE_NOT_CONFIGURED';
    throw err;
  }

  if (!input.providerMessageId) {
    return {
      received: true,
      duplicate: false,
      matched: false,
      eventType: input.eventType,
    };
  }

  const mapped = mapResendEventToDeliveryStatus(input.eventType);

  return db.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(emailDeliveryLogs)
      .where(eq(emailDeliveryLogs.providerMessageId, input.providerMessageId!))
      .limit(1);

    if (!existing) {
      return {
        received: true,
        duplicate: false,
        matched: false,
        eventType: input.eventType,
      };
    }

    if (existing.processedWebhookIds.includes(input.svixId)) {
      return {
        received: true,
        duplicate: true,
        matched: true,
        eventType: input.eventType,
        statusUpdatedTo: existing.deliveryStatus,
      };
    }

    const updatedWebhookIds = [...existing.processedWebhookIds, input.svixId].slice(-50);
    const nextStatus = mapped?.status ?? existing.deliveryStatus;

    await tx
      .update(emailDeliveryLogs)
      .set({
        deliveryStatus: nextStatus,
        errorCode: mapped?.errorCode ?? existing.errorCode,
        processedWebhookIds: updatedWebhookIds,
        deliveredAt: mapped?.setDeliveredAt ? new Date() : existing.deliveredAt,
        updatedAt: new Date(),
      })
      .where(eq(emailDeliveryLogs.id, existing.id));

    if (input.providerMessageId) {
      await tx
        .update(orderUpdates)
        .set({
          status: nextStatus,
          lastError: mapped?.errorCode ?? null,
          updatedAt: new Date(),
        })
        .where(eq(orderUpdates.resendEmailId, input.providerMessageId));
    }

    return {
      received: true,
      duplicate: false,
      matched: true,
      eventType: input.eventType,
      statusUpdatedTo: nextStatus,
    };
  });
}

webhooksRouter.post('/resend', async (req: Request, res: Response, next) => {
  try {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');

    const env = getServerEnv();
    if (!env.resendWebhookSecret) {
      res.status(503).json({
        error: 'Resend webhook verification secret is not configured.',
        code: 'WEBHOOK_SECRET_MISSING',
      });
      return;
    }

    const svixId = req.get('svix-id')?.trim();
    const svixTimestamp = req.get('svix-timestamp')?.trim();
    const svixSignature = req.get('svix-signature')?.trim();

    if (!svixId || !svixTimestamp || !svixSignature) {
      res.status(400).json({
        error: 'Missing required webhook verification headers.',
        code: 'WEBHOOK_HEADERS_MISSING',
      });
      return;
    }

    const rawPayload = Buffer.isBuffer(req.body)
      ? req.body.toString('utf8')
      : typeof req.body === 'string'
      ? req.body
      : '';

    if (!rawPayload) {
      res.status(400).json({
        error: 'Empty webhook payload.',
        code: 'WEBHOOK_PAYLOAD_EMPTY',
      });
      return;
    }

    let verifiedEvent: ReturnType<typeof verifyResendWebhookPayload>;
    try {
      verifiedEvent = verifyResendWebhookPayload({
        rawPayload,
        svixId,
        svixTimestamp,
        svixSignature,
        webhookSecret: env.resendWebhookSecret,
        apiKey: env.resendApiKey,
      });
    } catch {
      res.status(401).json({
        error: 'Invalid or expired webhook signature.',
        code: 'INVALID_WEBHOOK_SIGNATURE',
      });
      return;
    }

    const eventData = verifiedEvent.data as { email_id?: string } | undefined;
    const providerMessageId =
      typeof eventData?.email_id === 'string' && eventData.email_id.length > 0
        ? eventData.email_id
        : null;

    const outcome = await recordVerifiedResendWebhookEvent({
      svixId,
      eventType: verifiedEvent.type,
      providerMessageId,
    });

    res.status(200).json(outcome);
  } catch (err) {
    next(err);
  }
});
