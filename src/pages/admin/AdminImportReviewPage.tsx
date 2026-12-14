import { useCallback, useEffect, useState } from 'react';
import { Search, ShieldAlert } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { Button } from '../../components/ui/Button.tsx';
import { EmptyState } from '../../components/ui/EmptyState.tsx';
import { AdminApiError, adminFetch } from '../../features/admin/adminApi.ts';
import { useAdminAuth } from '../../features/admin/AdminAuthContext.tsx';
import { AdminLayout } from '../../features/admin/AdminLayout.tsx';
import { ImportWorkspaceNav } from '../../features/admin/import/ImportWorkspaceNav.tsx';
import type { ImportItemRecord } from '../../features/admin/import/importTypes.ts';
import { useDocumentMeta } from '../../hooks/useDocumentMeta.ts';
import { formatMinorGBP } from '../../utils/currency.ts';

export function AdminImportReviewPage() {
  const [searchParams] = useSearchParams();
  const batchIdFilter = searchParams.get('batchId') ?? '';
  const { csrfToken, hasPermission } = useAdminAuth();

  const [query, setQuery] = useState('');
  const [legalFilter, setLegalFilter] = useState('ALL');
  const [priceFilter, setPriceFilter] = useState('ALL');
  const [sort, setSort] = useState<'created-desc' | 'name-asc' | 'name-desc' | 'price-asc' | 'price-desc'>('created-desc');
  const [page, setPage] = useState(1);
  const [items, setItems] = useState<readonly ImportItemRecord[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [selectedItem, setSelectedItem] = useState<ImportItemRecord | null>(null);
  const [feedback, setFeedback] = useState<{ ok: boolean; message: string } | null>(null);

  const [proposedPence, setProposedPence] = useState('');
  const [pricingStatus, setPricingStatus] = useState('PROPOSED');
  const [pricingNotes, setPricingNotes] = useState('');

  const [legalStatus, setLegalStatus] = useState('REQUIRES_LEGAL_REVIEW');
  const [legalBasis, setLegalBasis] = useState('');
  const [legalNotes, setLegalNotes] = useState('');

  const [rightsDecisionMap, setRightsDecisionMap] = useState<
    Record<string, { status: string; ref: string; notes: string; replace: boolean }>
  >({});

  useDocumentMeta({
    title: 'Import Review & Compliance | Silly Farms UK Admin',
    description:
      'Review imported item details, UK GBP pricing proposals, content rights, and mandatory UK legal classification.',
    canonicalPath: '/admin/catalogue/import/review',
  });

  const loadItems = useCallback(async () => {
    setLoading(true);
    const params = new URLSearchParams({
      page: String(page),
      pageSize: '12',
      sort,
    });
    if (batchIdFilter) params.set('batchId', batchIdFilter);
    if (query.trim()) params.set('q', query.trim());
    if (legalFilter !== 'ALL') params.set('legalClassificationStatus', legalFilter);
    if (priceFilter !== 'ALL') params.set('pricingApprovalStatus', priceFilter);

    try {
      const res = await adminFetch<{ items: ImportItemRecord[]; totalCount: number }>(
        `/api/admin/catalogue-import/items?${params.toString()}`
      );
      setItems(res.items);
      setTotalCount(res.totalCount);
      if (selectedItem) {
        const refreshed = res.items.find((i) => i.id === selectedItem.id) ?? null;
        setSelectedItem(refreshed);
      }
    } finally {
      setLoading(false);
    }
  }, [batchIdFilter, query, legalFilter, priceFilter, sort, page]);

  useEffect(() => {
    loadItems();
  }, [loadItems]);

  const openInspector = (item: ImportItemRecord) => {
    setSelectedItem(item);
    setFeedback(null);
    setProposedPence(
      item.proposedUkPriceMinorUnits !== null
        ? String(item.proposedUkPriceMinorUnits)
        : ''
    );
    setPricingStatus(item.pricingApprovalStatus);
    setPricingNotes(item.pricingReviewNotes ?? '');
    setLegalStatus(item.legalClassificationStatus);
    setLegalBasis(item.legalClassificationBasis ?? '');
    setLegalNotes(item.legalReviewNotes ?? '');

    const rMap: Record<string, { status: string; ref: string; notes: string; replace: boolean }> = {};
    for (const r of item.contentRights) {
      rMap[r.id] = {
        status: r.ownershipStatus,
        ref: r.permissionReference ?? '',
        notes: r.permissionNotes ?? '',
        replace: r.replacementRequired,
      };
    }
    setRightsDecisionMap(rMap);
  };

  const handleSavePricing = async () => {
    if (!selectedItem) return;
    setFeedback(null);
    const minorUnits = Number.parseInt(proposedPence, 10);
    if (!Number.isFinite(minorUnits) || minorUnits <= 0) {
      setFeedback({
        ok: false,
        message: 'Enter a valid UK GBP price in minor units (pence), e.g. 2499 for £24.99.',
      });
      return;
    }
    try {
      await adminFetch(`/api/admin/catalogue-import/items/${selectedItem.id}/price-review`, {
        method: 'POST',
        csrfToken,
        body: JSON.stringify({
          proposedUkPriceMinorUnits: minorUnits,
          pricingApprovalStatus: pricingStatus,
          reviewNotes: pricingNotes,
        }),
      });
      setFeedback({ ok: true, message: 'UK GBP pricing decision saved.' });
      await loadItems();
    } catch (err) {
      setFeedback({
        ok: false,
        message: err instanceof AdminApiError ? err.message : 'Unable to save pricing.',
      });
    }
  };

  const handleSaveRights = async (rightsId: string) => {
    const entry = rightsDecisionMap[rightsId];
    if (!entry) return;
    setFeedback(null);
    try {
      await adminFetch(`/api/admin/catalogue-import/rights/${rightsId}/review`, {
        method: 'POST',
        csrfToken,
        body: JSON.stringify({
          ownershipStatus: entry.status,
          permissionReference: entry.ref || null,
          permissionNotes: entry.notes || null,
          replacementRequired: entry.replace,
        }),
      });
      setFeedback({ ok: true, message: 'Content rights decision recorded.' });
      await loadItems();
    } catch (err) {
      setFeedback({
        ok: false,
        message: err instanceof AdminApiError ? err.message : 'Unable to update rights.',
      });
    }
  };

  const handleSaveLegal = async () => {
    if (!selectedItem) return;
    setFeedback(null);
    try {
      await adminFetch(`/api/admin/catalogue-import/items/${selectedItem.id}/legal-review`, {
        method: 'POST',
        csrfToken,
        body: JSON.stringify({
          legalClassificationStatus: legalStatus,
          legalClassificationBasis: legalBasis,
          legalReviewNotes: legalNotes,
        }),
      });
      setFeedback({ ok: true, message: 'Mandatory UK legal classification updated.' });
      await loadItems();
    } catch (err) {
      setFeedback({
        ok: false,
        message:
          err instanceof AdminApiError
            ? err.message
            : 'Unable to save UK legal classification.',
      });
    }
  };

  const totalPages = Math.max(1, Math.ceil(totalCount / 12));

  return (
    <AdminLayout breadcrumb="Catalogue Import / Review">
      <div className="space-y-6">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold text-[var(--sf-text-primary)]">
            Product Pricing, Content Rights &amp; UK Legal Review
          </h1>
          <p className="text-sm text-[var(--sf-text-secondary)]">
            Compare source records against internal mapping, approve UK GBP minor-unit pricing, document content rights, and record human UK legal classification.
          </p>
        </div>

        <ImportWorkspaceNav />

        {/* Search, Filter & Sort Toolbar */}
        <div className="flex flex-wrap items-center gap-3 rounded-[var(--sf-radius-lg)] border border-[var(--sf-border-hairline)] bg-[var(--sf-bg-surface)] p-4">
          <div className="relative flex-1 min-w-[200px]">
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
              placeholder="Search name, category, SKU..."
              className="min-h-[40px] w-full rounded-[var(--sf-radius-md)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-canvas)] pl-9 pr-3 text-sm"
            />
          </div>

          <select
            aria-label="Filter by UK legal status"
            value={legalFilter}
            onChange={(e) => {
              setLegalFilter(e.target.value);
              setPage(1);
            }}
            className="min-h-[40px] rounded-[var(--sf-radius-md)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-canvas)] px-3 text-xs font-medium"
          >
            <option value="ALL">All Legal Statuses</option>
            <option value="UNKNOWN">Unknown</option>
            <option value="REQUIRES_LEGAL_REVIEW">Requires Legal Review</option>
            <option value="VERIFIED_LAWFUL">Verified Lawful</option>
            <option value="CONTROLLED_SUBSTANCE">Controlled Substance</option>
            <option value="PROHIBITED">Prohibited</option>
            <option value="BLOCKED">Blocked</option>
          </select>

          <select
            aria-label="Filter by price review status"
            value={priceFilter}
            onChange={(e) => {
              setPriceFilter(e.target.value);
              setPage(1);
            }}
            className="min-h-[40px] rounded-[var(--sf-radius-md)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-canvas)] px-3 text-xs font-medium"
          >
            <option value="ALL">All Price States</option>
            <option value="PENDING_REVIEW">Price Pending</option>
            <option value="PROPOSED">Proposed GBP</option>
            <option value="APPROVED">GBP Approved</option>
            <option value="REJECTED">Price Rejected</option>
          </select>

          <select
            aria-label="Sort import items"
            value={sort}
            onChange={(e) => setSort(e.target.value as typeof sort)}
            className="min-h-[40px] rounded-[var(--sf-radius-md)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-canvas)] px-3 text-xs font-medium"
          >
            <option value="created-desc">Newest First</option>
            <option value="name-asc">Name A-Z</option>
            <option value="name-desc">Name Z-A</option>
            <option value="price-asc">Source Price Low-High</option>
            <option value="price-desc">Source Price High-Low</option>
          </select>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left Queue Table */}
          <div className={selectedItem ? 'lg:col-span-6' : 'lg:col-span-12'}>
            {loading ? (
              <div className="rounded-[var(--sf-radius-lg)] border border-[var(--sf-border-hairline)] bg-[var(--sf-bg-surface)] p-8 text-sm text-[var(--sf-text-muted)]">
                Loading staged records...
              </div>
            ) : items.length === 0 ? (
              <EmptyState
                title="No staged import records match"
                description="Stage a source audit or file upload first, or clear active filters."
              />
            ) : (
              <div className="overflow-x-auto rounded-[var(--sf-radius-lg)] border border-[var(--sf-border-hairline)] bg-[var(--sf-bg-surface)]">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[var(--sf-border-hairline)] bg-[var(--sf-bg-canvas)] text-[var(--sf-text-muted)]">
                    <tr>
                      <th className="px-4 py-3">Product</th>
                      <th className="px-4 py-3">Source Price</th>
                      <th className="px-4 py-3">UK GBP</th>
                      <th className="px-4 py-3">Rights</th>
                      <th className="px-4 py-3">UK Legal</th>
                      <th className="px-4 py-3 text-right">Inspect</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--sf-border-hairline)]">
                    {items.map((item) => (
                      <tr
                        key={item.id}
                        className={
                          selectedItem?.id === item.id
                            ? 'bg-[var(--sf-accent-sage)]/40'
                            : 'hover:bg-[var(--sf-bg-canvas)]/60'
                        }
                      >
                        <td className="px-4 py-3">
                          <span className="font-medium text-[var(--sf-text-primary)]">
                            {item.sourceProductName}
                          </span>
                          <span className="block font-mono text-[11px] text-[var(--sf-text-muted)]">
                            {item.sourceCategory ?? 'Uncategorised'} · {item.importStatus}
                          </span>
                        </td>
                        <td className="px-4 py-3 font-mono tabular-nums">
                          {item.sourcePriceMinorUnits !== null
                            ? `${item.sourceCurrency ?? ''} ${(item.sourcePriceMinorUnits / 100).toFixed(2)}`
                            : 'N/A'}
                        </td>
                        <td className="px-4 py-3 font-mono tabular-nums">
                          {item.proposedUkPriceMinorUnits !== null
                            ? `${formatMinorGBP(item.proposedUkPriceMinorUnits)} (${item.pricingApprovalStatus})`
                            : item.pricingApprovalStatus}
                        </td>
                        <td className="px-4 py-3 font-mono">{item.contentRightsStatus}</td>
                        <td
                          className={`px-4 py-3 font-mono ${
                            item.legalClassificationStatus === 'CONTROLLED_SUBSTANCE' ||
                            item.legalClassificationStatus === 'BLOCKED' ||
                            item.legalClassificationStatus === 'PROHIBITED'
                              ? 'text-[var(--sf-status-blocked)] font-semibold'
                              : ''
                          }`}
                        >
                          {item.legalClassificationStatus}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => openInspector(item)}
                            className="font-semibold text-[var(--sf-accent-primary)] hover:underline cursor-pointer"
                          >
                            Review
                          </button>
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

          {/* Right Detail Comparison & Governance Panel */}
          {selectedItem ? (
            <div className="lg:col-span-6 space-y-5 rounded-[var(--sf-radius-lg)] border border-[var(--sf-border-hairline)] bg-[var(--sf-bg-surface)] p-6">
              <div className="flex items-start justify-between gap-3 border-b border-[var(--sf-border-hairline)] pb-4">
                <div>
                  <p className="font-mono text-[11px] text-[var(--sf-text-muted)]">
                    Retrieved {new Date(selectedItem.sourceRetrievedAt).toLocaleString('en-GB')} · {selectedItem.sourceRecordKey}
                  </p>
                  <h2 className="text-lg font-semibold text-[var(--sf-text-primary)]">
                    {selectedItem.sourceProductName}
                  </h2>
                  {selectedItem.sourceUrl ? (
                    <p className="font-mono text-[11px] text-[var(--sf-text-secondary)] break-all">
                      Source: {selectedItem.sourceUrl}
                    </p>
                  ) : null}
                </div>
                <Button variant="outline" size="sm" onClick={() => setSelectedItem(null)}>
                  Close
                </Button>
              </div>

              {feedback ? (
                <p
                  role="status"
                  className={`text-xs font-medium ${
                    feedback.ok
                      ? 'text-[var(--sf-status-approved)]'
                      : 'text-[var(--sf-status-blocked)]'
                  }`}
                >
                  {feedback.message}
                </p>
              ) : null}

              {/* Validation & Data Gaps */}
              {selectedItem.validationErrors.length > 0 ? (
                <div className="rounded-[var(--sf-radius-md)] border border-[var(--sf-border-hairline)] bg-[var(--sf-bg-canvas)] p-3 text-xs space-y-1">
                  <p className="font-semibold text-[var(--sf-text-primary)]">
                    Outstanding Data &amp; Compliance Gaps
                  </p>
                  <ul className="list-disc pl-4 space-y-0.5 text-[var(--sf-text-secondary)]">
                    {selectedItem.validationErrors.map((errMsg) => (
                      <li key={errMsg}>{errMsg}</li>
                    ))}
                  </ul>
                </div>
              ) : null}

              {/* Side-by-side Source vs UK Mapped Comparison */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 border-t border-[var(--sf-border-hairline)] pt-4 text-xs">
                <div className="space-y-1">
                  <p className="font-semibold text-[var(--sf-text-primary)]">Source Record</p>
                  <p className="text-[var(--sf-text-secondary)]">
                    Vendor label: {selectedItem.sourceSupplierName ?? 'Missing'}
                  </p>
                  <p className="text-[var(--sf-text-secondary)]">
                    SKU: {selectedItem.sourceSku ?? 'Missing'}
                  </p>
                  <p className="text-[var(--sf-text-secondary)]">
                    Ingredients: {selectedItem.mappedFieldsJson.ingredientsText ?? 'Missing'}
                  </p>
                </div>
                <div className="space-y-1">
                  <p className="font-semibold text-[var(--sf-text-primary)]">UK Internal Candidate</p>
                  <p className="text-[var(--sf-text-secondary)]">
                    Mapped Slug: <span className="font-mono">{selectedItem.mappedFieldsJson.slug}</span>
                  </p>
                  <p className="text-[var(--sf-text-secondary)]">
                    UK Category: {selectedItem.mappedFieldsJson.category}
                  </p>
                  <p className="text-[var(--sf-text-secondary)]">
                    Quality Status: <span className="font-mono">{selectedItem.dataQualityStatus}</span>
                  </p>
                </div>
              </div>

              {/* UK Price Reconciliation */}
              <div className="space-y-3 border-t border-[var(--sf-border-hairline)] pt-4">
                <h3 className="text-sm font-semibold">1. UK GBP Price Reconciliation</h3>
                <p className="text-xs text-[var(--sf-text-secondary)]">
                  Reference source prices are retained untouched in <span className="font-mono">{selectedItem.sourceCurrency ?? 'N/A'}</span>. Authorise a deliberate integer minor-unit GBP price (in pence) below.
                </p>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <input
                    type="number"
                    min={1}
                    aria-label="Proposed UK GBP price in pence"
                    placeholder="GBP minor units (e.g. 2499)"
                    value={proposedPence}
                    onChange={(e) => setProposedPence(e.target.value)}
                    className="min-h-[38px] rounded-[var(--sf-radius-md)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-canvas)] px-3 font-mono text-xs"
                  />
                  <select
                    aria-label="Pricing approval status"
                    value={pricingStatus}
                    onChange={(e) => setPricingStatus(e.target.value)}
                    className="min-h-[38px] rounded-[var(--sf-radius-md)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-canvas)] px-3 text-xs"
                  >
                    <option value="PENDING_REVIEW">PENDING_REVIEW</option>
                    <option value="PROPOSED">PROPOSED</option>
                    <option value="APPROVED">APPROVED</option>
                    <option value="REJECTED">REJECTED</option>
                  </select>
                </div>
                <input
                  value={pricingNotes}
                  onChange={(e) => setPricingNotes(e.target.value)}
                  placeholder="Pricing rationale (min 5 characters)..."
                  className="min-h-[38px] w-full rounded-[var(--sf-radius-md)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-canvas)] px-3 text-xs"
                />
                {hasPermission('products:write') ? (
                  <Button variant="outline" size="sm" onClick={handleSavePricing}>
                    Save UK GBP Price Decision
                  </Button>
                ) : null}
              </div>

              {/* Content Rights Workflow */}
              <div className="space-y-3 border-t border-[var(--sf-border-hairline)] pt-4">
                <h3 className="text-sm font-semibold">
                  2. Image &amp; Content Rights ({selectedItem.contentRights.length})
                </h3>
                {selectedItem.contentRights.length === 0 ? (
                  <p className="text-xs text-[var(--sf-text-muted)]">
                    No external asset references attached.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {selectedItem.contentRights.map((cr) => {
                      const draft = rightsDecisionMap[cr.id];
                      return (
                        <div
                          key={cr.id}
                          className="border-b border-[var(--sf-border-hairline)] pb-3 space-y-2 text-xs"
                        >
                          <p className="font-mono text-[11px] break-all text-[var(--sf-text-secondary)]">
                            {cr.assetType}: {cr.sourceReference}
                          </p>
                          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                            <select
                              aria-label={`Rights status for ${cr.assetType}`}
                              value={draft?.status ?? cr.ownershipStatus}
                              onChange={(e) =>
                                setRightsDecisionMap((prev) => ({
                                  ...prev,
                                  [cr.id]: {
                                    ...prev[cr.id],
                                    status: e.target.value,
                                  },
                                }))
                              }
                              className="min-h-[36px] rounded-[var(--sf-radius-md)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-canvas)] px-2.5 text-xs"
                            >
                              <option value="UNKNOWN">UNKNOWN</option>
                              <option value="OWNED">OWNED</option>
                              <option value="LICENSED">LICENSED</option>
                              <option value="PERMISSION_REQUIRED">PERMISSION_REQUIRED</option>
                              <option value="NOT_AUTHORISED">NOT_AUTHORISED</option>
                              <option value="REJECTED">REJECTED</option>
                            </select>
                            <input
                              value={draft?.ref ?? ''}
                              onChange={(e) =>
                                setRightsDecisionMap((prev) => ({
                                  ...prev,
                                  [cr.id]: { ...prev[cr.id], ref: e.target.value },
                                }))
                              }
                              placeholder="Licence / replacement ref..."
                              className="min-h-[36px] rounded-[var(--sf-radius-md)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-canvas)] px-2.5 text-xs"
                            />
                          </div>
                          {hasPermission('products:write') ? (
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => handleSaveRights(cr.id)}
                            >
                              Update Rights Status
                            </Button>
                          ) : null}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Mandatory UK Legal Classification Review */}
              <div className="space-y-3 border-t border-[var(--sf-border-hairline)] pt-4">
                <div className="flex items-center gap-2">
                  <ShieldAlert
                    className="h-4 w-4 text-[var(--sf-status-blocked)]"
                    aria-hidden="true"
                  />
                  <h3 className="text-sm font-semibold">
                    3. Mandatory UK Product Legal Classification
                  </h3>
                </div>
                <p className="text-xs text-[var(--sf-text-secondary)]">
                  Requires Compliance Reviewer permission. Controlled or prohibited substances are permanently hard-blocked; uncertain botanicals must remain quarantined.
                </p>
                <div className="space-y-2">
                  <select
                    aria-label="UK legal classification status"
                    value={legalStatus}
                    onChange={(e) => setLegalStatus(e.target.value)}
                    className="min-h-[40px] w-full rounded-[var(--sf-radius-md)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-canvas)] px-3 text-xs font-medium"
                  >
                    <option value="UNKNOWN">UNKNOWN</option>
                    <option value="REQUIRES_LEGAL_REVIEW">REQUIRES_LEGAL_REVIEW</option>
                    <option value="VERIFIED_LAWFUL">VERIFIED_LAWFUL (Human Review Only)</option>
                    <option value="CONTROLLED_SUBSTANCE">CONTROLLED_SUBSTANCE (Hard Block)</option>
                    <option value="PROHIBITED">PROHIBITED (Hard Block)</option>
                    <option value="BLOCKED">BLOCKED (Hard Block)</option>
                  </select>

                  <input
                    value={legalBasis}
                    onChange={(e) => setLegalBasis(e.target.value)}
                    placeholder="UK Legal Basis / Statute Reference (e.g. Misuse of Drugs Act / UK Food Law)..."
                    className="min-h-[40px] w-full rounded-[var(--sf-radius-md)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-canvas)] px-3 text-xs"
                  />

                  <textarea
                    rows={3}
                    value={legalNotes}
                    onChange={(e) => setLegalNotes(e.target.value)}
                    placeholder="Documented legal evidence notes (minimum 10 characters)..."
                    className="w-full rounded-[var(--sf-radius-md)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-canvas)] p-3 text-xs"
                  />

                  {hasPermission('compliance:review') ? (
                    <Button variant="primary" size="sm" onClick={handleSaveLegal}>
                      Record UK Legal Classification
                    </Button>
                  ) : (
                    <p className="text-xs text-[var(--sf-text-muted)]">
                      Only Compliance Reviewers or Super Admins can record final UK legal classification decisions.
                    </p>
                  )}
                </div>
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </AdminLayout>
  );
}
