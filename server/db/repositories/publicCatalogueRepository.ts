import { and, asc, count, desc, eq, ilike, inArray, or, sql, type SQL } from 'drizzle-orm';
import type { CollectionWithCount } from '../../../src/types/collection.ts';
import type {
  PaginatedProductsResult,
  Product,
  ProductFilterOptions,
} from '../../../src/types/product.ts';
import type { PurchaseEligibilityResult } from '../../../src/types/order.ts';
import { getServerEnv } from '../../config/env.ts';
import { requireDb } from '../../db/client.ts';
import { collections } from '../../db/schema/collections.ts';
import {
  productAllergens,
  productComplianceReviews,
  productIngredients,
  productNutrition,
} from '../../db/schema/compliance.ts';
import { productDocumentation } from '../../db/schema/documents.ts';
import { productCollections, products, type ProductRow } from '../../db/schema/products.ts';
import { suppliers } from '../../db/schema/suppliers.ts';
import { productVariants } from '../../db/schema/variants.ts';
import {
  evaluatePublicCatalogueEligibility,
  INGESTIBLE_OR_RESTRICTED_TERMS,
  ORDINARY_MERCHANDISE_CATEGORIES,
} from '../../services/catalogue/catalogueEligibility.ts';
import {
  mapPublicCollectionToDto,
  mapPublicProductToDto,
  type PublicSafeDocumentRow,
} from '../../services/catalogue/catalogueMapper.ts';

function buildOrdinaryMerchandiseSqlCondition(): SQL {
  const categoryList = sql.join(
    ORDINARY_MERCHANDISE_CATEGORIES.map((c) => sql`${c}`),
    sql`, `
  );
  const combinedExpr = sql`LOWER(CONCAT_WS(' ', ${products.name}, ${products.category}, ${products.productType}, ${products.internalDescription}))`;
  const forbiddenRegex = `\\y(${INGESTIBLE_OR_RESTRICTED_TERMS.join('|')})\\y`;

  return sql`(
    ${products.containsControlledSubstance} = false
    AND (
      LOWER(BTRIM(${products.category})) IN (${categoryList})
      OR LOWER(BTRIM(${products.productType})) IN (${categoryList})
    )
    AND ${combinedExpr} !~* ${forbiddenRegex}
  )`;
}

function buildStrictComplianceSqlCondition(): SQL {
  return sql`(
    ${suppliers.verificationStatus} = 'VERIFIED'
    AND EXISTS (
      SELECT 1 FROM product_compliance_reviews pcr
      WHERE pcr.id = (
        SELECT pcr2.id FROM product_compliance_reviews pcr2
        WHERE pcr2.product_id = ${products.id}
        ORDER BY pcr2.created_at DESC
        LIMIT 1
      )
      AND pcr.review_status = 'APPROVED'
      AND pcr.ingredients_verified = true
      AND pcr.supplier_verified = true
      AND pcr.documentation_verified = true
      AND pcr.allergen_information_verified = true
      AND pcr.legal_classification_verified = true
    )
    AND EXISTS (
      SELECT 1 FROM product_documentation pd
      WHERE pd.product_id = ${products.id}
        AND pd.document_status = 'VERIFIED'
        AND (pd.expiry_date IS NULL OR pd.expiry_date > NOW())
    )
  )`;
}

function buildEligibleProductSqlConditions(): SQL[] {
  return [
    eq(products.productStatus, 'APPROVED'),
    eq(products.complianceStatus, 'APPROVED'),
    eq(products.publicationStatus, 'PUBLISHED'),
    eq(products.containsControlledSubstance, false),
    sql`NULLIF(BTRIM(${products.publicDescription}), '') IS NOT NULL`,
    sql`EXISTS (
      SELECT 1 FROM product_variants pv
      WHERE pv.product_id = ${products.id}
        AND pv.variant_status = 'ACTIVE'
        AND pv.price_minor_units > 0
    )`,
    or(
      buildOrdinaryMerchandiseSqlCondition(),
      buildStrictComplianceSqlCondition()
    )!,
  ];
}

interface MatchedProductWithSupplier {
  readonly product: ProductRow;
  readonly supplier: {
    readonly legalName: string;
    readonly tradingName: string | null;
    readonly country: string;
    readonly verificationStatus: 'UNVERIFIED' | 'PENDING' | 'VERIFIED' | 'REJECTED' | 'SUSPENDED';
  } | null;
}

async function hydrateEligibleProducts(
  matchedRows: readonly MatchedProductWithSupplier[]
): Promise<Product[]> {
  if (matchedRows.length === 0) {
    return [];
  }

  const db = requireDb();
  const productIds = matchedRows.map((m) => m.product.id);

  const [
    variantRows,
    collectionLinkRows,
    ingredientRows,
    allergenRows,
    nutritionRows,
    documentRows,
    reviewRows,
  ] = await Promise.all([
    db
      .select()
      .from(productVariants)
      .where(
        and(
          inArray(productVariants.productId, productIds),
          eq(productVariants.variantStatus, 'ACTIVE')
        )
      )
      .orderBy(asc(productVariants.priceMinorUnits), asc(productVariants.variantName)),
    db
      .select({
        productId: productCollections.productId,
        slug: collections.slug,
        sortOrder: collections.sortOrder,
      })
      .from(productCollections)
      .innerJoin(collections, eq(productCollections.collectionId, collections.id))
      .where(inArray(productCollections.productId, productIds))
      .orderBy(asc(collections.sortOrder), asc(collections.title)),
    db
      .select()
      .from(productIngredients)
      .where(inArray(productIngredients.productId, productIds)),
    db
      .select()
      .from(productAllergens)
      .where(inArray(productAllergens.productId, productIds)),
    db
      .select()
      .from(productNutrition)
      .where(inArray(productNutrition.productId, productIds)),
    db
      .select({
        id: productDocumentation.id,
        productId: productDocumentation.productId,
        documentType: productDocumentation.documentType,
        issuingOrganisation: productDocumentation.issuingOrganisation,
        issueDate: productDocumentation.issueDate,
        expiryDate: productDocumentation.expiryDate,
        documentStatus: productDocumentation.documentStatus,
      })
      .from(productDocumentation)
      .where(
        and(
          inArray(productDocumentation.productId, productIds),
          eq(productDocumentation.documentStatus, 'VERIFIED')
        )
      ),
    db
      .select({
        id: productComplianceReviews.id,
        productId: productComplianceReviews.productId,
        reviewStatus: productComplianceReviews.reviewStatus,
        ingredientsVerified: productComplianceReviews.ingredientsVerified,
        supplierVerified: productComplianceReviews.supplierVerified,
        documentationVerified: productComplianceReviews.documentationVerified,
        allergenInformationVerified: productComplianceReviews.allergenInformationVerified,
        legalClassificationVerified: productComplianceReviews.legalClassificationVerified,
        decisionDate: productComplianceReviews.decisionDate,
      })
      .from(productComplianceReviews)
      .where(inArray(productComplianceReviews.productId, productIds))
      .orderBy(desc(productComplianceReviews.createdAt)),
  ]);

  const variantsByProduct = new Map<string, (typeof variantRows)[number][]>();
  for (const v of variantRows) {
    const list = variantsByProduct.get(v.productId) ?? [];
    list.push(v);
    variantsByProduct.set(v.productId, list);
  }

  const collectionsByProduct = new Map<string, string[]>();
  for (const c of collectionLinkRows) {
    const list = collectionsByProduct.get(c.productId) ?? [];
    list.push(c.slug);
    collectionsByProduct.set(c.productId, list);
  }

  const ingredientsByProduct = new Map<string, (typeof ingredientRows)[number][]>();
  for (const ing of ingredientRows) {
    const list = ingredientsByProduct.get(ing.productId) ?? [];
    list.push(ing);
    ingredientsByProduct.set(ing.productId, list);
  }

  const allergensByProduct = new Map<string, (typeof allergenRows)[number][]>();
  for (const all of allergenRows) {
    const list = allergensByProduct.get(all.productId) ?? [];
    list.push(all);
    allergensByProduct.set(all.productId, list);
  }

  const nutritionByProduct = new Map<string, (typeof nutritionRows)[number][]>();
  for (const nut of nutritionRows) {
    const list = nutritionByProduct.get(nut.productId) ?? [];
    list.push(nut);
    nutritionByProduct.set(nut.productId, list);
  }

  const docsByProduct = new Map<string, PublicSafeDocumentRow[]>();
  for (const doc of documentRows) {
    if (!doc.productId) continue;
    const list = docsByProduct.get(doc.productId) ?? [];
    list.push({
      id: doc.id,
      documentType: doc.documentType,
      issuingOrganisation: doc.issuingOrganisation,
      issueDate: doc.issueDate,
      expiryDate: doc.expiryDate,
      documentStatus: doc.documentStatus,
    });
    docsByProduct.set(doc.productId, list);
  }

  const latestReviewByProduct = new Map<string, (typeof reviewRows)[number]>();
  for (const rev of reviewRows) {
    if (!latestReviewByProduct.has(rev.productId)) {
      latestReviewByProduct.set(rev.productId, rev);
    }
  }

  const results: Product[] = [];

  for (const matched of matchedRows) {
    const pVariants = variantsByProduct.get(matched.product.id) ?? [];
    const pDocs = docsByProduct.get(matched.product.id) ?? [];
    const latestReview = latestReviewByProduct.get(matched.product.id) ?? null;

    const eligibility = evaluatePublicCatalogueEligibility({
      product: matched.product,
      supplier: matched.supplier,
      latestReview,
      documents: pDocs,
      variants: pVariants,
    });

    if (!eligibility.eligible) {
      continue;
    }

    if (!eligibility.ordinaryNonControlled && !latestReview) {
      continue;
    }

    results.push(
      mapPublicProductToDto({
        product: matched.product,
        supplier: matched.supplier,
        collectionSlugs: collectionsByProduct.get(matched.product.id) ?? [],
        variants: pVariants,
        ingredients: ingredientsByProduct.get(matched.product.id) ?? [],
        allergens: allergensByProduct.get(matched.product.id) ?? [],
        nutrition: nutritionByProduct.get(matched.product.id) ?? [],
        documents: pDocs,
        approvedReview: latestReview,
      })
    );
  }

  return results;
}

export async function listPublicCollectionsFromDb(): Promise<CollectionWithCount[]> {
  const db = requireDb();

  const [collectionRows, countRows] = await Promise.all([
    db
      .select()
      .from(collections)
      .orderBy(asc(collections.sortOrder), asc(collections.title)),
    db
      .select({
        collectionId: productCollections.collectionId,
        total: sql<number>`COUNT(DISTINCT ${products.id})::int`,
      })
      .from(productCollections)
      .innerJoin(products, eq(productCollections.productId, products.id))
      .leftJoin(suppliers, eq(products.supplierId, suppliers.id))
      .where(and(...buildEligibleProductSqlConditions()))
      .groupBy(productCollections.collectionId),
  ]);

  const countsMap = new Map<string, number>();
  for (const row of countRows) {
    countsMap.set(row.collectionId, Number(row.total) || 0);
  }

  return collectionRows.map((row) =>
    mapPublicCollectionToDto(row, countsMap.get(row.id) ?? 0)
  );
}

export async function getPublicCollectionBySlugFromDb(
  slug: string
): Promise<CollectionWithCount | null> {
  const db = requireDb();

  const [collectionRow] = await db
    .select()
    .from(collections)
    .where(eq(collections.slug, slug))
    .limit(1);

  if (!collectionRow) {
    return null;
  }

  const [countRow] = await db
    .select({
      total: sql<number>`COUNT(DISTINCT ${products.id})::int`,
    })
    .from(productCollections)
    .innerJoin(products, eq(productCollections.productId, products.id))
    .leftJoin(suppliers, eq(products.supplierId, suppliers.id))
    .where(
      and(
        eq(productCollections.collectionId, collectionRow.id),
        ...buildEligibleProductSqlConditions()
      )
    );

  return mapPublicCollectionToDto(collectionRow, Number(countRow?.total ?? 0));
}

export async function listPublicProductsFromDb(
  filters: ProductFilterOptions = {}
): Promise<PaginatedProductsResult> {
  const db = requireDb();

  const baseConditions = buildEligibleProductSqlConditions();

  if (filters.collectionSlug && filters.collectionSlug !== 'all') {
    baseConditions.push(
      sql`EXISTS (
        SELECT 1 FROM product_collections pc
        INNER JOIN collections c ON c.id = pc.collection_id
        WHERE pc.product_id = ${products.id}
          AND c.slug = ${filters.collectionSlug}
      )`
    );
  }

  const baseWhere = and(...baseConditions);

  const categoryRows = await db
    .selectDistinct({ category: products.category })
    .from(products)
    .leftJoin(suppliers, eq(products.supplierId, suppliers.id))
    .where(baseWhere)
    .orderBy(asc(products.category));

  const availableCategories = categoryRows.map((r) => r.category);

  const filterConditions: SQL[] = [...baseConditions];

  if (filters.category && filters.category !== 'all') {
    filterConditions.push(eq(products.category, filters.category));
  }

  if (filters.priceRange && filters.priceRange !== 'all') {
    const minPriceSql = sql`(
      SELECT MIN(pv.price_minor_units)
      FROM product_variants pv
      WHERE pv.product_id = ${products.id}
        AND pv.variant_status = 'ACTIVE'
        AND pv.price_minor_units > 0
    )`;

    if (filters.priceRange === 'under-20') {
      filterConditions.push(sql`${minPriceSql} < 2000`);
    } else if (filters.priceRange === '20-to-30') {
      filterConditions.push(sql`${minPriceSql} >= 2000 AND ${minPriceSql} <= 3000`);
    } else if (filters.priceRange === 'over-30') {
      filterConditions.push(sql`${minPriceSql} > 3000`);
    }
  }

  if (filters.availability && filters.availability !== 'all') {
    if (filters.availability === 'in-stock') {
      filterConditions.push(
        sql`EXISTS (
          SELECT 1 FROM product_variants pv
          WHERE pv.product_id = ${products.id}
            AND pv.variant_status = 'ACTIVE'
            AND pv.price_minor_units > 0
            AND pv.availability_status IN ('IN_STOCK', 'LOW_STOCK')
        )`
      );
    } else if (filters.availability === 'pre-order') {
      filterConditions.push(
        sql`EXISTS (
          SELECT 1 FROM product_variants pv
          WHERE pv.product_id = ${products.id}
            AND pv.variant_status = 'ACTIVE'
            AND pv.price_minor_units > 0
            AND pv.availability_status = 'PRE_ORDER'
        )`
      );
    }
  }

  if (filters.variantOption && filters.variantOption !== 'all') {
    filterConditions.push(
      sql`EXISTS (
        SELECT 1 FROM product_variants pv
        WHERE pv.product_id = ${products.id}
          AND pv.variant_status = 'ACTIVE'
          AND pv.price_minor_units > 0
          AND (
            pv.size = ${filters.variantOption}
            OR pv.packaging = ${filters.variantOption}
            OR pv.variant_name = ${filters.variantOption}
          )
      )`
    );
  }

  if (filters.query && filters.query.trim().length > 0) {
    const term = `%${filters.query.trim()}%`;
    const searchCond = or(
      ilike(products.name, term),
      ilike(products.publicSummary, term),
      ilike(products.publicDescription, term),
      ilike(products.category, term),
      ilike(products.sku, term),
      sql`EXISTS (
        SELECT 1 FROM product_variants pv
        WHERE pv.product_id = ${products.id}
          AND pv.variant_status = 'ACTIVE'
          AND pv.sku ILIKE ${term}
      )`
    );
    if (searchCond) {
      filterConditions.push(searchCond);
    }
  }

  const finalWhere = and(...filterConditions);

  const [countRow] = await db
    .select({ total: count() })
    .from(products)
    .leftJoin(suppliers, eq(products.supplierId, suppliers.id))
    .where(finalWhere);

  const totalCount = Number(countRow?.total ?? 0);
  const pageSize = Math.min(48, Math.max(1, filters.pageSize ?? 9));
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
  const page = Math.min(Math.max(1, filters.page ?? 1), totalPages);
  const offset = (page - 1) * pageSize;

  const minVariantPriceExpr = sql<number>`(
    SELECT MIN(pv.price_minor_units)
    FROM product_variants pv
    WHERE pv.product_id = ${products.id}
      AND pv.variant_status = 'ACTIVE'
      AND pv.price_minor_units > 0
  )`;

  const collectionSortExpr =
    filters.collectionSlug && filters.collectionSlug !== 'all'
      ? sql<number>`COALESCE((
          SELECT pc.sort_order
          FROM product_collections pc
          INNER JOIN collections c ON c.id = pc.collection_id
          WHERE pc.product_id = ${products.id}
            AND c.slug = ${filters.collectionSlug}
          LIMIT 1
        ), 999999)`
      : null;

  const orderByClauses =
    filters.sort === 'name-asc'
      ? [asc(products.name)]
      : filters.sort === 'name-desc'
      ? [desc(products.name)]
      : filters.sort === 'price-asc'
      ? [asc(minVariantPriceExpr), asc(products.name)]
      : filters.sort === 'price-desc'
      ? [desc(minVariantPriceExpr), asc(products.name)]
      : collectionSortExpr
      ? [asc(collectionSortExpr), desc(products.updatedAt), asc(products.name)]
      : [desc(products.updatedAt), asc(products.name)];

  const rows = await db
    .select({
      product: products,
      supplier: {
        legalName: suppliers.legalName,
        tradingName: suppliers.tradingName,
        country: suppliers.country,
        verificationStatus: suppliers.verificationStatus,
      },
    })
    .from(products)
    .leftJoin(suppliers, eq(products.supplierId, suppliers.id))
    .where(finalWhere)
    .orderBy(...orderByClauses)
    .limit(pageSize)
    .offset(offset);

  const items = await hydrateEligibleProducts(
    rows.map((r) => ({
      product: r.product,
      supplier: r.supplier?.legalName ? r.supplier : null,
    }))
  );

  return {
    items,
    totalCount,
    page,
    pageSize,
    totalPages,
    availableCategories,
  };
}

export async function getPublicProductBySlugFromDb(
  slug: string
): Promise<{ product: Product; related: Product[] } | null> {
  const db = requireDb();

  const rows = await db
    .select({
      product: products,
      supplier: {
        legalName: suppliers.legalName,
        tradingName: suppliers.tradingName,
        country: suppliers.country,
        verificationStatus: suppliers.verificationStatus,
      },
    })
    .from(products)
    .leftJoin(suppliers, eq(products.supplierId, suppliers.id))
    .where(and(eq(products.slug, slug), ...buildEligibleProductSqlConditions()))
    .limit(1);

  if (rows.length === 0) {
    return null;
  }

  const hydrated = await hydrateEligibleProducts(
    rows.map((r) => ({
      product: r.product,
      supplier: r.supplier?.legalName ? r.supplier : null,
    }))
  );
  const product = hydrated[0];
  if (!product) {
    return null;
  }

  const related = await getRelatedPublicProductsFromDb(product, 3);
  return { product, related };
}

export async function getRelatedPublicProductsFromDb(
  product: Product,
  limit = 3
): Promise<Product[]> {
  const db = requireDb();
  const safeLimit = Math.min(12, Math.max(1, limit));

  const collectionSlugs = product.collectionSlugs;
  const baseEligible = [
    sql`${products.id} <> ${product.id}`,
    ...buildEligibleProductSqlConditions(),
  ];

  const collected: Product[] = [];
  const seenIds = new Set<string>([product.id]);

  if (collectionSlugs.length > 0) {
    const colRows = await db
      .select({
        product: products,
        supplier: {
          legalName: suppliers.legalName,
          tradingName: suppliers.tradingName,
          country: suppliers.country,
          verificationStatus: suppliers.verificationStatus,
        },
      })
      .from(products)
      .leftJoin(suppliers, eq(products.supplierId, suppliers.id))
      .where(
        and(
          ...baseEligible,
          sql`EXISTS (
            SELECT 1 FROM product_collections pc
            INNER JOIN collections c ON c.id = pc.collection_id
            WHERE pc.product_id = ${products.id}
              AND c.slug IN (${sql.join(
                collectionSlugs.map((s) => sql`${s}`),
                sql`, `
              )})
          )`
        )
      )
      .orderBy(desc(products.updatedAt), asc(products.name))
      .limit(safeLimit);

    const hydratedCol = await hydrateEligibleProducts(
      colRows.map((r) => ({
        product: r.product,
        supplier: r.supplier?.legalName ? r.supplier : null,
      }))
    );

    for (const item of hydratedCol) {
      if (!seenIds.has(item.id)) {
        collected.push(item);
        seenIds.add(item.id);
      }
    }
  }

  if (collected.length < safeLimit) {
    const remaining = safeLimit - collected.length;
    const catRows = await db
      .select({
        product: products,
        supplier: {
          legalName: suppliers.legalName,
          tradingName: suppliers.tradingName,
          country: suppliers.country,
          verificationStatus: suppliers.verificationStatus,
        },
      })
      .from(products)
      .leftJoin(suppliers, eq(products.supplierId, suppliers.id))
      .where(
        and(
          ...baseEligible,
          eq(products.category, product.category),
          sql`${products.id} NOT IN (${sql.join(
            Array.from(seenIds).map((id) => sql`${id}`),
            sql`, `
          )})`
        )
      )
      .orderBy(desc(products.updatedAt), asc(products.name))
      .limit(remaining);

    const hydratedCat = await hydrateEligibleProducts(
      catRows.map((r) => ({
        product: r.product,
        supplier: r.supplier?.legalName ? r.supplier : null,
      }))
    );
    collected.push(...hydratedCat);
  }

  return collected.slice(0, safeLimit);
}

export async function listPublicSitemapEntriesFromDb(): Promise<{
  collectionSlugs: string[];
  productSlugs: string[];
}> {
  const db = requireDb();

  const [colRows, prodRows] = await Promise.all([
    db
      .select({ slug: collections.slug })
      .from(collections)
      .orderBy(asc(collections.sortOrder), asc(collections.title)),
    db
      .select({ slug: products.slug })
      .from(products)
      .leftJoin(suppliers, eq(products.supplierId, suppliers.id))
      .where(and(...buildEligibleProductSqlConditions()))
      .orderBy(asc(products.slug)),
  ]);

  return {
    collectionSlugs: colRows.map((c) => c.slug),
    productSlugs: prodRows.map((p) => p.slug),
  };
}

export async function evaluateDbCheckoutItemEligibility(
  productId: string,
  variantId?: string
): Promise<PurchaseEligibilityResult> {
  const db = requireDb();
  const env = getServerEnv();

  const [row] = await db
    .select({
      product: products,
      supplier: {
        verificationStatus: suppliers.verificationStatus,
      },
    })
    .from(products)
    .leftJoin(suppliers, eq(products.supplierId, suppliers.id))
    .where(eq(products.id, productId))
    .limit(1);

  if (!row) {
    return {
      purchasable: false,
      reasons: ['VARIANT_NOT_FOUND'],
      humanReadableReason: 'Unrecognised catalogue item rejected by server.',
      complianceStatus: 'BLOCKED',
      publicationStatus: 'DRAFT',
    };
  }

  const [docs, variants, latestReviews] = await Promise.all([
    db
      .select({
        documentStatus: productDocumentation.documentStatus,
        expiryDate: productDocumentation.expiryDate,
      })
      .from(productDocumentation)
      .where(eq(productDocumentation.productId, productId)),
    db.select().from(productVariants).where(eq(productVariants.productId, productId)),
    db
      .select({
        reviewStatus: productComplianceReviews.reviewStatus,
        ingredientsVerified: productComplianceReviews.ingredientsVerified,
        supplierVerified: productComplianceReviews.supplierVerified,
        documentationVerified: productComplianceReviews.documentationVerified,
        allergenInformationVerified: productComplianceReviews.allergenInformationVerified,
        legalClassificationVerified: productComplianceReviews.legalClassificationVerified,
      })
      .from(productComplianceReviews)
      .where(eq(productComplianceReviews.productId, productId))
      .orderBy(desc(productComplianceReviews.createdAt))
      .limit(1),
  ]);

  const eligibility = evaluatePublicCatalogueEligibility({
    product: row.product,
    supplier: row.supplier,
    latestReview: latestReviews[0] ?? null,
    documents: docs,
    variants,
  });

  const selectedVariant = variantId
    ? variants.find((v) => v.id === variantId)
    : variants[0];

  const reasons: PurchaseEligibilityResult['reasons'][number][] = [];

  if (env.previewMode) {
    reasons.push('PREVIEW_MODE_ACTIVE');
  }
  if (row.product.containsControlledSubstance) {
    reasons.push('CONTROLLED_SUBSTANCE_PROHIBITED');
  }
  if (
    row.product.complianceStatus !== 'APPROVED' ||
    row.product.productStatus !== 'APPROVED' ||
    !eligibility.eligible
  ) {
    if (
      !reasons.includes('CONTROLLED_SUBSTANCE_PROHIBITED') &&
      row.product.publicationStatus === 'PUBLISHED'
    ) {
      reasons.push('COMPLIANCE_NOT_APPROVED');
    } else if (row.product.complianceStatus !== 'APPROVED') {
      reasons.push('COMPLIANCE_NOT_APPROVED');
    }
  }
  if (row.product.publicationStatus !== 'PUBLISHED') {
    reasons.push('NOT_PUBLISHED');
  }
  if (!selectedVariant || selectedVariant.variantStatus === 'ARCHIVED') {
    reasons.push('VARIANT_NOT_FOUND');
  } else if (
    selectedVariant.availabilityStatus === 'OUT_OF_STOCK' ||
    selectedVariant.availabilityStatus === 'PREVIEW_UNAVAILABLE' ||
    selectedVariant.inventoryQuantity <= 0
  ) {
    reasons.push('OUT_OF_STOCK');
  }

  const mappedComplianceStatus =
    row.product.complianceStatus === 'APPROVED' ||
    row.product.complianceStatus === 'REJECTED' ||
    row.product.complianceStatus === 'BLOCKED'
      ? row.product.complianceStatus
      : 'PENDING_REVIEW';

  let humanReadableReason =
    'Storefront is operating in Preview Mode. Purchasing and checkout are disabled.';
  if (reasons.includes('CONTROLLED_SUBSTANCE_PROHIBITED')) {
    humanReadableReason =
      'Prohibited item: products containing controlled or prohibited substances cannot be sold.';
  } else if (reasons.includes('COMPLIANCE_NOT_APPROVED')) {
    humanReadableReason =
      'Product has not satisfied mandatory compliance, supplier, and documentation verification.';
  } else if (reasons.includes('NOT_PUBLISHED')) {
    humanReadableReason = 'Product is not publicly published.';
  } else if (reasons.includes('PREVIEW_MODE_ACTIVE')) {
    humanReadableReason =
      'Live checkout is permanently locked in Preview Mode. No payment gateway is connected.';
  } else if (reasons.includes('OUT_OF_STOCK') || reasons.includes('VARIANT_NOT_FOUND')) {
    humanReadableReason = 'Selected product variant is unavailable.';
  }

  return {
    purchasable: false,
    reasons: reasons.length > 0 ? reasons : ['PAYMENT_GATEWAY_DISABLED'],
    humanReadableReason,
    complianceStatus: mappedComplianceStatus,
    publicationStatus: row.product.publicationStatus,
  };
}
