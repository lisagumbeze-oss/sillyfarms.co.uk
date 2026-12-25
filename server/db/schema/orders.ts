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

export const orderShipments = pgTable(
  'order_shipments',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    orderId: uuid('order_id')
      .notNull()
      .references(() => orders.id, { onDelete: 'cascade' }),
    carrier: varchar('carrier', { length: 80 }).notNull(),
    trackingNumber: varchar('tracking_number', { length: 140 }).notNull(),
    trackingUrl: varchar('tracking_url', { length: 500 }),
    shippedDate: varchar('shipped_date', { length: 40 }),
    estimatedDelivery: varchar('estimated_delivery', { length: 80 }),
    itemsJson: jsonb('items_json').$type<OrderItemSnapshot[]>().notNull().default([]),
    createdByAdminId: uuid('created_by_admin_id'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('order_shipments_order_idx').on(table.orderId, table.createdAt)]
);

export interface OrderUpdateAttachmentMeta {
  readonly name: string;
  readonly type: string;
  readonly size: number;
}

export const orderUpdates = pgTable(
  'order_updates',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    orderId: uuid('order_id')
      .notNull()
      .references(() => orders.id, { onDelete: 'cascade' }),
    adminUserId: uuid('admin_user_id').notNull(),
    adminEmail: varchar('admin_email', { length: 255 }).notNull(),
    type: varchar('type', { length: 32 }).notNull(),
    subtype: varchar('subtype', { length: 64 }).notNull(),
    structuredFields: jsonb('structured_fields').$type<Record<string, unknown>>().notNull().default({}),
    note: text('note'),
    subject: varchar('subject', { length: 200 }).notNull(),
    recipient: varchar('recipient', { length: 255 }).notNull(),
    locale: varchar('locale', { length: 16 }).notNull().default('en-GB'),
    attachments: jsonb('attachments').$type<OrderUpdateAttachmentMeta[]>().notNull().default([]),
    linkedStatusChange: varchar('linked_status_change', { length: 32 }),
    copyToAdmin: boolean('copy_to_admin').notNull().default(false),
    renderedHtmlHash: varchar('rendered_html_hash', { length: 64 }).notNull(),
    renderedHtml: text('rendered_html').notNull(),
    renderedText: text('rendered_text').notNull(),
    status: varchar('status', { length: 32 }).notNull().default('QUEUED'),
    resendEmailId: varchar('resend_email_id', { length: 160 }),
    idempotencyKey: varchar('idempotency_key', { length: 180 }).notNull(),
    attempts: integer('attempts').notNull().default(1),
    lastError: text('last_error'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('order_updates_order_created_idx').on(table.orderId, table.createdAt),
    index('order_updates_resend_id_idx').on(table.resendEmailId),
  ]
);

export type PaymentSettingsRow = typeof paymentSettings.$inferSelect;
export type OrderRow = typeof orders.$inferSelect;
export type OrderShipmentRow = typeof orderShipments.$inferSelect;
export type OrderUpdateRow = typeof orderUpdates.$inferSelect;
