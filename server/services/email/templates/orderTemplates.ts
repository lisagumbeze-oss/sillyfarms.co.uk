import type { OrderRow } from '../../../db/schema/orders.ts';
import type { PublicPaymentInstructions } from '../../../db/repositories/orderRepository.ts';
import type { EmailTemplateName, RenderedEmailContent } from '../emailTypes.ts';
import { escapeHtml, sanitizeEmailHeader } from './layout.ts';

function formatMoneyGbp(minor: number): string {
  return `£${(minor / 100).toFixed(2)}`;
}

function renderOrderLayout(input: {
  readonly preheader: string;
  readonly heading: string;
  readonly badge: string;
  readonly intro: string;
  readonly bodyHtml: string;
}): string {
  return `<!doctype html>
<html lang="en-GB">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <meta name="color-scheme" content="dark light" />
  <meta name="supported-color-schemes" content="dark light" />
  <title>${escapeHtml(input.heading)}</title>
</head>
<body style="margin:0;padding:0;background-color:#000000;color:#ffffff;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;">${escapeHtml(input.preheader)}</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#000000;padding:24px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;background-color:#0f0f0f;border:1px solid #262626;border-radius:16px;overflow:hidden;">
          <tr>
            <td style="padding:24px 28px;border-bottom:1px solid #262626;background-color:#080808;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
                <tr>
                  <td>
                    <img src="https://sillyfarms.co.uk/images/brand/logo.webp" alt="Silly Farms UK" width="140" height="38" style="display:block;height:38px;width:auto;border:0;" />
                  </td>
                  <td align="right" style="vertical-align:middle;">
                    <span style="display:inline-block;padding:4px 10px;border-radius:999px;background-color:#ffd875;color:#000000;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.6px;">${escapeHtml(input.badge)}</span>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td style="padding:28px;">
              <h1 style="margin:0 0 12px 0;font-size:22px;line-height:1.25;color:#ffffff;">${escapeHtml(input.heading)}</h1>
              <p style="margin:0 0 20px 0;font-size:14px;line-height:1.6;color:#c7c7c7;">${escapeHtml(input.intro)}</p>
              ${input.bodyHtml}
            </td>
          </tr>
          <tr>
            <td style="padding:20px 28px;border-top:1px solid #262626;background-color:#080808;font-size:12px;line-height:1.6;color:#8a8a8a;">
              <p style="margin:0 0 6px 0;color:#c7c7c7;"><strong>Silly Farms UK</strong> · <a href="https://sillyfarms.co.uk" style="color:#ffd875;text-decoration:none;">sillyfarms.co.uk</a></p>
              <p style="margin:0;">Questions? Reply to this email or contact <a href="mailto:info@sillyfarms.co.uk" style="color:#ffd875;text-decoration:none;">info@sillyfarms.co.uk</a>. Adults 18+ only.</p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

function renderOrderItemsTable(order: OrderRow): string {
  const rows = order.itemsJson
    .map(
      (item) => `
      <tr>
        <td style="padding:10px 8px;border-bottom:1px solid #262626;font-size:13px;color:#ffffff;">
          <strong>${escapeHtml(item.productName)}</strong><br/>
          <span style="font-size:11px;color:#9a9a9a;">${escapeHtml(item.variantTitle)} · SKU: ${escapeHtml(item.sku)}</span>
        </td>
        <td align="center" style="padding:10px 8px;border-bottom:1px solid #262626;font-size:13px;color:#ffffff;">${item.quantity}</td>
        <td align="right" style="padding:10px 8px;border-bottom:1px solid #262626;font-size:13px;color:#ffffff;">${formatMoneyGbp(item.lineTotalMinorUnits)}</td>
      </tr>`
    )
    .join('');

  return `
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #262626;border-radius:10px;overflow:hidden;margin-bottom:18px;background-color:#080808;">
      <tr style="background-color:#181818;">
        <th align="left" style="padding:10px 8px;font-size:11px;color:#ffd875;text-transform:uppercase;">Item</th>
        <th align="center" style="padding:10px 8px;font-size:11px;color:#ffd875;text-transform:uppercase;">Qty</th>
        <th align="right" style="padding:10px 8px;font-size:11px;color:#ffd875;text-transform:uppercase;">Total</th>
      </tr>
      ${rows}
      <tr>
        <td colspan="2" align="right" style="padding:8px;font-size:12px;color:#c7c7c7;">Subtotal</td>
        <td align="right" style="padding:8px;font-size:12px;color:#ffffff;">${formatMoneyGbp(order.subtotalMinorUnits)}</td>
      </tr>
      ${
        order.bundleDiscountMinorUnits > 0
          ? `<tr>
        <td colspan="2" align="right" style="padding:6px 8px;font-size:12px;color:#36ba20;">Savings / Promo Discount</td>
        <td align="right" style="padding:6px 8px;font-size:12px;color:#36ba20;">-${formatMoneyGbp(order.bundleDiscountMinorUnits)}</td>
      </tr>`
          : ''
      }
      ${
        order.cryptoDiscountMinorUnits > 0
          ? `<tr>
        <td colspan="2" align="right" style="padding:6px 8px;font-size:12px;color:#ffd875;">Crypto 5% Discount</td>
        <td align="right" style="padding:6px 8px;font-size:12px;color:#ffd875;">-${formatMoneyGbp(order.cryptoDiscountMinorUnits)}</td>
      </tr>`
          : ''
      }
      <tr>
        <td colspan="2" align="right" style="padding:6px 8px;font-size:12px;color:#c7c7c7;">Shipping (${escapeHtml(order.shippingCountry)})</td>
        <td align="right" style="padding:6px 8px;font-size:12px;color:#ffffff;">${
          order.shippingMinorUnits === 0 ? 'FREE' : formatMoneyGbp(order.shippingMinorUnits)
        }</td>
      </tr>
      <tr>
        <td colspan="2" align="right" style="padding:12px 8px;font-size:15px;font-weight:700;color:#ffffff;border-top:1px solid #262626;">Grand Total (GBP)</td>
        <td align="right" style="padding:12px 8px;font-size:15px;font-weight:700;color:#ffd875;border-top:1px solid #262626;">${formatMoneyGbp(order.totalMinorUnits)}</td>
      </tr>
    </table>
  `;
}

export function buildCustomerOrderCreatedEmail(input: {
  readonly order: OrderRow;
  readonly paymentInstructions: PublicPaymentInstructions;
}): RenderedEmailContent {
  const { order, paymentInstructions } = input;
  const paymentBlock =
    paymentInstructions.paymentMethod === 'BANK_TRANSFER' && paymentInstructions.bankDetails
      ? `<div style="padding:14px;border:1px solid #ffd875;border-radius:10px;background-color:#171306;margin-bottom:18px;font-size:13px;color:#ffffff;">
          <p style="margin:0 0 8px 0;font-weight:700;color:#ffd875;">UK Bank Transfer Instructions</p>
          <p style="margin:0 0 4px 0;">Account Name: ${escapeHtml(paymentInstructions.bankDetails.accountName)}</p>
          <p style="margin:0 0 4px 0;">Sort Code: ${escapeHtml(paymentInstructions.bankDetails.sortCode)}</p>
          <p style="margin:0 0 4px 0;">Account Number: ${escapeHtml(paymentInstructions.bankDetails.accountNumber)}</p>
          <p style="margin:0;">Reference to Quote: <strong>${escapeHtml(order.orderNumber)}</strong></p>
        </div>`
      : paymentInstructions.cryptoDetails
      ? `<div style="padding:14px;border:1px solid #ffd875;border-radius:10px;background-color:#171306;margin-bottom:18px;font-size:13px;color:#ffffff;">
          <p style="margin:0 0 8px 0;font-weight:700;color:#ffd875;">Cryptocurrency Payment (${escapeHtml(paymentInstructions.cryptoDetails.currency)})</p>
          <p style="margin:0 0 4px 0;">Amount Due: <strong>${formatMoneyGbp(order.totalMinorUnits)}</strong></p>
          <p style="margin:0 0 4px 0;word-break:break-all;">Wallet Address: <code>${escapeHtml(paymentInstructions.cryptoDetails.walletAddress)}</code></p>
          <p style="margin:0;">Reference: <strong>${escapeHtml(order.orderNumber)}</strong></p>
        </div>`
      : '';

  const addressBlock = `<p style="margin:0;font-size:13px;color:#c7c7c7;"><strong>Shipping To:</strong> ${escapeHtml(
    [order.shippingAddressLine1, order.shippingAddressLine2, order.shippingCity, order.shippingPostcode, order.shippingCountry]
      .filter(Boolean)
      .join(', ')
  )}</p>`;

  const html = renderOrderLayout({
    preheader: `Order ${order.orderNumber} received — ${formatMoneyGbp(order.totalMinorUnits)}`,
    badge: 'Order Received',
    heading: `Order ${order.orderNumber} received`,
    intro: `Hi ${order.customerName}, thank you for ordering from Silly Farms UK. Your order is awaiting payment confirmation.`,
    bodyHtml: `${paymentBlock}${renderOrderItemsTable(order)}${addressBlock}`,
  });

  const text = [
    `Silly Farms UK — Order ${order.orderNumber} received`,
    ``,
    `Hi ${order.customerName},`,
    `Total: ${formatMoneyGbp(order.totalMinorUnits)} (${order.paymentMethod})`,
    `Shipping to: ${order.shippingAddressLine1}, ${order.shippingCity}, ${order.shippingPostcode}, ${order.shippingCountry}`,
    ``,
    `Need help? Email info@sillyfarms.co.uk`,
  ].join('\n');

  return {
    templateName: 'order_confirmation',
    subject: sanitizeEmailHeader(`Order ${order.orderNumber} received — Silly Farms UK`),
    html,
    text,
  };
}

export function buildAdminNewOrderEmail(order: OrderRow): RenderedEmailContent {
  const html = renderOrderLayout({
    preheader: `New order ${order.orderNumber} (${formatMoneyGbp(order.totalMinorUnits)}) from ${order.customerName}`,
    badge: 'New Order (Admin)',
    heading: `New order ${order.orderNumber}`,
    intro: `A new order was placed on sillyfarms.co.uk.`,
    bodyHtml: `
      <div style="padding:14px;border:1px solid #262626;border-radius:10px;background-color:#141414;margin-bottom:18px;font-size:13px;color:#ffffff;">
        <p style="margin:0 0 4px 0;"><strong>Customer:</strong> ${escapeHtml(order.customerName)} (${escapeHtml(order.customerEmail)})</p>
        <p style="margin:0 0 4px 0;"><strong>Phone:</strong> ${escapeHtml(order.customerPhone ?? 'N/A')}</p>
        <p style="margin:0 0 4px 0;"><strong>Payment:</strong> ${escapeHtml(order.paymentMethod)}${order.cryptoCurrency ? ` (${escapeHtml(order.cryptoCurrency)})` : ''}</p>
        <p style="margin:0;"><strong>Ship To:</strong> ${escapeHtml([order.shippingAddressLine1, order.shippingCity, order.shippingPostcode, order.shippingCountry].join(', '))}</p>
        ${order.orderNotes ? `<p style="margin:8px 0 0 0;color:#ffd875;"><strong>Notes:</strong> ${escapeHtml(order.orderNotes)}</p>` : ''}
      </div>
      ${renderOrderItemsTable(order)}
      <p style="margin:0;"><a href="https://sillyfarms.co.uk/admin/orders" style="display:inline-block;padding:10px 18px;border-radius:999px;background-color:#ffd875;color:#000000;font-weight:700;font-size:13px;text-decoration:none;">View in Admin Orders</a></p>
    `,
  });

  const text = `New order ${order.orderNumber} — ${formatMoneyGbp(order.totalMinorUnits)} — ${order.customerName} (${order.customerEmail}, ${order.customerPhone ?? ''})`;

  return {
    templateName: 'admin_new_order',
    subject: sanitizeEmailHeader(
      `New order ${order.orderNumber} - ${formatMoneyGbp(order.totalMinorUnits)} - ${order.customerName}`
    ),
    html,
    text,
  };
}

export function buildCustomerOrderStatusEmail(input: {
  readonly order: OrderRow;
  readonly newStatus: string;
  readonly trackingNumber?: string | null;
  readonly reason?: string | null;
}): RenderedEmailContent | null {
  const { order, newStatus, trackingNumber, reason } = input;

  const map: Record<
    string,
    {
      templateName: EmailTemplateName;
      badge: string;
      subject: string;
      heading: string;
      intro: string;
    }
  > = {
    PAID: {
      templateName: 'payment_confirmation',
      badge: 'Payment Confirmed',
      subject: `Payment confirmed for order ${order.orderNumber}`,
      heading: `Payment confirmed for ${order.orderNumber}`,
      intro: `Hi ${order.customerName}, we have confirmed your payment of ${formatMoneyGbp(order.totalMinorUnits)}. Your order is now queued for fulfillment.`,
    },
    PROCESSING: {
      templateName: 'order_processing',
      badge: 'Processing',
      subject: `Your order ${order.orderNumber} is being prepared`,
      heading: `Your order ${order.orderNumber} is being prepared`,
      intro: `Hi ${order.customerName}, our UK fulfillment team is packing your order.`,
    },
    DISPATCHED: {
      templateName: 'dispatch_notification',
      badge: 'Dispatched',
      subject: `Your order ${order.orderNumber} has shipped`,
      heading: `Your order ${order.orderNumber} has shipped`,
      intro: `Hi ${order.customerName}, your Silly Farms UK order has been dispatched.${trackingNumber ? ` Tracking reference: ${trackingNumber}.` : ''}`,
    },
    DELIVERED: {
      templateName: 'order_delivered',
      badge: 'Delivered',
      subject: `Your order ${order.orderNumber} was delivered`,
      heading: `Your order ${order.orderNumber} was delivered`,
      intro: `Hi ${order.customerName}, your Silly Farms UK order has been marked delivered. Thank you for shopping with us.`,
    },
    CANCELLED: {
      templateName: 'order_cancelled',
      badge: 'Cancelled',
      subject: `Your order ${order.orderNumber} was cancelled`,
      heading: `Order ${order.orderNumber} cancelled`,
      intro: `Hi ${order.customerName}, your order ${order.orderNumber} has been cancelled.${reason ? ` Reason: ${reason}.` : ''}`,
    },
    REFUNDED: {
      templateName: 'order_refunded',
      badge: 'Refunded',
      subject: `Refund issued for order ${order.orderNumber}`,
      heading: `Refund issued for ${order.orderNumber}`,
      intro: `Hi ${order.customerName}, a refund for order ${order.orderNumber} (${formatMoneyGbp(order.totalMinorUnits)}) has been processed.${reason ? ` Note: ${reason}.` : ''}`,
    },
  };

  const cfg = map[newStatus];
  if (!cfg) return null;

  const html = renderOrderLayout({
    preheader: cfg.subject,
    badge: cfg.badge,
    heading: cfg.heading,
    intro: cfg.intro,
    bodyHtml: renderOrderItemsTable(order),
  });

  const text = `${cfg.heading}\n\n${cfg.intro}\nTotal: ${formatMoneyGbp(order.totalMinorUnits)}\nSupport: info@sillyfarms.co.uk`;

  return {
    templateName: cfg.templateName,
    subject: sanitizeEmailHeader(`${cfg.subject} — Silly Farms UK`),
    html,
    text,
  };
}
