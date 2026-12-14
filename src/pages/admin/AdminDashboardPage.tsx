import { useEffect, useState } from 'react';
import { ArrowRight, ShieldAlert } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Skeleton } from '../../components/ui/Skeleton.tsx';
import { adminFetch } from '../../features/admin/adminApi.ts';
import { AdminLayout } from '../../features/admin/AdminLayout.tsx';
import { useDocumentMeta } from '../../hooks/useDocumentMeta.ts';

interface DashboardMetrics {
  readonly totalProducts: number;
  readonly pendingReviewProducts: number;
  readonly approvedProducts: number;
  readonly rejectedProducts: number;
  readonly blockedProducts: number;
  readonly verifiedSuppliers: number;
  readonly pendingSuppliers: number;
  readonly missingProductDocumentation: number;
}

export function AdminDashboardPage() {
  const [metrics, setMetrics] = useState<DashboardMetrics | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useDocumentMeta({
    title: 'Admin Dashboard | Silly Farms UK',
    description: 'Silly Farms UK administration overview.',
    canonicalPath: '/admin/dashboard',
  });

  useEffect(() => {
    let active = true;
    adminFetch<{ metrics: DashboardMetrics }>('/api/admin/dashboard')
      .then((res) => {
        if (active) setMetrics(res.metrics);
      })
      .catch((err: Error) => {
        if (active) setError(err.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const cards = metrics
    ? [
        { label: 'Total Product Records', value: metrics.totalProducts },
        { label: 'Products Pending Review', value: metrics.pendingReviewProducts },
        { label: 'Approved Internally (Workflow)', value: metrics.approvedProducts },
        { label: 'Products Rejected', value: metrics.rejectedProducts },
        { label: 'Products Blocked', value: metrics.blockedProducts },
        { label: 'Verified Suppliers', value: metrics.verifiedSuppliers },
        { label: 'Pending Supplier Verifications', value: metrics.pendingSuppliers },
        { label: 'Missing Product Documentation', value: metrics.missingProductDocumentation },
      ]
    : [];

  return (
    <AdminLayout breadcrumb="Dashboard">
      <div className="space-y-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-1">
            <h1 className="text-2xl sm:text-3xl font-semibold text-[var(--sf-text-primary)]">
              Compliance &amp; Catalogue Overview
            </h1>
            <p className="text-sm text-[var(--sf-text-secondary)]">
              Database-backed operational metrics. Internal approvals represent workflow decisions only and do not constitute regulatory endorsement.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Link
              to="/admin/products?category=Clothing"
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-[var(--sf-radius-md)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-surface)] px-4 text-xs font-medium text-[var(--sf-text-primary)] hover:bg-[var(--sf-bg-subtle)]"
            >
              <span>Curate Clothing Release</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
            <Link
              to="/admin/compliance"
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-[var(--sf-radius-md)] bg-[var(--sf-accent-primary)] px-4 text-xs font-medium text-white hover:bg-[var(--sf-accent-primary-hover)]"
            >
              <span>Review Queue</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
        </div>

        {error ? (
          <div
            role="alert"
            className="flex items-center gap-2 rounded-[var(--sf-radius-md)] border border-[var(--sf-border-hairline)] bg-[var(--sf-status-blocked-bg)] p-4 text-sm text-[var(--sf-status-blocked)]"
          >
            <ShieldAlert className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
        ) : null}

        {loading ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {Array.from({ length: 8 }).map((_, i) => (
              <Skeleton key={i} className="h-24 w-full" />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {cards.map((card) => (
              <div
                key={card.label}
                className="rounded-[var(--sf-radius-lg)] border border-[var(--sf-border-hairline)] bg-[var(--sf-bg-surface)] p-5 space-y-2"
              >
                <p className="text-xs font-medium text-[var(--sf-text-muted)]">
                  {card.label}
                </p>
                <p className="font-mono text-2xl font-semibold tabular-nums text-[var(--sf-text-primary)]">
                  {card.value}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>
    </AdminLayout>
  );
}
