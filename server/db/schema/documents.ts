import { index, pgEnum, pgTable, text, timestamp, uuid, varchar, integer } from 'drizzle-orm/pg-core';
import { products } from './products.ts';
import { suppliers } from './suppliers.ts';
import { adminUsers } from './users.ts';

export const documentTypeEnum = pgEnum('document_type', [
  'CERTIFICATE_OF_ANALYSIS',
  'INGREDIENT_SPECIFICATION',
  'ALLERGEN_DECLARATION',
  'NUTRITION_REPORT',
  'SUPPLIER_VERIFICATION',
  'REGULATORY_DOCUMENT',
  'OTHER',
]);

export const documentStatusEnum = pgEnum('document_status', [
  'PENDING_VERIFICATION',
  'VERIFIED',
  'REJECTED',
  'EXPIRED',
]);

export const productDocumentation = pgTable(
  'product_documentation',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    productId: uuid('product_id').references(() => products.id, {
      onDelete: 'cascade',
    }),
    supplierId: uuid('supplier_id').references(() => suppliers.id, {
      onDelete: 'set null',
    }),
    documentType: documentTypeEnum('document_type').notNull(),
    documentReference: varchar('document_reference', { length: 160 }).notNull(),
    issuingOrganisation: varchar('issuing_organisation', { length: 200 }).notNull(),
    issueDate: timestamp('issue_date', { withTimezone: true }),
    expiryDate: timestamp('expiry_date', { withTimezone: true }),
    documentStatus: documentStatusEnum('document_status')
      .notNull()
      .default('PENDING_VERIFICATION'),
    privateStorageReference: text('private_storage_reference').notNull(),
    originalFilename: varchar('original_filename', { length: 255 }).notNull(),
    mimeType: varchar('mime_type', { length: 120 }).notNull(),
    byteSize: integer('byte_size').notNull(),
    sha256Checksum: varchar('sha256_checksum', { length: 64 }).notNull(),
    uploadedBy: uuid('uploaded_by').references(() => adminUsers.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('product_documentation_product_status_idx').on(
      table.productId,
      table.documentStatus
    ),
  ]
);

export type ProductDocumentationRow = typeof productDocumentation.$inferSelect;
export type NewProductDocumentationRow = typeof productDocumentation.$inferInsert;
