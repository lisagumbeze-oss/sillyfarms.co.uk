# Silly Farms UK — Catalogue Import & Governance Guide

This guide documents the operational workflow for auditing reference catalogues, staging product imports, enforcing UK legal classification and intellectual property rights, and safely creating quarantined draft product records.

## 1. Core Principles

- **Zero Automatic Publication:** Imported products are strictly staged in `catalogue_import_items` and, once confirmed, enter `products` exclusively as `product_status = 'PENDING_REVIEW'`, `compliance_status = 'PENDING'`, and `publication_status = 'PREVIEW_ONLY'` (or `BLOCKED` if restricted). No import operation can set `APPROVED` or `PUBLISHED`.
- **Source Provenance Preservation:** Every discovered record retains its source URL, retrieval timestamp, source currency, raw source price in minor units, and field-level evidence status (`VERIFIED_SOURCE`, `MISSING`, `INFERRED`, `CONFLICTING`). Inferred values are never promoted to verified facts.
- **No Unauthorised Copy or Hotlinking:** External marketing descriptions and Shopify CDN image URLs are never copied into `public_description` or `public_images_json`. Assets default to `PERMISSION_REQUIRED` / `UNKNOWN` and require documented `OWNED`/`LICENSED` rights or original UK replacement photography/copy.
- **No Auto-Converted USD Pricing:** Reference pricing in USD is preserved solely for audit reference. Authoritative UK retail pricing must be entered deliberately in integer minor units (pence, `GBP`) and reviewed.

## 2. Admin Workspace Routes

| Route | Purpose |
| :--- | :--- |
| `/admin/catalogue/import` | Live dashboard (10 metrics), reference source discovery launcher (`robots.txt`-compliant), and CSV/JSON batch upload |
| `/admin/catalogue/import/batches` | Batch preflight gate inspection, idempotent/resumable draft import execution, and CSV/JSON reconciliation reports |
| `/admin/catalogue/import/review` | Item queue comparison, UK GBP minor-unit pricing review, content-rights review, and mandatory UK legal classification |
| `/admin/catalogue/import/duplicates` | Duplicate group inspection (`EXACT_MATCH`, `POTENTIAL_MATCH`, `VARIANT_CONFLICT`, `DIFFERENT_PACKAGING`, etc.) and variant reconciliation |
| `/admin/catalogue/import/mapping` | Configurable batch-level category mapping templates and per-item manual field mapping |
| `/admin/catalogue/import/history` | Immutable audit trail of all staging, mapping, pricing, rights, legal, and import events |

## 3. RBAC Separation

- **Support (`products:read`):** Read-only inspection and CSV/JSON report export.
- **Catalogue Manager / Admin (`products:write`):** Source discovery, CSV/JSON upload, mapping, duplicate resolution, pricing proposals, content rights updates, and confirmed draft execution. Cannot override UK legal classification.
- **Compliance Reviewer / Super Admin (`compliance:review`):** Authority to record human UK legal classification decisions (`VERIFIED_LAWFUL`, `REQUIRES_LEGAL_REVIEW`, `CONTROLLED_SUBSTANCE`, `PROHIBITED`, `BLOCKED`), enforced alongside automated controlled-substance hard-blocking.
