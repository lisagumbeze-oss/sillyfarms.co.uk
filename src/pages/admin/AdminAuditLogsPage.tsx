import { useEffect, useState } from 'react';
import { Button } from '../../components/ui/Button.tsx';
import { EmptyState } from '../../components/ui/EmptyState.tsx';
import { adminFetch } from '../../features/admin/adminApi.ts';
import { AdminLayout } from '../../features/admin/AdminLayout.tsx';
import { useDocumentMeta } from '../../hooks/useDocumentMeta.ts';

interface AuditLogEntry {
  readonly id: string;
  readonly actorEmail: string | null;
  readonly action: string;
  readonly targetType: string;
  readonly targetId: string | null;
  readonly detailsJson: Record<string, unknown>;
  readonly createdAt: string;
}

export function AdminAuditLogsPage() {
  const [items, setItems] = useState<readonly AuditLogEntry[]>([]);
  const [page, setPage] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(true);

  useDocumentMeta({
    title: 'Audit Logs | Silly Farms UK Admin',
    description: 'Append-only administrative and compliance audit trail.',
    canonicalPath: '/admin/audit-logs',
  });

  useEffect(() => {
    let active = true;
    setLoading(true);
    adminFetch<{ items: AuditLogEntry[]; totalCount: number }>(
      `/api/admin/audit-logs?page=${page}&pageSize=25`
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
    <AdminLayout breadcrumb="Audit Logs">
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-semibold text-[var(--sf-text-primary)]">
            Administrative Audit Trail
          </h1>
          <p className="text-sm text-[var(--sf-text-secondary)]">
            Append-only log of authentication, supplier verification, product transitions, and compliance decisions.
          </p>
        </div>

        {loading ? (
          <p className="text-sm text-[var(--sf-text-muted)]">Loading audit records...</p>
        ) : items.length === 0 ? (
          <EmptyState
            title="No audit events recorded"
            description="Administrative events will appear here automatically as actions occur."
          />
        ) : (
          <div className="overflow-x-auto rounded-[var(--sf-radius-lg)] border border-[var(--sf-border-hairline)] bg-[var(--sf-bg-surface)]">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[var(--sf-border-hairline)] bg-[var(--sf-bg-canvas)] font-semibold text-[var(--sf-text-muted)]">
                <tr>
                  <th className="px-4 py-3">Timestamp (UTC)</th>
                  <th className="px-4 py-3">Action</th>
                  <th className="px-4 py-3">Administrator</th>
                  <th className="px-4 py-3">Target</th>
                  <th className="px-4 py-3">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--sf-border-hairline)]">
                {items.map((log) => (
                  <tr key={log.id}>
                    <td className="px-4 py-3 font-mono tabular-nums whitespace-nowrap">
                      {new Date(log.createdAt).toISOString()}
                    </td>
                    <td className="px-4 py-3 font-mono font-semibold">{log.action}</td>
                    <td className="px-4 py-3">{log.actorEmail ?? 'system'}</td>
                    <td className="px-4 py-3 font-mono">
                      {log.targetType}
                      {log.targetId ? `:${log.targetId.slice(0, 8)}` : ''}
                    </td>
                    <td className="px-4 py-3 font-mono text-[11px] text-[var(--sf-text-secondary)]">
                      {JSON.stringify(log.detailsJson)}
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
