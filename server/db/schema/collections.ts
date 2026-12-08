import { boolean, integer, pgTable, text, timestamp, uuid, varchar } from 'drizzle-orm/pg-core';

export const collections = pgTable('collections', {
  id: uuid('id').defaultRandom().primaryKey(),
  slug: varchar('slug', { length: 120 }).notNull().unique(),
  title: varchar('title', { length: 160 }).notNull(),
  subtitle: varchar('subtitle', { length: 160 }),
  description: text('description').notNull(),
  imageUrl: text('image_url'),
  imageAlt: varchar('image_alt', { length: 255 }),
  sortOrder: integer('sort_order').notNull().default(0),
  isPlaceholder: boolean('is_placeholder').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export type CollectionRow = typeof collections.$inferSelect;
