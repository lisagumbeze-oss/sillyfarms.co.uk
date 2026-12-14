import { index, integer, pgEnum, pgTable, timestamp, uuid, varchar } from 'drizzle-orm/pg-core';
import { products } from './products.ts';

export const variantAvailabilityStatusEnum = pgEnum('variant_availability_status', [
  'IN_STOCK',
  'LOW_STOCK',
  'OUT_OF_STOCK',
  'PRE_ORDER',
  'PREVIEW_UNAVAILABLE',
]);

export const variantStatusEnum = pgEnum('variant_status', [
  'ACTIVE',
  'ARCHIVED',
]);

export const productVariants = pgTable(
  'product_variants',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    productId: uuid('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'cascade' }),
    variantName: varchar('variant_name', { length: 160 }).notNull(),
    sku: varchar('sku', { length: 80 }).unique(),
    size: varchar('size', { length: 80 }),
    packaging: varchar('packaging', { length: 120 }),
    priceMinorUnits: integer('price_minor_units').notNull().default(0),
    currency: varchar('currency', { length: 3 }).notNull().default('GBP'),
    inventoryQuantity: integer('inventory_quantity').notNull().default(0),
    availabilityStatus: variantAvailabilityStatusEnum('availability_status')
      .notNull()
      .default('PREVIEW_UNAVAILABLE'),
    variantStatus: variantStatusEnum('variant_status')
      .notNull()
      .default('ACTIVE'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('product_variants_product_price_idx').on(
      table.productId,
      table.priceMinorUnits,
      table.availabilityStatus
    ),
  ]
);

export type ProductVariantRow = typeof productVariants.$inferSelect;
export type NewProductVariantRow = typeof productVariants.$inferInsert;
