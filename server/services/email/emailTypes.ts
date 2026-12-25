export type EmailDeliveryStatus =
  | 'QUEUED'
  | 'PROVIDER_ACCEPTED'
  | 'DELIVERED'
  | 'BOUNCED'
  | 'FAILED';

export type ActiveEmailTemplateName =
  | 'contact_acknowledgement'
  | 'contact_admin_notification'
  | 'admin_login_security'
  | 'password_reset'
  | 'email_verification'
  | 'supplier_documentation_notification'
  | 'compliance_review_notification'
  | 'system_admin_notification'
  | 'wholesale_invoice'
  | 'wholesale_lead'
  | 'wholesale_inquiry'
  | 'admin_order_payment_update'
  | 'admin_order_tracking_update'
  | 'admin_order_custom_message'
  | 'admin_order_info_request';

export type FutureOrderTemplateName =
  | 'order_confirmation'
  | 'admin_new_order'
  | 'payment_confirmation'
  | 'order_processing'
  | 'dispatch_notification'
  | 'order_delivered'
  | 'order_cancelled'
  | 'order_refunded'
  | 'shipping_update';

export type EmailTemplateName = ActiveEmailTemplateName | FutureOrderTemplateName;

export interface RenderedEmailContent {
  readonly templateName: EmailTemplateName;
  readonly subject: string;
  readonly html: string;
  readonly text: string;
}

export interface EmailDispatchRequest {
  readonly to: string;
  readonly replyTo?: string;
  readonly templateName: EmailTemplateName;
  readonly idempotencyKey: string;
  readonly subject: string;
  readonly html: string;
  readonly text: string;
  readonly tags?: readonly { name: string; value: string }[];
  readonly attachments?: readonly {
    readonly filename: string;
    readonly content: Buffer;
    readonly contentType?: string;
  }[];
}

export interface EmailProviderSendResult {
  readonly outcome: 'PROVIDER_ACCEPTED' | 'FAILED' | 'UNAVAILABLE';
  readonly provider: 'resend' | 'mock-disabled';
  readonly providerMessageId: string | null;
  readonly errorCode: string | null;
  readonly errorMessage: string | null;
}

export interface EmailSendResult {
  readonly logId: string | null;
  readonly status: EmailDeliveryStatus | 'DISABLED';
  readonly provider: 'resend' | 'mock-disabled';
  readonly providerMessageId: string | null;
  readonly deduplicated: boolean;
  readonly errorCode: string | null;
  readonly message: string;
}
