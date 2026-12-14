export interface ImportDashboardMetrics {
  readonly totalDiscoveredRecords: number;
  readonly recordsProcessed: number;
  readonly awaitingMapping: number;
  readonly potentialDuplicates: number;
  readonly requiringPriceReview: number;
  readonly requiringDocumentation: number;
  readonly awaitingContentRightsReview: number;
  readonly requiringLegalReview: number;
  readonly blockedProducts: number;
  readonly importedDraftRecords: number;
  readonly recentBatches: readonly ImportBatchSummary[];
}

export interface ImportBatchSummary {
  readonly id: string;
  readonly batchName: string;
  readonly sourceWebsite: string;
  readonly sourceReference: string;
  readonly importMethod: string;
  readonly totalSourceRecords: number;
  readonly processedRecords: number;
  readonly acceptedRecords: number;
  readonly rejectedRecords: number;
  readonly duplicateRecords: number;
  readonly blockedRecords: number;
  readonly batchStatus: string;
  readonly mappingConfigJson: {
    readonly sourceFieldToInternalField: Record<string, string>;
    readonly defaultCategoryMap: Record<string, string>;
    readonly preserveOriginalPayload: boolean;
  };
  readonly startedAt: string;
  readonly completedAt: string | null;
  readonly createdAt: string;
}

export interface ImportVariantRecord {
  readonly id: string;
  readonly importItemId: string;
  readonly sourceVariantName: string;
  readonly sourceSku: string | null;
  readonly sourcePackSize: string | null;
  readonly sourcePriceMinorUnits: number | null;
  readonly sourceCurrency: string | null;
  readonly proposedUkPriceMinorUnits: number | null;
  readonly reconciliationStatus: string;
}

export interface ContentRightsRecord {
  readonly id: string;
  readonly productId: string | null;
  readonly importItemId: string | null;
  readonly assetType: string;
  readonly sourceReference: string;
  readonly ownershipStatus: string;
  readonly permissionReference: string | null;
  readonly permissionNotes: string | null;
  readonly replacementRequired: boolean;
  readonly verifiedAt: string | null;
}

export interface ImportItemRecord {
  readonly id: string;
  readonly batchId: string;
  readonly sourceRecordKey: string;
  readonly sourceUrl: string | null;
  readonly sourceProductName: string;
  readonly sourceCategory: string | null;
  readonly sourceSubcategory: string | null;
  readonly sourceSku: string | null;
  readonly sourceSupplierName: string | null;
  readonly sourceRetrievedAt: string;
  readonly sourcePayload: Record<string, unknown>;
  readonly sourceCurrency: string | null;
  readonly sourcePriceMinorUnits: number | null;
  readonly proposedUkPriceMinorUnits: number | null;
  readonly ukPriceCurrency: string;
  readonly pricingApprovalStatus: string;
  readonly pricingReviewNotes: string | null;
  readonly mappedProductId: string | null;
  readonly mappedFieldsJson: {
    readonly name?: string;
    readonly slug?: string;
    readonly category?: string;
    readonly subcategory?: string;
    readonly productType?: string;
    readonly sku?: string;
    readonly internalDescription?: string;
    readonly countryOfOrigin?: string | null;
    readonly ingredientsText?: string | null;
    readonly sourceImageUrls?: string[];
    readonly sourceDocumentationUrls?: string[];
    readonly fieldProvenance?: Record<string, string>;
  };
  readonly duplicateGroupKey: string | null;
  readonly matchStatus: string;
  readonly duplicateResolutionDecision: string;
  readonly dataQualityStatus: string;
  readonly contentRightsStatus: string;
  readonly legalClassificationStatus: string;
  readonly legalClassificationBasis: string | null;
  readonly legalReviewNotes: string | null;
  readonly importStatus: string;
  readonly validationErrors: readonly string[];
  readonly variants: readonly ImportVariantRecord[];
  readonly contentRights: readonly ContentRightsRecord[];
}

export interface BatchPreflightSummary {
  readonly batch: ImportBatchSummary;
  readonly summary: {
    readonly totalSourceRecords: number;
    readonly resumableRemainingCount: number;
    readonly alreadyImportedCount: number;
    readonly duplicateConflictsCount: number;
    readonly missingInformationCount: number;
    readonly priceDiscrepanciesCount: number;
    readonly contentRightsIssuesCount: number;
    readonly legalHoldsCount: number;
    readonly blockedCount: number;
  };
  readonly duplicateConflicts: readonly {
    readonly id: string;
    readonly name: string;
    readonly matchStatus: string;
    readonly duplicateGroupKey: string | null;
  }[];
  readonly blockedItems: readonly {
    readonly id: string;
    readonly name: string;
    readonly legalClassificationStatus: string;
  }[];
  readonly legalHolds: readonly {
    readonly id: string;
    readonly name: string;
    readonly legalClassificationStatus: string;
  }[];
}
