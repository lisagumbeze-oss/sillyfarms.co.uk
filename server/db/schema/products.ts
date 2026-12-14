import {
  boolean,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';
import { collections } from './collections.ts';
import { suppliers } from './suppliers.ts';
import { adminUsers } from './users.ts';

export const productStatusEnum = pgEnum('product_status', [
  'DRAFT',
  'PENDING_REVIEW',
  'APPROVED',
  'REJECTED',
  'BLOCKED',
  'ARCHIVED',
]);

export const complianceReviewStatusEnum = pgEnum('compliance_review_status', [
  'PENDING',
  'IN_PROGRESS',
  'NEEDS_INFORMATION',
  'APPROVED',
  'REJECTED',
  'BLOCKED',
]);

export const publicationStatusEnum = pgEnum('publication_status', [
  'DRAFT',
  'PREVIEW_ONLY',
  'PUBLISHED',
  'ARCHIVED',
]);

export interface PublicProductImageMetadata {
  readonly id: string;
  readonly url: string;
  readonly alt: string;
  readonly width?: number;
  readonly height?: number;
  readonly isPrimary?: boolean;
}

export const products = pgTable(
  'products',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    supplierId: uuid('supplier_id').references(() => suppliers.id, {
      onDelete: 'set null',
    }),
    name: varchar('name', { length: 200 }).notNull(),
    slug: varchar('slug', { length: 160 }).notNull().unique(),
    sku: varchar('sku', { length: 80 }).unique(),
    publicSummary: varchar('public_summary', { length: 320 }),
    publicDescription: text('public_description'),
    publicImagesJson: jsonb('public_images_json')
      .$type<PublicProductImageMetadata[]>()
      .notNull()
      .default([]),
    internalDescription: text('internal_description').notNull(),
    category: varchar('category', { length: 120 }).notNull(),
    productType: varchar('product_type', { length: 120 }).notNull(),
    productStatus: productStatusEnum('product_status')
      .notNull()
      .default('PENDING_REVIEW'),
    complianceStatus: complianceReviewStatusEnum('compliance_status')
      .notNull()
      .default('PENDING'),
    publicationStatus: publicationStatusEnum('publication_status')
      .notNull()
      .default('PREVIEW_ONLY'),
    containsControlledSubstance: boolean('contains_controlled_substance')
      .notNull()
      .default(false),
    countryOfOrigin: varchar('country_of_origin', { length: 100 }),
    createdBy: uuid('created_by').references(() => adminUsers.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('products_public_catalogue_idx').on(
      table.publicationStatus,
      table.productStatus,
      table.complianceStatus,
      table.containsControlledSubstance
    ),
    index('products_category_idx').on(table.category),
    index('products_updated_at_idx').on(table.updatedAt),
  ]
);

export const productCollections = pgTable(
  'product_collections',
  {
    productId: uuid('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'cascade' }),
    collectionId: uuid('collection_id')
      .notNull()
      .references(() => collections.id, { onDelete: 'cascade' }),
    sortOrder: integer('sort_order').notNull().default(0),
  },
  (table) => [
    primaryKey({ columns: [table.productId, table.collectionId] }),
    index('product_collections_collection_idx').on(
      table.collectionId,
      table.sortOrder,
      table.productId
    ),
  ]
);

export const productStatusHistory = pgTable('product_status_history', {
  id: uuid('id').defaultRandom().primaryKey(),
  productId: uuid('product_id')
    .notNull()
    .references(() => products.id, { onDelete: 'cascade' }),
  previousStatus: varchar('previous_status', { length: 64 }).notNull(),
  newStatus: varchar('new_status', { length: 64 }).notNull(),
  changedBy: uuid('changed_by').references(() => adminUsers.id, {
    onDelete: 'set null',
  }),
  reason: text('reason').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export type ProductRow = typeof products.$inferSelect;
export type NewProductRow = typeof products.$inferInsert;
export type ProductStatusHistoryRow = typeof productStatusHistory.$inferSelect;
