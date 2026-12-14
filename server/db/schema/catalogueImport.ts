import {
  boolean,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';
import { products } from './products.ts';
import { adminUsers } from './users.ts';
import { productVariants } from './variants.ts';

export const catalogueImportMethodEnum = pgEnum('catalogue_import_method', [
  'SOURCE_AUDIT',
  'CSV_UPLOAD',
  'JSON_UPLOAD',
  'MANUAL_ENTRY',
]);

export const catalogueImportBatchStatusEnum = pgEnum(
  'catalogue_import_batch_status',
  [
    'DISCOVERED',
    'STAGED',
    'IN_REVIEW',
    'READY_TO_IMPORT',
    'IMPORTED',
    'PARTIALLY_IMPORTED',
    'FAILED',
    'CANCELLED',
  ]
);

export const importMatchStatusEnum = pgEnum('import_match_status', [
  'UNMATCHED',
  'EXACT_MATCH',
  'POTENTIAL_MATCH',
  'SIMILAR_PRODUCT',
  'VARIANT_CONFLICT',
  'DIFFERENT_PACKAGING',
  'CONFLICTING_RECORDS',
  'MERGED',
  'NEW_PRODUCT',
]);

export const importDataQualityStatusEnum = pgEnum('import_data_quality_status', [
  'INCOMPLETE',
  'NEEDS_MAPPING',
  'MISSING_SUPPLIER',
  'MISSING_DOCUMENTATION',
  'READY_FOR_DRAFT',
  'COMPLETE',
]);

export const contentRightsStatusEnum = pgEnum('content_rights_status', [
  'UNKNOWN',
  'OWNED',
  'LICENSED',
  'PERMISSION_REQUIRED',
  'NOT_AUTHORISED',
  'REJECTED',
]);

export const ukLegalClassificationStatusEnum = pgEnum(
  'uk_legal_classification_status',
  [
    'UNKNOWN',
    'REQUIRES_LEGAL_REVIEW',
    'VERIFIED_LAWFUL',
    'CONTROLLED_SUBSTANCE',
    'PROHIBITED',
    'BLOCKED',
  ]
);

export const catalogueImportItemStatusEnum = pgEnum(
  'catalogue_import_item_status',
  [
    'STAGED',
    'READY_FOR_IMPORT',
    'IMPORTED_AS_DRAFT',
    'SKIPPED',
    'REJECTED',
    'BLOCKED',
  ]
);

export const priceReviewStatusEnum = pgEnum('price_review_status', [
  'PENDING_REVIEW',
  'PROPOSED',
  'APPROVED',
  'REJECTED',
]);

export const variantReconciliationStatusEnum = pgEnum(
  'variant_reconciliation_status',
  [
    'UNRECONCILED',
    'MATCHED_EXISTING',
    'CREATE_NEW_VARIANT',
    'VARIANT_CONFLICT',
    'PACKAGING_DIFFERENCE',
    'EXCLUDED',
  ]
);

export const contentAssetTypeEnum = pgEnum('content_asset_type', [
  'IMAGE',
  'DESCRIPTION',
  'DOCUMENTATION_REF',
  'BRAND_ASSET',
  'PACKAGING_ARTWORK',
]);

export type EvidenceConfidence =
  | 'VERIFIED_SOURCE'
  | 'MISSING'
  | 'INFERRED'
  | 'CONFLICTING';

export interface ImportMappedFields {
  readonly name?: string;
  readonly slug?: string;
  readonly category?: string;
  readonly subcategory?: string;
  readonly productType?: string;
  readonly sku?: string;
  readonly publicSummary?: string | null;
  readonly internalDescription?: string;
  readonly countryOfOrigin?: string | null;
  readonly collectionSlugs?: string[];
  readonly ingredientsText?: string | null;
  readonly ingredientsList?: Array<{
    ingredientName: string;
    quantity?: string | null;
    unit?: string | null;
    sourceConfidence: EvidenceConfidence;
  }>;
  readonly allergensList?: Array<{
    allergenName: string;
    allergenStatus: 'CONTAINS' | 'MAY_CONTAIN' | 'FREE_FROM' | 'PENDING_ASSESSMENT';
    disclosureNotes?: string | null;
    sourceConfidence: EvidenceConfidence;
  }>;
  readonly nutritionSummary?: {
    present: boolean;
    notes?: string;
  };
  readonly sourceImageUrls?: string[];
  readonly sourceDocumentationUrls?: string[];
  readonly supplierReference?: {
    name: string | null;
    isVerifiedUkEntity: boolean;
    notes: string;
  };
  readonly fieldProvenance?: Record<string, EvidenceConfidence>;
}

export interface BatchMappingConfiguration {
  readonly sourceFieldToInternalField: Record<string, string>;
  readonly defaultCategoryMap: Record<string, string>;
  readonly preserveOriginalPayload: boolean;
}

export const catalogueImportBatches = pgTable(
  'catalogue_import_batches',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    batchName: varchar('batch_name', { length: 200 }).notNull(),
    sourceWebsite: varchar('source_website', { length: 255 }).notNull(),
    sourceReference: text('source_reference').notNull(),
    importMethod: catalogueImportMethodEnum('import_method').notNull(),
    importedBy: uuid('imported_by').references(() => adminUsers.id, {
      onDelete: 'set null',
    }),
    idempotencyKey: varchar('idempotency_key', { length: 160 }).unique(),
    totalSourceRecords: integer('total_source_records').notNull().default(0),
    processedRecords: integer('processed_records').notNull().default(0),
    acceptedRecords: integer('accepted_records').notNull().default(0),
    rejectedRecords: integer('rejected_records').notNull().default(0),
    duplicateRecords: integer('duplicate_records').notNull().default(0),
    blockedRecords: integer('blocked_records').notNull().default(0),
    batchStatus: catalogueImportBatchStatusEnum('batch_status')
      .notNull()
      .default('STAGED'),
    mappingConfigJson: jsonb('mapping_config_json')
      .$type<BatchMappingConfiguration>()
      .default({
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
      })
      .notNull(),
    startedAt: timestamp('started_at', { withTimezone: true }).defaultNow().notNull(),
    completedAt: timestamp('completed_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('catalogue_import_batches_status_idx').on(table.batchStatus, table.createdAt),
  ]
);

export const catalogueImportItems = pgTable(
  'catalogue_import_items',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    batchId: uuid('batch_id')
      .notNull()
      .references(() => catalogueImportBatches.id, { onDelete: 'cascade' }),
    sourceRecordKey: varchar('source_record_key', { length: 255 }).notNull(),
    sourceUrl: text('source_url'),
    sourceProductName: varchar('source_product_name', { length: 240 }).notNull(),
    sourceCategory: varchar('source_category', { length: 160 }),
    sourceSubcategory: varchar('source_subcategory', { length: 160 }),
    sourceSku: varchar('source_sku', { length: 120 }),
    sourceSupplierName: varchar('source_supplier_name', { length: 200 }),
    sourceRetrievedAt: timestamp('source_retrieved_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
    sourcePayload: jsonb('source_payload').$type<Record<string, unknown>>().notNull(),
    sourceCurrency: varchar('source_currency', { length: 10 }),
    sourcePriceMinorUnits: integer('source_price_minor_units'),
    proposedUkPriceMinorUnits: integer('proposed_uk_price_minor_units'),
    ukPriceCurrency: varchar('uk_price_currency', { length: 3 })
      .notNull()
      .default('GBP'),
    pricingApprovalStatus: priceReviewStatusEnum('pricing_approval_status')
      .notNull()
      .default('PENDING_REVIEW'),
    pricingReviewedBy: uuid('pricing_reviewed_by').references(() => adminUsers.id, {
      onDelete: 'set null',
    }),
    pricingReviewedAt: timestamp('pricing_reviewed_at', { withTimezone: true }),
    pricingReviewNotes: text('pricing_review_notes'),
    mappedProductId: uuid('mapped_product_id').references(() => products.id, {
      onDelete: 'set null',
    }),
    mappedFieldsJson: jsonb('mapped_fields_json')
      .$type<ImportMappedFields>()
      .default({})
      .notNull(),
    duplicateGroupKey: varchar('duplicate_group_key', { length: 160 }),
    matchStatus: importMatchStatusEnum('match_status').notNull().default('UNMATCHED'),
    duplicateResolutionDecision: varchar('duplicate_resolution_decision', {
      length: 64,
    })
      .notNull()
      .default('PENDING'),
    dataQualityStatus: importDataQualityStatusEnum('data_quality_status')
      .notNull()
      .default('INCOMPLETE'),
    contentRightsStatus: contentRightsStatusEnum('content_rights_status')
      .notNull()
      .default('UNKNOWN'),
    legalClassificationStatus: ukLegalClassificationStatusEnum(
      'legal_classification_status'
    )
      .notNull()
      .default('UNKNOWN'),
    legalClassificationBasis: text('legal_classification_basis'),
    legalReviewedBy: uuid('legal_reviewed_by').references(() => adminUsers.id, {
      onDelete: 'set null',
    }),
    legalReviewedAt: timestamp('legal_reviewed_at', { withTimezone: true }),
    legalReviewNotes: text('legal_review_notes'),
    importStatus: catalogueImportItemStatusEnum('import_status')
      .notNull()
      .default('STAGED'),
    validationErrors: jsonb('validation_errors')
      .$type<string[]>()
      .default([])
      .notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('catalogue_import_items_batch_key_uidx').on(
      table.batchId,
      table.sourceRecordKey
    ),
    index('catalogue_import_items_batch_status_idx').on(
      table.batchId,
      table.importStatus,
      table.legalClassificationStatus
    ),
    index('catalogue_import_items_dup_group_idx').on(table.duplicateGroupKey),
  ]
);

export const catalogueImportVariants = pgTable(
  'catalogue_import_variants',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    importItemId: uuid('import_item_id')
      .notNull()
      .references(() => catalogueImportItems.id, { onDelete: 'cascade' }),
    sourceVariantName: varchar('source_variant_name', { length: 200 }).notNull(),
    sourceSku: varchar('source_sku', { length: 120 }),
    sourcePackSize: varchar('source_pack_size', { length: 120 }),
    sourcePriceMinorUnits: integer('source_price_minor_units'),
    sourceCurrency: varchar('source_currency', { length: 10 }),
    proposedUkPriceMinorUnits: integer('proposed_uk_price_minor_units'),
    mappedVariantId: uuid('mapped_variant_id').references(() => productVariants.id, {
      onDelete: 'set null',
    }),
    reconciliationStatus: variantReconciliationStatusEnum('reconciliation_status')
      .notNull()
      .default('UNRECONCILED'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('catalogue_import_variants_item_idx').on(table.importItemId)]
);

export const productContentRights = pgTable(
  'product_content_rights',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    productId: uuid('product_id').references(() => products.id, {
      onDelete: 'cascade',
    }),
    importItemId: uuid('import_item_id').references(() => catalogueImportItems.id, {
      onDelete: 'cascade',
    }),
    assetType: contentAssetTypeEnum('asset_type').notNull(),
    sourceReference: text('source_reference').notNull(),
    ownershipStatus: contentRightsStatusEnum('ownership_status')
      .notNull()
      .default('UNKNOWN'),
    permissionReference: varchar('permission_reference', { length: 255 }),
    permissionNotes: text('permission_notes'),
    replacementRequired: boolean('replacement_required').notNull().default(true),
    verifiedBy: uuid('verified_by').references(() => adminUsers.id, {
      onDelete: 'set null',
    }),
    verifiedAt: timestamp('verified_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('product_content_rights_product_idx').on(table.productId),
    index('product_content_rights_import_item_idx').on(table.importItemId),
  ]
);

export type CatalogueImportBatchRow = typeof catalogueImportBatches.$inferSelect;
export type CatalogueImportItemRow = typeof catalogueImportItems.$inferSelect;
export type CatalogueImportVariantRow = typeof catalogueImportVariants.$inferSelect;
export type ProductContentRightsRow = typeof productContentRights.$inferSelect;
