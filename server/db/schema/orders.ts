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

export interface OrderItemSnapshot {
  readonly productId: string;
  readonly productSlug: string;
  readonly productName: string;
  readonly collectionSlug: string;
  readonly variantId: string;
  readonly variantTitle: string;
  readonly sku: string;
  readonly unitPriceMinorUnits: number;
  readonly quantity: number;
  readonly lineTotalMinorUnits: number;
  readonly imageUrl: string;
}

export const paymentSettings = pgTable('payment_settings', {
  id: uuid('id').defaultRandom().primaryKey(),
  settingKey: varchar('setting_key', { length: 40 }).notNull().unique().default('default'),
  bankTransferEnabled: boolean('bank_transfer_enabled').notNull().default(true),
  bankMinOrderMinorUnits: integer('bank_min_order_minor_units').notNull().default(10000),
  bankAccountName: varchar('bank_account_name', { length: 160 })
    .notNull()
    .default('Silly Farms UK Ltd'),
  bankSortCode: varchar('bank_sort_code', { length: 32 }).notNull().default(''),
  bankAccountNumber: varchar('bank_account_number', { length: 40 }).notNull().default(''),
  bankIban: varchar('bank_iban', { length: 64 }).notNull().default(''),
  bankInstructions: text('bank_instructions')
    .notNull()
    .default(
      'Please quote your Order Number as the payment reference. Orders dispatch once funds clear.'
    ),
  cryptoEnabled: boolean('crypto_enabled').notNull().default(true),
  cryptoDiscountPercent: integer('crypto_discount_percent').notNull().default(5),
  cryptoBtcAddress: varchar('crypto_btc_address', { length: 180 }).notNull().default(''),
  cryptoEthAddress: varchar('crypto_eth_address', { length: 180 }).notNull().default(''),
  cryptoUsdtAddress: varchar('crypto_usdt_address', { length: 180 }).notNull().default(''),
  cryptoUsdcAddress: varchar('crypto_usdc_address', { length: 180 }).notNull().default(''),
  cryptoInstructions: text('crypto_instructions')
    .notNull()
    .default(
      'Send the exact GBP equivalent in your selected cryptocurrency and submit your transaction hash below.'
    ),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const orders = pgTable(
  'orders',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    orderNumber: varchar('order_number', { length: 32 }).notNull().unique(),
    idempotencyKey: varchar('idempotency_key', { length: 120 }).unique(),
    status: varchar('status', { length: 32 }).notNull().default('AWAITING_PAYMENT'),
    paymentMethod: varchar('payment_method', { length: 32 }).notNull(),
    cryptoCurrency: varchar('crypto_currency', { length: 16 }),
    paymentReference: varchar('payment_reference', { length: 180 }),
    customerName: varchar('customer_name', { length: 160 }).notNull(),
    customerEmail: varchar('customer_email', { length: 255 }).notNull(),
    customerPhone: varchar('customer_phone', { length: 40 }),
    shippingAddressLine1: varchar('shipping_address_line1', { length: 255 }).notNull(),
    shippingAddressLine2: varchar('shipping_address_line2', { length: 255 }),
    shippingCity: varchar('shipping_city', { length: 120 }).notNull(),
    shippingPostcode: varchar('shipping_postcode', { length: 32 }).notNull(),
    shippingCountry: varchar('shipping_country', { length: 64 })
      .notNull()
      .default('United Kingdom'),
    orderNotes: text('order_notes'),
    subtotalMinorUnits: integer('subtotal_minor_units').notNull(),
    bundleDiscountMinorUnits: integer('bundle_discount_minor_units').notNull().default(0),
    cryptoDiscountMinorUnits: integer('crypto_discount_minor_units').notNull().default(0),
    shippingMinorUnits: integer('shipping_minor_units').notNull().default(0),
    totalMinorUnits: integer('total_minor_units').notNull(),
    currency: varchar('currency', { length: 3 }).notNull().default('GBP'),
    socialProofOptOut: boolean('social_proof_opt_out').notNull().default(false),
    itemsJson: jsonb('items_json').$type<OrderItemSnapshot[]>().notNull().default([]),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('orders_status_created_idx').on(table.status, table.createdAt),
    index('orders_customer_email_idx').on(table.customerEmail),
  ]
);

export type PaymentSettingsRow = typeof paymentSettings.$inferSelect;
export type OrderRow = typeof orders.$inferSelect;
