import { eq } from 'drizzle-orm';
import { getServerEnv } from '../../config/env.ts';
import { getDb } from '../../db/client.ts';
import { emailDeliveryLogs } from '../../db/schema/emailLogs.ts';
import {
  DisabledMockEmailProvider,
  type EmailProvider,
} from './emailProvider.ts';
import type {
  EmailDispatchRequest,
  EmailSendResult,
} from './emailTypes.ts';
import { ResendEmailProvider } from './resendProvider.ts';

export function resolveEmailProvider(): EmailProvider {
  const env = getServerEnv();
  if (!env.emailNotificationsEnabled || !env.resendApiKey) {
    return new DisabledMockEmailProvider();
  }
  return new ResendEmailProvider();
}

export class EmailService {
  private readonly provider: EmailProvider;
  private readonly notificationsEnabled: boolean;

  constructor(options?: {
    provider?: EmailProvider;
    notificationsEnabled?: boolean;
  }) {
    const env = getServerEnv();
    this.notificationsEnabled =
      options?.notificationsEnabled ?? env.emailNotificationsEnabled;
    this.provider = options?.provider ?? resolveEmailProvider();
  }

  public async sendTransactionalEmail(
    request: EmailDispatchRequest
  ): Promise<EmailSendResult> {
    const env = getServerEnv();
    const effectiveTo =
      !env.isProduction && env.emailTestRecipient
        ? env.emailTestRecipient
        : request.to.trim().toLowerCase();
    const effectiveRequest: EmailDispatchRequest = {
      ...request,
      to: effectiveTo,
    };

    const db = getDb();

    // Check database idempotency log before calling Resend so retries never send duplicates
    if (db) {
      const [existing] = await db
        .select()
        .from(emailDeliveryLogs)
        .where(eq(emailDeliveryLogs.idempotencyKey, request.idempotencyKey))
        .limit(1);

      if (existing) {
        return {
          logId: existing.id,
          status: existing.deliveryStatus,
          provider: existing.provider === 'resend' ? 'resend' : 'mock-disabled',
          providerMessageId: existing.providerMessageId,
          deduplicated: true,
          errorCode: existing.errorCode,
          message:
            'Duplicate email dispatch prevented by idempotency key; existing delivery record returned.',
        };
      }
    }

    if (!this.notificationsEnabled || !this.provider.isConfigured()) {
      return {
        logId: null,
        status: 'DISABLED',
        provider: 'mock-disabled',
        providerMessageId: null,
        deduplicated: false,
        errorCode: !this.notificationsEnabled
          ? 'EMAIL_NOTIFICATIONS_DISABLED'
          : 'RESEND_API_KEY_MISSING',
        message:
          'Email delivery is currently disabled or Resend is not configured.',
      };
    }

    let createdLogId: string | null = null;
    if (db) {
      const [inserted] = await db
        .insert(emailDeliveryLogs)
        .values({
          provider: this.provider.providerName,
          recipient: effectiveRequest.to,
          templateName: effectiveRequest.templateName,
          idempotencyKey: effectiveRequest.idempotencyKey,
          deliveryStatus: 'QUEUED',
        })
        .onConflictDoNothing({ target: emailDeliveryLogs.idempotencyKey })
        .returning({ id: emailDeliveryLogs.id });

      if (!inserted) {
        const [raced] = await db
          .select()
          .from(emailDeliveryLogs)
          .where(eq(emailDeliveryLogs.idempotencyKey, effectiveRequest.idempotencyKey))
          .limit(1);
        if (raced) {
          return {
            logId: raced.id,
            status: raced.deliveryStatus,
            provider: raced.provider === 'resend' ? 'resend' : 'mock-disabled',
            providerMessageId: raced.providerMessageId,
            deduplicated: true,
            errorCode: raced.errorCode,
            message:
              'Duplicate email dispatch prevented by idempotency key.',
          };
        }
      } else {
        createdLogId = inserted.id;
      }
    }

    const sendResult = await this.provider.send(effectiveRequest);
    const now = new Date();

    if (sendResult.outcome === 'PROVIDER_ACCEPTED') {
      if (db && createdLogId) {
        await db
          .update(emailDeliveryLogs)
          .set({
            providerMessageId: sendResult.providerMessageId,
            deliveryStatus: 'PROVIDER_ACCEPTED',
            sentAt: now,
            updatedAt: now,
          })
          .where(eq(emailDeliveryLogs.id, createdLogId));
      }

      return {
        logId: createdLogId,
        status: 'PROVIDER_ACCEPTED',
        provider: sendResult.provider,
        providerMessageId: sendResult.providerMessageId,
        deduplicated: false,
        errorCode: null,
        message:
          'Email accepted by provider for delivery; final delivery awaits webhook confirmation.',
      };
    }

    if (db && createdLogId) {
      await db
        .update(emailDeliveryLogs)
        .set({
          deliveryStatus: 'FAILED',
          errorCode: sendResult.errorCode ?? 'EMAIL_SEND_FAILED',
          updatedAt: now,
        })
        .where(eq(emailDeliveryLogs.id, createdLogId));
    }

    return {
      logId: createdLogId,
      status: 'FAILED',
      provider: sendResult.provider,
      providerMessageId: null,
      deduplicated: false,
      errorCode: sendResult.errorCode ?? 'EMAIL_SEND_FAILED',
      message: sendResult.errorMessage ?? 'Email delivery failed.',
    };
  }
}

export const emailService = new EmailService();
