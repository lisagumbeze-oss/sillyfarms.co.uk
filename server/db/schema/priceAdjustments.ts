import { index, integer, pgTable, timestamp, uuid, varchar } from 'drizzle-orm/pg-core';
import { products } from './products.ts';
import { productVariants } from './variants.ts';

export const priceAdjustments = pgTable(
  'price_adjustments',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    adjustmentBatchId: varchar('adjustment_batch_id', { length: 80 }).notNull(),
    productId: uuid('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'cascade' }),
    variantId: uuid('variant_id')
      .notNull()
      .references(() => productVariants.id, { onDelete: 'cascade' }),
    currency: varchar('currency', { length: 3 }).notNull().default('GBP'),
    originalPriceMinorUnits: integer('original_price_minor_units').notNull(),
    targetPercent: varchar('target_percent', { length: 16 }).notNull(),
    newPriceMinorUnits: integer('new_price_minor_units').notNull(),
    effectivePercent: varchar('effective_percent', { length: 16 }).notNull(),
    mode: varchar('mode', { length: 24 }).notNull().default('permanent'),
    seedId: varchar('seed_id', { length: 80 }).notNull(),
    appliedAt: timestamp('applied_at', { withTimezone: true }).defaultNow().notNull(),
    rolledBackAt: timestamp('rolled_back_at', { withTimezone: true }),
  },
  (table) => [
    index('price_adjustments_batch_idx').on(table.adjustmentBatchId),
    index('price_adjustments_variant_idx').on(table.variantId, table.rolledBackAt),
  ]
);

export type PriceAdjustmentRow = typeof priceAdjustments.$inferSelect;
