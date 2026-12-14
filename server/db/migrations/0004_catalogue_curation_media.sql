CREATE TYPE "public"."variant_status" AS ENUM('ACTIVE', 'ARCHIVED');--> statement-breakpoint
CREATE TABLE "public_media_assets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"filename" varchar(200) NOT NULL,
	"mime_type" varchar(80) NOT NULL,
	"byte_size" integer NOT NULL,
	"sha256_checksum" varchar(64) NOT NULL,
	"storage_provider" varchar(32) NOT NULL,
	"public_url" text NOT NULL,
	"data_base64" text,
	"alt_text" varchar(255),
	"uploaded_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
DROP INDEX "product_collections_collection_idx";--> statement-breakpoint
ALTER TABLE "products" ALTER COLUMN "sku" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "product_variants" ALTER COLUMN "sku" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "catalogue_import_batches" ALTER COLUMN "mapping_config_json" SET DEFAULT '{"sourceFieldToInternalField":{"title":"name","handle":"slug","product_type":"category","variants":"variants","sku":"sku","price":"sourcePriceMinorUnits","currency":"sourceCurrency","images":"sourceImageUrls"},"defaultCategoryMap":{"Chocolate Bars":"Pantry & Culinary Provisions","Gummies":"Pantry & Culinary Provisions","Tabs":"Botanical Preparations","Clothing":"Clothing"},"preserveOriginalPayload":true}'::jsonb;--> statement-breakpoint
ALTER TABLE "product_collections" ADD COLUMN "sort_order" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "product_variants" ADD COLUMN "variant_status" "variant_status" DEFAULT 'ACTIVE' NOT NULL;--> statement-breakpoint
ALTER TABLE "public_media_assets" ADD CONSTRAINT "public_media_assets_uploaded_by_admin_users_id_fk" FOREIGN KEY ("uploaded_by") REFERENCES "public"."admin_users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "product_collections_collection_idx" ON "product_collections" USING btree ("collection_id","sort_order","product_id");