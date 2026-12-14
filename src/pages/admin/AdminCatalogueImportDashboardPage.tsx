import { useCallback, useEffect, useState } from 'react';
import type { ChangeEvent, FormEvent } from 'react';
import { Download, FileUp, Globe, ShieldAlert } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button } from '../../components/ui/Button.tsx';
import { Skeleton } from '../../components/ui/Skeleton.tsx';
import { AdminApiError, adminFetch } from '../../features/admin/adminApi.ts';
import { useAdminAuth } from '../../features/admin/AdminAuthContext.tsx';
import { AdminLayout } from '../../features/admin/AdminLayout.tsx';
import { ImportWorkspaceNav } from '../../features/admin/import/ImportWorkspaceNav.tsx';
import type { ImportDashboardMetrics } from '../../features/admin/import/importTypes.ts';
import { useDocumentMeta } from '../../hooks/useDocumentMeta.ts';

export function AdminCatalogueImportDashboardPage() {
  const { csrfToken, hasPermission } = useAdminAuth();
  const [metrics, setMetrics] = useState<ImportDashboardMetrics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ ok: boolean; message: string } | null>(
    null
  );

  const [auditBatchName, setAuditBatchName] = useState(
    'Silly Farms Reference Source Audit'
  );
  const [auditUrl, setAuditUrl] = useState('https://sillyfarms.co');
  const [auditing, setAuditing] = useState(false);

  const [uploadBatchName, setUploadBatchName] = useState('');
  const [uploadFormat, setUploadFormat] = useState<'CSV' | 'JSON'>('CSV');
  const [uploadCurrency, setUploadCurrency] = useState('USD');
  const [uploadReference, setUploadReference] = useState('manual-catalogue-upload');
  const [uploadContent, setUploadContent] = useState('');
  const [uploading, setUploading] = useState(false);

  useDocumentMeta({
    title: 'Catalogue Import Workspace | Silly Farms UK Admin',
    description:
      'Audit reference sources, stage CSV/JSON files, and govern UK compliance & rights review.',
    canonicalPath: '/admin/catalogue/import',
  });

  const loadMetrics = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminFetch<{ metrics: ImportDashboardMetrics }>(
        '/api/admin/catalogue-import/dashboard'
      );
      setMetrics(res.metrics);
    } catch (err) {
      setError(
        err instanceof AdminApiError
          ? err.message
          : 'Unable to load catalogue import metrics.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadMetrics();
  }, [loadMetrics]);

  const handleRunSourceAudit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setAuditing(true);
    setFeedback(null);
    try {
      const res = await adminFetch<{
        batch: { id: string; batchName: string; totalSourceRecords: number };
        auditSummary: {
          sitemapProductUrlsCount: number;
          discoveredCoaPdfCount: number;
          retrievedProductsCount: number;
        };
      }>('/api/admin/catalogue-import/audit-source', {
        method: 'POST',
        csrfToken,
        body: JSON.stringify({
          batchName: auditBatchName.trim(),
          sourceWebsite: auditUrl.trim(),
        }),
      });
      setFeedback({
        ok: true,
        message: `Staged "${res.batch.batchName}": ${res.auditSummary.retrievedProductsCount} source products (${res.auditSummary.sitemapProductUrlsCount} sitemap URLs, ${res.auditSummary.discoveredCoaPdfCount} COA PDF refs) placed in staging review.`,
      });
      await loadMetrics();
    } catch (err) {
      setFeedback({
        ok: false,
        message:
          err instanceof AdminApiError ? err.message : 'Reference source audit failed.',
      });
    } finally {
      setAuditing(false);
    }
  };

  const handleFileSelected = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setUploadContent(text);
    setUploadReference(file.name);
    if (!uploadBatchName.trim()) {
      setUploadBatchName(`Import: ${file.name}`);
    }
    if (file.name.toLowerCase().endsWith('.json')) {
      setUploadFormat('JSON');
    } else if (file.name.toLowerCase().endsWith('.csv')) {
      setUploadFormat('CSV');
    }
  };

  const handleUploadSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setUploading(true);
    setFeedback(null);
    try {
      const res = await adminFetch<{
        batch: { batchName: string; totalSourceRecords: number };
        parseErrors: string[];
      }>('/api/admin/catalogue-import/upload', {
        method: 'POST',
        csrfToken,
        body: JSON.stringify({
          batchName: uploadBatchName.trim(),
          sourceWebsite: 'https://sillyfarms.co',
          sourceReference: uploadReference.trim(),
          format: uploadFormat,
          rawContent: uploadContent,
          defaultCurrency: uploadCurrency.trim().toUpperCase(),
        }),
      });
      setFeedback({
        ok: true,
        message: `Staged "${res.batch.batchName}" with ${res.batch.totalSourceRecords} records into review (${res.parseErrors.length} row warnings).`,
      });
      setUploadContent('');
      setUploadBatchName('');
      await loadMetrics();
    } catch (err) {
      setFeedback({
        ok: false,
        message:
          err instanceof AdminApiError ? err.message : 'Failed to parse upload.',
      });
    } finally {
      setUploading(false);
    }
  };

  const metricCards = metrics
    ? [
        { label: 'Total Discovered Records', value: metrics.totalDiscoveredRecords },
        { label: 'Records Processed', value: metrics.recordsProcessed },
        { label: 'Products Awaiting Mapping', value: metrics.awaitingMapping },
        { label: 'Potential Duplicates', value: metrics.potentialDuplicates },
        { label: 'Requiring Price Review', value: metrics.requiringPriceReview },
        { label: 'Requiring Documentation', value: metrics.requiringDocumentation },
        {
          label: 'Awaiting Content-Rights Review',
          value: metrics.awaitingContentRightsReview,
        },
        { label: 'Requiring Legal Review', value: metrics.requiringLegalReview },
        { label: 'Blocked Products', value: metrics.blockedProducts },
        { label: 'Imported Draft Records', value: metrics.importedDraftRecords },
      ]
    : [];

  return (
    <AdminLayout breadcrumb="Catalogue Import">
      <div className="space-y-8">
        <div className="space-y-1">
          <h1 className="text-2xl sm:text-3xl font-semibold text-[var(--sf-text-primary)]">
            Catalogue Import &amp; Reconciliation
          </h1>
          <p className="text-sm text-[var(--sf-text-secondary)]">
            Stage external audit discoveries, CSV/JSON files, duplicate reconciliations, UK GBP pricing proposals, content-rights checks, and mandatory UK legal classification before draft ingestion. No imported item is ever automatically approved or published.
          </p>
        </div>

        <ImportWorkspaceNav />

        {error ? (
          <div
            role="alert"
            className="flex items-center gap-2 rounded-[var(--sf-radius-md)] border border-[var(--sf-border-hairline)] bg-[var(--sf-status-blocked-bg)] p-4 text-sm text-[var(--sf-status-blocked)]"
          >
            <ShieldAlert className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
        ) : null}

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

        {loading ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {Array.from({ length: 10 }).map((_, i) => (
              <Skeleton key={i} className="h-24 w-full" />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {metricCards.map((card) => (
              <div
                key={card.label}
                className="rounded-[var(--sf-radius-lg)] border border-[var(--sf-border-hairline)] bg-[var(--sf-bg-surface)] p-4 space-y-1.5"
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

        {hasPermission('products:write') ? (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {/* Reference Source Audit */}
            <form
              onSubmit={handleRunSourceAudit}
              className="rounded-[var(--sf-radius-lg)] border border-[var(--sf-border-hairline)] bg-[var(--sf-bg-surface)] p-6 space-y-4"
            >
              <div className="flex items-center gap-2">
                <Globe
                  className="h-4 w-4 text-[var(--sf-accent-primary)]"
                  aria-hidden="true"
                />
                <h2 className="text-base font-semibold">
                  1. Reference Source Audit &amp; Discovery
                </h2>
              </div>
              <p className="text-xs text-[var(--sf-text-secondary)]">
                Respects <span className="font-mono">robots.txt</span> and inspects public sitemaps and <span className="font-mono">/products.json</span> on the approved reference domain. Records retrieved metadata in staging without copying marketing descriptions or hotlinking images.
              </p>

              <div className="space-y-1.5">
                <label htmlFor="audit-batch-name" className="block text-xs font-semibold">
                  Batch Name
                </label>
                <input
                  id="audit-batch-name"
                  required
                  value={auditBatchName}
                  onChange={(e) => setAuditBatchName(e.target.value)}
                  className="min-h-[40px] w-full rounded-[var(--sf-radius-md)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-canvas)] px-3 text-sm"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="audit-url" className="block text-xs font-semibold">
                  Approved Reference Origin
                </label>
                <input
                  id="audit-url"
                  required
                  type="url"
                  value={auditUrl}
                  onChange={(e) => setAuditUrl(e.target.value)}
                  className="min-h-[40px] w-full rounded-[var(--sf-radius-md)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-canvas)] px-3 font-mono text-xs"
                />
              </div>

              <Button type="submit" variant="primary" disabled={auditing}>
                {auditing ? 'Auditing Public Source...' : 'Run Public Source Audit & Stage'}
              </Button>
            </form>

            {/* CSV / JSON Upload */}
            <form
              onSubmit={handleUploadSubmit}
              className="rounded-[var(--sf-radius-lg)] border border-[var(--sf-border-hairline)] bg-[var(--sf-bg-surface)] p-6 space-y-4"
            >
              <div className="flex items-center gap-2">
                <FileUp
                  className="h-4 w-4 text-[var(--sf-accent-primary)]"
                  aria-hidden="true"
                />
                <h2 className="text-base font-semibold">
                  2. Controlled CSV / JSON Batch Upload
                </h2>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="sm:col-span-2 space-y-1">
                  <label htmlFor="up-batch-name" className="block text-xs font-semibold">
                    Batch Name
                  </label>
                  <input
                    id="up-batch-name"
                    required
                    value={uploadBatchName}
                    onChange={(e) => setUploadBatchName(e.target.value)}
                    placeholder="e.g. UK Botanical Batch Q2"
                    className="min-h-[40px] w-full rounded-[var(--sf-radius-md)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-canvas)] px-3 text-sm"
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="up-format" className="block text-xs font-semibold">
                    Format
                  </label>
                  <select
                    id="up-format"
                    value={uploadFormat}
                    onChange={(e) => setUploadFormat(e.target.value as 'CSV' | 'JSON')}
                    className="min-h-[40px] w-full rounded-[var(--sf-radius-md)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-canvas)] px-3 text-xs font-medium"
                  >
                    <option value="CSV">CSV</option>
                    <option value="JSON">JSON</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label htmlFor="up-currency" className="block text-xs font-semibold">
                    Default Source Currency
                  </label>
                  <input
                    id="up-currency"
                    value={uploadCurrency}
                    onChange={(e) => setUploadCurrency(e.target.value)}
                    className="min-h-[40px] w-full rounded-[var(--sf-radius-md)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-canvas)] px-3 font-mono text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="up-file" className="block text-xs font-semibold">
                    Select File (.csv or .json)
                  </label>
                  <input
                    id="up-file"
                    type="file"
                    accept=".csv,.json,text/csv,application/json"
                    onChange={handleFileSelected}
                    className="min-h-[40px] w-full rounded-[var(--sf-radius-md)] border border-[var(--sf-border-hairline)] bg-[var(--sf-bg-canvas)] px-2.5 py-2 text-xs"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label htmlFor="up-content" className="block text-xs font-semibold">
                  Raw CSV or JSON Payload
                </label>
                <textarea
                  id="up-content"
                  rows={4}
                  required
                  value={uploadContent}
                  onChange={(e) => setUploadContent(e.target.value)}
                  placeholder="Paste CSV rows (title,category,sku,price,currency) or Shopify/JSON products array..."
                  className="w-full rounded-[var(--sf-radius-md)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-canvas)] p-3 font-mono text-xs"
                />
              </div>

              <Button type="submit" variant="primary" disabled={uploading}>
                {uploading ? 'Parsing & Staging...' : 'Stage File into Import Queue'}
              </Button>
            </form>
          </div>
        ) : null}

        {/* Recent Batches */}
        <div className="rounded-[var(--sf-radius-lg)] border border-[var(--sf-border-hairline)] bg-[var(--sf-bg-surface)] overflow-x-auto">
          <div className="flex items-center justify-between border-b border-[var(--sf-border-hairline)] px-5 py-4">
            <h2 className="text-base font-semibold">Recent Import Batches</h2>
            <Link
              to="/admin/catalogue/import/batches"
              className="text-xs font-semibold text-[var(--sf-accent-primary)] hover:underline"
            >
              Manage All Batches
            </Link>
          </div>
          {!metrics || metrics.recentBatches.length === 0 ? (
            <p className="p-6 text-sm text-[var(--sf-text-muted)]">
              No import batches staged yet. Run a source audit or upload a CSV/JSON batch above.
            </p>
          ) : (
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[var(--sf-border-hairline)] bg-[var(--sf-bg-canvas)] text-[var(--sf-text-muted)]">
                <tr>
                  <th className="px-4 py-3">Batch Name</th>
                  <th className="px-4 py-3">Method</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Discovered</th>
                  <th className="px-4 py-3 text-right">Duplicates</th>
                  <th className="px-4 py-3 text-right">Blocked</th>
                  <th className="px-4 py-3 text-right">Drafted</th>
                  <th className="px-4 py-3 text-right">Report</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--sf-border-hairline)]">
                {metrics.recentBatches.map((batch) => (
                  <tr key={batch.id} className="hover:bg-[var(--sf-bg-canvas)]/60">
                    <td className="px-4 py-3 font-medium text-[var(--sf-text-primary)]">
                      <Link
                        to={`/admin/catalogue/import/review?batchId=${batch.id}`}
                        className="hover:underline"
                      >
                        {batch.batchName}
                      </Link>
                      <span className="block font-mono text-[11px] text-[var(--sf-text-muted)]">
                        {batch.sourceWebsite}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-mono">{batch.importMethod}</td>
                    <td className="px-4 py-3 font-mono">{batch.batchStatus}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">
                      {batch.totalSourceRecords}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">
                      {batch.duplicateRecords}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-[var(--sf-status-blocked)]">
                      {batch.blockedRecords}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">
                      {batch.acceptedRecords}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <a
                        href={`/api/admin/catalogue-import/batches/${batch.id}/report?format=csv`}
                        className="inline-flex items-center gap-1 font-semibold text-[var(--sf-accent-primary)] hover:underline"
                      >
                        <Download className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>CSV</span>
                      </a>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </AdminLayout>
  );
}
