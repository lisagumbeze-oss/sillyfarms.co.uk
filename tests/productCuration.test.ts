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
import { auditLogs } from '../server/db/schema/audit.ts';
import { productComplianceReviews } from '../server/db/schema/compliance.ts';
import { collections } from '../server/db/schema/collections.ts';
import { publicMediaAssets } from '../server/db/schema/media.ts';
import {
  productCollections,
  products,
  productStatusHistory,
} from '../server/db/schema/products.ts';
import { adminUsers } from '../server/db/schema/users.ts';
import { productVariants } from '../server/db/schema/variants.ts';
import { createApiApp } from '../server/index.ts';
import { isOrdinaryNonControlledProduct } from '../server/services/catalogue/catalogueEligibility.ts';
import { isSafePublicImageUrl } from '../server/services/catalogue/catalogueMapper.ts';

// Minimal valid 1x1 transparent PNG
const MINIMAL_PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

test('isOrdinaryNonControlledProduct strictly distinguishes ordinary merchandise from ingestible and controlled items', () => {
  assert.equal(
    isOrdinaryNonControlledProduct({
      name: 'Silly Lover - T-Shirt',
      category: 'Clothing',
      productType: 'Clothing',
      internalDescription: 'Imported clothing item.',
      containsControlledSubstance: false,
    }),
    true
  );

  assert.equal(
    isOrdinaryNonControlledProduct({
      name: 'Amber Glass Botanical Vessel',
      category: 'Storage Vessels',
      productType: 'Vessels',
      internalDescription: 'Airtight storage jar.',
      containsControlledSubstance: false,
    }),
    true
  );

  assert.equal(
    isOrdinaryNonControlledProduct({
      name: 'Silly Blend - Chocolate Bars',
      category: 'Chocolate Bars',
      productType: 'Chocolate Bars',
      internalDescription: 'Imported chocolate bar.',
      containsControlledSubstance: false,
    }),
    false
  );

  assert.equal(
    isOrdinaryNonControlledProduct({
      name: 'Magic Mushroom Tee',
      category: 'Clothing',
      productType: 'Clothing',
      internalDescription: 'Mentions mushroom.',
      containsControlledSubstance: false,
    }),
    false
  );

  assert.equal(
    isOrdinaryNonControlledProduct({
      name: 'Controlled Vessel',
      category: 'Storage Vessels',
      productType: 'Vessels',
      internalDescription: 'Safe vessel',
      containsControlledSubstance: true,
    }),
    false
  );
});

test('isSafePublicImageUrl blocks sillyfarms.co hotlinking and insecure schemes while allowing uploaded studio media', () => {
  assert.equal(
    isSafePublicImageUrl('https://sillyfarms.co/cdn/shop/files/example.jpg'),
    false
  );
  assert.equal(
    isSafePublicImageUrl('https://cdn.sillyfarms.co/image.png'),
    false
  );
  assert.equal(isSafePublicImageUrl('http://example.com/pic.jpg'), false);
  assert.equal(isSafePublicImageUrl('/api/media/123e4567-e89b-12d3-a456-426614174000'), true);
  assert.equal(
    isSafePublicImageUrl('https://example.public.blob.vercel-storage.com/item.webp'),
    true
  );
});

const dbConfigured = isDatabaseConfigured();

test(
  'Prompt 08 Product Curation, Media Upload, Variant Pricing, Collection Ordering & Storefront Display',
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

    const createdUserIds: string[] = [];
    const createdProductIds: string[] = [];
    const createdVariantIds: string[] = [];
    const createdMediaIds: string[] = [];
    const uniqueSuffix = `${Date.now()}-${Math.floor(Math.random() * 10000)}`;

    let snapshotClothingProduct: typeof products.$inferSelect | null = null;
    let snapshotClothingVariants: Array<typeof productVariants.$inferSelect> = [];
    let snapshotClothingColLinks: Array<typeof productCollections.$inferSelect> = [];
    let snapshotCollectionRow: typeof collections.$inferSelect | null = null;
    let snapshotCollectionLinks: Array<typeof productCollections.$inferSelect> = [];
    let historyCountBefore = 0;

    try {
      // 1. Authenticate admin session
      const existingUsers = await countAdminUsers();
      let adminEmail = `p08.super.${uniqueSuffix}@sillyfarms.co.uk`;
      const adminPassword = 'Prompt08!SecurePassword';
      let adminUserId = '';

      if (existingUsers === 0) {
        const createdAdmin = await bootstrapFirstSuperAdmin({
          fullName: 'Prompt08 Super Admin',
          email: adminEmail,
          password: adminPassword,
        });
        adminUserId = createdAdmin.id;
        createdUserIds.push(createdAdmin.id);
      } else {
        const existingAdmins = await db.select().from(adminUsers).limit(1);
        const actorId = existingAdmins[0]?.id ?? '';
        const createdAdmin = await createAdminUserAccount({
          fullName: 'Prompt08 Test Admin',
          email: adminEmail,
          password: adminPassword,
          role: 'SUPER_ADMIN',
          actorUserId: actorId,
          actorEmail: 'test-runner',
        });
        adminUserId = createdAdmin.id;
        createdUserIds.push(createdAdmin.id);
      }
      assert.ok(adminUserId);

      // Sign in via real POST /api/admin/auth/login
      const loginRes = await fetch(`${baseUrl}/api/admin/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: adminEmail, password: adminPassword }),
      });
      assert.equal(loginRes.status, 200);
      const setCookieHeader = loginRes.headers.get('set-cookie') ?? '';
      const sessionCookie = setCookieHeader.split(';')[0];
      assert.ok(sessionCookie.includes('='), 'Expected admin session cookie');
      const loginJson = (await loginRes.json()) as { csrfToken: string };
      const csrfToken = loginJson.csrfToken;
      assert.ok(csrfToken);

      const authHeaders = {
        'Content-Type': 'application/json',
        Cookie: sessionCookie,
        'X-CSRF-Token': csrfToken,
      };

      // 2. Verify imported 28 products & 37 variants appear in /api/admin/products
      const listRes = await fetch(`${baseUrl}/api/admin/products?page=1&pageSize=30`, {
        headers: { Cookie: sessionCookie },
      });
      assert.equal(listRes.status, 200);
      const listJson = (await listRes.json()) as {
        items: Array<{
          id: string;
          name: string;
          slug: string;
          category: string;
          variantCount: number;
          isOrdinaryMerchandise: boolean;
          sourcePriceMinorUnits: number | null;
          sourceCurrency: string | null;
        }>;
        availableCategories: string[];
        totalCount: number;
      };
      assert.equal(listJson.totalCount, 28);
      const totalVariantsCount = listJson.items.reduce(
        (acc, p) => acc + p.variantCount,
        0
      );
      assert.equal(totalVariantsCount, 37);

      const clothingItems = listJson.items.filter((i) => i.isOrdinaryMerchandise);
      const ingestibleItems = listJson.items.filter((i) => !i.isOrdinaryMerchandise);
      assert.equal(clothingItems.length, 3);
      assert.equal(ingestibleItems.length, 25);

      // Search & Category filter checks
      const clothingFilterRes = await fetch(
        `${baseUrl}/api/admin/products?category=Clothing&sort=name-asc`,
        { headers: { Cookie: sessionCookie } }
      );
      const clothingFilterJson = (await clothingFilterRes.json()) as {
        totalCount: number;
        items: Array<{ name: string }>;
      };
      assert.equal(clothingFilterJson.totalCount, 3);

      // 3. Ensure any of the 25 ingestibles is REJECTED from simplified publish (422 STRICT_COMPLIANCE_REQUIRED)
      const ingestibleTarget = ingestibleItems[0];
      const strictRejectRes = await fetch(
        `${baseUrl}/api/admin/products/${ingestibleTarget.id}/simplified-publish`,
        {
          method: 'POST',
          headers: authHeaders,
          body: JSON.stringify({ publish: true }),
        }
      );
      assert.equal(strictRejectRes.status, 422);
      const strictRejectJson = (await strictRejectRes.json()) as { code: string };
      assert.equal(strictRejectJson.code, 'STRICT_COMPLIANCE_REQUIRED');

      // 4. Snapshot target ordinary merchandise item ("Silly Lover - T-Shirt") before curating & testing
      const targetClothing = clothingItems[0];
      const [origProd] = await db
        .select()
        .from(products)
        .where(eq(products.id, targetClothing.id));
      snapshotClothingProduct = origProd;
      snapshotClothingVariants = await db
        .select()
        .from(productVariants)
        .where(eq(productVariants.productId, targetClothing.id));
      snapshotClothingColLinks = await db
        .select()
        .from(productCollections)
        .where(eq(productCollections.productId, targetClothing.id));
      const existingHistory = await db
        .select({ id: productStatusHistory.id })
        .from(productStatusHistory)
        .where(eq(productStatusHistory.productId, targetClothing.id));
      historyCountBefore = existingHistory.length;

      // Also snapshot the existing collections row we'll test editing
      const colsRes = await fetch(`${baseUrl}/api/admin/collections`, {
        headers: { Cookie: sessionCookie },
      });
      assert.equal(colsRes.status, 200);
      const colsJson = (await colsRes.json()) as {
        items: Array<{ id: string; slug: string; title: string; description: string }>;
      };
      assert.equal(colsJson.items.length, 3);
      const vesselsCol =
        colsJson.items.find((c) => c.slug === 'conservatory-vessels') ?? colsJson.items[0];
      const [origCol] = await db
        .select()
        .from(collections)
        .where(eq(collections.id, vesselsCol.id));
      snapshotCollectionRow = origCol;
      snapshotCollectionLinks = await db
        .select()
        .from(productCollections)
        .where(eq(productCollections.collectionId, vesselsCol.id));

      // 5. Image Upload & Anti-Hotlink Protection
      const uploadRes = await fetch(`${baseUrl}/api/admin/media/images`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          originalFilename: 'studio-tee.png',
          mimeType: 'image/png',
          base64Content: MINIMAL_PNG_BASE64,
          altText: 'Silly Lover T-Shirt studio view',
        }),
      });
      assert.equal(uploadRes.status, 201);
      const uploadJson = (await uploadRes.json()) as {
        asset: { id: string; publicUrl: string };
      };
      createdMediaIds.push(uploadJson.asset.id);
      assert.ok(uploadJson.asset.publicUrl.startsWith('/api/media/') || uploadJson.asset.publicUrl.startsWith('https://'));

      const mediaGetRes = await fetch(`${baseUrl}/api/media/${uploadJson.asset.id}`);
      assert.equal(mediaGetRes.status, 200);
      assert.equal(mediaGetRes.headers.get('content-type'), 'image/png');
      assert.equal(mediaGetRes.headers.get('x-content-type-options'), 'nosniff');

      const badMimeRes = await fetch(`${baseUrl}/api/admin/media/images`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          originalFilename: 'bad.svg',
          mimeType: 'image/svg+xml',
          base64Content: MINIMAL_PNG_BASE64,
        }),
      });
      assert.equal(badMimeRes.status, 400);

      const hotlinkRejectRes = await fetch(
        `${baseUrl}/api/admin/products/${targetClothing.id}`,
        {
          method: 'PATCH',
          headers: authHeaders,
          body: JSON.stringify({
            publicImagesJson: [
              {
                id: 'hotlink-attempt',
                url: 'https://sillyfarms.co/cdn/shop/files/forbidden.jpg',
                alt: 'Hotlink',
                isPrimary: true,
              },
            ],
          }),
        }
      );
      assert.equal(hotlinkRejectRes.status, 400);

      // 6. Curate product details, SKU, collection assignment, & uploaded image
      const curateRes = await fetch(`${baseUrl}/api/admin/products/${targetClothing.id}`, {
        method: 'PATCH',
        headers: authHeaders,
        body: JSON.stringify({
          sku: `SFUK-TEST-${uniqueSuffix.slice(-6)}`,
          publicSummary: 'Organic heavyweight cotton studio tee.',
          publicDescription:
            'Prepared exclusively for Silly Farms UK in heavyweight combed organic cotton with woven care label.',
          collectionIds: [vesselsCol.id],
          publicImagesJson: [
            {
              id: uploadJson.asset.id,
              url: uploadJson.asset.publicUrl,
              alt: 'Silly Lover T-Shirt studio view',
              isPrimary: true,
            },
          ],
        }),
      });
      assert.equal(curateRes.status, 200);

      // 7. Update variant price (GBP 29.00 = 2900 minor units) & inventory, and add a temporary extra variant
      const primaryVar = snapshotClothingVariants[0];
      assert.ok(primaryVar);
      const varPatchRes = await fetch(`${baseUrl}/api/admin/variants/${primaryVar.id}`, {
        method: 'PATCH',
        headers: authHeaders,
        body: JSON.stringify({
          priceMinorUnits: 2900,
          inventoryQuantity: 15,
          availabilityStatus: 'IN_STOCK',
          sku: `SFUK-VAR-${uniqueSuffix.slice(-6)}`,
        }),
      });
      assert.equal(varPatchRes.status, 200);

      const addVarRes = await fetch(
        `${baseUrl}/api/admin/products/${targetClothing.id}/variants`,
        {
          method: 'POST',
          headers: authHeaders,
          body: JSON.stringify({
            variantName: 'XXL (Test)',
            size: 'XXL',
            priceMinorUnits: 3100,
            inventoryQuantity: 5,
            availabilityStatus: 'IN_STOCK',
            variantStatus: 'ARCHIVED',
          }),
        }
      );
      assert.equal(addVarRes.status, 201);
      const addVarJson = (await addVarRes.json()) as { variant: { id: string } };
      createdVariantIds.push(addVarJson.variant.id);

      // 8. Simplified Publish for curated ordinary merchandise
      const pubRes = await fetch(
        `${baseUrl}/api/admin/products/${targetClothing.id}/simplified-publish`,
        {
          method: 'POST',
          headers: authHeaders,
          body: JSON.stringify({ publish: true }),
        }
      );
      assert.equal(pubRes.status, 200);

      // 9. Verify Public Storefront displays the curated published item cleanly (and excludes ARCHIVED variant)
      const pubListRes = await fetch(`${baseUrl}/api/catalogue/products`);
      assert.equal(pubListRes.status, 200);
      const pubListJson = (await pubListRes.json()) as {
        items: Array<{ slug: string }>;
        totalCount: number;
      };
      assert.ok(pubListJson.items.some((p) => p.slug === targetClothing.slug));

      const pubColRes = await fetch(
        `${baseUrl}/api/catalogue/collections/${vesselsCol.slug}`
      );
      assert.equal(pubColRes.status, 200);
      const pubColJson = (await pubColRes.json()) as {
        collection: { productCount: number };
        products: { items: Array<{ slug: string }> };
      };
      assert.ok(pubColJson.collection.productCount >= 1);
      assert.ok(
        pubColJson.products.items.some((p) => p.slug === targetClothing.slug)
      );

      const pubSearchRes = await fetch(
        `${baseUrl}/api/catalogue/search?q=${encodeURIComponent(targetClothing.name.split(' ')[0])}`
      );
      assert.equal(pubSearchRes.status, 200);
      const pubSearchJson = (await pubSearchRes.json()) as {
        items: Array<{ slug: string }>;
      };
      assert.ok(pubSearchJson.items.some((p) => p.slug === targetClothing.slug));

      const pubDetailRes = await fetch(
        `${baseUrl}/api/catalogue/products/${targetClothing.slug}`
      );
      assert.equal(pubDetailRes.status, 200);
      const pubDetailJson = (await pubDetailRes.json()) as {
        product: {
          variants: Array<{ priceMinorUnits: number; optionLabel: string }>;
          images: Array<{ url: string }>;
        };
      };
      assert.ok(
        pubDetailJson.product.variants.some((v) => v.priceMinorUnits === 2900)
      );
      assert.equal(
        pubDetailJson.product.variants.some((v) => v.optionLabel.includes('XXL')),
        false,
        'Archived variant must be hidden from public storefront'
      );
      assert.equal(pubDetailJson.product.images[0].url, uploadJson.asset.publicUrl);

      // 10. Edit Collection Metadata & Product Ordering
      const colPatchRes = await fetch(`${baseUrl}/api/admin/collections/${vesselsCol.id}`, {
        method: 'PATCH',
        headers: authHeaders,
        body: JSON.stringify({
          title: 'Conservatory & Apparel Edit',
          subtitle: 'Curated Studio Releases',
        }),
      });
      assert.equal(colPatchRes.status, 200);

      const reorderRes = await fetch(
        `${baseUrl}/api/admin/collections/${vesselsCol.id}/products`,
        {
          method: 'PUT',
          headers: authHeaders,
          body: JSON.stringify({ orderedProductIds: [targetClothing.id] }),
        }
      );
      assert.equal(reorderRes.status, 200);

      // 11. Archiving immediately hides product from storefront (404)
      const archiveRes = await fetch(
        `${baseUrl}/api/admin/products/${targetClothing.id}`,
        {
          method: 'PATCH',
          headers: authHeaders,
          body: JSON.stringify({ archiveAction: 'ARCHIVE' }),
        }
      );
      assert.equal(archiveRes.status, 200);

      const archivedStorefrontRes = await fetch(
        `${baseUrl}/api/catalogue/products/${targetClothing.slug}`
      );
      assert.equal(archivedStorefrontRes.status, 404);

      // 12. Synthetic Controlled & Ordinary product for Bulk Archive / Restore + Controlled Block checks
      const createCtrlRes = await fetch(`${baseUrl}/api/admin/products`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          name: `Test Controlled Vessel ${uniqueSuffix}`,
          slug: `test-controlled-vessel-${uniqueSuffix}`,
          sku: `P08-CTRL-${uniqueSuffix}`,
          category: 'Storage Vessels',
          productType: 'Vessels',
          internalDescription: 'Test controlled guard verification.',
          publicDescription: 'Cannot publish even if ordinary category.',
          containsControlledSubstance: true,
          initialVariant: {
            variantName: 'Default',
            sku: `P08-CTRL-V1-${uniqueSuffix}`,
            priceMinorUnits: 2000,
          },
        }),
      });
      assert.equal(createCtrlRes.status, 201);
      const ctrlJson = (await createCtrlRes.json()) as { product: { id: string } };
      createdProductIds.push(ctrlJson.product.id);

      const ctrlPublishAttempt = await fetch(
        `${baseUrl}/api/admin/products/${ctrlJson.product.id}/simplified-publish`,
        {
          method: 'POST',
          headers: authHeaders,
          body: JSON.stringify({ publish: true }),
        }
      );
      assert.equal(ctrlPublishAttempt.status, 422);

      const bulkArchRes = await fetch(`${baseUrl}/api/admin/products/bulk-archive`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          productIds: [ctrlJson.product.id],
          action: 'ARCHIVE',
        }),
      });
      assert.equal(bulkArchRes.status, 200);
      const bulkArchJson = (await bulkArchRes.json()) as { updatedCount: number };
      assert.equal(bulkArchJson.updatedCount, 1);

      const bulkRestoreRes = await fetch(`${baseUrl}/api/admin/products/bulk-archive`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          productIds: [ctrlJson.product.id],
          action: 'RESTORE',
        }),
      });
      assert.equal(bulkRestoreRes.status, 200);

      // 13. Preview Mode Checkout Guard remains 403
      const checkoutRes = await fetch(`${baseUrl}/api/catalogue/checkout-preview`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          items: [{ productId: targetClothing.id, variantId: primaryVar.id, quantity: 1 }],
        }),
      });
      assert.equal(checkoutRes.status, 403);
    } finally {
      if (prevCatalogueProvider === undefined) delete process.env.CATALOGUE_PROVIDER;
      else process.env.CATALOGUE_PROVIDER = prevCatalogueProvider;

      try {
        const cleanupDb = requireDb();

        if (createdVariantIds.length > 0) {
          await cleanupDb
            .delete(productVariants)
            .where(inArray(productVariants.id, createdVariantIds));
        }

        if (snapshotClothingProduct) {
          await cleanupDb
            .update(products)
            .set({
              sku: snapshotClothingProduct.sku,
              publicSummary: snapshotClothingProduct.publicSummary,
              publicDescription: snapshotClothingProduct.publicDescription,
              publicImagesJson: snapshotClothingProduct.publicImagesJson,
              productStatus: snapshotClothingProduct.productStatus,
              complianceStatus: snapshotClothingProduct.complianceStatus,
              publicationStatus: snapshotClothingProduct.publicationStatus,
              updatedAt: snapshotClothingProduct.updatedAt,
            })
            .where(eq(products.id, snapshotClothingProduct.id));

          for (const v of snapshotClothingVariants) {
            await cleanupDb
              .update(productVariants)
              .set({
                sku: v.sku,
                priceMinorUnits: v.priceMinorUnits,
                inventoryQuantity: v.inventoryQuantity,
                availabilityStatus: v.availabilityStatus,
                variantStatus: v.variantStatus,
                updatedAt: v.updatedAt,
              })
              .where(eq(productVariants.id, v.id));
          }

          await cleanupDb
            .delete(productCollections)
            .where(eq(productCollections.productId, snapshotClothingProduct.id));
          if (snapshotClothingColLinks.length > 0) {
            await cleanupDb.insert(productCollections).values(snapshotClothingColLinks);
          }

          const allHist = await cleanupDb
            .select()
            .from(productStatusHistory)
            .where(eq(productStatusHistory.productId, snapshotClothingProduct.id));
          if (allHist.length > historyCountBefore) {
            const extraIds = allHist
              .slice(historyCountBefore)
              .map((h) => h.id);
            if (extraIds.length > 0) {
              await cleanupDb
                .delete(productStatusHistory)
                .where(inArray(productStatusHistory.id, extraIds));
            }
          }
        }

        if (snapshotCollectionRow) {
          await cleanupDb
            .update(collections)
            .set({
              title: snapshotCollectionRow.title,
              subtitle: snapshotCollectionRow.subtitle,
              description: snapshotCollectionRow.description,
              imageUrl: snapshotCollectionRow.imageUrl,
              imageAlt: snapshotCollectionRow.imageAlt,
              updatedAt: snapshotCollectionRow.updatedAt,
            })
            .where(eq(collections.id, snapshotCollectionRow.id));

          await cleanupDb
            .delete(productCollections)
            .where(eq(productCollections.collectionId, snapshotCollectionRow.id));
          if (snapshotCollectionLinks.length > 0) {
            await cleanupDb.insert(productCollections).values(snapshotCollectionLinks);
          }
        }

        if (createdProductIds.length > 0) {
          await cleanupDb
            .delete(productComplianceReviews)
            .where(inArray(productComplianceReviews.productId, createdProductIds));
          await cleanupDb
            .delete(products)
            .where(inArray(products.id, createdProductIds));
        }

        if (createdMediaIds.length > 0) {
          await cleanupDb
            .delete(publicMediaAssets)
            .where(inArray(publicMediaAssets.id, createdMediaIds));
        }

        if (createdUserIds.length > 0) {
          await cleanupDb
            .delete(auditLogs)
            .where(inArray(auditLogs.actorUserId, createdUserIds));
          await cleanupDb
            .delete(adminUsers)
            .where(inArray(adminUsers.id, createdUserIds));
        }
      } catch (cleanupErr) {
        console.warn('Prompt 08 test cleanup warning:', cleanupErr);
      }

      await new Promise<void>((resolve, reject) =>
        server.close((err) => (err ? reject(err) : resolve()))
      );
      await closeDbPool();
    }
  }
);
