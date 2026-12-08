import { pgEnum, pgTable, text, timestamp, uuid, varchar } from 'drizzle-orm/pg-core';

export const contactSubmissionStatusEnum = pgEnum('contact_submission_status', [
  'RECEIVED',
  'EMAIL_QUEUED',
  'EMAIL_ACCEPTED',
  'EMAIL_FAILED',
  'ARCHIVED',
]);

export const contactSubmissions = pgTable('contact_submissions', {
  id: uuid('id').defaultRandom().primaryKey(),
  name: varchar('name', { length: 120 }).notNull(),
  email: varchar('email', { length: 255 }).notNull(),
  subject: varchar('subject', { length: 160 }).notNull(),
  message: text('message').notNull(),
  submissionStatus: contactSubmissionStatusEnum('submission_status')
    .notNull()
    .default('RECEIVED'),
  idempotencyKey: varchar('idempotency_key', { length: 160 }).unique(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export type ContactSubmissionRow = typeof contactSubmissions.$inferSelect;
export type NewContactSubmissionRow = typeof contactSubmissions.$inferInsert;
