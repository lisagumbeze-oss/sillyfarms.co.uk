import type { OrderItemSnapshot, OrderRow } from '../../../db/schema/orders.ts';
import type { ActiveEmailTemplateName, RenderedEmailContent } from '../emailTypes.ts';
import {
  escapeHtml,
  renderBrandedEmailLayout,
  sanitizeEmailHeader,
  sanitizeSafeHttpUrl,
} from './layout.ts';

export type OrderUpdateType = 'payment' | 'tracking' | 'message' | 'request';

export const CARRIER_TRACKING_PATTERNS: Readonly<
  Record<string, { label: string; urlPattern: string | null }>
> = {
  'Royal Mail': {
    label: 'Royal Mail',
    urlPattern: 'https://www.royalmail.com/track-your-item#/tracking-results/{tracking}',
  },
  'DPD UK': {
    label: 'DPD UK',
    urlPattern: 'https://track.dpd.co.uk/parcels/{tracking}',
  },
  Evri: {
    label: 'Evri',
    urlPattern: 'https://www.evri.com/track/parcel/{tracking}',
  },
  ParcelForce: {
    label: 'ParcelForce',
    urlPattern: 'https://www.parcelforce.com/track-trace?trackNumber={tracking}',
  },
  DHL: {
    label: 'DHL',
    urlPattern: 'https://www.dhl.com/gb-en/home/tracking.html?tracking-id={tracking}',
  },
  UPS: {
    label: 'UPS',
    urlPattern: 'https://www.ups.com/track?tracknum={tracking}',
  },
  FedEx: {
    label: 'FedEx',
    urlPattern: 'https://www.fedex.com/fedextrack/?trknbr={tracking}',
  },
  Other: {
    label: 'Other Carrier',
    urlPattern: null,
  },
};

export function buildCarrierTrackingUrl(
  carrier: string,
  trackingNumber: string,
  customUrl?: string
): string | null {
  const trimmedCustom = customUrl?.trim();
  if (trimmedCustom) {
    try {
      const parsed = new URL(trimmedCustom);
      if (parsed.protocol === 'https:') {
        return parsed.toString();
      }
    } catch {
      return null;
    }
    return null;
  }

  const pattern = CARRIER_TRACKING_PATTERNS[carrier]?.urlPattern;
  if (!pattern || !trackingNumber.trim()) return null;
  return pattern.replace('{tracking}', encodeURIComponent(trackingNumber.trim()));
}

/**
 * Strict allowlist sanitizer for custom-message rich text:
 * allows p, br, strong, b, em, i, ul, ol, li, and https:// links only.
 */
export function sanitizeLimitedRichTextHtml(rawHtml: string): string {
  // Strip script, style, iframe, object, form tags and their contents
  let cleaned = rawHtml
    .replace(/<(script|style|iframe|object|embed|form|svg|math)[^>]*>[\s\S]*?<\/\1>/gi, '')
    .replace(/<(script|style|iframe|object|embed|form|svg|math)[^>]*\/?>/gi, '');

  // Remove inline event handlers (on*=...) and javascript:/data: URIs
  cleaned = cleaned
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/href\s*=\s*(?:"javascript:[^"]*"|'javascript:[^']*')/gi, 'href="https://sillyfarms.co.uk"');

  // Allowlist tags only
  const allowedTags = new Set(['p', 'br', 'strong', 'b', 'em', 'i', 'ul', 'ol', 'li', 'a']);
  cleaned = cleaned.replace(/<\/?([a-z0-9]+)([^>]*)>/gi, (full, tagRaw: string, attrs: string) => {
    const tag = tagRaw.toLowerCase();
    if (!allowedTags.has(tag)) return '';
    const isClosing = full.startsWith('</');
    if (isClosing) return `</${tag}>`;
    if (tag === 'br') return '<br />';
    if (tag === 'a') {
      const hrefMatch = attrs.match(/href\s*=\s*(?:"([^"]*)"|'([^']*)')/i);
      const rawHref = hrefMatch?.[1] ?? hrefMatch?.[2] ?? '';
      const safeHref = sanitizeSafeHttpUrl(rawHref);
      return `<a href="${escapeHtml(safeHref)}" style="color:#16211B;font-weight:600;text-decoration:underline;">`;
    }
    return `<${tag}>`;
  });

  return cleaned.trim() || '<p>Thank you for your order with Silly Farms UK.</p>';
}

function formatGbpMinor(minorUnits: number): string {
  return `£${(minorUnits / 100).toFixed(2)}`;
}

function buildOrderSummaryHtml(order: OrderRow, itemsToShow?: readonly OrderItemSnapshot[]): string {
  const items = itemsToShow && itemsToShow.length > 0 ? itemsToShow : order.itemsJson;
  const rows = items
    .map(
      (item) => `
      <tr>
        <td style="padding:8px 0;border-bottom:1px solid #EAE7DF;font-size:13px;color:#16211B;">
          <strong>${escapeHtml(item.productName)}</strong> · ${escapeHtml(item.variantTitle)}
        </td>
        <td align="right" style="padding:8px 0;border-bottom:1px solid #EAE7DF;font-size:13px;color:#435048;">
          × ${item.quantity}
        </td>
        <td align="right" style="padding:8px 0;border-bottom:1px solid #EAE7DF;font-size:13px;color:#16211B;">
          ${formatGbpMinor(item.lineTotalMinorUnits)}
        </td>
      </tr>`
    )
    .join('');

  return `
    <div style="margin-top:20px;border:1px solid #E2DFD6;border-radius:8px;padding:16px;background-color:#FAF9F6;">
      <p style="margin:0 0 8px 0;font-size:12px;font-weight:600;text-transform:uppercase;letter-spacing:0.06em;color:#637068;">
        Order Summary · #${escapeHtml(order.orderNumber)}
      </p>
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
        ${rows}
        <tr>
          <td colspan="2" style="padding:10px 0 0 0;font-size:13px;font-weight:600;color:#16211B;">Order Total (${escapeHtml(order.currency)})</td>
          <td align="right" style="padding:10px 0 0 0;font-size:14px;font-weight:700;color:#16211B;">${formatGbpMinor(order.totalMinorUnits)}</td>
        </tr>
      </table>
    </div>
  `;
}

export interface RenderOrderUpdateInput {
  readonly order: OrderRow;
  readonly type: OrderUpdateType;
  readonly subtype: string;
  readonly subjectOverride?: string;
  readonly note?: string;
  readonly hasAttachments?: boolean;
  readonly fields: {
    // Payment
    readonly paymentMethodLabel?: string;
    readonly bankName?: string;
    readonly accountName?: string;
    readonly sortCode?: string;
    readonly accountNumber?: string;
    readonly iban?: string;
    readonly paymentReference?: string;
    readonly dueDate?: string;
    readonly paymentInstructions?: string;
    // Tracking
    readonly carrier?: string;
    readonly trackingNumber?: string;
    readonly trackingUrl?: string | null;
    readonly shippedDate?: string;
    readonly estimatedDelivery?: string;
    readonly shippedItemSkus?: readonly string[];
    readonly pickupLocation?: string;
    readonly delayReason?: string;
    // Custom Message
    readonly headline?: string;
    readonly bodyHtml?: string;
    readonly ctaLabel?: string;
    readonly ctaUrl?: string;
    // Request Info
    readonly requestTopic?: string;
    readonly questionText?: string;
    readonly responseDeadline?: string;
  };
}

export function renderAdminOrderUpdateEmail(
  input: RenderOrderUpdateInput
): RenderedEmailContent {
  const { order, type, subtype, fields, note, hasAttachments } = input;
  const safeOrderNum = escapeHtml(order.orderNumber);
  const safeName = escapeHtml(order.customerName);
  const noteBlock = note?.trim()
    ? `<div style="margin:16px 0;border-left:3px solid #16211B;background-color:#F2F0EA;padding:12px 14px;border-radius:4px;">
         <p style="margin:0 0 4px 0;font-size:12px;font-weight:600;color:#16211B;">Note from our team:</p>
         <p style="margin:0;font-size:14px;line-height:1.5;color:#16211B;">${escapeHtml(note.trim()).replace(/\n/g, '<br />')}</p>
       </div>`
    : '';
  const attachmentLine = hasAttachments
    ? `<p style="margin:14px 0 0 0;font-size:13px;color:#435048;"><strong>Attachment included:</strong> Please see the attached document(s) for your records.</p>`
    : '';

  let templateName: ActiveEmailTemplateName = 'admin_order_custom_message';
  let defaultSubject = `An update on your order #${order.orderNumber}`;
  let heading = `Update on Order #${order.orderNumber}`;
  let intro = `Hi ${order.customerName}, here is an update regarding your Silly Farms UK order #${order.orderNumber}.`;
  let bodyHtml = '';

  if (type === 'payment') {
    templateName = 'admin_order_payment_update';
    defaultSubject = `Payment details for your order #${order.orderNumber}`;
    heading =
      subtype === 'payment_received'
        ? `Payment Received — Order #${order.orderNumber}`
        : `Payment Details for Order #${order.orderNumber}`;
    intro =
      subtype === 'payment_received'
        ? `Hi ${order.customerName}, thank you—your payment for order #${order.orderNumber} (${formatGbpMinor(order.totalMinorUnits)}) has been confirmed.`
        : `Hi ${order.customerName}, please find the payment details for your order #${order.orderNumber} (${formatGbpMinor(order.totalMinorUnits)} due).`;

    const bankRows = [
      fields.paymentMethodLabel ? ['Method', fields.paymentMethodLabel] : null,
      fields.bankName ? ['Bank', fields.bankName] : null,
      fields.accountName ? ['Account Name', fields.accountName] : null,
      fields.sortCode ? ['Sort Code', fields.sortCode] : null,
      fields.accountNumber ? ['Account Number', fields.accountNumber] : null,
      fields.iban ? ['IBAN', fields.iban] : null,
      fields.paymentReference ? ['Payment Reference', fields.paymentReference] : ['Payment Reference', order.orderNumber],
      fields.dueDate ? ['Due Date', fields.dueDate] : null,
    ].filter((r): r is [string, string] => r !== null);

    bodyHtml = `
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #E2DFD6;border-radius:8px;padding:12px 16px;background-color:#FFFFFF;">
        ${bankRows
          .map(
            ([label, val]) => `
          <tr>
            <td style="padding:6px 0;font-size:13px;color:#637068;width:40%;">${escapeHtml(label)}</td>
            <td style="padding:6px 0;font-size:13px;font-weight:600;color:#16211B;">${escapeHtml(val)}</td>
          </tr>`
          )
          .join('')}
      </table>
      ${
        fields.paymentInstructions?.trim()
          ? `<p style="margin:14px 0 0 0;font-size:14px;line-height:1.55;color:#16211B;">${escapeHtml(fields.paymentInstructions.trim())}</p>`
          : ''
      }
      <p style="margin:12px 0 0 0;font-size:13px;color:#435048;">To share proof of payment, reply directly to this email or contact <strong>info@sillyfarms.co.uk</strong>.</p>
      ${noteBlock}
      ${attachmentLine}
      ${buildOrderSummaryHtml(order)}
    `;
  } else if (type === 'tracking') {
    templateName = 'admin_order_tracking_update';
    defaultSubject = `Your order #${order.orderNumber} has shipped: tracking inside`;
    heading =
      subtype === 'delivery_delay'
        ? `Delivery Update — Order #${order.orderNumber}`
        : `Tracking & Delivery — Order #${order.orderNumber}`;
    intro =
      subtype === 'delivery_delay'
        ? `Hi ${order.customerName}, we are sharing a delivery schedule update for your Silly Farms UK order #${order.orderNumber}.`
        : `Hi ${order.customerName}, your Silly Farms UK order #${order.orderNumber} has a tracking update.`;

    const selectedSkus = new Set(fields.shippedItemSkus ?? []);
    const shippedItems =
      selectedSkus.size > 0
        ? order.itemsJson.filter((i) => selectedSkus.has(i.sku))
        : order.itemsJson;
    const remainingItems =
      selectedSkus.size > 0
        ? order.itemsJson.filter((i) => !selectedSkus.has(i.sku))
        : [];

    const trackingRows = [
      fields.carrier ? ['Carrier', fields.carrier] : null,
      fields.trackingNumber ? ['Tracking Number', fields.trackingNumber] : null,
      fields.shippedDate ? ['Shipped Date', fields.shippedDate] : null,
      fields.estimatedDelivery ? ['Estimated Delivery', fields.estimatedDelivery] : null,
      fields.pickupLocation ? ['Pickup Details', fields.pickupLocation] : null,
      fields.delayReason ? ['Update Note', fields.delayReason] : null,
    ].filter((r): r is [string, string] => r !== null);

    const safeTrackUrl = fields.trackingUrl ? sanitizeSafeHttpUrl(fields.trackingUrl) : null;

    bodyHtml = `
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #E2DFD6;border-radius:8px;padding:12px 16px;background-color:#FFFFFF;">
        ${trackingRows
          .map(
            ([label, val]) => `
          <tr>
            <td style="padding:6px 0;font-size:13px;color:#637068;width:40%;">${escapeHtml(label)}</td>
            <td style="padding:6px 0;font-size:13px;font-weight:600;color:#16211B;">${escapeHtml(val)}</td>
          </tr>`
          )
          .join('')}
      </table>
      ${
        safeTrackUrl
          ? `<p style="margin:16px 0 0 0;">
               <a href="${escapeHtml(safeTrackUrl)}" style="display:inline-block;background-color:#16211B;color:#FAF9F6;text-decoration:none;font-size:14px;font-weight:600;padding:11px 20px;border-radius:999px;">
                 Track Your Parcel
               </a>
             </p>`
          : ''
      }
      <p style="margin:14px 0 0 0;font-size:13px;color:#435048;">
        <strong>Shipping to:</strong> ${escapeHtml(order.shippingAddressLine1)}, ${escapeHtml(order.shippingCity)}, ${escapeHtml(order.shippingPostcode)}, ${escapeHtml(order.shippingCountry)}
      </p>
      ${noteBlock}
      ${attachmentLine}
      ${buildOrderSummaryHtml(order, shippedItems)}
      ${
        remainingItems.length > 0
          ? `<p style="margin:12px 0 0 0;font-size:13px;color:#637068;"><strong>Still to come in a separate parcel:</strong> ${remainingItems
              .map((r) => `${escapeHtml(r.productName)} (×${r.quantity})`)
              .join(', ')}</p>`
          : ''
      }
    `;
  } else if (type === 'message') {
    templateName = 'admin_order_custom_message';
    defaultSubject = `An update on your order #${order.orderNumber}`;
    heading = fields.headline?.trim() || `Update on Order #${order.orderNumber}`;
    intro = `Hi ${order.customerName}, our team has an update regarding order #${order.orderNumber}.`;
    const safeBody = sanitizeLimitedRichTextHtml(fields.bodyHtml ?? '');
    const safeCtaUrl = fields.ctaUrl?.trim() ? sanitizeSafeHttpUrl(fields.ctaUrl.trim()) : null;

    bodyHtml = `
      <div style="font-size:14px;line-height:1.65;color:#16211B;">${safeBody}</div>
      ${
        safeCtaUrl && fields.ctaLabel?.trim()
          ? `<p style="margin:16px 0 0 0;">
               <a href="${escapeHtml(safeCtaUrl)}" style="display:inline-block;background-color:#16211B;color:#FAF9F6;text-decoration:none;font-size:14px;font-weight:600;padding:11px 20px;border-radius:999px;">
                 ${escapeHtml(fields.ctaLabel.trim())}
               </a>
             </p>`
          : ''
      }
      ${noteBlock}
      ${attachmentLine}
      ${buildOrderSummaryHtml(order)}
    `;
  } else {
    templateName = 'admin_order_info_request';
    defaultSubject = `Action needed: please confirm your details for order #${order.orderNumber}`;
    heading = `Action Needed — Order #${order.orderNumber}`;
    intro = `Hi ${order.customerName}, before we complete your Silly Farms UK order #${order.orderNumber}, we need a quick confirmation from you.`;

    bodyHtml = `
      <div style="border:1px solid #E2DFD6;border-radius:8px;padding:14px 16px;background-color:#FFFFFF;">
        <p style="margin:0 0 6px 0;font-size:12px;font-weight:600;text-transform:uppercase;color:#637068;">
          ${escapeHtml(fields.requestTopic?.trim() || 'Information Requested')}
        </p>
        <p style="margin:0;font-size:14px;line-height:1.6;color:#16211B;">
          ${escapeHtml(fields.questionText?.trim() || 'Please reply to confirm your order details.')}
        </p>
        ${
          fields.responseDeadline?.trim()
            ? `<p style="margin:10px 0 0 0;font-size:13px;color:#435048;"><strong>Please reply by:</strong> ${escapeHtml(fields.responseDeadline.trim())}</p>`
            : ''
        }
      </div>
      <p style="margin:14px 0 0 0;font-size:13px;color:#435048;">
        <strong>How to respond:</strong> Reply directly to this email (${safeName}, order #${safeOrderNum}) and our support desk will update your order right away.
      </p>
      <p style="margin:8px 0 0 0;font-size:12px;color:#637068;">
        Security notice: Silly Farms UK will never ask for your password, PIN, or full payment card number by email.
      </p>
      ${noteBlock}
      ${attachmentLine}
      ${buildOrderSummaryHtml(order)}
    `;
  }

  const subject = sanitizeEmailHeader(input.subjectOverride?.trim() || defaultSubject, 180);
  const html = renderBrandedEmailLayout({
    preheader: intro,
    heading,
    introParagraph: intro,
    bodyHtml,
  });

  const text = [
    heading,
    '',
    intro,
    note?.trim() ? `\nNote from our team:\n${note.trim()}` : '',
    fields.trackingNumber ? `\nCarrier: ${fields.carrier ?? ''}\nTracking: ${fields.trackingNumber}${fields.trackingUrl ? `\nTrack URL: ${fields.trackingUrl}` : ''}` : '',
    fields.accountNumber ? `\nAccount Name: ${fields.accountName ?? ''}\nAccount Number: ${fields.accountNumber}\nReference: ${fields.paymentReference ?? order.orderNumber}` : '',
    fields.questionText ? `\nRequest: ${fields.questionText}\nSecurity notice: Never reply with passwords, PINs, or full card numbers.` : '',
    `\nOrder #${order.orderNumber} · Total: ${formatGbpMinor(order.totalMinorUnits)}`,
    'Support: info@sillyfarms.co.uk · https://sillyfarms.co.uk',
  ]
    .filter(Boolean)
    .join('\n');

  return {
    templateName,
    subject,
    html,
    text,
  };
}
