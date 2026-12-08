# Silly Farms UK — Vercel Deployment Guide

## 1. Architecture Overview

- **Framework Preset:** `Vite` (`buildCommand: "npm run build"`, `outputDirectory: "dist"`)
- **Serverless Entrypoint:** `/api/index.ts` exports the Express application created by `createApiApp()` without invoking `app.listen()`.
- **Execution Region:** Configured in `vercel.json` as `"regions": ["lhr1"]` (London, UK — co-located with Neon `eu-west-2`; requires a Vercel plan supporting custom function regions, otherwise Vercel defaults to project region settings).
- **Routing (`vercel.json`):**
  - `/api/(.*)` -> `/api/index`
  - `/sitemap.xml` -> `/api/index`
  - `/robots.txt` -> `/api/index`
  - Public SPA routes -> `/index.html` (after static files in `dist/`)

## 2. Vercel Project Setup Steps

1. Push the repository to GitHub (`https://github.com/lisagumbeze-oss/sillyfarms.co.uk.git`), import into Vercel, and verify the **Vite** preset and **Project Root** `./`.
2. Confirm Node.js runtime is **22.x** (or **20.x**) in **Project Settings -> General**.
3. Set environment variables separately for **Preview** (development Neon branch) and **Production** (never prefix secrets with `VITE_`):
   - `NODE_ENV=production`
   - `APP_URL=https://www.sillyfarms.co.uk` (use branch preview URL if overridden for staging)
   - `PREVIEW_MODE=true`
   - `ALLOW_LIVE_COMMERCE=false`
   - `DATABASE_URL` (Neon pooled URL)
   - `DATABASE_MIGRATION_URL` (Neon direct URL — or run migrations only from CI/operator workstation so runtime serverless functions never hold direct DDL creds)
   - `DATABASE_POOL_SIZE=3`
   - `DATABASE_SSL=require`
   - `ADMIN_BOOTSTRAP_SECRET` (remove or rotate after initial `SUPER_ADMIN` creation)
   - `RESEND_API_KEY`
   - `RESEND_WEBHOOK_SECRET`
   - `EMAIL_FROM="Silly Farms UK <info@sillyfarms.co.uk>"`
   - `EMAIL_REPLY_TO=info@sillyfarms.co.uk`
   - `EMAIL_NOTIFICATIONS_ENABLED=false` (set to `true` only after Resend DNS & webhook verification)
   - `BLOB_READ_WRITE_TOKEN` (from a **Private** Vercel Blob store)

## 3. Custom Domain & DNS (`sillyfarms.co.uk`)

1. In **Vercel Project -> Settings -> Domains**, add:
   - `www.sillyfarms.co.uk` (Primary production domain)
   - `sillyfarms.co.uk` (Configured as HTTP 308 Permanent Redirect -> `https://www.sillyfarms.co.uk`)
2. Configure DNS records at your domain registrar as instructed by Vercel:
   - `www` CNAME -> Vercel target (`cname.vercel-dns.com` or project-specific CNAME)
   - Apex `@` A record -> Vercel apex IP (`76.76.21.21` or project-specific IP shown in Vercel dashboard)
3. Verify automatic TLS certificate issuance for both apex and `www`.

## 4. Caching & Security Headers

- Static Vite bundles (`/assets/*`) are cached immutably (`max-age=31536000, immutable`).
- Admin endpoints (`/api/admin/*`), webhook endpoints (`/api/webhooks/*`), and admin routes (`/admin/*`) send `Cache-Control: no-store, no-cache, must-revalidate, private` plus `X-Robots-Tag: noindex, nofollow`.

## 5. Build & Rollback Notes

- Vercel builds only the Vite client (`npm run build`) and packages `/api/index.ts`; migrations are **never** executed automatically during builds.
- Run `npm run db:migrate` manually against the Neon database **before** promoting a deployment that expects schema changes.
- Verify `/api/health` returns `200 OK` (`databaseConnected: true`) after deployment. Use **Vercel -> Deployments -> Instant Rollback** if an issue is detected.
