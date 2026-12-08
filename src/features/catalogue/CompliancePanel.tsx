import { FileText, FlaskConical, ShieldAlert, ShieldCheck, Truck } from 'lucide-react';
import type { Product } from '../../types/product.ts';
import { getComplianceLabel, getPublicationLabel } from '../../utils/compliance.ts';

interface CompliancePanelProps {
  product: Product;
}

export function CompliancePanel({ product }: CompliancePanelProps) {
  const complianceStatus = product.compliance.reviewStatus;
  const isApproved = complianceStatus === 'APPROVED';

  return (
    <section
      aria-labelledby="compliance-architecture-heading"
      className="rounded-[var(--sf-radius-lg)] border border-[var(--sf-border-hairline)] bg-[var(--sf-bg-surface)] divide-y divide-[var(--sf-border-hairline)]"
    >
      <div className="p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-[var(--sf-text-muted)]">
              Product Governance &amp; Traceability
            </p>
            <h2
              id="compliance-architecture-heading"
              className="mt-1 text-xl font-semibold text-[var(--sf-text-primary)]"
            >
              Compliance, Ingredients &amp; Documentation
            </h2>
          </div>

          <div
            className={`inline-flex items-center gap-2 rounded-[var(--sf-radius-sm)] px-3 py-1.5 text-xs font-semibold ${
              isApproved
                ? 'bg-[var(--sf-status-approved-bg)] text-[var(--sf-status-approved)]'
                : 'bg-[var(--sf-status-pending-bg)] text-[var(--sf-status-pending)]'
            }`}
          >
            {isApproved ? (
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            ) : (
              <ShieldAlert className="h-4 w-4" aria-hidden="true" />
            )}
            <span>
              Compliance: {getComplianceLabel(complianceStatus)} ·{' '}
              {getPublicationLabel(product.publicationStatus)}
            </span>
          </div>
        </div>

        <p className="mt-3 text-sm leading-relaxed text-[var(--sf-text-secondary)]">
          {product.compliance.reviewerNotes}
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-[var(--sf-border-hairline)]">
        <div className="p-6 space-y-3">
          <h3 className="text-sm font-semibold text-[var(--sf-text-primary)]">
            Ingredients &amp; Allergens
          </h3>
          {product.ingredients.length === 0 ? (
            <p className="text-sm text-[var(--sf-text-secondary)]">
              No ingredient schedule published yet. Verified ingredient lists will appear once product specifications are approved.
            </p>
          ) : (
            <ul className="space-y-1 text-sm text-[var(--sf-text-secondary)]">
              {product.ingredients.map((item) => (
                <li key={item.name}>
                  {item.name}
                  {item.percentage ? ` (${item.percentage})` : ''}
                </li>
              ))}
            </ul>
          )}
          <p className="text-xs text-[var(--sf-text-muted)]">
            Allergens: {product.allergens.statement}
          </p>
        </div>

        <div className="p-6 space-y-3">
          <h3 className="text-sm font-semibold text-[var(--sf-text-primary)]">
            Nutritional Information
          </h3>
          <p className="text-sm text-[var(--sf-text-secondary)]">
            {product.nutritionalInformation.applicable
              ? product.nutritionalInformation.verificationNote
              : product.nutritionalInformation.verificationNote}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-[var(--sf-border-hairline)]">
        <div className="p-6 space-y-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-[var(--sf-text-primary)]">
            <Truck className="h-4 w-4 text-[var(--sf-text-muted)]" aria-hidden="true" />
            <h3>Supplier Verification</h3>
          </div>
          <dl className="grid grid-cols-2 gap-y-2 text-xs">
            <dt className="text-[var(--sf-text-muted)]">Supplier Status</dt>
            <dd className="font-medium text-[var(--sf-text-primary)]">
              {product.supplier.verificationStatus}
            </dd>
            <dt className="text-[var(--sf-text-muted)]">Legal Entity</dt>
            <dd className="font-medium text-[var(--sf-text-primary)]">
              {product.supplier.legalName ?? 'Pending onboarding'}
            </dd>
            <dt className="text-[var(--sf-text-muted)]">Origin</dt>
            <dd className="font-medium text-[var(--sf-text-primary)]">
              {product.supplier.countryOfOrigin ?? 'Pending verification'}
            </dd>
          </dl>
        </div>

        <div className="p-6 space-y-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-[var(--sf-text-primary)]">
            <FlaskConical className="h-4 w-4 text-[var(--sf-text-muted)]" aria-hidden="true" />
            <h3>Certificates of Analysis &amp; Documents</h3>
          </div>

          {product.certificatesOfAnalysis.length === 0 &&
          product.documentation.length === 0 ? (
            <p className="text-xs text-[var(--sf-text-secondary)]">
              No laboratory certificates or specification documents are attached to this placeholder slot.
            </p>
          ) : (
            <ul className="space-y-2 text-xs text-[var(--sf-text-secondary)]">
              {product.documentation.map((doc) => (
                <li key={doc.id} className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5">
                    <FileText className="h-3.5 w-3.5 text-[var(--sf-text-muted)]" aria-hidden="true" />
                    {doc.title}
                  </span>
                  <span className="font-mono text-[11px] text-[var(--sf-text-muted)]">
                    {doc.status}
                  </span>
                </li>
              ))}
              {product.certificatesOfAnalysis.map((coa) => (
                <li key={coa.id} className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5">
                    <FlaskConical className="h-3.5 w-3.5 text-[var(--sf-text-muted)]" aria-hidden="true" />
                    Certificate of Analysis
                  </span>
                  <span className="font-mono text-[11px] text-[var(--sf-text-muted)]">
                    {coa.status}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}
