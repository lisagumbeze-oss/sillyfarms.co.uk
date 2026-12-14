import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { EmptyState } from '../../components/ui/EmptyState.tsx';
import { adminFetch } from '../../features/admin/adminApi.ts';
import { AdminLayout } from '../../features/admin/AdminLayout.tsx';
import { useDocumentMeta } from '../../hooks/useDocumentMeta.ts';

interface ComplianceQueueItem {
  readonly productId: string;
  readonly productName: string;
  readonly sku: string | null;
  readonly category: string;
  readonly productStatus: string;
  readonly complianceStatus: string;
  readonly containsControlledSubstance: boolean;
  readonly supplierName: string | null;
  readonly supplierVerificationStatus: string | null;
}

export function AdminComplianceQueuePage() {
  const [items, setItems] = useState<readonly ComplianceQueueItem[]>([]);
  const [loading, setLoading] = useState(true);

  useDocumentMeta({
    title: 'Compliance Review Queue | Silly Farms UK Admin',
    description: 'UK product compliance review queue and governance centre.',
    canonicalPath: '/admin/compliance',
  });

  useEffect(() => {
    adminFetch<{ items: ComplianceQueueItem[] }>('/api/admin/compliance')
      .then((res) => setItems(res.items))
      .finally(() => setLoading(false));
  }, []);

  return (
    <AdminLayout breadcrumb="Compliance">
      <div className="space-y-6">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold text-[var(--sf-text-primary)]">
            Compliance Review Centre
          </h1>
          <p className="text-sm text-[var(--sf-text-secondary)]">
            Products containing controlled substances or lacking verified supplier and documentation records are blocked from approval. Internal approvals are workflow decisions only and not regulatory endorsement.
          </p>
        </div>

        {loading ? (
          <p className="text-sm text-[var(--sf-text-muted)]">Loading compliance queue...</p>
        ) : items.length === 0 ? (
          <EmptyState
            title="Compliance queue is empty"
            description="Create a product record to initiate a UK compliance dossier review."
          />
        ) : (
          <div className="overflow-x-auto rounded-[var(--sf-radius-lg)] border border-[var(--sf-border-hairline)] bg-[var(--sf-bg-surface)]">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[var(--sf-border-hairline)] bg-[var(--sf-bg-canvas)] text-xs font-semibold text-[var(--sf-text-muted)]">
                <tr>
                  <th className="px-4 py-3">Product</th>
                  <th className="px-4 py-3">Supplier</th>
                  <th className="px-4 py-3">Controlled Flag</th>
                  <th className="px-4 py-3">Review Status</th>
                  <th className="px-4 py-3 text-right">Dossier</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--sf-border-hairline)]">
                {items.map((row) => (
                  <tr key={row.productId}>
                    <td className="px-4 py-3">
                      <p className="font-medium">{row.productName}</p>
                      <p className="font-mono text-xs text-[var(--sf-text-muted)]">
                        {row.sku ?? 'SKU unassigned'} · {row.category}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-xs">
                      {row.supplierName ?? 'No supplier linked'}
                      {row.supplierVerificationStatus ? (
                        <span className="block font-mono text-[11px] text-[var(--sf-text-muted)]">
                          {row.supplierVerificationStatus}
                        </span>
                      ) : null}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs">
                      {row.containsControlledSubstance ? 'CONTROLLED_FLAGGED' : 'NO'}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs">
                      {row.complianceStatus}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Link
                        to={`/admin/compliance/${row.productId}`}
                        className="text-xs font-semibold text-[var(--sf-accent-primary)] hover:underline"
                      >
                        Review Dossier
                      </Link>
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
