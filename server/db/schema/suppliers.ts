import { pgEnum, pgTable, text, timestamp, uuid, varchar } from 'drizzle-orm/pg-core';

export const supplierVerificationStatusEnum = pgEnum('supplier_verification_status', [
  'UNVERIFIED',
  'PENDING',
  'VERIFIED',
  'REJECTED',
  'SUSPENDED',
]);

export const suppliers = pgTable('suppliers', {
  id: uuid('id').defaultRandom().primaryKey(),
  legalName: varchar('legal_name', { length: 200 }).notNull(),
  tradingName: varchar('trading_name', { length: 200 }),
  registrationNumber: varchar('registration_number', { length: 100 }),
  country: varchar('country', { length: 100 }).notNull(),
  address: text('address').notNull(),
  contactName: varchar('contact_name', { length: 160 }).notNull(),
  contactEmail: varchar('contact_email', { length: 255 }).notNull(),
  verificationStatus: supplierVerificationStatusEnum('verification_status')
    .notNull()
    .default('UNVERIFIED'),
  internalNotes: text('internal_notes'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export type SupplierRow = typeof suppliers.$inferSelect;
export type NewSupplierRow = typeof suppliers.$inferInsert;
