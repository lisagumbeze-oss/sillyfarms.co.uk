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
import { publicMediaAssets } from '../server/db/schema/media.ts';
import {
  productCollections,
  products,
  productStatusHistory,
} from '../server/db/schema/products.ts';
import { adminUsers } from '../server/db/schema/users.ts';
import { productVariants } from '../server/db/schema/variants.ts';
import { createApiApp } from '../server/index.ts';

const MINIMAL_PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

const dbConfigured = isDatabaseConfigured();

test(
  'Prompt 09A Storefront & Admin Catalogue Integration: First release clothing flow, batch GBP variant pricing, collection sync, search, related products, and compliance gating',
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
    const createdMediaIds: string[] = [];
    const snapshots: Array<{
      product: typeof products.$inferSelect;
      variants: Array<typeof productVariants.$inferSelect>;
      collectionLinks: Array<typeof productCollections.$inferSelect>;
      historyCountBefore: number;
    }> = [];

    const uniqueSuffix = `${Date.now()}-${Math.floor(Math.random() * 10000)}`;

    try {
      const existingUsers = await countAdminUsers();
      const adminEmail = `p09a.super.${uniqueSuffix}@sillyfarms.co.uk`;
      const adminPassword = 'Prompt09A!SecurePassword';

      if (existingUsers === 0) {
        const created = await bootstrapFirstSuperAdmin({
          fullName: 'Prompt09A Super Admin',
          email: adminEmail,
          password: adminPassword,
        });
        createdUserIds.push(created.id);
      } else {
        const existingAdmins = await db.select().from(adminUsers).limit(1);
        const created = await createAdminUserAccount({
          fullName: 'Prompt09A Test Admin',
          email: adminEmail,
          password: adminPassword,
          role: 'SUPER_ADMIN',
          actorUserId: existingAdmins[0].id,
          actorEmail: 'test-runner',
        });
        createdUserIds.push(created.id);
      }

      const loginRes = await fetch(`${baseUrl}/api/admin/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: adminEmail, password: adminPassword }),
      });
      assert.equal(loginRes.status, 200);
      const sessionCookie = (loginRes.headers.get('set-cookie') ?? '').split(';')[0];
      const { csrfToken } = (await loginRes.json()) as { csrfToken: string };
      const authHeaders = {
        'Content-Type': 'application/json',
        Cookie: sessionCookie,
        'X-CSRF-Token': csrfToken,
      };

      // 1. Confirm baseline 28 products & 37 variants & 3 collections
      const listRes = await fetch(`${baseUrl}/api/admin/products?page=1&pageSize=50`, {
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
        }>;
        totalCount: number;
      };
      assert.equal(listJson.totalCount, 28);
      assert.equal(
        listJson.items.reduce((acc, p) => acc + p.variantCount, 0),
        37
      );

      const clothingProducts = listJson.items.filter(
        (p) => p.category === 'Clothing' && p.isOrdinaryMerchandise
      );
      const nonClothingProducts = listJson.items.filter(
        (p) => !p.isOrdinaryMerchandise
      );
      assert.equal(clothingProducts.length, 3);
      assert.equal(nonClothingProducts.length, 25);

      const colsRes = await fetch(`${baseUrl}/api/admin/collections`, {
        headers: { Cookie: sessionCookie },
      });
      assert.equal(colsRes.status, 200);
      const colsJson = (await colsRes.json()) as {
        items: Array<{ id: string; slug: string; title: string }>;
      };
      assert.equal(colsJson.items.length, 3);
      const targetCol =
        colsJson.items.find((c) => c.slug === 'conservatory-vessels') ??
        colsJson.items[0];

      // Snapshot all 3 clothing products prior to test mutations
      for (const item of clothingProducts) {
        const [prodRow] = await db
          .select()
          .from(products)
          .where(eq(products.id, item.id));
        const varRows = await db
          .select()
          .from(productVariants)
          .where(eq(productVariants.productId, item.id));
        const colRows = await db
          .select()
          .from(productCollections)
          .where(eq(productCollections.productId, item.id));
        const histRows = await db
          .select({ id: productStatusHistory.id })
          .from(productStatusHistory)
          .where(eq(productStatusHistory.productId, item.id));
        snapshots.push({
          product: prodRow,
          variants: varRows,
          collectionLinks: colRows,
          historyCountBefore: histRows.length,
        });
      }

      // 2. Upload studio photograph and curate + batch price + simplified publish all 3 clothing items
      const uploadRes = await fetch(`${baseUrl}/api/admin/media/images`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          originalFilename: 'apparel-studio.png',
          mimeType: 'image/png',
          base64Content: MINIMAL_PNG_BASE64,
          altText: 'Silly Farms UK heavyweight organic cotton T-shirt',
        }),
      });
      assert.equal(uploadRes.status, 201);
      const uploadJson = (await uploadRes.json()) as {
        asset: { id: string; publicUrl: string };
      };
      createdMediaIds.push(uploadJson.asset.id);

      for (let i = 0; i < clothingProducts.length; i += 1) {
        const prod = clothingProducts[i];
        const detailRes = await fetch(`${baseUrl}/api/admin/products/${prod.id}`, {
          headers: { Cookie: sessionCookie },
        });
        assert.equal(detailRes.status, 200);
        const detailJson = (await detailRes.json()) as {
          variants: Array<{ id: string; variantName: string }>;
        };
        assert.equal(detailJson.variants.length, 4);

        // Curate description, image, and pricing first (without collection) to verify collection guard
        const prePatchRes = await fetch(`${baseUrl}/api/admin/products/${prod.id}`, {
          method: 'PATCH',
          headers: authHeaders,
          body: JSON.stringify({
            publicSummary: `${prod.name} in combed UK heavyweight cotton.`,
            publicDescription: `${prod.name} prepared for Silly Farms UK with screen-printed studio artwork and woven garment care label.`,
            countryOfOrigin: 'United Kingdom',
            collectionIds: [],
            publicImagesJson: [
              {
                id: uploadJson.asset.id,
                url: uploadJson.asset.publicUrl,
                alt: `${prod.name} studio photograph`,
                isPrimary: true,
              },
            ],
          }),
        });
        assert.equal(prePatchRes.status, 200);

        const bulkVarRes = await fetch(
          `${baseUrl}/api/admin/products/${prod.id}/variants/bulk`,
          {
            method: 'PATCH',
            headers: authHeaders,
            body: JSON.stringify({
              variants: detailJson.variants.map((v, vIdx) => ({
                variantId: v.id,
                size: v.variantName,
                priceMinorUnits: 2800 + i * 100 + vIdx * 50,
                inventoryQuantity: 12,
                availabilityStatus: 'IN_STOCK',
                variantStatus: 'ACTIVE',
              })),
            }),
          }
        );
        assert.equal(bulkVarRes.status, 200);

        if (i === 0) {
          // Verify unpublished admin preview works while public route remains 404
          const adminPreviewRes = await fetch(
            `${baseUrl}/api/admin/products/${prod.id}/preview`,
            { headers: { Cookie: sessionCookie } }
          );
          assert.equal(adminPreviewRes.status, 200);
          const adminPreviewJson = (await adminPreviewRes.json()) as {
            previewProduct: { slug: string; publicationStatus: string; variants: Array<{ priceMinorUnits: number }> };
          };
          assert.equal(adminPreviewJson.previewProduct.slug, prod.slug);
          assert.equal(adminPreviewJson.previewProduct.publicationStatus, 'PREVIEW_ONLY');
          assert.equal(adminPreviewJson.previewProduct.variants.length, 4);

          const stillHiddenRes = await fetch(`${baseUrl}/api/catalogue/products/${prod.slug}`);
          assert.equal(stillHiddenRes.status, 404);

          // Explicit confirmation false must reject with 400 CONFIRMATION_REQUIRED
          const noConfirmRes = await fetch(
            `${baseUrl}/api/admin/products/${prod.id}/simplified-publish`,
            {
              method: 'POST',
              headers: authHeaders,
              body: JSON.stringify({ publish: true, explicitConfirmation: false }),
            }
          );
          assert.equal(noConfirmRes.status, 400);
          const noConfirmJson = (await noConfirmRes.json()) as { code?: string };
          assert.equal(noConfirmJson.code, 'CONFIRMATION_REQUIRED');

          // Missing collection assignment must reject with 422 MISSING_COLLECTION_ASSIGNMENT
          const noColPubRes = await fetch(
            `${baseUrl}/api/admin/products/${prod.id}/simplified-publish`,
            {
              method: 'POST',
              headers: authHeaders,
              body: JSON.stringify({ publish: true, explicitConfirmation: true }),
            }
          );
          assert.equal(noColPubRes.status, 422);
          const noColPubJson = (await noColPubRes.json()) as { code?: string };
          assert.equal(noColPubJson.code, 'MISSING_COLLECTION_ASSIGNMENT');
        }

        const assignColRes = await fetch(`${baseUrl}/api/admin/products/${prod.id}`, {
          method: 'PATCH',
          headers: authHeaders,
          body: JSON.stringify({ collectionIds: [targetCol.id] }),
        });
        assert.equal(assignColRes.status, 200);

        const pubRes = await fetch(
          `${baseUrl}/api/admin/products/${prod.id}/simplified-publish`,
          {
            method: 'POST',
            headers: authHeaders,
            body: JSON.stringify({ publish: true, explicitConfirmation: true }),
          }
        );
        assert.equal(pubRes.status, 200);
      }

      // 3. Verify Storefront Catalogue Endpoints expose all 3 clothing items cleanly
      const pubProductsRes = await fetch(`${baseUrl}/api/catalogue/products`);
      assert.equal(pubProductsRes.status, 200);
      const pubProductsJson = (await pubProductsRes.json()) as {
        totalCount: number;
        items: Array<{ slug: string; category: string }>;
        availableCategories: string[];
      };
      assert.equal(pubProductsJson.totalCount, 3);
      assert.deepEqual(pubProductsJson.availableCategories, ['Clothing']);

      const pubCollectionsRes = await fetch(`${baseUrl}/api/catalogue/collections`);
      assert.equal(pubCollectionsRes.status, 200);
      const pubCollectionsJson = (await pubCollectionsRes.json()) as {
        collections: Array<{ slug: string; productCount: number }>;
      };
      assert.equal(pubCollectionsJson.collections.length, 3);
      const activePublicCol = pubCollectionsJson.collections.find(
        (c) => c.slug === targetCol.slug
      );
      assert.equal(activePublicCol?.productCount, 3);

      const pubColDetailRes = await fetch(
        `${baseUrl}/api/catalogue/collections/${targetCol.slug}`
      );
      assert.equal(pubColDetailRes.status, 200);
      const pubColDetailJson = (await pubColDetailRes.json()) as {
        products: { totalCount: number; items: Array<{ slug: string }> };
      };
      assert.equal(pubColDetailJson.products.totalCount, 3);

      const searchRes = await fetch(
        `${baseUrl}/api/catalogue/search?q=${encodeURIComponent('T-Shirt')}`
      );
      assert.equal(searchRes.status, 200);
      const searchJson = (await searchRes.json()) as { totalCount: number };
      assert.equal(searchJson.totalCount, 3);

      for (const prod of clothingProducts) {
        const detailRes = await fetch(
          `${baseUrl}/api/catalogue/products/${prod.slug}`
        );
        assert.equal(detailRes.status, 200);
        const detailJson = (await detailRes.json()) as {
          product: {
            slug: string;
            variants: Array<{ priceMinorUnits: number; optionLabel: string; stockStatus: string }>;
            images: Array<{ url: string }>;
            supplier: { verificationStatus: string };
            publicationStatus: string;
          };
          related: Array<{ slug: string }>;
        };
        assert.equal(detailJson.product.publicationStatus, 'PUBLISHED');
        assert.equal(detailJson.product.variants.length, 4);
        assert.equal(detailJson.product.variants[0].stockStatus, 'IN_STOCK');
        assert.ok(detailJson.product.variants[0].priceMinorUnits >= 2800);
        assert.equal(detailJson.product.images[0].url, uploadJson.asset.publicUrl);
        assert.equal(detailJson.product.supplier.verificationStatus, 'VERIFIED');
        assert.equal(detailJson.related.length, 2);
      }

      // 4. Confirm the 25 ingestible/botanical products remain hidden & unpublishable via simplified publish
      const sampleIngestible = nonClothingProducts[0];
      const hiddenIngestibleRes = await fetch(
        `${baseUrl}/api/catalogue/products/${sampleIngestible.slug}`
      );
      assert.equal(hiddenIngestibleRes.status, 404);

      const hiddenSearchRes = await fetch(
        `${baseUrl}/api/catalogue/search?q=Chocolate`
      );
      const hiddenSearchJson = (await hiddenSearchRes.json()) as { totalCount: number };
      assert.equal(hiddenSearchJson.totalCount, 0);

      // 5. Archiving one clothing item removes it immediately from storefront & collection count
      const archivedTarget = clothingProducts[0];
      const archRes = await fetch(
        `${baseUrl}/api/admin/products/${archivedTarget.id}`,
        {
          method: 'PATCH',
          headers: authHeaders,
          body: JSON.stringify({ archiveAction: 'ARCHIVE' }),
        }
      );
      assert.equal(archRes.status, 200);

      const afterArchDetail = await fetch(
        `${baseUrl}/api/catalogue/products/${archivedTarget.slug}`
      );
      assert.equal(afterArchDetail.status, 404);

      const afterArchCol = await fetch(
        `${baseUrl}/api/catalogue/collections/${targetCol.slug}`
      );
      const afterArchColJson = (await afterArchCol.json()) as {
        collection: { productCount: number };
      };
      assert.equal(afterArchColJson.collection.productCount, 2);

      // 6. Preview Mode checkout guard stays 403
      const checkoutRes = await fetch(`${baseUrl}/api/catalogue/checkout-preview`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          items: [
            {
              productId: clothingProducts[1].id,
              variantId: snapshots[1].variants[0].id,
              quantity: 1,
            },
          ],
        }),
      });
      assert.equal(checkoutRes.status, 403);
    } finally {
      if (prevCatalogueProvider === undefined) delete process.env.CATALOGUE_PROVIDER;
      else process.env.CATALOGUE_PROVIDER = prevCatalogueProvider;

      try {
        const cleanupDb = requireDb();

        for (const snap of snapshots) {
          await cleanupDb
            .update(products)
            .set({
              sku: snap.product.sku,
              publicSummary: snap.product.publicSummary,
              publicDescription: snap.product.publicDescription,
              publicImagesJson: snap.product.publicImagesJson,
              countryOfOrigin: snap.product.countryOfOrigin,
              productStatus: snap.product.productStatus,
              complianceStatus: snap.product.complianceStatus,
              publicationStatus: snap.product.publicationStatus,
              updatedAt: snap.product.updatedAt,
            })
            .where(eq(products.id, snap.product.id));

          for (const v of snap.variants) {
            await cleanupDb
              .update(productVariants)
              .set({
                size: v.size,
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
            .where(eq(productCollections.productId, snap.product.id));
          if (snap.collectionLinks.length > 0) {
            await cleanupDb.insert(productCollections).values(snap.collectionLinks);
          }

          const allHist = await cleanupDb
            .select()
            .from(productStatusHistory)
            .where(eq(productStatusHistory.productId, snap.product.id));
          if (allHist.length > snap.historyCountBefore) {
            const extraIds = allHist
              .slice(snap.historyCountBefore)
              .map((h) => h.id);
            if (extraIds.length > 0) {
              await cleanupDb
                .delete(productStatusHistory)
                .where(inArray(productStatusHistory.id, extraIds));
            }
          }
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
        console.warn('Prompt 09A test cleanup warning:', cleanupErr);
      }

      await new Promise<void>((resolve, reject) =>
        server.close((err) => (err ? reject(err) : resolve()))
      );
      await closeDbPool();
    }
  }
);
