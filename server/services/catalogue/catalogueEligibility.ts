import type { ProductComplianceReviewRow } from '../../db/schema/compliance.ts';
import type { ProductDocumentationRow } from '../../db/schema/documents.ts';
import type { ProductRow } from '../../db/schema/products.ts';
import type { SupplierRow } from '../../db/schema/suppliers.ts';
import type { ProductVariantRow } from '../../db/schema/variants.ts';

export const ORDINARY_MERCHANDISE_CATEGORIES = [
  'clothing',
  'apparel',
  'merchandise',
  'accessories',
  'storage vessels',
  'conservatory & storage vessels',
  'homeware',
  'kitchenware',
  'vessels',
  'tools',
] as const;

export const INGESTIBLE_OR_RESTRICTED_TERMS = [
  'mushroom',
  'gummy',
  'gummies',
  'chocolate',
  'edible',
  'tabs',
  'tablet',
  'capsule',
  'tincture',
  'extract',
  'infusion',
  'honey',
  'tea',
  'cordial',
  'supplement',
  'psilocybin',
  'psilocin',
  'amanita',
  'muscimol',
  'ibotenic',
  'cannabis',
  'thc',
  'cbd',
  'kratom',
] as const;

export function isOrdinaryNonControlledProduct(product: {
  readonly name: string;
  readonly category: string;
  readonly productType?: string | null;
  readonly internalDescription?: string | null;
  readonly containsControlledSubstance: boolean;
}): boolean {
  if (product.containsControlledSubstance) {
    return false;
  }

  const normalizedCategory = product.category.trim().toLowerCase();
  const normalizedType = (product.productType ?? '').trim().toLowerCase();
  const isOrdinaryCategory =
    ORDINARY_MERCHANDISE_CATEGORIES.includes(
      normalizedCategory as (typeof ORDINARY_MERCHANDISE_CATEGORIES)[number]
    ) ||
    ORDINARY_MERCHANDISE_CATEGORIES.includes(
      normalizedType as (typeof ORDINARY_MERCHANDISE_CATEGORIES)[number]
    );

  if (!isOrdinaryCategory) {
    return false;
  }

  const combinedText = [
    product.name,
    product.category,
    product.productType ?? '',
    product.internalDescription ?? '',
  ]
    .join(' ')
    .toLowerCase();

  for (const term of INGESTIBLE_OR_RESTRICTED_TERMS) {
    const pattern = new RegExp(`\\b${term}\\b`, 'i');
    if (pattern.test(combinedText)) {
      return false;
    }
  }

  return true;
}

export interface PublicEligibilityCandidate {
  readonly product: Pick<
    ProductRow,
    | 'id'
    | 'name'
    | 'slug'
    | 'publicDescription'
    | 'category'
    | 'productStatus'
    | 'complianceStatus'
    | 'publicationStatus'
    | 'containsControlledSubstance'
  > & {
    readonly productType?: string | null;
    readonly internalDescription?: string | null;
  };
  readonly supplier: Pick<
    SupplierRow,
    'verificationStatus'
  > | null;
  readonly latestReview: Pick<
    ProductComplianceReviewRow,
    | 'reviewStatus'
    | 'ingredientsVerified'
    | 'supplierVerified'
    | 'documentationVerified'
    | 'allergenInformationVerified'
    | 'legalClassificationVerified'
  > | null;
  readonly documents: readonly Pick<
    ProductDocumentationRow,
    'documentStatus' | 'expiryDate'
  >[];
  readonly variants: readonly (Pick<ProductVariantRow, 'priceMinorUnits'> & {
    readonly variantStatus?: 'ACTIVE' | 'ARCHIVED';
  })[];
}

export interface PublicEligibilityOutcome {
  readonly eligible: boolean;
  readonly ordinaryNonControlled: boolean;
  readonly rejectionReasons: readonly string[];
}

export function evaluatePublicCatalogueEligibility(
  candidate: PublicEligibilityCandidate,
  now: Date = new Date()
): PublicEligibilityOutcome {
  const rejectionReasons: string[] = [];
  const { product, supplier, latestReview, documents, variants } = candidate;
  const ordinaryNonControlled = isOrdinaryNonControlledProduct(product);

  if (product.containsControlledSubstance) {
    rejectionReasons.push('CONTROLLED_SUBSTANCE_PROHIBITED');
  }

  if (product.complianceStatus !== 'APPROVED') {
    rejectionReasons.push('COMPLIANCE_NOT_APPROVED');
  }

  if (product.productStatus !== 'APPROVED') {
    rejectionReasons.push('PRODUCT_NOT_APPROVED');
  }

  if (product.publicationStatus !== 'PUBLISHED') {
    rejectionReasons.push('NOT_PUBLISHED');
  }

  if (!ordinaryNonControlled) {
    if (
      !latestReview ||
      latestReview.reviewStatus !== 'APPROVED' ||
      !latestReview.ingredientsVerified ||
      !latestReview.supplierVerified ||
      !latestReview.documentationVerified ||
      !latestReview.allergenInformationVerified ||
      !latestReview.legalClassificationVerified
    ) {
      rejectionReasons.push('MISSING_APPROVED_COMPLIANCE_REVIEW');
    }

    if (!supplier || supplier.verificationStatus !== 'VERIFIED') {
      rejectionReasons.push('SUPPLIER_NOT_VERIFIED');
    }

    const hasValidVerifiedDoc = documents.some(
      (doc) =>
        doc.documentStatus === 'VERIFIED' &&
        (!doc.expiryDate || doc.expiryDate.getTime() > now.getTime())
    );
    if (!hasValidVerifiedDoc) {
      rejectionReasons.push('MISSING_VERIFIED_DOCUMENTATION');
    }
  }

  if (
    product.name.trim().length === 0 ||
    product.slug.trim().length === 0 ||
    !product.publicDescription ||
    product.publicDescription.trim().length === 0
  ) {
    rejectionReasons.push('MISSING_PUBLIC_PRESENTATION');
  }

  const hasValidVariantPrice = variants.some(
    (variant) =>
      variant.variantStatus !== 'ARCHIVED' &&
      Number.isInteger(variant.priceMinorUnits) &&
      variant.priceMinorUnits > 0
  );
  if (!hasValidVariantPrice) {
    rejectionReasons.push('MISSING_VALID_VARIANT_PRICING');
  }

  return {
    eligible: rejectionReasons.length === 0,
    ordinaryNonControlled,
    rejectionReasons,
  };
}
