import { useCallback, useEffect, useState } from 'react';
import type { ChangeEvent, FormEvent } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ImagePlus,
  Plus,
  Save,
  Trash2,
  Upload,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button } from '../../components/ui/Button.tsx';
import { MediaFrame } from '../../components/ui/MediaFrame.tsx';
import { AdminApiError, adminFetch } from '../../features/admin/adminApi.ts';
import { useAdminAuth } from '../../features/admin/AdminAuthContext.tsx';
import { AdminLayout } from '../../features/admin/AdminLayout.tsx';
import { useDocumentMeta } from '../../hooks/useDocumentMeta.ts';

interface AssignedProduct {
  readonly productId: string;
  readonly name: string;
  readonly slug: string;
  readonly sku: string | null;
  readonly category: string;
  readonly productStatus: string;
  readonly publicationStatus: string;
  readonly sortOrder: number;
  readonly primaryImageUrl: string | null;
}

interface AdminCollectionDetail {
  readonly id: string;
  readonly slug: string;
  readonly title: string;
  readonly subtitle: string | null;
  readonly description: string;
  readonly imageUrl: string | null;
  readonly imageAlt: string | null;
  readonly sortOrder: number;
  readonly assignedProducts: readonly AssignedProduct[];
}

interface ProductOption {
  readonly id: string;
  readonly name: string;
  readonly category: string;
  readonly publicationStatus: string;
  readonly primaryImageUrl: string | null;
}

interface MediaPreset {
  readonly id: string;
  readonly filename: string;
  readonly publicUrl: string;
  readonly altText: string | null;
}

interface CollectionFormDraft {
  title: string;
  subtitle: string;
  description: string;
  imageUrl: string;
  imageAlt: string;
  orderedProducts: AssignedProduct[];
  selectedProductToAdd: string;
}

function toCollectionDraft(col: AdminCollectionDetail): CollectionFormDraft {
  return {
    title: col.title,
    subtitle: col.subtitle ?? '',
    description: col.description,
    imageUrl: col.imageUrl ?? '',
    imageAlt: col.imageAlt ?? '',
    orderedProducts: [...col.assignedProducts],
    selectedProductToAdd: '',
  };
}

export function AdminCollectionsPage() {
  const { csrfToken, hasPermission } = useAdminAuth();
  const canWrite = hasPermission('products:write');

  const [collections, setCollections] = useState<readonly AdminCollectionDetail[]>([]);
  const [allProducts, setAllProducts] = useState<readonly ProductOption[]>([]);
  const [mediaPresets, setMediaPresets] = useState<readonly MediaPreset[]>([]);
  const [drafts, setDrafts] = useState<Record<string, CollectionFormDraft>>({});
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [savingOrderId, setSavingOrderId] = useState<string | null>(null);
  const [uploadingCoverId, setUploadingCoverId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  useDocumentMeta({
    title: 'Manage Collections | Silly Farms UK Admin',
    description: 'Edit storefront collection titles, descriptions, cover images, and product order.',
    canonicalPath: '/admin/collections',
  });

  const loadCollections = useCallback(async () => {
    setLoading(true);
    try {
      const [colRes, prodRes, mediaRes] = await Promise.all([
        adminFetch<{ items: AdminCollectionDetail[] }>('/api/admin/collections'),
        adminFetch<{ items: ProductOption[] }>('/api/admin/products?page=1&pageSize=100'),
        adminFetch<{ presets: MediaPreset[]; uploaded: MediaPreset[] }>(
          '/api/admin/media/images'
        ).catch(() => ({ presets: [], uploaded: [] })),
      ]);

      setCollections(colRes.items ?? []);
      setAllProducts(prodRes.items ?? []);
      setMediaPresets([...(mediaRes.uploaded ?? []), ...(mediaRes.presets ?? [])]);

      const nextDrafts: Record<string, CollectionFormDraft> = {};
      for (const col of colRes.items ?? []) {
        nextDrafts[col.id] = toCollectionDraft(col);
      }
      setDrafts(nextDrafts);
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof AdminApiError ? err.message : 'Unable to load collections.',
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadCollections();
  }, [loadCollections]);

  const updateDraft = <K extends keyof CollectionFormDraft>(
    collectionId: string,
    field: K,
    value: CollectionFormDraft[K]
  ) => {
    setDrafts((prev) => ({
      ...prev,
      [collectionId]: {
        ...prev[collectionId],
        [field]: value,
      },
    }));
  };

  const handleSaveDetails = async (e: FormEvent, collectionId: string) => {
    e.preventDefault();
    const draft = drafts[collectionId];
    if (!draft || !canWrite) return;
    setSavingId(collectionId);
    setFeedback(null);
    try {
      await adminFetch(`/api/admin/collections/${collectionId}`, {
        method: 'PATCH',
        csrfToken,
        body: JSON.stringify({
          title: draft.title.trim(),
          subtitle: draft.subtitle.trim() || null,
          description: draft.description.trim(),
          imageUrl: draft.imageUrl.trim() || null,
          imageAlt: draft.imageAlt.trim() || null,
        }),
      });
      setFeedback({
        type: 'success',
        text: `Saved details for "${draft.title.trim()}".`,
      });
      await loadCollections();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof AdminApiError ? err.message : 'Unable to save collection.',
      });
    } finally {
      setSavingId(null);
    }
  };

  const handleCoverUpload = async (
    event: ChangeEvent<HTMLInputElement>,
    collectionId: string
  ) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || !canWrite) return;

    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setFeedback({ type: 'error', text: 'Select a PNG, JPEG, or WEBP image file.' });
      return;
    }

    setUploadingCoverId(collectionId);
    setFeedback(null);
    try {
      const base64Content = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          const res = typeof reader.result === 'string' ? reader.result : '';
          const comma = res.indexOf(',');
          resolve(comma >= 0 ? res.slice(comma + 1) : res);
        };
        reader.onerror = () => reject(new Error('Could not read file.'));
        reader.readAsDataURL(file);
      });

      const uploaded = await adminFetch<{
        asset: { publicUrl: string; altText: string | null };
      }>('/api/admin/media/images', {
        method: 'POST',
        csrfToken,
        body: JSON.stringify({
          originalFilename: file.name,
          mimeType: file.type,
          base64Content,
          altText: `${drafts[collectionId]?.title ?? 'Collection'} cover image`,
        }),
      });

      updateDraft(collectionId, 'imageUrl', uploaded.asset.publicUrl);
      if (!drafts[collectionId]?.imageAlt && uploaded.asset.altText) {
        updateDraft(collectionId, 'imageAlt', uploaded.asset.altText);
      }
      setFeedback({
        type: 'success',
        text: 'Cover image uploaded. Save collection details to apply it.',
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof AdminApiError ? err.message : 'Cover upload failed.',
      });
    } finally {
      setUploadingCoverId(null);
    }
  };

  const handleAddProductToCollection = (collectionId: string) => {
    const draft = drafts[collectionId];
    if (!draft || !draft.selectedProductToAdd) return;
    if (
      draft.orderedProducts.some((p) => p.productId === draft.selectedProductToAdd)
    ) {
      return;
    }
    const found = allProducts.find((p) => p.id === draft.selectedProductToAdd);
    if (!found) return;

    const nextList: AssignedProduct[] = [
      ...draft.orderedProducts,
      {
        productId: found.id,
        name: found.name,
        slug: '',
        sku: null,
        category: found.category,
        productStatus: '',
        publicationStatus: found.publicationStatus,
        sortOrder: draft.orderedProducts.length + 1,
        primaryImageUrl: found.primaryImageUrl,
      },
    ];
    updateDraft(collectionId, 'orderedProducts', nextList);
    updateDraft(collectionId, 'selectedProductToAdd', '');
  };

  const handleMoveProduct = (
    collectionId: string,
    index: number,
    direction: -1 | 1
  ) => {
    const draft = drafts[collectionId];
    if (!draft) return;
    const target = index + direction;
    if (target < 0 || target >= draft.orderedProducts.length) return;
    const copy = [...draft.orderedProducts];
    const [item] = copy.splice(index, 1);
    copy.splice(target, 0, item);
    updateDraft(collectionId, 'orderedProducts', copy);
  };

  const handleRemoveProduct = (collectionId: string, productId: string) => {
    const draft = drafts[collectionId];
    if (!draft) return;
    updateDraft(
      collectionId,
      'orderedProducts',
      draft.orderedProducts.filter((p) => p.productId !== productId)
    );
  };

  const handleSaveOrder = async (collectionId: string) => {
    const draft = drafts[collectionId];
    if (!draft || !canWrite) return;
    setSavingOrderId(collectionId);
    setFeedback(null);
    try {
      await adminFetch(`/api/admin/collections/${collectionId}/products`, {
        method: 'PUT',
        csrfToken,
        body: JSON.stringify({
          orderedProductIds: draft.orderedProducts.map((p) => p.productId),
        }),
      });
      setFeedback({
        type: 'success',
        text: `Updated product assignments and order for "${draft.title}".`,
      });
      await loadCollections();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof AdminApiError ? err.message : 'Unable to save product order.',
      });
    } finally {
      setSavingOrderId(null);
    }
  };

  return (
    <AdminLayout breadcrumb="Collections">
      <div className="space-y-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <h1 className="text-2xl font-semibold text-[var(--sf-text-primary)]">
              Collection Curation &amp; Ordering
            </h1>
            <p className="text-sm text-[var(--sf-text-secondary)]">
              Edit your existing storefront collections, assign products, upload cover imagery, and arrange display order.
            </p>
          </div>
          <Link
            to="/admin/products"
            className="inline-flex min-h-[40px] items-center rounded-[var(--sf-radius-md)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-surface)] px-4 text-xs font-medium text-[var(--sf-text-primary)] hover:bg-[var(--sf-bg-subtle)]"
          >
            Back to Products
          </Link>
        </div>

        {feedback ? (
          <div
            role="status"
            className={`rounded-[var(--sf-radius-md)] border px-4 py-3 text-xs font-medium ${
              feedback.type === 'error'
                ? 'border-[var(--sf-status-blocked)]/25 bg-[var(--sf-status-blocked-bg)] text-[var(--sf-status-blocked)]'
                : 'border-[var(--sf-status-approved)]/25 bg-[var(--sf-status-approved-bg)] text-[var(--sf-status-approved)]'
            }`}
          >
            {feedback.text}
          </div>
        ) : null}

        {loading ? (
          <p className="text-sm text-[var(--sf-text-muted)]">Loading collections...</p>
        ) : (
          <div className="space-y-8">
            {collections.map((col) => {
              const draft = drafts[col.id] ?? toCollectionDraft(col);
              const assignedSet = new Set(
                draft.orderedProducts.map((p) => p.productId)
              );
              const unassignedProducts = allProducts.filter(
                (p) => !assignedSet.has(p.id)
              );

              return (
                <section
                  key={col.id}
                  className="rounded-[var(--sf-radius-lg)] border border-[var(--sf-border-hairline)] bg-[var(--sf-bg-surface)] p-6 space-y-6"
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[var(--sf-border-hairline)] pb-4">
                    <div>
                      <p className="font-mono text-xs text-[var(--sf-text-muted)]">
                        /collections/{col.slug}
                      </p>
                      <h2 className="text-xl font-semibold text-[var(--sf-text-primary)]">
                        {col.title}
                      </h2>
                    </div>
                    <span className="font-mono text-xs tabular-nums text-[var(--sf-text-muted)]">
                      {draft.orderedProducts.length} assigned products
                    </span>
                  </div>

                  <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
                    {/* Left: Collection Metadata & Cover Image */}
                    <form
                      onSubmit={(e) => handleSaveDetails(e, col.id)}
                      className="lg:col-span-6 space-y-4"
                    >
                      <div className="space-y-1.5">
                        <label className="block text-xs font-semibold">
                          Collection Name
                        </label>
                        <input
                          required
                          value={draft.title}
                          disabled={!canWrite}
                          onChange={(e) => updateDraft(col.id, 'title', e.target.value)}
                          className="min-h-[40px] w-full rounded-[var(--sf-radius-md)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-canvas)] px-3 text-sm"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <label className="block text-xs font-semibold">
                          Subtitle
                        </label>
                        <input
                          value={draft.subtitle}
                          disabled={!canWrite}
                          onChange={(e) =>
                            updateDraft(col.id, 'subtitle', e.target.value)
                          }
                          placeholder="Short collection subheading"
                          className="min-h-[40px] w-full rounded-[var(--sf-radius-md)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-canvas)] px-3 text-sm"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <label className="block text-xs font-semibold">
                          Description
                        </label>
                        <textarea
                          rows={3}
                          required
                          value={draft.description}
                          disabled={!canWrite}
                          onChange={(e) =>
                            updateDraft(col.id, 'description', e.target.value)
                          }
                          className="w-full rounded-[var(--sf-radius-md)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-canvas)] p-3 text-sm"
                        />
                      </div>

                      {/* Cover Image Preview & Picker */}
                      <div className="space-y-3 rounded-[var(--sf-radius-md)] border border-[var(--sf-border-hairline)] bg-[var(--sf-bg-canvas)] p-3.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-semibold">Cover Image</span>
                          {canWrite ? (
                            <label className="inline-flex min-h-[32px] items-center gap-1.5 rounded-[var(--sf-radius-sm)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-surface)] px-3 text-xs font-medium cursor-pointer hover:bg-[var(--sf-bg-subtle)]">
                              <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>
                                {uploadingCoverId === col.id
                                  ? 'Uploading...'
                                  : 'Upload Cover'}
                              </span>
                              <input
                                type="file"
                                accept="image/png,image/jpeg,image/webp"
                                disabled={uploadingCoverId === col.id}
                                onChange={(e) => handleCoverUpload(e, col.id)}
                                className="sr-only"
                              />
                            </label>
                          ) : null}
                        </div>

                        <div className="overflow-hidden rounded-[var(--sf-radius-sm)] border border-[var(--sf-border-hairline)]">
                          <MediaFrame
                            src={draft.imageUrl}
                            alt={draft.imageAlt || draft.title}
                            aspectClassName="aspect-[16/9]"
                          />
                        </div>

                        <input
                          type="text"
                          value={draft.imageUrl}
                          disabled={!canWrite}
                          onChange={(e) =>
                            updateDraft(col.id, 'imageUrl', e.target.value)
                          }
                          placeholder="/api/media/... or approved HTTPS URL"
                          className="min-h-[36px] w-full rounded-[var(--sf-radius-sm)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-surface)] px-2.5 text-xs font-mono"
                        />

                        <input
                          type="text"
                          value={draft.imageAlt}
                          disabled={!canWrite}
                          onChange={(e) =>
                            updateDraft(col.id, 'imageAlt', e.target.value)
                          }
                          placeholder="Cover image alt text"
                          className="min-h-[36px] w-full rounded-[var(--sf-radius-sm)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-surface)] px-2.5 text-xs"
                        />

                        {mediaPresets.length > 0 && canWrite ? (
                          <div className="flex flex-wrap items-center gap-1.5 pt-1">
                            <span className="inline-flex items-center gap-1 text-[11px] text-[var(--sf-text-muted)]">
                              <ImagePlus className="h-3 w-3" aria-hidden="true" />
                              Quick presets:
                            </span>
                            {mediaPresets.slice(0, 4).map((preset) => (
                              <button
                                key={preset.id}
                                type="button"
                                onClick={() => {
                                  updateDraft(col.id, 'imageUrl', preset.publicUrl);
                                  if (preset.altText) {
                                    updateDraft(col.id, 'imageAlt', preset.altText);
                                  }
                                }}
                                className="rounded-[var(--sf-radius-sm)] border border-[var(--sf-border-hairline)] bg-[var(--sf-bg-surface)] px-2 py-0.5 text-[11px] text-[var(--sf-text-secondary)] hover:border-[var(--sf-accent-primary)] cursor-pointer"
                              >
                                {preset.filename}
                              </button>
                            ))}
                          </div>
                        ) : null}
                      </div>

                      {canWrite ? (
                        <Button
                          type="submit"
                          variant="primary"
                          size="sm"
                          disabled={savingId === col.id}
                        >
                          <Save className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>
                            {savingId === col.id
                              ? 'Saving...'
                              : 'Save Collection Details'}
                          </span>
                        </Button>
                      ) : null}
                    </form>

                    {/* Right: Product Assignment & Display Order */}
                    <div className="lg:col-span-6 flex flex-col justify-between space-y-4 rounded-[var(--sf-radius-md)] border border-[var(--sf-border-hairline)] bg-[var(--sf-bg-canvas)] p-4">
                      <div className="space-y-4">
                        <div>
                          <h3 className="text-sm font-semibold text-[var(--sf-text-primary)]">
                            Collection Products &amp; Featured Order
                          </h3>
                          <p className="text-xs text-[var(--sf-text-muted)]">
                            Assign existing products and arrange their display order when customers browse this collection.
                          </p>
                        </div>

                        {canWrite ? (
                          <div className="flex gap-2">
                            <select
                              aria-label={`Assign product to ${col.title}`}
                              value={draft.selectedProductToAdd}
                              onChange={(e) =>
                                updateDraft(
                                  col.id,
                                  'selectedProductToAdd',
                                  e.target.value
                                )
                              }
                              className="min-h-[38px] flex-1 rounded-[var(--sf-radius-sm)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-surface)] px-2.5 text-xs"
                            >
                              <option value="">Select a product to assign...</option>
                              {unassignedProducts.map((p) => (
                                <option key={p.id} value={p.id}>
                                  {p.name} ({p.category} · {p.publicationStatus})
                                </option>
                              ))}
                            </select>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              disabled={!draft.selectedProductToAdd}
                              onClick={() => handleAddProductToCollection(col.id)}
                            >
                              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Assign</span>
                            </Button>
                          </div>
                        ) : null}

                        {draft.orderedProducts.length === 0 ? (
                          <p className="py-6 text-center text-xs text-[var(--sf-text-muted)]">
                            No products assigned to this collection yet.
                          </p>
                        ) : (
                          <ul className="divide-y divide-[var(--sf-border-hairline)] rounded-[var(--sf-radius-sm)] border border-[var(--sf-border-hairline)] bg-[var(--sf-bg-surface)]">
                            {draft.orderedProducts.map((prod, idx) => (
                              <li
                                key={prod.productId}
                                className="flex items-center justify-between gap-3 px-3 py-2.5 text-xs"
                              >
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <span className="font-mono text-[11px] tabular-nums text-[var(--sf-text-muted)] w-5">
                                    {idx + 1}.
                                  </span>
                                  <div className="h-8 w-10 shrink-0 overflow-hidden rounded-[var(--sf-radius-sm)] border border-[var(--sf-border-hairline)]">
                                    <MediaFrame
                                      src={prod.primaryImageUrl}
                                      alt={prod.name}
                                      aspectClassName="aspect-[4/3]"
                                      className="h-full w-full"
                                    />
                                  </div>
                                  <div className="min-w-0">
                                    <Link
                                      to={`/admin/products/${prod.productId}`}
                                      className="block truncate font-semibold text-[var(--sf-text-primary)] hover:text-[var(--sf-accent-primary)] hover:underline"
                                    >
                                      {prod.name}
                                    </Link>
                                    <p className="text-[11px] text-[var(--sf-text-muted)]">
                                      {prod.category} · {prod.publicationStatus}
                                    </p>
                                  </div>
                                </div>

                                {canWrite ? (
                                  <div className="flex items-center gap-1 shrink-0">
                                    <button
                                      type="button"
                                      disabled={idx === 0}
                                      onClick={() => handleMoveProduct(col.id, idx, -1)}
                                      aria-label={`Move ${prod.name} up`}
                                      className="rounded p-1 text-[var(--sf-text-secondary)] hover:bg-[var(--sf-bg-subtle)] disabled:opacity-35 cursor-pointer"
                                    >
                                      <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                                    </button>
                                    <button
                                      type="button"
                                      disabled={
                                        idx === draft.orderedProducts.length - 1
                                      }
                                      onClick={() => handleMoveProduct(col.id, idx, 1)}
                                      aria-label={`Move ${prod.name} down`}
                                      className="rounded p-1 text-[var(--sf-text-secondary)] hover:bg-[var(--sf-bg-subtle)] disabled:opacity-35 cursor-pointer"
                                    >
                                      <ArrowDown
                                        className="h-3.5 w-3.5"
                                        aria-hidden="true"
                                      />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleRemoveProduct(col.id, prod.productId)
                                      }
                                      aria-label={`Remove ${prod.name} from collection`}
                                      className="rounded p-1 text-[var(--sf-status-blocked)] hover:bg-[var(--sf-status-blocked-bg)] cursor-pointer"
                                    >
                                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                    </button>
                                  </div>
                                ) : null}
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>

                      {canWrite ? (
                        <div className="border-t border-[var(--sf-border-hairline)] pt-3">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={savingOrderId === col.id}
                            onClick={() => handleSaveOrder(col.id)}
                          >
                            <Save className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>
                              {savingOrderId === col.id
                                ? 'Saving Order...'
                                : 'Save Product Order & Assignments'}
                            </span>
                          </Button>
                        </div>
                      ) : null}
                    </div>
                  </div>
                </section>
              );
            })}
          </div>
        )}
      </div>
    </AdminLayout>
  );
}
