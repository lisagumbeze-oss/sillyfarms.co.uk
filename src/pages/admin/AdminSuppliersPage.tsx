import { useCallback, useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { Button } from '../../components/ui/Button.tsx';
import { EmptyState } from '../../components/ui/EmptyState.tsx';
import { AdminApiError, adminFetch } from '../../features/admin/adminApi.ts';
import { useAdminAuth } from '../../features/admin/AdminAuthContext.tsx';
import { AdminLayout } from '../../features/admin/AdminLayout.tsx';
import { useDocumentMeta } from '../../hooks/useDocumentMeta.ts';

interface SupplierListItem {
  readonly id: string;
  readonly legalName: string;
  readonly tradingName: string | null;
  readonly country: string;
  readonly contactName: string;
  readonly contactEmail: string;
  readonly verificationStatus: string;
  readonly productCount: number;
  readonly documentCount: number;
}

interface SupplierDetailResponse {
  readonly supplier: SupplierListItem & {
    readonly registrationNumber: string | null;
    readonly address: string;
    readonly internalNotes: string | null;
  };
  readonly products: readonly {
    readonly id: string;
    readonly name: string;
    readonly sku: string | null;
    readonly productStatus: string;
  }[];
  readonly documents: readonly {
    readonly id: string;
    readonly documentType: string;
    readonly documentReference: string;
    readonly documentStatus: string;
  }[];
}

export function AdminSuppliersPage() {
  const { csrfToken, hasPermission } = useAdminAuth();
  const [items, setItems] = useState<readonly SupplierListItem[]>([]);
  const [selectedDetail, setSelectedDetail] =
    useState<SupplierDetailResponse | null>(null);
  const [showCreateForm, setShowCreateForm] = useState(false);

  const [legalName, setLegalName] = useState('');
  const [country, setCountry] = useState('United Kingdom');
  const [address, setAddress] = useState('');
  const [contactName, setContactName] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useDocumentMeta({
    title: 'Admin Suppliers | Silly Farms UK',
    description: 'Manage supplier directory and verification statuses.',
    canonicalPath: '/admin/suppliers',
  });

  const loadSuppliers = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminFetch<{ items: SupplierListItem[] }>('/api/admin/suppliers');
      setItems(res.items);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSuppliers();
  }, [loadSuppliers]);

  const handleInspect = async (supplierId: string) => {
    const detail = await adminFetch<SupplierDetailResponse>(
      `/api/admin/suppliers/${supplierId}`
    );
    setSelectedDetail(detail);
  };

  const handleCreate = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    try {
      await adminFetch('/api/admin/suppliers', {
        method: 'POST',
        csrfToken,
        body: JSON.stringify({
          legalName,
          country,
          address,
          contactName,
          contactEmail,
        }),
      });
      setLegalName('');
      setAddress('');
      setContactName('');
      setContactEmail('');
      setShowCreateForm(false);
      await loadSuppliers();
    } catch (err) {
      setError(err instanceof AdminApiError ? err.message : 'Unable to create supplier.');
    }
  };

  const handleVerificationChange = async (
    supplierId: string,
    verificationStatus: string
  ) => {
    await adminFetch(`/api/admin/suppliers/${supplierId}`, {
      method: 'PATCH',
      csrfToken,
      body: JSON.stringify({ verificationStatus }),
    });
    await loadSuppliers();
    await handleInspect(supplierId);
  };

  return (
    <AdminLayout breadcrumb="Suppliers">
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold text-[var(--sf-text-primary)]">
              Supplier Directory &amp; Verification
            </h1>
            <p className="text-sm text-[var(--sf-text-secondary)]">
              Verify legal supplier entities prior to compliance review approval.
            </p>
          </div>
          {hasPermission('suppliers:write') ? (
            <Button
              variant="primary"
              size="sm"
              onClick={() => setShowCreateForm((prev) => !prev)}
            >
              {showCreateForm ? 'Close Form' : 'Add Supplier'}
            </Button>
          ) : null}
        </div>

        {showCreateForm ? (
          <form
            onSubmit={handleCreate}
            className="rounded-[var(--sf-radius-lg)] border border-[var(--sf-border-hairline)] bg-[var(--sf-bg-surface)] p-6 space-y-4"
          >
            <h2 className="text-base font-semibold">Register New Supplier</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label htmlFor="sup-legal" className="block text-xs font-semibold">
                  Legal Name
                </label>
                <input
                  id="sup-legal"
                  required
                  value={legalName}
                  onChange={(e) => setLegalName(e.target.value)}
                  className="min-h-[40px] w-full rounded-[var(--sf-radius-md)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-canvas)] px-3 text-sm"
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="sup-country" className="block text-xs font-semibold">
                  Country
                </label>
                <input
                  id="sup-country"
                  required
                  value={country}
                  onChange={(e) => setCountry(e.target.value)}
                  className="min-h-[40px] w-full rounded-[var(--sf-radius-md)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-canvas)] px-3 text-sm"
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="sup-contact" className="block text-xs font-semibold">
                  Contact Name
                </label>
                <input
                  id="sup-contact"
                  required
                  value={contactName}
                  onChange={(e) => setContactName(e.target.value)}
                  className="min-h-[40px] w-full rounded-[var(--sf-radius-md)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-canvas)] px-3 text-sm"
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="sup-email" className="block text-xs font-semibold">
                  Contact Email
                </label>
                <input
                  id="sup-email"
                  type="email"
                  required
                  value={contactEmail}
                  onChange={(e) => setContactEmail(e.target.value)}
                  className="min-h-[40px] w-full rounded-[var(--sf-radius-md)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-canvas)] px-3 text-sm"
                />
              </div>
            </div>
            <div className="space-y-1">
              <label htmlFor="sup-address" className="block text-xs font-semibold">
                Registered Address
              </label>
              <input
                id="sup-address"
                required
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className="min-h-[40px] w-full rounded-[var(--sf-radius-md)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-canvas)] px-3 text-sm"
              />
            </div>
            {error ? (
              <p role="alert" className="text-xs text-[var(--sf-status-blocked)]">
                {error}
              </p>
            ) : null}
            <Button type="submit" variant="primary" size="sm">
              Save Supplier
            </Button>
          </form>
        ) : null}

        {loading ? (
          <p className="text-sm text-[var(--sf-text-muted)]">Loading suppliers...</p>
        ) : items.length === 0 ? (
          <EmptyState
            title="No suppliers registered"
            description="Add a supplier entity to link products and verification documents."
          />
        ) : (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="lg:col-span-7 overflow-x-auto rounded-[var(--sf-radius-lg)] border border-[var(--sf-border-hairline)] bg-[var(--sf-bg-surface)]">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-[var(--sf-border-hairline)] bg-[var(--sf-bg-canvas)] text-xs font-semibold text-[var(--sf-text-muted)]">
                  <tr>
                    <th className="px-4 py-3">Legal Entity</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Products</th>
                    <th className="px-4 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--sf-border-hairline)]">
                  {items.map((sup) => (
                    <tr key={sup.id}>
                      <td className="px-4 py-3">
                        <p className="font-medium">{sup.legalName}</p>
                        <p className="text-xs text-[var(--sf-text-muted)]">
                          {sup.country} · {sup.contactEmail}
                        </p>
                      </td>
                      <td className="px-4 py-3 font-mono text-xs">
                        {sup.verificationStatus}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs tabular-nums">
                        {sup.productCount}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => handleInspect(sup.id)}
                          className="text-xs font-semibold text-[var(--sf-accent-primary)] hover:underline cursor-pointer"
                        >
                          Details
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="lg:col-span-5">
              {selectedDetail ? (
                <div className="rounded-[var(--sf-radius-lg)] border border-[var(--sf-border-hairline)] bg-[var(--sf-bg-surface)] p-5 space-y-4">
                  <div>
                    <h2 className="text-base font-semibold">
                      {selectedDetail.supplier.legalName}
                    </h2>
                    <p className="text-xs text-[var(--sf-text-secondary)]">
                      {selectedDetail.supplier.address}
                    </p>
                  </div>

                  {hasPermission('suppliers:write') ? (
                    <div className="space-y-1.5">
                      <label htmlFor="sup-status-select" className="block text-xs font-semibold">
                        Verification Status
                      </label>
                      <select
                        id="sup-status-select"
                        value={selectedDetail.supplier.verificationStatus}
                        onChange={(e) =>
                          handleVerificationChange(
                            selectedDetail.supplier.id,
                            e.target.value
                          )
                        }
                        className="min-h-[40px] w-full rounded-[var(--sf-radius-md)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-canvas)] px-3 text-xs font-medium"
                      >
                        <option value="UNVERIFIED">UNVERIFIED</option>
                        <option value="PENDING">PENDING</option>
                        <option value="VERIFIED">VERIFIED</option>
                        <option value="REJECTED">REJECTED</option>
                        <option value="SUSPENDED">SUSPENDED</option>
                      </select>
                    </div>
                  ) : null}

                  <div className="border-t border-[var(--sf-border-hairline)] pt-3 space-y-2 text-xs">
                    <p className="font-semibold">
                      Associated Products ({selectedDetail.products.length})
                    </p>
                    {selectedDetail.products.map((p) => (
                      <p key={p.id} className="text-[var(--sf-text-secondary)]">
                        {p.name} · <span className="font-mono">{p.productStatus}</span>
                      </p>
                    ))}
                  </div>

                  <div className="border-t border-[var(--sf-border-hairline)] pt-3 space-y-2 text-xs">
                    <p className="font-semibold">
                      Associated Documents ({selectedDetail.documents.length})
                    </p>
                    {selectedDetail.documents.map((d) => (
                      <p key={d.id} className="text-[var(--sf-text-secondary)]">
                        {d.documentType} ({d.documentReference}) ·{' '}
                        <span className="font-mono">{d.documentStatus}</span>
                      </p>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="rounded-[var(--sf-radius-lg)] border border-[var(--sf-border-hairline)] bg-[var(--sf-bg-surface)] p-6 text-xs text-[var(--sf-text-muted)]">
                  Select a supplier row to inspect verification status, associated products, and documentation.
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </AdminLayout>
  );
}
