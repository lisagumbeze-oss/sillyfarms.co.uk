import { boolean, pgEnum, pgTable, primaryKey, text, timestamp, uuid, varchar } from 'drizzle-orm/pg-core';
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

export const products = pgTable('products', {
  id: uuid('id').defaultRandom().primaryKey(),
  supplierId: uuid('supplier_id').references(() => suppliers.id, {
    onDelete: 'set null',
  }),
  name: varchar('name', { length: 200 }).notNull(),
  slug: varchar('slug', { length: 160 }).notNull().unique(),
  sku: varchar('sku', { length: 80 }).notNull().unique(),
  internalDescription: text('internal_description').notNull(),
  category: varchar('category', { length: 120 }).notNull(),
  productType: varchar('product_type', { length: 120 }).notNull(),
  productStatus: productStatusEnum('product_status')
    .notNull()
    .default('PENDING_REVIEW'),
  complianceStatus: complianceReviewStatusEnum('compliance_status')
    .notNull()
    .default('PENDING'),
  containsControlledSubstance: boolean('contains_controlled_substance')
    .notNull()
    .default(false),
  countryOfOrigin: varchar('country_of_origin', { length: 100 }),
  createdBy: uuid('created_by').references(() => adminUsers.id, {
    onDelete: 'set null',
  }),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const productCollections = pgTable(
  'product_collections',
  {
    productId: uuid('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'cascade' }),
    collectionId: uuid('collection_id')
      .notNull()
      .references(() => collections.id, { onDelete: 'cascade' }),
  },
  (table) => [primaryKey({ columns: [table.productId, table.collectionId] })]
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
