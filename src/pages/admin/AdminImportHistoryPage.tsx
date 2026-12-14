import { useEffect, useState } from 'react';
import { Button } from '../../components/ui/Button.tsx';
import { EmptyState } from '../../components/ui/EmptyState.tsx';
import { adminFetch } from '../../features/admin/adminApi.ts';
import { AdminLayout } from '../../features/admin/AdminLayout.tsx';
import { ImportWorkspaceNav } from '../../features/admin/import/ImportWorkspaceNav.tsx';
import { useDocumentMeta } from '../../hooks/useDocumentMeta.ts';

interface ImportAuditEntry {
  readonly id: string;
  readonly actorEmail: string | null;
  readonly action: string;
  readonly targetType: string;
  readonly targetId: string | null;
  readonly detailsJson: Record<string, unknown>;
  readonly createdAt: string;
}

export function AdminImportHistoryPage() {
  const [page, setPage] = useState(1);
  const [items, setItems] = useState<readonly ImportAuditEntry[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(true);

  useDocumentMeta({
    title: 'Import Audit History | Silly Farms UK Admin',
    description:
      'Audit trail of every catalogue import batch, mapping change, duplicate merge, rights decision, and legal classification.',
    canonicalPath: '/admin/catalogue/import/history',
  });

  useEffect(() => {
    let active = true;
    setLoading(true);
    adminFetch<{ items: ImportAuditEntry[]; totalCount: number }>(
      `/api/admin/catalogue-import/history?page=${page}&pageSize=25`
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
  }, [page]);

  const totalPages = Math.max(1, Math.ceil(totalCount / 25));

  return (
    <AdminLayout breadcrumb="Catalogue Import / History">
      <div className="space-y-6">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold text-[var(--sf-text-primary)]">
            Catalogue Import &amp; Reconciliation History
          </h1>
          <p className="text-sm text-[var(--sf-text-secondary)]">
            Immutable PostgreSQL audit log recording every source discovery, upload, duplicate decision, UK price review, content rights review, legal hold/block, and batch draft execution.
          </p>
        </div>

        <ImportWorkspaceNav />

        {loading ? (
          <div className="rounded-[var(--sf-radius-lg)] border border-[var(--sf-border-hairline)] bg-[var(--sf-bg-surface)] p-8 text-sm text-[var(--sf-text-muted)]">
            Loading import audit trail...
          </div>
        ) : items.length === 0 ? (
          <EmptyState
            title="No catalogue import audit events yet"
            description="Audit entries are created automatically whenever a batch is staged, reviewed, or executed."
          />
        ) : (
          <div className="overflow-x-auto rounded-[var(--sf-radius-lg)] border border-[var(--sf-border-hairline)] bg-[var(--sf-bg-surface)]">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[var(--sf-border-hairline)] bg-[var(--sf-bg-canvas)] text-[var(--sf-text-muted)]">
                <tr>
                  <th className="px-4 py-3">Timestamp</th>
                  <th className="px-4 py-3">Administrator</th>
                  <th className="px-4 py-3">Action</th>
                  <th className="px-4 py-3">Target</th>
                  <th className="px-4 py-3">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--sf-border-hairline)]">
                {items.map((entry) => (
                  <tr key={entry.id}>
                    <td className="px-4 py-3 font-mono tabular-nums whitespace-nowrap">
                      {new Date(entry.createdAt).toLocaleString('en-GB')}
                    </td>
                    <td className="px-4 py-3">{entry.actorEmail ?? 'System'}</td>
                    <td className="px-4 py-3 font-mono font-semibold">{entry.action}</td>
                    <td className="px-4 py-3 font-mono text-[11px]">
                      {entry.targetType}
                      {entry.targetId ? ` (${entry.targetId.slice(0, 8)})` : ''}
                    </td>
                    <td className="px-4 py-3 font-mono text-[11px] text-[var(--sf-text-secondary)]">
                      {JSON.stringify(entry.detailsJson)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="flex items-center justify-between border-t border-[var(--sf-border-hairline)] px-4 py-3 text-xs text-[var(--sf-text-muted)]">
              <span className="tabular-nums">
                Page {page} of {totalPages} ({totalCount} events)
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
