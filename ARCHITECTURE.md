# Silly Farms UK — Architecture

## 1. Deployment & Runtime Topology

- **Static Storefront (`dist/`):** Vite + React 19 + TypeScript + Tailwind CSS v4 served directly from Vercel CDN (`vercel.json` `outputDirectory: "dist"`).
- **Serverless API (`/api/index.ts`):** Vercel Node.js serverless function exporting `createApiApp()` from `server/index.ts` without calling `app.listen()`. Handles `/api/*`, `/sitemap.xml`, and `/robots.txt`.
- **Local Development (`server.ts`):** Runs Express + Vite middleware on port `3000` only when executed directly as a CLI entrypoint (`tsx server.ts`).

## 2. Database Layer (Neon PostgreSQL + Drizzle ORM)

- **Connection Management (`server/db/client.ts`):**
  - Uses pooled `DATABASE_URL` (`databasePoolSize` defaults to `3` on Vercel, `10` locally; SSL defaults to `require` on Vercel/production).
  - Attaches `pg.Pool` to `@vercel/functions` `attachDatabasePool(pool)` so serverless invocations release idle connections cleanly.
- **Direct Migrations (`server/db/migrate.ts` & `drizzle.config.ts`):**
  - Uses `DATABASE_MIGRATION_URL` (falling back to `DATABASE_URL`) with `max: 1` pool and deterministic shutdown.
  - Never executes migrations automatically during HTTP requests or `npm run build`.
- **Relational Schema (`server/db/schema/`, 17 tables across 2 migrations):**
  - Core & Catalogue: `admin_users`, `admin_sessions`, `suppliers`, `collections`, `product_collections`, `products`, `product_status_history`, `product_variants`, `product_ingredients`, `product_allergens`, `product_nutrition`, `product_documentation`, `product_compliance_reviews`, `audit_logs`.
  - Production Infrastructure: `contact_submissions`, `email_delivery_logs`, `rate_limit_buckets`.

## 3. Authentication, RBAC & Persistent Rate Limiting

- **No public admin registration:** Controlled one-time `SUPER_ADMIN` bootstrap only.
- **Sessions & CSRF:** Cryptographic 32-byte tokens stored SHA-256 hashed in `admin_sessions` with `HttpOnly` cookies (`SameSite=None; Secure; Partitioned` over HTTPS) + `X-CSRF-Token` validation and `Origin` checks.
- **Persistent Rate Limiting (`server/services/rateLimiter.ts`):**
  - Stores SHA-256 hashed scope+client keys in `rate_limit_buckets` with atomic PostgreSQL `INSERT ... ON CONFLICT DO UPDATE` upserts across serverless instances (falling back to memory only when `DATABASE_URL` is unset).
  - Applied to `POST /api/admin/auth/login` (5 failures / 15 min) and `POST /api/contact` (5 submissions / 15 min).
- **Cache Controls:** All `/api/admin/*` and `/api/webhooks/*` responses enforce `Cache-Control: no-store, no-cache, must-revalidate, private`.

## 4. Transactional Email & Webhooks (`server/services/email/`, `server/routes/webhooks.ts`)

- **Provider Abstraction:** `EmailService` delegates to `ResendEmailProvider` (official `resend` SDK with `idempotencyKey`) only when `EMAIL_NOTIFICATIONS_ENABLED === "true"` and `RESEND_API_KEY` is configured; otherwise returns `DISABLED` honestly via `DisabledMockEmailProvider`.
- **Templates:** 8 responsive UK templates (`contact_acknowledgement`, `contact_admin_notification`, `admin_login_security`, `password_reset`, `email_verification`, `supplier_documentation_notification`, `compliance_review_notification`, `system_admin_notification`) plus `FUTURE_ORDER_TEMPLATE_BLUEPRINTS` strictly blocked at runtime while `PREVIEW_MODE` is active.
- **Contact Enquiries (`POST /api/contact`):** Persists submissions to `contact_submissions` with `Idempotency-Key` deduplication and logs email outcomes to `email_delivery_logs`, never falsely reporting final delivery when Resend only accepts/queues.
- **Verified Webhooks (`POST /api/webhooks/resend`):** Mounted with `express.raw({ type: 'application/json' })` before `express.json()`, validates Svix HMAC headers via `resend.webhooks.verify()`, deduplicates `svix-id` in `processed_webhook_ids`, and updates `DELIVERED` / `BOUNCED` / `FAILED`.

## 5. Private Document Storage (`server/services/storage/`)

- **Production Storage (`VercelBlobStorageAdapter`):** Uses `@vercel/blob` `put`/`get` with `access: 'private'` and `BLOB_READ_WRITE_TOKEN`. Never generates or returns public Blob URLs.
- **Fail-Closed Production Guard:** If `isProduction || isVercel` and `BLOB_READ_WRITE_TOKEN` is missing, document operations return `503 STORAGE_NOT_CONFIGURED` and never fall back to local filesystem storage.
- **Authenticated Retrieval:** `GET /api/admin/documents/:id/download` requires an active session + `documents:read` permission, streams the private file with `Content-Disposition: attachment` and `Cache-Control: no-store, private`, and records `DOCUMENT_ACCESSED` in `audit_logs`.
