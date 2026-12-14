CREATE TYPE "public"."contact_submission_status" AS ENUM('RECEIVED', 'EMAIL_QUEUED', 'EMAIL_ACCEPTED', 'EMAIL_FAILED', 'ARCHIVED');--> statement-breakpoint
CREATE TYPE "public"."email_delivery_status" AS ENUM('QUEUED', 'PROVIDER_ACCEPTED', 'DELIVERED', 'BOUNCED', 'FAILED');--> statement-breakpoint
CREATE TABLE "contact_submissions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" varchar(120) NOT NULL,
	"email" varchar(255) NOT NULL,
	"subject" varchar(160) NOT NULL,
	"message" text NOT NULL,
	"submission_status" "contact_submission_status" DEFAULT 'RECEIVED' NOT NULL,
	"idempotency_key" varchar(160),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "contact_submissions_idempotency_key_unique" UNIQUE("idempotency_key")
);
--> statement-breakpoint
CREATE TABLE "email_delivery_logs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"provider" varchar(40) NOT NULL,
	"provider_message_id" varchar(160),
	"recipient" varchar(255) NOT NULL,
	"template_name" varchar(80) NOT NULL,
	"idempotency_key" varchar(160) NOT NULL,
	"delivery_status" "email_delivery_status" DEFAULT 'QUEUED' NOT NULL,
	"error_code" varchar(120),
	"processed_webhook_ids" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"sent_at" timestamp with time zone,
	"delivered_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "email_delivery_logs_idempotency_key_unique" UNIQUE("idempotency_key")
);
--> statement-breakpoint
CREATE TABLE "rate_limit_buckets" (
	"bucket_key_hash" varchar(64) PRIMARY KEY NOT NULL,
	"scope" varchar(64) NOT NULL,
	"attempt_count" integer DEFAULT 0 NOT NULL,
	"window_started_at" timestamp with time zone NOT NULL,
	"locked_until" timestamp with time zone,
	"expires_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
