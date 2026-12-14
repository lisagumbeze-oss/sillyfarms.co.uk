import { and, asc, count, desc, eq, ilike, inArray, or, sql } from 'drizzle-orm';
import {
  evaluatePublicCatalogueEligibility,
  isOrdinaryNonControlledProduct,
} from '../../services/catalogue/catalogueEligibility.ts';
import { isSafePublicImageUrl } from '../../services/catalogue/catalogueMapper.ts';
import { requireDb } from '../client.ts';
import { catalogueImportItems } from '../schema/catalogueImport.ts';
import { collections } from '../schema/collections.ts';
import {
  productAllergens,
  productComplianceReviews,
  productIngredients,
  productNutrition,
} from '../schema/compliance.ts';
import { productDocumentation } from '../schema/documents.ts';
import {
  productCollections,
  products,
  productStatusHistory,
  type PublicProductImageMetadata,
} from '../schema/products.ts';
import { suppliers } from '../schema/suppliers.ts';
import { productVariants } from '../schema/variants.ts';
import { appendAuditLog } from './adminRepository.ts';

function isPgUniqueViolation(err: unknown): boolean {
  if (typeof err !== 'object' || err === null) return false;
  const candidate = err as { code?: unknown; cause?: unknown };
  if (candidate.code === '23505') return true;
  if (
    typeof candidate.cause === 'object' &&
    candidate.cause !== null &&
    (candidate.cause as { code?: unknown }).code === '23505'
  ) {
    return true;
  }
  return false;
}

export async function listAdminCollections() {
  const db = requireDb();
  return db
    .select({
      id: collections.id,
      slug: collections.slug,
      title: collections.title,
      subtitle: collections.subtitle,
      description: collections.description,
      imageUrl: collections.imageUrl,
      imageAlt: collections.imageAlt,
      sortOrder: collections.sortOrder,
      isPlaceholder: collections.isPlaceholder,
    })
    .from(collections)
    .orderBy(asc(collections.sortOrder), asc(collections.title));
}

export async function listAdminCollectionsDetailed() {
  const db = requireDb();

  const [colRows, linkRows] = await Promise.all([
    db
      .select()
      .from(collections)
      .orderBy(asc(collections.sortOrder), asc(collections.title)),
    db
      .select({
        collectionId: productCollections.collectionId,
        sortOrder: productCollections.sortOrder,
        productId: products.id,
        productName: products.name,
        productSlug: products.slug,
        productSku: products.sku,
        category: products.category,
        productStatus: products.productStatus,
        publicationStatus: products.publicationStatus,
        publicImagesJson: products.publicImagesJson,
      })
      .from(productCollections)
      .innerJoin(products, eq(productCollections.productId, products.id))
      .orderBy(asc(productCollections.sortOrder), asc(products.name)),
  ]);

  const linksByCollection = new Map<string, (typeof linkRows)[number][]>();
  for (const link of linkRows) {
    const arr = linksByCollection.get(link.collectionId) ?? [];
    arr.push(link);
    linksByCollection.set(link.collectionId, arr);
  }

  return colRows.map((col) => {
    const assigned = linksByCollection.get(col.id) ?? [];
    return {
      ...col,
      assignedProducts: assigned.map((item) => {
        const primary =
          item.publicImagesJson?.find((img) => img.isPrimary) ??
          item.publicImagesJson?.[0];
        return {
          productId: item.productId,
          name: item.productName,
          slug: item.productSlug,
          sku: item.productSku,
          category: item.category,
          productStatus: item.productStatus,
          publicationStatus: item.publicationStatus,
          sortOrder: item.sortOrder,
          primaryImageUrl: primary?.url ?? null,
        };
      }),
    };
  });
}

export async function updateAdminCollection(input: {
  collectionId: string;
  title?: string;
  subtitle?: string | null;
  description?: string;
  imageUrl?: string | null;
  imageAlt?: string | null;
  actorUserId: string;
  actorEmail: string;
  ipAddress?: string | null;
}) {
  const db = requireDb();

  if (input.imageUrl !== undefined && input.imageUrl !== null && input.imageUrl.trim() !== '') {
    if (!isSafePublicImageUrl(input.imageUrl)) {
      const err = new Error(
        'Collection cover image must use an approved local asset, uploaded media URL, or verified HTTPS path (hotlinking sillyfarms.co is prohibited).'
      ) as Error & { status?: number };
      err.status = 400;
      throw err;
    }
  }

  return db.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(collections)
      .where(eq(collections.id, input.collectionId))
      .limit(1);

    if (!existing) {
      const err = new Error('Collection not found.') as Error & { status?: number };
      err.status = 404;
      throw err;
    }

    const [updated] = await tx
      .update(collections)
      .set({
        title: input.title?.trim() ?? existing.title,
        subtitle:
          input.subtitle !== undefined
            ? input.subtitle?.trim() || null
            : existing.subtitle,
        description: input.description?.trim() ?? existing.description,
        imageUrl:
          input.imageUrl !== undefined
            ? input.imageUrl?.trim() || null
            : existing.imageUrl,
        imageAlt:
          input.imageAlt !== undefined
            ? input.imageAlt?.trim() || null
            : existing.imageAlt,
        updatedAt: new Date(),
      })
      .where(eq(collections.id, input.collectionId))
      .returning();

    await appendAuditLog(tx, {
      actorUserId: input.actorUserId,
      actorEmail: input.actorEmail,
      action: 'COLLECTION_UPDATED',
      targetType: 'collection',
      targetId: updated.id,
      details: {
        slug: updated.slug,
        title: updated.title,
      },
      ipAddress: input.ipAddress ?? null,
    });

    return updated;
  });
}

export async function updateAdminCollectionProductsOrder(input: {
  collectionId: string;
  orderedProductIds: readonly string[];
  actorUserId: string;
  actorEmail: string;
  ipAddress?: string | null;
}) {
  const db = requireDb();

  return db.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(collections)
      .where(eq(collections.id, input.collectionId))
      .limit(1);

    if (!existing) {
      const err = new Error('Collection not found.') as Error & { status?: number };
      err.status = 404;
      throw err;
    }

    const uniqueIds = Array.from(new Set(input.orderedProductIds));

    await tx
      .delete(productCollections)
      .where(eq(productCollections.collectionId, existing.id));

    if (uniqueIds.length > 0) {
      const validProducts = await tx
        .select({ id: products.id })
        .from(products)
        .where(inArray(products.id, uniqueIds));

      const validSet = new Set(validProducts.map((p) => p.id));
      const filteredOrder = uniqueIds.filter((id) => validSet.has(id));

      if (filteredOrder.length > 0) {
        await tx.insert(productCollections).values(
          filteredOrder.map((productId, idx) => ({
            collectionId: existing.id,
            productId,
            sortOrder: idx + 1,
          }))
        );
      }
    }

    await appendAuditLog(tx, {
      actorUserId: input.actorUserId,
      actorEmail: input.actorEmail,
      action: 'COLLECTION_PRODUCTS_REORDERED',
      targetType: 'collection',
      targetId: existing.id,
      details: {
        slug: existing.slug,
        productCount: uniqueIds.length,
      },
      ipAddress: input.ipAddress ?? null,
    });

    return { updated: true };
  });
}

export async function getAdminDashboardMetrics() {
  const db = requireDb();

  const productCounts = await db
    .select({
      status: products.productStatus,
      total: count(),
    })
    .from(products)
    .groupBy(products.productStatus);

  const supplierCounts = await db
    .select({
      status: suppliers.verificationStatus,
      total: count(),
    })
    .from(suppliers)
    .groupBy(suppliers.verificationStatus);

  const [missingDocsRow] = await db
    .select({
      total: count(),
    })
    .from(products)
    .where(
      sql`NOT EXISTS (
        SELECT 1 FROM product_documentation pd
        WHERE pd.product_id = ${products.id}
      )`
    );

  const productMap = new Map<string, number>();
  let totalProducts = 0;
  for (const row of productCounts) {
    const val = Number(row.total);
    productMap.set(row.status, val);
    totalProducts += val;
  }

  const supplierMap = new Map<string, number>();
  for (const row of supplierCounts) {
    supplierMap.set(row.status, Number(row.total));
  }

  return {
    totalProducts,
    pendingReviewProducts: productMap.get('PENDING_REVIEW') ?? 0,
    approvedProducts: productMap.get('APPROVED') ?? 0,
    rejectedProducts: productMap.get('REJECTED') ?? 0,
    blockedProducts: productMap.get('BLOCKED') ?? 0,
    archivedProducts: productMap.get('ARCHIVED') ?? 0,
    verifiedSuppliers: supplierMap.get('VERIFIED') ?? 0,
    pendingSuppliers:
      (supplierMap.get('PENDING') ?? 0) + (supplierMap.get('UNVERIFIED') ?? 0),
    missingProductDocumentation: Number(missingDocsRow?.total ?? 0),
  };
}

export async function listAdminProducts(options: {
  query?: string;
  category?: string;
  productStatus?: string;
  publicationStatus?: string;
  complianceStatus?: string;
  sort?: string;
  page?: number;
  pageSize?: number;
}) {
  const db = requireDb();
  const page = Math.max(1, options.page ?? 1);
  const pageSize = Math.min(100, Math.max(1, options.pageSize ?? 30));
  const offset = (page - 1) * pageSize;

  const conditions = [];

  if (options.query && options.query.trim().length > 0) {
    const term = `%${options.query.trim()}%`;
    conditions.push(
      or(
        ilike(products.name, term),
        ilike(products.slug, term),
        ilike(products.sku, term),
        ilike(products.category, term),
        ilike(products.productType, term),
        sql`EXISTS (
          SELECT 1 FROM product_variants pv
          WHERE pv.product_id = ${products.id}
            AND (pv.sku ILIKE ${term} OR pv.variant_name ILIKE ${term})
        )`
      )
    );
  }

  if (options.category && options.category !== 'ALL') {
    conditions.push(eq(products.category, options.category));
  }

  if (options.productStatus && options.productStatus !== 'ALL') {
    conditions.push(
      eq(
        products.productStatus,
        options.productStatus as typeof products.productStatus.enumValues[number]
      )
    );
  }

  if (options.publicationStatus && options.publicationStatus !== 'ALL') {
    conditions.push(
      eq(
        products.publicationStatus,
        options.publicationStatus as typeof products.publicationStatus.enumValues[number]
      )
    );
  }

  if (options.complianceStatus && options.complianceStatus !== 'ALL') {
    conditions.push(
      eq(
        products.complianceStatus,
        options.complianceStatus as typeof products.complianceStatus.enumValues[number]
      )
    );
  }

  const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

  const variantCountExpr = sql<number>`(
    SELECT COUNT(*)::int FROM product_variants pv WHERE pv.product_id = ${products.id}
  )`;

  const orderByClauses =
    options.sort === 'name-asc'
      ? [asc(products.name)]
      : options.sort === 'name-desc'
      ? [desc(products.name)]
      : options.sort === 'category-asc'
      ? [asc(products.category), asc(products.name)]
      : options.sort === 'status-asc'
      ? [asc(products.productStatus), asc(products.name)]
      : options.sort === 'variants-desc'
      ? [desc(variantCountExpr), asc(products.name)]
      : [desc(products.updatedAt), asc(products.name)];

  const [[totalRow], catRows, rows] = await Promise.all([
    db.select({ value: count() }).from(products).where(whereClause),
    db
      .selectDistinct({ category: products.category })
      .from(products)
      .orderBy(asc(products.category)),
    db
      .select({
        id: products.id,
        name: products.name,
        slug: products.slug,
        sku: products.sku,
        category: products.category,
        productType: products.productType,
        publicSummary: products.publicSummary,
        publicDescription: products.publicDescription,
        publicImagesJson: products.publicImagesJson,
        internalDescription: products.internalDescription,
        productStatus: products.productStatus,
        complianceStatus: products.complianceStatus,
        publicationStatus: products.publicationStatus,
        containsControlledSubstance: products.containsControlledSubstance,
        supplierId: products.supplierId,
        supplierName: suppliers.legalName,
        supplierVerificationStatus: suppliers.verificationStatus,
        updatedAt: products.updatedAt,
        createdAt: products.createdAt,
      })
      .from(products)
      .leftJoin(suppliers, eq(products.supplierId, suppliers.id))
      .where(whereClause)
      .orderBy(...orderByClauses)
      .limit(pageSize)
      .offset(offset),
  ]);

  const productIds = rows.map((r) => r.id);

  const [variantStatsRows, importSourceRows, colLinkRows] =
    productIds.length > 0
      ? await Promise.all([
          db
            .select({
              productId: productVariants.productId,
              variantCount: sql<number>`COUNT(*)::int`,
              activeVariantCount: sql<number>`COUNT(*) FILTER (WHERE ${productVariants.variantStatus} = 'ACTIVE')::int`,
              minPriceMinorUnits: sql<number | null>`MIN(${productVariants.priceMinorUnits}) FILTER (WHERE ${productVariants.variantStatus} = 'ACTIVE' AND ${productVariants.priceMinorUnits} > 0)`,
              maxPriceMinorUnits: sql<number | null>`MAX(${productVariants.priceMinorUnits}) FILTER (WHERE ${productVariants.variantStatus} = 'ACTIVE' AND ${productVariants.priceMinorUnits} > 0)`,
            })
            .from(productVariants)
            .where(inArray(productVariants.productId, productIds))
            .groupBy(productVariants.productId),
          db
            .select({
              mappedProductId: catalogueImportItems.mappedProductId,
              sourceCurrency: catalogueImportItems.sourceCurrency,
              sourcePriceMinorUnits: catalogueImportItems.sourcePriceMinorUnits,
              legalClassificationStatus:
                catalogueImportItems.legalClassificationStatus,
            })
            .from(catalogueImportItems)
            .where(inArray(catalogueImportItems.mappedProductId, productIds))
            .orderBy(desc(catalogueImportItems.updatedAt)),
          db
            .select({
              productId: productCollections.productId,
              collectionId: productCollections.collectionId,
            })
            .from(productCollections)
            .where(inArray(productCollections.productId, productIds)),
        ])
      : [[], [], []];

  const statsMap = new Map<string, (typeof variantStatsRows)[number]>();
  for (const s of variantStatsRows) {
    statsMap.set(s.productId, s);
  }

  const importMap = new Map<string, (typeof importSourceRows)[number]>();
  for (const imp of importSourceRows) {
    if (imp.mappedProductId && !importMap.has(imp.mappedProductId)) {
      importMap.set(imp.mappedProductId, imp);
    }
  }

  const colsMap = new Map<string, string[]>();
  for (const link of colLinkRows) {
    const arr = colsMap.get(link.productId) ?? [];
    arr.push(link.collectionId);
    colsMap.set(link.productId, arr);
  }

  const items = rows.map((row) => {
    const vStats = statsMap.get(row.id);
    const imp = importMap.get(row.id);
    const primaryImg =
      row.publicImagesJson?.find((img) => img.isPrimary) ??
      row.publicImagesJson?.[0];
    return {
      id: row.id,
      name: row.name,
      slug: row.slug,
      sku: row.sku,
      category: row.category,
      productType: row.productType,
      publicSummary: row.publicSummary,
      publicDescription: row.publicDescription,
      primaryImageUrl: primaryImg?.url ?? null,
      imageCount: row.publicImagesJson?.length ?? 0,
      productStatus: row.productStatus,
      complianceStatus: row.complianceStatus,
      publicationStatus: row.publicationStatus,
      containsControlledSubstance: row.containsControlledSubstance,
      isOrdinaryMerchandise: isOrdinaryNonControlledProduct({
        name: row.name,
        category: row.category,
        productType: row.productType,
        internalDescription: row.internalDescription,
        containsControlledSubstance: row.containsControlledSubstance,
      }),
      supplierId: row.supplierId,
      supplierName: row.supplierName,
      supplierVerificationStatus: row.supplierVerificationStatus,
      variantCount: Number(vStats?.variantCount ?? 0),
      activeVariantCount: Number(vStats?.activeVariantCount ?? 0),
      minPriceMinorUnits:
        vStats?.minPriceMinorUnits !== null && vStats?.minPriceMinorUnits !== undefined
          ? Number(vStats.minPriceMinorUnits)
          : null,
      maxPriceMinorUnits:
        vStats?.maxPriceMinorUnits !== null && vStats?.maxPriceMinorUnits !== undefined
          ? Number(vStats.maxPriceMinorUnits)
          : null,
      sourceCurrency: imp?.sourceCurrency ?? null,
      sourcePriceMinorUnits:
        imp?.sourcePriceMinorUnits !== null && imp?.sourcePriceMinorUnits !== undefined
          ? Number(imp.sourcePriceMinorUnits)
          : null,
      legalClassificationStatus: imp?.legalClassificationStatus ?? null,
      collectionIds: colsMap.get(row.id) ?? [],
      updatedAt: row.updatedAt,
      createdAt: row.createdAt,
    };
  });

  return {
    items,
    availableCategories: catRows.map((c) => c.category),
    totalCount: Number(totalRow?.value ?? 0),
    page,
    pageSize,
  };
}

export async function getAdminProductDetail(productId: string) {
  const db = requireDb();

  const [product] = await db
    .select()
    .from(products)
    .where(eq(products.id, productId))
    .limit(1);

  if (!product) return null;

  const [supplier] = product.supplierId
    ? await db
        .select()
        .from(suppliers)
        .where(eq(suppliers.id, product.supplierId))
        .limit(1)
    : [];

  const [
    variants,
    ingredients,
    allergens,
    nutrition,
    documents,
    reviews,
    history,
    linkedCollections,
    allCollections,
    sourceImportRows,
  ] = await Promise.all([
    db
      .select()
      .from(productVariants)
      .where(eq(productVariants.productId, productId))
      .orderBy(asc(productVariants.variantStatus), asc(productVariants.variantName)),
    db.select().from(productIngredients).where(eq(productIngredients.productId, productId)),
    db.select().from(productAllergens).where(eq(productAllergens.productId, productId)),
    db.select().from(productNutrition).where(eq(productNutrition.productId, productId)),
    db
      .select({
        id: productDocumentation.id,
        documentType: productDocumentation.documentType,
        documentReference: productDocumentation.documentReference,
        issuingOrganisation: productDocumentation.issuingOrganisation,
        issueDate: productDocumentation.issueDate,
        expiryDate: productDocumentation.expiryDate,
        documentStatus: productDocumentation.documentStatus,
        originalFilename: productDocumentation.originalFilename,
        mimeType: productDocumentation.mimeType,
        byteSize: productDocumentation.byteSize,
        createdAt: productDocumentation.createdAt,
      })
      .from(productDocumentation)
      .where(eq(productDocumentation.productId, productId)),
    db
      .select()
      .from(productComplianceReviews)
      .where(eq(productComplianceReviews.productId, productId))
      .orderBy(desc(productComplianceReviews.createdAt)),
    db
      .select()
      .from(productStatusHistory)
      .where(eq(productStatusHistory.productId, productId))
      .orderBy(desc(productStatusHistory.createdAt)),
    db
      .select({
        id: collections.id,
        slug: collections.slug,
        title: collections.title,
        sortOrder: productCollections.sortOrder,
      })
      .from(productCollections)
      .innerJoin(collections, eq(productCollections.collectionId, collections.id))
      .where(eq(productCollections.productId, productId)),
    listAdminCollections(),
    db
      .select({
        id: catalogueImportItems.id,
        sourceUrl: catalogueImportItems.sourceUrl,
        sourceCategory: catalogueImportItems.sourceCategory,
        sourceCurrency: catalogueImportItems.sourceCurrency,
        sourcePriceMinorUnits: catalogueImportItems.sourcePriceMinorUnits,
        legalClassificationStatus: catalogueImportItems.legalClassificationStatus,
        legalClassificationBasis: catalogueImportItems.legalClassificationBasis,
        contentRightsStatus: catalogueImportItems.contentRightsStatus,
      })
      .from(catalogueImportItems)
      .where(eq(catalogueImportItems.mappedProductId, productId))
      .orderBy(desc(catalogueImportItems.updatedAt))
      .limit(1),
  ]);

  const eligibility = evaluatePublicCatalogueEligibility({
    product,
    supplier: supplier ?? null,
    latestReview: reviews[0] ?? null,
    documents,
    variants,
  });

  return {
    product,
    supplier: supplier ?? null,
    collections: linkedCollections,
    allCollections,
    sourceReference: sourceImportRows[0] ?? null,
    eligibility,
    variants,
    ingredients,
    allergens,
    nutrition,
    documents,
    reviews,
    history,
  };
}

export async function createAdminProduct(input: {
  supplierId?: string | null;
  name: string;
  slug: string;
  sku: string;
  publicSummary?: string | null;
  publicDescription?: string | null;
  publicImagesJson?: PublicProductImageMetadata[];
  collectionIds?: string[];
  internalDescription: string;
  category: string;
  productType: string;
  countryOfOrigin?: string | null;
  containsControlledSubstance?: boolean;
  initialVariant: {
    variantName: string;
    sku: string;
    size?: string | null;
    packaging?: string | null;
    priceMinorUnits: number;
    inventoryQuantity?: number;
    availabilityStatus?:
      | 'IN_STOCK'
      | 'LOW_STOCK'
      | 'OUT_OF_STOCK'
      | 'PRE_ORDER'
      | 'PREVIEW_UNAVAILABLE';
  };
  ingredients?: Array<{
    ingredientName: string;
    ingredientDescription?: string | null;
    quantity?: string | null;
    unit?: string | null;
    ingredientSource?: string | null;
  }>;
  allergens?: Array<{
    allergenName: string;
    allergenStatus: 'CONTAINS' | 'MAY_CONTAIN' | 'FREE_FROM' | 'PENDING_ASSESSMENT';
    disclosureNotes?: string | null;
  }>;
  actorUserId: string;
  actorEmail: string;
  ipAddress?: string | null;
}) {
  const db = requireDb();

  if (input.publicImagesJson) {
    for (const img of input.publicImagesJson) {
      if (!isSafePublicImageUrl(img.url)) {
        const err = new Error(
          'Product images must use uploaded studio assets or approved HTTPS URLs (hotlinking sillyfarms.co is not permitted).'
        ) as Error & { status?: number };
        err.status = 400;
        throw err;
      }
    }
  }

  return db.transaction(async (tx) => {
    const isControlled = Boolean(input.containsControlledSubstance);
    // Every new product starts in PENDING_REVIEW / PENDING and PREVIEW_ONLY (never directly PUBLISHED)
    const initialProductStatus = isControlled ? 'BLOCKED' : 'PENDING_REVIEW';
    const initialComplianceStatus = isControlled ? 'BLOCKED' : 'PENDING';

    const [created] = await tx
      .insert(products)
      .values({
        supplierId: input.supplierId || null,
        name: input.name.trim(),
        slug: input.slug.trim().toLowerCase(),
        sku: input.sku.trim().toUpperCase(),
        publicSummary: input.publicSummary?.trim() || null,
        publicDescription: input.publicDescription?.trim() || null,
        publicImagesJson: input.publicImagesJson ?? [],
        internalDescription: input.internalDescription.trim(),
        category: input.category.trim(),
        productType: input.productType.trim(),
        productStatus: initialProductStatus,
        complianceStatus: initialComplianceStatus,
        publicationStatus: 'PREVIEW_ONLY',
        containsControlledSubstance: isControlled,
        countryOfOrigin: input.countryOfOrigin?.trim() || null,
        createdBy: input.actorUserId,
      })
      .returning();

    if (input.collectionIds && input.collectionIds.length > 0) {
      const validCols = await tx
        .select({ id: collections.id })
        .from(collections)
        .where(inArray(collections.id, input.collectionIds));
      if (validCols.length > 0) {
        await tx.insert(productCollections).values(
          validCols.map((col, idx) => ({
            productId: created.id,
            collectionId: col.id,
            sortOrder: idx + 1,
          }))
        );
      }
    }

    await tx.insert(productVariants).values({
      productId: created.id,
      variantName: input.initialVariant.variantName.trim(),
      sku: input.initialVariant.sku.trim().toUpperCase(),
      size: input.initialVariant.size?.trim() || null,
      packaging: input.initialVariant.packaging?.trim() || null,
      priceMinorUnits: Math.max(0, Math.floor(input.initialVariant.priceMinorUnits)),
      currency: 'GBP',
      inventoryQuantity: Math.max(0, Math.floor(input.initialVariant.inventoryQuantity ?? 0)),
      availabilityStatus:
        input.initialVariant.availabilityStatus ?? 'PREVIEW_UNAVAILABLE',
      variantStatus: 'ACTIVE',
    });

    if (input.ingredients && input.ingredients.length > 0) {
      await tx.insert(productIngredients).values(
        input.ingredients.map((ing) => ({
          productId: created.id,
          ingredientName: ing.ingredientName.trim(),
          ingredientDescription: ing.ingredientDescription?.trim() || null,
          quantity: ing.quantity?.trim() || null,
          unit: ing.unit?.trim() || null,
          ingredientSource: ing.ingredientSource?.trim() || null,
          verificationStatus: 'PENDING' as const,
        }))
      );
    }

    if (input.allergens && input.allergens.length > 0) {
      await tx.insert(productAllergens).values(
        input.allergens.map((all) => ({
          productId: created.id,
          allergenName: all.allergenName.trim(),
          allergenStatus: all.allergenStatus,
          disclosureNotes: all.disclosureNotes?.trim() || null,
        }))
      );
    }

    await tx.insert(productComplianceReviews).values({
      productId: created.id,
      reviewStatus: initialComplianceStatus,
      reviewNotes: isControlled
        ? 'Automatically blocked on creation due to controlled substance flag.'
        : 'Initial compliance review queue entry created automatically.',
    });

    await tx.insert(productStatusHistory).values({
      productId: created.id,
      previousStatus: 'NONE',
      newStatus: initialProductStatus,
      changedBy: input.actorUserId,
      reason: isControlled
        ? 'Created with controlled substance flag (auto-blocked).'
        : 'Product created in PENDING_REVIEW / PREVIEW_ONLY workflow state.',
    });

    await appendAuditLog(tx, {
      actorUserId: input.actorUserId,
      actorEmail: input.actorEmail,
      action: isControlled ? 'PRODUCT_BLOCKED' : 'PRODUCT_CREATED',
      targetType: 'product',
      targetId: created.id,
      details: {
        sku: created.sku,
        productStatus: created.productStatus,
        complianceStatus: created.complianceStatus,
        publicationStatus: created.publicationStatus,
      },
      ipAddress: input.ipAddress ?? null,
    });

    return created;
  });
}

export async function updateAdminProduct(input: {
  productId: string;
  supplierId?: string | null;
  name?: string;
  sku?: string | null;
  publicSummary?: string | null;
  publicDescription?: string | null;
  publicImagesJson?: PublicProductImageMetadata[];
  collectionIds?: string[];
  publicationStatus?: 'DRAFT' | 'PREVIEW_ONLY' | 'PUBLISHED' | 'ARCHIVED';
  archiveAction?: 'ARCHIVE' | 'RESTORE';
  internalDescription?: string;
  category?: string;
  productType?: string;
  countryOfOrigin?: string | null;
  containsControlledSubstance?: boolean;
  actorUserId: string;
  actorEmail: string;
  ipAddress?: string | null;
}) {
  const db = requireDb();

  if (input.publicImagesJson) {
    for (const img of input.publicImagesJson) {
      if (!isSafePublicImageUrl(img.url)) {
        const err = new Error(
          'Product images must use uploaded studio assets or approved HTTPS URLs (hotlinking sillyfarms.co is not permitted).'
        ) as Error & { status?: number };
        err.status = 400;
        throw err;
      }
    }
  }

  try {
    return await db.transaction(async (tx) => {
      const [existing] = await tx
        .select()
        .from(products)
        .where(eq(products.id, input.productId))
        .limit(1);

      if (!existing) {
        const err = new Error('Product not found.') as Error & { status?: number };
        err.status = 404;
        throw err;
      }

      const controlled =
        input.containsControlledSubstance ?? existing.containsControlledSubstance;

      const nextName = input.name?.trim() ?? existing.name;
      const nextCategory = input.category?.trim() ?? existing.category;
      const nextProductType = input.productType?.trim() ?? existing.productType;
      const nextInternalDesc =
        input.internalDescription?.trim() ?? existing.internalDescription;
      const nextPublicSummary =
        input.publicSummary !== undefined
          ? input.publicSummary?.trim() || null
          : existing.publicSummary;
      const nextPublicDescription =
        input.publicDescription !== undefined
          ? input.publicDescription?.trim() || null
          : existing.publicDescription;
      const nextPublicImages = input.publicImagesJson ?? existing.publicImagesJson;
      const nextSupplierId =
        input.supplierId !== undefined ? input.supplierId : existing.supplierId;
      const nextSku =
        input.sku !== undefined
          ? input.sku && input.sku.trim().length > 0
            ? input.sku.trim().toUpperCase()
            : null
          : existing.sku;

      const isOrdinaryAfterUpdate = isOrdinaryNonControlledProduct({
        name: nextName,
        category: nextCategory,
        productType: nextProductType,
        internalDescription: nextInternalDesc,
        containsControlledSubstance: controlled,
      });

      const specFieldsModified =
        input.supplierId !== undefined ||
        input.name !== undefined ||
        input.sku !== undefined ||
        input.publicSummary !== undefined ||
        input.publicDescription !== undefined ||
        input.publicImagesJson !== undefined ||
        input.collectionIds !== undefined ||
        input.internalDescription !== undefined ||
        input.category !== undefined ||
        input.productType !== undefined ||
        input.countryOfOrigin !== undefined ||
        (input.containsControlledSubstance !== undefined &&
          input.containsControlledSubstance !== existing.containsControlledSubstance);

      let nextProductStatus = existing.productStatus;
      let nextComplianceStatus = existing.complianceStatus;
      let nextPublicationStatus = existing.publicationStatus;

      if (input.archiveAction === 'ARCHIVE' || input.publicationStatus === 'ARCHIVED') {
        nextProductStatus = 'ARCHIVED';
        nextPublicationStatus = 'ARCHIVED';
        if (controlled) {
          nextComplianceStatus = 'BLOCKED';
        }
      } else if (input.archiveAction === 'RESTORE') {
        nextProductStatus = controlled ? 'BLOCKED' : 'PENDING_REVIEW';
        nextComplianceStatus = controlled ? 'BLOCKED' : 'PENDING';
        nextPublicationStatus = 'PREVIEW_ONLY';
      } else if (controlled) {
        nextProductStatus = 'BLOCKED';
        nextComplianceStatus = 'BLOCKED';
        nextPublicationStatus = 'PREVIEW_ONLY';
      } else if (
        specFieldsModified &&
        existing.productStatus === 'APPROVED' &&
        !isOrdinaryAfterUpdate
      ) {
        // Strict compliance protection: editing an approved ingestible/botanical item resets approval
        nextProductStatus = 'PENDING_REVIEW';
        nextComplianceStatus = 'PENDING';
        nextPublicationStatus = 'PREVIEW_ONLY';
      }

      const [updated] = await tx
        .update(products)
        .set({
          supplierId: nextSupplierId,
          name: nextName,
          sku: nextSku,
          publicSummary: nextPublicSummary,
          publicDescription: nextPublicDescription,
          publicImagesJson: nextPublicImages,
          internalDescription: nextInternalDesc,
          category: nextCategory,
          productType: nextProductType,
          countryOfOrigin:
            input.countryOfOrigin !== undefined
              ? input.countryOfOrigin?.trim() || null
              : existing.countryOfOrigin,
          containsControlledSubstance: controlled,
          productStatus: nextProductStatus,
          complianceStatus: nextComplianceStatus,
          publicationStatus: nextPublicationStatus,
          updatedAt: new Date(),
        })
        .where(eq(products.id, input.productId))
        .returning();

      if (input.collectionIds !== undefined) {
        await tx
          .delete(productCollections)
          .where(eq(productCollections.productId, updated.id));

        if (input.collectionIds.length > 0) {
          const validCols = await tx
            .select({ id: collections.id })
            .from(collections)
            .where(inArray(collections.id, input.collectionIds));
          if (validCols.length > 0) {
            await tx.insert(productCollections).values(
              validCols.map((col, idx) => ({
                productId: updated.id,
                collectionId: col.id,
                sortOrder: idx + 1,
              }))
            );
          }
        }
      }

      if (
        input.publicationStatus !== undefined &&
        input.publicationStatus !== 'ARCHIVED' &&
        input.archiveAction === undefined &&
        !controlled
      ) {
        if (input.publicationStatus === 'PUBLISHED') {
          const [supplier] = nextSupplierId
            ? await tx
                .select({ verificationStatus: suppliers.verificationStatus })
                .from(suppliers)
                .where(eq(suppliers.id, nextSupplierId))
                .limit(1)
            : [];
          const [latestReview] = await tx
            .select()
            .from(productComplianceReviews)
            .where(eq(productComplianceReviews.productId, existing.id))
            .orderBy(desc(productComplianceReviews.createdAt))
            .limit(1);
          const docs = await tx
            .select({
              documentStatus: productDocumentation.documentStatus,
              expiryDate: productDocumentation.expiryDate,
            })
            .from(productDocumentation)
            .where(eq(productDocumentation.productId, existing.id));
          const variants = await tx
            .select({
              priceMinorUnits: productVariants.priceMinorUnits,
              variantStatus: productVariants.variantStatus,
            })
            .from(productVariants)
            .where(eq(productVariants.productId, existing.id));

          const check = evaluatePublicCatalogueEligibility({
            product: {
              id: existing.id,
              name: nextName,
              slug: existing.slug,
              publicDescription: nextPublicDescription,
              category: nextCategory,
              productType: nextProductType,
              internalDescription: nextInternalDesc,
              productStatus: nextProductStatus,
              complianceStatus: nextComplianceStatus,
              publicationStatus: 'PUBLISHED',
              containsControlledSubstance: controlled,
            },
            supplier: supplier ?? null,
            latestReview: latestReview ?? null,
            documents: docs,
            variants,
          });

          if (!check.eligible) {
            const err = new Error(
              `Cannot publish product: failed mandatory eligibility checks (${check.rejectionReasons.join(', ')}).`
            ) as Error & { status?: number; code?: string };
            err.status = 422;
            err.code = 'PUBLICATION_NOT_ELIGIBLE';
            throw err;
          }
        }

        if (nextPublicationStatus !== input.publicationStatus) {
          const [rePublished] = await tx
            .update(products)
            .set({
              publicationStatus: input.publicationStatus,
              updatedAt: new Date(),
            })
            .where(eq(products.id, existing.id))
            .returning();
          Object.assign(updated, rePublished);
          nextPublicationStatus = input.publicationStatus;
        }
      }

      if (
        nextProductStatus !== existing.productStatus ||
        nextPublicationStatus !== existing.publicationStatus
      ) {
        await tx.insert(productStatusHistory).values({
          productId: updated.id,
          previousStatus: `${existing.productStatus}/${existing.publicationStatus}`,
          newStatus: `${nextProductStatus}/${nextPublicationStatus}`,
          changedBy: input.actorUserId,
          reason:
            input.archiveAction === 'ARCHIVE' || nextPublicationStatus === 'ARCHIVED'
              ? 'Product archived from active catalogue (historical record retained).'
              : input.archiveAction === 'RESTORE'
              ? 'Product restored from archive into PENDING_REVIEW / PREVIEW_ONLY.'
              : controlled
              ? 'Controlled substance restriction triggered on update.'
              : specFieldsModified && existing.productStatus === 'APPROVED' && !isOrdinaryAfterUpdate
              ? 'Product specification modified; re-queued for compliance review and withdrawn from live publication.'
              : `Publication status updated to ${nextPublicationStatus}.`,
        });
      }

      await appendAuditLog(tx, {
        actorUserId: input.actorUserId,
        actorEmail: input.actorEmail,
        action:
          nextProductStatus === 'ARCHIVED' ? 'PRODUCT_ARCHIVED' : 'PRODUCT_CHANGED',
        targetType: 'product',
        targetId: updated.id,
        details: {
          previousStatus: existing.productStatus,
          newStatus: updated.productStatus,
          previousPublicationStatus: existing.publicationStatus,
          newPublicationStatus: updated.publicationStatus,
        },
        ipAddress: input.ipAddress ?? null,
      });

      return updated;
    });
  } catch (err) {
    if (isPgUniqueViolation(err)) {
      const conflict = new Error(
        'A product with this SKU already exists. SKUs must be unique when assigned.'
      ) as Error & { status?: number; code?: string };
      conflict.status = 409;
      conflict.code = 'DUPLICATE_SKU';
      throw conflict;
    }
    throw err;
  }
}

export async function getAdminProductPreviewDto(productId: string) {
  const detail = await getAdminProductDetail(productId);
  if (!detail) return null;

  const { mapPublicProductToDto } = await import(
    '../../services/catalogue/catalogueMapper.ts'
  );

  const collectionSlugs = detail.collections.map((c) => c.slug);
  const safeDocs = detail.documents.map((d) => ({
    id: d.id,
    documentType: d.documentType,
    issuingOrganisation: d.issuingOrganisation,
    issueDate: d.issueDate,
    expiryDate: d.expiryDate,
    documentStatus: d.documentStatus,
  }));

  const previewProduct = mapPublicProductToDto({
    product: detail.product,
    supplier: detail.supplier
      ? {
          legalName: detail.supplier.legalName,
          tradingName: detail.supplier.tradingName,
          country: detail.supplier.country,
          verificationStatus: detail.supplier.verificationStatus,
        }
      : null,
    collectionSlugs,
    variants: detail.variants,
    ingredients: detail.ingredients,
    allergens: detail.allergens,
    nutrition: detail.nutrition,
    documents: safeDocs,
    approvedReview: detail.reviews[0]?.decisionDate
      ? { decisionDate: detail.reviews[0].decisionDate }
      : null,
  });

  return {
    previewProduct: {
      ...previewProduct,
      publicationStatus: detail.product.publicationStatus,
    },
    eligibility: detail.eligibility,
    collectionIds: detail.collections.map((c) => c.id),
    collectionSlugs,
    hasCustomImages: (detail.product.publicImagesJson?.length ?? 0) > 0,
    isPublished: detail.product.publicationStatus === 'PUBLISHED',
  };
}

export async function simplifiedPublishOrdinaryProduct(input: {
  productId: string;
  publish: boolean;
  explicitConfirmation?: boolean;
  actorUserId: string;
  actorEmail: string;
  ipAddress?: string | null;
}) {
  const db = requireDb();

  if (input.publish && input.explicitConfirmation === false) {
    const err = new Error(
      'Explicit administrator confirmation is required before publishing to the public storefront.'
    ) as Error & { status?: number; code?: string };
    err.status = 400;
    err.code = 'CONFIRMATION_REQUIRED';
    throw err;
  }

  return db.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(products)
      .where(eq(products.id, input.productId))
      .limit(1);

    if (!existing) {
      const err = new Error('Product not found.') as Error & { status?: number };
      err.status = 404;
      throw err;
    }

    if (existing.containsControlledSubstance) {
      const err = new Error(
        'Controlled or prohibited substance products can never be approved.'
      ) as Error & { status?: number; code?: string };
      err.status = 422;
      err.code = 'CONTROLLED_SUBSTANCE_PROHIBITED';
      throw err;
    }

    if (
      !isOrdinaryNonControlledProduct({
        name: existing.name,
        category: existing.category,
        productType: existing.productType,
        internalDescription: existing.internalDescription,
        containsControlledSubstance: existing.containsControlledSubstance,
      })
    ) {
      const err = new Error(
        'Simplified publication applies strictly to ordinary non-controlled merchandise (such as clothing or storage vessels). Ingestible and botanical products require full compliance review, verified supplier, and verified documentation.'
      ) as Error & { status?: number; code?: string };
      err.status = 422;
      err.code = 'STRICT_COMPLIANCE_REQUIRED';
      throw err;
    }

    if (!existing.publicDescription || existing.publicDescription.trim().length < 10) {
      const err = new Error(
        'Curated public product description (at least 10 characters) is required before publication.'
      ) as Error & { status?: number; code?: string };
      err.status = 422;
      err.code = 'MISSING_PUBLIC_PRESENTATION';
      throw err;
    }

    if (input.publish) {
      const linkedCollections = await tx
        .select({ collectionId: productCollections.collectionId })
        .from(productCollections)
        .where(eq(productCollections.productId, existing.id));

      if (linkedCollections.length === 0) {
        const err = new Error(
          'Assign this product to at least one storefront collection before publishing.'
        ) as Error & { status?: number; code?: string };
        err.status = 422;
        err.code = 'MISSING_COLLECTION_ASSIGNMENT';
        throw err;
      }
    }

    const variants = await tx
      .select({
        priceMinorUnits: productVariants.priceMinorUnits,
        variantStatus: productVariants.variantStatus,
      })
      .from(productVariants)
      .where(eq(productVariants.productId, existing.id));

    const hasValidPrice = variants.some(
      (v) =>
        v.variantStatus !== 'ARCHIVED' &&
        Number.isInteger(v.priceMinorUnits) &&
        v.priceMinorUnits > 0
    );

    if (!hasValidPrice) {
      const err = new Error(
        'At least one active variant must have an explicit UK GBP retail price above £0.00 before publishing.'
      ) as Error & { status?: number; code?: string };
      err.status = 422;
      err.code = 'MISSING_VALID_VARIANT_PRICING';
      throw err;
    }

    const nextPublicationStatus = input.publish ? 'PUBLISHED' : 'PREVIEW_ONLY';

    const [updated] = await tx
      .update(products)
      .set({
        productStatus: 'APPROVED',
        complianceStatus: 'APPROVED',
        publicationStatus: nextPublicationStatus,
        updatedAt: new Date(),
      })
      .where(eq(products.id, existing.id))
      .returning();

    await tx.insert(productStatusHistory).values({
      productId: existing.id,
      previousStatus: `${existing.productStatus}/${existing.publicationStatus}`,
      newStatus: `APPROVED/${nextPublicationStatus}`,
      changedBy: input.actorUserId,
      reason:
        'Cleared simplified publication check for ordinary non-controlled retail merchandise.',
    });

    await appendAuditLog(tx, {
      actorUserId: input.actorUserId,
      actorEmail: input.actorEmail,
      action: 'PRODUCT_SIMPLIFIED_PUBLISH',
      targetType: 'product',
      targetId: existing.id,
      details: {
        publicationStatus: nextPublicationStatus,
        explicitConfirmation: input.explicitConfirmation ?? true,
      },
      ipAddress: input.ipAddress ?? null,
    });

    return updated;
  });
}

export async function bulkUpdateProductArchiveState(input: {
  productIds: readonly string[];
  action: 'ARCHIVE' | 'RESTORE';
  actorUserId: string;
  actorEmail: string;
  ipAddress?: string | null;
}) {
  const db = requireDb();
  const uniqueIds = Array.from(new Set(input.productIds));
  if (uniqueIds.length === 0) {
    return { updatedCount: 0 };
  }

  return db.transaction(async (tx) => {
    const existingRows = await tx
      .select()
      .from(products)
      .where(inArray(products.id, uniqueIds));

    let updatedCount = 0;

    for (const existing of existingRows) {
      if (input.action === 'ARCHIVE') {
        if (existing.productStatus === 'ARCHIVED' && existing.publicationStatus === 'ARCHIVED') {
          continue;
        }
        await tx
          .update(products)
          .set({
            productStatus: 'ARCHIVED',
            publicationStatus: 'ARCHIVED',
            updatedAt: new Date(),
          })
          .where(eq(products.id, existing.id));

        await tx.insert(productStatusHistory).values({
          productId: existing.id,
          previousStatus: `${existing.productStatus}/${existing.publicationStatus}`,
          newStatus: 'ARCHIVED/ARCHIVED',
          changedBy: input.actorUserId,
          reason: 'Bulk archived from Product Management.',
        });

        await appendAuditLog(tx, {
          actorUserId: input.actorUserId,
          actorEmail: input.actorEmail,
          action: 'PRODUCT_ARCHIVED',
          targetType: 'product',
          targetId: existing.id,
          details: { bulk: true },
          ipAddress: input.ipAddress ?? null,
        });
        updatedCount += 1;
      } else {
        if (existing.productStatus !== 'ARCHIVED') {
          continue;
        }
        const restoredStatus = existing.containsControlledSubstance
          ? 'BLOCKED'
          : 'PENDING_REVIEW';
        const restoredCompliance = existing.containsControlledSubstance
          ? 'BLOCKED'
          : 'PENDING';

        await tx
          .update(products)
          .set({
            productStatus: restoredStatus,
            complianceStatus: restoredCompliance,
            publicationStatus: 'PREVIEW_ONLY',
            updatedAt: new Date(),
          })
          .where(eq(products.id, existing.id));

        await tx.insert(productStatusHistory).values({
          productId: existing.id,
          previousStatus: `${existing.productStatus}/${existing.publicationStatus}`,
          newStatus: `${restoredStatus}/PREVIEW_ONLY`,
          changedBy: input.actorUserId,
          reason: 'Bulk restored from archive to PREVIEW_ONLY.',
        });

        await appendAuditLog(tx, {
          actorUserId: input.actorUserId,
          actorEmail: input.actorEmail,
          action: 'PRODUCT_RESTORED',
          targetType: 'product',
          targetId: existing.id,
          details: { bulk: true },
          ipAddress: input.ipAddress ?? null,
        });
        updatedCount += 1;
      }
    }

    return { updatedCount };
  });
}

export async function createAdminProductVariant(input: {
  productId: string;
  variantName: string;
  sku?: string | null;
  size?: string | null;
  packaging?: string | null;
  priceMinorUnits: number;
  inventoryQuantity: number;
  availabilityStatus:
    | 'IN_STOCK'
    | 'LOW_STOCK'
    | 'OUT_OF_STOCK'
    | 'PRE_ORDER'
    | 'PREVIEW_UNAVAILABLE';
  variantStatus?: 'ACTIVE' | 'ARCHIVED';
  actorUserId: string;
  actorEmail: string;
  ipAddress?: string | null;
}) {
  const db = requireDb();

  try {
    return await db.transaction(async (tx) => {
      const [prod] = await tx
        .select({ id: products.id })
        .from(products)
        .where(eq(products.id, input.productId))
        .limit(1);

      if (!prod) {
        const err = new Error('Product not found.') as Error & { status?: number };
        err.status = 404;
        throw err;
      }

      const normalizedSku =
        input.sku && input.sku.trim().length > 0
          ? input.sku.trim().toUpperCase()
          : null;

      const [created] = await tx
        .insert(productVariants)
        .values({
          productId: input.productId,
          variantName: input.variantName.trim(),
          sku: normalizedSku,
          size: input.size?.trim() || null,
          packaging: input.packaging?.trim() || null,
          priceMinorUnits: Math.max(0, Math.floor(input.priceMinorUnits)),
          currency: 'GBP',
          inventoryQuantity: Math.max(0, Math.floor(input.inventoryQuantity)),
          availabilityStatus: input.availabilityStatus,
          variantStatus: input.variantStatus ?? 'ACTIVE',
        })
        .returning();

      await appendAuditLog(tx, {
        actorUserId: input.actorUserId,
        actorEmail: input.actorEmail,
        action: 'PRODUCT_VARIANT_CREATED',
        targetType: 'product_variant',
        targetId: created.id,
        details: {
          productId: input.productId,
          variantName: created.variantName,
          sku: created.sku,
          priceMinorUnits: created.priceMinorUnits,
        },
        ipAddress: input.ipAddress ?? null,
      });

      return created;
    });
  } catch (err) {
    if (isPgUniqueViolation(err)) {
      const conflict = new Error(
        'A product variant with this SKU already exists.'
      ) as Error & { status?: number; code?: string };
      conflict.status = 409;
      conflict.code = 'DUPLICATE_SKU';
      throw conflict;
    }
    throw err;
  }
}

export async function updateAdminProductVariant(input: {
  variantId: string;
  variantName?: string;
  sku?: string | null;
  size?: string | null;
  packaging?: string | null;
  priceMinorUnits?: number;
  inventoryQuantity?: number;
  availabilityStatus?:
    | 'IN_STOCK'
    | 'LOW_STOCK'
    | 'OUT_OF_STOCK'
    | 'PRE_ORDER'
    | 'PREVIEW_UNAVAILABLE';
  variantStatus?: 'ACTIVE' | 'ARCHIVED';
  actorUserId: string;
  actorEmail: string;
  ipAddress?: string | null;
}) {
  const db = requireDb();

  try {
    return await db.transaction(async (tx) => {
      const [existing] = await tx
        .select()
        .from(productVariants)
        .where(eq(productVariants.id, input.variantId))
        .limit(1);

      if (!existing) {
        const err = new Error('Product variant not found.') as Error & { status?: number };
        err.status = 404;
        throw err;
      }

      const normalizedSku =
        input.sku !== undefined
          ? input.sku && input.sku.trim().length > 0
            ? input.sku.trim().toUpperCase()
            : null
          : existing.sku;

      const [updated] = await tx
        .update(productVariants)
        .set({
          variantName: input.variantName?.trim() ?? existing.variantName,
          sku: normalizedSku,
          size:
            input.size !== undefined
              ? input.size?.trim() || null
              : existing.size,
          packaging:
            input.packaging !== undefined
              ? input.packaging?.trim() || null
              : existing.packaging,
          priceMinorUnits:
            input.priceMinorUnits !== undefined
              ? Math.max(0, Math.floor(input.priceMinorUnits))
              : existing.priceMinorUnits,
          inventoryQuantity:
            input.inventoryQuantity !== undefined
              ? Math.max(0, Math.floor(input.inventoryQuantity))
              : existing.inventoryQuantity,
          availabilityStatus:
            input.availabilityStatus ?? existing.availabilityStatus,
          variantStatus: input.variantStatus ?? existing.variantStatus,
          updatedAt: new Date(),
        })
        .where(eq(productVariants.id, existing.id))
        .returning();

      // Safety guard: if a product is PUBLISHED but no longer has an active variant > £0.00, withdraw to PREVIEW_ONLY
      const [parent] = await tx
        .select({ publicationStatus: products.publicationStatus })
        .from(products)
        .where(eq(products.id, existing.productId))
        .limit(1);

      if (parent?.publicationStatus === 'PUBLISHED') {
        const siblingVariants = await tx
          .select({
            priceMinorUnits: productVariants.priceMinorUnits,
            variantStatus: productVariants.variantStatus,
          })
          .from(productVariants)
          .where(eq(productVariants.productId, existing.productId));

        const stillHasPricedActiveVariant = siblingVariants.some(
          (v) => v.variantStatus === 'ACTIVE' && v.priceMinorUnits > 0
        );

        if (!stillHasPricedActiveVariant) {
          await tx
            .update(products)
            .set({ publicationStatus: 'PREVIEW_ONLY', updatedAt: new Date() })
            .where(eq(products.id, existing.productId));

          await tx.insert(productStatusHistory).values({
            productId: existing.productId,
            previousStatus: 'APPROVED/PUBLISHED',
            newStatus: 'APPROVED/PREVIEW_ONLY',
            changedBy: input.actorUserId,
            reason:
              'Withdrawn to PREVIEW_ONLY because no active variant has a GBP price above £0.00.',
          });
        }
      }

      await appendAuditLog(tx, {
        actorUserId: input.actorUserId,
        actorEmail: input.actorEmail,
        action: 'PRODUCT_VARIANT_UPDATED',
        targetType: 'product_variant',
        targetId: updated.id,
        details: {
          productId: existing.productId,
          sku: updated.sku,
          priceMinorUnits: updated.priceMinorUnits,
          availabilityStatus: updated.availabilityStatus,
          variantStatus: updated.variantStatus,
        },
        ipAddress: input.ipAddress ?? null,
      });

      return updated;
    });
  } catch (err) {
    if (isPgUniqueViolation(err)) {
      const conflict = new Error(
        'A product variant with this SKU already exists.'
      ) as Error & { status?: number; code?: string };
      conflict.status = 409;
      conflict.code = 'DUPLICATE_SKU';
      throw conflict;
    }
    throw err;
  }
}

export async function bulkUpdateAdminProductVariants(input: {
  productId: string;
  variants: readonly {
    variantId: string;
    variantName?: string;
    sku?: string | null;
    size?: string | null;
    packaging?: string | null;
    priceMinorUnits?: number;
    inventoryQuantity?: number;
    availabilityStatus?:
      | 'IN_STOCK'
      | 'LOW_STOCK'
      | 'OUT_OF_STOCK'
      | 'PRE_ORDER'
      | 'PREVIEW_UNAVAILABLE';
    variantStatus?: 'ACTIVE' | 'ARCHIVED';
  }[];
  actorUserId: string;
  actorEmail: string;
  ipAddress?: string | null;
}) {
  const db = requireDb();

  try {
    return await db.transaction(async (tx) => {
      const [parent] = await tx
        .select({
          id: products.id,
          publicationStatus: products.publicationStatus,
        })
        .from(products)
        .where(eq(products.id, input.productId))
        .limit(1);

      if (!parent) {
        const err = new Error('Product not found.') as Error & { status?: number };
        err.status = 404;
        throw err;
      }

      const existingVariants = await tx
        .select()
        .from(productVariants)
        .where(eq(productVariants.productId, input.productId));

      const existingMap = new Map(existingVariants.map((v) => [v.id, v]));
      const updatedRows = [];

      for (const patch of input.variants) {
        const existing = existingMap.get(patch.variantId);
        if (!existing) {
          continue;
        }

        const normalizedSku =
          patch.sku !== undefined
            ? patch.sku && patch.sku.trim().length > 0
              ? patch.sku.trim().toUpperCase()
              : null
            : existing.sku;

        const [updated] = await tx
          .update(productVariants)
          .set({
            variantName: patch.variantName?.trim() || existing.variantName,
            sku: normalizedSku,
            size:
              patch.size !== undefined ? patch.size?.trim() || null : existing.size,
            packaging:
              patch.packaging !== undefined
                ? patch.packaging?.trim() || null
                : existing.packaging,
            priceMinorUnits:
              patch.priceMinorUnits !== undefined
                ? Math.max(0, Math.floor(patch.priceMinorUnits))
                : existing.priceMinorUnits,
            inventoryQuantity:
              patch.inventoryQuantity !== undefined
                ? Math.max(0, Math.floor(patch.inventoryQuantity))
                : existing.inventoryQuantity,
            availabilityStatus:
              patch.availabilityStatus ?? existing.availabilityStatus,
            variantStatus: patch.variantStatus ?? existing.variantStatus,
            updatedAt: new Date(),
          })
          .where(eq(productVariants.id, existing.id))
          .returning();

        updatedRows.push(updated);
      }

      if (parent.publicationStatus === 'PUBLISHED') {
        const siblingVariants = await tx
          .select({
            priceMinorUnits: productVariants.priceMinorUnits,
            variantStatus: productVariants.variantStatus,
          })
          .from(productVariants)
          .where(eq(productVariants.productId, input.productId));

        const stillHasPricedActiveVariant = siblingVariants.some(
          (v) => v.variantStatus === 'ACTIVE' && v.priceMinorUnits > 0
        );

        if (!stillHasPricedActiveVariant) {
          await tx
            .update(products)
            .set({ publicationStatus: 'PREVIEW_ONLY', updatedAt: new Date() })
            .where(eq(products.id, input.productId));

          await tx.insert(productStatusHistory).values({
            productId: input.productId,
            previousStatus: 'APPROVED/PUBLISHED',
            newStatus: 'APPROVED/PREVIEW_ONLY',
            changedBy: input.actorUserId,
            reason:
              'Withdrawn to PREVIEW_ONLY because no active variant has a GBP price above £0.00.',
          });
        }
      }

      await appendAuditLog(tx, {
        actorUserId: input.actorUserId,
        actorEmail: input.actorEmail,
        action: 'PRODUCT_VARIANTS_BULK_UPDATED',
        targetType: 'product',
        targetId: input.productId,
        details: {
          updatedCount: updatedRows.length,
        },
        ipAddress: input.ipAddress ?? null,
      });

      return updatedRows;
    });
  } catch (err) {
    if (isPgUniqueViolation(err)) {
      const conflict = new Error(
        'A product variant with this SKU already exists.'
      ) as Error & { status?: number; code?: string };
      conflict.status = 409;
      conflict.code = 'DUPLICATE_SKU';
      throw conflict;
    }
    throw err;
  }
}

export async function checkProductEligibilityInDb(productId: string, variantId?: string) {
  const db = requireDb();

  const [product] = await db
    .select()
    .from(products)
    .where(eq(products.id, productId))
    .limit(1);

  if (!product) {
    return {
      eligible: false,
      reasons: ['PRODUCT_NOT_FOUND'],
      message: 'Product record not found.',
    };
  }

  const [supplier] = product.supplierId
    ? await db
        .select()
        .from(suppliers)
        .where(eq(suppliers.id, product.supplierId))
        .limit(1)
    : [];

  const docs = await db
    .select({ id: productDocumentation.id, status: productDocumentation.documentStatus })
    .from(productDocumentation)
    .where(eq(productDocumentation.productId, productId));

  const variants = await db
    .select()
    .from(productVariants)
    .where(eq(productVariants.productId, productId));

  const ordinary = isOrdinaryNonControlledProduct(product);
  const selectedVariant = variantId
    ? variants.find((v) => v.id === variantId)
    : variants[0];

  const reasons: string[] = [];

  if (product.containsControlledSubstance) reasons.push('CONTROLLED_SUBSTANCE_PROHIBITED');
  if (product.productStatus !== 'APPROVED') reasons.push('PRODUCT_NOT_APPROVED');
  if (product.complianceStatus !== 'APPROVED') reasons.push('COMPLIANCE_NOT_APPROVED');
  if (product.publicationStatus !== 'PUBLISHED') reasons.push('NOT_PUBLISHED');
  if (!ordinary) {
    if (!supplier || supplier.verificationStatus !== 'VERIFIED') {
      reasons.push('SUPPLIER_NOT_VERIFIED');
    }
    if (!docs.some((d) => d.status === 'VERIFIED' || d.status === 'PENDING_VERIFICATION')) {
      reasons.push('MISSING_DOCUMENTATION');
    }
  }
  if (
    !selectedVariant ||
    selectedVariant.variantStatus === 'ARCHIVED' ||
    selectedVariant.inventoryQuantity <= 0
  ) {
    reasons.push('OUT_OF_STOCK');
  }

  return {
    eligible: reasons.length === 0,
    reasons,
    message:
      reasons.length === 0
        ? 'Database compliance checks passed (Preview Mode remains enforced separately).'
        : `Rejected by database compliance gate: ${reasons.join(', ')}`,
  };
}
