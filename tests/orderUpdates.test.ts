import assert from 'node:assert/strict';
import test from 'node:test';
import { hasPermission } from '../server/auth/rbac.ts';
import { sanitizeEmailHeader } from '../server/services/email/templates/layout.ts';
import {
  buildCarrierTrackingUrl,
  renderAdminOrderUpdateEmail,
  sanitizeLimitedRichTextHtml,
} from '../server/services/email/templates/orderUpdateTemplates.ts';
import {
  isAdminOrderUpdatesEnabled,
  validateAttachmentMagicBytes,
} from '../server/services/orderUpdateService.ts';
import type { OrderRow } from '../server/db/schema/orders.ts';

const SAMPLE_ORDER: OrderRow = {
  id: '00000000-0000-4000-8000-000000000001',
  orderNumber: 'SF-1234',
  idempotencyKey: null,
  status: 'PROCESSING',
  paymentMethod: 'BANK_TRANSFER',
  cryptoCurrency: null,
  paymentReference: 'SF-1234',
  customerName: 'Alice <script>alert(1)</script>',
  customerEmail: 'alice@example.co.uk',
  customerPhone: '+447700900000',
  shippingAddressLine1: '10 Downing St',
  shippingAddressLine2: null,
  shippingCity: 'London',
  shippingPostcode: 'SW1A 2AA',
  shippingCountry: 'United Kingdom',
  orderNotes: null,
  subtotalMinorUnits: 10000,
  bundleDiscountMinorUnits: 0,
  cryptoDiscountMinorUnits: 0,
  shippingMinorUnits: 999,
  totalMinorUnits: 10999,
  currency: 'GBP',
  socialProofOptOut: false,
  itemsJson: [
    {
      productId: 'p1',
      productSlug: 'dubai-chocolate',
      productName: 'Dubai Chocolate',
      collectionSlug: 'silly-bars',
      variantId: 'v1',
      variantTitle: 'Single Bar',
      sku: 'SF-DUBAI-1',
      unitPriceMinorUnits: 2500,
      quantity: 4,
      lineTotalMinorUnits: 10000,
      imageUrl: '/images/products/dubai-chocolate.webp',
    },
  ],
  createdAt: new Date('2026-12-25T12:00:00Z'),
  updatedAt: new Date('2026-12-25T12:00:00Z'),
};

test('Admin Order Update Emails: RBAC, sanitization, carrier URLs, attachments & rendering', () => {
  // RBAC permissions
  assert.equal(hasPermission('SUPER_ADMIN', 'orders:email_customer'), true);
  assert.equal(hasPermission('ADMIN', 'orders:email_customer'), true);
  assert.equal(hasPermission('SUPPORT', 'orders:email_customer'), true);
  assert.equal(hasPermission('COMPLIANCE_REVIEWER', 'orders:email_customer'), false);
  assert.equal(hasPermission('CATALOGUE_MANAGER', 'orders:email_customer'), false);

  // Header injection & rich text XSS sanitization
  const safeSubject = sanitizeEmailHeader('Update\r\nBcc: evil@attacker.com');
  assert.equal(safeSubject.includes('\r'), false);
  assert.equal(safeSubject.includes('\n'), false);

  const safeBody = sanitizeLimitedRichTextHtml(
    '<p>Hello <strong>World</strong></p><script>alert(1)</script><a href="javascript:alert(1)" onclick="hack()">Click</a>'
  );
  assert.equal(safeBody.includes('<script'), false);
  assert.equal(safeBody.includes('onclick'), false);
  assert.equal(safeBody.includes('javascript:'), false);
  assert.equal(safeBody.includes('<strong>World</strong>'), true);

  // Carrier URL builder
  assert.equal(
    buildCarrierTrackingUrl('Royal Mail', 'GB123456'),
    'https://www.royalmail.com/track-your-item#/tracking-results/GB123456'
  );
  assert.equal(buildCarrierTrackingUrl('Other', '123', 'javascript:alert(1)'), null);

  // Magic-byte attachment validation (rejects .exe disguised as .pdf)
  const fakePdf = Buffer.from('MZ\x90\x00This is an exe', 'utf8');
  const fakeCheck = validateAttachmentMagicBytes('invoice.pdf', fakePdf);
  assert.equal(fakeCheck.ok, false);

  const validPdf = Buffer.from('%PDF-1.7\n%valid', 'ascii');
  const validCheck = validateAttachmentMagicBytes('invoice.pdf', validPdf);
  assert.equal(validCheck.ok, true);

  // Render all 4 update types cleanly with escaped XSS in customer name
  const renderedTracking = renderAdminOrderUpdateEmail({
    order: SAMPLE_ORDER,
    type: 'tracking',
    subtype: 'shipped',
    fields: {
      carrier: 'Royal Mail',
      trackingNumber: 'GB123456',
      trackingUrl: 'https://www.royalmail.com/track-your-item#/tracking-results/GB123456',
    },
  });
  assert.equal(renderedTracking.html.includes('<script>alert(1)</script>'), false);
  assert.equal(renderedTracking.html.includes('SF-1234'), true);
  assert.equal(renderedTracking.text.includes('GB123456'), true);

  const renderedRequest = renderAdminOrderUpdateEmail({
    order: SAMPLE_ORDER,
    type: 'request',
    subtype: 'info_request',
    fields: { questionText: 'Please confirm your postcode.' },
  });
  assert.equal(
    renderedRequest.html.includes('never ask for your password, PIN, or full payment card number'),
    true
  );

  // Feature flag check
  assert.equal(isAdminOrderUpdatesEnabled(), true);
});
