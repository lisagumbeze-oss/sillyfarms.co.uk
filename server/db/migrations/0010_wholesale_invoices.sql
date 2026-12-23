CREATE TABLE IF NOT EXISTS "wholesale_invoices" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "invoice_number" varchar(40) NOT NULL UNIQUE,
  "resume_token" varchar(80) NOT NULL UNIQUE,
  "status" varchar(24) DEFAULT 'GENERATED' NOT NULL,
  "buyer_name" varchar(160),
  "buyer_company" varchar(160),
  "buyer_email" varchar(255),
  "buyer_phone" varchar(40),
  "buyer_address" text,
  "buyer_po_number" varchar(80),
  "buyer_notes" text,
  "copy_to_store" boolean DEFAULT false NOT NULL,
  "currency" varchar(3) DEFAULT 'GBP' NOT NULL,
  "retail_subtotal_minor_units" integer NOT NULL,
  "wholesale_savings_minor_units" integer NOT NULL,
  "wholesale_subtotal_minor_units" integer NOT NULL,
  "shipping_minor_units" integer DEFAULT 0 NOT NULL,
  "grand_total_minor_units" integer NOT NULL,
  "items_json" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "expires_at" timestamp with time zone NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS "wholesale_invoices_created_idx" ON "wholesale_invoices" USING btree ("created_at");
CREATE INDEX IF NOT EXISTS "wholesale_invoices_status_idx" ON "wholesale_invoices" USING btree ("status");
