import { useCallback, useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import {
  Archive,
  Check,
  FolderKanban,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { Button } from '../../components/ui/Button.tsx';
import { EmptyState } from '../../components/ui/EmptyState.tsx';
import { MediaFrame } from '../../components/ui/MediaFrame.tsx';
import { AdminApiError, adminFetch } from '../../features/admin/adminApi.ts';
import { useAdminAuth } from '../../features/admin/AdminAuthContext.tsx';
import { AdminLayout } from '../../features/admin/AdminLayout.tsx';
import { useDocumentMeta } from '../../hooks/useDocumentMeta.ts';
import { formatMinorGBP } from '../../utils/currency.ts';

interface AdminProductListItem {
  readonly id: string;
  readonly name: string;
  readonly slug: string;
  readonly sku: string | null;
  readonly category: string;
  readonly productType: string;
  readonly publicSummary: string | null;
  readonly publicDescription: string | null;
  readonly primaryImageUrl: string | null;
  readonly imageCount: number;
  readonly productStatus: string;
  readonly complianceStatus: string;
  readonly publicationStatus: 'DRAFT' | 'PREVIEW_ONLY' | 'PUBLISHED' | 'ARCHIVED';
  readonly containsControlledSubstance: boolean;
  readonly isOrdinaryMerchandise: boolean;
  readonly supplierName: string | null;
  readonly variantCount: number;
  readonly activeVariantCount: number;
  readonly minPriceMinorUnits: number | null;
  readonly maxPriceMinorUnits: number | null;
  readonly sourceCurrency: string | null;
  readonly sourcePriceMinorUnits: number | null;
  readonly collectionIds: readonly string[];
}

interface AdminCollectionOption {
  readonly id: string;
  readonly slug: string;
  readonly title: string;
}

function formatSourcePrice(minorUnits: number | null, currency: string | null): string | null {
  if (minorUnits === null || minorUnits <= 0) return null;
  const amount = (minorUnits / 100).toFixed(2);
  if (currency === 'USD') return `$${amount} USD`;
  if (currency === 'GBP') return `£${amount}`;
  return `${amount} ${currency ?? ''}`.trim();
}

function formatUkPriceRange(minUnits: number | null, maxUnits: number | null): string {
  if (minUnits === null) return 'Unpriced';
  if (maxUnits === null || maxUnits === minUnits) {
    return formatMinorGBP(minUnits);
  }
  return `${formatMinorGBP(minUnits)} – ${formatMinorGBP(maxUnits)}`;
}

export function AdminProductsPage() {
  const { csrfToken, hasPermission } = useAdminAuth();
  const canWrite = hasPermission('products:write');
  const [searchParams] = useSearchParams();
  const initialCategory = searchParams.get('category') || 'ALL';

  const [query, setQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState(initialCategory);
  const [productStatus, setProductStatus] = useState('ALL');
  const [publicationStatus, setPublicationStatus] = useState('ALL');
  const [sort, setSort] = useState('updated-desc');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(30);

  const [items, setItems] = useState<readonly AdminProductListItem[]>([]);
  const [availableCategories, setAvailableCategories] = useState<readonly string[]>([]);
  const [collections, setCollections] = useState<readonly AdminCollectionOption[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [bannerMessage, setBannerMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkBusy, setBulkBusy] = useState(false);

  // Quick Edit Slide-Over Drawer State
  const [quickEditItem, setQuickEditItem] = useState<AdminProductListItem | null>(null);
  const [qeName, setQeName] = useState('');
  const [qeCategory, setQeCategory] = useState('');
  const [qeSku, setQeSku] = useState('');
  const [qePublicSummary, setQePublicSummary] = useState('');
  const [qePublicDescription, setQePublicDescription] = useState('');
  const [qeCollectionIds, setQeCollectionIds] = useState<string[]>([]);
  const [qePublicationStatus, setQePublicationStatus] = useState<
    'DRAFT' | 'PREVIEW_ONLY' | 'PUBLISHED' | 'ARCHIVED'
  >('PREVIEW_ONLY');
  const [qeSaving, setQeSaving] = useState(false);
  const [qeError, setQeError] = useState<string | null>(null);

  useDocumentMeta({
    title: 'Admin Products | Silly Farms UK',
    description: 'Curate Silly Farms UK imported and local catalogue products, pricing, and visibility.',
    canonicalPath: '/admin/products',
  });

  const loadProducts = useCallback(async () => {
    setLoading(true);
    const params = new URLSearchParams({
      page: String(page),
      pageSize: String(pageSize),
      category: categoryFilter,
      productStatus,
      publicationStatus,
      sort,
    });
    if (query.trim()) params.set('q', query.trim());

    try {
      const res = await adminFetch<{
        items: AdminProductListItem[];
        availableCategories: string[];
        totalCount: number;
      }>(`/api/admin/products?${params.toString()}`);
      setItems(res.items);
      setAvailableCategories(res.availableCategories ?? []);
      setTotalCount(res.totalCount);
    } catch (err) {
      setBannerMessage({
        type: 'error',
        text: err instanceof AdminApiError ? err.message : 'Failed to load products.',
      });
    } finally {
      setLoading(false);
    }
  }, [query, categoryFilter, productStatus, publicationStatus, sort, page, pageSize]);

  useEffect(() => {
    loadProducts();
  }, [loadProducts]);

  useEffect(() => {
    adminFetch<{ items: AdminCollectionOption[] }>('/api/admin/collections')
      .then((res) => setCollections(res.items ?? []))
      .catch(() => {});
  }, []);

  const openQuickEdit = (item: AdminProductListItem) => {
    setQuickEditItem(item);
    setQeName(item.name);
    setQeCategory(item.category);
    setQeSku(item.sku ?? '');
    setQePublicSummary(item.publicSummary ?? '');
    setQePublicDescription(item.publicDescription ?? '');
    setQeCollectionIds([...item.collectionIds]);
    setQePublicationStatus(item.publicationStatus);
    setQeError(null);
  };

  const handleQuickEditSave = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!quickEditItem || !canWrite) return;
    setQeSaving(true);
    setQeError(null);
    try {
      const payload: Record<string, unknown> = {
        name: qeName.trim(),
        category: qeCategory.trim(),
        sku: qeSku.trim() ? qeSku.trim() : null,
        publicSummary: qePublicSummary.trim() || null,
        publicDescription: qePublicDescription.trim() || null,
        collectionIds: qeCollectionIds,
      };
      if (qePublicationStatus !== quickEditItem.publicationStatus) {
        payload.publicationStatus = qePublicationStatus;
      }
      await adminFetch(`/api/admin/products/${quickEditItem.id}`, {
        method: 'PATCH',
        csrfToken,
        body: JSON.stringify(payload),
      });
      setBannerMessage({
        type: 'success',
        text: `Saved changes to "${qeName.trim()}".`,
      });
      setQuickEditItem(null);
      await loadProducts();
    } catch (err) {
      setQeError(err instanceof AdminApiError ? err.message : 'Unable to save product.');
    } finally {
      setQeSaving(false);
    }
  };

  const handleRowArchiveToggle = async (item: AdminProductListItem) => {
    if (!canWrite) return;
    const isArchived =
      item.productStatus === 'ARCHIVED' || item.publicationStatus === 'ARCHIVED';
    const archiveAction = isArchived ? 'RESTORE' : 'ARCHIVE';
    try {
      await adminFetch(`/api/admin/products/${item.id}`, {
        method: 'PATCH',
        csrfToken,
        body: JSON.stringify({ archiveAction }),
      });
      setBannerMessage({
        type: 'success',
        text: isArchived
          ? `Restored "${item.name}" to Preview Only / Pending Review.`
          : `Archived "${item.name}" from active catalogue.`,
      });
      await loadProducts();
    } catch (err) {
      setBannerMessage({
        type: 'error',
        text: err instanceof AdminApiError ? err.message : 'Action failed.',
      });
    }
  };

  const handleBulkArchive = async (action: 'ARCHIVE' | 'RESTORE') => {
    if (!canWrite || selectedIds.length === 0) return;
    setBulkBusy(true);
    setBannerMessage(null);
    try {
      const res = await adminFetch<{ updatedCount: number }>(
        '/api/admin/products/bulk-archive',
        {
          method: 'POST',
          csrfToken,
          body: JSON.stringify({ productIds: selectedIds, action }),
        }
      );
      setBannerMessage({
        type: 'success',
        text:
          action === 'ARCHIVE'
            ? `Archived ${res.updatedCount} selected product record(s).`
            : `Restored ${res.updatedCount} selected product record(s) to preview state.`,
      });
      setSelectedIds([]);
      await loadProducts();
    } catch (err) {
      setBannerMessage({
        type: 'error',
        text: err instanceof AdminApiError ? err.message : 'Bulk action failed.',
      });
    } finally {
      setBulkBusy(false);
    }
  };

  const allOnPageSelected =
    items.length > 0 && items.every((item) => selectedIds.includes(item.id));

  const toggleSelectAllOnPage = () => {
    if (allOnPageSelected) {
      const onPageSet = new Set(items.map((i) => i.id));
      setSelectedIds((prev) => prev.filter((id) => !onPageSet.has(id)));
    } else {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...items.map((i) => i.id)])));
    }
  };

  const toggleRowSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));

  return (
    <AdminLayout breadcrumb="Products">
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <h1 className="text-2xl font-semibold text-[var(--sf-text-primary)]">
              Product Catalogue Management
            </h1>
            <p className="text-sm text-[var(--sf-text-secondary)]">
              Curate all imported and local products, UK GBP variant pricing, studio photography, collections, and publication readiness.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Link
              to="/admin/collections"
              className="inline-flex min-h-[42px] items-center gap-2 rounded-[var(--sf-radius-md)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-surface)] px-4 text-xs font-medium text-[var(--sf-text-primary)] hover:bg-[var(--sf-bg-subtle)] whitespace-nowrap"
            >
              <FolderKanban className="h-4 w-4 text-[var(--sf-accent-primary)]" aria-hidden="true" />
              <span>Manage Collections</span>
            </Link>

            {canWrite ? (
              <Link
                to="/admin/products/new"
                className="inline-flex min-h-[42px] items-center gap-2 rounded-[var(--sf-radius-md)] bg-[var(--sf-accent-primary)] px-4 text-xs font-medium text-white hover:bg-[var(--sf-accent-primary-hover)] whitespace-nowrap"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>New Product</span>
              </Link>
            ) : null}
          </div>
        </div>

        {/* Status / Feedback Banner */}
        {bannerMessage ? (
          <div
            role="status"
            className={`flex items-center justify-between gap-3 rounded-[var(--sf-radius-md)] border px-4 py-3 text-xs font-medium ${
              bannerMessage.type === 'error'
                ? 'border-[var(--sf-status-blocked)]/25 bg-[var(--sf-status-blocked-bg)] text-[var(--sf-status-blocked)]'
                : 'border-[var(--sf-status-approved)]/25 bg-[var(--sf-status-approved-bg)] text-[var(--sf-status-approved)]'
            }`}
          >
            <span>{bannerMessage.text}</span>
            <button
              type="button"
              onClick={() => setBannerMessage(null)}
              aria-label="Dismiss notification"
              className="p-1 cursor-pointer"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        ) : null}

        {/* Filter, Search & Sort Controls */}
        <div className="grid grid-cols-1 gap-3 rounded-[var(--sf-radius-lg)] border border-[var(--sf-border-hairline)] bg-[var(--sf-bg-surface)] p-4 sm:grid-cols-2 lg:grid-cols-12">
          <div className="relative lg:col-span-4">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--sf-text-muted)]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(1);
              }}
              placeholder="Search name, SKU, variant SKU, or category..."
              className="min-h-[40px] w-full rounded-[var(--sf-radius-md)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-canvas)] pl-9 pr-3 text-sm"
            />
          </div>

          <select
            aria-label="Filter by category"
            value={categoryFilter}
            onChange={(e) => {
              setCategoryFilter(e.target.value);
              setPage(1);
            }}
            className="lg:col-span-2 min-h-[40px] rounded-[var(--sf-radius-md)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-canvas)] px-3 text-xs font-medium"
          >
            <option value="ALL">All Categories</option>
            {availableCategories.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by product status"
            value={productStatus}
            onChange={(e) => {
              setProductStatus(e.target.value);
              setPage(1);
            }}
            className="lg:col-span-2 min-h-[40px] rounded-[var(--sf-radius-md)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-canvas)] px-3 text-xs font-medium"
          >
            <option value="ALL">All Product Statuses</option>
            <option value="PENDING_REVIEW">Pending Review</option>
            <option value="APPROVED">Approved</option>
            <option value="REJECTED">Rejected</option>
            <option value="BLOCKED">Blocked</option>
            <option value="DRAFT">Draft</option>
            <option value="ARCHIVED">Archived</option>
          </select>

          <select
            aria-label="Filter by storefront visibility"
            value={publicationStatus}
            onChange={(e) => {
              setPublicationStatus(e.target.value);
              setPage(1);
            }}
            className="lg:col-span-2 min-h-[40px] rounded-[var(--sf-radius-md)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-canvas)] px-3 text-xs font-medium"
          >
            <option value="ALL">All Visibility</option>
            <option value="PUBLISHED">Published</option>
            <option value="PREVIEW_ONLY">Preview Only</option>
            <option value="DRAFT">Draft</option>
            <option value="ARCHIVED">Archived</option>
          </select>

          <select
            aria-label="Sort products"
            value={sort}
            onChange={(e) => {
              setSort(e.target.value);
              setPage(1);
            }}
            className="lg:col-span-2 min-h-[40px] rounded-[var(--sf-radius-md)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-canvas)] px-3 text-xs font-medium"
          >
            <option value="updated-desc">Recently Updated</option>
            <option value="name-asc">Name: A to Z</option>
            <option value="name-desc">Name: Z to A</option>
            <option value="category-asc">Category</option>
            <option value="status-asc">Status</option>
            <option value="variants-desc">Most Variants</option>
          </select>
        </div>

        {/* Bulk Action Toolbar */}
        {canWrite && selectedIds.length > 0 ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--sf-radius-md)] border border-[var(--sf-accent-primary)]/30 bg-[var(--sf-accent-sage-soft)] px-4 py-2.5 text-xs">
            <span className="font-semibold text-[var(--sf-text-primary)] tabular-nums">
              {selectedIds.length} product{selectedIds.length === 1 ? '' : 's'} selected
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={bulkBusy}
                onClick={() => handleBulkArchive('ARCHIVE')}
              >
                <Archive className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Archive Selected</span>
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={bulkBusy}
                onClick={() => handleBulkArchive('RESTORE')}
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Restore Selected</span>
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setSelectedIds([])}
              >
                Clear
              </Button>
            </div>
          </div>
        ) : null}

        {/* Table */}
        {loading ? (
          <div className="rounded-[var(--sf-radius-lg)] border border-[var(--sf-border-hairline)] bg-[var(--sf-bg-surface)] p-8 text-sm text-[var(--sf-text-muted)]">
            Loading catalogue records...
          </div>
        ) : items.length === 0 ? (
          <EmptyState
            title="No product records found"
            description="Adjust your search query or status filters to view matching catalogue items."
          />
        ) : (
          <div className="overflow-x-auto rounded-[var(--sf-radius-lg)] border border-[var(--sf-border-hairline)] bg-[var(--sf-bg-surface)]">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[var(--sf-border-hairline)] bg-[var(--sf-bg-canvas)] text-[11px] font-semibold uppercase tracking-wider text-[var(--sf-text-muted)]">
                <tr>
                  <th className="w-10 px-3 py-3">
                    <input
                      type="checkbox"
                      aria-label="Select all products on page"
                      checked={allOnPageSelected}
                      onChange={toggleSelectAllOnPage}
                      className="h-4 w-4 accent-[var(--sf-accent-primary)] cursor-pointer"
                    />
                  </th>
                  <th className="px-3 py-3">Product</th>
                  <th className="px-3 py-3">SKU</th>
                  <th className="px-3 py-3 text-right">Variants</th>
                  <th className="px-3 py-3 text-right">UK Price / Source</th>
                  <th className="px-3 py-3">Status</th>
                  <th className="px-3 py-3">Visibility</th>
                  <th className="px-3 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--sf-border-hairline)]">
                {items.map((item) => {
                  const isArchived =
                    item.productStatus === 'ARCHIVED' ||
                    item.publicationStatus === 'ARCHIVED';
                  const sourceRef = formatSourcePrice(
                    item.sourcePriceMinorUnits,
                    item.sourceCurrency
                  );

                  return (
                    <tr
                      key={item.id}
                      className={`transition-colors hover:bg-[var(--sf-bg-canvas)]/70 ${
                        isArchived ? 'opacity-65' : ''
                      }`}
                    >
                      <td className="px-3 py-3 align-middle">
                        <input
                          type="checkbox"
                          aria-label={`Select ${item.name}`}
                          checked={selectedIds.includes(item.id)}
                          onChange={() => toggleRowSelect(item.id)}
                          className="h-4 w-4 accent-[var(--sf-accent-primary)] cursor-pointer"
                        />
                      </td>

                      <td className="px-3 py-3">
                        <div className="flex items-center gap-3">
                          <div className="h-11 w-14 shrink-0 overflow-hidden rounded-[var(--sf-radius-sm)] border border-[var(--sf-border-hairline)]">
                            <MediaFrame
                              src={item.primaryImageUrl}
                              alt={item.name}
                              aspectClassName="aspect-[4/3]"
                              className="h-full w-full"
                            />
                          </div>
                          <div className="min-w-0">
                            <Link
                              to={`/admin/products/${item.id}`}
                              className="block truncate font-semibold text-[var(--sf-text-primary)] hover:text-[var(--sf-accent-primary)] hover:underline"
                            >
                              {item.name}
                            </Link>
                            <p className="mt-0.5 text-xs text-[var(--sf-text-muted)]">
                              <span>{item.category}</span>
                              <span> · </span>
                              <span
                                className={
                                  item.containsControlledSubstance
                                    ? 'text-[var(--sf-status-blocked)] font-medium'
                                    : item.isOrdinaryMerchandise
                                    ? 'text-[var(--sf-accent-primary)]'
                                    : ''
                                }
                              >
                                {item.containsControlledSubstance
                                  ? 'Controlled Blocked'
                                  : item.isOrdinaryMerchandise
                                  ? 'Ordinary Merchandise'
                                  : 'Compliance-Gated'}
                              </span>
                            </p>
                          </div>
                        </div>
                      </td>

                      <td className="px-3 py-3 font-mono text-xs tabular-nums text-[var(--sf-text-secondary)]">
                        {item.sku ?? (
                          <span className="text-[var(--sf-text-muted)]">SKU unassigned</span>
                        )}
                      </td>

                      <td className="px-3 py-3 text-right font-mono text-xs tabular-nums text-[var(--sf-text-primary)]">
                        {item.activeVariantCount === item.variantCount
                          ? item.variantCount
                          : `${item.activeVariantCount}/${item.variantCount}`}
                      </td>

                      <td className="px-3 py-3 text-right font-mono text-xs tabular-nums">
                        <span
                          className={
                            item.minPriceMinorUnits !== null
                              ? 'font-semibold text-[var(--sf-text-primary)]'
                              : 'text-[var(--sf-text-muted)]'
                          }
                        >
                          {formatUkPriceRange(
                            item.minPriceMinorUnits,
                            item.maxPriceMinorUnits
                          )}
                        </span>
                        {sourceRef ? (
                          <span className="block text-[11px] text-[var(--sf-text-muted)]">
                            Ref: {sourceRef}
                          </span>
                        ) : null}
                      </td>

                      <td className="px-3 py-3 font-mono text-xs">
                        <span
                          className={
                            item.productStatus === 'APPROVED'
                              ? 'font-semibold text-[var(--sf-status-approved)]'
                              : item.productStatus === 'BLOCKED' ||
                                item.productStatus === 'REJECTED'
                              ? 'font-semibold text-[var(--sf-status-blocked)]'
                              : 'text-[var(--sf-text-secondary)]'
                          }
                        >
                          {item.productStatus}
                        </span>
                      </td>

                      <td className="px-3 py-3 font-mono text-xs">
                        <span
                          className={
                            item.publicationStatus === 'PUBLISHED'
                              ? 'font-semibold text-[var(--sf-status-approved)]'
                              : 'text-[var(--sf-text-secondary)]'
                          }
                        >
                          {item.publicationStatus}
                        </span>
                      </td>

                      <td className="px-3 py-3 text-right">
                        <div className="inline-flex items-center justify-end gap-2 whitespace-nowrap">
                          {canWrite ? (
                            <button
                              type="button"
                              onClick={() => openQuickEdit(item)}
                              className="inline-flex items-center gap-1 text-xs font-medium text-[var(--sf-text-secondary)] hover:text-[var(--sf-accent-primary)] cursor-pointer"
                            >
                              <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Quick Edit</span>
                            </button>
                          ) : null}

                          <Link
                            to={`/admin/products/${item.id}`}
                            className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--sf-accent-primary)] hover:underline"
                          >
                            <Pencil className="h-3 w-3" aria-hidden="true" />
                            <span>Edit</span>
                          </Link>

                          {canWrite ? (
                            <button
                              type="button"
                              onClick={() => handleRowArchiveToggle(item)}
                              className="text-xs font-medium text-[var(--sf-text-muted)] hover:text-[var(--sf-text-primary)] cursor-pointer"
                            >
                              {isArchived ? 'Restore' : 'Archive'}
                            </button>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>

            {/* Pagination */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--sf-border-hairline)] px-4 py-3 text-xs text-[var(--sf-text-muted)]">
              <div className="flex items-center gap-3">
                <span className="tabular-nums">
                  Page {page} of {totalPages} ({totalCount} total products)
                </span>
                <select
                  aria-label="Rows per page"
                  value={pageSize}
                  onChange={(e) => {
                    setPageSize(Number.parseInt(e.target.value, 10) || 30);
                    setPage(1);
                  }}
                  className="rounded-[var(--sf-radius-sm)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-canvas)] px-2 py-1 text-xs"
                >
                  <option value={15}>15 per page</option>
                  <option value={30}>30 per page</option>
                  <option value={50}>50 per page</option>
                </select>
              </div>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => p - 1)}
                >
                  Previous
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                </Button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Quick Edit Slide-Over Drawer */}
      {quickEditItem ? (
        <div
          className="fixed inset-0 z-50 flex justify-end"
          role="dialog"
          aria-modal="true"
          aria-label={`Quick Edit ${quickEditItem.name}`}
        >
          <div
            className="fixed inset-0 bg-[#16211b]/45 backdrop-blur-[1px]"
            onClick={() => setQuickEditItem(null)}
            aria-hidden="true"
          />
          <div className="relative z-10 flex h-full w-full max-w-lg flex-col border-l border-[var(--sf-border-hairline)] bg-[var(--sf-bg-surface)] shadow-2xl">
            <div className="flex items-center justify-between border-b border-[var(--sf-border-hairline)] px-6 py-4">
              <div className="min-w-0">
                <p className="font-mono text-[11px] uppercase tracking-wider text-[var(--sf-text-muted)]">
                  Quick Curate
                </p>
                <h2 className="truncate text-lg font-semibold text-[var(--sf-text-primary)]">
                  {quickEditItem.name}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setQuickEditItem(null)}
                aria-label="Close quick edit drawer"
                className="flex h-9 w-9 items-center justify-center rounded-[var(--sf-radius-sm)] text-[var(--sf-text-secondary)] hover:bg-[var(--sf-bg-subtle)] cursor-pointer"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <form
              onSubmit={handleQuickEditSave}
              className="flex flex-1 flex-col justify-between overflow-y-auto p-6 space-y-5"
            >
              <div className="space-y-4">
                <div className="space-y-1.5">
                  <label htmlFor="qe-name" className="block text-xs font-semibold">
                    Product Name
                  </label>
                  <input
                    id="qe-name"
                    required
                    value={qeName}
                    onChange={(e) => setQeName(e.target.value)}
                    className="min-h-[40px] w-full rounded-[var(--sf-radius-md)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-canvas)] px-3 text-sm"
                  />
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <label htmlFor="qe-cat" className="block text-xs font-semibold">
                      Category
                    </label>
                    <input
                      id="qe-cat"
                      required
                      value={qeCategory}
                      onChange={(e) => setQeCategory(e.target.value)}
                      className="min-h-[40px] w-full rounded-[var(--sf-radius-md)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-canvas)] px-3 text-sm"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label htmlFor="qe-sku" className="block text-xs font-semibold">
                      SKU (nullable)
                    </label>
                    <input
                      id="qe-sku"
                      value={qeSku}
                      onChange={(e) => setQeSku(e.target.value)}
                      placeholder="SKU unassigned"
                      className="min-h-[40px] w-full rounded-[var(--sf-radius-md)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-canvas)] px-3 text-sm font-mono"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="qe-summary" className="block text-xs font-semibold">
                    Public Summary
                  </label>
                  <input
                    id="qe-summary"
                    maxLength={320}
                    value={qePublicSummary}
                    onChange={(e) => setQePublicSummary(e.target.value)}
                    placeholder="Concise verified storefront summary"
                    className="min-h-[40px] w-full rounded-[var(--sf-radius-md)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-canvas)] px-3 text-sm"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="qe-desc" className="block text-xs font-semibold">
                    Public Storefront Description
                  </label>
                  <textarea
                    id="qe-desc"
                    rows={4}
                    value={qePublicDescription}
                    onChange={(e) => setQePublicDescription(e.target.value)}
                    placeholder="Accurate customer-facing description (no unverified health claims)"
                    className="w-full rounded-[var(--sf-radius-md)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-canvas)] p-3 text-sm"
                  />
                </div>

                {collections.length > 0 ? (
                  <div className="space-y-2">
                    <p className="text-xs font-semibold">Assigned Collections</p>
                    <div className="space-y-1.5 text-xs">
                      {collections.map((col) => {
                        const checked = qeCollectionIds.includes(col.id);
                        return (
                          <label
                            key={col.id}
                            className="flex items-center gap-2.5 cursor-pointer py-0.5"
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={(e) =>
                                setQeCollectionIds((prev) =>
                                  e.target.checked
                                    ? [...prev, col.id]
                                    : prev.filter((id) => id !== col.id)
                                )
                              }
                              className="h-4 w-4 accent-[var(--sf-accent-primary)]"
                            />
                            <span>{col.title}</span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                ) : null}

                <div className="space-y-1.5">
                  <label htmlFor="qe-pub" className="block text-xs font-semibold">
                    Visibility
                  </label>
                  <select
                    id="qe-pub"
                    value={qePublicationStatus}
                    onChange={(e) =>
                      setQePublicationStatus(
                        e.target.value as 'DRAFT' | 'PREVIEW_ONLY' | 'PUBLISHED' | 'ARCHIVED'
                      )
                    }
                    className="min-h-[40px] w-full rounded-[var(--sf-radius-md)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-canvas)] px-3 text-sm"
                  >
                    <option value="DRAFT">DRAFT</option>
                    <option value="PREVIEW_ONLY">PREVIEW_ONLY</option>
                    <option value="PUBLISHED">PUBLISHED (Eligibility Enforced)</option>
                    <option value="ARCHIVED">ARCHIVED</option>
                  </select>
                </div>

                <div className="rounded-[var(--sf-radius-md)] border border-[var(--sf-border-hairline)] bg-[var(--sf-bg-canvas)] p-3 text-xs text-[var(--sf-text-secondary)]">
                  Need to set UK GBP variant prices, upload imagery, or run simplified non-controlled approval?{' '}
                  <Link
                    to={`/admin/products/${quickEditItem.id}`}
                    className="font-semibold text-[var(--sf-accent-primary)] hover:underline"
                  >
                    Open Full Product Editor →
                  </Link>
                </div>

                {qeError ? (
                  <p role="alert" className="text-xs font-medium text-[var(--sf-status-blocked)]">
                    {qeError}
                  </p>
                ) : null}
              </div>

              <div className="flex items-center justify-between gap-3 border-t border-[var(--sf-border-hairline)] pt-4">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setQuickEditItem(null)}
                >
                  Cancel
                </Button>
                <Button type="submit" variant="primary" size="sm" disabled={qeSaving}>
                  <Check className="h-4 w-4" aria-hidden="true" />
                  <span>{qeSaving ? 'Saving...' : 'Save Quick Changes'}</span>
                </Button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </AdminLayout>
  );
}
