CREATE TABLE IF NOT EXISTS "order_shipments" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "order_id" uuid NOT NULL REFERENCES "orders"("id") ON DELETE CASCADE,
  "carrier" varchar(80) NOT NULL,
  "tracking_number" varchar(140) NOT NULL,
  "tracking_url" varchar(500),
  "shipped_date" varchar(40),
  "estimated_delivery" varchar(80),
  "items_json" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "created_by_admin_id" uuid,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS "order_shipments_order_idx" ON "order_shipments" ("order_id", "created_at");

CREATE TABLE IF NOT EXISTS "order_updates" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "order_id" uuid NOT NULL REFERENCES "orders"("id") ON DELETE CASCADE,
  "admin_user_id" uuid NOT NULL,
  "admin_email" varchar(255) NOT NULL,
  "type" varchar(32) NOT NULL,
  "subtype" varchar(64) NOT NULL,
  "structured_fields" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "note" text,
  "subject" varchar(200) NOT NULL,
  "recipient" varchar(255) NOT NULL,
  "locale" varchar(16) DEFAULT 'en-GB' NOT NULL,
  "attachments" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "linked_status_change" varchar(32),
  "copy_to_admin" boolean DEFAULT false NOT NULL,
  "rendered_html_hash" varchar(64) NOT NULL,
  "rendered_html" text NOT NULL,
  "rendered_text" text NOT NULL,
  "status" varchar(32) DEFAULT 'QUEUED' NOT NULL,
  "resend_email_id" varchar(160),
  "idempotency_key" varchar(180) NOT NULL,
  "attempts" integer DEFAULT 1 NOT NULL,
  "last_error" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS "order_updates_order_created_idx" ON "order_updates" ("order_id", "created_at");
CREATE INDEX IF NOT EXISTS "order_updates_resend_id_idx" ON "order_updates" ("resend_email_id");
