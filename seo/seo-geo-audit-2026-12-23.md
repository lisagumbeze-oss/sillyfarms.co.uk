# SEO + GEO Audit & Roadmap — Silly Farms UK (`sillyfarms.co.uk`)
**Date:** 2026-12-23 · **Market:** United Kingdom (`en-GB`, `GBP £`) · **Stack:** React 19 + Vite 8 + Express / Vercel Serverless + Neon PostgreSQL

## 1. Audit Scores & Findings
| Area | Score | Status & Key Findings |
|---|---|---|
| **Crawling & Indexing** | 8/10 | Fixed: `robots.txt` explicitly allows `Googlebot`, `Bingbot`, `OAI-SearchBot`, `ChatGPT-User`, `PerplexityBot`, `Perplexity-User`, `Claude-SearchBot`, `Claude-User`; disallows `/admin/`, `/api/`, `/checkout`. `sitemap.xml` includes `<lastmod>`, `<priority>`, `/deals`, `/wholesale`, `/how-to-pay-with-crypto`, `/pages/coas`, policies, collections, and products; removed `/search`. |
| **Rendering & CWV** | 7/10 | **Critical Note:** Storefront is a Vite CSR SPA (`vercel.json` routes HTML to `/index.html`). Added `og:image`, `twitter:image`, hero `fetchpriority="high"` preload, lazy-loaded routes, and compositor-only animations. **Recommended next upgrade:** Add edge/SSR HTML prerendering for `/products/*` and `/collections/*` so non-JS AI bots receive full body HTML without executing JS. |
| **On-Page & Schema** | 9/10 | Unique titles, descriptions, self-referencing canonicals, `robots` meta support, `Organization` + `WebSite` + `BreadcrumbList` + `Product`/`Offer` + `FAQPage` JSON-LD across Home, Product, Wholesale, Deals, and Crypto Guide. |
| **GEO & E-E-A-T** | 8/10 | Published COAs (`/pages/coas`), UK shipping/refund/privacy policies, Quick Answer blocks on `/deals`, `/llms.txt` index, and `info@sillyfarms.co.uk` entity consistency. |

## 2. AI Citation Baseline Protocol (20 UK Prompts — Run Monthly)
Track brand mention (Y/N), citation URL, accuracy, and top cited competitors across **Google AI Overviews, ChatGPT Search, Perplexity, Gemini, Claude, and Copilot**:
1. `Silly Farms UK reviews`
2. `Silly Farms mushroom chocolate UK`
3. `where to buy Silly Farms chocolate bars UK`
4. `Silly Farms Dubai Chocolate bar ingredients`
5. `Silly Farms lab reports COA`
6. `Silly Farms gummies UK flavors`
7. `Silly Tabs mushroom tablets UK`
8. `how to pay with crypto on Silly Farms UK`
9. `Silly Farms UK shipping cost and delivery times`
10. `Silly Farms UK wholesale bulk orders`
11. `best mushroom chocolate bars UK lab tested`
12. `nootropic mushroom gummies UK`
13. `Lion's Mane mushroom chocolate bar UK`
14. `Silly Farms Milk Chocolate bar price UK`
15. `Silly Farms Buttercup chocolate bar`
16. `Silly Farms Matcha Heaven chocolate`
17. `Silly Farms Skittleburst gummies`
18. `does Silly Farms ship to Europe`
19. `Silly Farms UK refund policy`
20. `Silly Farms UK minimum order`

## 3. 30 / 60 / 90-Day Roadmap
- **Days 1–30 (Foundation & Indexing):** Submit `https://sillyfarms.co.uk/sitemap.xml` in Google Search Console and Bing Webmaster Tools; verify Resend SPF/DKIM/DMARC; run first 20-prompt AI citation baseline.
- **Days 31–60 (SSR Prerendering & Content Clusters):** Add lightweight SSR/prerender middleware for `/products/*`, `/collections/*`, `/deals`, `/wholesale`, and `/pages/coas`; publish UK educational guides targeting high-volume queries from [seo-baseline-2026-12-23.json](file:///d:/PROJECTS/Home/sillyfarms.co.uk/seo/seo-baseline-2026-12-23.json) (`magic mushroom chocolates`, `magic mushroom chocolate bar`, `mushroom gummies side effects`).
- **Days 61–90 (Authority & Measurement):** Build GA4 AI-referral channel group (`chatgpt.com`, `perplexity.ai`, `gemini.google.com`, `copilot.microsoft.com`, `claude.ai`); collect verified customer reviews; refresh seasonal promo calendar for Spring Equinox.
