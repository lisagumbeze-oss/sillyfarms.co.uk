export const COMPLIANCE_REVIEW_STATUSES = [
  'PENDING_REVIEW',
  'APPROVED',
  'REJECTED',
  'BLOCKED',
] as const;

export type ComplianceReviewStatus = (typeof COMPLIANCE_REVIEW_STATUSES)[number];

export const PUBLICATION_STATUSES = [
  'DRAFT',
  'PREVIEW_ONLY',
  'PUBLISHED',
  'ARCHIVED',
] as const;

export type PublicationStatus = (typeof PUBLICATION_STATUSES)[number];

export const STOCK_STATUSES = [
  'IN_STOCK',
  'LOW_STOCK',
  'OUT_OF_STOCK',
  'PRE_ORDER',
  'PREVIEW_UNAVAILABLE',
] as const;

export type StockStatus = (typeof STOCK_STATUSES)[number];

export type CurrencyCode = 'GBP';

export interface ProductImage {
  readonly id: string;
  readonly url: string;
  readonly alt: string;
  readonly width?: number;
  readonly height?: number;
  readonly isPrimary?: boolean;
}

export interface ProductVariant {
  readonly id: string;
  readonly sku: string;
  readonly title: string;
  readonly optionLabel: string;
  readonly price: number;
  readonly priceMinorUnits?: number;
  readonly compareAtPrice?: number | null;
  readonly currency: CurrencyCode;
  readonly stockStatus: StockStatus;
  readonly inventoryQuantity: number;
  readonly weightGrams?: number;
}

export interface IngredientEntry {
  readonly name: string;
  readonly percentage?: string;
  readonly origin?: string;
  readonly notes?: string;
}

export interface AllergenInfo {
  readonly declaredAllergens: readonly string[];
  readonly mayContain: readonly string[];
  readonly statement: string;
}

export interface NutritionalInformation {
  readonly applicable: boolean;
  readonly servingSize?: string;
  readonly energyKj?: number;
  readonly energyKcal?: number;
  readonly fatGrams?: number;
  readonly saturatesGrams?: number;
  readonly carbohydrateGrams?: number;
  readonly sugarsGrams?: number;
  readonly proteinGrams?: number;
  readonly saltGrams?: number;
  readonly verificationNote: string;
}

export interface SupplierDetails {
  readonly supplierCode: string | null;
  readonly legalName: string | null;
  readonly countryOfOrigin: string | null;
  readonly verificationStatus: 'UNVERIFIED' | 'PENDING' | 'VERIFIED';
}

export interface ProductDocument {
  readonly id: string;
  readonly title: string;
  readonly documentType: 'SPECIFICATION' | 'SAFETY_DATA' | 'LABELLING' | 'OTHER';
  readonly uploadedAt: string | null;
  readonly status: 'NOT_UPLOADED' | 'PENDING_VERIFICATION' | 'VERIFIED';
  readonly referenceUrl?: string;
}

export interface CertificateOfAnalysis {
  readonly id: string;
  readonly batchNumber: string | null;
  readonly laboratoryName: string | null;
  readonly issuedDate: string | null;
  readonly status: 'NOT_APPLICABLE' | 'NOT_UPLOADED' | 'PENDING_VERIFICATION' | 'VERIFIED';
  readonly documentUrl?: string;
}

export interface ProductComplianceRecord {
  readonly reviewStatus: ComplianceReviewStatus;
  readonly containsControlledSubstance: boolean;
  readonly reviewedAt: string | null;
  readonly reviewerNotes: string;
  readonly launchEligibilityCheckRequired: boolean;
}

export interface Product {
  readonly id: string;
  readonly name: string;
  readonly slug: string;
  readonly shortSummary: string;
  readonly description: string;
  readonly category: string;
  readonly collectionSlugs: readonly string[];
  readonly images: readonly ProductImage[];
  readonly variants: readonly ProductVariant[];
  readonly ingredients: readonly IngredientEntry[];
  readonly allergens: AllergenInfo;
  readonly nutritionalInformation: NutritionalInformation;
  readonly supplier: SupplierDetails;
  readonly documentation: readonly ProductDocument[];
  readonly certificatesOfAnalysis: readonly CertificateOfAnalysis[];
  readonly publicationStatus: PublicationStatus;
  readonly compliance: ProductComplianceRecord;
  readonly isPlaceholderTemplate: boolean;
  readonly updatedAt: string;
}

export type ProductSortOption =
  | 'featured'
  | 'name-asc'
  | 'name-desc'
  | 'price-asc'
  | 'price-desc';

export type PriceRangeFilter = 'all' | 'under-20' | '20-to-30' | 'over-30';

export type AvailabilityFilter = 'all' | 'in-stock' | 'pre-order';

export interface ProductFilterOptions {
  readonly collectionSlug?: string;
  readonly category?: string;
  readonly complianceStatus?: ComplianceReviewStatus;
  readonly priceRange?: PriceRangeFilter;
  readonly availability?: AvailabilityFilter;
  readonly variantOption?: string;
  readonly query?: string;
  readonly sort?: ProductSortOption;
  readonly page?: number;
  readonly pageSize?: number;
}

export interface PaginatedProductsResult {
  readonly items: readonly Product[];
  readonly totalCount: number;
  readonly page: number;
  readonly pageSize: number;
  readonly totalPages: number;
  readonly availableCategories: readonly string[];
}
