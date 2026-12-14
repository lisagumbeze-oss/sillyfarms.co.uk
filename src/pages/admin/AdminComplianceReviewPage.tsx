import { useCallback, useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { ShieldAlert } from 'lucide-react';
import { useParams } from 'react-router-dom';
import { Button } from '../../components/ui/Button.tsx';
import { AdminApiError, adminFetch } from '../../features/admin/adminApi.ts';
import { useAdminAuth } from '../../features/admin/AdminAuthContext.tsx';
import { AdminLayout } from '../../features/admin/AdminLayout.tsx';
import { useDocumentMeta } from '../../hooks/useDocumentMeta.ts';

interface DossierPayload {
  readonly product: {
    readonly id: string;
    readonly name: string;
    readonly sku: string | null;
    readonly category: string;
    readonly productType: string;
    readonly productStatus: string;
    readonly complianceStatus: string;
    readonly containsControlledSubstance: boolean;
    readonly countryOfOrigin: string | null;
    readonly internalDescription: string;
  };
  readonly supplier: {
    readonly legalName: string;
    readonly country: string;
    readonly verificationStatus: string;
  } | null;
  readonly ingredients: readonly {
    readonly id: string;
    readonly ingredientName: string;
    readonly quantity: string | null;
    readonly unit: string | null;
    readonly verificationStatus: string;
  }[];
  readonly allergens: readonly {
    readonly id: string;
    readonly allergenName: string;
    readonly allergenStatus: string;
  }[];
  readonly documents: readonly {
    readonly id: string;
    readonly documentType: string;
    readonly documentReference: string;
    readonly documentStatus: string;
  }[];
  readonly reviews: readonly {
    readonly id: string;
    readonly reviewStatus: string;
    readonly reviewNotes: string | null;
    readonly regulatoryBasisReference: string | null;
    readonly createdAt: string;
  }[];
}

export function AdminComplianceReviewPage() {
  const { id } = useParams<{ id: string }>();
  const { csrfToken, hasPermission } = useAdminAuth();

  const [dossier, setDossier] = useState<DossierPayload | null>(null);
  const [requestedStatus, setRequestedStatus] = useState('IN_PROGRESS');
  const [ingredientsVerified, setIngredientsVerified] = useState(false);
  const [supplierVerified, setSupplierVerified] = useState(false);
  const [documentationVerified, setDocumentationVerified] = useState(false);
  const [allergenInformationVerified, setAllergenInformationVerified] =
    useState(false);
  const [legalClassificationVerified, setLegalClassificationVerified] =
    useState(false);
  const [regulatoryBasisReference, setRegulatoryBasisReference] = useState('');
  const [reviewNotes, setReviewNotes] = useState('');
  const [explicitConfirmation, setExplicitConfirmation] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; message: string } | null>(
    null
  );
  const [loading, setLoading] = useState(true);

  useDocumentMeta({
    title: 'Compliance Dossier | Silly Farms UK Admin',
    description: 'Inspect product compliance evidence and submit review decision.',
    canonicalPath: `/admin/compliance/${id ?? ''}`,
  });

  const loadDossier = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    try {
      const data = await adminFetch<DossierPayload>(`/api/admin/compliance/${id}`);
      setDossier(data);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadDossier();
  }, [loadDossier]);

  const handleDecision = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!id) return;
    setSubmitting(true);
    setFeedback(null);

    try {
      const res = await adminFetch<{ outcome: { message: string } }>(
        `/api/admin/compliance/${id}/decision`,
        {
          method: 'POST',
          csrfToken,
          body: JSON.stringify({
            requestedStatus,
            ingredientsVerified,
            supplierVerified,
            documentationVerified,
            allergenInformationVerified,
            legalClassificationVerified,
            regulatoryBasisReference,
            reviewNotes,
            explicitConfirmation,
          }),
        }
      );
      setFeedback({ ok: true, message: res.outcome.message });
      setExplicitConfirmation(false);
      await loadDossier();
    } catch (err) {
      setFeedback({
        ok: false,
        message:
          err instanceof AdminApiError ? err.message : 'Unable to record decision.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AdminLayout breadcrumb={`Compliance / ${dossier?.product.sku ?? 'Dossier'}`}>
      {loading ? (
        <p className="text-sm text-[var(--sf-text-muted)]">Loading compliance dossier...</p>
      ) : !dossier ? (
        <p className="text-sm text-[var(--sf-status-blocked)]">Dossier not found.</p>
      ) : (
        <div className="space-y-8">
          <div className="space-y-1">
            <p className="font-mono text-xs text-[var(--sf-text-muted)]">
              {dossier.product.sku ?? 'SKU unassigned'} · Status: {dossier.product.productStatus} · Compliance:{' '}
              {dossier.product.complianceStatus}
            </p>
            <h1 className="text-2xl font-semibold text-[var(--sf-text-primary)]">
              {dossier.product.name}
            </h1>
          </div>

          {dossier.product.containsControlledSubstance ? (
            <div className="flex items-start gap-2.5 rounded-[var(--sf-radius-md)] border border-[var(--sf-border-hairline)] bg-[var(--sf-status-blocked-bg)] p-4 text-xs text-[var(--sf-status-blocked)]">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <p>
                <strong>Hard Block Active:</strong> This product is flagged as containing a controlled or prohibited substance and cannot be approved.
              </p>
            </div>
          ) : null}

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Evidence Inspection (Left) */}
            <div className="lg:col-span-6 space-y-5">
              <div className="rounded-[var(--sf-radius-lg)] border border-[var(--sf-border-hairline)] bg-[var(--sf-bg-surface)] p-5 space-y-2 text-xs">
                <h2 className="text-sm font-semibold">1. Supplier Identity</h2>
                {dossier.supplier ? (
                  <p className="text-[var(--sf-text-secondary)]">
                    {dossier.supplier.legalName} ({dossier.supplier.country}) · Verification:{' '}
                    <strong className="font-mono">{dossier.supplier.verificationStatus}</strong>
                  </p>
                ) : (
                  <p className="text-[var(--sf-status-blocked)]">
                    No supplier linked to this product.
                  </p>
                )}
              </div>

              <div className="rounded-[var(--sf-radius-lg)] border border-[var(--sf-border-hairline)] bg-[var(--sf-bg-surface)] p-5 space-y-2 text-xs">
                <h2 className="text-sm font-semibold">
                  2. Ingredients ({dossier.ingredients.length}) &amp; Allergens ({dossier.allergens.length})
                </h2>
                {dossier.ingredients.length === 0 ? (
                  <p className="text-[var(--sf-text-muted)]">No ingredients recorded.</p>
                ) : (
                  <ul className="space-y-1 text-[var(--sf-text-secondary)]">
                    {dossier.ingredients.map((i) => (
                      <li key={i.id}>
                        {i.ingredientName} {i.quantity ?? ''} {i.unit ?? ''} ·{' '}
                        <span className="font-mono">{i.verificationStatus}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="rounded-[var(--sf-radius-lg)] border border-[var(--sf-border-hairline)] bg-[var(--sf-bg-surface)] p-5 space-y-2 text-xs">
                <h2 className="text-sm font-semibold">
                  3. Supporting Documents ({dossier.documents.length})
                </h2>
                {dossier.documents.length === 0 ? (
                  <p className="text-[var(--sf-status-blocked)]">
                    Missing documentation: upload supporting files before internal approval.
                  </p>
                ) : (
                  <ul className="space-y-1 text-[var(--sf-text-secondary)]">
                    {dossier.documents.map((d) => (
                      <li key={d.id}>
                        {d.documentType} ({d.documentReference}) ·{' '}
                        <span className="font-mono">{d.documentStatus}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>

            {/* Reviewer Decision Form (Right) */}
            <form
              onSubmit={handleDecision}
              className="lg:col-span-6 rounded-[var(--sf-radius-lg)] border border-[var(--sf-border-hairline)] bg-[var(--sf-bg-surface)] p-6 space-y-4"
            >
              <h2 className="text-base font-semibold">Record Compliance Review Decision</h2>

              <div className="space-y-2.5 text-xs">
                {[
                  ['Supplier identity & verification checked', supplierVerified, setSupplierVerified],
                  ['Ingredients verified against specification', ingredientsVerified, setIngredientsVerified],
                  ['Supporting documentation verified', documentationVerified, setDocumentationVerified],
                  ['Allergen disclosures verified', allergenInformationVerified, setAllergenInformationVerified],
                  ['UK legal classification verified', legalClassificationVerified, setLegalClassificationVerified],
                ].map(([label, checked, setter]) => (
                  <label key={String(label)} className="flex items-center gap-2.5">
                    <input
                      type="checkbox"
                      checked={Boolean(checked)}
                      onChange={(e) => (setter as (v: boolean) => void)(e.target.checked)}
                      className="h-4 w-4"
                    />
                    <span>{String(label)}</span>
                  </label>
                ))}
              </div>

              <div className="space-y-1.5">
                <label htmlFor="comp-status" className="block text-xs font-semibold">
                  Decision Status
                </label>
                <select
                  id="comp-status"
                  value={requestedStatus}
                  onChange={(e) => setRequestedStatus(e.target.value)}
                  className="min-h-[42px] w-full rounded-[var(--sf-radius-md)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-canvas)] px-3 text-sm"
                >
                  <option value="IN_PROGRESS">IN_PROGRESS</option>
                  <option value="NEEDS_INFORMATION">NEEDS_INFORMATION</option>
                  <option value="APPROVED">APPROVED (Internal Workflow Only)</option>
                  <option value="REJECTED">REJECTED</option>
                  <option value="BLOCKED">BLOCKED</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="comp-reg" className="block text-xs font-semibold">
                  UK Regulatory / Classification Reference
                </label>
                <input
                  id="comp-reg"
                  value={regulatoryBasisReference}
                  onChange={(e) => setRegulatoryBasisReference(e.target.value)}
                  placeholder="e.g. UK Food Information Regulations 2014"
                  className="min-h-[42px] w-full rounded-[var(--sf-radius-md)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-canvas)] px-3 text-sm"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="comp-notes" className="block text-xs font-semibold">
                  Evidence &amp; Review Notes (min 10 characters)
                </label>
                <textarea
                  id="comp-notes"
                  rows={4}
                  required
                  minLength={10}
                  value={reviewNotes}
                  onChange={(e) => setReviewNotes(e.target.value)}
                  className="w-full rounded-[var(--sf-radius-md)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-canvas)] p-3 text-sm"
                />
              </div>

              <label className="flex items-start gap-2.5 rounded-[var(--sf-radius-md)] bg-[var(--sf-bg-canvas)] p-3 text-xs text-[var(--sf-text-secondary)]">
                <input
                  type="checkbox"
                  checked={explicitConfirmation}
                  onChange={(e) => setExplicitConfirmation(e.target.checked)}
                  className="mt-0.5 h-4 w-4"
                />
                <span>
                  I confirm that this decision reflects an internal review of recorded evidence and does not represent official government or regulatory approval.
                </span>
              </label>

              {feedback ? (
                <p
                  role="status"
                  className={`text-xs ${
                    feedback.ok
                      ? 'text-[var(--sf-status-approved)]'
                      : 'text-[var(--sf-status-blocked)]'
                  }`}
                >
                  {feedback.message}
                </p>
              ) : null}

              {hasPermission('compliance:review') ? (
                <Button type="submit" variant="primary" disabled={submitting}>
                  {submitting ? 'Recording Decision...' : 'Submit Compliance Decision'}
                </Button>
              ) : (
                <p className="text-xs text-[var(--sf-text-muted)]">
                  Your current role has read-only access to compliance dossiers.
                </p>
              )}
            </form>
          </div>
        </div>
      )}
    </AdminLayout>
  );
}
