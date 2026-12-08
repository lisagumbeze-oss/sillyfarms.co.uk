import assert from 'node:assert/strict';
import http from 'node:http';
import test from 'node:test';
import { eq, inArray } from 'drizzle-orm';
import {
  closeDbPool,
  getMigrationStatus,
  isDatabaseConfigured,
  requireDb,
  verifyDatabaseConnectivity,
} from '../server/db/client.ts';
import { auditLogs } from '../server/db/schema/audit.ts';
import { productDocumentation } from '../server/db/schema/documents.ts';
import { products } from '../server/db/schema/products.ts';
import { suppliers } from '../server/db/schema/suppliers.ts';
import { adminUsers } from '../server/db/schema/users.ts';
import { runMigrations } from '../server/db/migrate.ts';
import {
  bootstrapFirstSuperAdmin,
  countAdminUsers,
  createAdminUserAccount,
  listAuditLogs,
} from '../server/db/repositories/adminRepository.ts';
import {
  submitComplianceDecision,
  uploadPrivateProductDocument,
} from '../server/db/repositories/complianceRepository.ts';
import {
  checkProductEligibilityInDb,
  createAdminProduct,
  updateAdminProduct,
} from '../server/db/repositories/productRepository.ts';
import {
  createSupplier,
  updateSupplier,
} from '../server/db/repositories/supplierRepository.ts';
import { contactSubmissions } from '../server/db/schema/contact.ts';
import { emailDeliveryLogs } from '../server/db/schema/emailLogs.ts';
import { adminSessions } from '../server/db/schema/sessions.ts';
import { hashToken } from '../server/auth/session.ts';
import { createApiApp } from '../server/index.ts';
import { recordVerifiedResendWebhookEvent } from '../server/routes/webhooks.ts';
import {
  checkPersistentRateLimit,
  recordRateLimitFailure,
  resetPersistentRateLimit,
} from '../server/services/rateLimiter.ts';

const dbConfigured = isDatabaseConfigured();

test(
  'PostgreSQL connectivity, migrations, transactions, repositories, auth, contact, email logs, webhooks, rate limits, and private downloads',
  { skip: !dbConfigured ? 'DATABASE_URL is not configured in this environment.' : false },
  async () => {
    const conn = await verifyDatabaseConnectivity();
    assert.equal(conn.connected, true);

    await runMigrations();

    const migrationStatus = await getMigrationStatus();
    assert.ok(migrationStatus.appliedCount >= 2);

    const db = requireDb();
    const app = createApiApp();
    const server = http.createServer(app);
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const address = server.address();
    const port = typeof address === 'object' && address ? address.port : 0;
    const baseUrl = `http://127.0.0.1:${port}`;

    const createdUserIds: string[] = [];
    const createdSupplierIds: string[] = [];
    const createdProductIds: string[] = [];
    const createdDocIds: string[] = [];
    const createdContactKeys: string[] = [];
    const createdProviderMsgIds: string[] = [];

    try {
      // 1. Ensure a SUPER_ADMIN exists or bootstrap one
      const existingUsers = await countAdminUsers();
      let superAdminId: string;
      const reviewerEmail = `reviewer.${Date.now()}@sillyfarms.co.uk`;

      if (existingUsers === 0) {
        const superAdmin = await bootstrapFirstSuperAdmin({
          fullName: 'Test Super Admin',
          email: `super.${Date.now()}@sillyfarms.co.uk`,
          password: 'TestSuperAdmin!2026',
        });
        superAdminId = superAdmin.id;
        createdUserIds.push(superAdmin.id);
      } else {
        const rows = (await db.query.adminUsers?.findMany?.()) ?? [];
        superAdminId = rows[0]?.id ?? '';
      }

      const reviewer = await createAdminUserAccount({
        fullName: 'Test Reviewer',
        email: reviewerEmail,
        password: 'TestReviewer!2026',
        role: 'COMPLIANCE_REVIEWER',
        actorUserId: superAdminId,
        actorEmail: 'test-runner',
      });
      createdUserIds.push(reviewer.id);

      const managerEmail = `manager.${Date.now()}@sillyfarms.co.uk`;
      const manager = await createAdminUserAccount({
        fullName: 'Test Manager',
        email: managerEmail,
        password: 'TestManager!2026',
        role: 'CATALOGUE_MANAGER',
        actorUserId: superAdminId,
        actorEmail: 'test-runner',
      });
      createdUserIds.push(manager.id);

      // 2. Verify transaction rollback guarantees
      const rollbackKey = `rollback-test-${Date.now()}`;
      await assert.rejects(() =>
        db.transaction(async (tx) => {
          await tx.insert(contactSubmissions).values({
            name: 'Rollback User',
            email: 'rollback@example.co.uk',
            subject: 'Should roll back',
            message: 'Transaction rollback verification test payload.',
            idempotencyKey: rollbackKey,
          });
          throw new Error('Intentional transaction failure');
        })
      );
      const rolledBackRows = await db
        .select()
        .from(contactSubmissions)
        .where(eq(contactSubmissions.idempotencyKey, rollbackKey));
      assert.equal(rolledBackRows.length, 0);

      // 3. Reject unauthenticated, invalid, and expired sessions
      const unauthRes = await fetch(`${baseUrl}/api/admin/dashboard`);
      assert.equal(unauthRes.status, 401);

      const invalidCookieRes = await fetch(`${baseUrl}/api/admin/dashboard`, {
        headers: { Cookie: 'sf_admin_session=invalid-random-token' },
      });
      assert.equal(invalidCookieRes.status, 401);

      const expiredToken = 'expired-test-token-' + Date.now();
      await db.insert(adminSessions).values({
        adminUserId: reviewer.id,
        sessionTokenHash: hashToken(expiredToken),
        csrfTokenHash: hashToken('csrf-expired'),
        expiresAt: new Date(Date.now() - 60_000),
      });
      const expiredRes = await fetch(`${baseUrl}/api/admin/dashboard`, {
        headers: { Cookie: `sf_admin_session=${expiredToken}` },
      });
      assert.equal(expiredRes.status, 401);

      // 4. Persistent rate limit bucket check in PostgreSQL
      const rlKey = `test-ip:rl-${Date.now()}@sillyfarms.co.uk`;
      for (let i = 1; i <= 5; i += 1) {
        await recordRateLimitFailure({
          scope: 'admin_login',
          key: rlKey,
          maxAttemptsBeforeLock: 5,
          windowMs: 60_000,
          lockoutMs: 60_000,
        });
      }
      const locked = await checkPersistentRateLimit('admin_login', rlKey);
      assert.equal(locked.allowed, false);
      assert.equal(locked.storage, 'postgres');
      await resetPersistentRateLimit('admin_login', rlKey);

      // 5. Login security, independent app rate limit persistence, CSRF, admin routes, and logout invalidation
      const badLogin = await fetch(`${baseUrl}/api/admin/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: managerEmail,
          password: 'WrongPassword!999',
        }),
      });
      assert.equal(badLogin.status, 401);

      // Simulate an independent serverless instance enforcing persistent Neon rate limits
      const secondApp = createApiApp();
      const secondServer = http.createServer(secondApp);
      await new Promise<void>((resolve) => secondServer.listen(0, '127.0.0.1', resolve));
      const secondAddr = secondServer.address();
      const secondPort = typeof secondAddr === 'object' && secondAddr ? secondAddr.port : 0;
      const secondBaseUrl = `http://127.0.0.1:${secondPort}`;
      const rlLoginIp = '198.51.100.251';
      try {
        for (let i = 0; i < 5; i += 1) {
          const failRes = await fetch(`${baseUrl}/api/admin/auth/login`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'X-Forwarded-For': rlLoginIp,
            },
            body: JSON.stringify({
              email: reviewerEmail,
              password: 'WrongPassword!999',
            }),
          });
          assert.equal(failRes.status, 401);
        }
        const blockedAcrossInvocation = await fetch(
          `${secondBaseUrl}/api/admin/auth/login`,
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'X-Forwarded-For': rlLoginIp,
            },
            body: JSON.stringify({
              email: reviewerEmail,
              password: 'TestReviewer!2026',
            }),
          }
        );
        assert.equal(blockedAcrossInvocation.status, 429);
      } finally {
        await resetPersistentRateLimit('admin_login', `${rlLoginIp}:${reviewerEmail.toLowerCase()}`);
        await resetPersistentRateLimit('admin_login', `127.0.0.1:${managerEmail.toLowerCase()}`);
        await resetPersistentRateLimit('admin_login', `::ffff:127.0.0.1:${managerEmail.toLowerCase()}`);
        await new Promise<void>((resolve, reject) =>
          secondServer.close((err) => (err ? reject(err) : resolve()))
        );
      }

      const mgrLogin = await fetch(`${baseUrl}/api/admin/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: managerEmail,
          password: 'TestManager!2026',
        }),
      });
      assert.equal(mgrLogin.status, 200);
      const mgrCookie = (mgrLogin.headers.get('set-cookie') ?? '').split(';')[0];
      const mgrBody = (await mgrLogin.json()) as { csrfToken: string };

      const rbacReject = await fetch(`${baseUrl}/api/admin/audit-logs`, {
        headers: { Cookie: mgrCookie },
      });
      assert.equal(rbacReject.status, 403);

      // Verify CSRF check blocks mutating request without X-CSRF-Token
      const csrfReject = await fetch(`${baseUrl}/api/admin/suppliers`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: mgrCookie,
        },
        body: JSON.stringify({ legalName: 'Blocked CSRF Supplier' }),
      });
      assert.equal(csrfReject.status, 403);

      // Verify DB-backed admin endpoints permitted for CATALOGUE_MANAGER
      for (const adminPath of [
        '/api/admin/dashboard',
        '/api/admin/products',
        '/api/admin/suppliers',
        '/api/admin/documents',
        '/api/admin/settings',
      ]) {
        const res = await fetch(`${baseUrl}${adminPath}`, {
          headers: { Cookie: mgrCookie },
        });
        assert.equal(res.status, 200, `Expected 200 on ${adminPath}`);
      }

      // CATALOGUE_MANAGER is blocked from compliance queue by RBAC
      const mgrComplianceReject = await fetch(`${baseUrl}/api/admin/compliance`, {
        headers: { Cookie: mgrCookie },
      });
      assert.equal(mgrComplianceReject.status, 403);

      // Verify reviewer session accesses /api/admin/compliance, then logout invalidation works
      const revLogin = await fetch(`${baseUrl}/api/admin/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: reviewerEmail,
          password: 'TestReviewer!2026',
        }),
      });
      assert.equal(revLogin.status, 200);
      const revCookie = (revLogin.headers.get('set-cookie') ?? '').split(';')[0];
      const revBody = (await revLogin.json()) as { csrfToken: string };

      const revComplianceOk = await fetch(`${baseUrl}/api/admin/compliance`, {
        headers: { Cookie: revCookie },
      });
      assert.equal(revComplianceOk.status, 200);

      const logoutRes = await fetch(`${baseUrl}/api/admin/auth/logout`, {
        method: 'POST',
        headers: {
          Cookie: revCookie,
          'X-CSRF-Token': revBody.csrfToken,
        },
      });
      assert.equal(logoutRes.status, 200);

      const postLogoutRes = await fetch(`${baseUrl}/api/admin/dashboard`, {
        headers: { Cookie: revCookie },
      });
      assert.equal(postLogoutRes.status, 401);

      // 6. Supplier creation & verification
      const supplier = await createSupplier({
        legalName: 'Test Botanical Supplier Ltd',
        country: 'United Kingdom',
        address: '10 Test Farm Lane, Bristol',
        contactName: 'Sam Patel',
        contactEmail: 'supplier@example.co.uk',
        actorUserId: manager.id,
        actorEmail: manager.email,
      });
      createdSupplierIds.push(supplier.id);
      const verifiedSupplier = await updateSupplier({
        supplierId: supplier.id,
        verificationStatus: 'VERIFIED',
        actorUserId: manager.id,
        actorEmail: manager.email,
      });

      // 7. Product creation & update
      const product = await createAdminProduct({
        supplierId: verifiedSupplier.id,
        name: 'Test Chamomile Infusion',
        slug: `test-chamomile-${Date.now()}`,
        sku: `TEST-SKU-${Date.now()}`,
        internalDescription: 'Test product created during DB integration test.',
        category: 'Pantry',
        productType: 'Herbal Tea',
        initialVariant: {
          variantName: '50g Tin',
          sku: `TEST-VAR-${Date.now()}`,
          priceMinorUnits: 1450,
        },
        actorUserId: manager.id,
        actorEmail: manager.email,
      });
      createdProductIds.push(product.id);
      await updateAdminProduct({
        productId: product.id,
        name: 'Test Chamomile Infusion Updated',
        actorUserId: manager.id,
        actorEmail: manager.email,
      });

      // 8. Missing document blocks approval; controlled substance hard-blocks
      await assert.rejects(
        () =>
          submitComplianceDecision({
            productId: product.id,
            reviewerId: reviewer.id,
            reviewerEmail: reviewer.email,
            requestedStatus: 'APPROVED',
            ingredientsVerified: true,
            supplierVerified: true,
            documentationVerified: true,
            allergenInformationVerified: true,
            legalClassificationVerified: true,
            regulatoryBasisReference: 'UK Food Info Regs 2014',
            reviewNotes: 'Attempting approval without attached document.',
            explicitConfirmation: true,
          }),
        /Missing supporting documentation/
      );

      const controlled = await createAdminProduct({
        supplierId: verifiedSupplier.id,
        name: 'Controlled Test Item',
        slug: `controlled-${Date.now()}`,
        sku: `CTRL-${Date.now()}`,
        internalDescription: 'Controlled substance test record.',
        category: 'Restricted',
        productType: 'Restricted',
        containsControlledSubstance: true,
        initialVariant: {
          variantName: 'Restricted',
          sku: `CTRL-VAR-${Date.now()}`,
          priceMinorUnits: 0,
        },
        actorUserId: manager.id,
        actorEmail: manager.email,
      });
      createdProductIds.push(controlled.id);
      assert.equal(controlled.productStatus, 'BLOCKED');

      // 9. Attach valid PDF document, download via authenticated proxy, and approve clean product
      const pdfBytes = Buffer.from('%PDF-1.4\n%Test Compliance Document\n');
      const uploadedDoc = await uploadPrivateProductDocument({
        productId: product.id,
        supplierId: verifiedSupplier.id,
        documentType: 'INGREDIENT_SPECIFICATION',
        documentReference: `SPEC-${Date.now()}`,
        issuingOrganisation: 'UK Lab Verification Ltd',
        originalFilename: 'spec.pdf',
        mimeType: 'application/pdf',
        base64Content: pdfBytes.toString('base64'),
        actorUserId: manager.id,
        actorEmail: manager.email,
      });
      createdDocIds.push(uploadedDoc.id);

      const downloadRes = await fetch(
        `${baseUrl}/api/admin/documents/${uploadedDoc.id}/download`,
        { headers: { Cookie: mgrCookie.split(';')[0] } }
      );
      assert.equal(downloadRes.status, 200);
      assert.ok((downloadRes.headers.get('cache-control') ?? '').includes('no-store'));

      const decision = await submitComplianceDecision({
        productId: product.id,
        reviewerId: reviewer.id,
        reviewerEmail: reviewer.email,
        requestedStatus: 'APPROVED',
        ingredientsVerified: true,
        supplierVerified: true,
        documentationVerified: true,
        allergenInformationVerified: true,
        legalClassificationVerified: true,
        regulatoryBasisReference: 'UK Food Information Regulations 2014',
        reviewNotes: 'All documentation, supplier, and ingredient checks passed.',
        explicitConfirmation: true,
      });
      assert.equal(decision.outcome.resultingComplianceStatus, 'APPROVED');

      // 10. Contact persistence & webhook replay protection
      const contactKey = `db-contact-${Date.now()}`;
      const dbTestIp = '198.51.100.250';
      await resetPersistentRateLimit('contact_submit', dbTestIp);
      createdContactKeys.push(contactKey);
      const contactRes = await fetch(`${baseUrl}/api/contact`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Forwarded-For': dbTestIp,
          'Idempotency-Key': contactKey,
        },
        body: JSON.stringify({
          name: 'DB Test Visitor',
          email: 'visitor@example.co.uk',
          subject: 'Database test enquiry',
          message: 'Verifying PostgreSQL contact persistence and deduplication.',
        }),
      });
      assert.equal(contactRes.status, 201);

      const dupContactRes = await fetch(`${baseUrl}/api/contact`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Forwarded-For': dbTestIp,
          'Idempotency-Key': contactKey,
        },
        body: JSON.stringify({
          name: 'DB Test Visitor',
          email: 'visitor@example.co.uk',
          subject: 'Database test enquiry',
          message: 'Verifying PostgreSQL contact persistence and deduplication.',
        }),
      });
      assert.equal(dupContactRes.status, 200);
      const dupBody = (await dupContactRes.json()) as { deduplicated: boolean };
      assert.equal(dupBody.deduplicated, true);
      await resetPersistentRateLimit('contact_submit', dbTestIp);

      const providerMsgId = `re_db_test_${Date.now()}`;
      createdProviderMsgIds.push(providerMsgId);
      await db.insert(emailDeliveryLogs).values({
        provider: 'resend',
        providerMessageId: providerMsgId,
        recipient: 'visitor@example.co.uk',
        templateName: 'contact_acknowledgement',
        idempotencyKey: `email-log-${Date.now()}`,
        deliveryStatus: 'PROVIDER_ACCEPTED',
      });
      const firstWebhook = await recordVerifiedResendWebhookEvent({
        svixId: 'svix_evt_001',
        eventType: 'email.delivered',
        providerMessageId: providerMsgId,
      });
      assert.equal(firstWebhook.duplicate, false);
      assert.equal(firstWebhook.statusUpdatedTo, 'DELIVERED');

      const replayWebhook = await recordVerifiedResendWebhookEvent({
        svixId: 'svix_evt_001',
        eventType: 'email.delivered',
        providerMessageId: providerMsgId,
      });
      assert.equal(replayWebhook.duplicate, true);

      // 11. Eligibility & Preview Mode remain enforced
      const controlledEligibility = await checkProductEligibilityInDb(controlled.id);
      assert.equal(controlledEligibility.eligible, false);
      assert.ok(
        controlledEligibility.reasons.includes('CONTROLLED_SUBSTANCE_PROHIBITED')
      );

      const checkoutBlocked = await fetch(`${baseUrl}/api/catalogue/checkout-preview`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-CSRF-Token': mgrBody.csrfToken,
        },
        body: JSON.stringify({
          items: [{ productId: controlled.id, variantId: controlled.id, quantity: 1 }],
        }),
      });
      assert.equal(checkoutBlocked.status, 403);

      // 12. Audit logs recorded
      const audits = await listAuditLogs({ page: 1, pageSize: 20 });
      assert.ok(audits.totalCount > 0);
      assert.ok(audits.items.some((entry) => entry.action === 'DOCUMENT_ACCESSED'));
    } finally {
      try {
        if (createdDocIds.length > 0) {
          await db
            .delete(productDocumentation)
            .where(inArray(productDocumentation.id, createdDocIds));
        }
        if (createdProductIds.length > 0) {
          await db.delete(products).where(inArray(products.id, createdProductIds));
        }
        if (createdSupplierIds.length > 0) {
          await db.delete(suppliers).where(inArray(suppliers.id, createdSupplierIds));
        }
        if (createdContactKeys.length > 0) {
          await db
            .delete(contactSubmissions)
            .where(inArray(contactSubmissions.idempotencyKey, createdContactKeys));
        }
        if (createdProviderMsgIds.length > 0) {
          await db
            .delete(emailDeliveryLogs)
            .where(inArray(emailDeliveryLogs.providerMessageId, createdProviderMsgIds));
        }
        if (createdUserIds.length > 0) {
          await db.delete(auditLogs).where(inArray(auditLogs.actorUserId, createdUserIds));
          await db.delete(adminUsers).where(inArray(adminUsers.id, createdUserIds));
        }
        await resetPersistentRateLimit('contact_submit', '127.0.0.1');
        await resetPersistentRateLimit('contact_submit', '::ffff:127.0.0.1');
        await resetPersistentRateLimit('contact_submit', '::1');
      } catch (cleanupErr) {
        console.warn('Test cleanup warning:', cleanupErr);
      }

      await new Promise<void>((resolve, reject) =>
        server.close((err) => (err ? reject(err) : resolve()))
      );
      await closeDbPool();
    }
  }
);
