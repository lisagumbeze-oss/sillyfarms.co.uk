CREATE TYPE "public"."catalogue_import_batch_status" AS ENUM('DISCOVERED', 'STAGED', 'IN_REVIEW', 'READY_TO_IMPORT', 'IMPORTED', 'PARTIALLY_IMPORTED', 'FAILED', 'CANCELLED');--> statement-breakpoint
CREATE TYPE "public"."catalogue_import_item_status" AS ENUM('STAGED', 'READY_FOR_IMPORT', 'IMPORTED_AS_DRAFT', 'SKIPPED', 'REJECTED', 'BLOCKED');--> statement-breakpoint
CREATE TYPE "public"."catalogue_import_method" AS ENUM('SOURCE_AUDIT', 'CSV_UPLOAD', 'JSON_UPLOAD', 'MANUAL_ENTRY');--> statement-breakpoint
CREATE TYPE "public"."content_asset_type" AS ENUM('IMAGE', 'DESCRIPTION', 'DOCUMENTATION_REF', 'BRAND_ASSET', 'PACKAGING_ARTWORK');--> statement-breakpoint
CREATE TYPE "public"."content_rights_status" AS ENUM('UNKNOWN', 'OWNED', 'LICENSED', 'PERMISSION_REQUIRED', 'NOT_AUTHORISED', 'REJECTED');--> statement-breakpoint
CREATE TYPE "public"."import_data_quality_status" AS ENUM('INCOMPLETE', 'NEEDS_MAPPING', 'MISSING_SUPPLIER', 'MISSING_DOCUMENTATION', 'READY_FOR_DRAFT', 'COMPLETE');--> statement-breakpoint
CREATE TYPE "public"."import_match_status" AS ENUM('UNMATCHED', 'EXACT_MATCH', 'POTENTIAL_MATCH', 'SIMILAR_PRODUCT', 'VARIANT_CONFLICT', 'DIFFERENT_PACKAGING', 'CONFLICTING_RECORDS', 'MERGED', 'NEW_PRODUCT');--> statement-breakpoint
CREATE TYPE "public"."price_review_status" AS ENUM('PENDING_REVIEW', 'PROPOSED', 'APPROVED', 'REJECTED');--> statement-breakpoint
CREATE TYPE "public"."uk_legal_classification_status" AS ENUM('UNKNOWN', 'REQUIRES_LEGAL_REVIEW', 'VERIFIED_LAWFUL', 'CONTROLLED_SUBSTANCE', 'PROHIBITED', 'BLOCKED');--> statement-breakpoint
CREATE TYPE "public"."variant_reconciliation_status" AS ENUM('UNRECONCILED', 'MATCHED_EXISTING', 'CREATE_NEW_VARIANT', 'VARIANT_CONFLICT', 'PACKAGING_DIFFERENCE', 'EXCLUDED');--> statement-breakpoint
CREATE TABLE "catalogue_import_batches" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"batch_name" varchar(200) NOT NULL,
	"source_website" varchar(255) NOT NULL,
	"source_reference" text NOT NULL,
	"import_method" "catalogue_import_method" NOT NULL,
	"imported_by" uuid,
	"idempotency_key" varchar(160),
	"total_source_records" integer DEFAULT 0 NOT NULL,
	"processed_records" integer DEFAULT 0 NOT NULL,
	"accepted_records" integer DEFAULT 0 NOT NULL,
	"rejected_records" integer DEFAULT 0 NOT NULL,
	"duplicate_records" integer DEFAULT 0 NOT NULL,
	"blocked_records" integer DEFAULT 0 NOT NULL,
	"batch_status" "catalogue_import_batch_status" DEFAULT 'STAGED' NOT NULL,
	"mapping_config_json" jsonb DEFAULT '{"sourceFieldToInternalField":{"title":"name","handle":"slug","product_type":"category","variants":"variants","sku":"sku","price":"sourcePriceMinorUnits","currency":"sourceCurrency","images":"sourceImageUrls"},"defaultCategoryMap":{"Chocolate Bars":"Pantry","Gummies":"Pantry","Tabs":"Botanical Tonics","Clothing":"Apparel & Vessels"},"preserveOriginalPayload":true}'::jsonb NOT NULL,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"completed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "catalogue_import_batches_idempotency_key_unique" UNIQUE("idempotency_key")
);
--> statement-breakpoint
CREATE TABLE "catalogue_import_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"batch_id" uuid NOT NULL,
	"source_record_key" varchar(255) NOT NULL,
	"source_url" text,
	"source_product_name" varchar(240) NOT NULL,
	"source_category" varchar(160),
	"source_subcategory" varchar(160),
	"source_sku" varchar(120),
	"source_supplier_name" varchar(200),
	"source_retrieved_at" timestamp with time zone DEFAULT now() NOT NULL,
	"source_payload" jsonb NOT NULL,
	"source_currency" varchar(10),
	"source_price_minor_units" integer,
	"proposed_uk_price_minor_units" integer,
	"uk_price_currency" varchar(3) DEFAULT 'GBP' NOT NULL,
	"pricing_approval_status" "price_review_status" DEFAULT 'PENDING_REVIEW' NOT NULL,
	"pricing_reviewed_by" uuid,
	"pricing_reviewed_at" timestamp with time zone,
	"pricing_review_notes" text,
	"mapped_product_id" uuid,
	"mapped_fields_json" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"duplicate_group_key" varchar(160),
	"match_status" "import_match_status" DEFAULT 'UNMATCHED' NOT NULL,
	"duplicate_resolution_decision" varchar(64) DEFAULT 'PENDING' NOT NULL,
	"data_quality_status" "import_data_quality_status" DEFAULT 'INCOMPLETE' NOT NULL,
	"content_rights_status" "content_rights_status" DEFAULT 'UNKNOWN' NOT NULL,
	"legal_classification_status" "uk_legal_classification_status" DEFAULT 'UNKNOWN' NOT NULL,
	"legal_classification_basis" text,
	"legal_reviewed_by" uuid,
	"legal_reviewed_at" timestamp with time zone,
	"legal_review_notes" text,
	"import_status" "catalogue_import_item_status" DEFAULT 'STAGED' NOT NULL,
	"validation_errors" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "catalogue_import_variants" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"import_item_id" uuid NOT NULL,
	"source_variant_name" varchar(200) NOT NULL,
	"source_sku" varchar(120),
	"source_pack_size" varchar(120),
	"source_price_minor_units" integer,
	"source_currency" varchar(10),
	"proposed_uk_price_minor_units" integer,
	"mapped_variant_id" uuid,
	"reconciliation_status" "variant_reconciliation_status" DEFAULT 'UNRECONCILED' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "product_content_rights" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"product_id" uuid,
	"import_item_id" uuid,
	"asset_type" "content_asset_type" NOT NULL,
	"source_reference" text NOT NULL,
	"ownership_status" "content_rights_status" DEFAULT 'UNKNOWN' NOT NULL,
	"permission_reference" varchar(255),
	"permission_notes" text,
	"replacement_required" boolean DEFAULT true NOT NULL,
	"verified_by" uuid,
	"verified_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "catalogue_import_batches" ADD CONSTRAINT "catalogue_import_batches_imported_by_admin_users_id_fk" FOREIGN KEY ("imported_by") REFERENCES "public"."admin_users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "catalogue_import_items" ADD CONSTRAINT "catalogue_import_items_batch_id_catalogue_import_batches_id_fk" FOREIGN KEY ("batch_id") REFERENCES "public"."catalogue_import_batches"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "catalogue_import_items" ADD CONSTRAINT "catalogue_import_items_pricing_reviewed_by_admin_users_id_fk" FOREIGN KEY ("pricing_reviewed_by") REFERENCES "public"."admin_users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "catalogue_import_items" ADD CONSTRAINT "catalogue_import_items_mapped_product_id_products_id_fk" FOREIGN KEY ("mapped_product_id") REFERENCES "public"."products"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "catalogue_import_items" ADD CONSTRAINT "catalogue_import_items_legal_reviewed_by_admin_users_id_fk" FOREIGN KEY ("legal_reviewed_by") REFERENCES "public"."admin_users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "catalogue_import_variants" ADD CONSTRAINT "catalogue_import_variants_import_item_id_catalogue_import_items_id_fk" FOREIGN KEY ("import_item_id") REFERENCES "public"."catalogue_import_items"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "catalogue_import_variants" ADD CONSTRAINT "catalogue_import_variants_mapped_variant_id_product_variants_id_fk" FOREIGN KEY ("mapped_variant_id") REFERENCES "public"."product_variants"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product_content_rights" ADD CONSTRAINT "product_content_rights_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product_content_rights" ADD CONSTRAINT "product_content_rights_import_item_id_catalogue_import_items_id_fk" FOREIGN KEY ("import_item_id") REFERENCES "public"."catalogue_import_items"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product_content_rights" ADD CONSTRAINT "product_content_rights_verified_by_admin_users_id_fk" FOREIGN KEY ("verified_by") REFERENCES "public"."admin_users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "catalogue_import_batches_status_idx" ON "catalogue_import_batches" USING btree ("batch_status","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "catalogue_import_items_batch_key_uidx" ON "catalogue_import_items" USING btree ("batch_id","source_record_key");--> statement-breakpoint
CREATE INDEX "catalogue_import_items_batch_status_idx" ON "catalogue_import_items" USING btree ("batch_id","import_status","legal_classification_status");--> statement-breakpoint
CREATE INDEX "catalogue_import_items_dup_group_idx" ON "catalogue_import_items" USING btree ("duplicate_group_key");--> statement-breakpoint
CREATE INDEX "catalogue_import_variants_item_idx" ON "catalogue_import_variants" USING btree ("import_item_id");--> statement-breakpoint
CREATE INDEX "product_content_rights_product_idx" ON "product_content_rights" USING btree ("product_id");--> statement-breakpoint
CREATE INDEX "product_content_rights_import_item_idx" ON "product_content_rights" USING btree ("import_item_id");