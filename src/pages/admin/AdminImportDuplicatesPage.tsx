import { useCallback, useEffect, useState } from 'react';
import { Button } from '../../components/ui/Button.tsx';
import { EmptyState } from '../../components/ui/EmptyState.tsx';
import { AdminApiError, adminFetch } from '../../features/admin/adminApi.ts';
import { useAdminAuth } from '../../features/admin/AdminAuthContext.tsx';
import { AdminLayout } from '../../features/admin/AdminLayout.tsx';
import { ImportWorkspaceNav } from '../../features/admin/import/ImportWorkspaceNav.tsx';
import type { ImportItemRecord } from '../../features/admin/import/importTypes.ts';
import { useDocumentMeta } from '../../hooks/useDocumentMeta.ts';

export function AdminImportDuplicatesPage() {
  const { csrfToken, hasPermission } = useAdminAuth();
  const [matchFilter, setMatchFilter] = useState('ALL');
  const [items, setItems] = useState<readonly ImportItemRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [confirmOverwrite, setConfirmOverwrite] = useState<Record<string, boolean>>({});
  const [targetIds, setTargetIds] = useState<Record<string, string>>({});
  const [feedback, setFeedback] = useState<{ ok: boolean; message: string } | null>(
    null
  );

  useDocumentMeta({
    title: 'Duplicates & Variant Reconciliation | Silly Farms UK Admin',
    description:
      'Review duplicate groups, variant conflicts, packaging differences, and confirm manual merges.',
    canonicalPath: '/admin/catalogue/import/duplicates',
  });

  const loadDuplicates = useCallback(async () => {
    setLoading(true);
    const params = new URLSearchParams({
      page: '1',
      pageSize: '30',
      sort: 'name-asc',
    });
    if (matchFilter !== 'ALL') params.set('matchStatus', matchFilter);

    try {
      const res = await adminFetch<{ items: ImportItemRecord[] }>(
        `/api/admin/catalogue-import/items?${params.toString()}`
      );
      setItems(res.items);
    } finally {
      setLoading(false);
    }
  }, [matchFilter]);

  useEffect(() => {
    loadDuplicates();
  }, [loadDuplicates]);

  const handleResolveDuplicate = async (
    item: ImportItemRecord,
    decision: 'CREATE_NEW' | 'MERGE_INTO_EXISTING' | 'SKIP_DUPLICATE'
  ) => {
    setFeedback(null);
    try {
      await adminFetch(`/api/admin/catalogue-import/items/${item.id}/resolve-duplicate`, {
        method: 'POST',
        csrfToken,
        body: JSON.stringify({
          decision,
          targetProductId:
            decision === 'MERGE_INTO_EXISTING'
              ? targetIds[item.id] || item.mappedProductId || null
              : null,
          confirmOverwriteVerifiedFields: Boolean(confirmOverwrite[item.id]),
        }),
      });
      setFeedback({
        ok: true,
        message: `Duplicate resolution "${decision}" recorded for "${item.sourceProductName}".`,
      });
      await loadDuplicates();
    } catch (err) {
      setFeedback({
        ok: false,
        message:
          err instanceof AdminApiError
            ? err.message
            : 'Unable to record duplicate decision.',
      });
    }
  };

  const handleReconcileVariant = async (
    variantId: string,
    reconciliationStatus: string
  ) => {
    setFeedback(null);
    try {
      await adminFetch(`/api/admin/catalogue-import/variants/${variantId}`, {
        method: 'PATCH',
        csrfToken,
        body: JSON.stringify({ reconciliationStatus }),
      });
      setFeedback({
        ok: true,
        message: `Variant updated to ${reconciliationStatus}.`,
      });
      await loadDuplicates();
    } catch (err) {
      setFeedback({
        ok: false,
        message:
          err instanceof AdminApiError ? err.message : 'Unable to update variant.',
      });
    }
  };

  return (
    <AdminLayout breadcrumb="Catalogue Import / Duplicates">
      <div className="space-y-6">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold text-[var(--sf-text-primary)]">
            Duplicate Detection &amp; Variant Reconciliation
          </h1>
          <p className="text-sm text-[var(--sf-text-secondary)]">
            Uncertain duplicate matches and variant conflicts never merge automatically. Review matched groups and explicitly confirm before merging into any existing product.
          </p>
        </div>

        <ImportWorkspaceNav />

        <div className="flex flex-wrap items-center gap-3 rounded-[var(--sf-radius-lg)] border border-[var(--sf-border-hairline)] bg-[var(--sf-bg-surface)] p-4">
          <select
            aria-label="Filter duplicate match category"
            value={matchFilter}
            onChange={(e) => setMatchFilter(e.target.value)}
            className="min-h-[40px] rounded-[var(--sf-radius-md)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-canvas)] px-3 text-xs font-medium"
          >
            <option value="ALL">All Match Types</option>
            <option value="EXACT_MATCH">EXACT_MATCH</option>
            <option value="POTENTIAL_MATCH">POTENTIAL_MATCH</option>
            <option value="SIMILAR_PRODUCT">SIMILAR_PRODUCT</option>
            <option value="VARIANT_CONFLICT">VARIANT_CONFLICT</option>
            <option value="DIFFERENT_PACKAGING">DIFFERENT_PACKAGING</option>
            <option value="CONFLICTING_RECORDS">CONFLICTING_RECORDS</option>
            <option value="MERGED">MERGED</option>
            <option value="NEW_PRODUCT">NEW_PRODUCT</option>
          </select>
        </div>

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
          <div className="rounded-[var(--sf-radius-lg)] border border-[var(--sf-border-hairline)] bg-[var(--sf-bg-surface)] p-8 text-sm text-[var(--sf-text-muted)]">
            Loading duplicate and variant groups...
          </div>
        ) : items.length === 0 ? (
          <EmptyState
            title="No duplicate or staged items in view"
            description="Adjust the duplicate match filter or stage a new import batch."
          />
        ) : (
          <div className="space-y-4">
            {items.map((item) => (
              <div
                key={item.id}
                className="rounded-[var(--sf-radius-lg)] border border-[var(--sf-border-hairline)] bg-[var(--sf-bg-surface)] p-5 space-y-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--sf-border-hairline)] pb-3">
                  <div>
                    <p className="font-mono text-[11px] text-[var(--sf-text-muted)]">
                      Match: {item.matchStatus} · Decision: {item.duplicateResolutionDecision}{' '}
                      {item.duplicateGroupKey ? `· Group: ${item.duplicateGroupKey}` : ''}
                    </p>
                    <h2 className="text-base font-semibold text-[var(--sf-text-primary)]">
                      {item.sourceProductName}
                    </h2>
                  </div>
                  {hasPermission('products:write') ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => handleResolveDuplicate(item, 'CREATE_NEW')}
                      >
                        Keep as New Product
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => handleResolveDuplicate(item, 'SKIP_DUPLICATE')}
                      >
                        Skip Duplicate
                      </Button>
                    </div>
                  ) : null}
                </div>

                {/* Variant Reconciliation Table */}
                {item.variants.length > 0 ? (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-[var(--sf-border-hairline)] text-[var(--sf-text-muted)]">
                        <tr>
                          <th className="py-2 pr-3">Variant Name</th>
                          <th className="py-2 pr-3">Source SKU</th>
                          <th className="py-2 pr-3">Pack Size</th>
                          <th className="py-2 pr-3">Source Price</th>
                          <th className="py-2 pr-3">Reconciliation Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--sf-border-hairline)]">
                        {item.variants.map((v) => (
                          <tr key={v.id}>
                            <td className="py-2 pr-3 font-medium">{v.sourceVariantName}</td>
                            <td className="py-2 pr-3 font-mono">{v.sourceSku ?? 'Missing'}</td>
                            <td className="py-2 pr-3">{v.sourcePackSize ?? 'N/A'}</td>
                            <td className="py-2 pr-3 font-mono tabular-nums">
                              {v.sourcePriceMinorUnits !== null
                                ? `${v.sourceCurrency ?? ''} ${(v.sourcePriceMinorUnits / 100).toFixed(2)}`
                                : 'N/A'}
                            </td>
                            <td className="py-2 pr-3">
                              {hasPermission('products:write') ? (
                                <select
                                  aria-label={`Variant status for ${v.sourceVariantName}`}
                                  value={v.reconciliationStatus}
                                  onChange={(e) =>
                                    handleReconcileVariant(v.id, e.target.value)
                                  }
                                  className="min-h-[32px] rounded-[var(--sf-radius-sm)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-canvas)] px-2 text-xs font-mono"
                                >
                                  <option value="UNRECONCILED">UNRECONCILED</option>
                                  <option value="CREATE_NEW_VARIANT">CREATE_NEW_VARIANT</option>
                                  <option value="MATCHED_EXISTING">MATCHED_EXISTING</option>
                                  <option value="VARIANT_CONFLICT">VARIANT_CONFLICT</option>
                                  <option value="PACKAGING_DIFFERENCE">PACKAGING_DIFFERENCE</option>
                                  <option value="EXCLUDED">EXCLUDED</option>
                                </select>
                              ) : (
                                <span className="font-mono">{v.reconciliationStatus}</span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : null}

                {hasPermission('products:write') ? (
                  <div className="flex flex-wrap items-center gap-3 border-t border-[var(--sf-border-hairline)] pt-3 text-xs">
                    <input
                      value={targetIds[item.id] ?? item.mappedProductId ?? ''}
                      onChange={(e) =>
                        setTargetIds((prev) => ({ ...prev, [item.id]: e.target.value }))
                      }
                      placeholder="Existing Target Product UUID (optional for merge)"
                      className="min-h-[36px] min-w-[260px] rounded-[var(--sf-radius-md)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-canvas)] px-3 font-mono text-xs"
                    />
                    <label className="flex items-center gap-2 text-[var(--sf-text-secondary)]">
                      <input
                        type="checkbox"
                        checked={Boolean(confirmOverwrite[item.id])}
                        onChange={(e) =>
                          setConfirmOverwrite((prev) => ({
                            ...prev,
                            [item.id]: e.target.checked,
                          }))
                        }
                        className="h-4 w-4"
                      />
                      <span>Confirm merge into verified product</span>
                    </label>
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={() => handleResolveDuplicate(item, 'MERGE_INTO_EXISTING')}
                    >
                      Merge Into Existing
                    </Button>
                  </div>
                ) : null}
              </div>
            ))}
          </div>
        )}
      </div>
    </AdminLayout>
  );
}
