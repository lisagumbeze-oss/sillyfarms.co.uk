# Silly Farms UK — Project Status

## Completed Milestones

- **Prompt 01–03 Storefront, Database & Redesign:** Editorial botanical UK storefront (`/`, `/collections`, `/products/:slug`, `/about`, `/contact`, `/search`), `MockCommerceProvider`, `PREVIEW_MODE` enforcement, Drizzle PostgreSQL schema, 5-role RBAC administration centre, and strict compliance workflow.
- **Prompt 04 Vercel Deployment Integration:** Added `/api/index.ts` serverless Express entrypoint (no `app.listen()`), `vercel.json` static CDN + API/SEO/SPA routing + private cache headers, and CLI-guarded `server.ts`.
- **Prompt 04 Neon PostgreSQL Pooling & Migrations:** Integrated `@vercel/functions` `attachDatabasePool`, separate `DATABASE_URL` (pooled) and `DATABASE_MIGRATION_URL` (direct), bounded serverless pool defaults, and generated `server/db/migrations/0001_production_infrastructure_extensions.sql` (`contact_submissions`, `email_delivery_logs`, `rate_limit_buckets`).
- **Prompt 04 Resend Email & Webhooks:** Built `EmailService` + `ResendEmailProvider` + 8 Silly Farms UK HTML/text templates + blocked order blueprints + DB-persisted `POST /api/contact` with idempotency + signature-verified & replay-protected `POST /api/webhooks/resend`.
- **Prompt 04 Private Vercel Blob Storage:** Built `VercelBlobStorageAdapter` (`access: 'private'`), dev-only `LocalDevDocumentStorageAdapter` with strict production fail-closed guard, and authenticated `GET /api/admin/documents/:id/download` with `DOCUMENT_ACCESSED` audit logging.
- **Prompt 04 Persistent Rate Limiting:** Migrated admin login throttling and contact form throttling to `rate_limit_buckets` using hashed keys and atomic SQL upserts.

- **Prompt 05 Live Neon PostgreSQL Activation & Integration Verification:** Connected live Neon PostgreSQL 18.7 (`eu-west-2` London), applied `0000_initial_schema.sql` and `0001_production_infrastructure_extensions.sql`, verified all 17 tables / 25 indexes / 17 foreign keys / 8 unique / 125 check constraints, ran full integration tests against Neon (10/10 passing, 0 skipped) with clean teardown, and configured Vercel serverless execution region `"regions": ["lhr1"]` in `vercel.json`.

## Pending Operator Setup (External Dashboards & DNS)

- Configure `ADMIN_BOOTSTRAP_SECRET` or `ADMIN_BOOTSTRAP_*` server credentials and run `npm run db:bootstrap-admin` (or `/admin/login` one-time setup) to create the initial `SUPER_ADMIN` account (`bootstrapRequired: true`).
- Push repository to GitHub (`https://github.com/lisagumbeze-oss/sillyfarms.co.uk.git`), connect to Vercel, configure Preview/Production environment variables, and run the initial Vercel Preview deployment.
- Verify `sillyfarms.co.uk` in Resend (SPF, DKIM, DMARC), set `RESEND_API_KEY` and `RESEND_WEBHOOK_SECRET`, register `https://www.sillyfarms.co.uk/api/webhooks/resend`, and keep `EMAIL_NOTIFICATIONS_ENABLED=false` on Preview until verified.
- Provision a **Private** Vercel Blob store and set `BLOB_READ_WRITE_TOKEN`.

## Current Environment Constraints

- Neon PostgreSQL is live and migrated cleanly (`admin_users = 0`, ready for real `SUPER_ADMIN` bootstrap); `ADMIN_BOOTSTRAP_*`, `RESEND_API_KEY`, `RESEND_WEBHOOK_SECRET`, and `BLOB_READ_WRITE_TOKEN` are not set in this container.
- `vercel` CLI, GitHub push credentials, and headless browser automation binaries (Playwright/Chromium) are unavailable in this build container, so no live Vercel Preview URL or automated multi-viewport browser QA run has been executed yet.
- `PREVIEW_MODE` remains locked `true` and live checkout/purchasing remain disabled.
