import { and, asc, count, desc, eq, ilike, inArray, or, sql } from 'drizzle-orm';
import { requireDb } from '../client.ts';
import { auditLogs } from '../schema/audit.ts';
import {
  catalogueImportBatches,
  catalogueImportItems,
  catalogueImportVariants,
  productContentRights,
  type BatchMappingConfiguration,
  type ImportMappedFields,
} from '../schema/catalogueImport.ts';
import {
  productAllergens,
  productComplianceReviews,
  productIngredients,
} from '../schema/compliance.ts';
import { productDocumentation } from '../schema/documents.ts';
import { products, productStatusHistory } from '../schema/products.ts';
import { productVariants } from '../schema/variants.ts';
import { sanitizePlainText } from '../../middleware/security.ts';
import {
  detectRestrictedLegalSignals,
  escapeCsvCell,
  slugifyCatalogueText,
} from '../../services/catalogueImport/importParsers.ts';
import {
  buildDefaultMappedFields,
  detectDuplicatesForCandidate,
  evaluateImportItemValidation,
} from '../../services/catalogueImport/mappingAndDedupe.ts';
import type {
  ContentRightsStatus,
  DuplicateComparisonProduct,
  NormalizedSourceRecord,
  PriceApprovalStatus,
  UkLegalClassificationStatus,
} from '../../services/catalogueImport/types.ts';
import { appendAuditLog } from './adminRepository.ts';

function isLegalHardBlock(status: UkLegalClassificationStatus): boolean {
  return (
    status === 'CONTROLLED_SUBSTANCE' ||
    status === 'PROHIBITED' ||
    status === 'BLOCKED'
  );
}

async function loadExistingComparisonProducts(): Promise<
  DuplicateComparisonProduct[]
> {
  const db = requireDb();
  const prodRows = await db
    .select({
      id: products.id,
      name: products.name,
      slug: products.slug,
      sku: products.sku,
      category: products.category,
    })
    .from(products);

  if (prodRows.length === 0) return [];

  const variantRows = await db
    .select({
      productId: productVariants.productId,
      sku: productVariants.sku,
      variantName: productVariants.variantName,
    })
    .from(productVariants)
    .where(
      inArray(
        productVariants.productId,
        prodRows.map((p) => p.id)
      )
    );

  const variantsByProduct = new Map<
    string,
    { skus: string[]; names: string[] }
  >();
  for (const v of variantRows) {
    const entry = variantsByProduct.get(v.productId) ?? { skus: [], names: [] };
    if (v.sku) entry.skus.push(v.sku);
    entry.names.push(v.variantName);
    variantsByProduct.set(v.productId, entry);
  }

  return prodRows.map((p) => {
    const vInfo = variantsByProduct.get(p.id);
    return {
      id: p.id,
      name: p.name,
      slug: p.slug,
      sku: p.sku,
      category: p.category,
      variantSkus: vInfo?.skus ?? [],
      variantNames: vInfo?.names ?? [],
    };
  });
}

async function recalculateBatchCounters(batchId: string): Promise<void> {
  const db = requireDb();
  const items = await db
    .select({
      importStatus: catalogueImportItems.importStatus,
      matchStatus: catalogueImportItems.matchStatus,
      legalClassificationStatus: catalogueImportItems.legalClassificationStatus,
    })
    .from(catalogueImportItems)
    .where(eq(catalogueImportItems.batchId, batchId));

  let processedRecords = 0;
  let acceptedRecords = 0;
  let rejectedRecords = 0;
  let duplicateRecords = 0;
  let blockedRecords = 0;

  for (const item of items) {
    if (item.importStatus !== 'STAGED') {
      processedRecords += 1;
    }
    if (item.importStatus === 'IMPORTED_AS_DRAFT') {
      acceptedRecords += 1;
    }
    if (item.importStatus === 'REJECTED') {
      rejectedRecords += 1;
    }
    if (
      item.importStatus === 'BLOCKED' ||
      isLegalHardBlock(item.legalClassificationStatus)
    ) {
      blockedRecords += 1;
    }
    if (
      item.matchStatus !== 'NEW_PRODUCT' &&
      item.matchStatus !== 'UNMATCHED'
    ) {
      duplicateRecords += 1;
    }
  }

  await db
    .update(catalogueImportBatches)
    .set({
      totalSourceRecords: items.length,
      processedRecords,
      acceptedRecords,
      rejectedRecords,
      duplicateRecords,
      blockedRecords,
    })
    .where(eq(catalogueImportBatches.id, batchId));
}

export async function getCatalogueImportDashboardMetrics() {
  const db = requireDb();

  const [itemTotals] = await db
    .select({
      totalDiscoveredRecords: count(),
      recordsProcessed: sql<number>`COUNT(*) FILTER (WHERE ${catalogueImportItems.importStatus} <> 'STAGED')`,
      awaitingMapping: sql<number>`COUNT(*) FILTER (WHERE ${catalogueImportItems.dataQualityStatus} = 'NEEDS_MAPPING')`,
      potentialDuplicates: sql<number>`COUNT(*) FILTER (WHERE ${catalogueImportItems.matchStatus} IN ('EXACT_MATCH','POTENTIAL_MATCH','SIMILAR_PRODUCT','VARIANT_CONFLICT','DIFFERENT_PACKAGING','CONFLICTING_RECORDS') AND ${catalogueImportItems.duplicateResolutionDecision} = 'PENDING')`,
      requiringPriceReview: sql<number>`COUNT(*) FILTER (WHERE ${catalogueImportItems.pricingApprovalStatus} IN ('PENDING_REVIEW','PROPOSED'))`,
      requiringDocumentation: sql<number>`COUNT(*) FILTER (WHERE ${catalogueImportItems.dataQualityStatus} IN ('MISSING_DOCUMENTATION','MISSING_SUPPLIER','INCOMPLETE'))`,
      awaitingContentRightsReview: sql<number>`COUNT(*) FILTER (WHERE ${catalogueImportItems.contentRightsStatus} IN ('UNKNOWN','PERMISSION_REQUIRED'))`,
      requiringLegalReview: sql<number>`COUNT(*) FILTER (WHERE ${catalogueImportItems.legalClassificationStatus} IN ('UNKNOWN','REQUIRES_LEGAL_REVIEW'))`,
      blockedProducts: sql<number>`COUNT(*) FILTER (WHERE ${catalogueImportItems.importStatus} = 'BLOCKED' OR ${catalogueImportItems.legalClassificationStatus} IN ('CONTROLLED_SUBSTANCE','PROHIBITED','BLOCKED'))`,
      importedDraftRecords: sql<number>`COUNT(*) FILTER (WHERE ${catalogueImportItems.importStatus} = 'IMPORTED_AS_DRAFT')`,
    })
    .from(catalogueImportItems);

  const recentBatches = await db
    .select()
    .from(catalogueImportBatches)
    .orderBy(desc(catalogueImportBatches.createdAt))
    .limit(10);

  return {
    totalDiscoveredRecords: Number(itemTotals?.totalDiscoveredRecords ?? 0),
    recordsProcessed: Number(itemTotals?.recordsProcessed ?? 0),
    awaitingMapping: Number(itemTotals?.awaitingMapping ?? 0),
    potentialDuplicates: Number(itemTotals?.potentialDuplicates ?? 0),
    requiringPriceReview: Number(itemTotals?.requiringPriceReview ?? 0),
    requiringDocumentation: Number(itemTotals?.requiringDocumentation ?? 0),
    awaitingContentRightsReview: Number(
      itemTotals?.awaitingContentRightsReview ?? 0
    ),
    requiringLegalReview: Number(itemTotals?.requiringLegalReview ?? 0),
    blockedProducts: Number(itemTotals?.blockedProducts ?? 0),
    importedDraftRecords: Number(itemTotals?.importedDraftRecords ?? 0),
    recentBatches,
  };
}

export async function listCatalogueImportBatches(options: {
  page?: number;
  pageSize?: number;
} = {}) {
  const db = requireDb();
  const page = Math.max(1, options.page ?? 1);
  const pageSize = Math.min(50, Math.max(1, options.pageSize ?? 20));
  const offset = (page - 1) * pageSize;

  const [totalRow] = await db
    .select({ value: count() })
    .from(catalogueImportBatches);
  const items = await db
    .select()
    .from(catalogueImportBatches)
    .orderBy(desc(catalogueImportBatches.createdAt))
    .limit(pageSize)
    .offset(offset);

  return {
    items,
    totalCount: Number(totalRow?.value ?? 0),
    page,
    pageSize,
  };
}

export async function createStagedImportBatch(input: {
  batchName: string;
  sourceWebsite: string;
  sourceReference: string;
  importMethod: 'SOURCE_AUDIT' | 'CSV_UPLOAD' | 'JSON_UPLOAD' | 'MANUAL_ENTRY';
  idempotencyKey?: string | null;
  records: readonly NormalizedSourceRecord[];
  actorUserId: string | null;
  actorEmail: string;
  ipAddress?: string | null;
}) {
  const db = requireDb();

  if (input.idempotencyKey) {
    const [existing] = await db
      .select()
      .from(catalogueImportBatches)
      .where(eq(catalogueImportBatches.idempotencyKey, input.idempotencyKey))
      .limit(1);
    if (existing) {
      return {
        deduplicated: true,
        batch: existing,
      };
    }
  }

  const existingProducts = await loadExistingComparisonProducts();

  const batch = await db.transaction(async (tx) => {
    const [createdBatch] = await tx
      .insert(catalogueImportBatches)
      .values({
        batchName: sanitizePlainText(input.batchName, 200),
        sourceWebsite: sanitizePlainText(input.sourceWebsite, 255),
        sourceReference: sanitizePlainText(input.sourceReference, 500),
        importMethod: input.importMethod,
        importedBy: input.actorUserId,
        idempotencyKey: input.idempotencyKey || null,
        totalSourceRecords: input.records.length,
        batchStatus: 'STAGED',
        mappingConfigJson: {
          sourceFieldToInternalField: {
            title: 'name',
            handle: 'slug',
            product_type: 'category',
            variants: 'variants',
            sku: 'sku',
            price: 'sourcePriceMinorUnits',
            currency: 'sourceCurrency',
            images: 'sourceImageUrls',
          },
          defaultCategoryMap: {
            'Chocolate Bars': 'Pantry & Culinary Provisions',
            Gummies: 'Pantry & Culinary Provisions',
            Tabs: 'Botanical Preparations',
            Clothing: 'Clothing',
          },
          preserveOriginalPayload: true,
        },
      })
      .returning();

    const batchPeers: Array<{
      id: string;
      sourceRecordKey: string;
      sourceProductName: string;
      sourceUrl: string | null;
      sourceSku: string | null;
      sourceCategory: string | null;
      variantPackSizes: (string | null)[];
    }> = [];

    const seenKeysInBatch = new Map<string, number>();
    let duplicateCount = 0;
    let blockedCount = 0;

    for (const rec of input.records) {
      const baseKey = rec.sourceRecordKey.slice(0, 220);
      const countSeen = seenKeysInBatch.get(baseKey) ?? 0;
      seenKeysInBatch.set(baseKey, countSeen + 1);
      const uniqueRecordKey =
        countSeen === 0 ? baseKey : `${baseKey}-dup-${countSeen + 1}`;

      const mappedFields = buildDefaultMappedFields(
        rec,
        createdBatch.mappingConfigJson
      );
      const dupCheck = detectDuplicatesForCandidate({
        sourceProductName: rec.sourceProductName,
        sourceUrl: rec.sourceUrl,
        sourceSku: rec.sourceSku,
        sourceRecordKey: rec.sourceRecordKey,
        sourceCategory: rec.sourceCategory,
        variants: rec.variants,
        peerItemsInBatch: batchPeers,
        existingProducts,
      });

      if (
        dupCheck.matchStatus !== 'NEW_PRODUCT' &&
        dupCheck.matchStatus !== 'UNMATCHED'
      ) {
        duplicateCount += 1;
      }

      const contentRightsStatus: ContentRightsStatus =
        rec.sourceImageUrls.length > 0 || Boolean(rec.boundedSourcePayload.bodyPreviewTruncated)
          ? 'PERMISSION_REQUIRED'
          : 'UNKNOWN';

      const legalStatus: UkLegalClassificationStatus = rec.initialLegalStatus;
      const itemStatus = isLegalHardBlock(legalStatus) ? 'BLOCKED' : 'STAGED';
      if (itemStatus === 'BLOCKED') blockedCount += 1;

      const validation = evaluateImportItemValidation({
        sourceProductName: rec.sourceProductName,
        sourceSku: rec.sourceSku,
        mappedFields,
        supplierIdLinked: false,
        pricingApprovalStatus: 'PENDING_REVIEW',
        proposedUkPriceMinorUnits: null,
        contentRightsStatus,
        legalClassificationStatus: legalStatus,
        verifiedDocumentAttached: false,
        matchStatus: dupCheck.matchStatus,
        duplicateResolutionDecision: 'PENDING',
      });

      const [createdItem] = await tx
        .insert(catalogueImportItems)
        .values({
          batchId: createdBatch.id,
          sourceRecordKey: uniqueRecordKey,
          sourceUrl: rec.sourceUrl,
          sourceProductName: rec.sourceProductName,
          sourceCategory: rec.sourceCategory,
          sourceSubcategory: rec.sourceSubcategory,
          sourceSku: rec.sourceSku,
          sourceSupplierName: rec.sourceSupplierName,
          sourceRetrievedAt: rec.sourceRetrievedAt,
          sourcePayload: rec.boundedSourcePayload,
          sourceCurrency: rec.sourceCurrency,
          sourcePriceMinorUnits: rec.sourcePriceMinorUnits,
          proposedUkPriceMinorUnits: null,
          ukPriceCurrency: 'GBP',
          pricingApprovalStatus: 'PENDING_REVIEW',
          mappedProductId: dupCheck.matchedExistingProductId,
          mappedFieldsJson: mappedFields,
          duplicateGroupKey: dupCheck.duplicateGroupKey,
          matchStatus: dupCheck.matchStatus,
          duplicateResolutionDecision: 'PENDING',
          dataQualityStatus: validation.dataQualityStatus,
          contentRightsStatus,
          legalClassificationStatus: legalStatus,
          legalReviewNotes:
            rec.flaggedRestrictedTerms.length > 0
              ? `Automated pre-screen detected terms requiring mandatory legal review: ${rec.flaggedRestrictedTerms.join(', ')}.`
              : null,
          importStatus: itemStatus,
          validationErrors: validation.validationErrors,
        })
        .returning();

      batchPeers.push({
        id: createdItem.id,
        sourceRecordKey: rec.sourceRecordKey,
        sourceProductName: rec.sourceProductName,
        sourceUrl: rec.sourceUrl,
        sourceSku: rec.sourceSku,
        sourceCategory: rec.sourceCategory,
        variantPackSizes: rec.variants.map((v) => v.sourcePackSize),
      });

      if (rec.variants.length > 0) {
        await tx.insert(catalogueImportVariants).values(
          rec.variants.map((v) => ({
            importItemId: createdItem.id,
            sourceVariantName: v.sourceVariantName,
            sourceSku: v.sourceSku,
            sourcePackSize: v.sourcePackSize,
            sourcePriceMinorUnits: v.sourcePriceMinorUnits,
            sourceCurrency: v.sourceCurrency,
            proposedUkPriceMinorUnits: null,
            reconciliationStatus:
              dupCheck.matchStatus === 'VARIANT_CONFLICT'
                ? ('VARIANT_CONFLICT' as const)
                : ('UNRECONCILED' as const),
          }))
        );
      }

      const rightsInserts: Array<typeof productContentRights.$inferInsert> = [];
      for (const imgUrl of rec.sourceImageUrls) {
        rightsInserts.push({
          importItemId: createdItem.id,
          productId: null,
          assetType: 'IMAGE',
          sourceReference: imgUrl,
          ownershipStatus: 'PERMISSION_REQUIRED',
          permissionNotes:
            'External reference image URL; do not hotlink or copy without documented licence. Original photography required.',
          replacementRequired: true,
        });
      }
      if (rec.sourceUrl) {
        rightsInserts.push({
          importItemId: createdItem.id,
          productId: null,
          assetType: 'DESCRIPTION',
          sourceReference: rec.sourceUrl,
          ownershipStatus: 'PERMISSION_REQUIRED',
          permissionNotes:
            'Reference product description copy excluded from public storefront. Independent Silly Farms UK copy required.',
          replacementRequired: true,
        });
      }
      for (const docUrl of rec.sourceDocumentationUrls) {
        rightsInserts.push({
          importItemId: createdItem.id,
          productId: null,
          assetType: 'DOCUMENTATION_REF',
          sourceReference: docUrl,
          ownershipStatus: 'UNKNOWN',
          permissionNotes:
            'External PDF link found on reference site; verify authenticity and upload independently to Private Vercel Blob.',
          replacementRequired: true,
        });
      }

      if (rightsInserts.length > 0) {
        await tx.insert(productContentRights).values(rightsInserts);
      }
    }

    const [updatedBatch] = await tx
      .update(catalogueImportBatches)
      .set({
        duplicateRecords: duplicateCount,
        blockedRecords: blockedCount,
      })
      .where(eq(catalogueImportBatches.id, createdBatch.id))
      .returning();

    await appendAuditLog(tx, {
      actorUserId: input.actorUserId,
      actorEmail: input.actorEmail,
      action: 'CATALOGUE_IMPORT_BATCH_STAGED',
      targetType: 'catalogue_import_batch',
      targetId: createdBatch.id,
      details: {
        batchName: createdBatch.batchName,
        importMethod: createdBatch.importMethod,
        totalSourceRecords: input.records.length,
        duplicateCount,
        blockedCount,
      },
      ipAddress: input.ipAddress ?? null,
    });

    return updatedBatch;
  });

  return {
    deduplicated: false,
    batch,
  };
}

export async function listCatalogueImportItems(options: {
  batchId?: string;
  query?: string;
  importStatus?: string;
  matchStatus?: string;
  legalClassificationStatus?: string;
  pricingApprovalStatus?: string;
  contentRightsStatus?: string;
  sort?: 'created-desc' | 'name-asc' | 'name-desc' | 'price-asc' | 'price-desc';
  page?: number;
  pageSize?: number;
}) {
  const db = requireDb();
  const page = Math.max(1, options.page ?? 1);
  const pageSize = Math.min(50, Math.max(1, options.pageSize ?? 15));
  const offset = (page - 1) * pageSize;

  const conditions = [];

  if (options.batchId) {
    conditions.push(eq(catalogueImportItems.batchId, options.batchId));
  }
  if (options.query && options.query.trim().length > 0) {
    const term = `%${options.query.trim()}%`;
    conditions.push(
      or(
        ilike(catalogueImportItems.sourceProductName, term),
        ilike(catalogueImportItems.sourceCategory, term),
        ilike(catalogueImportItems.sourceSku, term),
        ilike(catalogueImportItems.sourceRecordKey, term)
      )
    );
  }
  if (options.importStatus && options.importStatus !== 'ALL') {
    conditions.push(
      eq(
        catalogueImportItems.importStatus,
        options.importStatus as typeof catalogueImportItems.importStatus.enumValues[number]
      )
    );
  }
  if (options.matchStatus && options.matchStatus !== 'ALL') {
    conditions.push(
      eq(
        catalogueImportItems.matchStatus,
        options.matchStatus as typeof catalogueImportItems.matchStatus.enumValues[number]
      )
    );
  }
  if (
    options.legalClassificationStatus &&
    options.legalClassificationStatus !== 'ALL'
  ) {
    conditions.push(
      eq(
        catalogueImportItems.legalClassificationStatus,
        options.legalClassificationStatus as typeof catalogueImportItems.legalClassificationStatus.enumValues[number]
      )
    );
  }
  if (options.pricingApprovalStatus && options.pricingApprovalStatus !== 'ALL') {
    conditions.push(
      eq(
        catalogueImportItems.pricingApprovalStatus,
        options.pricingApprovalStatus as typeof catalogueImportItems.pricingApprovalStatus.enumValues[number]
      )
    );
  }
  if (options.contentRightsStatus && options.contentRightsStatus !== 'ALL') {
    conditions.push(
      eq(
        catalogueImportItems.contentRightsStatus,
        options.contentRightsStatus as typeof catalogueImportItems.contentRightsStatus.enumValues[number]
      )
    );
  }

  const whereClause = conditions.length > 0 ? and(...conditions) : undefined;
  const orderBy =
    options.sort === 'name-asc'
      ? asc(catalogueImportItems.sourceProductName)
      : options.sort === 'name-desc'
      ? desc(catalogueImportItems.sourceProductName)
      : options.sort === 'price-asc'
      ? asc(catalogueImportItems.sourcePriceMinorUnits)
      : options.sort === 'price-desc'
      ? desc(catalogueImportItems.sourcePriceMinorUnits)
      : desc(catalogueImportItems.createdAt);

  const [totalRow] = await db
    .select({ value: count() })
    .from(catalogueImportItems)
    .where(whereClause);

  const items = await db
    .select()
    .from(catalogueImportItems)
    .where(whereClause)
    .orderBy(orderBy, asc(catalogueImportItems.id))
    .limit(pageSize)
    .offset(offset);

  const itemIds = items.map((i) => i.id);
  const [variants, rights] =
    itemIds.length > 0
      ? await Promise.all([
          db
            .select()
            .from(catalogueImportVariants)
            .where(inArray(catalogueImportVariants.importItemId, itemIds)),
          db
            .select()
            .from(productContentRights)
            .where(inArray(productContentRights.importItemId, itemIds)),
        ])
      : [[], []];

  const variantsByItem = new Map<string, (typeof variants)[number][]>();
  for (const v of variants) {
    const arr = variantsByItem.get(v.importItemId) ?? [];
    arr.push(v);
    variantsByItem.set(v.importItemId, arr);
  }

  const rightsByItem = new Map<string, (typeof rights)[number][]>();
  for (const r of rights) {
    if (!r.importItemId) continue;
    const arr = rightsByItem.get(r.importItemId) ?? [];
    arr.push(r);
    rightsByItem.set(r.importItemId, arr);
  }

  return {
    items: items.map((item) => ({
      ...item,
      variants: variantsByItem.get(item.id) ?? [],
      contentRights: rightsByItem.get(item.id) ?? [],
    })),
    totalCount: Number(totalRow?.value ?? 0),
    page,
    pageSize,
  };
}

export async function getCatalogueImportBatchDetail(batchId: string) {
  const db = requireDb();
  const [batch] = await db
    .select()
    .from(catalogueImportBatches)
    .where(eq(catalogueImportBatches.id, batchId))
    .limit(1);
  if (!batch) return null;

  const itemsRes = await listCatalogueImportItems({
    batchId,
    page: 1,
    pageSize: 100,
    sort: 'name-asc',
  });

  return {
    batch,
    items: itemsRes.items,
  };
}

async function refreshItemValidationState(itemId: string) {
  const db = requireDb();
  const [item] = await db
    .select()
    .from(catalogueImportItems)
    .where(eq(catalogueImportItems.id, itemId))
    .limit(1);
  if (!item) return null;

  const mappedDocCount = item.mappedProductId
    ? Number(
        (
          await db
            .select({ value: count() })
            .from(productDocumentation)
            .where(
              and(
                eq(productDocumentation.productId, item.mappedProductId),
                eq(productDocumentation.documentStatus, 'VERIFIED')
              )
            )
        )[0]?.value ?? 0
      )
    : 0;

  const linkedProductRow = item.mappedProductId
    ? (
        await db
          .select({ supplierId: products.supplierId })
          .from(products)
          .where(eq(products.id, item.mappedProductId))
          .limit(1)
      )[0]
    : null;

  const evalResult = evaluateImportItemValidation({
    sourceProductName: item.sourceProductName,
    sourceSku: item.sourceSku,
    mappedFields: item.mappedFieldsJson,
    supplierIdLinked: Boolean(linkedProductRow?.supplierId),
    pricingApprovalStatus: item.pricingApprovalStatus,
    proposedUkPriceMinorUnits: item.proposedUkPriceMinorUnits,
    contentRightsStatus: item.contentRightsStatus,
    legalClassificationStatus: item.legalClassificationStatus,
    verifiedDocumentAttached: mappedDocCount > 0,
    matchStatus: item.matchStatus,
    duplicateResolutionDecision: item.duplicateResolutionDecision,
  });

  const [updated] = await db
    .update(catalogueImportItems)
    .set({
      dataQualityStatus: evalResult.dataQualityStatus,
      validationErrors: evalResult.validationErrors,
      updatedAt: new Date(),
    })
    .where(eq(catalogueImportItems.id, itemId))
    .returning();

  return updated;
}

export async function updateBatchMappingConfiguration(input: {
  batchId: string;
  mappingConfig: BatchMappingConfiguration;
  applyToStagedItems?: boolean;
  actorUserId: string;
  actorEmail: string;
  ipAddress?: string | null;
}) {
  const db = requireDb();

  const [updatedBatch] = await db
    .update(catalogueImportBatches)
    .set({ mappingConfigJson: input.mappingConfig })
    .where(eq(catalogueImportBatches.id, input.batchId))
    .returning();

  if (!updatedBatch) {
    const err = new Error('Import batch not found.') as Error & { status?: number };
    err.status = 404;
    throw err;
  }

  if (input.applyToStagedItems) {
    const stagedItems = await db
      .select()
      .from(catalogueImportItems)
      .where(
        and(
          eq(catalogueImportItems.batchId, input.batchId),
          eq(catalogueImportItems.importStatus, 'STAGED')
        )
      );

    for (const item of stagedItems) {
      const cat = item.sourceCategory;
      const mappedCategory =
        (cat && input.mappingConfig.defaultCategoryMap?.[cat]) ||
        item.mappedFieldsJson.category ||
        cat ||
        'Botanical & Pantry Review';

      await db
        .update(catalogueImportItems)
        .set({
          mappedFieldsJson: {
            ...item.mappedFieldsJson,
            category: mappedCategory,
          },
          updatedAt: new Date(),
        })
        .where(eq(catalogueImportItems.id, item.id));
      await refreshItemValidationState(item.id);
    }
  }

  await appendAuditLog(db, {
    actorUserId: input.actorUserId,
    actorEmail: input.actorEmail,
    action: 'CATALOGUE_IMPORT_MAPPING_CONFIG_UPDATED',
    targetType: 'catalogue_import_batch',
    targetId: input.batchId,
    details: {
      applyToStagedItems: Boolean(input.applyToStagedItems),
      categoryMapKeys: Object.keys(input.mappingConfig.defaultCategoryMap ?? {}),
    },
    ipAddress: input.ipAddress ?? null,
  });

  return updatedBatch;
}

export async function updateImportItemFieldMapping(input: {
  itemId: string;
  mappedFields: Partial<ImportMappedFields>;
  actorUserId: string;
  actorEmail: string;
  ipAddress?: string | null;
}) {
  const db = requireDb();

  const [existing] = await db
    .select()
    .from(catalogueImportItems)
    .where(eq(catalogueImportItems.id, input.itemId))
    .limit(1);

  if (!existing) {
    const err = new Error('Import item not found.') as Error & { status?: number };
    err.status = 404;
    throw err;
  }

  const mergedFields: ImportMappedFields = {
    ...existing.mappedFieldsJson,
    ...input.mappedFields,
    slug: input.mappedFields.slug
      ? slugifyCatalogueText(input.mappedFields.slug)
      : existing.mappedFieldsJson.slug,
  };

  await db
    .update(catalogueImportItems)
    .set({
      mappedFieldsJson: mergedFields,
      updatedAt: new Date(),
    })
    .where(eq(catalogueImportItems.id, input.itemId));

  const updated = await refreshItemValidationState(input.itemId);
  await recalculateBatchCounters(existing.batchId);

  await appendAuditLog(db, {
    actorUserId: input.actorUserId,
    actorEmail: input.actorEmail,
    action: 'CATALOGUE_IMPORT_ITEM_MAPPED',
    targetType: 'catalogue_import_item',
    targetId: input.itemId,
    details: {
      updatedKeys: Object.keys(input.mappedFields),
    },
    ipAddress: input.ipAddress ?? null,
  });

  return updated;
}

export async function reconcileImportVariantRecord(input: {
  variantId: string;
  sourceSku?: string | null;
  sourcePackSize?: string | null;
  proposedUkPriceMinorUnits?: number | null;
  reconciliationStatus:
    | 'UNRECONCILED'
    | 'MATCHED_EXISTING'
    | 'CREATE_NEW_VARIANT'
    | 'VARIANT_CONFLICT'
    | 'PACKAGING_DIFFERENCE'
    | 'EXCLUDED';
  mappedVariantId?: string | null;
  actorUserId: string;
  actorEmail: string;
  ipAddress?: string | null;
}) {
  const db = requireDb();
  const [updated] = await db
    .update(catalogueImportVariants)
    .set({
      sourceSku:
        input.sourceSku !== undefined ? input.sourceSku?.trim() || null : undefined,
      sourcePackSize:
        input.sourcePackSize !== undefined
          ? input.sourcePackSize?.trim() || null
          : undefined,
      proposedUkPriceMinorUnits:
        input.proposedUkPriceMinorUnits !== undefined
          ? input.proposedUkPriceMinorUnits === null
            ? null
            : Math.max(0, Math.floor(input.proposedUkPriceMinorUnits))
          : undefined,
      reconciliationStatus: input.reconciliationStatus,
      mappedVariantId:
        input.mappedVariantId !== undefined ? input.mappedVariantId : undefined,
      updatedAt: new Date(),
    })
    .where(eq(catalogueImportVariants.id, input.variantId))
    .returning();

  if (!updated) {
    const err = new Error('Import variant not found.') as Error & { status?: number };
    err.status = 404;
    throw err;
  }

  await appendAuditLog(db, {
    actorUserId: input.actorUserId,
    actorEmail: input.actorEmail,
    action: 'CATALOGUE_IMPORT_VARIANT_RECONCILED',
    targetType: 'catalogue_import_variant',
    targetId: input.variantId,
    details: {
      reconciliationStatus: input.reconciliationStatus,
      sourceSku: updated.sourceSku,
    },
    ipAddress: input.ipAddress ?? null,
  });

  return updated;
}

export async function resolveDuplicateImportItem(input: {
  itemId: string;
  decision: 'CREATE_NEW' | 'MERGE_INTO_EXISTING' | 'SKIP_DUPLICATE';
  targetProductId?: string | null;
  confirmOverwriteVerifiedFields?: boolean;
  actorUserId: string;
  actorEmail: string;
  ipAddress?: string | null;
}) {
  const db = requireDb();

  const [existing] = await db
    .select()
    .from(catalogueImportItems)
    .where(eq(catalogueImportItems.id, input.itemId))
    .limit(1);

  if (!existing) {
    const err = new Error('Import item not found.') as Error & { status?: number };
    err.status = 404;
    throw err;
  }

  if (input.decision === 'MERGE_INTO_EXISTING') {
    const targetId = input.targetProductId ?? existing.mappedProductId;
    if (!targetId) {
      const err = new Error(
        'Target existing product ID is required to merge records.'
      ) as Error & { status?: number };
      err.status = 422;
      throw err;
    }

    const [targetProd] = await db
      .select()
      .from(products)
      .where(eq(products.id, targetId))
      .limit(1);

    if (!targetProd) {
      const err = new Error('Target product record does not exist.') as Error & {
        status?: number;
      };
      err.status = 404;
      throw err;
    }

    if (
      targetProd.productStatus === 'APPROVED' &&
      !input.confirmOverwriteVerifiedFields
    ) {
      const err = new Error(
        'Explicit administrator confirmation is required before merging into an existing APPROVED product.'
      ) as Error & { status?: number; code?: string };
      err.status = 422;
      err.code = 'VERIFIED_RECORD_CONFIRMATION_REQUIRED';
      throw err;
    }

    await db
      .update(catalogueImportItems)
      .set({
        mappedProductId: targetProd.id,
        matchStatus: 'MERGED',
        duplicateResolutionDecision: 'MERGE_INTO_EXISTING',
        updatedAt: new Date(),
      })
      .where(eq(catalogueImportItems.id, input.itemId));
  } else if (input.decision === 'SKIP_DUPLICATE') {
    await db
      .update(catalogueImportItems)
      .set({
        duplicateResolutionDecision: 'SKIP_DUPLICATE',
        importStatus: isLegalHardBlock(existing.legalClassificationStatus)
          ? 'BLOCKED'
          : 'SKIPPED',
        updatedAt: new Date(),
      })
      .where(eq(catalogueImportItems.id, input.itemId));
  } else {
    await db
      .update(catalogueImportItems)
      .set({
        mappedProductId: null,
        duplicateResolutionDecision: 'CREATE_NEW',
        updatedAt: new Date(),
      })
      .where(eq(catalogueImportItems.id, input.itemId));
  }

  const updated = await refreshItemValidationState(input.itemId);
  await recalculateBatchCounters(existing.batchId);

  await appendAuditLog(db, {
    actorUserId: input.actorUserId,
    actorEmail: input.actorEmail,
    action: 'CATALOGUE_IMPORT_DUPLICATE_RESOLVED',
    targetType: 'catalogue_import_item',
    targetId: input.itemId,
    details: {
      decision: input.decision,
      targetProductId: input.targetProductId ?? null,
      confirmOverwriteVerifiedFields: Boolean(input.confirmOverwriteVerifiedFields),
    },
    ipAddress: input.ipAddress ?? null,
  });

  return updated;
}

export async function reviewImportItemPricing(input: {
  itemId: string;
  proposedUkPriceMinorUnits: number;
  pricingApprovalStatus: PriceApprovalStatus;
  reviewNotes: string;
  actorUserId: string;
  actorEmail: string;
  ipAddress?: string | null;
}) {
  const db = requireDb();

  const [existing] = await db
    .select()
    .from(catalogueImportItems)
    .where(eq(catalogueImportItems.id, input.itemId))
    .limit(1);

  if (!existing) {
    const err = new Error('Import item not found.') as Error & { status?: number };
    err.status = 404;
    throw err;
  }

  if (
    !Number.isInteger(input.proposedUkPriceMinorUnits) ||
    input.proposedUkPriceMinorUnits <= 0
  ) {
    const err = new Error(
      'Proposed UK GBP price must be a positive integer in minor units (pence).'
    ) as Error & { status?: number };
    err.status = 422;
    throw err;
  }

  if (input.reviewNotes.trim().length < 5) {
    const err = new Error(
      'Pricing review notes (minimum 5 characters) are required.'
    ) as Error & { status?: number };
    err.status = 422;
    throw err;
  }

  await db
    .update(catalogueImportItems)
    .set({
      proposedUkPriceMinorUnits: input.proposedUkPriceMinorUnits,
      ukPriceCurrency: 'GBP',
      pricingApprovalStatus: input.pricingApprovalStatus,
      pricingReviewedBy: input.actorUserId,
      pricingReviewedAt: new Date(),
      pricingReviewNotes: input.reviewNotes.trim(),
      updatedAt: new Date(),
    })
    .where(eq(catalogueImportItems.id, input.itemId));

  const updated = await refreshItemValidationState(input.itemId);

  await appendAuditLog(db, {
    actorUserId: input.actorUserId,
    actorEmail: input.actorEmail,
    action: 'CATALOGUE_IMPORT_PRICE_REVIEWED',
    targetType: 'catalogue_import_item',
    targetId: input.itemId,
    details: {
      sourceCurrency: existing.sourceCurrency,
      sourcePriceMinorUnits: existing.sourcePriceMinorUnits,
      proposedUkPriceMinorUnits: input.proposedUkPriceMinorUnits,
      pricingApprovalStatus: input.pricingApprovalStatus,
    },
    ipAddress: input.ipAddress ?? null,
  });

  return updated;
}

export async function reviewContentRightsDecision(input: {
  rightsId: string;
  ownershipStatus: ContentRightsStatus;
  permissionReference?: string | null;
  permissionNotes?: string | null;
  replacementRequired: boolean;
  actorUserId: string;
  actorEmail: string;
  ipAddress?: string | null;
}) {
  const db = requireDb();

  const [existing] = await db
    .select()
    .from(productContentRights)
    .where(eq(productContentRights.id, input.rightsId))
    .limit(1);

  if (!existing) {
    const err = new Error('Content rights record not found.') as Error & {
      status?: number;
    };
    err.status = 404;
    throw err;
  }

  if (
    (input.ownershipStatus === 'OWNED' || input.ownershipStatus === 'LICENSED') &&
    (!input.permissionReference || input.permissionReference.trim().length < 3)
  ) {
    const err = new Error(
      'Permission or ownership evidence reference is required before marking content OWNED or LICENSED.'
    ) as Error & { status?: number };
    err.status = 422;
    throw err;
  }

  const [updatedRights] = await db
    .update(productContentRights)
    .set({
      ownershipStatus: input.ownershipStatus,
      permissionReference: input.permissionReference?.trim() || null,
      permissionNotes: input.permissionNotes?.trim() || null,
      replacementRequired:
        input.ownershipStatus === 'OWNED' || input.ownershipStatus === 'LICENSED'
          ? input.replacementRequired
          : true,
      verifiedBy: input.actorUserId,
      verifiedAt: new Date(),
      updatedAt: new Date(),
    })
    .where(eq(productContentRights.id, input.rightsId))
    .returning();

  if (existing.importItemId) {
    const siblings = await db
      .select({ ownershipStatus: productContentRights.ownershipStatus })
      .from(productContentRights)
      .where(eq(productContentRights.importItemId, existing.importItemId));

    let aggregate: ContentRightsStatus = input.ownershipStatus;
    if (siblings.some((s) => s.ownershipStatus === 'REJECTED')) {
      aggregate = 'REJECTED';
    } else if (siblings.some((s) => s.ownershipStatus === 'NOT_AUTHORISED')) {
      aggregate = 'NOT_AUTHORISED';
    } else if (siblings.some((s) => s.ownershipStatus === 'PERMISSION_REQUIRED')) {
      aggregate = 'PERMISSION_REQUIRED';
    } else if (siblings.some((s) => s.ownershipStatus === 'UNKNOWN')) {
      aggregate = 'UNKNOWN';
    } else if (
      siblings.every(
        (s) => s.ownershipStatus === 'OWNED' || s.ownershipStatus === 'LICENSED'
      )
    ) {
      aggregate = siblings.some((s) => s.ownershipStatus === 'LICENSED')
        ? 'LICENSED'
        : 'OWNED';
    }

    await db
      .update(catalogueImportItems)
      .set({
        contentRightsStatus: aggregate,
        updatedAt: new Date(),
      })
      .where(eq(catalogueImportItems.id, existing.importItemId));

    await refreshItemValidationState(existing.importItemId);
  }

  await appendAuditLog(db, {
    actorUserId: input.actorUserId,
    actorEmail: input.actorEmail,
    action: 'CATALOGUE_CONTENT_RIGHTS_REVIEWED',
    targetType: 'product_content_rights',
    targetId: input.rightsId,
    details: {
      importItemId: existing.importItemId,
      ownershipStatus: input.ownershipStatus,
      replacementRequired: updatedRights.replacementRequired,
    },
    ipAddress: input.ipAddress ?? null,
  });

  return updatedRights;
}

export async function reviewImportItemUkLegalClassification(input: {
  itemId: string;
  legalClassificationStatus: UkLegalClassificationStatus;
  legalClassificationBasis: string;
  legalReviewNotes: string;
  actorUserId: string;
  actorEmail: string;
  ipAddress?: string | null;
}) {
  const db = requireDb();

  const [existing] = await db
    .select()
    .from(catalogueImportItems)
    .where(eq(catalogueImportItems.id, input.itemId))
    .limit(1);

  if (!existing) {
    const err = new Error('Import item not found.') as Error & { status?: number };
    err.status = 404;
    throw err;
  }

  if (input.legalReviewNotes.trim().length < 10) {
    const err = new Error(
      'Legal classification review notes must be at least 10 characters.'
    ) as Error & { status?: number };
    err.status = 422;
    throw err;
  }

  // Hard-block enforcement if explicit controlled-substance terms are present in source payload
  const hardSignals = detectRestrictedLegalSignals([
    existing.sourceProductName,
    JSON.stringify(existing.sourcePayload),
    existing.mappedFieldsJson.ingredientsText ?? '',
  ]);

  if (
    input.legalClassificationStatus === 'VERIFIED_LAWFUL' &&
    hardSignals.initialStatus === 'CONTROLLED_SUBSTANCE'
  ) {
    await db
      .update(catalogueImportItems)
      .set({
        legalClassificationStatus: 'CONTROLLED_SUBSTANCE',
        legalClassificationBasis: 'Automated Controlled Substance Safeguard',
        legalReviewedBy: input.actorUserId,
        legalReviewedAt: new Date(),
        legalReviewNotes: `Hard block enforced: controlled substance terms detected (${hardSignals.flaggedTerms.join(', ')}).`,
        importStatus: 'BLOCKED',
        updatedAt: new Date(),
      })
      .where(eq(catalogueImportItems.id, input.itemId));

    const err = new Error(
      `Hard block enforced: prohibited/controlled substance markers detected (${hardSignals.flaggedTerms.join(', ')}); item cannot be classified as VERIFIED_LAWFUL.`
    ) as Error & { status?: number; code?: string };
    err.status = 422;
    err.code = 'CONTROLLED_SUBSTANCE_HARD_BLOCK';
    throw err;
  }

  if (
    input.legalClassificationStatus === 'VERIFIED_LAWFUL' &&
    input.legalClassificationBasis.trim().length < 5
  ) {
    const err = new Error(
      'Documented UK legal basis reference is required before classifying an item as VERIFIED_LAWFUL.'
    ) as Error & { status?: number };
    err.status = 422;
    throw err;
  }

  const hardBlocked = isLegalHardBlock(input.legalClassificationStatus);
  const nextImportStatus = hardBlocked
    ? 'BLOCKED'
    : existing.importStatus === 'BLOCKED'
    ? 'STAGED'
    : existing.importStatus;

  await db.transaction(async (tx) => {
    await tx
      .update(catalogueImportItems)
      .set({
        legalClassificationStatus: input.legalClassificationStatus,
        legalClassificationBasis: input.legalClassificationBasis.trim() || null,
        legalReviewedBy: input.actorUserId,
        legalReviewedAt: new Date(),
        legalReviewNotes: input.legalReviewNotes.trim(),
        importStatus: nextImportStatus,
        updatedAt: new Date(),
      })
      .where(eq(catalogueImportItems.id, input.itemId));

    if (hardBlocked && existing.mappedProductId) {
      await tx
        .update(products)
        .set({
          containsControlledSubstance:
            input.legalClassificationStatus === 'CONTROLLED_SUBSTANCE',
          productStatus: 'BLOCKED',
          complianceStatus: 'BLOCKED',
          publicationStatus: 'PREVIEW_ONLY',
          updatedAt: new Date(),
        })
        .where(eq(products.id, existing.mappedProductId));
    }

    await appendAuditLog(tx, {
      actorUserId: input.actorUserId,
      actorEmail: input.actorEmail,
      action: hardBlocked
        ? 'CATALOGUE_IMPORT_LEGAL_BLOCKED'
        : 'CATALOGUE_IMPORT_LEGAL_REVIEWED',
      targetType: 'catalogue_import_item',
      targetId: input.itemId,
      details: {
        legalClassificationStatus: input.legalClassificationStatus,
        legalClassificationBasis: input.legalClassificationBasis.trim(),
      },
      ipAddress: input.ipAddress ?? null,
    });
  });

  const updated = await refreshItemValidationState(input.itemId);
  await recalculateBatchCounters(existing.batchId);
  return updated;
}

export async function getBatchImportPreflightSummary(batchId: string) {
  const detail = await getCatalogueImportBatchDetail(batchId);
  if (!detail) return null;

  const { batch, items } = detail;
  const duplicateConflicts = items.filter(
    (i) =>
      i.matchStatus !== 'NEW_PRODUCT' &&
      i.matchStatus !== 'UNMATCHED' &&
      i.matchStatus !== 'MERGED' &&
      i.duplicateResolutionDecision === 'PENDING'
  );
  const missingInformation = items.filter(
    (i) => i.validationErrors.length > 0 || i.dataQualityStatus !== 'COMPLETE'
  );
  const priceDiscrepancies = items.filter(
    (i) => i.pricingApprovalStatus !== 'APPROVED'
  );
  const contentRightsIssues = items.filter(
    (i) =>
      i.contentRightsStatus !== 'OWNED' && i.contentRightsStatus !== 'LICENSED'
  );
  const legalHolds = items.filter(
    (i) =>
      i.legalClassificationStatus === 'UNKNOWN' ||
      i.legalClassificationStatus === 'REQUIRES_LEGAL_REVIEW'
  );
  const blockedItems = items.filter(
    (i) =>
      i.importStatus === 'BLOCKED' ||
      isLegalHardBlock(i.legalClassificationStatus)
  );
  const resumableEligibleItems = items.filter(
    (i) =>
      i.importStatus === 'STAGED' || i.importStatus === 'READY_FOR_IMPORT'
  );
  const alreadyImportedItems = items.filter(
    (i) => i.importStatus === 'IMPORTED_AS_DRAFT'
  );

  return {
    batch,
    summary: {
      totalSourceRecords: items.length,
      resumableRemainingCount: resumableEligibleItems.length,
      alreadyImportedCount: alreadyImportedItems.length,
      duplicateConflictsCount: duplicateConflicts.length,
      missingInformationCount: missingInformation.length,
      priceDiscrepanciesCount: priceDiscrepancies.length,
      contentRightsIssuesCount: contentRightsIssues.length,
      legalHoldsCount: legalHolds.length,
      blockedCount: blockedItems.length,
    },
    duplicateConflicts: duplicateConflicts.map((i) => ({
      id: i.id,
      name: i.sourceProductName,
      matchStatus: i.matchStatus,
      duplicateGroupKey: i.duplicateGroupKey,
    })),
    blockedItems: blockedItems.map((i) => ({
      id: i.id,
      name: i.sourceProductName,
      legalClassificationStatus: i.legalClassificationStatus,
    })),
    legalHolds: legalHolds.map((i) => ({
      id: i.id,
      name: i.sourceProductName,
      legalClassificationStatus: i.legalClassificationStatus,
    })),
  };
}

export async function executeImportBatchIntoDraftQuarantine(input: {
  batchId: string;
  explicitConfirmation: boolean;
  itemIds?: readonly string[];
  actorUserId: string | null;
  actorEmail: string;
  ipAddress?: string | null;
}) {
  if (!input.explicitConfirmation) {
    const err = new Error(
      'Explicit administrator confirmation is required before executing a catalogue import batch.'
    ) as Error & { status?: number; code?: string };
    err.status = 422;
    err.code = 'CONFIRMATION_REQUIRED';
    throw err;
  }

  const db = requireDb();
  const detail = await getCatalogueImportBatchDetail(input.batchId);
  if (!detail) {
    const err = new Error('Import batch not found.') as Error & { status?: number };
    err.status = 404;
    throw err;
  }

  const selectedSet = input.itemIds ? new Set(input.itemIds) : null;

  let importedDraftCount = 0;
  let blockedCount = 0;
  let skippedIdempotentCount = 0;
  const importedProductIds: string[] = [];

  await db.transaction(async (tx) => {
    for (const item of detail.items) {
      if (selectedSet && !selectedSet.has(item.id)) {
        continue;
      }

      // Idempotency: skip items already processed into products or explicitly skipped/rejected in prior runs
      if (
        item.importStatus === 'IMPORTED_AS_DRAFT' ||
        item.importStatus === 'SKIPPED' ||
        item.importStatus === 'REJECTED' ||
        (item.importStatus === 'BLOCKED' && Boolean(item.mappedProductId))
      ) {
        skippedIdempotentCount += 1;
        continue;
      }

      const hardBlocked =
        item.importStatus === 'BLOCKED' ||
        isLegalHardBlock(item.legalClassificationStatus);

      // Never auto-create duplicate product when slug already exists in products
      const candidateSlug = slugifyCatalogueText(
        item.mappedFieldsJson.slug || item.sourceRecordKey
      );
      const existingSlugMatch = await tx
        .select({ id: products.id, productStatus: products.productStatus })
        .from(products)
        .where(eq(products.slug, candidateSlug))
        .limit(1);

      if (
        existingSlugMatch.length > 0 &&
        item.duplicateResolutionDecision !== 'CREATE_NEW'
      ) {
        // Idempotent link to existing product rather than creating duplicate row
        await tx
          .update(catalogueImportItems)
          .set({
            mappedProductId: existingSlugMatch[0].id,
            importStatus: hardBlocked ? 'BLOCKED' : 'IMPORTED_AS_DRAFT',
            updatedAt: new Date(),
          })
          .where(eq(catalogueImportItems.id, item.id));
        skippedIdempotentCount += 1;
        continue;
      }

      const finalSlug =
        existingSlugMatch.length > 0
          ? `${candidateSlug}-${item.id.slice(0, 6)}`
          : candidateSlug;
      const rawCandidateSku = (
        item.mappedFieldsJson.sku ||
        item.sourceSku ||
        ''
      )
        .trim()
        .toUpperCase();

      let finalSku: string | null = null;
      if (rawCandidateSku.length > 0) {
        const existingSkuMatch = await tx
          .select({ id: products.id })
          .from(products)
          .where(eq(products.sku, rawCandidateSku))
          .limit(1);
        finalSku =
          existingSkuMatch.length > 0
            ? `${rawCandidateSku}-${item.id.slice(0, 4)}`.toUpperCase()
            : rawCandidateSku;
      }

      // Enforce Prompt 07 §13 default product state rules:
      // Normal: PENDING_REVIEW / PENDING / PREVIEW_ONLY
      // Controlled/prohibited: BLOCKED / BLOCKED / PREVIEW_ONLY + containsControlledSubstance = true
      const isControlled =
        item.legalClassificationStatus === 'CONTROLLED_SUBSTANCE' ||
        item.legalClassificationStatus === 'PROHIBITED';

      const productStatus = hardBlocked ? 'BLOCKED' : 'PENDING_REVIEW';
      const complianceStatus = hardBlocked ? 'BLOCKED' : 'PENDING';
      const publicationStatus = 'PREVIEW_ONLY' as const;

      const internalDescription =
        item.mappedFieldsJson.internalDescription ||
        `Imported from ${item.sourceUrl ?? item.sourceRecordKey} on ${item.sourceRetrievedAt.toISOString()}. Awaiting UK compliance, supplier, pricing, and original content verification.`;

      const [createdProduct] = await tx
        .insert(products)
        .values({
          supplierId: null, // External reference store vendor name is never assumed as a verified UK supplier
          name: item.mappedFieldsJson.name || item.sourceProductName,
          slug: finalSlug,
          sku: finalSku,
          publicSummary: null, // Never publish source copy automatically
          publicDescription: null,
          publicImagesJson: [], // Never hotlink reference images into public product JSON
          internalDescription,
          category:
            item.mappedFieldsJson.category ||
            item.sourceCategory ||
            'Imported Review Queue',
          productType:
            item.mappedFieldsJson.productType ||
            item.sourceCategory ||
            'Imported Product',
          productStatus,
          complianceStatus,
          publicationStatus,
          containsControlledSubstance: isControlled,
          countryOfOrigin: item.mappedFieldsJson.countryOfOrigin ?? null,
          createdBy: input.actorUserId,
        })
        .returning();

      importedProductIds.push(createdProduct.id);

      // Variant creation: unapproved UK prices remain 0 / PREVIEW_UNAVAILABLE
      const ukPriceApproved =
        !hardBlocked &&
        item.pricingApprovalStatus === 'APPROVED' &&
        (item.proposedUkPriceMinorUnits ?? 0) > 0;

      const variantsToCreate =
        item.variants.length > 0
          ? item.variants.filter((v) => v.reconciliationStatus !== 'EXCLUDED')
          : [
              {
                id: item.id,
                sourceVariantName: 'Standard Unit',
                sourceSku: finalSku,
                sourcePackSize: null,
                proposedUkPriceMinorUnits: ukPriceApproved
                  ? item.proposedUkPriceMinorUnits
                  : 0,
              },
            ];

      for (let idx = 0; idx < variantsToCreate.length; idx += 1) {
        const v = variantsToCreate[idx];
        const baseVarSku = v.sourceSku?.trim()
          ? v.sourceSku.trim().toUpperCase()
          : null;
        const varPrice = ukPriceApproved
          ? v.proposedUkPriceMinorUnits ?? item.proposedUkPriceMinorUnits ?? 0
          : 0;

        await tx
          .insert(productVariants)
          .values({
            productId: createdProduct.id,
            variantName: v.sourceVariantName,
            sku: baseVarSku,
            size: v.sourcePackSize,
            packaging: null,
            priceMinorUnits: Math.max(0, Math.floor(varPrice ?? 0)),
            currency: 'GBP',
            inventoryQuantity: 0,
            availabilityStatus: 'PREVIEW_UNAVAILABLE',
          })
          .onConflictDoNothing();
      }

      if (
        item.mappedFieldsJson.ingredientsList &&
        item.mappedFieldsJson.ingredientsList.length > 0
      ) {
        await tx.insert(productIngredients).values(
          item.mappedFieldsJson.ingredientsList.slice(0, 30).map((ing) => ({
            productId: createdProduct.id,
            ingredientName: ing.ingredientName.slice(0, 160),
            verificationStatus: 'PENDING' as const,
          }))
        );
      }

      if (
        item.mappedFieldsJson.allergensList &&
        item.mappedFieldsJson.allergensList.length > 0
      ) {
        await tx.insert(productAllergens).values(
          item.mappedFieldsJson.allergensList.slice(0, 20).map((all) => ({
            productId: createdProduct.id,
            allergenName: all.allergenName.slice(0, 120),
            allergenStatus: 'PENDING_ASSESSMENT' as const,
            disclosureNotes: all.disclosureNotes ?? null,
          }))
        );
      }

      await tx
        .update(productContentRights)
        .set({
          productId: createdProduct.id,
          updatedAt: new Date(),
        })
        .where(eq(productContentRights.importItemId, item.id));

      await tx.insert(productComplianceReviews).values({
        productId: createdProduct.id,
        reviewStatus: complianceStatus,
        legalClassificationVerified: false,
        ingredientsVerified: false,
        supplierVerified: false,
        documentationVerified: false,
        allergenInformationVerified: false,
        regulatoryBasisReference: hardBlocked
          ? `Import quarantine hard block (${item.legalClassificationStatus})`
          : item.legalClassificationStatus === 'REQUIRES_LEGAL_REVIEW'
          ? 'UK Novel Foods / Controlled Substances screening pending legal review'
          : 'UK GPSR / Product & Supplier Verification pending',
        reviewNotes:
          item.legalReviewNotes ??
          `Imported from ${item.sourceUrl ?? item.sourceRecordKey} in batch "${detail.batch.batchName}". Quarantined for UK compliance, supplier, pricing, and rights verification.`,
      });

      await tx.insert(productStatusHistory).values({
        productId: createdProduct.id,
        previousStatus: 'NONE',
        newStatus: `${productStatus}/${publicationStatus}`,
        changedBy: input.actorUserId,
        reason: hardBlocked
          ? `Hard-blocked during batch import (${item.legalClassificationStatus}).`
          : `Ingested from batch "${detail.batch.batchName}" into quarantine/draft state.`,
      });

      await tx
        .update(catalogueImportItems)
        .set({
          mappedProductId: createdProduct.id,
          importStatus: hardBlocked ? 'BLOCKED' : 'IMPORTED_AS_DRAFT',
          updatedAt: new Date(),
        })
        .where(eq(catalogueImportItems.id, item.id));

      if (hardBlocked) blockedCount += 1;
      else importedDraftCount += 1;
    }

    const updatedItems = await tx
      .select({
        importStatus: catalogueImportItems.importStatus,
        mappedProductId: catalogueImportItems.mappedProductId,
      })
      .from(catalogueImportItems)
      .where(eq(catalogueImportItems.batchId, input.batchId));

    const remainingUnprocessed = updatedItems.filter(
      (i) =>
        i.importStatus === 'STAGED' ||
        i.importStatus === 'READY_FOR_IMPORT' ||
        (i.importStatus === 'BLOCKED' && !i.mappedProductId)
    ).length;

    await tx
      .update(catalogueImportBatches)
      .set({
        batchStatus:
          remainingUnprocessed === 0 ? 'IMPORTED' : 'PARTIALLY_IMPORTED',
        completedAt: remainingUnprocessed === 0 ? new Date() : null,
      })
      .where(eq(catalogueImportBatches.id, input.batchId));

    await appendAuditLog(tx, {
      actorUserId: input.actorUserId,
      actorEmail: input.actorEmail,
      action: 'CATALOGUE_IMPORT_EXECUTED',
      targetType: 'catalogue_import_batch',
      targetId: input.batchId,
      details: {
        importedDraftCount,
        blockedCount,
        skippedIdempotentCount,
        importedProductIds,
      },
      ipAddress: input.ipAddress ?? null,
    });
  });

  await recalculateBatchCounters(input.batchId);

  return {
    batchId: input.batchId,
    importedDraftCount,
    blockedCount,
    skippedIdempotentCount,
    importedProductIds,
  };
}

export async function generateBatchReconciliationReport(batchId: string) {
  const detail = await getCatalogueImportBatchDetail(batchId);
  if (!detail) return null;

  const { batch, items } = detail;
  const variantConflicts = items.filter(
    (i) =>
      i.matchStatus === 'VARIANT_CONFLICT' ||
      i.variants.some((v) => v.reconciliationStatus === 'VARIANT_CONFLICT')
  );
  const missingProductInfo = items.filter((i) => !i.sourceSku);
  const pricingPending = items.filter(
    (i) => i.pricingApprovalStatus !== 'APPROVED'
  );
  const rightsPending = items.filter(
    (i) =>
      i.contentRightsStatus !== 'OWNED' && i.contentRightsStatus !== 'LICENSED'
  );
  const legalHolds = items.filter(
    (i) =>
      i.legalClassificationStatus === 'UNKNOWN' ||
      i.legalClassificationStatus === 'REQUIRES_LEGAL_REVIEW'
  );
  const blocked = items.filter(
    (i) =>
      i.importStatus === 'BLOCKED' ||
      isLegalHardBlock(i.legalClassificationStatus)
  );

  const report = {
    generatedAt: new Date().toISOString(),
    disclaimer:
      'Ingestion into staging or draft products does NOT constitute UK regulatory approval, legal clearance, or storefront publication readiness.',
    batch: {
      id: batch.id,
      batchName: batch.batchName,
      sourceWebsite: batch.sourceWebsite,
      sourceReference: batch.sourceReference,
      importMethod: batch.importMethod,
      batchStatus: batch.batchStatus,
      startedAt: batch.startedAt,
      completedAt: batch.completedAt,
    },
    totals: {
      totalSourceRecords: items.length,
      successfullyMappedRecords: items.filter(
        (i) => Boolean(i.mappedFieldsJson.name) && Boolean(i.mappedFieldsJson.category)
      ).length,
      unmappedRecords: items.filter(
        (i) => i.dataQualityStatus === 'NEEDS_MAPPING'
      ).length,
      duplicateGroupsCount: new Set(
        items.map((i) => i.duplicateGroupKey).filter(Boolean)
      ).size,
      variantConflictsCount: variantConflicts.length,
      missingSkuOrProductInfoCount: missingProductInfo.length,
      missingVerifiedUkSupplierCount: items.length,
      pricingReviewRequiredCount: pricingPending.length,
      imageAndCopyPermissionRequiredCount: rightsPending.length,
      documentationGapCount: items.filter(
        (i) =>
          i.dataQualityStatus === 'MISSING_DOCUMENTATION' ||
          !i.mappedProductId ||
          i.validationErrors.some((err) => err.toLowerCase().includes('documentation'))
      ).length,
      legalClassificationHoldCount: legalHolds.length,
      blockedRecordsCount: blocked.length,
      importedAsDraftCount: items.filter(
        (i) => i.importStatus === 'IMPORTED_AS_DRAFT'
      ).length,
    },
    items: items.map((i) => ({
      id: i.id,
      sourceUrl: i.sourceUrl,
      sourceRetrievedAt: i.sourceRetrievedAt,
      sourceProductName: i.sourceProductName,
      sourceCategory: i.sourceCategory,
      sourceCurrency: i.sourceCurrency,
      sourcePriceMinorUnits: i.sourcePriceMinorUnits,
      proposedUkPriceMinorUnits: i.proposedUkPriceMinorUnits,
      pricingApprovalStatus: i.pricingApprovalStatus,
      matchStatus: i.matchStatus,
      duplicateGroupKey: i.duplicateGroupKey,
      contentRightsStatus: i.contentRightsStatus,
      legalClassificationStatus: i.legalClassificationStatus,
      importStatus: i.importStatus,
      mappedProductId: i.mappedProductId,
      validationErrors: i.validationErrors,
    })),
  };

  const csvHeader = [
    'Source Record ID',
    'Product Name',
    'Source URL',
    'Retrieved At',
    'Category',
    'Source Currency',
    'Source Price (Minor Units)',
    'Proposed UK GBP (Minor Units)',
    'Price Status',
    'Duplicate Match Status',
    'Content Rights Status',
    'UK Legal Classification',
    'Import Status',
    'Mapped Product ID',
    'Outstanding Gaps',
  ].join(',');

  const csvRows = report.items.map((row) =>
    [
      escapeCsvCell(row.id),
      escapeCsvCell(row.sourceProductName),
      escapeCsvCell(row.sourceUrl ?? ''),
      escapeCsvCell(new Date(row.sourceRetrievedAt).toISOString()),
      escapeCsvCell(row.sourceCategory ?? ''),
      escapeCsvCell(row.sourceCurrency ?? ''),
      escapeCsvCell(row.sourcePriceMinorUnits ?? ''),
      escapeCsvCell(row.proposedUkPriceMinorUnits ?? ''),
      escapeCsvCell(row.pricingApprovalStatus),
      escapeCsvCell(row.matchStatus),
      escapeCsvCell(row.contentRightsStatus),
      escapeCsvCell(row.legalClassificationStatus),
      escapeCsvCell(row.importStatus),
      escapeCsvCell(row.mappedProductId ?? ''),
      escapeCsvCell(row.validationErrors.join(' | ')),
    ].join(',')
  );

  return {
    report,
    csv: [csvHeader, ...csvRows].join('\n'),
  };
}

export async function listCatalogueImportAuditHistory(page = 1, pageSize = 25) {
  const db = requireDb();
  const safePage = Math.max(1, page);
  const safeSize = Math.min(50, Math.max(1, pageSize));
  const offset = (safePage - 1) * safeSize;

  const whereClause = ilike(auditLogs.action, 'CATALOGUE_%');
  const [totalRow] = await db
    .select({ value: count() })
    .from(auditLogs)
    .where(whereClause);

  const items = await db
    .select()
    .from(auditLogs)
    .where(whereClause)
    .orderBy(desc(auditLogs.createdAt))
    .limit(safeSize)
    .offset(offset);

  return {
    items,
    totalCount: Number(totalRow?.value ?? 0),
    page: safePage,
    pageSize: safeSize,
  };
}
