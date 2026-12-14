import { jsonb, pgEnum, pgTable, timestamp, uuid, varchar } from 'drizzle-orm/pg-core';

export const emailDeliveryStatusEnum = pgEnum('email_delivery_status', [
  'QUEUED',
  'PROVIDER_ACCEPTED',
  'DELIVERED',
  'BOUNCED',
  'FAILED',
]);

export const emailDeliveryLogs = pgTable('email_delivery_logs', {
  id: uuid('id').defaultRandom().primaryKey(),
  provider: varchar('provider', { length: 40 }).notNull(),
  providerMessageId: varchar('provider_message_id', { length: 160 }),
  recipient: varchar('recipient', { length: 255 }).notNull(),
  templateName: varchar('template_name', { length: 80 }).notNull(),
  idempotencyKey: varchar('idempotency_key', { length: 160 }).notNull().unique(),
  deliveryStatus: emailDeliveryStatusEnum('delivery_status')
    .notNull()
    .default('QUEUED'),
  errorCode: varchar('error_code', { length: 120 }),
  processedWebhookIds: jsonb('processed_webhook_ids')
    .$type<string[]>()
    .default([])
    .notNull(),
  sentAt: timestamp('sent_at', { withTimezone: true }),
  deliveredAt: timestamp('delivered_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export type EmailDeliveryLogRow = typeof emailDeliveryLogs.$inferSelect;
export type NewEmailDeliveryLogRow = typeof emailDeliveryLogs.$inferInsert;
