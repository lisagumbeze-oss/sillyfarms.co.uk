import assert from 'node:assert/strict';
import http from 'node:http';
import test from 'node:test';
import { eq, inArray } from 'drizzle-orm';
import { formatMinorGBP } from '../src/utils/currency.ts';
import { getServerEnv } from '../server/config/env.ts';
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
  submitComplianceDecision,
  updateDocumentVerificationStatus,
  uploadPrivateProductDocument,
} from '../server/db/repositories/complianceRepository.ts';
import {
  createAdminProduct,
  updateAdminProduct,
} from '../server/db/repositories/productRepository.ts';
import {
  createSupplier,
  updateSupplier,
} from '../server/db/repositories/supplierRepository.ts';
import { auditLogs } from '../server/db/schema/audit.ts';
import { collections } from '../server/db/schema/collections.ts';
import { productDocumentation } from '../server/db/schema/documents.ts';
import { products } from '../server/db/schema/products.ts';
import { suppliers } from '../server/db/schema/suppliers.ts';
import { adminUsers } from '../server/db/schema/users.ts';
import { createApiApp } from '../server/index.ts';
import { evaluatePublicCatalogueEligibility } from '../server/services/catalogue/catalogueEligibility.ts';

test('catalogueEligibility unit rules enforce strict multi-layer gating and minor-unit GBP formatting', () => {
  assert.equal(formatMinorGBP(1850), '£18.50');
  assert.equal(formatMinorGBP(250000), '£2,500.00');
  assert.equal(formatMinorGBP(0), '£0.00');

  const validCandidate = {
    product: {
      id: '00000000-0000-0000-0000-000000000010',
      name: 'Verified Botanical Elixir',
      slug: 'verified-botanical-elixir',
      publicDescription: 'Prepared in small batches for public release.',
      category: 'Botanical Tonics',
      productStatus: 'APPROVED' as const,
      complianceStatus: 'APPROVED' as const,
      publicationStatus: 'PUBLISHED' as const,
      containsControlledSubstance: false,
    },
    supplier: { verificationStatus: 'VERIFIED' as const },
    latestReview: {
      reviewStatus: 'APPROVED' as const,
      ingredientsVerified: true,
      supplierVerified: true,
      documentationVerified: true,
      allergenInformationVerified: true,
      legalClassificationVerified: true,
    },
    documents: [{ documentStatus: 'VERIFIED' as const, expiryDate: null }],
    variants: [{ priceMinorUnits: 2450 }],
  };

  assert.equal(evaluatePublicCatalogueEligibility(validCandidate).eligible, true);

  assert.deepEqual(
    evaluatePublicCatalogueEligibility({
      ...validCandidate,
      product: { ...validCandidate.product, publicationStatus: 'PREVIEW_ONLY' },
    }).rejectionReasons,
    ['NOT_PUBLISHED']
  );

  assert.deepEqual(
    evaluatePublicCatalogueEligibility({
      ...validCandidate,
      documents: [{ documentStatus: 'PENDING_VERIFICATION', expiryDate: null }],
    }).rejectionReasons,
    ['MISSING_VERIFIED_DOCUMENTATION']
  );

  assert.deepEqual(
    evaluatePublicCatalogueEligibility({
      ...validCandidate,
      documents: [
        {
          documentStatus: 'VERIFIED',
          expiryDate: new Date(Date.now() - 86_400_000),
        },
      ],
    }).rejectionReasons,
    ['MISSING_VERIFIED_DOCUMENTATION']
  );

  assert.deepEqual(
    evaluatePublicCatalogueEligibility({
      ...validCandidate,
      variants: [{ priceMinorUnits: 0 }],
    }).rejectionReasons,
    ['MISSING_VALID_VARIANT_PRICING']
  );
});

test('CATALOGUE_PROVIDER always enforces postgres in Preview and Production deployments even if mock is configured', () => {
  const prevProvider = process.env.CATALOGUE_PROVIDER;
  const prevVercelEnv = process.env.VERCEL_ENV;
  const prevVercel = process.env.VERCEL;
  try {
    process.env.CATALOGUE_PROVIDER = 'mock';
    process.env.VERCEL = '1';
    process.env.VERCEL_ENV = 'preview';
    assert.equal(getServerEnv().catalogueProvider, 'postgres');

    process.env.VERCEL_ENV = 'production';
    assert.equal(getServerEnv().catalogueProvider, 'postgres');
  } finally {
    if (prevProvider === undefined) delete process.env.CATALOGUE_PROVIDER;
    else process.env.CATALOGUE_PROVIDER = prevProvider;
    if (prevVercelEnv === undefined) delete process.env.VERCEL_ENV;
    else process.env.VERCEL_ENV = prevVercelEnv;
    if (prevVercel === undefined) delete process.env.VERCEL;
    else process.env.VERCEL = prevVercel;
  }
});

const dbConfigured = isDatabaseConfigured();

test(
  'PostgreSQL-backed public catalogue engine gates eligibility, strips sensitive fields, supports search/filter/sort/pagination, and fails with 503 when DB is unavailable',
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
    const createdSupplierIds: string[] = [];
    const createdCollectionIds: string[] = [];
    const createdProductIds: string[] = [];
    const createdDocIds: string[] = [];
    const uniqueSuffix = `${Date.now()}-${Math.floor(Math.random() * 10000)}`;

    async function createApprovedProductFixture(options: {
      name: string;
      slug: string;
      sku: string;
      variantSku: string;
      category: string;
      priceMinorUnits: number;
      availabilityStatus: 'IN_STOCK' | 'PRE_ORDER' | 'LOW_STOCK' | 'OUT_OF_STOCK' | 'PREVIEW_UNAVAILABLE';
      publicationStatus: 'DRAFT' | 'PREVIEW_ONLY' | 'PUBLISHED' | 'ARCHIVED';
      supplierId: string;
      collectionId: string;
      creatorId: string;
      creatorEmail: string;
      reviewerId: string;
      reviewerEmail: string;
      verifyDoc?: boolean;
      publicDescription?: string;
      internalSecretMarker?: string;
    }) {
      const created = await createAdminProduct({
        supplierId: options.supplierId,
        name: options.name,
        slug: options.slug,
        sku: options.sku,
        publicSummary: `Public summary for ${options.name}`,
        publicDescription:
          options.publicDescription ??
          `Public botanical listing description for ${options.name}.`,
        publicImagesJson: [
          {
            id: `img-${options.sku}`,
            url: '/src/assets/images/botanical-tinctures.png',
            alt: `${options.name} photograph`,
            isPrimary: true,
          },
        ],
        collectionIds: [options.collectionId],
        internalDescription:
          options.internalSecretMarker ?? 'INTERNAL_CONFIDENTIAL_FORMULA_MARKER',
        category: options.category,
        productType: 'Botanical Preparation',
        countryOfOrigin: 'United Kingdom',
        containsControlledSubstance: false,
        initialVariant: {
          variantName: 'Standard Vessel',
          sku: options.variantSku,
          size: '100ml',
          packaging: 'Amber Apothecary Bottle',
          priceMinorUnits: options.priceMinorUnits,
          inventoryQuantity: options.availabilityStatus === 'IN_STOCK' ? 25 : 0,
          availabilityStatus: options.availabilityStatus,
        },
        ingredients: [
          {
            ingredientName: 'Wildcrafted Meadow Botanicals',
            quantity: '100',
            unit: '%',
            ingredientSource: 'Somerset, UK',
          },
        ],
        allergens: [
          {
            allergenName: 'None declared',
            allergenStatus: 'FREE_FROM',
            disclosureNotes: 'Packed in an allergen-controlled facility.',
          },
        ],
        actorUserId: options.creatorId,
        actorEmail: options.creatorEmail,
      });
      createdProductIds.push(created.id);

      const doc = await uploadPrivateProductDocument({
        productId: created.id,
        supplierId: options.supplierId,
        documentType: 'CERTIFICATE_OF_ANALYSIS',
        documentReference: `COA-${options.sku}`,
        issuingOrganisation: 'UK Phytochemical Analytics Ltd',
        originalFilename: 'coa-secret-internal.pdf',
        mimeType: 'application/pdf',
        base64Content: Buffer.from('%PDF-1.4\n%Verified COA\n').toString('base64'),
        actorUserId: options.creatorId,
        actorEmail: options.creatorEmail,
      });
      createdDocIds.push(doc.id);

      if (options.verifyDoc !== false) {
        await updateDocumentVerificationStatus({
          documentId: doc.id,
          documentStatus: 'VERIFIED',
          actorUserId: options.reviewerId,
          actorEmail: options.reviewerEmail,
        });
      }

      await submitComplianceDecision({
        productId: created.id,
        reviewerId: options.reviewerId,
        reviewerEmail: options.reviewerEmail,
        requestedStatus: 'APPROVED',
        ingredientsVerified: true,
        supplierVerified: true,
        documentationVerified: true,
        allergenInformationVerified: true,
        legalClassificationVerified: true,
        regulatoryBasisReference: 'UK Food Information Regulations 2014',
        reviewNotes: 'PRIVATE_REVIEWER_MEMO_DO_NOT_EXPOSE_PUBLICLY',
        explicitConfirmation: true,
      });

      if (options.publicationStatus !== 'PREVIEW_ONLY') {
        await updateAdminProduct({
          productId: created.id,
          publicationStatus: options.publicationStatus,
          actorUserId: options.creatorId,
          actorEmail: options.creatorEmail,
        });
      }

      return { created, doc };
    }

    try {
      // 1. Users (separate creator & reviewer for strict RBAC role separation)
      const existingUsers = await countAdminUsers();
      let superAdminId: string;
      if (existingUsers === 0) {
        const superAdmin = await bootstrapFirstSuperAdmin({
          fullName: 'Prompt06 Super Admin',
          email: `cat.super.${uniqueSuffix}@sillyfarms.co.uk`,
          password: 'CatSuperAdmin!2026',
        });
        superAdminId = superAdmin.id;
        createdUserIds.push(superAdmin.id);
      } else {
        const rows = (await db.query.adminUsers?.findMany?.()) ?? [];
        superAdminId = rows[0]?.id ?? '';
      }

      const manager = await createAdminUserAccount({
        fullName: 'Catalogue Manager P06',
        email: `cat.mgr.${uniqueSuffix}@sillyfarms.co.uk`,
        password: 'CatManager!2026',
        role: 'CATALOGUE_MANAGER',
        actorUserId: superAdminId,
        actorEmail: 'test-runner',
      });
      createdUserIds.push(manager.id);

      const reviewer = await createAdminUserAccount({
        fullName: 'Compliance Reviewer P06',
        email: `cat.rev.${uniqueSuffix}@sillyfarms.co.uk`,
        password: 'CatReviewer!2026',
        role: 'COMPLIANCE_REVIEWER',
        actorUserId: superAdminId,
        actorEmail: 'test-runner',
      });
      createdUserIds.push(reviewer.id);

      // 2. Suppliers: one VERIFIED, one PENDING
      const verifiedSupplier = await createSupplier({
        legalName: 'Somerset Meadow Botanicals Ltd',
        tradingName: 'Somerset Meadow',
        country: 'United Kingdom',
        address: 'CONFIDENTIAL_SUPPLIER_ADDRESS_12_LANE',
        contactName: 'CONFIDENTIAL_SUPPLIER_CONTACT_JANE',
        contactEmail: 'secret-supplier-contact@example.co.uk',
        registrationNumber: 'SECRET_CO_REG_99887766',
        internalNotes: 'CONFIDENTIAL_SUPPLIER_INTERNAL_AUDIT_NOTE',
        actorUserId: manager.id,
        actorEmail: manager.email,
      });
      createdSupplierIds.push(verifiedSupplier.id);
      await updateSupplier({
        supplierId: verifiedSupplier.id,
        verificationStatus: 'VERIFIED',
        actorUserId: manager.id,
        actorEmail: manager.email,
      });

      const pendingSupplier = await createSupplier({
        legalName: 'Unverified Herb Co Ltd',
        country: 'United Kingdom',
        address: '12 Pending Herb Road, Bath',
        contactName: 'Hidden Person',
        contactEmail: 'hidden-pending@example.co.uk',
        actorUserId: manager.id,
        actorEmail: manager.email,
      });
      createdSupplierIds.push(pendingSupplier.id);

      // 3. Isolated test collection + verify seeded foundational collection exists
      const testCollectionSlug = `test-botanicals-${uniqueSuffix}`;
      const [testCollection] = await db
        .insert(collections)
        .values({
          slug: testCollectionSlug,
          title: 'Test Botanical Releases',
          subtitle: 'Isolated Prompt 06 Integration Collection',
          description: 'Verifies public collection filtering and strict eligibility counting.',
          imageUrl: '/src/assets/images/botanical-tinctures.png',
          sortOrder: 99,
        })
        .returning();
      createdCollectionIds.push(testCollection.id);

      // 4. Create 3 eligible PUBLISHED products (different categories, prices, availability for search/filter/sort/pagination)
      const pubAlpha = await createApprovedProductFixture({
        name: 'Alpha Wildflower Oxymel',
        slug: `alpha-wildflower-oxymel-${uniqueSuffix}`,
        sku: `P06-ALPHA-${uniqueSuffix}`,
        variantSku: `P06-ALPHA-V1-${uniqueSuffix}`,
        category: 'Botanical Tonics',
        priceMinorUnits: 1650,
        availabilityStatus: 'IN_STOCK',
        publicationStatus: 'PUBLISHED',
        supplierId: verifiedSupplier.id,
        collectionId: testCollection.id,
        creatorId: manager.id,
        creatorEmail: manager.email,
        reviewerId: reviewer.id,
        reviewerEmail: reviewer.email,
      });

      await createApprovedProductFixture({
        name: 'Beta Meadow Honey Reserve',
        slug: `beta-meadow-honey-${uniqueSuffix}`,
        sku: `P06-BETA-${uniqueSuffix}`,
        variantSku: `P06-BETA-V1-${uniqueSuffix}`,
        category: 'Pantry',
        priceMinorUnits: 2400,
        availabilityStatus: 'PRE_ORDER',
        publicationStatus: 'PUBLISHED',
        supplierId: verifiedSupplier.id,
        collectionId: testCollection.id,
        creatorId: manager.id,
        creatorEmail: manager.email,
        reviewerId: reviewer.id,
        reviewerEmail: reviewer.email,
      });

      const pubGamma = await createApprovedProductFixture({
        name: 'Gamma Heritage Essence',
        slug: `gamma-heritage-essence-${uniqueSuffix}`,
        sku: `P06-GAMMA-${uniqueSuffix}`,
        variantSku: `P06-GAMMA-V1-${uniqueSuffix}`,
        category: 'Botanical Tonics',
        priceMinorUnits: 3800,
        availabilityStatus: 'IN_STOCK',
        publicationStatus: 'PUBLISHED',
        supplierId: verifiedSupplier.id,
        collectionId: testCollection.id,
        creatorId: manager.id,
        creatorEmail: manager.email,
        reviewerId: reviewer.id,
        reviewerEmail: reviewer.email,
      });

      // 5. Create ineligible products linked to the SAME collection:
      //    a) PENDING_REVIEW
      const pendingProduct = await createAdminProduct({
        supplierId: verifiedSupplier.id,
        name: 'Pending Unpublished Elixir',
        slug: `pending-elixir-${uniqueSuffix}`,
        sku: `P06-PEND-${uniqueSuffix}`,
        publicDescription: 'Should never appear publicly while pending.',
        collectionIds: [testCollection.id],
        internalDescription: 'Pending item test.',
        category: 'Botanical Tonics',
        productType: 'Infusion',
        initialVariant: {
          variantName: '100ml',
          sku: `P06-PEND-V1-${uniqueSuffix}`,
          priceMinorUnits: 1900,
          availabilityStatus: 'IN_STOCK',
        },
        actorUserId: manager.id,
        actorEmail: manager.email,
      });
      createdProductIds.push(pendingProduct.id);

      //    b) NEEDS_INFORMATION
      const needsInfoProduct = await createAdminProduct({
        supplierId: verifiedSupplier.id,
        name: 'Needs Info Cordial',
        slug: `needs-info-cordial-${uniqueSuffix}`,
        sku: `P06-INFO-${uniqueSuffix}`,
        publicDescription: 'Needs extra allergen details.',
        collectionIds: [testCollection.id],
        internalDescription: 'Needs info test.',
        category: 'Pantry',
        productType: 'Cordial',
        initialVariant: {
          variantName: '250ml',
          sku: `P06-INFO-V1-${uniqueSuffix}`,
          priceMinorUnits: 1500,
        },
        actorUserId: manager.id,
        actorEmail: manager.email,
      });
      createdProductIds.push(needsInfoProduct.id);
      await submitComplianceDecision({
        productId: needsInfoProduct.id,
        reviewerId: reviewer.id,
        reviewerEmail: reviewer.email,
        requestedStatus: 'NEEDS_INFORMATION',
        ingredientsVerified: false,
        supplierVerified: true,
        documentationVerified: false,
        allergenInformationVerified: false,
        legalClassificationVerified: false,
        regulatoryBasisReference: '',
        reviewNotes: 'Waiting for allergen certificate before approval.',
        explicitConfirmation: false,
      });

      //    c) REJECTED
      const rejectedProduct = await createAdminProduct({
        supplierId: verifiedSupplier.id,
        name: 'Rejected Tea Blend',
        slug: `rejected-tea-${uniqueSuffix}`,
        sku: `P06-REJ-${uniqueSuffix}`,
        publicDescription: 'Rejected tea blend.',
        collectionIds: [testCollection.id],
        internalDescription: 'Rejected tea internal note.',
        category: 'Pantry',
        productType: 'Tea',
        initialVariant: {
          variantName: '50g',
          sku: `P06-REJ-V1-${uniqueSuffix}`,
          priceMinorUnits: 1200,
        },
        actorUserId: manager.id,
        actorEmail: manager.email,
      });
      createdProductIds.push(rejectedProduct.id);
      await submitComplianceDecision({
        productId: rejectedProduct.id,
        reviewerId: reviewer.id,
        reviewerEmail: reviewer.email,
        requestedStatus: 'REJECTED',
        ingredientsVerified: false,
        supplierVerified: true,
        documentationVerified: false,
        allergenInformationVerified: false,
        legalClassificationVerified: false,
        regulatoryBasisReference: 'UK FSA Novel Food Check',
        reviewNotes: 'Non-compliant botanical claim; permanently rejected.',
        explicitConfirmation: true,
      });

      //    d) BLOCKED / Controlled Substance
      const blockedProduct = await createAdminProduct({
        supplierId: verifiedSupplier.id,
        name: 'Blocked Controlled Botanical',
        slug: `blocked-controlled-${uniqueSuffix}`,
        sku: `P06-BLK-${uniqueSuffix}`,
        publicDescription: 'Must never appear in public catalogue.',
        collectionIds: [testCollection.id],
        internalDescription: 'Controlled botanical test.',
        category: 'Restricted',
        productType: 'Restricted',
        containsControlledSubstance: true,
        initialVariant: {
          variantName: 'Restricted',
          sku: `P06-BLK-V1-${uniqueSuffix}`,
          priceMinorUnits: 9900,
        },
        actorUserId: manager.id,
        actorEmail: manager.email,
      });
      createdProductIds.push(blockedProduct.id);

      //    e) APPROVED compliance & review, but PREVIEW_ONLY (not PUBLISHED)
      const previewOnlyApproved = await createApprovedProductFixture({
        name: 'Approved Preview Only Tincture',
        slug: `approved-preview-only-${uniqueSuffix}`,
        sku: `P06-PREV-${uniqueSuffix}`,
        variantSku: `P06-PREV-V1-${uniqueSuffix}`,
        category: 'Botanical Tonics',
        priceMinorUnits: 2900,
        availabilityStatus: 'IN_STOCK',
        publicationStatus: 'PREVIEW_ONLY',
        supplierId: verifiedSupplier.id,
        collectionId: testCollection.id,
        creatorId: manager.id,
        creatorEmail: manager.email,
        reviewerId: reviewer.id,
        reviewerEmail: reviewer.email,
      });

      //    f) APPROVED compliance & review, but document is still PENDING_VERIFICATION -> cannot publish!
      const unverifiedDocApproved = await createApprovedProductFixture({
        name: 'Unverified Doc Approved Item',
        slug: `unverified-doc-item-${uniqueSuffix}`,
        sku: `P06-UDOC-${uniqueSuffix}`,
        variantSku: `P06-UDOC-V1-${uniqueSuffix}`,
        category: 'Pantry',
        priceMinorUnits: 1700,
        availabilityStatus: 'IN_STOCK',
        publicationStatus: 'PREVIEW_ONLY',
        supplierId: verifiedSupplier.id,
        collectionId: testCollection.id,
        creatorId: manager.id,
        creatorEmail: manager.email,
        reviewerId: reviewer.id,
        reviewerEmail: reviewer.email,
        verifyDoc: false,
      });
      await assert.rejects(
        () =>
          updateAdminProduct({
            productId: unverifiedDocApproved.created.id,
            publicationStatus: 'PUBLISHED',
            actorUserId: manager.id,
            actorEmail: manager.email,
          }),
        /MISSING_VERIFIED_DOCUMENTATION/
      );

      //    g) Missing verified supplier (linked to pendingSupplier) -> cannot be published
      const unverifiedSupplierProduct = await createAdminProduct({
        supplierId: pendingSupplier.id,
        name: 'Unverified Supplier Item',
        slug: `unverified-supplier-item-${uniqueSuffix}`,
        sku: `P06-USUP-${uniqueSuffix}`,
        publicDescription: 'Cannot publish without verified supplier.',
        collectionIds: [testCollection.id],
        internalDescription: 'Supplier pending verification.',
        category: 'Pantry',
        productType: 'Honey',
        initialVariant: {
          variantName: '250g',
          sku: `P06-USUP-V1-${uniqueSuffix}`,
          priceMinorUnits: 1400,
        },
        actorUserId: manager.id,
        actorEmail: manager.email,
      });
      createdProductIds.push(unverifiedSupplierProduct.id);
      await assert.rejects(
        () =>
          updateAdminProduct({
            productId: unverifiedSupplierProduct.id,
            publicationStatus: 'PUBLISHED',
            actorUserId: manager.id,
            actorEmail: manager.email,
          }),
        /Cannot publish product/
      );

      // TEST 1 & 8: Public collections & collection detail counts ONLY the 3 eligible PUBLISHED products
      const colsRes = await fetch(`${baseUrl}/api/catalogue/collections`);
      assert.equal(colsRes.status, 200);
      assert.ok((colsRes.headers.get('cache-control') ?? '').includes('max-age=15'));
      const colsBody = (await colsRes.json()) as {
        provider: string;
        collections: Array<{ slug: string; productCount: number }>;
      };
      assert.equal(colsBody.provider, 'postgres');
      const foundTestCol = colsBody.collections.find((c) => c.slug === testCollectionSlug);
      assert.ok(foundTestCol, 'Expected isolated test collection in public response');
      assert.equal(foundTestCol.productCount, 3);
      assert.ok(colsBody.collections.some((c) => c.slug === 'botanical-preparations'));

      const colDetailRes = await fetch(
        `${baseUrl}/api/catalogue/collections/${testCollectionSlug}?sort=price-asc`
      );
      assert.equal(colDetailRes.status, 200);
      const colDetailBody = (await colDetailRes.json()) as {
        collection: { slug: string; productCount: number };
        products: {
          items: Array<{
            id: string;
            slug: string;
            variants: Array<{ price: number; priceMinorUnits?: number }>;
          }>;
          totalCount: number;
          availableCategories: string[];
        };
      };
      assert.equal(colDetailBody.collection.productCount, 3);
      assert.equal(colDetailBody.products.totalCount, 3);
      assert.deepEqual(
        colDetailBody.products.items.map((p) => p.variants[0]?.priceMinorUnits),
        [1650, 2400, 3800]
      );
      assert.deepEqual(colDetailBody.products.availableCategories, [
        'Botanical Tonics',
        'Pantry',
      ]);

      // TEST 2-7: Direct slug requests for all ineligible items return 404 + Cache-Control: no-store
      for (const hiddenSlug of [
        pendingProduct.slug,
        needsInfoProduct.slug,
        rejectedProduct.slug,
        blockedProduct.slug,
        previewOnlyApproved.created.slug,
        unverifiedDocApproved.created.slug,
        unverifiedSupplierProduct.slug,
      ]) {
        const hiddenRes = await fetch(`${baseUrl}/api/catalogue/products/${hiddenSlug}`);
        assert.equal(hiddenRes.status, 404, `Expected 404 for ineligible slug ${hiddenSlug}`);
        assert.ok((hiddenRes.headers.get('cache-control') ?? '').includes('no-store'));
      }

      // TEST 9: Search, filtering, sorting, and pagination
      const searchRes = await fetch(
        `${baseUrl}/api/catalogue/search?q=Oxymel`
      );
      assert.equal(searchRes.status, 200);
      const searchBody = (await searchRes.json()) as {
        items: Array<{ slug: string }>;
        totalCount: number;
      };
      assert.equal(searchBody.totalCount, 1);
      assert.equal(searchBody.items[0].slug, pubAlpha.created.slug);

      // Ensure search NEVER leaks rejected or controlled items even by exact keyword
      const rejectedSearchRes = await fetch(
        `${baseUrl}/api/catalogue/search?q=Rejected`
      );
      const rejectedSearchBody = (await rejectedSearchRes.json()) as { totalCount: number };
      assert.equal(rejectedSearchBody.totalCount, 0);

      // Filter by category, priceRange & availability
      const filterPriceRes = await fetch(
        `${baseUrl}/api/catalogue/products?collection=${testCollectionSlug}&priceRange=over-30`
      );
      const filterPriceBody = (await filterPriceRes.json()) as {
        items: Array<{ slug: string }>;
        totalCount: number;
      };
      assert.equal(filterPriceBody.totalCount, 1);
      assert.equal(filterPriceBody.items[0].slug, pubGamma.created.slug);

      const filterAvailRes = await fetch(
        `${baseUrl}/api/catalogue/products?collection=${testCollectionSlug}&availability=pre-order`
      );
      const filterAvailBody = (await filterAvailRes.json()) as {
        items: Array<{ slug: string; name: string }>;
        totalCount: number;
      };
      assert.equal(filterAvailBody.totalCount, 1);
      assert.equal(filterAvailBody.items[0].slug, `beta-meadow-honey-${uniqueSuffix}`);

      // Pagination + sort name-desc
      const page1Res = await fetch(
        `${baseUrl}/api/catalogue/products?collection=${testCollectionSlug}&sort=name-desc&page=1&pageSize=2`
      );
      const page1Body = (await page1Res.json()) as {
        items: Array<{ name: string }>;
        totalCount: number;
        totalPages: number;
        page: number;
      };
      assert.equal(page1Body.totalCount, 3);
      assert.equal(page1Body.totalPages, 2);
      assert.deepEqual(
        page1Body.items.map((p) => p.name),
        ['Gamma Heritage Essence', 'Beta Meadow Honey Reserve']
      );

      const page2Res = await fetch(
        `${baseUrl}/api/catalogue/products?collection=${testCollectionSlug}&sort=name-desc&page=2&pageSize=2`
      );
      const page2Body = (await page2Res.json()) as {
        items: Array<{ name: string }>;
        page: number;
      };
      assert.equal(page2Body.page, 2);
      assert.deepEqual(
        page2Body.items.map((p) => p.name),
        ['Alpha Wildflower Oxymel']
      );

      // TEST 10 & 11: Public product detail DTO inspection (no internal/sensitive leaks, minor-unit prices intact)
      const detailRes = await fetch(
        `${baseUrl}/api/catalogue/products/${pubAlpha.created.slug}`
      );
      assert.equal(detailRes.status, 200);
      const rawDetailText = await detailRes.text();
      for (const forbiddenSecret of [
        'INTERNAL_CONFIDENTIAL_FORMULA_MARKER',
        'CONFIDENTIAL_SUPPLIER_ADDRESS_12_LANE',
        'CONFIDENTIAL_SUPPLIER_CONTACT_JANE',
        'secret-supplier-contact@example.co.uk',
        'SECRET_CO_REG_99887766',
        'CONFIDENTIAL_SUPPLIER_INTERNAL_AUDIT_NOTE',
        'PRIVATE_REVIEWER_MEMO_DO_NOT_EXPOSE_PUBLICLY',
        'coa-secret-internal.pdf',
        manager.id,
        reviewer.id,
        verifiedSupplier.id,
      ]) {
        assert.equal(
          rawDetailText.includes(forbiddenSecret),
          false,
          `Public JSON leaked forbidden secret string: ${forbiddenSecret}`
        );
      }

      const detailJson = JSON.parse(rawDetailText) as {
        product: {
          publicationStatus: string;
          variants: Array<{ price: number; priceMinorUnits: number }>;
          documentation: Array<Record<string, unknown>>;
        };
        related: Array<{ id: string }>;
      };
      assert.equal(detailJson.product.publicationStatus, 'PUBLISHED');
      assert.equal(detailJson.product.variants[0].priceMinorUnits, 1650);
      assert.equal(detailJson.product.variants[0].price, 16.5);
      assert.equal(detailJson.product.documentation.length, 1);
      assert.equal('privateStorageReference' in detailJson.product.documentation[0], false);
      assert.equal('sha256Checksum' in detailJson.product.documentation[0], false);
      assert.equal(detailJson.related.length, 2);

      // Sitemap includes published slug and excludes rejected/pending/blocked slugs
      const sitemapRes = await fetch(`${baseUrl}/sitemap.xml`);
      assert.equal(sitemapRes.status, 200);
      const sitemapXml = await sitemapRes.text();
      assert.ok(sitemapXml.includes(pubAlpha.created.slug));
      assert.equal(sitemapXml.includes(rejectedProduct.slug), false);
      assert.equal(sitemapXml.includes(blockedProduct.slug), false);
      assert.equal(sitemapXml.includes(previewOnlyApproved.created.slug), false);

      // Rejecting a previously PUBLISHED product immediately withdraws it from public storefront
      await submitComplianceDecision({
        productId: pubGamma.created.id,
        reviewerId: reviewer.id,
        reviewerEmail: reviewer.email,
        requestedStatus: 'REJECTED',
        ingredientsVerified: false,
        supplierVerified: true,
        documentationVerified: true,
        allergenInformationVerified: false,
        legalClassificationVerified: false,
        regulatoryBasisReference: 'Withdrawal notice',
        reviewNotes: 'Withdrawn during post-publication audit.',
        explicitConfirmation: true,
      });
      const withdrawnRes = await fetch(
        `${baseUrl}/api/catalogue/products/${pubGamma.created.slug}`
      );
      assert.equal(withdrawnRes.status, 404);

      // Checkout preview validates DB eligibility and still blocks in Preview Mode
      const checkoutBlockedRes = await fetch(`${baseUrl}/api/catalogue/checkout-preview`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          items: [
            {
              productId: blockedProduct.id,
              variantId: blockedProduct.id,
              quantity: 1,
            },
          ],
        }),
      });
      assert.equal(checkoutBlockedRes.status, 403);

      // TEST 12: Database-unavailable failure mode under CATALOGUE_PROVIDER=postgres
      // MUST return 503 CATALOGUE_DATABASE_UNAVAILABLE and NEVER fall back to mock placeholder items
      await closeDbPool();
      const prevDbUrl = process.env.DATABASE_URL;
      const prevPgUrl = process.env.POSTGRES_URL;
      delete process.env.DATABASE_URL;
      delete process.env.POSTGRES_URL;

      try {
        for (const publicEndpoint of [
          '/api/catalogue/collections',
          `/api/catalogue/collections/${testCollectionSlug}`,
          '/api/catalogue/products',
          '/api/catalogue/search?q=elderflower',
          `/api/catalogue/products/${pubAlpha.created.slug}`,
        ]) {
          const outRes = await fetch(`${baseUrl}${publicEndpoint}`);
          assert.equal(
            outRes.status,
            503,
            `Expected 503 when DB is unavailable on ${publicEndpoint}`
          );
          assert.ok((outRes.headers.get('cache-control') ?? '').includes('no-store'));
          const outBody = (await outRes.json()) as {
            code: string;
            provider: string;
            items?: unknown;
          };
          assert.equal(outBody.code, 'CATALOGUE_DATABASE_UNAVAILABLE');
          assert.equal(outBody.provider, 'postgres');
          assert.equal('items' in outBody, false);
        }

        const outCheckoutRes = await fetch(`${baseUrl}/api/catalogue/checkout-preview`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            items: [
              {
                productId: pubAlpha.created.id,
                variantId: pubAlpha.created.id,
                quantity: 1,
              },
            ],
          }),
        });
        assert.equal(outCheckoutRes.status, 503);

        // Sitemap degrades gracefully with static routes only (never 500s)
        const outSitemapRes = await fetch(`${baseUrl}/sitemap.xml`);
        assert.equal(outSitemapRes.status, 200);
        const outSitemapText = await outSitemapRes.text();
        assert.ok(outSitemapText.includes('<urlset'));
        assert.equal(outSitemapText.includes('elderflower-oxymel'), false);
      } finally {
        if (prevDbUrl !== undefined) process.env.DATABASE_URL = prevDbUrl;
        if (prevPgUrl !== undefined) process.env.POSTGRES_URL = prevPgUrl;
      }
    } finally {
      // Restore env & clean up every synthetic DB record created by this test suite
      if (prevCatalogueProvider === undefined) delete process.env.CATALOGUE_PROVIDER;
      else process.env.CATALOGUE_PROVIDER = prevCatalogueProvider;

      try {
        const cleanupDb = requireDb();
        if (createdDocIds.length > 0) {
          await cleanupDb
            .delete(productDocumentation)
            .where(inArray(productDocumentation.id, createdDocIds));
        }
        if (createdProductIds.length > 0) {
          await cleanupDb
            .delete(products)
            .where(inArray(products.id, createdProductIds));
        }
        if (createdCollectionIds.length > 0) {
          await cleanupDb
            .delete(collections)
            .where(inArray(collections.id, createdCollectionIds));
        }
        if (createdSupplierIds.length > 0) {
          await cleanupDb
            .delete(suppliers)
            .where(inArray(suppliers.id, createdSupplierIds));
        }
        if (createdUserIds.length > 0) {
          await cleanupDb
            .delete(auditLogs)
            .where(inArray(auditLogs.actorUserId, createdUserIds));
          await cleanupDb
            .delete(adminUsers)
            .where(inArray(adminUsers.id, createdUserIds));
        }

        // Verify all synthetic products created by this test suite were removed cleanly
        if (createdProductIds.length > 0) {
          const remainingFixtures = await cleanupDb
            .select({ id: products.id })
            .from(products)
            .where(inArray(products.id, createdProductIds));
          assert.equal(remainingFixtures.length, 0);
        }
      } catch (cleanupErr) {
        console.warn('Public catalogue test cleanup warning:', cleanupErr);
      }

      await new Promise<void>((resolve, reject) =>
        server.close((err) => (err ? reject(err) : resolve()))
      );
      await closeDbPool();
    }
  }
);
