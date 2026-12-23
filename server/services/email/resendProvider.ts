import { Resend } from 'resend';
import { getServerEnv } from '../../config/env.ts';
import type { EmailProvider } from './emailProvider.ts';
import type {
  EmailDispatchRequest,
  EmailProviderSendResult,
} from './emailTypes.ts';

export class ResendEmailProvider implements EmailProvider {
  public readonly providerName = 'resend' as const;
  private readonly apiKey: string | null;
  private readonly fromAddress: string;
  private readonly defaultReplyTo: string;

  constructor(options?: {
    apiKey?: string | null;
    fromAddress?: string;
    defaultReplyTo?: string;
  }) {
    const env = getServerEnv();
    this.apiKey = options?.apiKey !== undefined ? options.apiKey : env.resendApiKey;
    this.fromAddress = options?.fromAddress ?? env.emailFrom;
    this.defaultReplyTo = options?.defaultReplyTo ?? env.emailReplyTo;
  }

  public isConfigured(): boolean {
    return Boolean(this.apiKey);
  }

  public async send(
    request: EmailDispatchRequest
  ): Promise<EmailProviderSendResult> {
    if (!this.apiKey) {
      return {
        outcome: 'UNAVAILABLE',
        provider: 'resend',
        providerMessageId: null,
        errorCode: 'RESEND_API_KEY_MISSING',
        errorMessage: 'RESEND_API_KEY is not configured on the server.',
      };
    }

    try {
      const resend = new Resend(this.apiKey);
      const response = await resend.emails.send(
        {
          from: this.fromAddress,
          to: request.to,
          replyTo: request.replyTo ?? this.defaultReplyTo,
          subject: request.subject,
          html: request.html,
          text: request.text,
          tags: request.tags ? [...request.tags] : undefined,
          attachments: request.attachments
            ? request.attachments.map((att) => ({
                filename: att.filename,
                content: att.content,
                contentType: att.contentType,
              }))
            : undefined,
        },
        {
          idempotencyKey: request.idempotencyKey,
        }
      );

      if (response.error) {
        return {
          outcome: 'FAILED',
          provider: 'resend',
          providerMessageId: null,
          errorCode: response.error.name ?? 'RESEND_API_ERROR',
          errorMessage: response.error.message ?? 'Resend rejected the email request.',
        };
      }

      return {
        outcome: 'PROVIDER_ACCEPTED',
        provider: 'resend',
        providerMessageId: response.data?.id ?? null,
        errorCode: null,
        errorMessage: null,
      };
    } catch (err) {
      return {
        outcome: 'FAILED',
        provider: 'resend',
        providerMessageId: null,
        errorCode: 'RESEND_NETWORK_OR_SDK_ERROR',
        errorMessage:
          err instanceof Error ? err.message : 'Unable to reach Resend API.',
      };
    }
  }
}
