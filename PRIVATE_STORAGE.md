# Silly Farms UK — Private Document Storage Guide (Vercel Blob)

## 1. Security Model

Compliance documentation (Certificates of Analysis, Ingredient Specifications, Allergen Declarations, Nutrition Reports, Supplier Verifications, Regulatory Documents) is strictly **private**:

- All blobs are written with `@vercel/blob` `{ access: 'private', addRandomSuffix: false }` under `private-documents/<uuid>.<ext>`.
- Private Blob references (`vercel-blob://private-documents/...`) are never exposed to storefront APIs, public pages, or unauthenticated users.
- Downloads require an authenticated `HttpOnly` administrator session with `documents:read` permission via:
  - `GET /api/admin/documents/:id/download`
- Every authenticated download streams directly through the server proxy with `Cache-Control: no-store, no-cache, must-revalidate, private`, `Content-Disposition: attachment`, `X-Content-Type-Options: nosniff`, and writes a `DOCUMENT_ACCESSED` entry to `audit_logs`.

## 2. Production Provisioning

1. In **Vercel Dashboard -> Storage -> Create Database -> Blob**, create a new **Private** Blob Store (do **not** select Public access) and attach it to the `sillyfarms` project.
2. Verify Vercel populates `BLOB_READ_WRITE_TOKEN` for **Production** and **Preview**.
3. Upload checks enforced before storage write (`server/services/storage/storageTypes.ts`):
   - MIME allowlist: `application/pdf`, `image/png`, `image/jpeg`
   - Size bounds: `1 byte` to `10 MB`
   - Binary magic-byte signature verification matching declared MIME type
   - SHA-256 integrity checksum + filename sanitization

## 3. Environment Behavior (Fail-Closed Production)

- **Production / Vercel (`NODE_ENV=production` or `VERCEL=1`):**
  - Requires `BLOB_READ_WRITE_TOKEN`.
  - If missing, `resolveDocumentStorageAdapter()` throws HTTP `503 STORAGE_NOT_CONFIGURED`. **Local filesystem fallback is strictly prohibited in production.**
- **Local Development (`NODE_ENV=development` and `VERCEL !== '1'`):**
  - Uses Vercel Private Blob if `BLOB_READ_WRITE_TOKEN` is explicitly supplied in `.env`.
  - Otherwise falls back to `server/.private_storage/` using `path.resolve` confinement (`mode 0o600`), never reachable over public web routes.
