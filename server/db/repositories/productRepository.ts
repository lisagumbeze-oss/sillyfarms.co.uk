import { and, count, desc, eq, ilike, or, sql } from 'drizzle-orm';
import { requireDb } from '../client.ts';
import {
  productAllergens,
  productComplianceReviews,
  productIngredients,
  productNutrition,
} from '../schema/compliance.ts';
import { productDocumentation } from '../schema/documents.ts';
import { products, productStatusHistory } from '../schema/products.ts';
import { suppliers } from '../schema/suppliers.ts';
import { productVariants } from '../schema/variants.ts';
import { appendAuditLog } from './adminRepository.ts';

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
    verifiedSuppliers: supplierMap.get('VERIFIED') ?? 0,
    pendingSuppliers:
      (supplierMap.get('PENDING') ?? 0) + (supplierMap.get('UNVERIFIED') ?? 0),
    missingProductDocumentation: Number(missingDocsRow?.total ?? 0),
  };
}

export async function listAdminProducts(options: {
  query?: string;
  productStatus?: string;
  complianceStatus?: string;
  page?: number;
  pageSize?: number;
}) {
  const db = requireDb();
  const page = Math.max(1, options.page ?? 1);
  const pageSize = Math.min(50, Math.max(1, options.pageSize ?? 15));
  const offset = (page - 1) * pageSize;

  const conditions = [];

  if (options.query && options.query.trim().length > 0) {
    const term = `%${options.query.trim()}%`;
    conditions.push(
      or(
        ilike(products.name, term),
        ilike(products.sku, term),
        ilike(products.category, term)
      )
    );
  }

  if (options.productStatus && options.productStatus !== 'ALL') {
    conditions.push(
      eq(
        products.productStatus,
        options.productStatus as typeof products.productStatus.enumValues[number]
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

  const [totalRow] = await db
    .select({ value: count() })
    .from(products)
    .where(whereClause);

  const items = await db
    .select({
      id: products.id,
      name: products.name,
      slug: products.slug,
      sku: products.sku,
      category: products.category,
      productType: products.productType,
      productStatus: products.productStatus,
      complianceStatus: products.complianceStatus,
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
    .orderBy(desc(products.updatedAt))
    .limit(pageSize)
    .offset(offset);

  return {
    items,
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

  const [variants, ingredients, allergens, nutrition, documents, reviews, history] =
    await Promise.all([
      db.select().from(productVariants).where(eq(productVariants.productId, productId)),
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
    ]);

  return {
    product,
    supplier: supplier ?? null,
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

  return db.transaction(async (tx) => {
    const isControlled = Boolean(input.containsControlledSubstance);
    // Every new product starts in PENDING_REVIEW / PENDING (or BLOCKED if flagged as controlled substance)
    const initialProductStatus = isControlled ? 'BLOCKED' : 'PENDING_REVIEW';
    const initialComplianceStatus = isControlled ? 'BLOCKED' : 'PENDING';

    const [created] = await tx
      .insert(products)
      .values({
        supplierId: input.supplierId || null,
        name: input.name.trim(),
        slug: input.slug.trim().toLowerCase(),
        sku: input.sku.trim().toUpperCase(),
        internalDescription: input.internalDescription.trim(),
        category: input.category.trim(),
        productType: input.productType.trim(),
        productStatus: initialProductStatus,
        complianceStatus: initialComplianceStatus,
        containsControlledSubstance: isControlled,
        countryOfOrigin: input.countryOfOrigin?.trim() || null,
        createdBy: input.actorUserId,
      })
      .returning();

    await tx.insert(productVariants).values({
      productId: created.id,
      variantName: input.initialVariant.variantName.trim(),
      sku: input.initialVariant.sku.trim().toUpperCase(),
      size: input.initialVariant.size?.trim() || null,
      packaging: input.initialVariant.packaging?.trim() || null,
      priceMinorUnits: Math.max(0, Math.floor(input.initialVariant.priceMinorUnits)),
      currency: 'GBP',
      inventoryQuantity: 0,
      availabilityStatus: 'PREVIEW_UNAVAILABLE',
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
        : 'Product created in PENDING_REVIEW workflow state.',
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

    const controlled =
      input.containsControlledSubstance ?? existing.containsControlledSubstance;

    // Editing a previously approved product resets it to PENDING_REVIEW to prevent unreviewed drift
    const nextProductStatus = controlled
      ? 'BLOCKED'
      : existing.productStatus === 'APPROVED'
      ? 'PENDING_REVIEW'
      : existing.productStatus;

    const nextComplianceStatus = controlled
      ? 'BLOCKED'
      : existing.complianceStatus === 'APPROVED'
      ? 'PENDING'
      : existing.complianceStatus;

    const [updated] = await tx
      .update(products)
      .set({
        supplierId:
          input.supplierId !== undefined ? input.supplierId : existing.supplierId,
        name: input.name?.trim() ?? existing.name,
        internalDescription:
          input.internalDescription?.trim() ?? existing.internalDescription,
        category: input.category?.trim() ?? existing.category,
        productType: input.productType?.trim() ?? existing.productType,
        countryOfOrigin:
          input.countryOfOrigin !== undefined
            ? input.countryOfOrigin?.trim() || null
            : existing.countryOfOrigin,
        containsControlledSubstance: controlled,
        productStatus: nextProductStatus,
        complianceStatus: nextComplianceStatus,
        updatedAt: new Date(),
      })
      .where(eq(products.id, input.productId))
      .returning();

    if (nextProductStatus !== existing.productStatus) {
      await tx.insert(productStatusHistory).values({
        productId: updated.id,
        previousStatus: existing.productStatus,
        newStatus: nextProductStatus,
        changedBy: input.actorUserId,
        reason: controlled
          ? 'Controlled substance restriction triggered on update.'
          : 'Product specification modified; re-queued for compliance review.',
      });
    }

    await appendAuditLog(tx, {
      actorUserId: input.actorUserId,
      actorEmail: input.actorEmail,
      action: 'PRODUCT_CHANGED',
      targetType: 'product',
      targetId: updated.id,
      details: {
        previousStatus: existing.productStatus,
        newStatus: updated.productStatus,
      },
      ipAddress: input.ipAddress ?? null,
    });

    return updated;
  });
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

  const selectedVariant = variantId
    ? variants.find((v) => v.id === variantId)
    : variants[0];

  const reasons: string[] = [];

  if (product.containsControlledSubstance) reasons.push('CONTROLLED_SUBSTANCE_PROHIBITED');
  if (product.productStatus !== 'APPROVED') reasons.push('PRODUCT_NOT_APPROVED');
  if (product.complianceStatus !== 'APPROVED') reasons.push('COMPLIANCE_NOT_APPROVED');
  if (!supplier || supplier.verificationStatus !== 'VERIFIED') {
    reasons.push('SUPPLIER_NOT_VERIFIED');
  }
  if (!docs.some((d) => d.status === 'VERIFIED' || d.status === 'PENDING_VERIFICATION')) {
    reasons.push('MISSING_DOCUMENTATION');
  }
  if (!selectedVariant || selectedVariant.inventoryQuantity <= 0) {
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
