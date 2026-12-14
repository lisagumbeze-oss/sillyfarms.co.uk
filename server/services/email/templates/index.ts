import type { RenderedEmailContent } from '../emailTypes.ts';
import {
  escapeHtml,
  renderBrandedEmailLayout,
  sanitizeEmailHeader,
  sanitizeSafeHttpUrl,
} from './layout.ts';

export function buildContactAcknowledgementEmail(input: {
  submissionId: string;
  name: string;
  subject: string;
}): RenderedEmailContent {
  const safeName = escapeHtml(input.name);
  const safeSubject = escapeHtml(input.subject);
  const safeRef = escapeHtml(input.submissionId);

  const html = renderBrandedEmailLayout({
    preheader: `Enquiry received (${input.submissionId}) — Silly Farms UK`,
    heading: 'We have received your enquiry',
    introParagraph: `Hello ${input.name}, thank you for contacting Silly Farms UK. Your message has been recorded for review by our team.`,
    bodyHtml: `
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#FAF9F6;border:1px solid #E2DFD6;border-radius:8px;padding:16px;margin-bottom:16px;">
        <tr>
          <td style="font-size:13px;color:#435048;">
            <p style="margin:0 0 6px 0;"><strong style="color:#16211B;">Reference:</strong> ${safeRef}</p>
            <p style="margin:0;"><strong style="color:#16211B;">Subject:</strong> ${safeSubject}</p>
          </td>
        </tr>
      </table>
      <p style="margin:0;font-size:14px;color:#435048;">
        If you need to add further information, reply to this email or write directly to <a href="mailto:info@sillyfarms.co.uk" style="color:#1E5631;">info@sillyfarms.co.uk</a> quoting your reference.
      </p>
    `,
  });

  const text = [
    `Silly Farms UK — Enquiry Received`,
    ``,
    `Hello ${input.name},`,
    ``,
    `Thank you for contacting Silly Farms UK. Your enquiry has been recorded for review.`,
    `Reference: ${input.submissionId}`,
    `Subject: ${input.subject}`,
    ``,
    `For follow-up, email info@sillyfarms.co.uk quoting your reference.`,
    `https://sillyfarms.co.uk`,
  ].join('\n');

  return {
    templateName: 'contact_acknowledgement',
    subject: sanitizeEmailHeader(`Enquiry received: ${input.subject} — Silly Farms UK`),
    html,
    text,
  };
}

export function buildContactAdminNotificationEmail(input: {
  submissionId: string;
  name: string;
  email: string;
  subject: string;
  message: string;
}): RenderedEmailContent {
  const html = renderBrandedEmailLayout({
    preheader: `New storefront enquiry from ${input.name}`,
    heading: 'New Storefront Contact Submission',
    introParagraph: `A visitor submitted an enquiry through https://sillyfarms.co.uk/contact.`,
    bodyHtml: `
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#FAF9F6;border:1px solid #E2DFD6;border-radius:8px;padding:16px;margin-bottom:16px;">
        <tr>
          <td style="font-size:13px;color:#435048;">
            <p style="margin:0 0 6px 0;"><strong style="color:#16211B;">Submission ID:</strong> ${escapeHtml(input.submissionId)}</p>
            <p style="margin:0 0 6px 0;"><strong style="color:#16211B;">From:</strong> ${escapeHtml(input.name)} (${escapeHtml(input.email)})</p>
            <p style="margin:0;"><strong style="color:#16211B;">Subject:</strong> ${escapeHtml(input.subject)}</p>
          </td>
        </tr>
      </table>
      <p style="margin:0 0 6px 0;font-size:12px;font-weight:600;color:#637068;text-transform:uppercase;">Message</p>
      <p style="margin:0;white-space:pre-wrap;font-size:14px;color:#16211B;background-color:#FAF9F6;border:1px solid #E2DFD6;border-radius:8px;padding:14px;">${escapeHtml(input.message)}</p>
    `,
  });

  const text = [
    `New Storefront Contact Submission — Silly Farms UK`,
    `Submission ID: ${input.submissionId}`,
    `From: ${input.name} <${input.email}>`,
    `Subject: ${input.subject}`,
    ``,
    input.message,
  ].join('\n');

  return {
    templateName: 'contact_admin_notification',
    subject: sanitizeEmailHeader(`[Storefront Enquiry] ${input.subject}`),
    html,
    text,
  };
}

export function buildAdminLoginSecurityEmail(input: {
  adminName: string;
  adminEmail: string;
  occurredAtIso: string;
  contextNote: string;
}): RenderedEmailContent {
  const html = renderBrandedEmailLayout({
    preheader: 'Administrator sign-in alert — Silly Farms UK',
    heading: 'Administrator Sign-In Security Notice',
    introParagraph: `Hello ${input.adminName}, a sign-in occurred on the Silly Farms UK Administration Centre for ${input.adminEmail}.`,
    bodyHtml: `
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#FAF9F6;border:1px solid #E2DFD6;border-radius:8px;padding:16px;">
        <tr>
          <td style="font-size:13px;color:#435048;">
            <p style="margin:0 0 6px 0;"><strong style="color:#16211B;">Timestamp (UTC):</strong> ${escapeHtml(input.occurredAtIso)}</p>
            <p style="margin:0;"><strong style="color:#16211B;">Context:</strong> ${escapeHtml(input.contextNote)}</p>
          </td>
        </tr>
      </table>
      <p style="margin:16px 0 0 0;font-size:13px;color:#435048;">If you did not authorise this sign-in, contact <a href="mailto:info@sillyfarms.co.uk" style="color:#1E5631;">info@sillyfarms.co.uk</a> immediately to revoke active sessions.</p>
    `,
  });

  const text = [
    `Administrator Sign-In Security Notice — Silly Farms UK`,
    `Account: ${input.adminEmail}`,
    `Timestamp (UTC): ${input.occurredAtIso}`,
    `Context: ${input.contextNote}`,
    `If unrecognised, contact info@sillyfarms.co.uk immediately.`,
  ].join('\n');

  return {
    templateName: 'admin_login_security',
    subject: sanitizeEmailHeader('Security Notice: Administrator Sign-In — Silly Farms UK'),
    html,
    text,
  };
}

export function buildPasswordResetEmail(input: {
  recipientName: string;
  resetUrl: string;
  expiresInMinutes: number;
}): RenderedEmailContent {
  const safeUrl = sanitizeSafeHttpUrl(input.resetUrl);
  const html = renderBrandedEmailLayout({
    preheader: 'Password reset instructions — Silly Farms UK',
    heading: 'Reset Your Password',
    introParagraph: `Hello ${input.recipientName}, use the secure link below to reset your Silly Farms UK password. This link expires in ${input.expiresInMinutes} minutes.`,
    bodyHtml: `
      <p style="margin:0 0 18px 0;">
        <a href="${escapeHtml(safeUrl)}" style="display:inline-block;background-color:#1E5631;color:#FAF9F6;text-decoration:none;padding:12px 20px;border-radius:6px;font-weight:600;font-size:14px;">Reset Password</a>
      </p>
      <p style="margin:0;font-size:13px;color:#637068;">If you did not request a password reset, you can safely ignore this message.</p>
    `,
  });

  const text = [
    `Reset Your Password — Silly Farms UK`,
    `Hello ${input.recipientName},`,
    `Use this link within ${input.expiresInMinutes} minutes to reset your password:`,
    safeUrl,
    `If you did not request this, ignore this email.`,
  ].join('\n');

  return {
    templateName: 'password_reset',
    subject: sanitizeEmailHeader('Password reset request — Silly Farms UK'),
    html,
    text,
  };
}

export function buildEmailVerificationEmail(input: {
  recipientName: string;
  verificationUrl: string;
}): RenderedEmailContent {
  const safeUrl = sanitizeSafeHttpUrl(input.verificationUrl);
  const html = renderBrandedEmailLayout({
    preheader: 'Verify your email address — Silly Farms UK',
    heading: 'Verify Your Email Address',
    introParagraph: `Hello ${input.recipientName}, please confirm your email address for your Silly Farms UK account.`,
    bodyHtml: `
      <p style="margin:0 0 18px 0;">
        <a href="${escapeHtml(safeUrl)}" style="display:inline-block;background-color:#1E5631;color:#FAF9F6;text-decoration:none;padding:12px 20px;border-radius:6px;font-weight:600;font-size:14px;">Confirm Email Address</a>
      </p>
      <p style="margin:0;font-size:13px;color:#637068;">If you were not expecting this verification email, contact info@sillyfarms.co.uk.</p>
    `,
  });

  const text = [
    `Verify Your Email Address — Silly Farms UK`,
    `Hello ${input.recipientName},`,
    `Confirm your email address using this link: ${safeUrl}`,
  ].join('\n');

  return {
    templateName: 'email_verification',
    subject: sanitizeEmailHeader('Verify your email address — Silly Farms UK'),
    html,
    text,
  };
}

export function buildSupplierDocumentationNotificationEmail(input: {
  supplierName: string;
  documentType: string;
  documentReference: string;
  status: string;
}): RenderedEmailContent {
  const html = renderBrandedEmailLayout({
    preheader: `Documentation update: ${input.documentReference}`,
    heading: 'Supplier Documentation Update',
    introParagraph: `A documentation record associated with ${input.supplierName} has been updated in the Silly Farms UK compliance system.`,
    bodyHtml: `
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#FAF9F6;border:1px solid #E2DFD6;border-radius:8px;padding:16px;">
        <tr>
          <td style="font-size:13px;color:#435048;">
            <p style="margin:0 0 6px 0;"><strong style="color:#16211B;">Supplier:</strong> ${escapeHtml(input.supplierName)}</p>
            <p style="margin:0 0 6px 0;"><strong style="color:#16211B;">Document Type:</strong> ${escapeHtml(input.documentType)}</p>
            <p style="margin:0 0 6px 0;"><strong style="color:#16211B;">Reference:</strong> ${escapeHtml(input.documentReference)}</p>
            <p style="margin:0;"><strong style="color:#16211B;">Status:</strong> ${escapeHtml(input.status)}</p>
          </td>
        </tr>
      </table>
    `,
  });

  const text = [
    `Supplier Documentation Update — Silly Farms UK`,
    `Supplier: ${input.supplierName}`,
    `Type: ${input.documentType}`,
    `Reference: ${input.documentReference}`,
    `Status: ${input.status}`,
  ].join('\n');

  return {
    templateName: 'supplier_documentation_notification',
    subject: sanitizeEmailHeader(
      `Supplier documentation update (${input.documentReference}) — Silly Farms UK`
    ),
    html,
    text,
  };
}

export function buildComplianceReviewNotificationEmail(input: {
  productName: string;
  sku: string | null;
  resultingStatus: string;
  reviewNotes: string;
}): RenderedEmailContent {
  const safeSku = input.sku ?? 'SKU unassigned';
  const html = renderBrandedEmailLayout({
    preheader: `Compliance decision recorded for ${safeSku}`,
    heading: 'Internal Compliance Review Decision Recorded',
    introParagraph: `An internal compliance workflow decision was recorded for ${input.productName} (${safeSku}).`,
    bodyHtml: `
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#FAF9F6;border:1px solid #E2DFD6;border-radius:8px;padding:16px;">
        <tr>
          <td style="font-size:13px;color:#435048;">
            <p style="margin:0 0 6px 0;"><strong style="color:#16211B;">Product:</strong> ${escapeHtml(input.productName)} (${escapeHtml(safeSku)})</p>
            <p style="margin:0 0 6px 0;"><strong style="color:#16211B;">Internal Decision:</strong> ${escapeHtml(input.resultingStatus)}</p>
            <p style="margin:0;"><strong style="color:#16211B;">Review Notes:</strong> ${escapeHtml(input.reviewNotes)}</p>
          </td>
        </tr>
      </table>
      <p style="margin:14px 0 0 0;font-size:12px;color:#637068;">Note: Internal compliance status reflects internal review governance only and does not constitute external regulatory endorsement.</p>
    `,
  });

  const text = [
    `Internal Compliance Review Decision — Silly Farms UK`,
    `Product: ${input.productName} (${safeSku})`,
    `Internal Decision: ${input.resultingStatus}`,
    `Notes: ${input.reviewNotes}`,
  ].join('\n');

  return {
    templateName: 'compliance_review_notification',
    subject: sanitizeEmailHeader(
      `Compliance update: ${safeSku} (${input.resultingStatus}) — Silly Farms UK`
    ),
    html,
    text,
  };
}

export function buildSystemAdminNotificationEmail(input: {
  eventTitle: string;
  summary: string;
  occurredAtIso: string;
}): RenderedEmailContent {
  const html = renderBrandedEmailLayout({
    preheader: input.eventTitle,
    heading: input.eventTitle,
    introParagraph: input.summary,
    bodyHtml: `
      <p style="margin:0;font-size:13px;color:#637068;">Recorded at ${escapeHtml(input.occurredAtIso)} (UTC) for https://sillyfarms.co.uk.</p>
    `,
  });

  const text = [
    `${input.eventTitle} — Silly Farms UK`,
    ``,
    input.summary,
    `Recorded at ${input.occurredAtIso} (UTC)`,
  ].join('\n');

  return {
    templateName: 'system_admin_notification',
    subject: sanitizeEmailHeader(`[System Notice] ${input.eventTitle} — Silly Farms UK`),
    html,
    text,
  };
}

/**
 * Future order email template blueprints (strictly inactive until commercial launch & payment processing are enabled).
 */
export const FUTURE_ORDER_TEMPLATE_BLUEPRINTS = {
  buildOrderConfirmationTemplate(input: {
    orderReference: string;
    customerName: string;
    totalGbpFormatted: string;
  }): RenderedEmailContent {
    const html = renderBrandedEmailLayout({
      preheader: `Order ${input.orderReference} confirmed — Silly Farms UK`,
      heading: 'Order Confirmation',
      introParagraph: `Hello ${input.customerName}, thank you for your order (${input.orderReference}) totalling ${input.totalGbpFormatted}.`,
      bodyHtml: `<p style="margin:0;font-size:14px;color:#435048;">Your order summary will appear here once commercial checkout is enabled.</p>`,
    });
    return {
      templateName: 'order_confirmation',
      subject: sanitizeEmailHeader(`Order confirmation ${input.orderReference} — Silly Farms UK`),
      html,
      text: `Order ${input.orderReference} (${input.totalGbpFormatted}) — Silly Farms UK`,
    };
  },
  buildPaymentConfirmationTemplate(input: {
    orderReference: string;
    amountGbpFormatted: string;
  }): RenderedEmailContent {
    const html = renderBrandedEmailLayout({
      preheader: `Payment received for ${input.orderReference}`,
      heading: 'Payment Confirmation',
      introParagraph: `We have recorded payment of ${input.amountGbpFormatted} for order ${input.orderReference}.`,
      bodyHtml: `<p style="margin:0;font-size:14px;color:#435048;">For billing enquiries, contact info@sillyfarms.co.uk.</p>`,
    });
    return {
      templateName: 'payment_confirmation',
      subject: sanitizeEmailHeader(`Payment confirmation for ${input.orderReference} — Silly Farms UK`),
      html,
      text: `Payment confirmed (${input.amountGbpFormatted}) for ${input.orderReference}`,
    };
  },
  buildDispatchNotificationTemplate(input: {
    orderReference: string;
    carrierName: string;
  }): RenderedEmailContent {
    const html = renderBrandedEmailLayout({
      preheader: `Order ${input.orderReference} dispatched`,
      heading: 'Order Dispatched',
      introParagraph: `Your order ${input.orderReference} has been dispatched via ${input.carrierName}.`,
      bodyHtml: `<p style="margin:0;font-size:14px;color:#435048;">Delivery updates will follow from Silly Farms UK.</p>`,
    });
    return {
      templateName: 'dispatch_notification',
      subject: sanitizeEmailHeader(`Order dispatched: ${input.orderReference} — Silly Farms UK`),
      html,
      text: `Order ${input.orderReference} dispatched via ${input.carrierName}`,
    };
  },
  buildShippingUpdateTemplate(input: {
    orderReference: string;
    statusSummary: string;
  }): RenderedEmailContent {
    const html = renderBrandedEmailLayout({
      preheader: `Delivery update for ${input.orderReference}`,
      heading: 'Shipping Update',
      introParagraph: `Latest update for order ${input.orderReference}: ${input.statusSummary}`,
      bodyHtml: `<p style="margin:0;font-size:14px;color:#435048;">Questions? Email info@sillyfarms.co.uk.</p>`,
    });
    return {
      templateName: 'shipping_update',
      subject: sanitizeEmailHeader(`Shipping update: ${input.orderReference} — Silly Farms UK`),
      html,
      text: `Shipping update for ${input.orderReference}: ${input.statusSummary}`,
    };
  },
} as const;
