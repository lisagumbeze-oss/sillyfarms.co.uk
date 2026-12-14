# Silly Farms UK — Reference Catalogue Audit & Reconciliation Report

**Reference Source Audited:** `https://sillyfarms.co`  
**Audit Method:** Publicly accessible `/robots.txt`, `/sitemap.xml` (plus child sitemaps), `/products.json?limit=250`, and `/pages/coas` only. No authentication bypass, no private API access, and strict `robots.txt` compliance (`Allow: /products/`).  
**Audit Date (UTC):** `2026-12-08T14:01:29Z`

---

## 1. Executive Summary

A live, read-only public source audit of `https://sillyfarms.co` discovered **28 public product listings** spanning **37 variants** across **4 public collections**:
- **Chocolate Bars** (`collections/silly-bars`): 11 products
- **Gummies** (`collections/gummies`): 9 products
- **Tabs** (`collections/silly-tabs`): 5 products
- **Clothing** (`collections/clothing`): 3 apparel products (12 size variants)

**Zero (0) source products were automatically approved or published into the live UK storefront.** Every edible/mushroom-labelled item triggered mandatory UK legal classification holds or controlled-substance screening flags, and all 28 records exhibit major UK compliance, supplier, SKU, GBP pricing, nutritional, and content-rights gaps that must be resolved before public sale.

---

## 2. Source Coverage vs. Verified Data Gaps

| Data Dimension | Observed Across 28 Source Records | Governance & Reconciliation Impact |
| :--- | :--- | :--- |
| **Product SKUs** | `0 / 37` variants have a populated SKU (`""` or `null`) | Marked `MISSING`; UK SKUs must be assigned and reconciled manually |
| **Currency & Pricing** | Displayed in `USD` (`$19.99`, `$29.99`, `$34.99`, `$60.00`) | Retained as `sourceCurrency = 'USD'` in audit payload; excluded from automatic GBP retail pricing |
| **Supplier Identity** | Generic vendor label `"Silly Farms"` only (`0 / 28` UK legal entities) | Marked `MISSING`; UK legal entity, address, company/food registration & contacts required in `suppliers` |
| **Ingredient Disclosures** | Present as unstructured text in `25 / 28` descriptions (`0 / 3` clothing) | Often cites proprietary `"7 grams mushroom extract blend"` / `"microdose formula"` without exact UK active compound breakdown |
| **Allergen Disclosures** | Partial text in `20 / 28` (mostly chocolate/milk/pistachio bars; missing on gummies/tabs) | Full UK Food Information Regulations allergen matrix mandatory (`CONTAINS` / `MAY_CONTAIN` / `FREE_FROM`) |
| **Nutritional Tables** | `0 / 28` contain UK per-100g nutritional tables | Full UK nutrition declaration missing for all 25 food/confectionery/supplement items |
| **External COA References** | `23` external PDF links found on `/pages/coas` (covering older bars + 1 tab) | External links are recorded purely as `DOCUMENTATION_REF` source pointers; **never** treated as verified UK compliance documents without independent lab verification in Private Vercel Blob |
| **Images & Copy Rights** | External `cdn.shopify.com` images & marketing HTML on `28 / 28` items | Locked under `PERMISSION_REQUIRED`; never hotlinked or copied to public DTOs |
| **UK Legal Screening** | `25 / 28` products describe mushroom/microdose/shroom extracts; `3 / 28` apparel (`available: false`) | All 25 ingestible items quarantined for mandatory human UK legal classification and controlled-substance hard-blocking (`Misuse of Drugs Act 1971` / `Psychoactive Substances Act 2016` / `UK Novel Foods`) |

---

## 3. Quarantine & Next Operational Gates

1. **Controlled / Restricted Substances:** Any product identified with psilocybin, psilocin, muscimol, ibotenic acid, or other controlled/unlawful compounds is permanently hard-blocked (`BLOCKED`).
2. **Uncertain Botanical / Extract Formulations:** Remaining edible items lacking documented composition and UK Novel Food / FSA legality cannot be imported into live sale and stay quarantined unless independent laboratory evidence establishes `VERIFIED_LAWFUL` UK status.
3. **Apparel Items (`Clothing`):** Even lawful merchandise (`silly-stars`, `silly-smoke`, `silly-shirt`) remains unpublished (`PREVIEW_ONLY`) until UK supplier identity, UK GBP minor-unit pricing, SKUs, and independent content rights/original photography are verified.
