import { useCallback, useEffect, useState } from 'react';
import { Download, Play, ShieldAlert } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button } from '../../components/ui/Button.tsx';
import { EmptyState } from '../../components/ui/EmptyState.tsx';
import { AdminApiError, adminFetch } from '../../features/admin/adminApi.ts';
import { useAdminAuth } from '../../features/admin/AdminAuthContext.tsx';
import { AdminLayout } from '../../features/admin/AdminLayout.tsx';
import { ImportWorkspaceNav } from '../../features/admin/import/ImportWorkspaceNav.tsx';
import type {
  BatchPreflightSummary,
  ImportBatchSummary,
} from '../../features/admin/import/importTypes.ts';
import { useDocumentMeta } from '../../hooks/useDocumentMeta.ts';

export function AdminImportBatchesPage() {
  const { csrfToken, hasPermission } = useAdminAuth();
  const [batches, setBatches] = useState<readonly ImportBatchSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [preflight, setPreflight] = useState<BatchPreflightSummary | null>(null);
  const [confirmExecute, setConfirmExecute] = useState(false);
  const [executing, setExecuting] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; message: string } | null>(
    null
  );

  useDocumentMeta({
    title: 'Import Batches & Reports | Silly Farms UK Admin',
    description:
      'Review import batch preflight checks, execute into draft/quarantine, and download reconciliation reports.',
    canonicalPath: '/admin/catalogue/import/batches',
  });

  const loadBatches = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminFetch<{ items: ImportBatchSummary[] }>(
        '/api/admin/catalogue-import/batches?page=1&pageSize=30'
      );
      setBatches(res.items);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadBatches();
  }, [loadBatches]);

  const inspectPreflight = async (batchId: string) => {
    setFeedback(null);
    setConfirmExecute(false);
    try {
      const data = await adminFetch<BatchPreflightSummary>(
        `/api/admin/catalogue-import/batches/${batchId}/preflight`
      );
      setPreflight(data);
    } catch (err) {
      setFeedback({
        ok: false,
        message:
          err instanceof AdminApiError
            ? err.message
            : 'Unable to load batch preflight summary.',
      });
    }
  };

  const handleExecuteBatch = async () => {
    if (!preflight) return;
    setExecuting(true);
    setFeedback(null);
    try {
      const res = await adminFetch<{
        importedDraftCount: number;
        blockedCount: number;
        skippedIdempotentCount: number;
      }>(`/api/admin/catalogue-import/batches/${preflight.batch.id}/execute`, {
        method: 'POST',
        csrfToken,
        body: JSON.stringify({ explicitConfirmation: confirmExecute }),
      });
      setFeedback({
        ok: true,
        message: `Batch executed safely: ${res.importedDraftCount} records created in PENDING_REVIEW / PREVIEW_ONLY, ${res.blockedCount} records hard-blocked, ${res.skippedIdempotentCount} skipped cleanly.`,
      });
      await loadBatches();
      await inspectPreflight(preflight.batch.id);
    } catch (err) {
      setFeedback({
        ok: false,
        message:
          err instanceof AdminApiError ? err.message : 'Batch execution failed.',
      });
    } finally {
      setExecuting(false);
    }
  };

  return (
    <AdminLayout breadcrumb="Catalogue Import / Batches">
      <div className="space-y-6">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold text-[var(--sf-text-primary)]">
            Import Batches &amp; Reconciliation Reports
          </h1>
          <p className="text-sm text-[var(--sf-text-secondary)]">
            Inspect batch preflight gates before importing into quarantined draft records, or download auditable CSV/JSON reconciliation reports.
          </p>
        </div>

        <ImportWorkspaceNav />

        {feedback ? (
          <div
            role="status"
            className={`rounded-[var(--sf-radius-md)] border border-[var(--sf-border-hairline)] p-4 text-xs font-medium ${
              feedback.ok
                ? 'bg-[var(--sf-bg-surface)] text-[var(--sf-status-approved)]'
                : 'bg-[var(--sf-status-blocked-bg)] text-[var(--sf-status-blocked)]'
            }`}
          >
            {feedback.message}
          </div>
        ) : null}

        {preflight ? (
          <div className="rounded-[var(--sf-radius-lg)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-surface)] p-6 space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--sf-border-hairline)] pb-4">
              <div>
                <p className="font-mono text-xs text-[var(--sf-text-muted)]">
                  Pre-Import Gate Inspection · {preflight.batch.batchStatus}
                </p>
                <h2 className="text-lg font-semibold">{preflight.batch.batchName}</h2>
              </div>
              <Button variant="outline" size="sm" onClick={() => setPreflight(null)}>
                Close Summary
              </Button>
            </div>

            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4 text-xs">
              <div>
                <p className="text-[var(--sf-text-muted)]">Remaining to Import</p>
                <p className="font-mono text-lg font-semibold tabular-nums">
                  {preflight.summary.resumableRemainingCount}
                </p>
              </div>
              <div>
                <p className="text-[var(--sf-text-muted)]">Duplicate Conflicts</p>
                <p className="font-mono text-lg font-semibold tabular-nums">
                  {preflight.summary.duplicateConflictsCount}
                </p>
              </div>
              <div>
                <p className="text-[var(--sf-text-muted)]">Price / Rights / Info Gaps</p>
                <p className="font-mono text-lg font-semibold tabular-nums">
                  {preflight.summary.priceDiscrepanciesCount} /{' '}
                  {preflight.summary.contentRightsIssuesCount} /{' '}
                  {preflight.summary.missingInformationCount}
                </p>
              </div>
              <div>
                <p className="text-[var(--sf-text-muted)]">Legal Holds / Blocked</p>
                <p className="font-mono text-lg font-semibold tabular-nums text-[var(--sf-status-blocked)]">
                  {preflight.summary.legalHoldsCount} / {preflight.summary.blockedCount}
                </p>
              </div>
            </div>

            {preflight.blockedItems.length > 0 ? (
              <div className="flex items-start gap-2 rounded-[var(--sf-radius-md)] bg-[var(--sf-status-blocked-bg)] p-3 text-xs text-[var(--sf-status-blocked)]">
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>
                  {preflight.blockedItems.length} item(s) flagged with controlled/prohibited classification will remain permanently <span className="font-mono">BLOCKED</span> and never enter live storefront listings.
                </span>
              </div>
            ) : null}

            {hasPermission('products:write') ? (
              <div className="space-y-3 border-t border-[var(--sf-border-hairline)] pt-4">
                <label className="flex items-start gap-2.5 text-xs text-[var(--sf-text-secondary)]">
                  <input
                    type="checkbox"
                    checked={confirmExecute}
                    onChange={(e) => setConfirmExecute(e.target.checked)}
                    className="mt-0.5 h-4 w-4"
                  />
                  <span>
                    I have reviewed duplicate conflicts, missing UK supplier/pricing data, content-rights holds, legal holds, and blocked items. Import non-blocked records strictly into <span className="font-mono">PENDING_REVIEW / PREVIEW_ONLY</span> (never APPROVED or PUBLISHED).
                  </span>
                </label>
                <Button
                  variant="primary"
                  disabled={!confirmExecute || executing}
                  onClick={handleExecuteBatch}
                >
                  <Play className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>
                    {executing
                      ? 'Executing Idempotent Batch...'
                      : 'Confirm & Execute Into Draft / Quarantine'}
                  </span>
                </Button>
              </div>
            ) : null}
          </div>
        ) : null}

        {loading ? (
          <div className="rounded-[var(--sf-radius-lg)] border border-[var(--sf-border-hairline)] bg-[var(--sf-bg-surface)] p-8 text-sm text-[var(--sf-text-muted)]">
            Loading import batches...
          </div>
        ) : batches.length === 0 ? (
          <EmptyState
            title="No import batches yet"
            description="Launch a reference audit or upload a CSV/JSON file from the overview tab."
          />
        ) : (
          <div className="overflow-x-auto rounded-[var(--sf-radius-lg)] border border-[var(--sf-border-hairline)] bg-[var(--sf-bg-surface)]">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[var(--sf-border-hairline)] bg-[var(--sf-bg-canvas)] text-[var(--sf-text-muted)]">
                <tr>
                  <th className="px-4 py-3">Batch</th>
                  <th className="px-4 py-3">Method</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Total</th>
                  <th className="px-4 py-3 text-right">Processed</th>
                  <th className="px-4 py-3 text-right">Drafted</th>
                  <th className="px-4 py-3 text-right">Blocked</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--sf-border-hairline)]">
                {batches.map((b) => (
                  <tr key={b.id} className="hover:bg-[var(--sf-bg-canvas)]/60">
                    <td className="px-4 py-3">
                      <span className="font-semibold text-[var(--sf-text-primary)]">
                        {b.batchName}
                      </span>
                      <span className="block font-mono text-[11px] text-[var(--sf-text-muted)]">
                        {new Date(b.createdAt).toLocaleString('en-GB')}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-mono">{b.importMethod}</td>
                    <td className="px-4 py-3 font-mono">{b.batchStatus}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">
                      {b.totalSourceRecords}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">
                      {b.processedRecords}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">
                      {b.acceptedRecords}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-[var(--sf-status-blocked)]">
                      {b.blockedRecords}
                    </td>
                    <td className="px-4 py-3 text-right space-x-3 whitespace-nowrap">
                      <Link
                        to={`/admin/catalogue/import/review?batchId=${b.id}`}
                        className="font-semibold text-[var(--sf-accent-primary)] hover:underline"
                      >
                        Review Items
                      </Link>
                      <button
                        type="button"
                        onClick={() => inspectPreflight(b.id)}
                        className="font-semibold text-[var(--sf-text-primary)] hover:underline cursor-pointer"
                      >
                        Preflight / Import
                      </button>
                      <a
                        href={`/api/admin/catalogue-import/batches/${b.id}/report?format=csv`}
                        className="inline-flex items-center gap-1 font-semibold text-[var(--sf-text-secondary)] hover:underline"
                      >
                        <Download className="h-3 w-3" aria-hidden="true" />
                        <span>CSV</span>
                      </a>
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
