import type {
  ComplianceReviewStatus,
  Product,
  ProductVariant,
  PublicationStatus,
} from '../types/product.ts';
import type { CheckoutRejectionReason, PurchaseEligibilityResult } from '../types/order.ts';

const COMPLIANCE_LABELS: Record<ComplianceReviewStatus, string> = {
  PENDING_REVIEW: 'Pending Review',
  APPROVED: 'Approved',
  REJECTED: 'Rejected',
  BLOCKED: 'Blocked',
};

const PUBLICATION_LABELS: Record<PublicationStatus, string> = {
  DRAFT: 'Draft',
  PREVIEW_ONLY: 'Preview Only',
  PUBLISHED: 'Published',
  ARCHIVED: 'Archived',
};

export function getComplianceLabel(status: ComplianceReviewStatus): string {
  return COMPLIANCE_LABELS[status];
}

export function getPublicationLabel(status: PublicationStatus): string {
  return PUBLICATION_LABELS[status];
}

export function evaluateProductLaunchEligibility(
  product: Product,
  variant: ProductVariant | undefined,
  options: { previewMode: boolean }
): PurchaseEligibilityResult {
  const reasons: CheckoutRejectionReason[] = [];

  if (options.previewMode) {
    reasons.push('PREVIEW_MODE_ACTIVE');
  }

  if (product.compliance.containsControlledSubstance) {
    reasons.push('CONTROLLED_SUBSTANCE_PROHIBITED');
  }

  if (product.compliance.reviewStatus !== 'APPROVED') {
    reasons.push('COMPLIANCE_NOT_APPROVED');
  }

  if (product.publicationStatus !== 'PUBLISHED') {
    reasons.push('NOT_PUBLISHED');
  }

  if (!variant) {
    reasons.push('VARIANT_NOT_FOUND');
  } else if (
    variant.stockStatus === 'OUT_OF_STOCK' ||
    variant.stockStatus === 'PREVIEW_UNAVAILABLE' ||
    variant.inventoryQuantity <= 0
  ) {
    reasons.push('OUT_OF_STOCK');
  }

  const purchasable = reasons.length === 0;

  let humanReadableReason = 'Eligible for purchase';
  if (reasons.includes('CONTROLLED_SUBSTANCE_PROHIBITED')) {
    humanReadableReason =
      'Prohibited item: products containing unauthorised or controlled substances cannot be sold.';
  } else if (reasons.includes('PREVIEW_MODE_ACTIVE')) {
    humanReadableReason =
      'Storefront is operating in Preview Mode. Purchasing and checkout are disabled.';
  } else if (reasons.includes('COMPLIANCE_NOT_APPROVED')) {
    humanReadableReason = `Compliance status is "${getComplianceLabel(product.compliance.reviewStatus)}". Only APPROVED products may launch.`;
  } else if (reasons.includes('NOT_PUBLISHED')) {
    humanReadableReason = `Publication status is "${getPublicationLabel(product.publicationStatus)}".`;
  } else if (reasons.includes('OUT_OF_STOCK') || reasons.includes('VARIANT_NOT_FOUND')) {
    humanReadableReason = 'Selected variant is unavailable.';
  }

  return {
    purchasable,
    reasons,
    humanReadableReason,
    complianceStatus: product.compliance.reviewStatus,
    publicationStatus: product.publicationStatus,
  };
}
