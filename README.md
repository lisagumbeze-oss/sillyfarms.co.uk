# Silly Farms UK

Production-structured UK botanical e-commerce storefront, PostgreSQL persistence layer, compliance governance administration centre, transactional email pipeline, and private document storage for **Silly Farms UK** (`https://www.sillyfarms.co.uk`).

## Overview

- **Brand:** Silly Farms UK
- **Target Market:** United Kingdom (`en-GB`)
- **Currency:** GBP (`£`)
- **Operating Mode:** `PREVIEW_MODE` (server-controlled; no live checkout, no payment gateway, no unverified products listed publicly)
- **Contact:** `info@sillyfarms.co.uk`

## Confirmed Production Infrastructure

- **Hosting:** Vercel (`dist/` Vite static output + `/api/index.ts` Node serverless entrypoint via `vercel.json`, configured for London `lhr1`)
- **Database:** Neon PostgreSQL (`@vercel/functions` `attachDatabasePool` + `pg` + Drizzle ORM; pooled `DATABASE_URL` + direct `DATABASE_MIGRATION_URL` / `DATABASE_URL_UNPOOLED`)
- **Transactional Email:** Resend (`resend` Node SDK, idempotent DB logging, verified `/api/webhooks/resend`)
- **Private Document Storage:** Vercel Private Blob (`@vercel/blob` with `access: 'private'`, strictly authenticated server proxy)

## Installation & Local Development

```bash
npm install
npm run dev
```

Local development runs Vite + Express on port `3000` (`tsx server.ts`). The public catalogue defaults to PostgreSQL (`CATALOGUE_PROVIDER=postgres` enforced in Preview/Production and whenever `CATALOGUE_PROVIDER` is unset). When PostgreSQL is unreachable or unconfigured, public catalogue routes fail loudly with HTTP `503 CATALOGUE_DATABASE_UNAVAILABLE` rather than falling back to mock products (`CATALOGUE_PROVIDER=mock` is strictly an explicit local development/testing option). Neon starts cleanly with 3 foundational department collections (`botanical-preparations`, `pantry-provisions`, `conservatory-vessels`) and `0` public products until real approved catalogue items are published via the admin workflow. Local document storage stays confined to `server/.private_storage/` (filesystem fallback is strictly disabled in Vercel/production).

## Database Setup & Migrations

1. Set server-only environment variables (`DATABASE_URL` pooled + `DATABASE_MIGRATION_URL` or `DATABASE_URL_UNPOOLED` direct).
2. Apply version-controlled SQL migrations:
   ```bash
   npm run db:migrate
   ```
3. Bootstrap the first `SUPER_ADMIN`:
   ```bash
   npm run db:bootstrap-admin
   ```

## Scripts

- `npm run dev` — Local development server (Vite middleware + Express on port `3000`)
- `npm run lint` — TypeScript check (`tsc --noEmit`)
- `npm run build` — Production Vite client build into `dist/`
- `npm test` — Security, compliance, email, webhook, storage, and DB integration test suites
- `npm run db:generate` — Generate Drizzle SQL migrations from `server/db/schema/*`
- `npm run db:migrate` — Run explicit versioned migrations via `DATABASE_MIGRATION_URL`
- `npm run db:bootstrap-admin` — Create initial `SUPER_ADMIN` user

## Infrastructure & Governance Runbooks

- [`ARCHITECTURE.md`](./ARCHITECTURE.md) — Application modules, 21-table PostgreSQL schema, RBAC, email, storage, catalogue import, and security architecture
- [`PROJECT_STATUS.md`](./PROJECT_STATUS.md) — Current implementation milestones, known limitations, and operator readiness checklist
- [`CATALOGUE_IMPORT_GUIDE.md`](./CATALOGUE_IMPORT_GUIDE.md) — Reference source audit, field mapping, duplicate/variant reconciliation, rights governance, and draft quarantine import workflow
- [`CATALOGUE_RECONCILIATION_REPORT.md`](./CATALOGUE_RECONCILIATION_REPORT.md) — Public audit summary of `https://sillyfarms.co` (28 source products / 37 variants) and UK compliance gaps
- [`VERCEL_DEPLOYMENT.md`](./VERCEL_DEPLOYMENT.md) — Vercel build/serverless routing, custom domain DNS (`www.sillyfarms.co.uk`), and caching headers
- [`NEON_SETUP.md`](./NEON_SETUP.md) — Neon branching, pooled vs direct URLs, SSL, and migration workflow
- [`RESEND_SETUP.md`](./RESEND_SETUP.md) — Domain SPF/DKIM/DMARC DNS records, email activation, and webhook setup
- [`PRIVATE_STORAGE.md`](./PRIVATE_STORAGE.md) — Vercel Private Blob configuration, authenticated download proxy, and security guarantees
