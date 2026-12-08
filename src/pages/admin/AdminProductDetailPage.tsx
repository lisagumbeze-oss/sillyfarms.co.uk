import { useCallback, useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Button } from '../../components/ui/Button.tsx';
import { AdminApiError, adminFetch } from '../../features/admin/adminApi.ts';
import { useAdminAuth } from '../../features/admin/AdminAuthContext.tsx';
import { AdminLayout } from '../../features/admin/AdminLayout.tsx';
import { useDocumentMeta } from '../../hooks/useDocumentMeta.ts';
import { formatGBP } from '../../utils/currency.ts';

interface ProductDetailPayload {
  readonly product: {
    readonly id: string;
    readonly name: string;
    readonly slug: string;
    readonly sku: string;
    readonly internalDescription: string;
    readonly category: string;
    readonly productType: string;
    readonly productStatus: string;
    readonly complianceStatus: string;
    readonly containsControlledSubstance: boolean;
    readonly countryOfOrigin: string | null;
  };
  readonly supplier: {
    readonly id: string;
    readonly legalName: string;
    readonly verificationStatus: string;
  } | null;
  readonly variants: readonly {
    readonly id: string;
    readonly variantName: string;
    readonly sku: string;
    readonly priceMinorUnits: number;
    readonly currency: string;
  }[];
  readonly documents: readonly {
    readonly id: string;
    readonly documentType: string;
    readonly documentReference: string;
    readonly documentStatus: string;
    readonly originalFilename: string;
  }[];
  readonly history: readonly {
    readonly id: string;
    readonly previousStatus: string;
    readonly newStatus: string;
    readonly reason: string;
    readonly createdAt: string;
  }[];
}

export function AdminProductDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { csrfToken, hasPermission } = useAdminAuth();

  const [detail, setDetail] = useState<ProductDetailPayload | null>(null);
  const [name, setName] = useState('');
  const [internalDescription, setInternalDescription] = useState('');
  const [category, setCategory] = useState('');
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useDocumentMeta({
    title: 'Product Detail | Silly Farms UK Admin',
    description: 'Inspect and update product record and status history.',
    canonicalPath: `/admin/products/${id ?? ''}`,
  });

  const loadDetail = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    try {
      const data = await adminFetch<ProductDetailPayload>(`/api/admin/products/${id}`);
      setDetail(data);
      setName(data.product.name);
      setInternalDescription(data.product.internalDescription);
      setCategory(data.product.category);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadDetail();
  }, [loadDetail]);

  const handleSave = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!id) return;
    setSaving(true);
    setFeedback(null);
    try {
      await adminFetch(`/api/admin/products/${id}`, {
        method: 'PATCH',
        csrfToken,
        body: JSON.stringify({ name, internalDescription, category }),
      });
      setFeedback('Product record updated.');
      await loadDetail();
    } catch (err) {
      setFeedback(err instanceof AdminApiError ? err.message : 'Update failed.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <AdminLayout breadcrumb={`Products / ${detail?.product.sku ?? 'Detail'}`}>
      {loading ? (
        <p className="text-sm text-[var(--sf-text-muted)]">Loading product dossier...</p>
      ) : !detail ? (
        <p className="text-sm text-[var(--sf-status-blocked)]">Product record not found.</p>
      ) : (
        <div className="space-y-8">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-1">
              <p className="font-mono text-xs text-[var(--sf-text-muted)]">
                {detail.product.sku} · Product: {detail.product.productStatus} · Compliance:{' '}
                {detail.product.complianceStatus}
              </p>
              <h1 className="text-2xl font-semibold text-[var(--sf-text-primary)]">
                {detail.product.name}
              </h1>
            </div>
            <Link
              to={`/admin/compliance/${detail.product.id}`}
              className="inline-flex min-h-[40px] items-center rounded-[var(--sf-radius-md)] bg-[var(--sf-accent-primary)] px-4 text-xs font-medium text-white"
            >
              Open Compliance Review
            </Link>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <form
              onSubmit={handleSave}
              className="lg:col-span-7 rounded-[var(--sf-radius-lg)] border border-[var(--sf-border-hairline)] bg-[var(--sf-bg-surface)] p-6 space-y-4"
            >
              <h2 className="text-base font-semibold">Core Specification</h2>
              <div className="space-y-1.5">
                <label htmlFor="edit-name" className="block text-xs font-semibold">
                  Name
                </label>
                <input
                  id="edit-name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  disabled={!hasPermission('products:write')}
                  className="min-h-[40px] w-full rounded-[var(--sf-radius-md)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-canvas)] px-3 text-sm"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="edit-cat" className="block text-xs font-semibold">
                  Category
                </label>
                <input
                  id="edit-cat"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  disabled={!hasPermission('products:write')}
                  className="min-h-[40px] w-full rounded-[var(--sf-radius-md)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-canvas)] px-3 text-sm"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="edit-desc" className="block text-xs font-semibold">
                  Internal Description
                </label>
                <textarea
                  id="edit-desc"
                  rows={4}
                  value={internalDescription}
                  onChange={(e) => setInternalDescription(e.target.value)}
                  disabled={!hasPermission('products:write')}
                  className="w-full rounded-[var(--sf-radius-md)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-canvas)] p-3 text-sm"
                />
              </div>

              {hasPermission('products:write') ? (
                <Button type="submit" variant="primary" size="sm" disabled={saving}>
                  {saving ? 'Saving...' : 'Save Changes'}
                </Button>
              ) : null}

              {feedback ? (
                <p role="status" className="text-xs text-[var(--sf-text-secondary)]">
                  {feedback}
                </p>
              ) : null}
            </form>

            <div className="lg:col-span-5 space-y-6">
              <div className="rounded-[var(--sf-radius-lg)] border border-[var(--sf-border-hairline)] bg-[var(--sf-bg-surface)] p-5 space-y-3">
                <h2 className="text-base font-semibold">Variants (GBP)</h2>
                <ul className="divide-y divide-[var(--sf-border-hairline)] text-xs">
                  {detail.variants.map((v) => (
                    <li key={v.id} className="py-2 flex justify-between">
                      <span>
                        {v.variantName} <span className="font-mono text-[var(--sf-text-muted)]">({v.sku})</span>
                      </span>
                      <span className="font-mono font-semibold tabular-nums">
                        {formatGBP(v.priceMinorUnits / 100)}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="rounded-[var(--sf-radius-lg)] border border-[var(--sf-border-hairline)] bg-[var(--sf-bg-surface)] p-5 space-y-3">
                <h2 className="text-base font-semibold">Status Transition History</h2>
                <ul className="space-y-2.5 text-xs">
                  {detail.history.map((entry) => (
                    <li
                      key={entry.id}
                      className="border-b border-[var(--sf-border-hairline)] pb-2 last:border-b-0"
                    >
                      <p className="font-mono font-semibold">
                        {entry.previousStatus} -&gt; {entry.newStatus}
                      </p>
                      <p className="mt-0.5 text-[var(--sf-text-secondary)]">
                        {entry.reason}
                      </p>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </div>
      )}
    </AdminLayout>
  );
}
