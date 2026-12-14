import { integer, pgTable, text, timestamp, uuid, varchar } from 'drizzle-orm/pg-core';
import { adminUsers } from './users.ts';

export const publicMediaAssets = pgTable('public_media_assets', {
  id: uuid('id').defaultRandom().primaryKey(),
  filename: varchar('filename', { length: 200 }).notNull(),
  mimeType: varchar('mime_type', { length: 80 }).notNull(),
  byteSize: integer('byte_size').notNull(),
  sha256Checksum: varchar('sha256_checksum', { length: 64 }).notNull(),
  storageProvider: varchar('storage_provider', { length: 32 }).notNull(),
  publicUrl: text('public_url').notNull(),
  dataBase64: text('data_base64'),
  altText: varchar('alt_text', { length: 255 }),
  uploadedBy: uuid('uploaded_by').references(() => adminUsers.id, {
    onDelete: 'set null',
  }),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export type PublicMediaAssetRow = typeof publicMediaAssets.$inferSelect;
