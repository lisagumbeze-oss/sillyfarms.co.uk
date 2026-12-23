import assert from 'node:assert/strict';
import test from 'node:test';
import type { OrderRow } from '../server/db/schema/orders.ts';
import type { EmailProvider } from '../server/services/email/emailProvider.ts';
import { EmailService } from '../server/services/email/emailService.ts';
import type { EmailDispatchRequest, EmailProviderSendResult } from '../server/services/email/emailTypes.ts';
import {
  buildAdminNewOrderEmail,
  buildCustomerOrderCreatedEmail,
  buildCustomerOrderStatusEmail,
} from '../server/services/email/templates/orderTemplates.ts';

const SAMPLE_ORDER: OrderRow = {
  id: '11111111-1111-1111-1111-111111111111',
  orderNumber: 'SF-20261223-TEST01',
  idempotencyKey: 'idem-1',
  status: 'AWAITING_PAYMENT',
  paymentMethod: 'CRYPTO',
  cryptoCurrency: 'BTC',
  paymentReference: null,
  customerName: 'Alice <script>alert(1)</script>',
  customerEmail: 'alice@example.co.uk',
  customerPhone: '+447700900077',
  shippingAddressLine1: '10 Downing Street',
  shippingAddressLine2: null,
  shippingCity: 'London',
  shippingPostcode: 'SW1A 2AA',
  shippingCountry: 'United Kingdom',
  orderNotes: 'Leave at porch',
  socialProofOptOut: false,
  subtotalMinorUnits: 19990,
  bundleDiscountMinorUnits: 1500,
  cryptoDiscountMinorUnits: 925,
  shippingMinorUnits: 999,
  totalMinorUnits: 18564,
  currency: 'GBP',
  itemsJson: [
    {
      productId: '22222222-2222-2222-2222-222222222222',
      productSlug: 'milk-chocolate',
      productName: 'Milk Chocolate',
      collectionSlug: 'silly-bars',
      variantId: '33333333-3333-3333-3333-333333333333',
      variantTitle: '15 pieces per bar',
      sku: 'SF-BAR-MILK-1',
      unitPriceMinorUnits: 1999,
      quantity: 10,
      lineTotalMinorUnits: 19990,
      imageUrl: '/images/products/milk-chocolate.webp',
    },
  ],
  createdAt: new Date('2026-12-23T03:00:00Z'),
  updatedAt: new Date('2026-12-23T03:00:00Z'),
};

test('Order Email Templates: escapes HTML, renders items, and covers all statuses', () => {
  const createdCustomer = buildCustomerOrderCreatedEmail({
    order: SAMPLE_ORDER,
    paymentInstructions: {
      paymentMethod: 'CRYPTO',
      cryptoCurrency: 'BTC',
      amountGbpMinorUnits: SAMPLE_ORDER.totalMinorUnits,
      referenceToQuote: SAMPLE_ORDER.orderNumber,
      cryptoDetails: {
        currency: 'BTC',
        walletAddress: 'bc1qexampleaddress',
        discountPercent: 5,
        instructions: 'Send exact BTC.',
      },
    },
  });

  assert.equal(createdCustomer.templateName, 'order_confirmation');
  assert.ok(createdCustomer.html.includes('SF-20261223-TEST01'));
  assert.ok(createdCustomer.html.includes('£185.64'));
  assert.equal(createdCustomer.html.includes('<script>alert(1)</script>'), false);

  const createdAdmin = buildAdminNewOrderEmail(SAMPLE_ORDER);
  assert.equal(createdAdmin.templateName, 'admin_new_order');
  assert.ok(createdAdmin.subject.includes('SF-20261223-TEST01'));

  for (const st of ['PAID', 'PROCESSING', 'DISPATCHED', 'DELIVERED', 'CANCELLED', 'REFUNDED']) {
    const rendered = buildCustomerOrderStatusEmail({
      order: SAMPLE_ORDER,
      newStatus: st,
      trackingNumber: st === 'DISPATCHED' ? 'RM123456789GB' : null,
      reason: st === 'CANCELLED' ? 'Requested by customer' : null,
    });
    assert.ok(rendered, `Expected template for status ${st}`);
    assert.ok(rendered.html.includes('SF-20261223-TEST01'));
  }
});

test('EmailService: order emails are unlocked and EMAIL_TEST_RECIPIENT redirects in non-prod', async () => {
  const sent: EmailDispatchRequest[] = [];
  const mockProvider: EmailProvider = {
    providerName: 'resend',
    isConfigured: () => true,
    send: async (req): Promise<EmailProviderSendResult> => {
      sent.push(req);
      return {
        outcome: 'PROVIDER_ACCEPTED',
        provider: 'resend',
        providerMessageId: `msg_${sent.length}`,
        errorCode: null,
        errorMessage: null,
      };
    },
  };

  const prevOverride = process.env.EMAIL_TEST_RECIPIENT;
  process.env.EMAIL_TEST_RECIPIENT = 'staging-qa@sillyfarms.co.uk';
  try {
    const svc = new EmailService({ provider: mockProvider, notificationsEnabled: true });
    const res = await svc.sendTransactionalEmail({
      to: 'real.customer@example.com',
      templateName: 'payment_confirmation',
      idempotencyKey: `test-${Date.now()}`,
      subject: 'Payment confirmed',
      html: '<p>Confirmed</p>',
      text: 'Confirmed',
    });
    assert.equal(res.status, 'PROVIDER_ACCEPTED');
    assert.equal(sent.length, 1);
    assert.equal(sent[0].to, 'staging-qa@sillyfarms.co.uk');
  } finally {
    if (prevOverride === undefined) {
      delete process.env.EMAIL_TEST_RECIPIENT;
    } else {
      process.env.EMAIL_TEST_RECIPIENT = prevOverride;
    }
  }
});
