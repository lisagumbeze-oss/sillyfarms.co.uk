import {
  boolean,
  index,
  numeric,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';
import { complianceReviewStatusEnum, products } from './products.ts';
import { adminUsers } from './users.ts';

export const recordVerificationStatusEnum = pgEnum('record_verification_status', [
  'UNVERIFIED',
  'PENDING',
  'VERIFIED',
  'REJECTED',
]);

export const allergenPresenceEnum = pgEnum('allergen_presence_status', [
  'CONTAINS',
  'MAY_CONTAIN',
  'FREE_FROM',
  'PENDING_ASSESSMENT',
]);

export const productIngredients = pgTable('product_ingredients', {
  id: uuid('id').defaultRandom().primaryKey(),
  productId: uuid('product_id')
    .notNull()
    .references(() => products.id, { onDelete: 'cascade' }),
  ingredientName: varchar('ingredient_name', { length: 160 }).notNull(),
  ingredientDescription: text('ingredient_description'),
  quantity: varchar('quantity', { length: 64 }),
  unit: varchar('unit', { length: 40 }),
  ingredientSource: varchar('ingredient_source', { length: 160 }),
  verificationStatus: recordVerificationStatusEnum('verification_status')
    .notNull()
    .default('PENDING'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const productAllergens = pgTable('product_allergens', {
  id: uuid('id').defaultRandom().primaryKey(),
  productId: uuid('product_id')
    .notNull()
    .references(() => products.id, { onDelete: 'cascade' }),
  allergenName: varchar('allergen_name', { length: 120 }).notNull(),
  allergenStatus: allergenPresenceEnum('allergen_status')
    .notNull()
    .default('PENDING_ASSESSMENT'),
  disclosureNotes: text('disclosure_notes'),
});

export const productNutrition = pgTable('product_nutrition', {
  id: uuid('id').defaultRandom().primaryKey(),
  productId: uuid('product_id')
    .notNull()
    .references(() => products.id, { onDelete: 'cascade' }),
  servingSize: varchar('serving_size', { length: 80 }).notNull(),
  energy: numeric('energy', { precision: 10, scale: 2 }),
  fat: numeric('fat', { precision: 10, scale: 2 }),
  saturates: numeric('saturates', { precision: 10, scale: 2 }),
  carbohydrate: numeric('carbohydrate', { precision: 10, scale: 2 }),
  sugars: numeric('sugars', { precision: 10, scale: 2 }),
  protein: numeric('protein', { precision: 10, scale: 2 }),
  salt: numeric('salt', { precision: 10, scale: 2 }),
  measurementUnit: varchar('measurement_unit', { length: 40 }).notNull().default('per 100g'),
  verificationStatus: recordVerificationStatusEnum('verification_status')
    .notNull()
    .default('PENDING'),
});

export const productComplianceReviews = pgTable(
  'product_compliance_reviews',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    productId: uuid('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'cascade' }),
    reviewerId: uuid('reviewer_id').references(() => adminUsers.id, {
      onDelete: 'set null',
    }),
    reviewStatus: complianceReviewStatusEnum('review_status')
      .notNull()
      .default('PENDING'),
    ingredientsVerified: boolean('ingredients_verified').notNull().default(false),
    supplierVerified: boolean('supplier_verified').notNull().default(false),
    documentationVerified: boolean('documentation_verified').notNull().default(false),
    allergenInformationVerified: boolean('allergen_information_verified')
      .notNull()
      .default(false),
    legalClassificationVerified: boolean('legal_classification_verified')
      .notNull()
      .default(false),
    regulatoryBasisReference: text('regulatory_basis_reference'),
    reviewNotes: text('review_notes'),
    decisionDate: timestamp('decision_date', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('product_compliance_reviews_product_status_idx').on(
      table.productId,
      table.reviewStatus,
      table.createdAt
    ),
  ]
);

export type ProductIngredientRow = typeof productIngredients.$inferSelect;
export type ProductAllergenRow = typeof productAllergens.$inferSelect;
export type ProductNutritionRow = typeof productNutrition.$inferSelect;
export type ProductComplianceReviewRow = typeof productComplianceReviews.$inferSelect;
