import assert from 'node:assert/strict';
import http from 'node:http';
import test from 'node:test';
import { eq, inArray } from 'drizzle-orm';
import {
  closeDbPool,
  isDatabaseConfigured,
  requireDb,
  verifyDatabaseConnectivity,
} from '../server/db/client.ts';
import { runMigrations } from '../server/db/migrate.ts';
import {
  bootstrapFirstSuperAdmin,
  countAdminUsers,
  createAdminUserAccount,
} from '../server/db/repositories/adminRepository.ts';
import {
  catalogueImportBatches,
  catalogueImportItems,
} from '../server/db/schema/catalogueImport.ts';
import { auditLogs } from '../server/db/schema/audit.ts';
import { products } from '../server/db/schema/products.ts';
import { adminUsers } from '../server/db/schema/users.ts';
import { createApiApp } from '../server/index.ts';
import {
  escapeCsvCell,
  parseCatalogueCsv,
  parseCatalogueJson,
} from '../server/services/catalogueImport/importParsers.ts';
import {
  checkRobotsDisallowsPath,
  runReferenceCatalogueAudit,
} from '../server/services/catalogueImport/referenceAuditService.ts';
import { resetPersistentRateLimit } from '../server/services/rateLimiter.ts';

test('CSV and JSON parsers extract minor-unit prices, preserve currency, flag restricted botanicals, and sanitize formula-injected CSV exports', () => {
  const csv = [
    'title,category,sku,pack_size,price,currency,ingredients,image_url,coa_url',
    '"Meadow Camomile Bar",Chocolate Bars,SKU-CHM-01,85g,29.99,USD,"Cocoa butter, camomile flower",https://cdn.shopify.com/sample.jpg,https://cdn.shopify.com/coa.pdf',
    '"Botanical Magic Blend",Gummies,,60g,24.50,USD,"Psilocybin mushroom extract, sugar",https://cdn.shopify.com/magic.jpg,',
  ].join('\n');

  const parsedCsv = parseCatalogueCsv(csv);
  assert.equal(parsedCsv.errors.length, 0);
  assert.equal(parsedCsv.records.length, 2);
  assert.equal(parsedCsv.records[0].sourcePriceMinorUnits, 2999);
  assert.equal(parsedCsv.records[0].sourceCurrency, 'USD');
  assert.equal(parsedCsv.records[0].sourceSku, 'SKU-CHM-01');
  assert.equal(parsedCsv.records[0].fieldProvenance.ukSupplierEntity, 'MISSING');
  assert.equal(parsedCsv.records[1].initialLegalStatus, 'CONTROLLED_SUBSTANCE');
  assert.ok(parsedCsv.records[1].flaggedRestrictedTerms.includes('psilocybin'));

  const jsonPayload = JSON.stringify({
    products: [
      {
        id: 12345,
        handle: 'botanical-vessel',
        title: 'Conservatory Amber Vessel',
        vendor: 'Silly Farms',
        product_type: 'Clothing',
        variants: [
          { title: '500ml', sku: '', price: '19.99', available: false, option2: '500ml' },
        ],
        images: [{ src: 'https://cdn.shopify.com/vessel.jpg' }],
      },
    ],
  });
  const parsedJson = parseCatalogueJson(jsonPayload);
  assert.equal(parsedJson.errors.length, 0);
  assert.equal(parsedJson.records.length, 1);
  assert.equal(parsedJson.records[0].sourcePriceMinorUnits, 1999);
  assert.equal(parsedJson.records[0].sourceSku, null);

  assert.equal(escapeCsvCell('=CMD|calc'), "'=CMD|calc");
});

test('Reference source audit helper enforces robots.txt rules and SSRF allowlist restrictions', async () => {
  const robots = 'User-agent: *\nDisallow: /admin\nDisallow: /cart/\nAllow: /products/';
  assert.equal(checkRobotsDisallowsPath(robots, '/admin/login'), true);
  assert.equal(checkRobotsDisallowsPath(robots, '/products.json'), false);

  await assert.rejects(
    () => runReferenceCatalogueAudit('http://127.0.0.1:3000'),
    /HTTPS/
  );
  await assert.rejects(
    () => runReferenceCatalogueAudit('https://169.254.169.254/latest/meta-data/'),
    /allowlist/
  );
});

const dbConfigured = isDatabaseConfigured();

test(
  'PostgreSQL catalogue import workflow enforces mapping, dedupe, pricing, content rights, legal hard-blocks, RBAC, resumption, idempotency, rollback, and zero auto-publication',
  { skip: !dbConfigured ? 'DATABASE_URL is not configured in this environment.' : false },
  async () => {
    const conn = await verifyDatabaseConnectivity();
    assert.equal(conn.connected, true);
    await runMigrations();

    const db = requireDb();
    const prevCatalogueProvider = process.env.CATALOGUE_PROVIDER;
    process.env.CATALOGUE_PROVIDER = 'postgres';

    const app = createApiApp();
    const server = http.createServer(app);
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const address = server.address();
    const port = typeof address === 'object' && address ? address.port : 0;
    const baseUrl = `http://127.0.0.1:${port}`;

    const unique = `${Date.now()}-${Math.floor(Math.random() * 10000)}`;
    const createdUserIds: string[] = [];
    const createdBatchIds: string[] = [];
    const createdProductIds: string[] = [];

    try {
      // 1. Setup RBAC accounts
      const existingUsers = await countAdminUsers();
      let superAdminId: string;
      if (existingUsers === 0) {
        const sa = await bootstrapFirstSuperAdmin({
          fullName: 'P07 Super Admin',
          email: `p07.sa.${unique}@sillyfarms.co.uk`,
          password: 'P07SuperAdmin!2026',
        });
        superAdminId = sa.id;
        createdUserIds.push(sa.id);
      } else {
        const rows = (await db.query.adminUsers?.findMany?.()) ?? [];
        superAdminId = rows[0]?.id ?? '';
      }

      const mgrEmail = `p07.mgr.${unique}@sillyfarms.co.uk`;
      const revEmail = `p07.rev.${unique}@sillyfarms.co.uk`;
      const supEmail = `p07.sup.${unique}@sillyfarms.co.uk`;

      const mgr = await createAdminUserAccount({
        fullName: 'P07 Catalogue Manager',
        email: mgrEmail,
        password: 'P07Manager!2026',
        role: 'CATALOGUE_MANAGER',
        actorUserId: superAdminId,
        actorEmail: 'test-runner',
      });
      const rev = await createAdminUserAccount({
        fullName: 'P07 Compliance Reviewer',
        email: revEmail,
        password: 'P07Reviewer!2026',
        role: 'COMPLIANCE_REVIEWER',
        actorUserId: superAdminId,
        actorEmail: 'test-runner',
      });
      const sup = await createAdminUserAccount({
        fullName: 'P07 Support ReadOnly',
        email: supEmail,
        password: 'P07Support!2026',
        role: 'SUPPORT',
        actorUserId: superAdminId,
        actorEmail: 'test-runner',
      });
      createdUserIds.push(mgr.id, rev.id, sup.id);

      const login = async (email: string, password: string) => {
        const res = await fetch(`${baseUrl}/api/admin/auth/login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, password }),
        });
        assert.equal(res.status, 200);
        const cookie = (res.headers.get('set-cookie') ?? '').split(';')[0];
        const body = (await res.json()) as { csrfToken: string };
        return { cookie, csrfToken: body.csrfToken };
      };

      const mgrAuth = await login(mgrEmail, 'P07Manager!2026');
      const revAuth = await login(revEmail, 'P07Reviewer!2026');
      const supAuth = await login(supEmail, 'P07Support!2026');

      // 2. Upload CSV batch with idempotency key (includes 1 clean apparel/vessel item, 1 duplicate/different pack variant, and 1 psilocybin controlled item)
      const batchIdemKey = `p07-batch-idem-${unique}`;
      const csvPayload = [
        'title,handle,category,sku,pack_size,price,currency,ingredients,image_url,coa_url',
        `"Conservatory Apron Olive-${unique}",apron-olive-${unique},Clothing,APR-${unique},One Size,45.00,USD,"100% Organic Cotton",https://cdn.shopify.com/apron.jpg,`,
        `"Conservatory Apron Olive-${unique} Twin Pack",apron-olive-twin-${unique},Clothing,APR-TWIN-${unique},Twin Pack,80.00,USD,"100% Organic Cotton",https://cdn.shopify.com/apron2.jpg,`,
        `"Magic Mushroom Melt-${unique}",magic-melt-${unique},Chocolate Bars,,1 Bar,29.99,USD,"Psilocybin mushroom extract blend, cocoa butter",https://cdn.shopify.com/melt.jpg,https://cdn.shopify.com/coa-melt.pdf`,
      ].join('\n');

      // SUPPORT role blocked from uploading (RBAC)
      const supUploadReject = await fetch(`${baseUrl}/api/admin/catalogue-import/upload`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: supAuth.cookie,
          'X-CSRF-Token': supAuth.csrfToken,
        },
        body: JSON.stringify({
          batchName: `Sup Blocked ${unique}`,
          sourceWebsite: 'https://sillyfarms.co',
          sourceReference: 'sup.csv',
          format: 'CSV',
          rawContent: csvPayload,
        }),
      });
      assert.equal(supUploadReject.status, 403);

      // CATALOGUE_MANAGER uploads batch
      const uploadRes = await fetch(`${baseUrl}/api/admin/catalogue-import/upload`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: mgrAuth.cookie,
          'X-CSRF-Token': mgrAuth.csrfToken,
        },
        body: JSON.stringify({
          batchName: `Prompt07 Batch ${unique}`,
          sourceWebsite: 'https://sillyfarms.co',
          sourceReference: 'prompt07-test.csv',
          format: 'CSV',
          rawContent: csvPayload,
          defaultCurrency: 'USD',
          idempotencyKey: batchIdemKey,
        }),
      });
      assert.equal(uploadRes.status, 201);
      const uploadBody = (await uploadRes.json()) as {
        deduplicated: boolean;
        batch: { id: string; totalSourceRecords: number; blockedRecords: number };
      };
      assert.equal(uploadBody.deduplicated, false);
      assert.equal(uploadBody.batch.totalSourceRecords, 3);
      assert.equal(uploadBody.batch.blockedRecords, 1);
      const batchId = uploadBody.batch.id;
      createdBatchIds.push(batchId);

      // Idempotent duplicate batch upload returns deduplicated: true without second batch
      const dupUploadRes = await fetch(`${baseUrl}/api/admin/catalogue-import/upload`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: mgrAuth.cookie,
          'X-CSRF-Token': mgrAuth.csrfToken,
        },
        body: JSON.stringify({
          batchName: `Prompt07 Batch ${unique}`,
          sourceWebsite: 'https://sillyfarms.co',
          sourceReference: 'prompt07-test.csv',
          format: 'CSV',
          rawContent: csvPayload,
          defaultCurrency: 'USD',
          idempotencyKey: batchIdemKey,
        }),
      });
      assert.equal(dupUploadRes.status, 200);
      const dupUploadBody = (await dupUploadRes.json()) as {
        deduplicated: boolean;
        batch: { id: string };
      };
      assert.equal(dupUploadBody.deduplicated, true);
      assert.equal(dupUploadBody.batch.id, batchId);

      // 3. Inspect batch detail: verify duplicate detection, source provenance, and hard block
      const detailRes = await fetch(
        `${baseUrl}/api/admin/catalogue-import/batches/${batchId}`,
        { headers: { Cookie: mgrAuth.cookie } }
      );
      assert.equal(detailRes.status, 200);
      const detailBody = (await detailRes.json()) as {
        items: Array<{
          id: string;
          sourceProductName: string;
          sourceCurrency: string;
          sourcePriceMinorUnits: number;
          proposedUkPriceMinorUnits: number | null;
          pricingApprovalStatus: string;
          matchStatus: string;
          contentRightsStatus: string;
          legalClassificationStatus: string;
          importStatus: string;
          variants: Array<{ id: string; sourceVariantName: string }>;
          contentRights: Array<{ id: string; ownershipStatus: string }>;
        }>;
      };
      const apronItem = detailBody.items.find((i) => i.sourceProductName.startsWith('Conservatory Apron Olive-') && !i.sourceProductName.includes('Twin'));
      const twinItem = detailBody.items.find((i) => i.sourceProductName.includes('Twin Pack'));
      const magicItem = detailBody.items.find((i) => i.sourceProductName.includes('Magic Mushroom Melt'));
      assert.ok(apronItem && twinItem && magicItem);

      assert.equal(apronItem.sourceCurrency, 'USD');
      assert.equal(apronItem.proposedUkPriceMinorUnits, null);
      assert.equal(apronItem.pricingApprovalStatus, 'PENDING_REVIEW');
      assert.equal(apronItem.contentRightsStatus, 'PERMISSION_REQUIRED');
      assert.equal(twinItem.matchStatus, 'SIMILAR_PRODUCT');
      assert.equal(magicItem.legalClassificationStatus, 'CONTROLLED_SUBSTANCE');
      assert.equal(magicItem.importStatus, 'BLOCKED');

      // 4. Test configurable mapping, manual mapping, and variant reconciliation
      const mapItemRes = await fetch(
        `${baseUrl}/api/admin/catalogue-import/items/${apronItem.id}/mapping`,
        {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Cookie: mgrAuth.cookie,
            'X-CSRF-Token': mgrAuth.csrfToken,
          },
          body: JSON.stringify({
            category: 'Apparel & Vessels',
            internalDescription: 'Organic cotton workshop apron awaiting UK supplier link.',
          }),
        }
      );
      assert.equal(mapItemRes.status, 200);

      const varReconcileRes = await fetch(
        `${baseUrl}/api/admin/catalogue-import/variants/${apronItem.variants[0].id}`,
        {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Cookie: mgrAuth.cookie,
            'X-CSRF-Token': mgrAuth.csrfToken,
          },
          body: JSON.stringify({
            reconciliationStatus: 'CREATE_NEW_VARIANT',
            proposedUkPriceMinorUnits: 3499,
          }),
        }
      );
      assert.equal(varReconcileRes.status, 200);

      // 5. Price reconciliation + Content rights + Duplicate decision
      const priceRes = await fetch(
        `${baseUrl}/api/admin/catalogue-import/items/${apronItem.id}/price-review`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Cookie: mgrAuth.cookie,
            'X-CSRF-Token': mgrAuth.csrfToken,
          },
          body: JSON.stringify({
            proposedUkPriceMinorUnits: 3499,
            pricingApprovalStatus: 'APPROVED',
            reviewNotes: 'UK RRP set independently at £34.99 GBP including VAT.',
          }),
        }
      );
      assert.equal(priceRes.status, 200);

      const rightsRes = await fetch(
        `${baseUrl}/api/admin/catalogue-import/rights/${apronItem.contentRights[0].id}/review`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Cookie: mgrAuth.cookie,
            'X-CSRF-Token': mgrAuth.csrfToken,
          },
          body: JSON.stringify({
            ownershipStatus: 'OWNED',
            permissionReference: 'SF-UK-BRAND-PHOTO-2026-01',
            permissionNotes: 'Replaced with bespoke Silly Farms UK photography.',
            replacementRequired: false,
          }),
        }
      );
      assert.equal(rightsRes.status, 200);

      const resolveDupRes = await fetch(
        `${baseUrl}/api/admin/catalogue-import/items/${twinItem.id}/resolve-duplicate`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Cookie: mgrAuth.cookie,
            'X-CSRF-Token': mgrAuth.csrfToken,
          },
          body: JSON.stringify({ decision: 'SKIP_DUPLICATE' }),
        }
      );
      assert.equal(resolveDupRes.status, 200);

      // 6. RBAC separation on Legal Classification: CATALOGUE_MANAGER blocked (403); COMPLIANCE_REVIEWER allowed; controlled substance blocked from VERIFIED_LAWFUL!
      const mgrLegalReject = await fetch(
        `${baseUrl}/api/admin/catalogue-import/items/${apronItem.id}/legal-review`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Cookie: mgrAuth.cookie,
            'X-CSRF-Token': mgrAuth.csrfToken,
          },
          body: JSON.stringify({
            legalClassificationStatus: 'VERIFIED_LAWFUL',
            legalClassificationBasis: 'UK Textiles Act',
            legalReviewNotes: 'Attempting self-approval.',
          }),
        }
      );
      assert.equal(mgrLegalReject.status, 403);

      const controlledOverrideReject = await fetch(
        `${baseUrl}/api/admin/catalogue-import/items/${magicItem.id}/legal-review`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Cookie: revAuth.cookie,
            'X-CSRF-Token': revAuth.csrfToken,
          },
          body: JSON.stringify({
            legalClassificationStatus: 'VERIFIED_LAWFUL',
            legalClassificationBasis: 'Invalid override attempt',
            legalReviewNotes: 'Should fail controlled substance hard block.',
          }),
        }
      );
      assert.equal(controlledOverrideReject.status, 422);

      const revLegalApron = await fetch(
        `${baseUrl}/api/admin/catalogue-import/items/${apronItem.id}/legal-review`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Cookie: revAuth.cookie,
            'X-CSRF-Token': revAuth.csrfToken,
          },
          body: JSON.stringify({
            legalClassificationStatus: 'VERIFIED_LAWFUL',
            legalClassificationBasis: 'UK General Product Safety Regulations 2005',
            legalReviewNotes: '100% cotton apparel item; no controlled or ingestible substances.',
          }),
        }
      );
      assert.equal(revLegalApron.status, 200);

      const batchMapRes = await fetch(
        `${baseUrl}/api/admin/catalogue-import/batches/${batchId}/mapping-config`,
        {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Cookie: mgrAuth.cookie,
            'X-CSRF-Token': mgrAuth.csrfToken,
          },
          body: JSON.stringify({
            sourceFieldToInternalField: { title: 'name', category: 'category' },
            defaultCategoryMap: { Clothing: 'Apparel & Vessels' },
            preserveOriginalPayload: true,
            applyToStagedItems: false,
          }),
        }
      );
      assert.equal(batchMapRes.status, 200);

      // 7. Preflight check, explicit confirmation guard, partial resumption & idempotent re-execution
      const preflightRes = await fetch(
        `${baseUrl}/api/admin/catalogue-import/batches/${batchId}/preflight`,
        { headers: { Cookie: mgrAuth.cookie } }
      );
      assert.equal(preflightRes.status, 200);
      const preflightBody = (await preflightRes.json()) as {
        batch: { id: string };
        summary: { totalSourceRecords: number; blockedCount: number };
      };
      assert.equal(preflightBody.batch.id, batchId);
      assert.equal(preflightBody.summary.totalSourceRecords, 3);
      assert.equal(preflightBody.summary.blockedCount, 1);

      const unconfirmedExec = await fetch(
        `${baseUrl}/api/admin/catalogue-import/batches/${batchId}/execute`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Cookie: mgrAuth.cookie,
            'X-CSRF-Token': mgrAuth.csrfToken,
          },
          body: JSON.stringify({ explicitConfirmation: false }),
        }
      );
      assert.equal(unconfirmedExec.status, 422);

      // Partial batch resumption: execute ONLY apronItem first -> batchStatus = PARTIALLY_IMPORTED
      const execFirst = await fetch(
        `${baseUrl}/api/admin/catalogue-import/batches/${batchId}/execute`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Cookie: mgrAuth.cookie,
            'X-CSRF-Token': mgrAuth.csrfToken,
          },
          body: JSON.stringify({
            explicitConfirmation: true,
            itemIds: [apronItem.id],
          }),
        }
      );
      assert.equal(execFirst.status, 200);
      const execFirstBody = (await execFirst.json()) as {
        importedDraftCount: number;
        importedProductIds: string[];
      };
      assert.equal(execFirstBody.importedDraftCount, 1);
      createdProductIds.push(...execFirstBody.importedProductIds);

      const [partialBatchRow] = await db
        .select()
        .from(catalogueImportBatches)
        .where(eq(catalogueImportBatches.id, batchId));
      assert.equal(partialBatchRow.batchStatus, 'PARTIALLY_IMPORTED');

      // Resume batch for remaining items (magicItem enters as BLOCKED; apronItem idempotently skipped!)
      const execResume = await fetch(
        `${baseUrl}/api/admin/catalogue-import/batches/${batchId}/execute`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Cookie: mgrAuth.cookie,
            'X-CSRF-Token': mgrAuth.csrfToken,
          },
          body: JSON.stringify({ explicitConfirmation: true }),
        }
      );
      assert.equal(execResume.status, 200);
      const execResumeBody = (await execResume.json()) as {
        importedDraftCount: number;
        blockedCount: number;
        skippedIdempotentCount: number;
        importedProductIds: string[];
      };
      assert.equal(execResumeBody.importedDraftCount, 0);
      assert.equal(execResumeBody.blockedCount, 1);
      assert.ok(execResumeBody.skippedIdempotentCount >= 2);
      createdProductIds.push(...execResumeBody.importedProductIds);

      // 8. Verify NO imported product is APPROVED or PUBLISHED, and public catalogue remains empty (0) & zero mock fallback
      const dbProds = await db
        .select()
        .from(products)
        .where(inArray(products.id, createdProductIds));
      for (const p of dbProds) {
        assert.notEqual(p.productStatus, 'APPROVED');
        assert.notEqual(p.complianceStatus, 'APPROVED');
        assert.equal(p.publicationStatus, 'PREVIEW_ONLY');
        assert.equal(p.publicSummary, null);
        assert.equal(p.publicDescription, null);
        assert.deepEqual(p.publicImagesJson, []);
      }
      const blockedDbProd = dbProds.find((p) => p.name.includes('Magic Mushroom Melt'));
      assert.ok(blockedDbProd);
      assert.equal(blockedDbProd.productStatus, 'BLOCKED');
      assert.equal(blockedDbProd.containsControlledSubstance, true);

      const publicRes = await fetch(`${baseUrl}/api/catalogue/products`);
      assert.equal(publicRes.status, 200);
      const publicBody = (await publicRes.json()) as {
        totalCount: number;
        provider: string;
      };
      assert.equal(publicBody.provider, 'postgres');
      assert.equal(publicBody.totalCount, 0);

      // 9. Verify Reconciliation Report JSON + CSV, Dashboard metrics, and Audit History
      const reportCsvRes = await fetch(
        `${baseUrl}/api/admin/catalogue-import/batches/${batchId}/report?format=csv`,
        { headers: { Cookie: supAuth.cookie } }
      );
      assert.equal(reportCsvRes.status, 200);
      assert.ok((reportCsvRes.headers.get('content-type') ?? '').includes('text/csv'));

      const dashRes = await fetch(`${baseUrl}/api/admin/catalogue-import/dashboard`, {
        headers: { Cookie: mgrAuth.cookie },
      });
      assert.equal(dashRes.status, 200);

      const historyRes = await fetch(`${baseUrl}/api/admin/catalogue-import/history`, {
        headers: { Cookie: mgrAuth.cookie },
      });
      assert.equal(historyRes.status, 200);
      const historyBody = (await historyRes.json()) as { totalCount: number };
      assert.ok(historyBody.totalCount >= 5);

      // 10. Transaction rollback verification: aborted import transaction leaves zero orphan records
      const rollbackSlug = `p07-rollback-${unique}`;
      await assert.rejects(
        () =>
          db.transaction(async (tx) => {
            await tx.insert(products).values({
              name: `Rollback Probe ${unique}`,
              slug: rollbackSlug,
              sku: `RB-${unique}`,
              internalDescription: 'Transaction rollback probe product',
              category: 'Botanical & Pantry Review',
              productType: 'Apparel',
              productStatus: 'PENDING_REVIEW',
              complianceStatus: 'PENDING',
              publicationStatus: 'PREVIEW_ONLY',
              containsControlledSubstance: false,
            });
            await tx
              .update(catalogueImportItems)
              .set({ mappedProductId: '00000000-0000-0000-0000-000000000000' })
              .where(eq(catalogueImportItems.id, apronItem.id));
          }),
        /Failed query|foreign key/
      );
      const rollbackCheck = await db
        .select({ id: products.id })
        .from(products)
        .where(eq(products.slug, rollbackSlug));
      assert.equal(rollbackCheck.length, 0);
    } finally {
      if (prevCatalogueProvider === undefined) delete process.env.CATALOGUE_PROVIDER;
      else process.env.CATALOGUE_PROVIDER = prevCatalogueProvider;

      try {
        if (createdBatchIds.length > 0) {
          await db
            .delete(catalogueImportBatches)
            .where(inArray(catalogueImportBatches.id, createdBatchIds));
        }
        if (createdProductIds.length > 0) {
          await db.delete(products).where(inArray(products.id, createdProductIds));
        }
        if (createdUserIds.length > 0) {
          await db.delete(auditLogs).where(inArray(auditLogs.actorUserId, createdUserIds));
          await db.delete(adminUsers).where(inArray(adminUsers.id, createdUserIds));
        }
        await resetPersistentRateLimit('admin_login', '127.0.0.1');
        if (createdProductIds.length > 0) {
          const remainingProds = await db
            .select({ id: products.id })
            .from(products)
            .where(inArray(products.id, createdProductIds));
          assert.equal(remainingProds.length, 0);
        }
      } catch (cleanupErr) {
        console.warn('Prompt 07 test cleanup warning:', cleanupErr);
      }

      await new Promise<void>((resolve, reject) =>
        server.close((err) => (err ? reject(err) : resolve()))
      );
      await closeDbPool();
    }
  }
);
