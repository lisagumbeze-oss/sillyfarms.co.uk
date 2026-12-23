import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';

export interface WholesaleInvoiceLineSnapshot {
  readonly productId: string;
  readonly productSlug: string;
  readonly productName: string;
  readonly category: string;
  readonly variantId: string;
  readonly variantTitle: string;
  readonly size: string | null;
  readonly packaging: string | null;
  readonly sku: string;
  readonly availabilityStatus: string;
  readonly quantity: number;
  readonly retailUnitPriceMinorUnits: number;
  readonly wholesaleUnitPriceMinorUnits: number;
  readonly tierLabel: string;
  readonly discountPercent: number;
  readonly lineSavingsMinorUnits: number;
  readonly lineTotalMinorUnits: number;
}

export const wholesaleInvoices = pgTable(
  'wholesale_invoices',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    invoiceNumber: varchar('invoice_number', { length: 40 }).notNull().unique(),
    resumeToken: varchar('resume_token', { length: 80 }).notNull().unique(),
    status: varchar('status', { length: 24 }).notNull().default('GENERATED'),
    buyerName: varchar('buyer_name', { length: 160 }),
    buyerCompany: varchar('buyer_company', { length: 160 }),
    buyerEmail: varchar('buyer_email', { length: 255 }),
    buyerPhone: varchar('buyer_phone', { length: 40 }),
    buyerAddress: text('buyer_address'),
    buyerPoNumber: varchar('buyer_po_number', { length: 80 }),
    buyerNotes: text('buyer_notes'),
    copyToStore: boolean('copy_to_store').notNull().default(false),
    currency: varchar('currency', { length: 3 }).notNull().default('GBP'),
    retailSubtotalMinorUnits: integer('retail_subtotal_minor_units').notNull(),
    wholesaleSavingsMinorUnits: integer('wholesale_savings_minor_units').notNull(),
    wholesaleSubtotalMinorUnits: integer('wholesale_subtotal_minor_units').notNull(),
    shippingMinorUnits: integer('shipping_minor_units').notNull().default(0),
    grandTotalMinorUnits: integer('grand_total_minor_units').notNull(),
    itemsJson: jsonb('items_json').$type<WholesaleInvoiceLineSnapshot[]>().notNull().default([]),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('wholesale_invoices_created_idx').on(table.createdAt),
    index('wholesale_invoices_status_idx').on(table.status),
  ]
);

export type WholesaleInvoiceRow = typeof wholesaleInvoices.$inferSelect;
