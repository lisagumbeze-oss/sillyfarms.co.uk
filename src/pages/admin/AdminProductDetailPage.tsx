import { useCallback, useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import {
  AlertTriangle,
  Archive,
  CheckCircle2,
  CircleDashed,
  ExternalLink,
  Eye,
  Plus,
  RotateCcw,
  Save,
  ShieldCheck,
  X,
} from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { Button } from '../../components/ui/Button.tsx';
import { MediaFrame } from '../../components/ui/MediaFrame.tsx';
import { AdminApiError, adminFetch } from '../../features/admin/adminApi.ts';
import { useAdminAuth } from '../../features/admin/AdminAuthContext.tsx';
import { AdminLayout } from '../../features/admin/AdminLayout.tsx';
import {
  ProductImageManager,
  type EditableProductImage,
} from '../../features/admin/ProductImageManager.tsx';
import { useDocumentMeta } from '../../hooks/useDocumentMeta.ts';
import type { Product } from '../../types/product.ts';
import { formatMinorGBP } from '../../utils/currency.ts';

type AvailabilityStatus =
  | 'IN_STOCK'
  | 'LOW_STOCK'
  | 'OUT_OF_STOCK'
  | 'PRE_ORDER'
  | 'PREVIEW_UNAVAILABLE';

interface AdminVariantRecord {
  readonly id: string;
  readonly variantName: string;
  readonly sku: string | null;
  readonly size: string | null;
  readonly packaging: string | null;
  readonly priceMinorUnits: number;
  readonly currency: string;
  readonly inventoryQuantity: number;
  readonly availabilityStatus: AvailabilityStatus;
  readonly variantStatus: 'ACTIVE' | 'ARCHIVED';
}

interface ProductDetailPayload {
  readonly product: {
    readonly id: string;
    readonly name: string;
    readonly slug: string;
    readonly sku: string | null;
    readonly publicSummary: string | null;
    readonly publicDescription: string | null;
    readonly publicImagesJson: EditableProductImage[];
    readonly internalDescription: string;
    readonly category: string;
    readonly productType: string;
    readonly productStatus: string;
    readonly complianceStatus: string;
    readonly publicationStatus: 'DRAFT' | 'PREVIEW_ONLY' | 'PUBLISHED' | 'ARCHIVED';
    readonly containsControlledSubstance: boolean;
    readonly countryOfOrigin: string | null;
  };
  readonly supplier: {
    readonly id: string;
    readonly legalName: string;
    readonly verificationStatus: string;
  } | null;
  readonly collections: readonly {
    readonly id: string;
    readonly slug: string;
    readonly title: string;
  }[];
  readonly allCollections: readonly {
    readonly id: string;
    readonly slug: string;
    readonly title: string;
  }[];
  readonly sourceReference: {
    readonly id: string;
    readonly sourceUrl: string;
    readonly sourceCategory: string | null;
    readonly sourceCurrency: string | null;
    readonly sourcePriceMinorUnits: number | null;
    readonly legalClassificationStatus: string;
    readonly legalClassificationBasis: string | null;
    readonly contentRightsStatus: string;
  } | null;
  readonly eligibility: {
    readonly eligible: boolean;
    readonly ordinaryNonControlled: boolean;
    readonly rejectionReasons: readonly string[];
  };
  readonly variants: readonly AdminVariantRecord[];
  readonly history: readonly {
    readonly id: string;
    readonly previousStatus: string;
    readonly newStatus: string;
    readonly reason: string;
    readonly createdAt: string;
  }[];
}

interface VariantDraft {
  variantName: string;
  sku: string;
  size: string;
  packaging: string;
  pricePounds: string;
  inventoryQuantity: string;
  availabilityStatus: AvailabilityStatus;
  variantStatus: 'ACTIVE' | 'ARCHIVED';
}

const REJECTION_REASON_LABELS: Record<string, string> = {
  CONTROLLED_SUBSTANCE_PROHIBITED:
    'Controlled or prohibited substance flag is active (strictly blocked).',
  COMPLIANCE_NOT_APPROVED: 'Compliance approval status is not APPROVED.',
  PRODUCT_NOT_APPROVED: 'Product status is not APPROVED.',
  NOT_PUBLISHED: 'Publication status is not set to PUBLISHED.',
  MISSING_APPROVED_COMPLIANCE_REVIEW:
    'Requires completed 5-point compliance review sign-off for ingestible/botanical goods.',
  SUPPLIER_NOT_VERIFIED:
    'Linked supplier must be verified before ingestible/botanical goods can publish.',
  MISSING_VERIFIED_DOCUMENTATION:
    'Requires valid non-expired verified documentation (e.g., COA/specification).',
  MISSING_PUBLIC_PRESENTATION:
    'Requires a curated storefront public description (min 10 chars) before publishing.',
  MISSING_VALID_VARIANT_PRICING:
    'At least one ACTIVE variant must have a UK GBP price above £0.00.',
  MISSING_COLLECTION_ASSIGNMENT:
    'Assign this product to at least one storefront collection before publishing.',
  CONFIRMATION_REQUIRED:
    'Explicit administrator confirmation is required before publishing.',
};

function toDraft(variant: AdminVariantRecord): VariantDraft {
  return {
    variantName: variant.variantName,
    sku: variant.sku ?? '',
    size: variant.size ?? '',
    packaging: variant.packaging ?? '',
    pricePounds: (variant.priceMinorUnits / 100).toFixed(2),
    inventoryQuantity: String(variant.inventoryQuantity),
    availabilityStatus: variant.availabilityStatus,
    variantStatus: variant.variantStatus,
  };
}

export function AdminProductDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { csrfToken, hasPermission } = useAdminAuth();
  const canWrite = hasPermission('products:write');

  const [detail, setDetail] = useState<ProductDetailPayload | null>(null);
  const [name, setName] = useState('');
  const [sku, setSku] = useState('');
  const [category, setCategory] = useState('');
  const [productType, setProductType] = useState('');
  const [countryOfOrigin, setCountryOfOrigin] = useState('');
  const [publicSummary, setPublicSummary] = useState('');
  const [publicDescription, setPublicDescription] = useState('');
  const [internalDescription, setInternalDescription] = useState('');
  const [selectedCollectionIds, setSelectedCollectionIds] = useState<string[]>([]);
  const [images, setImages] = useState<EditableProductImage[]>([]);
  const [publicationStatus, setPublicationStatus] = useState<
    'DRAFT' | 'PREVIEW_ONLY' | 'PUBLISHED' | 'ARCHIVED'
  >('PREVIEW_ONLY');

  const [variantDrafts, setVariantDrafts] = useState<Record<string, VariantDraft>>({});
  const [savingVariantId, setSavingVariantId] = useState<string | null>(null);
  const [savingAllVariants, setSavingAllVariants] = useState(false);
  const [bulkPricePounds, setBulkPricePounds] = useState('');
  const [bulkInventory, setBulkInventory] = useState('');
  const [bulkAvailability, setBulkAvailability] =
    useState<AvailabilityStatus>('IN_STOCK');

  const [showAddVariant, setShowAddVariant] = useState(false);
  const [newVarName, setNewVarName] = useState('');
  const [newVarSize, setNewVarSize] = useState('');
  const [newVarPackaging, setNewVarPackaging] = useState('');
  const [newVarSku, setNewVarSku] = useState('');
  const [newVarPrice, setNewVarPrice] = useState('0.00');
  const [newVarInventory, setNewVarInventory] = useState('0');
  const [newVarAvailability, setNewVarAvailability] =
    useState<AvailabilityStatus>('IN_STOCK');
  const [creatingVariant, setCreatingVariant] = useState(false);

  const [saving, setSaving] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewPayload, setPreviewPayload] = useState<{
    previewProduct: Product;
    hasCustomImages: boolean;
    isPublished: boolean;
  } | null>(null);
  const [confirmModalOpen, setConfirmModalOpen] = useState(false);
  const [confirmChecked, setConfirmChecked] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [loading, setLoading] = useState(true);

  useDocumentMeta({
    title: 'Product Curation | Silly Farms UK Admin',
    description: 'Curate product specification, imagery, UK GBP variants, and publication visibility.',
    canonicalPath: `/admin/products/${id ?? ''}`,
  });

  const loadDetail = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    try {
      const data = await adminFetch<ProductDetailPayload>(`/api/admin/products/${id}`);
      setDetail(data);
      setName(data.product.name);
      setSku(data.product.sku ?? '');
      setCategory(data.product.category);
      setProductType(data.product.productType);
      setCountryOfOrigin(data.product.countryOfOrigin ?? '');
      setPublicSummary(data.product.publicSummary ?? '');
      setPublicDescription(data.product.publicDescription ?? '');
      setInternalDescription(data.product.internalDescription);
      setSelectedCollectionIds(data.collections.map((c) => c.id));
      setImages(data.product.publicImagesJson ?? []);
      setPublicationStatus(data.product.publicationStatus);

      const drafts: Record<string, VariantDraft> = {};
      for (const v of data.variants) {
        drafts[v.id] = toDraft(v);
      }
      setVariantDrafts(drafts);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadDetail();
  }, [loadDetail]);

  const handleSaveProduct = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!id || !detail || !canWrite) return;
    setSaving(true);
    setFeedback(null);
    try {
      const payload: Record<string, unknown> = {
        name: name.trim(),
        sku: sku.trim() ? sku.trim() : null,
        category: category.trim(),
        productType: productType.trim(),
        countryOfOrigin: countryOfOrigin.trim() || null,
        publicSummary: publicSummary.trim() || null,
        publicDescription: publicDescription.trim() || null,
        internalDescription: internalDescription.trim(),
        collectionIds: selectedCollectionIds,
        publicImagesJson: images,
      };
      if (publicationStatus !== detail.product.publicationStatus) {
        payload.publicationStatus = publicationStatus;
      }

      await adminFetch(`/api/admin/products/${id}`, {
        method: 'PATCH',
        csrfToken,
        body: JSON.stringify(payload),
      });

      setFeedback({
        type: 'success',
        text: 'Product specification, imagery, and collection assignments saved.',
      });
      await loadDetail();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof AdminApiError ? err.message : 'Unable to save product changes.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleSaveImagesOnly = async (nextImages: EditableProductImage[]) => {
    setImages(nextImages);
    if (!id || !canWrite) return;
    try {
      await adminFetch(`/api/admin/products/${id}`, {
        method: 'PATCH',
        csrfToken,
        body: JSON.stringify({ publicImagesJson: nextImages }),
      });
      setFeedback({
        type: 'success',
        text: 'Product imagery updated and saved.',
      });
      await loadDetail();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof AdminApiError ? err.message : 'Failed to save imagery.',
      });
    }
  };

  const handleOpenPreview = async () => {
    if (!id) return;
    setPreviewLoading(true);
    setFeedback(null);
    try {
      const data = await adminFetch<{
        previewProduct: Product;
        hasCustomImages: boolean;
        isPublished: boolean;
      }>(`/api/admin/products/${id}/preview`);
      setPreviewPayload(data);
    } catch (err) {
      setFeedback({
        type: 'error',
        text:
          err instanceof AdminApiError
            ? err.message
            : 'Unable to load storefront preview.',
      });
    } finally {
      setPreviewLoading(false);
    }
  };

  const handleSimplifiedPublish = async (
    publish: boolean,
    explicitConfirmation = true
  ) => {
    if (!id || !canWrite) return;
    setPublishing(true);
    setFeedback(null);
    try {
      // Save any pending description/imagery/collection changes first
      await adminFetch(`/api/admin/products/${id}`, {
        method: 'PATCH',
        csrfToken,
        body: JSON.stringify({
          name: name.trim(),
          sku: sku.trim() ? sku.trim() : null,
          category: category.trim(),
          productType: productType.trim(),
          countryOfOrigin: countryOfOrigin.trim() || null,
          publicSummary: publicSummary.trim() || null,
          publicDescription: publicDescription.trim() || null,
          internalDescription: internalDescription.trim(),
          collectionIds: selectedCollectionIds,
          publicImagesJson: images,
        }),
      });

      await adminFetch(`/api/admin/products/${id}/simplified-publish`, {
        method: 'POST',
        csrfToken,
        body: JSON.stringify({ publish, explicitConfirmation }),
      });

      setConfirmModalOpen(false);
      setConfirmChecked(false);
      setFeedback({
        type: 'success',
        text: publish
          ? 'Ordinary non-controlled merchandise approved and published to the public storefront.'
          : 'Product withdrawn to PREVIEW_ONLY.',
      });
      await loadDetail();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof AdminApiError ? err.message : 'Publication action failed.',
      });
    } finally {
      setPublishing(false);
    }
  };

  const handleArchiveToggle = async () => {
    if (!id || !detail || !canWrite) return;
    const isArchived =
      detail.product.productStatus === 'ARCHIVED' ||
      detail.product.publicationStatus === 'ARCHIVED';
    try {
      await adminFetch(`/api/admin/products/${id}`, {
        method: 'PATCH',
        csrfToken,
        body: JSON.stringify({
          archiveAction: isArchived ? 'RESTORE' : 'ARCHIVE',
        }),
      });
      setFeedback({
        type: 'success',
        text: isArchived
          ? 'Product restored from archive into PREVIEW_ONLY.'
          : 'Product archived (historical compliance & audit records preserved).',
      });
      await loadDetail();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof AdminApiError ? err.message : 'Archive toggle failed.',
      });
    }
  };

  const updateDraftField = <K extends keyof VariantDraft>(
    variantId: string,
    field: K,
    value: VariantDraft[K]
  ) => {
    setVariantDrafts((prev) => ({
      ...prev,
      [variantId]: {
        ...prev[variantId],
        [field]: value,
      },
    }));
  };

  const handleSaveVariant = async (variantId: string) => {
    const draft = variantDrafts[variantId];
    if (!draft || !canWrite) return;
    setSavingVariantId(variantId);
    setFeedback(null);

    const parsedGbp = Number.parseFloat(draft.pricePounds);
    if (!Number.isFinite(parsedGbp) || parsedGbp < 0) {
      setFeedback({ type: 'error', text: 'Enter a valid non-negative UK GBP price.' });
      setSavingVariantId(null);
      return;
    }

    const priceMinorUnits = Math.round(parsedGbp * 100);
    const inventoryQuantity = Math.max(
      0,
      Number.parseInt(draft.inventoryQuantity, 10) || 0
    );

    try {
      await adminFetch(`/api/admin/variants/${variantId}`, {
        method: 'PATCH',
        csrfToken,
        body: JSON.stringify({
          variantName: draft.variantName.trim(),
          sku: draft.sku.trim() ? draft.sku.trim() : null,
          size: draft.size.trim() || null,
          packaging: draft.packaging.trim() || null,
          priceMinorUnits,
          inventoryQuantity,
          availabilityStatus: draft.availabilityStatus,
          variantStatus: draft.variantStatus,
        }),
      });
      setFeedback({
        type: 'success',
        text: `Variant "${draft.variantName}" saved (${formatMinorGBP(priceMinorUnits)}).`,
      });
      await loadDetail();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof AdminApiError ? err.message : 'Variant update failed.',
      });
    } finally {
      setSavingVariantId(null);
    }
  };

  const handleApplyBulkToDrafts = () => {
    const hasPrice = bulkPricePounds.trim().length > 0;
    const parsedPrice = hasPrice ? Number.parseFloat(bulkPricePounds) : NaN;
    if (hasPrice && (!Number.isFinite(parsedPrice) || parsedPrice < 0)) {
      setFeedback({ type: 'error', text: 'Enter a valid UK GBP price to apply.' });
      return;
    }

    const hasInv = bulkInventory.trim().length > 0;
    const parsedInv = hasInv ? Math.max(0, Number.parseInt(bulkInventory, 10) || 0) : null;

    setVariantDrafts((prev) => {
      const next = { ...prev };
      for (const [vid, draft] of Object.entries(next)) {
        if (draft.variantStatus === 'ARCHIVED') continue;
        next[vid] = {
          ...draft,
          pricePounds: hasPrice ? parsedPrice.toFixed(2) : draft.pricePounds,
          inventoryQuantity: parsedInv !== null ? String(parsedInv) : draft.inventoryQuantity,
          availabilityStatus: bulkAvailability,
        };
      }
      return next;
    });
    setFeedback({
      type: 'success',
      text: 'Applied bulk pricing/availability to active variant drafts. Click "Save All Variants" to persist.',
    });
  };

  const handleSaveAllVariants = async () => {
    if (!id || !detail || !canWrite || detail.variants.length === 0) return;
    setSavingAllVariants(true);
    setFeedback(null);

    const payloadVariants = [];
    for (const v of detail.variants) {
      const draft = variantDrafts[v.id] ?? toDraft(v);
      const parsedGbp = Number.parseFloat(draft.pricePounds);
      if (!Number.isFinite(parsedGbp) || parsedGbp < 0) {
        setFeedback({
          type: 'error',
          text: `Enter a valid non-negative UK GBP price for "${draft.variantName}".`,
        });
        setSavingAllVariants(false);
        return;
      }
      payloadVariants.push({
        variantId: v.id,
        variantName: draft.variantName.trim(),
        sku: draft.sku.trim() ? draft.sku.trim() : null,
        size: draft.size.trim() || null,
        packaging: draft.packaging.trim() || null,
        priceMinorUnits: Math.round(parsedGbp * 100),
        inventoryQuantity: Math.max(0, Number.parseInt(draft.inventoryQuantity, 10) || 0),
        availabilityStatus: draft.availabilityStatus,
        variantStatus: draft.variantStatus,
      });
    }

    try {
      await adminFetch(`/api/admin/products/${id}/variants/bulk`, {
        method: 'PATCH',
        csrfToken,
        body: JSON.stringify({ variants: payloadVariants }),
      });
      setFeedback({
        type: 'success',
        text: `Saved GBP pricing and availability across all ${payloadVariants.length} variants.`,
      });
      await loadDetail();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof AdminApiError ? err.message : 'Bulk variant save failed.',
      });
    } finally {
      setSavingAllVariants(false);
    }
  };

  const handleCreateVariant = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!id || !canWrite) return;
    setCreatingVariant(true);
    setFeedback(null);

    const parsedGbp = Number.parseFloat(newVarPrice);
    const priceMinorUnits =
      Number.isFinite(parsedGbp) && parsedGbp >= 0 ? Math.round(parsedGbp * 100) : 0;
    const inventoryQuantity = Math.max(0, Number.parseInt(newVarInventory, 10) || 0);

    try {
      await adminFetch(`/api/admin/products/${id}/variants`, {
        method: 'POST',
        csrfToken,
        body: JSON.stringify({
          variantName: newVarName.trim(),
          size: newVarSize.trim() || null,
          packaging: newVarPackaging.trim() || null,
          sku: newVarSku.trim() ? newVarSku.trim() : null,
          priceMinorUnits,
          inventoryQuantity,
          availabilityStatus: newVarAvailability,
          variantStatus: 'ACTIVE',
        }),
      });
      setNewVarName('');
      setNewVarSize('');
      setNewVarPackaging('');
      setNewVarSku('');
      setNewVarPrice('0.00');
      setNewVarInventory('0');
      setShowAddVariant(false);
      setFeedback({ type: 'success', text: 'New product variant added.' });
      await loadDetail();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof AdminApiError ? err.message : 'Could not add variant.',
      });
    } finally {
      setCreatingVariant(false);
    }
  };

  return (
    <AdminLayout breadcrumb={`Products / ${detail?.product.sku ?? 'Curate'}`}>
      {loading ? (
        <p className="text-sm text-[var(--sf-text-muted)]">Loading product curation workspace...</p>
      ) : !detail ? (
        <p className="text-sm text-[var(--sf-status-blocked)]">Product record not found.</p>
      ) : (
        <div className="space-y-8">
          {/* Top Header */}
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--sf-border-hairline)] pb-6">
            <div className="space-y-1.5">
              <p className="font-mono text-xs text-[var(--sf-text-muted)]">
                {detail.product.sku ?? 'SKU unassigned'} · Product: {detail.product.productStatus} ·
                Compliance: {detail.product.complianceStatus} · Visibility:{' '}
                {detail.product.publicationStatus}
              </p>
              <h1 className="text-2xl sm:text-3xl font-semibold text-[var(--sf-text-primary)]">
                {detail.product.name}
              </h1>
              <p className="text-xs text-[var(--sf-text-secondary)]">
                Classification:{' '}
                <strong className="text-[var(--sf-text-primary)]">
                  {detail.product.containsControlledSubstance
                    ? 'Controlled / Prohibited (Blocked)'
                    : detail.eligibility.ordinaryNonControlled
                    ? 'Ordinary Non-Controlled Merchandise (Simplified Publish Eligible)'
                    : 'Ingestible / Botanical Formulation (Strict Compliance Required)'}
                </strong>
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={previewLoading}
                onClick={handleOpenPreview}
              >
                <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{previewLoading ? 'Loading Preview...' : 'Preview Storefront Page'}</span>
              </Button>

              {detail.eligibility.eligible ? (
                <Link
                  to={`/products/${detail.product.slug}`}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-[var(--sf-radius-md)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-surface)] px-3.5 text-xs font-medium text-[var(--sf-text-primary)] hover:bg-[var(--sf-bg-subtle)]"
                >
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Open Live Page</span>
                </Link>
              ) : null}

              {canWrite ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleArchiveToggle}
                >
                  {detail.product.productStatus === 'ARCHIVED' ? (
                    <>
                      <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Restore Product</span>
                    </>
                  ) : (
                    <>
                      <Archive className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Archive Product</span>
                    </>
                  )}
                </Button>
              ) : null}

              <Link
                to={`/admin/compliance/${detail.product.id}`}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-[var(--sf-radius-md)] bg-[var(--sf-accent-primary)] px-4 text-xs font-medium text-white hover:bg-[var(--sf-accent-primary-hover)]"
              >
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Compliance Dossier</span>
              </Link>
            </div>
          </div>

          {feedback ? (
            <div
              role="status"
              className={`rounded-[var(--sf-radius-md)] border px-4 py-3 text-xs font-medium ${
                feedback.type === 'error'
                  ? 'border-[var(--sf-status-blocked)]/25 bg-[var(--sf-status-blocked-bg)] text-[var(--sf-status-blocked)]'
                  : 'border-[var(--sf-status-approved)]/25 bg-[var(--sf-status-approved-bg)] text-[var(--sf-status-approved)]'
              }`}
            >
              {feedback.text}
            </div>
          ) : null}

          {/* Reference Import Info (Read-Only Separation of USD Source vs UK GBP) */}
          {detail.sourceReference ? (
            <div className="rounded-[var(--sf-radius-lg)] border border-[var(--sf-border-hairline)] bg-[var(--sf-bg-surface)] p-4 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-1">
                  <p className="font-semibold text-[var(--sf-text-primary)]">
                    Reference Import Record (Read-Only)
                  </p>
                  <p className="text-[var(--sf-text-secondary)]">
                    Source Category:{' '}
                    <span className="font-medium">
                      {detail.sourceReference.sourceCategory ?? '—'}
                    </span>{' '}
                    · Source Price:{' '}
                    <span className="font-mono tabular-nums font-medium">
                      {detail.sourceReference.sourcePriceMinorUnits
                        ? `${(detail.sourceReference.sourcePriceMinorUnits / 100).toFixed(2)} ${
                            detail.sourceReference.sourceCurrency ?? 'USD'
                          }`
                        : 'Unpriced'}
                    </span>{' '}
                    · Legal Status:{' '}
                    <span className="font-mono">
                      {detail.sourceReference.legalClassificationStatus}
                    </span>
                  </p>
                </div>
                <span className="font-mono text-[11px] text-[var(--sf-text-muted)]">
                  Source imagery held back (hotlinking disabled)
                </span>
              </div>
              {detail.sourceReference.legalClassificationBasis ? (
                <p className="mt-2 border-t border-[var(--sf-border-hairline)] pt-2 text-[var(--sf-text-muted)]">
                  {detail.sourceReference.legalClassificationBasis}
                </p>
              ) : null}
            </div>
          ) : null}

          <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
            {/* Left 7 Cols: Specification, Collections, and Imagery */}
            <div className="lg:col-span-7 space-y-6">
              <form
                onSubmit={handleSaveProduct}
                className="rounded-[var(--sf-radius-lg)] border border-[var(--sf-border-hairline)] bg-[var(--sf-bg-surface)] p-6 space-y-5"
              >
                <h2 className="text-base font-semibold text-[var(--sf-text-primary)]">
                  Product Specification &amp; Collections
                </h2>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5 sm:col-span-2">
                    <label htmlFor="edit-name" className="block text-xs font-semibold">
                      Product Name
                    </label>
                    <input
                      id="edit-name"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      disabled={!canWrite}
                      className="min-h-[40px] w-full rounded-[var(--sf-radius-md)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-canvas)] px-3 text-sm"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="edit-sku" className="block text-xs font-semibold">
                      Primary SKU (nullable)
                    </label>
                    <input
                      id="edit-sku"
                      value={sku}
                      onChange={(e) => setSku(e.target.value)}
                      placeholder="SKU unassigned"
                      disabled={!canWrite}
                      className="min-h-[40px] w-full rounded-[var(--sf-radius-md)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-canvas)] px-3 text-sm font-mono"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="edit-cat" className="block text-xs font-semibold">
                      Category
                    </label>
                    <input
                      id="edit-cat"
                      required
                      list="sf-category-suggestions"
                      value={category}
                      onChange={(e) => setCategory(e.target.value)}
                      disabled={!canWrite}
                      className="min-h-[40px] w-full rounded-[var(--sf-radius-md)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-canvas)] px-3 text-sm"
                    />
                    <datalist id="sf-category-suggestions">
                      <option value="Clothing" />
                      <option value="Storage Vessels" />
                      <option value="Accessories" />
                      <option value="Chocolate Bars" />
                      <option value="Gummies" />
                      <option value="Tabs" />
                    </datalist>
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="edit-type" className="block text-xs font-semibold">
                      Product Type
                    </label>
                    <input
                      id="edit-type"
                      required
                      value={productType}
                      onChange={(e) => setProductType(e.target.value)}
                      disabled={!canWrite}
                      className="min-h-[40px] w-full rounded-[var(--sf-radius-md)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-canvas)] px-3 text-sm"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="edit-origin" className="block text-xs font-semibold">
                      Country of Origin
                    </label>
                    <input
                      id="edit-origin"
                      value={countryOfOrigin}
                      onChange={(e) => setCountryOfOrigin(e.target.value)}
                      placeholder="e.g. United Kingdom"
                      disabled={!canWrite}
                      className="min-h-[40px] w-full rounded-[var(--sf-radius-md)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-canvas)] px-3 text-sm"
                    />
                  </div>
                </div>

                {detail.allCollections.length > 0 ? (
                  <div className="space-y-2 border-t border-[var(--sf-border-hairline)] pt-4">
                    <p className="text-xs font-semibold">Assigned Storefront Collections</p>
                    <div className="flex flex-wrap gap-4 text-xs">
                      {detail.allCollections.map((col) => {
                        const checked = selectedCollectionIds.includes(col.id);
                        return (
                          <label
                            key={col.id}
                            className="inline-flex items-center gap-2 cursor-pointer"
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              disabled={!canWrite}
                              onChange={(e) =>
                                setSelectedCollectionIds((prev) =>
                                  e.target.checked
                                    ? [...prev, col.id]
                                    : prev.filter((item) => item !== col.id)
                                )
                              }
                              className="h-4 w-4 accent-[var(--sf-accent-primary)]"
                            />
                            <span>{col.title}</span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                ) : null}

                <div className="space-y-1.5">
                  <label htmlFor="edit-pub-summary" className="block text-xs font-semibold">
                    Public Summary
                  </label>
                  <input
                    id="edit-pub-summary"
                    maxLength={320}
                    value={publicSummary}
                    onChange={(e) => setPublicSummary(e.target.value)}
                    disabled={!canWrite}
                    placeholder="Concise verified summary displayed on product cards"
                    className="min-h-[40px] w-full rounded-[var(--sf-radius-md)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-canvas)] px-3 text-sm"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="edit-pub-desc" className="block text-xs font-semibold">
                    Public Storefront Description
                  </label>
                  <textarea
                    id="edit-pub-desc"
                    rows={4}
                    value={publicDescription}
                    onChange={(e) => setPublicDescription(e.target.value)}
                    disabled={!canWrite}
                    placeholder="Clear, accurate customer-facing product copy without prohibited claims"
                    className="w-full rounded-[var(--sf-radius-md)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-canvas)] p-3 text-sm"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="edit-desc" className="block text-xs font-semibold">
                    Internal Description (Admin Only)
                  </label>
                  <textarea
                    id="edit-desc"
                    rows={3}
                    value={internalDescription}
                    onChange={(e) => setInternalDescription(e.target.value)}
                    disabled={!canWrite}
                    className="w-full rounded-[var(--sf-radius-md)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-canvas)] p-3 text-sm"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="edit-pub-status" className="block text-xs font-semibold">
                    Storefront Visibility
                  </label>
                  <select
                    id="edit-pub-status"
                    value={publicationStatus}
                    onChange={(e) =>
                      setPublicationStatus(
                        e.target.value as 'DRAFT' | 'PREVIEW_ONLY' | 'PUBLISHED' | 'ARCHIVED'
                      )
                    }
                    disabled={!canWrite}
                    className="min-h-[40px] w-full rounded-[var(--sf-radius-md)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-canvas)] px-3 text-sm"
                  >
                    <option value="DRAFT">DRAFT</option>
                    <option value="PREVIEW_ONLY">PREVIEW_ONLY</option>
                    <option value="PUBLISHED">
                      PUBLISHED (Eligibility Checks Enforced)
                    </option>
                    <option value="ARCHIVED">ARCHIVED</option>
                  </select>
                </div>

                {canWrite ? (
                  <Button type="submit" variant="primary" size="sm" disabled={saving}>
                    <Save className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{saving ? 'Saving...' : 'Save Specification & Collections'}</span>
                  </Button>
                ) : null}
              </form>

              {/* Product Imagery Card */}
              <div className="rounded-[var(--sf-radius-lg)] border border-[var(--sf-border-hairline)] bg-[var(--sf-bg-surface)] p-6">
                <ProductImageManager
                  images={images}
                  onChange={handleSaveImagesOnly}
                  disabled={!canWrite}
                  csrfToken={csrfToken}
                  productName={name}
                />
              </div>
            </div>

            {/* Right 5 Cols: Publication Gate, Variants Manager, History */}
            <div className="lg:col-span-5 space-y-6">
              {/* Publication Eligibility & Simplified Publish Card */}
              <div className="rounded-[var(--sf-radius-lg)] border border-[var(--sf-border-hairline)] bg-[var(--sf-bg-surface)] p-5 space-y-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h2 className="text-base font-semibold text-[var(--sf-text-primary)]">
                      Storefront Publication Gate
                    </h2>
                    <p className="text-xs text-[var(--sf-text-muted)]">
                      {detail.eligibility.ordinaryNonControlled
                        ? 'Ordinary merchandise track: verified UK GBP price and public description required.'
                        : 'Strict compliance track: requires verified supplier, non-expired COA/documents, and compliance sign-off.'}
                    </p>
                  </div>
                </div>

                {detail.eligibility.eligible ? (
                  <div className="flex items-start gap-2.5 rounded-[var(--sf-radius-md)] border border-[var(--sf-status-approved)]/25 bg-[var(--sf-status-approved-bg)] p-3 text-xs text-[var(--sf-status-approved)]">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                    <div>
                      <p className="font-semibold">Live on Public Storefront</p>
                      <p className="mt-0.5">
                        All eligibility criteria pass and this product is visible at{' '}
                        <span className="font-mono">/products/{detail.product.slug}</span>.
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2 rounded-[var(--sf-radius-md)] border border-[var(--sf-border-hairline)] bg-[var(--sf-bg-canvas)] p-3.5 text-xs">
                    <p className="font-semibold text-[var(--sf-text-primary)]">
                      Current Publication Blockers:
                    </p>
                    <ul className="space-y-1.5 text-[var(--sf-text-secondary)]">
                      {detail.eligibility.rejectionReasons.map((code) => (
                        <li key={code} className="flex items-start gap-2">
                          <AlertTriangle
                            className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--sf-status-pending)]"
                            aria-hidden="true"
                          />
                          <span>{REJECTION_REASON_LABELS[code] ?? code}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Merchandise Curation Checklist */}
                {(() => {
                  const hasValidName = name.trim().length >= 2;
                  const hasPublicDescription = publicDescription.trim().length >= 10;
                  const hasCollection = selectedCollectionIds.length > 0;
                  const hasActivePricedVariant = detail.variants.some(
                    (v) => v.variantStatus === 'ACTIVE' && v.priceMinorUnits > 0
                  );
                  const hasAvailableStatus = detail.variants.some(
                    (v) =>
                      v.variantStatus === 'ACTIVE' &&
                      v.availabilityStatus !== 'PREVIEW_UNAVAILABLE'
                  );
                  const hasCompleteVariantInfo =
                    detail.variants.length > 0 &&
                    detail.variants.every(
                      (v) =>
                        v.variantStatus === 'ARCHIVED' ||
                        Boolean((v.size || v.variantName || '').trim())
                    );
                  const hasCustomImage = images.length > 0;

                  const checklistItems = [
                    {
                      label: 'Ordinary non-controlled classification',
                      ready:
                        detail.eligibility.ordinaryNonControlled &&
                        !detail.product.containsControlledSubstance,
                      detail: detail.product.containsControlledSubstance
                        ? 'Blocked (controlled flag)'
                        : detail.eligibility.ordinaryNonControlled
                        ? 'Confirmed ordinary merchandise'
                        : 'Requires strict 5-point compliance dossier',
                    },
                    {
                      label: 'Product name & public description (min 10 chars)',
                      ready: hasValidName && hasPublicDescription,
                      detail: hasPublicDescription
                        ? `${publicDescription.trim().length} characters curated`
                        : 'Missing description — add curated public storefront copy',
                    },
                    {
                      label: 'Studio product photograph',
                      ready: hasCustomImage,
                      detail: hasCustomImage
                        ? `${images.length} studio image(s) attached`
                        : 'Missing product photograph (approved botanical SVG placeholder active until uploaded)',
                    },
                    {
                      label: 'Assigned storefront collection',
                      ready: hasCollection,
                      detail: hasCollection
                        ? `${selectedCollectionIds.length} collection(s) linked`
                        : 'Missing collection assignment — select at least 1 collection on the left',
                    },
                    {
                      label: 'UK GBP retail price (> £0.00 on active variant)',
                      ready: hasActivePricedVariant,
                      detail: hasActivePricedVariant
                        ? 'Explicit GBP price saved'
                        : 'Missing GBP prices — enter UK GBP price below and click Save All Variants',
                    },
                    {
                      label: 'Complete variant sizes, SKU & availability',
                      ready: hasCompleteVariantInfo && hasAvailableStatus,
                      detail: `${detail.variants.length} variant(s) · SKU: ${
                        sku.trim() || 'unassigned'
                      } · ${
                        !hasCompleteVariantInfo
                          ? 'Missing or incomplete variant information'
                          : hasAvailableStatus
                          ? 'Availability set for release'
                          : 'Missing availability — update from PREVIEW_UNAVAILABLE'
                      }`,
                    },
                  ];

                  return (
                    <div className="space-y-2 rounded-[var(--sf-radius-md)] border border-[var(--sf-border-hairline)] bg-[var(--sf-bg-canvas)] p-3.5 text-xs">
                      <p className="font-semibold text-[var(--sf-text-primary)]">
                        Release Readiness Checklist
                      </p>
                      <ul className="space-y-1.5">
                        {checklistItems.map((check) => (
                          <li key={check.label} className="flex items-start gap-2">
                            {check.ready ? (
                              <CheckCircle2
                                className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--sf-status-approved)]"
                                aria-hidden="true"
                              />
                            ) : (
                              <CircleDashed
                                className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--sf-status-pending)]"
                                aria-hidden="true"
                              />
                            )}
                            <div className="min-w-0">
                              <span className="font-medium text-[var(--sf-text-primary)]">
                                {check.label}
                              </span>
                              <span className="block text-[11px] text-[var(--sf-text-muted)]">
                                {check.detail}
                              </span>
                            </div>
                          </li>
                        ))}
                      </ul>
                    </div>
                  );
                })()}

                {canWrite &&
                detail.eligibility.ordinaryNonControlled &&
                !detail.product.containsControlledSubstance ? (
                  <div className="flex flex-wrap gap-2 border-t border-[var(--sf-border-hairline)] pt-3">
                    <Button
                      type="button"
                      variant="primary"
                      size="sm"
                      disabled={publishing}
                      onClick={() => {
                        setConfirmChecked(false);
                        setConfirmModalOpen(true);
                      }}
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>
                        {publishing
                          ? 'Publishing...'
                          : detail.product.publicationStatus === 'PUBLISHED'
                          ? 'Re-verify & Confirm Published State'
                          : 'Approve & Publish (Simplified)'}
                      </span>
                    </Button>

                    {detail.product.publicationStatus === 'PUBLISHED' ? (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={publishing}
                        onClick={() => handleSimplifiedPublish(false, true)}
                      >
                        Withdraw to Preview
                      </Button>
                    ) : null}
                  </div>
                ) : (
                  <div className="border-t border-[var(--sf-border-hairline)] pt-3 text-xs text-[var(--sf-text-muted)]">
                    Ingestible/botanical products cannot use simplified publishing. Complete full verification in{' '}
                    <Link
                      to={`/admin/compliance/${detail.product.id}`}
                      className="font-semibold text-[var(--sf-accent-primary)] hover:underline"
                    >
                      Compliance Dossier
                    </Link>
                    .
                  </div>
                )}
              </div>

              {/* Variants & UK GBP Pricing Manager */}
              <div className="rounded-[var(--sf-radius-lg)] border border-[var(--sf-border-hairline)] bg-[var(--sf-bg-surface)] p-5 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base font-semibold text-[var(--sf-text-primary)]">
                      Variants &amp; UK GBP Pricing ({detail.variants.length})
                    </h2>
                    <p className="text-xs text-[var(--sf-text-muted)]">
                      Set UK GBP retail prices in pounds/pence (stored as integer minor units).
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {canWrite && detail.variants.length > 1 ? (
                      <Button
                        type="button"
                        variant="primary"
                        size="sm"
                        disabled={savingAllVariants}
                        onClick={handleSaveAllVariants}
                      >
                        <Save className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{savingAllVariants ? 'Saving All...' : 'Save All Variants'}</span>
                      </Button>
                    ) : null}
                    {canWrite ? (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => setShowAddVariant((v) => !v)}
                      >
                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Add Variant</span>
                      </Button>
                    ) : null}
                  </div>
                </div>

                {canWrite && detail.variants.length > 1 ? (
                  <div className="rounded-[var(--sf-radius-md)] border border-[var(--sf-border-hairline)] bg-[var(--sf-bg-canvas)] p-3 space-y-2.5 text-xs">
                    <p className="font-semibold text-[var(--sf-text-primary)]">
                      Batch Apply to All Active Sizes / Options
                    </p>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        placeholder="UK Price (£ GBP)"
                        value={bulkPricePounds}
                        onChange={(e) => setBulkPricePounds(e.target.value)}
                        className="min-h-[34px] rounded-[var(--sf-radius-sm)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-surface)] px-2.5 font-mono tabular-nums"
                      />
                      <input
                        type="number"
                        min="0"
                        placeholder="Inventory qty"
                        value={bulkInventory}
                        onChange={(e) => setBulkInventory(e.target.value)}
                        className="min-h-[34px] rounded-[var(--sf-radius-sm)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-surface)] px-2.5 font-mono tabular-nums"
                      />
                      <select
                        value={bulkAvailability}
                        onChange={(e) =>
                          setBulkAvailability(e.target.value as AvailabilityStatus)
                        }
                        className="min-h-[34px] rounded-[var(--sf-radius-sm)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-surface)] px-2"
                      >
                        <option value="IN_STOCK">IN_STOCK</option>
                        <option value="LOW_STOCK">LOW_STOCK</option>
                        <option value="PRE_ORDER">PRE_ORDER</option>
                        <option value="OUT_OF_STOCK">OUT_OF_STOCK</option>
                        <option value="PREVIEW_UNAVAILABLE">PREVIEW_UNAVAILABLE</option>
                      </select>
                    </div>
                    <div className="flex justify-end">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={handleApplyBulkToDrafts}
                      >
                        Apply to Active Drafts
                      </Button>
                    </div>
                  </div>
                ) : null}

                {showAddVariant && canWrite ? (
                  <form
                    onSubmit={handleCreateVariant}
                    className="rounded-[var(--sf-radius-md)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-canvas)] p-3.5 space-y-3 text-xs"
                  >
                    <p className="font-semibold text-[var(--sf-text-primary)]">
                      New Variant
                    </p>
                    <div className="grid grid-cols-2 gap-2.5">
                      <input
                        required
                        placeholder="Variant name (e.g. Medium)"
                        value={newVarName}
                        onChange={(e) => setNewVarName(e.target.value)}
                        className="col-span-2 min-h-[36px] rounded-[var(--sf-radius-sm)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-surface)] px-2.5"
                      />
                      <input
                        placeholder="Size / Pack Size"
                        value={newVarSize}
                        onChange={(e) => setNewVarSize(e.target.value)}
                        className="min-h-[36px] rounded-[var(--sf-radius-sm)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-surface)] px-2.5"
                      />
                      <input
                        placeholder="Packaging"
                        value={newVarPackaging}
                        onChange={(e) => setNewVarPackaging(e.target.value)}
                        className="min-h-[36px] rounded-[var(--sf-radius-sm)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-surface)] px-2.5"
                      />
                      <input
                        placeholder="Variant SKU (optional)"
                        value={newVarSku}
                        onChange={(e) => setNewVarSku(e.target.value)}
                        className="min-h-[36px] rounded-[var(--sf-radius-sm)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-surface)] px-2.5 font-mono"
                      />
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        required
                        placeholder="UK Price GBP"
                        value={newVarPrice}
                        onChange={(e) => setNewVarPrice(e.target.value)}
                        className="min-h-[36px] rounded-[var(--sf-radius-sm)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-surface)] px-2.5 font-mono tabular-nums"
                      />
                      <input
                        type="number"
                        min="0"
                        placeholder="Inventory qty"
                        value={newVarInventory}
                        onChange={(e) => setNewVarInventory(e.target.value)}
                        className="min-h-[36px] rounded-[var(--sf-radius-sm)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-surface)] px-2.5 font-mono tabular-nums"
                      />
                      <select
                        value={newVarAvailability}
                        onChange={(e) =>
                          setNewVarAvailability(e.target.value as AvailabilityStatus)
                        }
                        className="min-h-[36px] rounded-[var(--sf-radius-sm)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-surface)] px-2"
                      >
                        <option value="IN_STOCK">IN_STOCK</option>
                        <option value="LOW_STOCK">LOW_STOCK</option>
                        <option value="PRE_ORDER">PRE_ORDER</option>
                        <option value="OUT_OF_STOCK">OUT_OF_STOCK</option>
                        <option value="PREVIEW_UNAVAILABLE">PREVIEW_UNAVAILABLE</option>
                      </select>
                    </div>
                    <div className="flex justify-end gap-2">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => setShowAddVariant(false)}
                      >
                        Cancel
                      </Button>
                      <Button
                        type="submit"
                        variant="primary"
                        size="sm"
                        disabled={creatingVariant}
                      >
                        {creatingVariant ? 'Adding...' : 'Create Variant'}
                      </Button>
                    </div>
                  </form>
                ) : null}

                <div className="space-y-3">
                  {detail.variants.map((v) => {
                    const draft = variantDrafts[v.id] ?? toDraft(v);
                    return (
                      <div
                        key={v.id}
                        className={`rounded-[var(--sf-radius-md)] border border-[var(--sf-border-hairline)] bg-[var(--sf-bg-canvas)] p-3.5 space-y-2.5 text-xs ${
                          draft.variantStatus === 'ARCHIVED' ? 'opacity-65' : ''
                        }`}
                      >
                        <div className="grid grid-cols-2 gap-2">
                          <div className="col-span-2 space-y-1">
                            <label className="block text-[11px] font-medium text-[var(--sf-text-muted)]">
                              Variant Name
                            </label>
                            <input
                              type="text"
                              value={draft.variantName}
                              disabled={!canWrite}
                              onChange={(e) =>
                                updateDraftField(v.id, 'variantName', e.target.value)
                              }
                              className="min-h-[34px] w-full rounded-[var(--sf-radius-sm)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-surface)] px-2.5"
                            />
                          </div>

                          <div className="space-y-1">
                            <label className="block text-[11px] font-medium text-[var(--sf-text-muted)]">
                              UK Price (£ GBP)
                            </label>
                            <input
                              type="number"
                              step="0.01"
                              min="0"
                              value={draft.pricePounds}
                              disabled={!canWrite}
                              onChange={(e) =>
                                updateDraftField(v.id, 'pricePounds', e.target.value)
                              }
                              className="min-h-[34px] w-full rounded-[var(--sf-radius-sm)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-surface)] px-2.5 font-mono tabular-nums"
                            />
                          </div>

                          <div className="space-y-1">
                            <label className="block text-[11px] font-medium text-[var(--sf-text-muted)]">
                              Variant SKU
                            </label>
                            <input
                              type="text"
                              value={draft.sku}
                              placeholder="Unassigned"
                              disabled={!canWrite}
                              onChange={(e) => updateDraftField(v.id, 'sku', e.target.value)}
                              className="min-h-[34px] w-full rounded-[var(--sf-radius-sm)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-surface)] px-2.5 font-mono"
                            />
                          </div>

                          <div className="space-y-1">
                            <label className="block text-[11px] font-medium text-[var(--sf-text-muted)]">
                              Size / Pack Size
                            </label>
                            <input
                              type="text"
                              value={draft.size}
                              disabled={!canWrite}
                              onChange={(e) => updateDraftField(v.id, 'size', e.target.value)}
                              className="min-h-[34px] w-full rounded-[var(--sf-radius-sm)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-surface)] px-2.5"
                            />
                          </div>

                          <div className="space-y-1">
                            <label className="block text-[11px] font-medium text-[var(--sf-text-muted)]">
                              Inventory Qty
                            </label>
                            <input
                              type="number"
                              min="0"
                              value={draft.inventoryQuantity}
                              disabled={!canWrite}
                              onChange={(e) =>
                                updateDraftField(v.id, 'inventoryQuantity', e.target.value)
                              }
                              className="min-h-[34px] w-full rounded-[var(--sf-radius-sm)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-surface)] px-2.5 font-mono tabular-nums"
                            />
                          </div>

                          <div className="space-y-1">
                            <label className="block text-[11px] font-medium text-[var(--sf-text-muted)]">
                              Availability
                            </label>
                            <select
                              value={draft.availabilityStatus}
                              disabled={!canWrite}
                              onChange={(e) =>
                                updateDraftField(
                                  v.id,
                                  'availabilityStatus',
                                  e.target.value as AvailabilityStatus
                                )
                              }
                              className="min-h-[34px] w-full rounded-[var(--sf-radius-sm)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-surface)] px-2"
                            >
                              <option value="IN_STOCK">IN_STOCK</option>
                              <option value="LOW_STOCK">LOW_STOCK</option>
                              <option value="PRE_ORDER">PRE_ORDER</option>
                              <option value="OUT_OF_STOCK">OUT_OF_STOCK</option>
                              <option value="PREVIEW_UNAVAILABLE">PREVIEW_UNAVAILABLE</option>
                            </select>
                          </div>

                          <div className="space-y-1">
                            <label className="block text-[11px] font-medium text-[var(--sf-text-muted)]">
                              Variant Status
                            </label>
                            <select
                              value={draft.variantStatus}
                              disabled={!canWrite}
                              onChange={(e) =>
                                updateDraftField(
                                  v.id,
                                  'variantStatus',
                                  e.target.value as 'ACTIVE' | 'ARCHIVED'
                                )
                              }
                              className="min-h-[34px] w-full rounded-[var(--sf-radius-sm)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-surface)] px-2"
                            >
                              <option value="ACTIVE">ACTIVE</option>
                              <option value="ARCHIVED">ARCHIVED</option>
                            </select>
                          </div>
                        </div>

                        {canWrite ? (
                          <div className="flex items-center justify-between pt-1">
                            <span className="font-mono text-[11px] text-[var(--sf-text-muted)] tabular-nums">
                              Stored: {formatMinorGBP(v.priceMinorUnits)}
                            </span>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              disabled={savingVariantId === v.id}
                              onClick={() => handleSaveVariant(v.id)}
                            >
                              {savingVariantId === v.id ? 'Saving...' : 'Save Variant'}
                            </Button>
                          </div>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Status Transition History */}
              <div className="rounded-[var(--sf-radius-lg)] border border-[var(--sf-border-hairline)] bg-[var(--sf-bg-surface)] p-5 space-y-3">
                <h2 className="text-base font-semibold">Status Transition History</h2>
                <ul className="space-y-2.5 text-xs">
                  {detail.history.map((entry) => (
                    <li
                      key={entry.id}
                      className="border-b border-[var(--sf-border-hairline)] pb-2 last:border-b-0"
                    >
                      <p className="font-mono font-semibold">
                        {entry.previousStatus} -&gt; {entry.newStatus}
                      </p>
                      <p className="mt-0.5 text-[var(--sf-text-secondary)]">
                        {entry.reason}
                      </p>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>

          {/* Unpublished Storefront Preview Modal */}
          {previewPayload ? (
            <div
              className="fixed inset-0 z-50 flex items-center justify-center p-4"
              role="dialog"
              aria-modal="true"
              aria-label="Storefront product page preview"
            >
              <div
                className="fixed inset-0 bg-[#16211b]/55 backdrop-blur-[1px]"
                onClick={() => setPreviewPayload(null)}
                aria-hidden="true"
              />
              <div className="relative z-10 max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-[var(--sf-radius-lg)] border border-[var(--sf-border-hairline)] bg-[var(--sf-bg-canvas)] p-6 shadow-2xl space-y-5">
                <div className="flex items-start justify-between gap-4 border-b border-[var(--sf-border-hairline)] pb-4">
                  <div className="space-y-1">
                    <p className="font-mono text-[11px] uppercase tracking-wider text-[var(--sf-accent-primary)]">
                      Authorised Admin Storefront Preview ·{' '}
                      {previewPayload.isPublished
                        ? 'LIVE ON STOREFRONT'
                        : 'PREVIEW ONLY (HIDDEN FROM PUBLIC)'}
                    </p>
                    <h2 className="text-xl font-semibold text-[var(--sf-text-primary)]">
                      {previewPayload.previewProduct.name}
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => setPreviewPayload(null)}
                    aria-label="Close storefront preview"
                    className="flex h-9 w-9 items-center justify-center rounded-[var(--sf-radius-sm)] text-[var(--sf-text-secondary)] hover:bg-[var(--sf-bg-subtle)] cursor-pointer"
                  >
                    <X className="h-5 w-5" aria-hidden="true" />
                  </button>
                </div>

                <div className="grid grid-cols-1 gap-6 sm:grid-cols-12">
                  <div className="sm:col-span-5 space-y-2">
                    <div className="overflow-hidden rounded-[var(--sf-radius-md)] border border-[var(--sf-border-hairline)] bg-[var(--sf-bg-surface)]">
                      <MediaFrame
                        src={previewPayload.previewProduct.images[0]?.url ?? ''}
                        alt={
                          previewPayload.previewProduct.images[0]?.alt ??
                          previewPayload.previewProduct.name
                        }
                        aspectClassName="aspect-[4/3]"
                      />
                    </div>
                    <p className="text-[11px] text-[var(--sf-text-muted)]">
                      {previewPayload.hasCustomImages
                        ? `${previewPayload.previewProduct.images.length} studio image(s)`
                        : 'Displaying approved botanical SVG placeholder'}
                    </p>
                  </div>

                  <div className="sm:col-span-7 space-y-4">
                    <div className="space-y-1">
                      <p className="text-xs font-medium text-[var(--sf-text-muted)]">
                        {previewPayload.previewProduct.category} ·{' '}
                        {previewPayload.previewProduct.collectionSlugs.length > 0
                          ? `Collections: ${previewPayload.previewProduct.collectionSlugs.join(', ')}`
                          : 'No collections assigned yet'}
                      </p>
                      <p className="font-mono text-lg font-semibold tabular-nums text-[var(--sf-text-primary)]">
                        {previewPayload.previewProduct.variants.length > 0
                          ? formatMinorGBP(
                              previewPayload.previewProduct.variants[0].priceMinorUnits ?? 0
                            )
                          : 'Pricing Pending (no active priced variants saved yet)'}
                      </p>
                    </div>

                    <p className="text-sm leading-relaxed text-[var(--sf-text-secondary)]">
                      {previewPayload.previewProduct.description ||
                        'Public description not yet curated.'}
                    </p>

                    <div className="space-y-1.5">
                      <p className="text-xs font-semibold text-[var(--sf-text-primary)]">
                        Saved Storefront Variants ({previewPayload.previewProduct.variants.length})
                      </p>
                      {previewPayload.previewProduct.variants.length > 0 ? (
                        <div className="flex flex-wrap gap-2">
                          {previewPayload.previewProduct.variants.map((v) => (
                            <span
                              key={v.id}
                              className="inline-flex items-center gap-1.5 rounded-[var(--sf-radius-sm)] border border-[var(--sf-border-hairline)] bg-[var(--sf-bg-surface)] px-2.5 py-1 text-xs"
                            >
                              <span className="font-medium">{v.optionLabel}</span>
                              <span className="font-mono text-[11px] text-[var(--sf-text-muted)] tabular-nums">
                                {formatMinorGBP(v.priceMinorUnits ?? 0)}
                              </span>
                            </span>
                          ))}
                        </div>
                      ) : (
                        <p className="text-xs text-[var(--sf-status-pending)]">
                          No active GBP-priced variants saved yet. Remember to click &ldquo;Save All Variants&rdquo; before publishing.
                        </p>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex justify-end gap-2 border-t border-[var(--sf-border-hairline)] pt-4">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setPreviewPayload(null)}
                  >
                    Close Preview
                  </Button>
                </div>
              </div>
            </div>
          ) : null}

          {/* Explicit Publish Confirmation Modal */}
          {confirmModalOpen ? (
            <div
              className="fixed inset-0 z-50 flex items-center justify-center p-4"
              role="dialog"
              aria-modal="true"
              aria-label="Confirm storefront publication"
            >
              <div
                className="fixed inset-0 bg-[#16211b]/55 backdrop-blur-[1px]"
                onClick={() => setConfirmModalOpen(false)}
                aria-hidden="true"
              />
              <div className="relative z-10 w-full max-w-lg rounded-[var(--sf-radius-lg)] border border-[var(--sf-border-hairline)] bg-[var(--sf-bg-surface)] p-6 shadow-2xl space-y-5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="font-mono text-[11px] uppercase tracking-wider text-[var(--sf-accent-primary)]">
                      Explicit Publication Confirmation
                    </p>
                    <h2 className="mt-1 text-lg font-semibold text-[var(--sf-text-primary)]">
                      Publish &ldquo;{name.trim() || detail.product.name}&rdquo;?
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => setConfirmModalOpen(false)}
                    aria-label="Cancel publish confirmation"
                    className="flex h-8 w-8 items-center justify-center rounded-[var(--sf-radius-sm)] text-[var(--sf-text-muted)] hover:bg-[var(--sf-bg-subtle)] cursor-pointer"
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>

                <div className="rounded-[var(--sf-radius-md)] border border-[var(--sf-border-hairline)] bg-[var(--sf-bg-canvas)] p-3.5 text-xs space-y-1.5 text-[var(--sf-text-secondary)]">
                  <p>
                    <strong className="text-[var(--sf-text-primary)]">Collections:</strong>{' '}
                    {selectedCollectionIds.length > 0
                      ? `${selectedCollectionIds.length} assigned`
                      : 'None selected (required before publish)'}
                  </p>
                  <p>
                    <strong className="text-[var(--sf-text-primary)]">Imagery:</strong>{' '}
                    {images.length > 0
                      ? `${images.length} attached photograph(s)`
                      : 'Approved botanical SVG placeholder'}
                  </p>
                  <p>
                    <strong className="text-[var(--sf-text-primary)]">Active Variants:</strong>{' '}
                    {detail.variants.filter((v) => v.variantStatus === 'ACTIVE' && v.priceMinorUnits > 0).length}{' '}
                    with explicit GBP pricing above £0.00
                  </p>
                  <p>
                    <strong className="text-[var(--sf-text-primary)]">Preview Mode Guard:</strong>{' '}
                    Purchasing and checkout remain locked even once published.
                  </p>
                </div>

                <label className="flex items-start gap-2.5 text-xs text-[var(--sf-text-primary)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={confirmChecked}
                    onChange={(e) => setConfirmChecked(e.target.checked)}
                    className="mt-0.5 h-4 w-4 accent-[var(--sf-accent-primary)]"
                  />
                  <span>
                    I have verified this ordinary non-controlled merchandise listing, UK GBP variant pricing, collection assignment, and imagery/placeholder for public display at <span className="font-mono">/products/{detail.product.slug}</span>.
                  </span>
                </label>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--sf-border-hairline)] pt-4">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setConfirmModalOpen(false);
                      void handleOpenPreview();
                    }}
                  >
                    <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Preview First</span>
                  </Button>
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setConfirmModalOpen(false)}
                    >
                      Cancel
                    </Button>
                    <Button
                      type="button"
                      variant="primary"
                      size="sm"
                      disabled={!confirmChecked || publishing}
                      onClick={() => handleSimplifiedPublish(true, true)}
                    >
                      {publishing ? 'Publishing...' : 'Confirm & Publish'}
                    </Button>
                  </div>
                </div>
              </div>
            </div>
          ) : null}
        </div>
      )}
    </AdminLayout>
  );
}
