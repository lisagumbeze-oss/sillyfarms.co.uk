import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '../../components/ui/Button.tsx';
import { AdminApiError, adminFetch } from '../../features/admin/adminApi.ts';
import { useAdminAuth } from '../../features/admin/AdminAuthContext.tsx';
import { AdminLayout } from '../../features/admin/AdminLayout.tsx';
import { useDocumentMeta } from '../../hooks/useDocumentMeta.ts';

interface SupplierOption {
  readonly id: string;
  readonly legalName: string;
  readonly verificationStatus: string;
}

interface CollectionOption {
  readonly id: string;
  readonly slug: string;
  readonly title: string;
}

export function AdminProductCreatePage() {
  const { csrfToken } = useAdminAuth();
  const navigate = useNavigate();

  const [suppliers, setSuppliers] = useState<readonly SupplierOption[]>([]);
  const [collections, setCollections] = useState<readonly CollectionOption[]>([]);
  const [selectedCollectionIds, setSelectedCollectionIds] = useState<string[]>([]);
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [sku, setSku] = useState('');
  const [category, setCategory] = useState('');
  const [productType, setProductType] = useState('');
  const [supplierId, setSupplierId] = useState('');
  const [countryOfOrigin, setCountryOfOrigin] = useState('United Kingdom');
  const [publicSummary, setPublicSummary] = useState('');
  const [publicDescription, setPublicDescription] = useState('');
  const [internalDescription, setInternalDescription] = useState('');
  const [containsControlledSubstance, setContainsControlledSubstance] =
    useState(false);
  const [variantName, setVariantName] = useState('Standard Unit');
  const [variantSku, setVariantSku] = useState('');
  const [pricePounds, setPricePounds] = useState('0.00');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useDocumentMeta({
    title: 'New Product | Silly Farms UK Admin',
    description: 'Create a new product record in PENDING_REVIEW state.',
    canonicalPath: '/admin/products/new',
  });

  useEffect(() => {
    adminFetch<{ items: SupplierOption[] }>('/api/admin/suppliers')
      .then((res) => setSuppliers(res.items))
      .catch(() => {});
    adminFetch<{ items: CollectionOption[] }>('/api/admin/collections')
      .then((res) => setCollections(res.items))
      .catch(() => {});
  }, []);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmitting(true);
    setError(null);

    const parsedPrice = Number.parseFloat(pricePounds);
    const priceMinorUnits = Number.isFinite(parsedPrice)
      ? Math.round(parsedPrice * 100)
      : 0;

    try {
      const res = await adminFetch<{ product: { id: string } }>(
        '/api/admin/products',
        {
          method: 'POST',
          csrfToken,
          body: JSON.stringify({
            supplierId: supplierId || null,
            name,
            slug,
            sku,
            category,
            productType,
            countryOfOrigin: countryOfOrigin || null,
            publicSummary: publicSummary || null,
            publicDescription: publicDescription || null,
            collectionIds: selectedCollectionIds,
            internalDescription,
            containsControlledSubstance,
            initialVariant: {
              variantName,
              sku: variantSku || `${sku}-V1`,
              priceMinorUnits,
            },
          }),
        }
      );
      navigate(`/admin/products/${res.product.id}`);
    } catch (err) {
      setError(
        err instanceof AdminApiError ? err.message : 'Unable to create product.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AdminLayout breadcrumb="Products / New">
      <div className="max-w-3xl space-y-6">
        <div>
          <h1 className="text-2xl font-semibold text-[var(--sf-text-primary)]">
            Create Product Record
          </h1>
          <p className="text-sm text-[var(--sf-text-secondary)]">
            New products default to <code className="font-mono">PENDING_REVIEW</code> and cannot be approved by the creating administrator.
          </p>
        </div>

        <form
          onSubmit={handleSubmit}
          className="rounded-[var(--sf-radius-lg)] border border-[var(--sf-border-hairline)] bg-[var(--sf-bg-surface)] p-6 space-y-5"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label htmlFor="prod-name" className="block text-xs font-semibold">
                Product Name
              </label>
              <input
                id="prod-name"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="min-h-[42px] w-full rounded-[var(--sf-radius-md)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-canvas)] px-3 text-sm"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="prod-slug" className="block text-xs font-semibold">
                URL Slug (lowercase-hyphens)
              </label>
              <input
                id="prod-slug"
                required
                pattern="^[a-z0-9-]+$"
                value={slug}
                onChange={(e) => setSlug(e.target.value)}
                placeholder="example-botanical-item"
                className="min-h-[42px] w-full rounded-[var(--sf-radius-md)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-canvas)] px-3 text-sm font-mono"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="prod-sku" className="block text-xs font-semibold">
                Primary SKU
              </label>
              <input
                id="prod-sku"
                required
                value={sku}
                onChange={(e) => setSku(e.target.value)}
                placeholder="SFUK-001"
                className="min-h-[42px] w-full rounded-[var(--sf-radius-md)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-canvas)] px-3 text-sm font-mono"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="prod-supplier" className="block text-xs font-semibold">
                Supplier
              </label>
              <select
                id="prod-supplier"
                value={supplierId}
                onChange={(e) => setSupplierId(e.target.value)}
                className="min-h-[42px] w-full rounded-[var(--sf-radius-md)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-canvas)] px-3 text-sm"
              >
                <option value="">Select supplier (optional at draft)</option>
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.legalName} ({s.verificationStatus})
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="prod-category" className="block text-xs font-semibold">
                Category
              </label>
              <input
                id="prod-category"
                required
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="min-h-[42px] w-full rounded-[var(--sf-radius-md)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-canvas)] px-3 text-sm"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="prod-type" className="block text-xs font-semibold">
                Product Type
              </label>
              <input
                id="prod-type"
                required
                value={productType}
                onChange={(e) => setProductType(e.target.value)}
                className="min-h-[42px] w-full rounded-[var(--sf-radius-md)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-canvas)] px-3 text-sm"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="prod-origin" className="block text-xs font-semibold">
              Country of Origin
            </label>
            <input
              id="prod-origin"
              value={countryOfOrigin}
              onChange={(e) => setCountryOfOrigin(e.target.value)}
              className="min-h-[42px] w-full rounded-[var(--sf-radius-md)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-canvas)] px-3 text-sm"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="prod-pub-summary" className="block text-xs font-semibold">
              Public Summary (optional until publication)
            </label>
            <input
              id="prod-pub-summary"
              maxLength={320}
              value={publicSummary}
              onChange={(e) => setPublicSummary(e.target.value)}
              placeholder="Concise verified customer-facing summary"
              className="min-h-[42px] w-full rounded-[var(--sf-radius-md)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-canvas)] px-3 text-sm"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="prod-pub-desc" className="block text-xs font-semibold">
              Public Storefront Description (required before publication)
            </label>
            <textarea
              id="prod-pub-desc"
              rows={3}
              value={publicDescription}
              onChange={(e) => setPublicDescription(e.target.value)}
              className="w-full rounded-[var(--sf-radius-md)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-canvas)] p-3 text-sm"
            />
          </div>

          {collections.length > 0 ? (
            <div className="space-y-2">
              <p className="text-xs font-semibold">Storefront Collections</p>
              <div className="flex flex-wrap gap-3 text-xs">
                {collections.map((col) => {
                  const checked = selectedCollectionIds.includes(col.id);
                  return (
                    <label key={col.id} className="inline-flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) =>
                          setSelectedCollectionIds((prev) =>
                            e.target.checked
                              ? [...prev, col.id]
                              : prev.filter((item) => item !== col.id)
                          )
                        }
                      />
                      <span>{col.title}</span>
                    </label>
                  );
                })}
              </div>
            </div>
          ) : null}

          <div className="space-y-1.5">
            <label htmlFor="prod-desc" className="block text-xs font-semibold">
              Internal Description (Admin Only)
            </label>
            <textarea
              id="prod-desc"
              rows={3}
              required
              minLength={5}
              value={internalDescription}
              onChange={(e) => setInternalDescription(e.target.value)}
              className="w-full rounded-[var(--sf-radius-md)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-canvas)] p-3 text-sm"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 border-t border-[var(--sf-border-hairline)] pt-4">
            <div className="space-y-1.5">
              <label htmlFor="var-name" className="block text-xs font-semibold">
                Initial Variant Name
              </label>
              <input
                id="var-name"
                required
                value={variantName}
                onChange={(e) => setVariantName(e.target.value)}
                className="min-h-[42px] w-full rounded-[var(--sf-radius-md)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-canvas)] px-3 text-sm"
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="var-sku" className="block text-xs font-semibold">
                Variant SKU
              </label>
              <input
                id="var-sku"
                value={variantSku}
                onChange={(e) => setVariantSku(e.target.value)}
                placeholder="Defaults to SKU-V1"
                className="min-h-[42px] w-full rounded-[var(--sf-radius-md)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-canvas)] px-3 text-sm font-mono"
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="var-price" className="block text-xs font-semibold">
                Provisional Price (GBP £)
              </label>
              <input
                id="var-price"
                type="number"
                step="0.01"
                min="0"
                required
                value={pricePounds}
                onChange={(e) => setPricePounds(e.target.value)}
                className="min-h-[42px] w-full rounded-[var(--sf-radius-md)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-canvas)] px-3 text-sm font-mono tabular-nums"
              />
            </div>
          </div>

          <label className="flex items-start gap-2.5 text-xs text-[var(--sf-text-secondary)]">
            <input
              type="checkbox"
              checked={containsControlledSubstance}
              onChange={(e) => setContainsControlledSubstance(e.target.checked)}
              className="mt-0.5 h-4 w-4"
            />
            <span>
              Flag as containing a controlled or prohibited UK substance (triggers automatic hard block).
            </span>
          </label>

          {error ? (
            <p role="alert" className="text-xs text-[var(--sf-status-blocked)]">
              {error}
            </p>
          ) : null}

          <div className="flex items-center gap-3">
            <Button type="submit" variant="primary" disabled={submitting}>
              {submitting ? 'Saving...' : 'Create Product Record'}
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => navigate('/admin/products')}
            >
              Cancel
            </Button>
          </div>
        </form>
      </div>
    </AdminLayout>
  );
}
