# Silly Farms UK — Neon PostgreSQL Setup Guide

## 1. Provisioning Neon

1. Create a Neon project in the closest UK/EU region (`eu-west-2` London or `eu-central-1` Frankfurt).
2. Create dedicated branches:
   - `main` -> **Production** (`www.sillyfarms.co.uk`)
   - `preview` / per-PR branches -> **Vercel Preview Deployments**

## 2. Pooled vs Direct Connection Strings

Neon provides two distinct connection endpoints:

- **`DATABASE_URL` (Pooled, `-pooler` hostname):**
  - Used by the Express runtime and Vercel serverless functions (`server/db/client.ts`).
  - Uses PgBouncer transaction pooling via `pg.Pool` + `@vercel/functions` `attachDatabasePool(pool)`.
  - Recommended Vercel settings: `DATABASE_POOL_SIZE=3`, `DATABASE_SSL=require`.
- **`DATABASE_MIGRATION_URL` (Direct, non-pooler hostname; also accepts Neon `DATABASE_URL_UNPOOLED` or `POSTGRES_URL_NON_POOLING`):**
  - Used exclusively by `drizzle.config.ts` and `npm run db:migrate` (`server/db/migrate.ts`).
  - Always uses `ssl` and `max: 1` pool so DDL and advisory migration locks run outside PgBouncer transaction pooling.

## 3. Running Version-Controlled Migrations

Migrations are never triggered automatically during HTTP requests or `vite build`. Run explicitly from your workstation or CI pipeline:

```bash
# 1. Verify schema diff when developing new tables (optional)
npm run db:generate

# 2. Apply migrations to target branch (uses DATABASE_MIGRATION_URL or DATABASE_URL_UNPOOLED)
DATABASE_MIGRATION_URL="postgres://..." npm run db:migrate
```

Current migrations (applied and verified on Neon `eu-west-2`, PostgreSQL 18.7):
- `server/db/migrations/0000_initial_schema.sql` — 14 core admin, catalogue, supplier, compliance, document, and audit tables
- `server/db/migrations/0001_production_infrastructure_extensions.sql` — `contact_submissions`, `email_delivery_logs`, `rate_limit_buckets` (17 application tables total)

## 4. Initial Super Administrator Bootstrap

After applying migrations on a fresh database:

```bash
DATABASE_URL="postgres://..." \
ADMIN_BOOTSTRAP_NAME="Primary Admin" \
ADMIN_BOOTSTRAP_EMAIL="info@sillyfarms.co.uk" \
ADMIN_BOOTSTRAP_PASSWORD="..." \
npm run db:bootstrap-admin
```

Alternatively, temporarily configure `ADMIN_BOOTSTRAP_SECRET` (12+ chars) in Vercel and complete setup at `/admin/login`, then remove `ADMIN_BOOTSTRAP_SECRET` afterwards.

## 5. Backups & Point-in-Time Recovery

- Enable Neon point-in-time restore retention (7+ days recommended for Production).
- Prior to destructive or major schema migrations, create a named Neon snapshot/branch so rollback is instantaneous.
