CREATE TABLE IF NOT EXISTS "price_adjustments" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "adjustment_batch_id" varchar(80) NOT NULL,
  "product_id" uuid NOT NULL REFERENCES "products"("id") ON DELETE cascade,
  "variant_id" uuid NOT NULL REFERENCES "product_variants"("id") ON DELETE cascade,
  "currency" varchar(3) DEFAULT 'GBP' NOT NULL,
  "original_price_minor_units" integer NOT NULL,
  "target_percent" varchar(16) NOT NULL,
  "new_price_minor_units" integer NOT NULL,
  "effective_percent" varchar(16) NOT NULL,
  "mode" varchar(24) DEFAULT 'permanent' NOT NULL,
  "seed_id" varchar(80) NOT NULL,
  "applied_at" timestamp with time zone DEFAULT now() NOT NULL,
  "rolled_back_at" timestamp with time zone
);

CREATE INDEX IF NOT EXISTS "price_adjustments_batch_idx" ON "price_adjustments" USING btree ("adjustment_batch_id");
CREATE INDEX IF NOT EXISTS "price_adjustments_variant_idx" ON "price_adjustments" USING btree ("variant_id", "rolled_back_at");
