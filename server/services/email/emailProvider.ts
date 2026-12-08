import type {
  EmailDispatchRequest,
  EmailProviderSendResult,
} from './emailTypes.ts';

export interface EmailProvider {
  readonly providerName: 'resend' | 'mock-disabled';
  isConfigured(): boolean;
  send(request: EmailDispatchRequest): Promise<EmailProviderSendResult>;
}

export class DisabledMockEmailProvider implements EmailProvider {
  public readonly providerName = 'mock-disabled' as const;

  public isConfigured(): boolean {
    return false;
  }

  public async send(
    _request: EmailDispatchRequest
  ): Promise<EmailProviderSendResult> {
    return {
      outcome: 'UNAVAILABLE',
      provider: 'mock-disabled',
      providerMessageId: null,
      errorCode: 'EMAIL_NOTIFICATIONS_DISABLED',
      errorMessage:
        'Transactional email delivery is disabled or Resend credentials are not configured.',
    };
  }
}
