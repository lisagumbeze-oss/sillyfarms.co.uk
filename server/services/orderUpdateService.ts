import crypto from 'node:crypto';
import { and, desc, eq, gte } from 'drizzle-orm';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { getServerEnv } from '../config/env.ts';
import { requireDb } from '../db/client.ts';
import { appendAuditLog } from '../db/repositories/adminRepository.ts';
import {
  getPaymentSettings,
  updateAdminOrderStatus,
  type OrderStatus,
} from '../db/repositories/orderRepository.ts';
import { emailDeliveryLogs } from '../db/schema/emailLogs.ts';
import {
  orders,
  orderShipments,
  orderUpdates,
  type OrderRow,
  type OrderUpdateAttachmentMeta,
} from '../db/schema/orders.ts';
import { emailService } from './email/emailService.ts';
import { sanitizeEmailHeader } from './email/templates/layout.ts';
import {
  buildCarrierTrackingUrl,
  renderAdminOrderUpdateEmail,
  type OrderUpdateType,
  type RenderOrderUpdateInput,
} from './email/templates/orderUpdateTemplates.ts';

export const MAX_ATTACHMENT_BYTES = 5 * 1024 * 1024;
export const MAX_TOTAL_ATTACHMENTS_BYTES = 10 * 1024 * 1024;
export const MAX_SENDS_PER_ORDER_PER_HOUR = 10;
export const MAX_SENDS_PER_ADMIN_PER_HOUR = 60;

export function isAdminOrderUpdatesEnabled(): boolean {
  return process.env.ADMIN_ORDER_UPDATES_ENABLED !== 'false';
}

interface StoredPreview {
  readonly orderId: string;
  readonly adminUserId: string;
  readonly renderedHtmlHash: string;
  readonly subject: string;
  readonly html: string;
  readonly text: string;
  readonly templateName: ReturnType<typeof renderAdminOrderUpdateEmail>['templateName'];
  readonly type: OrderUpdateType;
  readonly subtype: string;
  readonly fields: RenderOrderUpdateInput['fields'];
  readonly note: string;
  readonly linkedStatusChange: OrderStatus | null;
  readonly expiresAt: number;
}

function getPreviewSigningKey(): string {
  const env = getServerEnv();
  return (
    env.adminBootstrapSecret ||
    env.resendWebhookSecret ||
    process.env.SESSION_SECRET ||
    'sf-preview-fallback-dev-key'
  );
}

function signPreviewPayload(payload: StoredPreview): string {
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getPreviewSigningKey())
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

function verifyPreviewToken(token: string): StoredPreview | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;
  const expectedSig = crypto
    .createHmac('sha256', getPreviewSigningKey())
    .update(encoded)
    .digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as StoredPreview;
    if (!parsed || typeof parsed.expiresAt !== 'number' || parsed.expiresAt < Date.now()) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function sha256Hex(input: string): string {
  return crypto.createHash('sha256').update(input).digest('hex');
}

export function validateAttachmentMagicBytes(
  filename: string,
  buffer: Buffer
): { ok: true; mimeType: string; safeName: string } | { ok: false; error: string } {
  const safeName = filename.replace(/[^a-zA-Z0-9._ -]/g, '_').slice(0, 100) || 'attachment';
  if (buffer.length === 0) {
    return { ok: false, error: `Attachment "${safeName}" is empty.` };
  }
  if (buffer.length > MAX_ATTACHMENT_BYTES) {
    return { ok: false, error: `Attachment "${safeName}" exceeds 5 MB limit.` };
  }

  // PDF: %PDF-
  if (buffer.subarray(0, 5).toString('ascii') === '%PDF-') {
    return { ok: true, mimeType: 'application/pdf', safeName };
  }
  // PNG: 89 50 4E 47
  if (
    buffer.length >= 4 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47
  ) {
    return { ok: true, mimeType: 'image/png', safeName };
  }
  // JPEG: FF D8 FF
  if (
    buffer.length >= 3 &&
    buffer[0] === 0xff &&
    buffer[1] === 0xd8 &&
    buffer[2] === 0xff
  ) {
    return { ok: true, mimeType: 'image/jpeg', safeName };
  }

  return {
    ok: false,
    error: `Attachment "${safeName}" failed content validation. Only valid PDF, PNG, or JPG files are permitted.`,
  };
}

export async function generateOrderSummaryPdf(order: OrderRow): Promise<Buffer> {
  const pdfDoc = await PDFDocument.create();
  const page = pdfDoc.addPage([595, 842]);
  const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const bold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  let y = 780;
  page.drawText('SILLY FARMS UK — ORDER SUMMARY', {
    x: 48,
    y,
    size: 16,
    font: bold,
    color: rgb(0.08, 0.13, 0.1),
  });
  y -= 26;
  page.drawText(`Order #: ${order.orderNumber}   |   Status: ${order.status}`, {
    x: 48,
    y,
    size: 11,
    font,
  });
  y -= 18;
  page.drawText(`Customer: ${order.customerName} (${order.customerEmail})`, {
    x: 48,
    y,
    size: 10,
    font,
  });
  y -= 16;
  page.drawText(
    `Ship to: ${order.shippingAddressLine1}, ${order.shippingCity}, ${order.shippingPostcode}, ${order.shippingCountry}`,
    { x: 48, y, size: 10, font }
  );
  y -= 28;
  page.drawText('Items:', { x: 48, y, size: 11, font: bold });
  y -= 18;

  for (const item of order.itemsJson) {
    const line = `${item.productName} (${item.variantTitle}) x${item.quantity} — £${(
      item.lineTotalMinorUnits / 100
    ).toFixed(2)}`;
    page.drawText(line.slice(0, 88), { x: 48, y, size: 10, font });
    y -= 16;
    if (y < 90) break;
  }

  y -= 12;
  page.drawText(`Total (${order.currency}): £${(order.totalMinorUnits / 100).toFixed(2)}`, {
    x: 48,
    y,
    size: 12,
    font: bold,
  });

  const bytes = await pdfDoc.save();
  return Buffer.from(bytes);
}

export interface PreviewOrderUpdateRequest {
  readonly orderId: string;
  readonly adminUserId: string;
  readonly type: OrderUpdateType;
  readonly subtype: string;
  readonly subjectOverride?: string;
  readonly note?: string;
  readonly hasAttachments?: boolean;
  readonly linkedStatusChange?: OrderStatus | null;
  readonly fields: RenderOrderUpdateInput['fields'];
}

export async function previewOrderUpdate(input: PreviewOrderUpdateRequest) {
  const db = requireDb();

  const [order] = await db
    .select()
    .from(orders)
    .where(eq(orders.id, input.orderId))
    .limit(1);

  if (!order) {
    const err = new Error('Order not found.') as Error & { status?: number };
    err.status = 404;
    throw err;
  }

  // Check if customer email previously hard-bounced
  const [bouncedLog] = await db
    .select()
    .from(emailDeliveryLogs)
    .where(
      and(
        eq(emailDeliveryLogs.recipient, order.customerEmail.toLowerCase()),
        eq(emailDeliveryLogs.deliveryStatus, 'BOUNCED')
      )
    )
    .limit(1);

  if (bouncedLog) {
    const err = new Error(
      `Recipient ${order.customerEmail} previously bounced (${bouncedLog.errorCode ?? 'BOUNCED'}). Contact the customer by phone or WhatsApp instead.`
    ) as Error & { status?: number };
    err.status = 409;
    throw err;
  }

  if (
    input.type === 'tracking' &&
    (order.status === 'CANCELLED' || order.status === 'REFUNDED')
  ) {
    const err = new Error(
      `Cannot send tracking details on a ${order.status} order.`
    ) as Error & { status?: number };
    err.status = 400;
    throw err;
  }

  const warnings: string[] = [];
  if (
    input.type === 'payment' &&
    input.subtype !== 'payment_received' &&
    (order.status === 'PAID' || order.status === 'PROCESSING' || order.status === 'DISPATCHED' || order.status === 'DELIVERED')
  ) {
    warnings.push(`Order #${order.orderNumber} is already marked ${order.status}. Confirm before sending payment instructions.`);
  }

  // Duplicate check within last 10 minutes
  const tenMinsAgo = new Date(Date.now() - 10 * 60 * 1000);
  const [recentSameType] = await db
    .select()
    .from(orderUpdates)
    .where(
      and(
        eq(orderUpdates.orderId, order.id),
        eq(orderUpdates.type, input.type),
        gte(orderUpdates.createdAt, tenMinsAgo)
      )
    )
    .orderBy(desc(orderUpdates.createdAt))
    .limit(1);

  if (recentSameType) {
    warnings.push(
      `You already sent a ${input.type} update at ${recentSameType.createdAt.toISOString()}.`
    );
  }

  // Bank-detail fraud protection check against payment_settings
  let bankDetailsDiffer = false;
  if (input.type === 'payment' && input.subtype !== 'payment_received') {
    const settings = await getPaymentSettings();
    const enteredAcct = (input.fields.accountNumber ?? '').trim();
    const enteredName = (input.fields.accountName ?? '').trim().toLowerCase();
    const storedAcct = settings.bankAccountNumber.trim();
    const storedName = settings.bankAccountName.trim().toLowerCase();
    if (
      (storedAcct && enteredAcct && enteredAcct !== storedAcct) ||
      (storedName && enteredName && enteredName !== storedName)
    ) {
      bankDetailsDiffer = true;
      warnings.push('Entered bank account details differ from your store payment settings.');
    }
  }

  const normalizedTrackingUrl =
    input.type === 'tracking' && input.fields.carrier
      ? buildCarrierTrackingUrl(
          input.fields.carrier,
          input.fields.trackingNumber ?? '',
          input.fields.trackingUrl ?? undefined
        )
      : input.fields.trackingUrl ?? null;

  const normalizedFields: RenderOrderUpdateInput['fields'] = {
    ...input.fields,
    trackingUrl: normalizedTrackingUrl,
  };

  const rendered = renderAdminOrderUpdateEmail({
    order,
    type: input.type,
    subtype: input.subtype,
    subjectOverride: input.subjectOverride,
    note: input.note,
    hasAttachments: input.hasAttachments,
    fields: normalizedFields,
  });

  const renderedHtmlHash = sha256Hex(`${rendered.subject}\n${rendered.html}`);
  const previewId = signPreviewPayload({
    orderId: order.id,
    adminUserId: input.adminUserId,
    renderedHtmlHash,
    subject: rendered.subject,
    html: rendered.html,
    text: rendered.text,
    templateName: rendered.templateName,
    type: input.type,
    subtype: input.subtype,
    fields: normalizedFields,
    note: input.note ?? '',
    linkedStatusChange: input.linkedStatusChange ?? null,
    expiresAt: Date.now() + 15 * 60 * 1000,
  });

  return {
    previewId,
    renderedHtmlHash,
    recipient: order.customerEmail,
    customerName: order.customerName,
    subject: rendered.subject,
    html: rendered.html,
    text: rendered.text,
    warnings,
    bankDetailsDiffer,
  };
}

export async function sendTestOrderUpdate(input: {
  previewId: string;
  orderId: string;
  adminUserId: string;
  adminEmail: string;
}) {
  const stored = verifyPreviewToken(input.previewId);
  if (!stored || stored.orderId !== input.orderId || stored.adminUserId !== input.adminUserId) {
    const err = new Error('Preview expired or invalid. Please preview again.') as Error & {
      status?: number;
    };
    err.status = 409;
    throw err;
  }

  const result = await emailService.sendTransactionalEmail({
    to: input.adminEmail,
    templateName: stored.templateName,
    idempotencyKey: `order-update-test:${stored.renderedHtmlHash}:${Date.now()}`,
    subject: sanitizeEmailHeader(`[TEST] ${stored.subject}`, 180),
    html: stored.html,
    text: stored.text,
  });

  const db = requireDb();
  await appendAuditLog(db, {
    actorUserId: input.adminUserId,
    actorEmail: input.adminEmail,
    action: 'ORDER_UPDATE_TEST_SENT',
    targetType: 'order',
    targetId: input.orderId,
    details: { renderedHtmlHash: stored.renderedHtmlHash, status: result.status },
    ipAddress: null,
  });

  return result;
}

export async function sendConfirmedOrderUpdate(input: {
  orderId: string;
  previewId: string;
  updateId: string;
  renderedHtmlHash: string;
  adminUserId: string;
  adminEmail: string;
  ipAddress?: string | null;
  copyToAdmin?: boolean;
  attachOrderSummaryPdf?: boolean;
  attachments?: readonly { filename: string; contentBase64: string }[];
}) {
  const db = requireDb();

  const stored = verifyPreviewToken(input.previewId);
  if (
    !stored ||
    stored.orderId !== input.orderId ||
    stored.adminUserId !== input.adminUserId ||
    stored.renderedHtmlHash !== input.renderedHtmlHash
  ) {
    const err = new Error(
      'Preview verification failed or expired. Please generate a fresh preview before sending.'
    ) as Error & { status?: number };
    err.status = 409;
    throw err;
  }

  // Idempotency check on updateId
  const [existingUpdate] = await db
    .select()
    .from(orderUpdates)
    .where(eq(orderUpdates.idempotencyKey, `manual:${input.updateId}`))
    .limit(1);

  if (existingUpdate) {
    return {
      update: existingUpdate,
      deduplicated: true,
    };
  }

  // Rate limits: 10/order/hour and 60/admin/hour
  const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000);
  const recentOrderSends = await db
    .select({ id: orderUpdates.id })
    .from(orderUpdates)
    .where(and(eq(orderUpdates.orderId, input.orderId), gte(orderUpdates.createdAt, oneHourAgo)));
  if (recentOrderSends.length >= MAX_SENDS_PER_ORDER_PER_HOUR) {
    const err = new Error('Rate limit reached for this order (max 10 updates/hour).') as Error & {
      status?: number;
    };
    err.status = 429;
    throw err;
  }

  const recentAdminSends = await db
    .select({ id: orderUpdates.id })
    .from(orderUpdates)
    .where(and(eq(orderUpdates.adminUserId, input.adminUserId), gte(orderUpdates.createdAt, oneHourAgo)));
  if (recentAdminSends.length >= MAX_SENDS_PER_ADMIN_PER_HOUR) {
    const err = new Error('Admin email rate limit reached (max 60 updates/hour).') as Error & {
      status?: number;
    };
    err.status = 429;
    throw err;
  }

  const [order] = await db
    .select()
    .from(orders)
    .where(eq(orders.id, input.orderId))
    .limit(1);
  if (!order) {
    const err = new Error('Order not found.') as Error & { status?: number };
    err.status = 404;
    throw err;
  }

  // Validate attachments (magic bytes + size caps)
  const compiledAttachments: { filename: string; content: Buffer; contentType: string }[] = [];
  const attachmentMeta: OrderUpdateAttachmentMeta[] = [];
  let totalBytes = 0;

  for (const att of input.attachments ?? []) {
    const buf = Buffer.from(att.contentBase64, 'base64');
    const valid = validateAttachmentMagicBytes(att.filename, buf);
    if (!valid.ok) {
      const err = new Error(valid.error) as Error & { status?: number };
      err.status = 400;
      throw err;
    }
    totalBytes += buf.length;
    if (totalBytes > MAX_TOTAL_ATTACHMENTS_BYTES) {
      const err = new Error('Total attachments exceed 10 MB limit.') as Error & { status?: number };
      err.status = 400;
      throw err;
    }
    compiledAttachments.push({
      filename: valid.safeName,
      content: buf,
      contentType: valid.mimeType,
    });
    attachmentMeta.push({
      name: valid.safeName,
      type: valid.mimeType,
      size: buf.length,
    });
  }

  if (input.attachOrderSummaryPdf) {
    const pdfBuf = await generateOrderSummaryPdf(order);
    const pdfName = `SillyFarms-Order-${order.orderNumber}.pdf`;
    compiledAttachments.push({
      filename: pdfName,
      content: pdfBuf,
      contentType: 'application/pdf',
    });
    attachmentMeta.push({
      name: pdfName,
      type: 'application/pdf',
      size: pdfBuf.length,
    });
  }

  // Phase 5: Optional linked status change BEFORE sending (never causes double email)
  let emailIdempotencyKey = `order-update:${order.id}:${input.updateId}`;
  if (stored.linkedStatusChange) {
    await updateAdminOrderStatus({
      orderId: order.id,
      status: stored.linkedStatusChange,
      actorUserId: input.adminUserId,
      actorEmail: input.adminEmail,
      ipAddress: input.ipAddress ?? null,
      reason: `Linked with manual ${stored.type} update`,
      trackingNumber: stored.fields.trackingNumber ?? null,
      emailMode: 'linked-update',
    });
    emailIdempotencyKey = `order:${order.id}:${stored.linkedStatusChange}:customer`;
  }

  // Send strictly to order.customerEmail
  const sendRes = await emailService.sendTransactionalEmail({
    to: order.customerEmail,
    replyTo: 'info@sillyfarms.co.uk',
    templateName: stored.templateName,
    idempotencyKey: emailIdempotencyKey,
    subject: stored.subject,
    html: stored.html,
    text: stored.text,
    attachments: compiledAttachments,
  });

  // Save structured data back to order_shipments / orders
  if (stored.type === 'tracking' && stored.fields.trackingNumber) {
    const selectedSkus = new Set(stored.fields.shippedItemSkus ?? []);
    const shippedItems =
      selectedSkus.size > 0
        ? order.itemsJson.filter((i) => selectedSkus.has(i.sku))
        : order.itemsJson;
    await db.insert(orderShipments).values({
      orderId: order.id,
      carrier: stored.fields.carrier ?? 'Other',
      trackingNumber: stored.fields.trackingNumber,
      trackingUrl: stored.fields.trackingUrl ?? null,
      shippedDate: stored.fields.shippedDate ?? null,
      estimatedDelivery: stored.fields.estimatedDelivery ?? null,
      itemsJson: shippedItems,
      createdByAdminId: input.adminUserId,
    });
  }

  if (stored.type === 'payment' && stored.fields.paymentReference) {
    await db
      .update(orders)
      .set({
        paymentReference: stored.fields.paymentReference,
        updatedAt: new Date(),
      })
      .where(eq(orders.id, order.id));
  }

  const [createdUpdate] = await db
    .insert(orderUpdates)
    .values({
      orderId: order.id,
      adminUserId: input.adminUserId,
      adminEmail: input.adminEmail,
      type: stored.type,
      subtype: stored.subtype,
      structuredFields: stored.fields as Record<string, unknown>,
      note: stored.note || null,
      subject: stored.subject,
      recipient: order.customerEmail,
      locale: 'en-GB',
      attachments: attachmentMeta,
      linkedStatusChange: stored.linkedStatusChange,
      copyToAdmin: Boolean(input.copyToAdmin),
      renderedHtmlHash: stored.renderedHtmlHash,
      renderedHtml: stored.html,
      renderedText: stored.text,
      status: sendRes.status,
      resendEmailId: sendRes.providerMessageId,
      idempotencyKey: `manual:${input.updateId}`,
      lastError: sendRes.status === 'FAILED' ? sendRes.message : null,
    })
    .returning();

  // Separate optional admin copy (never CC/BCC on customer email)
  if (input.copyToAdmin) {
    await emailService.sendTransactionalEmail({
      to: input.adminEmail,
      templateName: stored.templateName,
      idempotencyKey: `order-update-copy:${input.updateId}:${input.adminUserId}`,
      subject: sanitizeEmailHeader(`[Copy] ${stored.subject}`, 180),
      html: stored.html,
      text: stored.text,
    });
  }

  await appendAuditLog(db, {
    actorUserId: input.adminUserId,
    actorEmail: input.adminEmail,
    action: 'ORDER_UPDATE_EMAIL_SENT',
    targetType: 'order',
    targetId: order.id,
    details: {
      orderNumber: order.orderNumber,
      type: stored.type,
      subtype: stored.subtype,
      linkedStatusChange: stored.linkedStatusChange,
      copyToAdmin: Boolean(input.copyToAdmin),
      deliveryStatus: sendRes.status,
    },
    ipAddress: input.ipAddress ?? null,
  });

  return {
    update: createdUpdate,
    sendResult: sendRes,
    deduplicated: false,
  };
}

export async function listOrderCommunications(orderId: string) {
  const db = requireDb();
  const [updates, shipments, settings] = await Promise.all([
    db
      .select()
      .from(orderUpdates)
      .where(eq(orderUpdates.orderId, orderId))
      .orderBy(desc(orderUpdates.createdAt)),
    db
      .select()
      .from(orderShipments)
      .where(eq(orderShipments.orderId, orderId))
      .orderBy(desc(orderShipments.createdAt)),
    getPaymentSettings(),
  ]);

  return {
    updates,
    shipments,
    paymentDefaults: {
      bankName: 'UK Faster Payments',
      accountName: settings.bankAccountName,
      sortCode: settings.bankSortCode,
      accountNumber: settings.bankAccountNumber,
      iban: settings.bankIban,
      instructions: settings.bankInstructions,
    },
  };
}
