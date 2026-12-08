import { useCallback, useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { Button } from '../../components/ui/Button.tsx';
import { EmptyState } from '../../components/ui/EmptyState.tsx';
import { AdminApiError, adminFetch } from '../../features/admin/adminApi.ts';
import { useAdminAuth } from '../../features/admin/AdminAuthContext.tsx';
import { AdminLayout } from '../../features/admin/AdminLayout.tsx';
import { useDocumentMeta } from '../../hooks/useDocumentMeta.ts';

interface AdminDocItem {
  readonly id: string;
  readonly productName: string | null;
  readonly supplierName: string | null;
  readonly documentType: string;
  readonly documentReference: string;
  readonly issuingOrganisation: string;
  readonly documentStatus: string;
  readonly originalFilename: string;
  readonly mimeType: string;
  readonly byteSize: number;
  readonly issueDate: string | null;
  readonly expiryDate: string | null;
}

export function AdminDocumentsPage() {
  const { csrfToken, hasPermission } = useAdminAuth();
  const [items, setItems] = useState<readonly AdminDocItem[]>([]);
  const [products, setProducts] = useState<readonly { id: string; name: string }[]>([]);
  const [suppliers, setSuppliers] = useState<readonly { id: string; legalName: string }[]>(
    []
  );

  const [productId, setProductId] = useState('');
  const [supplierId, setSupplierId] = useState('');
  const [documentType, setDocumentType] = useState('CERTIFICATE_OF_ANALYSIS');
  const [documentReference, setDocumentReference] = useState('');
  const [issuingOrganisation, setIssuingOrganisation] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useDocumentMeta({
    title: 'Private Documents | Silly Farms UK Admin',
    description: 'Manage compliance and supplier documentation in private storage.',
    canonicalPath: '/admin/documents',
  });

  const loadDocuments = useCallback(async () => {
    setLoading(true);
    try {
      const [docsRes, prodRes, supRes] = await Promise.all([
        adminFetch<{ items: AdminDocItem[] }>('/api/admin/documents'),
        adminFetch<{ items: { id: string; name: string }[] }>('/api/admin/products?pageSize=50'),
        adminFetch<{ items: { id: string; legalName: string }[] }>('/api/admin/suppliers'),
      ]);
      setItems(docsRes.items);
      setProducts(prodRes.items);
      setSuppliers(supRes.items);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDocuments();
  }, [loadDocuments]);

  const handleUpload = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedFile) {
      setError('Select a PDF, PNG, or JPEG file to upload.');
      return;
    }

    setUploading(true);
    setError(null);

    try {
      const arrayBuffer = await selectedFile.arrayBuffer();
      const bytes = new Uint8Array(arrayBuffer);
      let binary = '';
      for (let i = 0; i < bytes.byteLength; i += 1) {
        binary += String.fromCharCode(bytes[i]);
      }
      const base64Content = btoa(binary);

      await adminFetch('/api/admin/documents', {
        method: 'POST',
        csrfToken,
        body: JSON.stringify({
          productId: productId || null,
          supplierId: supplierId || null,
          documentType,
          documentReference,
          issuingOrganisation,
          originalFilename: selectedFile.name,
          mimeType: selectedFile.type,
          base64Content,
        }),
      });

      setDocumentReference('');
      setIssuingOrganisation('');
      setSelectedFile(null);
      await loadDocuments();
    } catch (err) {
      setError(
        err instanceof AdminApiError ? err.message : 'Document upload failed.'
      );
    } finally {
      setUploading(false);
    }
  };

  const handleStatusUpdate = async (docId: string, documentStatus: string) => {
    await adminFetch(`/api/admin/documents/${docId}`, {
      method: 'PATCH',
      csrfToken,
      body: JSON.stringify({ documentStatus }),
    });
    await loadDocuments();
  };

  const handleDownload = async (doc: AdminDocItem) => {
    setError(null);
    try {
      const response = await fetch(`/api/admin/documents/${doc.id}/download`, {
        credentials: 'include',
      });
      if (!response.ok) {
        const text = await response.text();
        let message = 'Unable to retrieve private document.';
        try {
          const parsed = JSON.parse(text) as { error?: string };
          if (parsed.error) message = parsed.error;
        } catch {
          // ignore non-json error body
        }
        setError(message);
        return;
      }
      const blob = await response.blob();
      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = objectUrl;
      link.download = doc.originalFilename || 'document';
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(objectUrl);
    } catch {
      setError('Unable to download private document.');
    }
  };

  return (
    <AdminLayout breadcrumb="Documents">
      <div className="space-y-8">
        <div>
          <h1 className="text-2xl font-semibold text-[var(--sf-text-primary)]">
            Private Compliance Documents
          </h1>
          <p className="text-sm text-[var(--sf-text-secondary)]">
            Uploaded PDF, PNG, and JPEG files are validated by MIME signature and stored strictly in private server storage outside public web routes.
          </p>
        </div>

        {hasPermission('documents:write') ? (
          <form
            onSubmit={handleUpload}
            className="rounded-[var(--sf-radius-lg)] border border-[var(--sf-border-hairline)] bg-[var(--sf-bg-surface)] p-6 space-y-4"
          >
            <h2 className="text-base font-semibold">Upload Document to Private Storage</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div className="space-y-1">
                <label htmlFor="doc-type" className="block text-xs font-semibold">
                  Document Type
                </label>
                <select
                  id="doc-type"
                  value={documentType}
                  onChange={(e) => setDocumentType(e.target.value)}
                  className="min-h-[40px] w-full rounded-[var(--sf-radius-md)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-canvas)] px-3 text-xs"
                >
                  <option value="CERTIFICATE_OF_ANALYSIS">CERTIFICATE_OF_ANALYSIS</option>
                  <option value="INGREDIENT_SPECIFICATION">INGREDIENT_SPECIFICATION</option>
                  <option value="ALLERGEN_DECLARATION">ALLERGEN_DECLARATION</option>
                  <option value="NUTRITION_REPORT">NUTRITION_REPORT</option>
                  <option value="SUPPLIER_VERIFICATION">SUPPLIER_VERIFICATION</option>
                  <option value="REGULATORY_DOCUMENT">REGULATORY_DOCUMENT</option>
                  <option value="OTHER">OTHER</option>
                </select>
              </div>

              <div className="space-y-1">
                <label htmlFor="doc-product" className="block text-xs font-semibold">
                  Associated Product
                </label>
                <select
                  id="doc-product"
                  value={productId}
                  onChange={(e) => setProductId(e.target.value)}
                  className="min-h-[40px] w-full rounded-[var(--sf-radius-md)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-canvas)] px-3 text-xs"
                >
                  <option value="">Optional product link</option>
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label htmlFor="doc-supplier" className="block text-xs font-semibold">
                  Associated Supplier
                </label>
                <select
                  id="doc-supplier"
                  value={supplierId}
                  onChange={(e) => setSupplierId(e.target.value)}
                  className="min-h-[40px] w-full rounded-[var(--sf-radius-md)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-canvas)] px-3 text-xs"
                >
                  <option value="">Optional supplier link</option>
                  {suppliers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.legalName}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label htmlFor="doc-ref" className="block text-xs font-semibold">
                  Document Reference
                </label>
                <input
                  id="doc-ref"
                  required
                  value={documentReference}
                  onChange={(e) => setDocumentReference(e.target.value)}
                  placeholder="REF-2026-001"
                  className="min-h-[40px] w-full rounded-[var(--sf-radius-md)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-canvas)] px-3 text-xs"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="doc-org" className="block text-xs font-semibold">
                  Issuing Organisation
                </label>
                <input
                  id="doc-org"
                  required
                  value={issuingOrganisation}
                  onChange={(e) => setIssuingOrganisation(e.target.value)}
                  className="min-h-[40px] w-full rounded-[var(--sf-radius-md)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-canvas)] px-3 text-xs"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="doc-file" className="block text-xs font-semibold">
                  File (PDF, PNG, JPEG — max 10 MB)
                </label>
                <input
                  id="doc-file"
                  type="file"
                  accept="application/pdf,image/png,image/jpeg"
                  onChange={(e) => setSelectedFile(e.target.files?.[0] ?? null)}
                  className="block w-full text-xs"
                />
              </div>
            </div>

            {error ? (
              <p role="alert" className="text-xs text-[var(--sf-status-blocked)]">
                {error}
              </p>
            ) : null}

            <Button type="submit" variant="primary" size="sm" disabled={uploading}>
              {uploading ? 'Validating & Storing...' : 'Upload Private Document'}
            </Button>
          </form>
        ) : null}

        {loading ? (
          <p className="text-sm text-[var(--sf-text-muted)]">Loading document index...</p>
        ) : items.length === 0 ? (
          <EmptyState
            title="No compliance documents stored"
            description="Upload verified supplier or product documents to attach evidence to compliance dossiers."
          />
        ) : (
          <div className="overflow-x-auto rounded-[var(--sf-radius-lg)] border border-[var(--sf-border-hairline)] bg-[var(--sf-bg-surface)]">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[var(--sf-border-hairline)] bg-[var(--sf-bg-canvas)] font-semibold text-[var(--sf-text-muted)]">
                <tr>
                  <th className="px-4 py-3">Type &amp; Reference</th>
                  <th className="px-4 py-3">Product / Supplier</th>
                  <th className="px-4 py-3">File</th>
                  <th className="px-4 py-3">Verification</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--sf-border-hairline)]">
                {items.map((doc) => (
                  <tr key={doc.id}>
                    <td className="px-4 py-3">
                      <p className="font-mono font-semibold">{doc.documentType}</p>
                      <p className="text-[var(--sf-text-muted)]">
                        {doc.documentReference} · {doc.issuingOrganisation}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <p>{doc.productName ?? '—'}</p>
                      <p className="text-[var(--sf-text-muted)]">{doc.supplierName ?? '—'}</p>
                    </td>
                    <td className="px-4 py-3 font-mono">
                      <div>{doc.originalFilename} ({Math.ceil(doc.byteSize / 1024)} KB)</div>
                      <button
                        type="button"
                        onClick={() => handleDownload(doc)}
                        className="mt-1 text-[11px] font-sans font-semibold text-[var(--sf-accent-primary)] hover:underline underline-offset-4 cursor-pointer"
                      >
                        Download private copy
                      </button>
                    </td>
                    <td className="px-4 py-3">
                      {hasPermission('compliance:review') ? (
                        <select
                          aria-label={`Verification status for ${doc.documentReference}`}
                          value={doc.documentStatus}
                          onChange={(e) => handleStatusUpdate(doc.id, e.target.value)}
                          className="min-h-[34px] rounded-[var(--sf-radius-sm)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-canvas)] px-2 font-mono text-[11px]"
                        >
                          <option value="PENDING_VERIFICATION">PENDING_VERIFICATION</option>
                          <option value="VERIFIED">VERIFIED</option>
                          <option value="REJECTED">REJECTED</option>
                          <option value="EXPIRED">EXPIRED</option>
                        </select>
                      ) : (
                        <span className="font-mono">{doc.documentStatus}</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </AdminLayout>
  );
}
