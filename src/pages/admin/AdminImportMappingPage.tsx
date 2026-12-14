import { useCallback, useEffect, useState } from 'react';
import { Button } from '../../components/ui/Button.tsx';
import { EmptyState } from '../../components/ui/EmptyState.tsx';
import { AdminApiError, adminFetch } from '../../features/admin/adminApi.ts';
import { useAdminAuth } from '../../features/admin/AdminAuthContext.tsx';
import { AdminLayout } from '../../features/admin/AdminLayout.tsx';
import { ImportWorkspaceNav } from '../../features/admin/import/ImportWorkspaceNav.tsx';
import type {
  ImportBatchSummary,
  ImportItemRecord,
} from '../../features/admin/import/importTypes.ts';
import { useDocumentMeta } from '../../hooks/useDocumentMeta.ts';

export function AdminImportMappingPage() {
  const { csrfToken, hasPermission } = useAdminAuth();
  const [batches, setBatches] = useState<readonly ImportBatchSummary[]>([]);
  const [selectedBatchId, setSelectedBatchId] = useState('');
  const [items, setItems] = useState<readonly ImportItemRecord[]>([]);
  const [categoryMapJson, setCategoryMapJson] = useState('{}');
  const [applyCategoryToStaged, setApplyCategoryToStaged] = useState(true);
  const [editingItem, setEditingItem] = useState<ImportItemRecord | null>(null);
  const [mapName, setMapName] = useState('');
  const [mapSlug, setMapSlug] = useState('');
  const [mapCategory, setMapCategory] = useState('');
  const [mapSku, setMapSku] = useState('');
  const [mapIngredients, setMapIngredients] = useState('');
  const [mapInternalDesc, setMapInternalDesc] = useState('');
  const [feedback, setFeedback] = useState<{ ok: boolean; message: string } | null>(
    null
  );

  useDocumentMeta({
    title: 'Field Mapping Workspace | Silly Farms UK Admin',
    description:
      'Inspect and configure source-to-UK catalogue field mappings without promoting unverified guesses.',
    canonicalPath: '/admin/catalogue/import/mapping',
  });

  const loadData = useCallback(async () => {
    const batchRes = await adminFetch<{ items: ImportBatchSummary[] }>(
      '/api/admin/catalogue-import/batches?page=1&pageSize=20'
    );
    setBatches(batchRes.items);
    const activeBatch =
      batchRes.items.find((b) => b.id === selectedBatchId) ?? batchRes.items[0];
    if (activeBatch) {
      setSelectedBatchId(activeBatch.id);
      setCategoryMapJson(
        JSON.stringify(activeBatch.mappingConfigJson.defaultCategoryMap, null, 2)
      );
      const itemRes = await adminFetch<{ items: ImportItemRecord[] }>(
        `/api/admin/catalogue-import/items?batchId=${activeBatch.id}&page=1&pageSize=30`
      );
      setItems(itemRes.items);
    } else {
      setItems([]);
    }
  }, [selectedBatchId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleSaveBatchConfig = async () => {
    const activeBatch = batches.find((b) => b.id === selectedBatchId);
    if (!activeBatch) return;
    setFeedback(null);
    try {
      const parsedMap = JSON.parse(categoryMapJson) as Record<string, string>;
      await adminFetch(
        `/api/admin/catalogue-import/batches/${activeBatch.id}/mapping-config`,
        {
          method: 'PATCH',
          csrfToken,
          body: JSON.stringify({
            sourceFieldToInternalField:
              activeBatch.mappingConfigJson.sourceFieldToInternalField,
            defaultCategoryMap: parsedMap,
            preserveOriginalPayload: true,
            applyToStagedItems: applyCategoryToStaged,
          }),
        }
      );
      setFeedback({ ok: true, message: 'Batch mapping template saved.' });
      await loadData();
    } catch (err) {
      setFeedback({
        ok: false,
        message:
          err instanceof AdminApiError
            ? err.message
            : 'Invalid JSON or unable to save batch mapping configuration.',
      });
    }
  };

  const openItemMapper = (item: ImportItemRecord) => {
    setEditingItem(item);
    setMapName(item.mappedFieldsJson.name ?? item.sourceProductName);
    setMapSlug(item.mappedFieldsJson.slug ?? item.sourceRecordKey);
    setMapCategory(item.mappedFieldsJson.category ?? '');
    setMapSku(item.mappedFieldsJson.sku ?? item.sourceSku ?? '');
    setMapIngredients(item.mappedFieldsJson.ingredientsText ?? '');
    setMapInternalDesc(item.mappedFieldsJson.internalDescription ?? '');
  };

  const handleSaveItemMapping = async () => {
    if (!editingItem) return;
    setFeedback(null);
    try {
      await adminFetch(
        `/api/admin/catalogue-import/items/${editingItem.id}/mapping`,
        {
          method: 'PATCH',
          csrfToken,
          body: JSON.stringify({
            name: mapName.trim(),
            slug: mapSlug.trim(),
            category: mapCategory.trim(),
            sku: mapSku.trim() || undefined,
            ingredientsText: mapIngredients.trim() || null,
            internalDescription: mapInternalDesc.trim(),
          }),
        }
      );
      setFeedback({ ok: true, message: 'Item field mapping saved.' });
      setEditingItem(null);
      await loadData();
    } catch (err) {
      setFeedback({
        ok: false,
        message:
          err instanceof AdminApiError ? err.message : 'Unable to save item mapping.',
      });
    }
  };

  return (
    <AdminLayout breadcrumb="Catalogue Import / Mapping">
      <div className="space-y-6">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold text-[var(--sf-text-primary)]">
            Configurable Product Field Mapping
          </h1>
          <p className="text-sm text-[var(--sf-text-secondary)]">
            Inspect source provenance and manually correct mapped names, UK categories, slugs, SKUs, and internal notes. Reference marketing descriptions are never promoted to public storefront copy.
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

        {batches.length === 0 ? (
          <EmptyState
            title="No staged import batches"
            description="Create a source audit or CSV/JSON upload batch to configure field mappings."
          />
        ) : (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Batch Mapping Template */}
            <div className="lg:col-span-5 rounded-[var(--sf-radius-lg)] border border-[var(--sf-border-hairline)] bg-[var(--sf-bg-surface)] p-5 space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="map-batch-select" className="block text-xs font-semibold">
                  Active Import Batch
                </label>
                <select
                  id="map-batch-select"
                  value={selectedBatchId}
                  onChange={(e) => setSelectedBatchId(e.target.value)}
                  className="min-h-[40px] w-full rounded-[var(--sf-radius-md)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-canvas)] px-3 text-xs font-medium"
                >
                  {batches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.batchName} ({b.totalSourceRecords})
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="cat-map-json" className="block text-xs font-semibold">
                  Source Category &rarr; UK Category Map (JSON)
                </label>
                <textarea
                  id="cat-map-json"
                  rows={7}
                  value={categoryMapJson}
                  onChange={(e) => setCategoryMapJson(e.target.value)}
                  className="w-full rounded-[var(--sf-radius-md)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-canvas)] p-3 font-mono text-xs"
                />
              </div>

              <label className="flex items-center gap-2 text-xs text-[var(--sf-text-secondary)]">
                <input
                  type="checkbox"
                  checked={applyCategoryToStaged}
                  onChange={(e) => setApplyCategoryToStaged(e.target.checked)}
                  className="h-4 w-4"
                />
                <span>Re-apply category mapping to currently staged items</span>
              </label>

              {hasPermission('products:write') ? (
                <Button variant="primary" size="sm" onClick={handleSaveBatchConfig}>
                  Save Mapping Configuration
                </Button>
              ) : null}
            </div>

            {/* Per-Item Mapping List & Editor */}
            <div className="lg:col-span-7 space-y-4">
              {editingItem ? (
                <div className="rounded-[var(--sf-radius-lg)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-surface)] p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="text-base font-semibold">
                      Edit Mapping: {editingItem.sourceProductName}
                    </h2>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setEditingItem(null)}
                    >
                      Cancel
                    </Button>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 text-xs">
                    <input
                      aria-label="Mapped name"
                      value={mapName}
                      onChange={(e) => setMapName(e.target.value)}
                      placeholder="Product Name"
                      className="min-h-[38px] rounded-[var(--sf-radius-md)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-canvas)] px-3"
                    />
                    <input
                      aria-label="Mapped slug"
                      value={mapSlug}
                      onChange={(e) => setMapSlug(e.target.value)}
                      placeholder="URL Slug"
                      className="min-h-[38px] rounded-[var(--sf-radius-md)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-canvas)] px-3 font-mono"
                    />
                    <input
                      aria-label="Mapped category"
                      value={mapCategory}
                      onChange={(e) => setMapCategory(e.target.value)}
                      placeholder="UK Category"
                      className="min-h-[38px] rounded-[var(--sf-radius-md)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-canvas)] px-3"
                    />
                    <input
                      aria-label="Mapped SKU"
                      value={mapSku}
                      onChange={(e) => setMapSku(e.target.value)}
                      placeholder="UK SKU Reference"
                      className="min-h-[38px] rounded-[var(--sf-radius-md)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-canvas)] px-3 font-mono"
                    />
                  </div>
                  <input
                    aria-label="Ingredients text"
                    value={mapIngredients}
                    onChange={(e) => setMapIngredients(e.target.value)}
                    placeholder="Observed source ingredients..."
                    className="min-h-[38px] w-full rounded-[var(--sf-radius-md)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-canvas)] px-3 text-xs"
                  />
                  <textarea
                    rows={3}
                    aria-label="Internal drafting notes"
                    value={mapInternalDesc}
                    onChange={(e) => setMapInternalDesc(e.target.value)}
                    placeholder="Internal provenance and specification notes..."
                    className="w-full rounded-[var(--sf-radius-md)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-canvas)] p-3 text-xs"
                  />

                  <Button variant="primary" size="sm" onClick={handleSaveItemMapping}>
                    Save Item Field Mapping
                  </Button>
                </div>
              ) : null}

              <div className="overflow-x-auto rounded-[var(--sf-radius-lg)] border border-[var(--sf-border-hairline)] bg-[var(--sf-bg-surface)]">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[var(--sf-border-hairline)] bg-[var(--sf-bg-canvas)] text-[var(--sf-text-muted)]">
                    <tr>
                      <th className="px-4 py-3">Source Name</th>
                      <th className="px-4 py-3">Mapped UK Category</th>
                      <th className="px-4 py-3">SKU</th>
                      <th className="px-4 py-3">Quality</th>
                      <th className="px-4 py-3 text-right">Edit</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--sf-border-hairline)]">
                    {items.map((item) => (
                      <tr key={item.id} className="hover:bg-[var(--sf-bg-canvas)]/60">
                        <td className="px-4 py-3 font-medium">
                          {item.mappedFieldsJson.name ?? item.sourceProductName}
                          <span className="block font-mono text-[11px] text-[var(--sf-text-muted)]">
                            {item.mappedFieldsJson.slug}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          {item.mappedFieldsJson.category ?? 'Unmapped'}
                        </td>
                        <td className="px-4 py-3 font-mono">
                          {item.mappedFieldsJson.sku ?? item.sourceSku ?? 'Missing'}
                        </td>
                        <td className="px-4 py-3 font-mono">{item.dataQualityStatus}</td>
                        <td className="px-4 py-3 text-right">
                          {hasPermission('products:write') ? (
                            <button
                              type="button"
                              onClick={() => openItemMapper(item)}
                              className="font-semibold text-[var(--sf-accent-primary)] hover:underline cursor-pointer"
                            >
                              Map Fields
                            </button>
                          ) : (
                            <span className="text-[var(--sf-text-muted)]">Read-only</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </div>
    </AdminLayout>
  );
}
