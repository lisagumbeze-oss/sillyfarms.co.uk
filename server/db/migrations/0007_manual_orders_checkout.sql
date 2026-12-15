CREATE TABLE IF NOT EXISTS "payment_settings" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "setting_key" varchar(40) DEFAULT 'default' NOT NULL UNIQUE,
  "bank_transfer_enabled" boolean DEFAULT true NOT NULL,
  "bank_min_order_minor_units" integer DEFAULT 10000 NOT NULL,
  "bank_account_name" varchar(160) DEFAULT 'Silly Farms UK Ltd' NOT NULL,
  "bank_sort_code" varchar(32) DEFAULT '' NOT NULL,
  "bank_account_number" varchar(40) DEFAULT '' NOT NULL,
  "bank_iban" varchar(64) DEFAULT '' NOT NULL,
  "bank_instructions" text DEFAULT 'Please quote your Order Number as the payment reference. Orders dispatch once funds clear.' NOT NULL,
  "crypto_enabled" boolean DEFAULT true NOT NULL,
  "crypto_discount_percent" integer DEFAULT 5 NOT NULL,
  "crypto_btc_address" varchar(180) DEFAULT '' NOT NULL,
  "crypto_eth_address" varchar(180) DEFAULT '' NOT NULL,
  "crypto_usdt_address" varchar(180) DEFAULT '' NOT NULL,
  "crypto_usdc_address" varchar(180) DEFAULT '' NOT NULL,
  "crypto_instructions" text DEFAULT 'Send the exact GBP equivalent in your selected cryptocurrency and submit your transaction hash below.' NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "orders" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "order_number" varchar(32) NOT NULL UNIQUE,
  "idempotency_key" varchar(120) UNIQUE,
  "status" varchar(32) DEFAULT 'AWAITING_PAYMENT' NOT NULL,
  "payment_method" varchar(32) NOT NULL,
  "crypto_currency" varchar(16),
  "payment_reference" varchar(180),
  "customer_name" varchar(160) NOT NULL,
  "customer_email" varchar(255) NOT NULL,
  "customer_phone" varchar(40),
  "shipping_address_line1" varchar(255) NOT NULL,
  "shipping_address_line2" varchar(255),
  "shipping_city" varchar(120) NOT NULL,
  "shipping_postcode" varchar(32) NOT NULL,
  "shipping_country" varchar(64) DEFAULT 'United Kingdom' NOT NULL,
  "order_notes" text,
  "subtotal_minor_units" integer NOT NULL,
  "bundle_discount_minor_units" integer DEFAULT 0 NOT NULL,
  "crypto_discount_minor_units" integer DEFAULT 0 NOT NULL,
  "shipping_minor_units" integer DEFAULT 0 NOT NULL,
  "total_minor_units" integer NOT NULL,
  "currency" varchar(3) DEFAULT 'GBP' NOT NULL,
  "items_json" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS "orders_status_created_idx" ON "orders" USING btree ("status", "created_at");
CREATE INDEX IF NOT EXISTS "orders_customer_email_idx" ON "orders" USING btree ("customer_email");
