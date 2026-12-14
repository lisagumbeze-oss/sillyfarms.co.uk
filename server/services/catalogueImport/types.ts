import type {
  EvidenceConfidence,
  ImportMappedFields,
} from '../../db/schema/catalogueImport.ts';

export type ImportMatchStatus =
  | 'UNMATCHED'
  | 'EXACT_MATCH'
  | 'POTENTIAL_MATCH'
  | 'SIMILAR_PRODUCT'
  | 'VARIANT_CONFLICT'
  | 'DIFFERENT_PACKAGING'
  | 'CONFLICTING_RECORDS'
  | 'MERGED'
  | 'NEW_PRODUCT';

export type ImportDataQualityStatus =
  | 'INCOMPLETE'
  | 'NEEDS_MAPPING'
  | 'MISSING_SUPPLIER'
  | 'MISSING_DOCUMENTATION'
  | 'READY_FOR_DRAFT'
  | 'COMPLETE';

export type ContentRightsStatus =
  | 'UNKNOWN'
  | 'OWNED'
  | 'LICENSED'
  | 'PERMISSION_REQUIRED'
  | 'NOT_AUTHORISED'
  | 'REJECTED';

export type UkLegalClassificationStatus =
  | 'UNKNOWN'
  | 'REQUIRES_LEGAL_REVIEW'
  | 'VERIFIED_LAWFUL'
  | 'CONTROLLED_SUBSTANCE'
  | 'PROHIBITED'
  | 'BLOCKED';

export type PriceApprovalStatus =
  | 'PENDING_REVIEW'
  | 'PROPOSED'
  | 'APPROVED'
  | 'REJECTED';

export interface NormalizedSourceVariant {
  readonly sourceVariantName: string;
  readonly sourceSku: string | null;
  readonly sourcePackSize: string | null;
  readonly sourcePriceMinorUnits: number | null;
  readonly sourceCurrency: string | null;
  readonly sourceAvailable: boolean | null;
}

export interface NormalizedSourceRecord {
  readonly sourceRecordKey: string;
  readonly sourceUrl: string | null;
  readonly sourceProductName: string;
  readonly sourceCategory: string | null;
  readonly sourceSubcategory: string | null;
  readonly sourceSku: string | null;
  readonly sourceSupplierName: string | null;
  readonly sourceRetrievedAt: Date;
  readonly sourceCurrency: string | null;
  readonly sourcePriceMinorUnits: number | null;
  readonly variants: readonly NormalizedSourceVariant[];
  readonly sourceImageUrls: readonly string[];
  readonly sourceDocumentationUrls: readonly string[];
  readonly ingredientsText: string | null;
  readonly allergensMentioned: readonly string[];
  readonly nutritionPresent: boolean;
  readonly sourceAvailabilityVerified: boolean | null;
  readonly flaggedRestrictedTerms: readonly string[];
  readonly initialLegalStatus: UkLegalClassificationStatus;
  readonly boundedSourcePayload: Record<string, unknown>;
  readonly fieldProvenance: Record<string, EvidenceConfidence>;
}

export interface DuplicateComparisonProduct {
  readonly id: string;
  readonly name: string;
  readonly slug: string;
  readonly sku: string | null;
  readonly category: string;
  readonly variantSkus: readonly string[];
  readonly variantNames: readonly string[];
}

export interface MappedItemEvaluation {
  readonly mappedFields: ImportMappedFields;
  readonly matchStatus: ImportMatchStatus;
  readonly duplicateGroupKey: string | null;
  readonly matchedExistingProductId: string | null;
  readonly contentRightsStatus: ContentRightsStatus;
  readonly legalClassificationStatus: UkLegalClassificationStatus;
  readonly dataQualityStatus: ImportDataQualityStatus;
  readonly validationErrors: readonly string[];
}
