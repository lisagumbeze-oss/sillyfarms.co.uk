CREATE TYPE "public"."publication_status" AS ENUM('DRAFT', 'PREVIEW_ONLY', 'PUBLISHED', 'ARCHIVED');--> statement-breakpoint
ALTER TABLE "products" ADD COLUMN "public_summary" varchar(320);--> statement-breakpoint
ALTER TABLE "products" ADD COLUMN "public_description" text;--> statement-breakpoint
ALTER TABLE "products" ADD COLUMN "public_images_json" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "products" ADD COLUMN "publication_status" "publication_status" DEFAULT 'PREVIEW_ONLY' NOT NULL;--> statement-breakpoint
CREATE INDEX "product_collections_collection_idx" ON "product_collections" USING btree ("collection_id","product_id");--> statement-breakpoint
CREATE INDEX "products_public_catalogue_idx" ON "products" USING btree ("publication_status","product_status","compliance_status","contains_controlled_substance");--> statement-breakpoint
CREATE INDEX "products_category_idx" ON "products" USING btree ("category");--> statement-breakpoint
CREATE INDEX "products_updated_at_idx" ON "products" USING btree ("updated_at");--> statement-breakpoint
CREATE INDEX "product_variants_product_price_idx" ON "product_variants" USING btree ("product_id","price_minor_units","availability_status");--> statement-breakpoint
CREATE INDEX "product_documentation_product_status_idx" ON "product_documentation" USING btree ("product_id","document_status");--> statement-breakpoint
CREATE INDEX "product_compliance_reviews_product_status_idx" ON "product_compliance_reviews" USING btree ("product_id","review_status","created_at");--> statement-breakpoint
INSERT INTO "collections" ("slug", "title", "subtitle", "description", "image_url", "image_alt", "sort_order", "is_placeholder")
VALUES
  (
    'botanical-preparations',
    'Botanical Preparations',
    'Department 01',
    'British botanical preparations published strictly upon full supplier verification, UK labelling review, and compliance approval.',
    '/src/assets/images/collection_botanical_vessels_1796660940343.jpg',
    'Frosted amber glass jars and matte sage ceramic vessels on a limestone surface',
    1,
    false
  ),
  (
    'pantry-provisions',
    'Pantry & Culinary Provisions',
    'Department 02',
    'Small-batch pantry staples and dry provisions prepared with full UK allergen declarations, nutritional tables, and verified supplier records.',
    '/src/assets/images/collection_pantry_ceramic_1796660941131.jpg',
    'Matte terracotta and cream stoneware jars with a wooden scoop on limestone',
    2,
    false
  ),
  (
    'conservatory-vessels',
    'Conservatory & Storage Vessels',
    'Department 03',
    'Refillable apothecary glass, stoneware storage vessels, and everyday kitchen tools with food-contact material declarations.',
    '/src/assets/images/brand_conservatory_craft_1796660941356.jpg',
    'Sunlit glasshouse benches with botanical bundles and earthenware pots',
    3,
    false
  )
ON CONFLICT ("slug") DO NOTHING;