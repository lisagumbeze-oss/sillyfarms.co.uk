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
- **Relational Schema (`server/db/schema/`, 21 tables across 5 migrations):**
  - Core & Catalogue (`0000`, `0002`, `0004`): `admin_users`, `admin_sessions`, `suppliers`, `collections`, `product_collections`, `products`, `product_status_history`, `product_variants`, `product_ingredients`, `product_allergens`, `product_nutrition`, `product_documentation`, `product_compliance_reviews`, `audit_logs` (with nullable unassigned `sku` columns in `0004`).
  - Production Infrastructure (`0001`): `contact_submissions`, `email_delivery_logs`, `rate_limit_buckets`.
  - Catalogue Import & Reconciliation (`0003`): `catalogue_import_batches`, `catalogue_import_items`, `catalogue_import_variants`, `product_content_rights`.

## 3. Authentication, RBAC & Persistent Rate Limiting

- **No public admin registration:** Controlled one-time `SUPER_ADMIN` bootstrap only.
- **Sessions & CSRF:** Cryptographic 32-byte tokens stored SHA-256 hashed in `admin_sessions` with `HttpOnly` cookies (`SameSite=None; Secure; Partitioned` over HTTPS) + `X-CSRF-Token` validation and `Origin` checks.
- **Persistent Rate Limiting (`server/services/rateLimiter.ts`):**
  - Stores SHA-256 hashed scope+client keys in `rate_limit_buckets` with atomic PostgreSQL `INSERT ... ON CONFLICT DO UPDATE` upserts across serverless instances (falling back to memory only when `DATABASE_URL` is unset).
  - Applied to `POST /api/admin/auth/login` (5 failures / 15 min) and `POST /api/contact` (5 submissions / 15 min).
- **Cache Controls:** All `/api/admin/*`, `/api/webhooks/*`, `/api/catalogue/checkout-preview`, and public error (`404`/`503`) responses enforce `Cache-Control: no-store, no-cache, must-revalidate, private`. Approved public `200` catalogue responses use `Cache-Control: public, max-age=15, stale-while-revalidate=30`.

## 4. Transactional Email & Webhooks (`server/services/email/`, `server/routes/webhooks.ts`)

- **Provider Abstraction:** `EmailService` delegates to `ResendEmailProvider` (official `resend` SDK with `idempotencyKey`) only when `EMAIL_NOTIFICATIONS_ENABLED === "true"` and `RESEND_API_KEY` is configured; otherwise returns `DISABLED` honestly via `DisabledMockEmailProvider`.
- **Templates:** 8 responsive UK templates (`contact_acknowledgement`, `contact_admin_notification`, `admin_login_security`, `password_reset`, `email_verification`, `supplier_documentation_notification`, `compliance_review_notification`, `system_admin_notification`) plus `FUTURE_ORDER_TEMPLATE_BLUEPRINTS` strictly blocked at runtime while `PREVIEW_MODE` is active.
- **Contact Enquiries (`POST /api/contact`):** Persists submissions to `contact_submissions` with `Idempotency-Key` deduplication and logs email outcomes to `email_delivery_logs`, never falsely reporting final delivery when Resend only accepts/queues.
- **Verified Webhooks (`POST /api/webhooks/resend`):** Mounted with `express.raw({ type: 'application/json' })` before `express.json()`, validates Svix HMAC headers via `resend.webhooks.verify()`, deduplicates `svix-id` in `processed_webhook_ids`, and updates `DELIVERED` / `BOUNCED` / `FAILED`.

## 5. Private Document Storage (`server/services/storage/`)

- **Production Storage (`VercelBlobStorageAdapter`):** Uses `@vercel/blob` `put`/`get` with `access: 'private'` and `BLOB_READ_WRITE_TOKEN`. Never generates or returns public Blob URLs.
- **Fail-Closed Production Guard:** If `isProduction || isVercel` and `BLOB_READ_WRITE_TOKEN` is missing, document operations return `503 STORAGE_NOT_CONFIGURED` and never fall back to local filesystem storage.
- **Authenticated Retrieval:** `GET /api/admin/documents/:id/download` requires an active session + `documents:read` permission, streams the private file with `Content-Disposition: attachment` and `Cache-Control: no-store, private`, and records `DOCUMENT_ACCESSED` in `audit_logs`.

## 6. PostgreSQL-Backed Public Catalogue Engine (`server/services/catalogue/`, `server/db/repositories/publicCatalogueRepository.ts`)

- **Provider Governance (`CATALOGUE_PROVIDER`):** Strictly resolves to `'postgres'` in Vercel Preview/Production and when unset (`'mock'` allowed only explicitly in non-hosted local dev/testing). PostgreSQL failures raise `503 CATALOGUE_DATABASE_UNAVAILABLE` with zero silent mock fallback.
- **Compliance vs Publication Separation (`publication_status`):** Compliance status (`APPROVED`) is distinct from storefront release (`DRAFT | PREVIEW_ONLY | PUBLISHED | ARCHIVED`). Editing or rejecting an approved product automatically resets `publication_status` back to `PREVIEW_ONLY`.
- **Dual-Layer Eligibility Gate (`evaluatePublicCatalogueEligibility` + SQL):** Public `/api/catalogue/*` queries and `/sitemap.xml` return products ONLY when `product_status = 'APPROVED'`, `compliance_status = 'APPROVED'`, `publication_status = 'PUBLISHED'`, `contains_controlled_substance = false`, latest compliance review is `APPROVED` with all 5 verification booleans `true`, linked supplier is `VERIFIED`, at least one non-expired `VERIFIED` document exists, `public_description` is non-empty, and at least one variant has `price_minor_units > 0`.
- **Public DTO Boundary (`catalogueMapper.ts`):** Strips `internalDescription`, `createdBy`, supplier contacts/addresses/registrations/internal notes, document private storage refs/filenames/checksums, reviewer IDs, and raw review notes. Variant pricing uses integer minor units (`priceMinorUnits`) formatted via `formatMinorGBP`. Frontend consumes public HTTP routes through `PostgresCommerceProvider`.

## 7. Reference Catalogue Import & Reconciliation Engine (`server/services/catalogueImport/`, `server/routes/catalogueImport.ts`)

- **Quarantined Staging Architecture:** Source audits (`robots.txt`-compliant HTTPS allowlist only, no SSRF or auth bypass) and RFC-4180 CSV / JSON uploads stage into `catalogue_import_batches`, `catalogue_import_items`, `catalogue_import_variants`, and `product_content_rights`.
- **Zero Auto-Approval / Zero Auto-Publish / Zero Hotlinking:** Draft execution inside PostgreSQL transactions only creates/updates `products` as `PENDING_REVIEW` / `PENDING` / `PREVIEW_ONLY` (or `BLOCKED` on controlled/prohibited flags). External copy and `cdn.shopify.com` URLs remain isolated under `product_content_rights` (`PERMISSION_REQUIRED`), never entering `public_description` or `public_images_json`.
- **Independent UK Minor-Unit Pricing:** Foreign `USD` prices stay isolated in `source_currency`/`source_price_minor_units`; UK `GBP` minor units (`proposed_uk_price_minor_units`) require deliberate human review.
- **RBAC Legal Separation:** `/api/admin/catalogue-import/items/:id/legal-review` requires `compliance:review` (`COMPLIANCE_REVIEWER` or `SUPER_ADMIN`); automated screening enforces a permanent hard-block on controlled/prohibited substances (`Misuse of Drugs Act 1971`, `Psychoactive Substances Act 2016`).
- **Idempotency, Resumption & Reports:** `idempotency_key` deduplicates batch staging; confirmed execution supports selective/resumable draft imports (`PARTIALLY_IMPORTED` -> `IMPORTED`) and downloadable JSON / formula-sanitized CSV reconciliation reports.
