import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import http from 'node:http';
import test from 'node:test';
import { hashPassword, validatePasswordStrength, verifyPassword } from '../server/auth/password.ts';
import { hasPermission } from '../server/auth/rbac.ts';
import { constantTimeTokenMatch, generateSessionTokens, parseCookieHeader } from '../server/auth/session.ts';
import { inArray } from 'drizzle-orm';
import { closeDbPool, getDb } from '../server/db/client.ts';
import { contactSubmissions } from '../server/db/schema/contact.ts';
import { createApiApp } from '../server/index.ts';
import { verifyResendWebhookPayload } from '../server/routes/webhooks.ts';
import { evaluateComplianceDecision } from '../server/services/complianceRules.ts';
import { storePrivateDocumentBuffer } from '../server/services/documentStorage.ts';
import type { EmailProvider } from '../server/services/email/emailProvider.ts';
import { EmailService } from '../server/services/email/emailService.ts';
import {
  buildContactAcknowledgementEmail,
  FUTURE_ORDER_TEMPLATE_BLUEPRINTS,
} from '../server/services/email/templates/index.ts';
import {
  checkPersistentRateLimit,
  clearMemoryRateLimitsForTests,
  recordRateLimitFailure,
  resetPersistentRateLimit,
} from '../server/services/rateLimiter.ts';
import { resolveDocumentStorageAdapter } from '../server/services/storage/documentStorage.ts';
import { evaluateProductLaunchEligibility } from '../src/utils/compliance.ts';
import { PLACEHOLDER_PRODUCTS } from '../src/data/mockCatalogue.ts';

function signTestWebhookPayload(
  secret: string,
  svixId: string,
  svixTimestamp: string,
  rawPayload: string
): string {
  const secretBytes = Buffer.from(secret.replace(/^whsec_/, ''), 'base64');
  const signedContent = `${svixId}.${svixTimestamp}.${rawPayload}`;
  const sig = crypto
    .createHmac('sha256', secretBytes)
    .update(signedContent)
    .digest('base64');
  return `v1,${sig}`;
}

test('Password hashing uses scrypt and verifies timing-safely', () => {
  const weak = validatePasswordStrength('short');
  assert.equal(weak.valid, false);

  const strong = validatePasswordStrength('SillyFarmsUK!2026');
  assert.equal(strong.valid, true);

  const hash = hashPassword('SillyFarmsUK!2026');
  assert.ok(hash.startsWith('scrypt$'));
  assert.equal(verifyPassword('SillyFarmsUK!2026', hash), true);
  assert.equal(verifyPassword('WrongPassword!2026', hash), false);
});

test('Session and CSRF token helpers generate verifiable hashes', () => {
  const tokens = generateSessionTokens();
  assert.equal(constantTimeTokenMatch(tokens.rawSessionToken, tokens.sessionTokenHash), true);
  assert.equal(constantTimeTokenMatch(tokens.rawCsrfToken, tokens.csrfTokenHash), true);
  assert.equal(constantTimeTokenMatch('tampered-token', tokens.csrfTokenHash), false);

  const parsed = parseCookieHeader('sf_admin_session=abc123; theme=light');
  assert.equal(parsed.sf_admin_session, 'abc123');
});

test('RBAC matrix enforces strict role separation across admin permissions', () => {
  assert.equal(hasPermission('SUPER_ADMIN', 'users:manage'), true);
  assert.equal(hasPermission('ADMIN', 'users:manage'), false);
  assert.equal(hasPermission('COMPLIANCE_REVIEWER', 'compliance:review'), true);
  assert.equal(hasPermission('COMPLIANCE_REVIEWER', 'products:write'), false);
  assert.equal(hasPermission('CATALOGUE_MANAGER', 'products:write'), true);
  assert.equal(hasPermission('CATALOGUE_MANAGER', 'compliance:review'), false);
  assert.equal(hasPermission('SUPPORT', 'audit:read'), false);
});

test('Compliance decision engine enforces controlled-substance hard-block, role separation, supplier verification, and document gates', () => {
  const baseInput = {
    requestedStatus: 'APPROVED' as const,
    reviewerId: 'reviewer-1',
    productCreatedBy: 'creator-2',
    containsControlledSubstance: false,
    supplierVerificationStatus: 'VERIFIED',
    documentCount: 1,
    verifiedOrPresentDocumentCount: 1,
    ingredientsVerified: true,
    supplierVerified: true,
    documentationVerified: true,
    allergenInformationVerified: true,
    legalClassificationVerified: true,
    regulatoryBasisReference: 'UK Food Information Regulations 2014',
    reviewNotes: 'All supplier, allergen, and specification evidence verified.',
    explicitConfirmation: true,
  };

  // 1. Controlled substance hard-block
  const controlled = evaluateComplianceDecision({
    ...baseInput,
    containsControlledSubstance: true,
  });
  assert.equal(controlled.allowed, false);
  assert.equal(controlled.rejectionCode, 'CONTROLLED_SUBSTANCE_PROHIBITED');
  assert.equal(controlled.resultingProductStatus, 'BLOCKED');

  // 2. Role separation (creator cannot approve own product)
  const selfApprove = evaluateComplianceDecision({
    ...baseInput,
    productCreatedBy: 'reviewer-1',
  });
  assert.equal(selfApprove.allowed, false);
  assert.equal(selfApprove.rejectionCode, 'ROLE_SEPARATION_REQUIRED');

  // 3. Unverified supplier blocked
  const unverifiedSupplier = evaluateComplianceDecision({
    ...baseInput,
    supplierVerificationStatus: 'PENDING',
  });
  assert.equal(unverifiedSupplier.allowed, false);
  assert.equal(unverifiedSupplier.rejectionCode, 'MISSING_SUPPLIER_VERIFICATION');

  // 4. Missing documentation blocked
  const missingDocs = evaluateComplianceDecision({
    ...baseInput,
    documentCount: 0,
    verifiedOrPresentDocumentCount: 0,
  });
  assert.equal(missingDocs.allowed, false);
  assert.equal(missingDocs.rejectionCode, 'MISSING_DOCUMENTATION');

  // 5. Missing explicit confirmation blocked
  const noConfirm = evaluateComplianceDecision({
    ...baseInput,
    explicitConfirmation: false,
  });
  assert.equal(noConfirm.allowed, false);
  assert.equal(noConfirm.rejectionCode, 'CONFIRMATION_REQUIRED');

  // 6. Complete evidence succeeds
  const validApproval = evaluateComplianceDecision(baseInput);
  assert.equal(validApproval.allowed, true);
  assert.equal(validApproval.resultingComplianceStatus, 'APPROVED');
});

test('Private document storage rejects unsupported MIME types, spoofed magic bytes, and production local fallback', () => {
  assert.throws(
    () =>
      storePrivateDocumentBuffer({
        originalFilename: 'script.js',
        mimeType: 'application/javascript',
        base64Content: Buffer.from('console.log(1)').toString('base64'),
      }),
    /Unsupported document MIME type/
  );

  assert.throws(
    () =>
      storePrivateDocumentBuffer({
        originalFilename: 'fake.pdf',
        mimeType: 'application/pdf',
        base64Content: Buffer.from('NOT_A_REAL_PDF_HEADER').toString('base64'),
      }),
    /binary signature/
  );

  // Production / Vercel runtime MUST fail closed instead of falling back to local filesystem
  assert.throws(
    () =>
      resolveDocumentStorageAdapter({
        isProduction: true,
        isVercel: false,
        blobReadWriteToken: null,
      }),
    /Local filesystem fallback is disabled in production/
  );

  assert.throws(
    () =>
      resolveDocumentStorageAdapter({
        isProduction: false,
        isVercel: true,
        blobReadWriteToken: null,
      }),
    /Local filesystem fallback is disabled in production/
  );

  const blobAdapter = resolveDocumentStorageAdapter({
    isProduction: true,
    isVercel: true,
    blobReadWriteToken: 'vercel_blob_rw_unit_test_placeholder',
  });
  assert.equal(blobAdapter.adapterName, 'vercel-blob');
});

test('EmailService escapes content, disables safely when inactive, blocks order templates, and honors mocked provider results', async () => {
  const rendered = buildContactAcknowledgementEmail({
    submissionId: 'sub-123',
    name: 'Alice <script>alert(1)</script>',
    subject: 'Enquiry\r\nBcc:attacker@example.com',
  });
  assert.equal(rendered.html.includes('<script>'), false);
  assert.equal(rendered.subject.includes('\r'), false);
  assert.equal(rendered.subject.includes('\n'), false);

  const disabledService = new EmailService({ notificationsEnabled: false });
  const disabledOutcome = await disabledService.sendTransactionalEmail({
    to: 'visitor@example.co.uk',
    templateName: 'contact_acknowledgement',
    idempotencyKey: 'test-disabled-1',
    subject: rendered.subject,
    html: rendered.html,
    text: rendered.text,
  });
  assert.equal(disabledOutcome.status, 'DISABLED');
  assert.equal(disabledOutcome.provider, 'mock-disabled');

  const fakeProvider: EmailProvider = {
    providerName: 'resend',
    isConfigured: () => true,
    async send() {
      return {
        outcome: 'PROVIDER_ACCEPTED',
        provider: 'resend',
        providerMessageId: 're_mock_msg_001',
        errorCode: null,
        errorMessage: null,
      };
    },
  };

  const activeService = new EmailService({
    notificationsEnabled: true,
    provider: fakeProvider,
  });

  // Order blueprints remain strictly blocked even when email notifications are enabled
  const orderTemplate = FUTURE_ORDER_TEMPLATE_BLUEPRINTS.buildOrderConfirmationTemplate({
    orderReference: 'SF-0001',
    customerName: 'Alice',
    totalGbpFormatted: '£24.00',
  });
  const blockedOrderOutcome = await activeService.sendTransactionalEmail({
    to: 'visitor@example.co.uk',
    templateName: 'order_confirmation',
    idempotencyKey: 'test-order-blocked-1',
    subject: orderTemplate.subject,
    html: orderTemplate.html,
    text: orderTemplate.text,
  });
  assert.equal(blockedOrderOutcome.status, 'DISABLED');
  assert.equal(blockedOrderOutcome.errorCode, 'ORDER_EMAILS_INACTIVE_IN_PREVIEW');

  // Active template calls mocked provider and reports PROVIDER_ACCEPTED (never claims final delivery)
  const acceptedOutcome = await activeService.sendTransactionalEmail({
    to: 'visitor@example.co.uk',
    templateName: 'contact_acknowledgement',
    idempotencyKey: 'test-active-1',
    subject: rendered.subject,
    html: rendered.html,
    text: rendered.text,
  });
  assert.equal(acceptedOutcome.status, 'PROVIDER_ACCEPTED');
  assert.equal(acceptedOutcome.providerMessageId, 're_mock_msg_001');
});

test('Resend webhook signature verification rejects tampered payloads and accepts valid Svix HMAC signatures', () => {
  const testSecret = `whsec_${Buffer.from('silly-farms-test-webhook-secret-32').toString('base64')}`;
  const svixId = 'msg_test_webhook_001';
  const svixTimestamp = String(Math.floor(Date.now() / 1000));
  const payload = JSON.stringify({
    type: 'email.delivered',
    created_at: new Date().toISOString(),
    data: { email_id: 're_msg_12345' },
  });

  const validSig = signTestWebhookPayload(testSecret, svixId, svixTimestamp, payload);
  const verified = verifyResendWebhookPayload({
    rawPayload: payload,
    svixId,
    svixTimestamp,
    svixSignature: validSig,
    webhookSecret: testSecret,
  });
  assert.equal(verified.type, 'email.delivered');

  assert.throws(() =>
    verifyResendWebhookPayload({
      rawPayload: payload,
      svixId,
      svixTimestamp,
      svixSignature: 'v1,invalidSignatureBase64==',
      webhookSecret: testSecret,
    })
  );
});

test('Persistent rate limiter helper locks after repeated login failures and resets cleanly', async () => {
  clearMemoryRateLimitsForTests();
  const key = '127.0.0.1:test@sillyfarms.co.uk';

  for (let i = 1; i <= 4; i += 1) {
    const res = await recordRateLimitFailure({
      scope: 'admin_login',
      key,
      maxAttemptsBeforeLock: 5,
      windowMs: 60_000,
      lockoutMs: 60_000,
    });
    assert.equal(res.allowed, true);
  }

  const fifth = await recordRateLimitFailure({
    scope: 'admin_login',
    key,
    maxAttemptsBeforeLock: 5,
    windowMs: 60_000,
    lockoutMs: 60_000,
  });
  assert.equal(fifth.allowed, false);

  const check = await checkPersistentRateLimit('admin_login', key);
  assert.equal(check.allowed, false);

  await resetPersistentRateLimit('admin_login', key);
  const afterReset = await checkPersistentRateLimit('admin_login', key);
  assert.equal(afterReset.allowed, true);
});

test('HTTP routes enforce Preview Mode, private cache headers, contact rate limiting, webhook security, and RBAC download rejection', async () => {
  clearMemoryRateLimitsForTests();
  const placeholder = PLACEHOLDER_PRODUCTS[0];
  const eligibility = evaluateProductLaunchEligibility(
    placeholder,
    placeholder.variants[0],
    { previewMode: true }
  );
  assert.equal(eligibility.purchasable, false);
  assert.ok(eligibility.reasons.includes('PREVIEW_MODE_ACTIVE'));
  assert.ok(eligibility.reasons.includes('COMPLIANCE_NOT_APPROVED'));

  const prevWebhookSecret = process.env.RESEND_WEBHOOK_SECRET;
  const prevPreviewMode = process.env.PREVIEW_MODE;
  const testWebhookSecret = `whsec_${Buffer.from('silly-farms-http-webhook-secret1').toString('base64')}`;
  process.env.RESEND_WEBHOOK_SECRET = testWebhookSecret;
  process.env.PREVIEW_MODE = 'true';

  const app = createApiApp();
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  const port = typeof address === 'object' && address ? address.port : 0;
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    // 1. Health check exposes safe flags only
    const healthRes = await fetch(`${baseUrl}/api/health`);
    assert.equal(healthRes.status, 200);
    const healthBody = (await healthRes.json()) as Record<string, unknown>;
    assert.equal(healthBody.status, 'ok');
    assert.equal(healthBody.previewMode, true);
    assert.equal('resendApiKey' in healthBody, false);

    // 2. Preview Mode blocks checkout
    const checkoutRes = await fetch(`${baseUrl}/api/catalogue/checkout-preview`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        items: [
          {
            productId: placeholder.id,
            variantId: placeholder.variants[0].id,
            quantity: 1,
          },
        ],
      }),
    });
    assert.equal(checkoutRes.status, 403);

    // 3. Unauthenticated admin & document download fail closed with private no-store headers
    const adminRes = await fetch(`${baseUrl}/api/admin/dashboard`);
    assert.ok(adminRes.status === 401 || adminRes.status === 503);
    assert.ok((adminRes.headers.get('cache-control') ?? '').includes('no-store'));

    const docDownloadRes = await fetch(
      `${baseUrl}/api/admin/documents/00000000-0000-0000-0000-000000000001/download`
    );
    assert.ok(docDownloadRes.status === 401 || docDownloadRes.status === 503);
    assert.ok((docDownloadRes.headers.get('cache-control') ?? '').includes('no-store'));

    // 4. Public catalogue excludes unapproved items
    const pubRes = await fetch(`${baseUrl}/api/catalogue/products`);
    assert.equal(pubRes.status, 200);
    const pubBody = (await pubRes.json()) as { items: unknown[]; totalCount: number };
    assert.equal(pubBody.totalCount, 0);

    // 5. Resend webhook rejects invalid signature & missing headers
    const missingHeadersRes = await fetch(`${baseUrl}/api/webhooks/resend`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'email.delivered' }),
    });
    assert.equal(missingHeadersRes.status, 400);

    const invalidSigRes = await fetch(`${baseUrl}/api/webhooks/resend`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'svix-id': 'msg_bad_01',
        'svix-timestamp': String(Math.floor(Date.now() / 1000)),
        'svix-signature': 'v1,tampered==',
      },
      body: JSON.stringify({ type: 'email.delivered', data: { email_id: 're_1' } }),
    });
    assert.equal(invalidSigRes.status, 401);

    // 6. Contact endpoint enforces multi-request rate limiting (5 allowed, 6th returns 429)
    const testContactIp = `198.51.100.${Math.floor(1 + Math.random() * 200)}`;
    const contactIdempotencyKeys: string[] = [];
    await resetPersistentRateLimit('contact_submit', testContactIp);

    for (let i = 1; i <= 5; i += 1) {
      const idemKey = `sec-test-contact-${Date.now()}-${i}`;
      contactIdempotencyKeys.push(idemKey);
      const okRes = await fetch(`${baseUrl}/api/contact`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Forwarded-For': testContactIp,
          'Idempotency-Key': idemKey,
        },
        body: JSON.stringify({
          name: 'Test Customer',
          email: 'customer@example.co.uk',
          subject: `General enquiry ${i}`,
          message: 'Enquiring about Silly Farms UK storefront launch schedule.',
        }),
      });
      assert.ok(okRes.status === 201 || okRes.status === 202);
    }

    const throttledRes = await fetch(`${baseUrl}/api/contact`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Forwarded-For': testContactIp,
      },
      body: JSON.stringify({
        name: 'Test Customer',
        email: 'customer@example.co.uk',
        subject: 'General enquiry 6',
        message: 'Enquiring about Silly Farms UK storefront launch schedule.',
      }),
    });
    assert.equal(throttledRes.status, 429);
    assert.ok(throttledRes.headers.get('retry-after'));

    await resetPersistentRateLimit('contact_submit', testContactIp);
    const db = getDb();
    if (db && contactIdempotencyKeys.length > 0) {
      await db
        .delete(contactSubmissions)
        .where(inArray(contactSubmissions.idempotencyKey, contactIdempotencyKeys));
    }
  } finally {
    if (prevWebhookSecret === undefined) {
      delete process.env.RESEND_WEBHOOK_SECRET;
    } else {
      process.env.RESEND_WEBHOOK_SECRET = prevWebhookSecret;
    }
    if (prevPreviewMode === undefined) {
      delete process.env.PREVIEW_MODE;
    } else {
      process.env.PREVIEW_MODE = prevPreviewMode;
    }
    await new Promise<void>((resolve, reject) =>
      server.close((err) => (err ? reject(err) : resolve()))
    );
    await closeDbPool();
  }
});
