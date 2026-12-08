import { useEffect, useState } from 'react';
import { Plus, Search } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button } from '../../components/ui/Button.tsx';
import { EmptyState } from '../../components/ui/EmptyState.tsx';
import { adminFetch } from '../../features/admin/adminApi.ts';
import { useAdminAuth } from '../../features/admin/AdminAuthContext.tsx';
import { AdminLayout } from '../../features/admin/AdminLayout.tsx';
import { useDocumentMeta } from '../../hooks/useDocumentMeta.ts';

interface AdminProductListItem {
  readonly id: string;
  readonly name: string;
  readonly sku: string;
  readonly category: string;
  readonly productStatus: string;
  readonly complianceStatus: string;
  readonly containsControlledSubstance: boolean;
  readonly supplierName: string | null;
}

export function AdminProductsPage() {
  const { hasPermission } = useAdminAuth();
  const [query, setQuery] = useState('');
  const [productStatus, setProductStatus] = useState('ALL');
  const [page, setPage] = useState(1);
  const [items, setItems] = useState<readonly AdminProductListItem[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(true);

  useDocumentMeta({
    title: 'Admin Products | Silly Farms UK',
    description: 'Manage Silly Farms UK product records and review statuses.',
    canonicalPath: '/admin/products',
  });

  useEffect(() => {
    let active = true;
    setLoading(true);
    const params = new URLSearchParams({
      page: String(page),
      pageSize: '15',
      productStatus,
    });
    if (query.trim()) params.set('q', query.trim());

    adminFetch<{ items: AdminProductListItem[]; totalCount: number }>(
      `/api/admin/products?${params.toString()}`
    )
      .then((res) => {
        if (!active) return;
        setItems(res.items);
        setTotalCount(res.totalCount);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [query, productStatus, page]);

  const totalPages = Math.max(1, Math.ceil(totalCount / 15));

  return (
    <AdminLayout breadcrumb="Products">
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold text-[var(--sf-text-primary)]">
              Product Catalogue Records
            </h1>
            <p className="text-sm text-[var(--sf-text-secondary)]">
              All new products start in PENDING_REVIEW and require compliance approval before launch eligibility.
            </p>
          </div>
          {hasPermission('products:write') ? (
            <Link
              to="/admin/products/new"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-[var(--sf-radius-md)] bg-[var(--sf-accent-primary)] px-4 text-sm font-medium text-white hover:bg-[var(--sf-accent-primary-hover)]"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>New Product</span>
            </Link>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-3 rounded-[var(--sf-radius-lg)] border border-[var(--sf-border-hairline)] bg-[var(--sf-bg-surface)] p-4">
          <div className="relative flex-1 min-w-[220px]">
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
              placeholder="Search by product name, SKU, or category..."
              className="min-h-[40px] w-full rounded-[var(--sf-radius-md)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-canvas)] pl-9 pr-3 text-sm"
            />
          </div>

          <select
            aria-label="Filter by product status"
            value={productStatus}
            onChange={(e) => {
              setProductStatus(e.target.value);
              setPage(1);
            }}
            className="min-h-[40px] rounded-[var(--sf-radius-md)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-canvas)] px-3 text-xs font-medium"
          >
            <option value="ALL">All Statuses</option>
            <option value="PENDING_REVIEW">Pending Review</option>
            <option value="APPROVED">Approved (Internal)</option>
            <option value="REJECTED">Rejected</option>
            <option value="BLOCKED">Blocked</option>
            <option value="DRAFT">Draft</option>
          </select>
        </div>

        {loading ? (
          <div className="rounded-[var(--sf-radius-lg)] border border-[var(--sf-border-hairline)] bg-[var(--sf-bg-surface)] p-8 text-sm text-[var(--sf-text-muted)]">
            Loading product records...
          </div>
        ) : items.length === 0 ? (
          <EmptyState
            title="No product records found"
            description="Create a new product record or adjust your search and status filters."
          />
        ) : (
          <div className="overflow-x-auto rounded-[var(--sf-radius-lg)] border border-[var(--sf-border-hairline)] bg-[var(--sf-bg-surface)]">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[var(--sf-border-hairline)] bg-[var(--sf-bg-canvas)] text-xs font-semibold text-[var(--sf-text-muted)]">
                <tr>
                  <th className="px-4 py-3">Product</th>
                  <th className="px-4 py-3">SKU</th>
                  <th className="px-4 py-3">Supplier</th>
                  <th className="px-4 py-3">Product Status</th>
                  <th className="px-4 py-3">Compliance</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--sf-border-hairline)]">
                {items.map((item) => (
                  <tr key={item.id} className="hover:bg-[var(--sf-bg-canvas)]/60">
                    <td className="px-4 py-3 font-medium text-[var(--sf-text-primary)]">
                      {item.name}
                      <span className="block text-xs font-normal text-[var(--sf-text-muted)]">
                        {item.category}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs tabular-nums">
                      {item.sku}
                    </td>
                    <td className="px-4 py-3 text-xs text-[var(--sf-text-secondary)]">
                      {item.supplierName ?? 'Unlinked'}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs">
                      {item.productStatus}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs">
                      {item.complianceStatus}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Link
                        to={`/admin/products/${item.id}`}
                        className="text-xs font-semibold text-[var(--sf-accent-primary)] hover:underline"
                      >
                        Inspect
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="flex items-center justify-between border-t border-[var(--sf-border-hairline)] px-4 py-3 text-xs text-[var(--sf-text-muted)]">
              <span className="tabular-nums">
                Page {page} of {totalPages} ({totalCount} records)
              </span>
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
    </AdminLayout>
  );
}
