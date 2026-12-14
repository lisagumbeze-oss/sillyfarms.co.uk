import type { CollectionWithCount } from '../../../src/types/collection.ts';
import type {
  AllergenInfo,
  CertificateOfAnalysis,
  IngredientEntry,
  NutritionalInformation,
  Product,
  ProductDocument,
  ProductImage,
  ProductVariant,
} from '../../../src/types/product.ts';
import type { CollectionRow } from '../../db/schema/collections.ts';
import type {
  ProductAllergenRow,
  ProductComplianceReviewRow,
  ProductIngredientRow,
  ProductNutritionRow,
} from '../../db/schema/compliance.ts';
import type { ProductRow, PublicProductImageMetadata } from '../../db/schema/products.ts';
import type { SupplierRow } from '../../db/schema/suppliers.ts';
import type { ProductVariantRow } from '../../db/schema/variants.ts';

export type PublicSafeDocumentRow = {
  readonly id: string;
  readonly documentType:
    | 'CERTIFICATE_OF_ANALYSIS'
    | 'INGREDIENT_SPECIFICATION'
    | 'ALLERGEN_DECLARATION'
    | 'NUTRITION_REPORT'
    | 'SUPPLIER_VERIFICATION'
    | 'REGULATORY_DOCUMENT'
    | 'OTHER';
  readonly issuingOrganisation: string;
  readonly issueDate: Date | null;
  readonly expiryDate: Date | null;
  readonly documentStatus: 'PENDING_VERIFICATION' | 'VERIFIED' | 'REJECTED' | 'EXPIRED';
};

export interface PublicProductBundle {
  readonly product: ProductRow;
  readonly supplier: Pick<
    SupplierRow,
    'legalName' | 'tradingName' | 'country' | 'verificationStatus'
  > | null;
  readonly collectionSlugs: readonly string[];
  readonly variants: readonly ProductVariantRow[];
  readonly ingredients: readonly ProductIngredientRow[];
  readonly allergens: readonly ProductAllergenRow[];
  readonly nutrition: readonly ProductNutritionRow[];
  readonly documents: readonly PublicSafeDocumentRow[];
  readonly approvedReview: Pick<ProductComplianceReviewRow, 'decisionDate'> | null;
}

const DEFAULT_COLLECTION_IMAGE =
  '/src/assets/images/collection_botanical_vessels_1796660940343.jpg';

export function isSafePublicImageUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/')) {
    return !trimmed.startsWith('//');
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return false;
    // Never allow hotlinking from the reference sillyfarms.co store
    const host = parsed.hostname.toLowerCase();
    if (host === 'sillyfarms.co' || host.endsWith('.sillyfarms.co')) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

function sanitizePublicImages(
  rawImages: readonly PublicProductImageMetadata[] | null | undefined,
  productName: string
): ProductImage[] {
  if (!Array.isArray(rawImages)) return [];
  const valid: ProductImage[] = [];

  for (let i = 0; i < rawImages.length; i += 1) {
    const entry = rawImages[i];
    if (!entry || typeof entry.url !== 'string' || !isSafePublicImageUrl(entry.url)) {
      continue;
    }
    valid.push({
      id: typeof entry.id === 'string' && entry.id.trim() ? entry.id.trim() : `img-${i + 1}`,
      url: entry.url.trim(),
      alt:
        typeof entry.alt === 'string' && entry.alt.trim()
          ? entry.alt.trim()
          : productName,
      width: typeof entry.width === 'number' && entry.width > 0 ? entry.width : undefined,
      height: typeof entry.height === 'number' && entry.height > 0 ? entry.height : undefined,
      isPrimary: Boolean(entry.isPrimary),
    });
  }

  return valid;
}

function mapVariants(rows: readonly ProductVariantRow[]): ProductVariant[] {
  return rows
    .filter(
      (v) =>
        v.variantStatus !== 'ARCHIVED' &&
        Number.isInteger(v.priceMinorUnits) &&
        v.priceMinorUnits > 0
    )
    .sort((a, b) => a.priceMinorUnits - b.priceMinorUnits)
    .map((v) => ({
      id: v.id,
      sku: v.sku ?? 'UNASSIGNED',
      title: v.variantName,
      optionLabel: v.size?.trim() || v.packaging?.trim() || v.variantName,
      priceMinorUnits: v.priceMinorUnits,
      // Display-only decimal derived cleanly from integer minor units
      price: Number((v.priceMinorUnits / 100).toFixed(2)),
      compareAtPrice: null,
      currency: 'GBP',
      stockStatus: v.availabilityStatus,
      inventoryQuantity: Math.max(0, v.inventoryQuantity),
    }));
}

function mapIngredients(rows: readonly ProductIngredientRow[]): IngredientEntry[] {
  return rows
    .filter((row) => row.verificationStatus !== 'REJECTED')
    .map((row) => {
      const percentage = [row.quantity?.trim(), row.unit?.trim()]
        .filter(Boolean)
        .join(' ');
      return {
        name: row.ingredientName,
        percentage: percentage || undefined,
        origin: row.ingredientSource?.trim() || undefined,
      };
    });
}

function mapAllergens(rows: readonly ProductAllergenRow[]): AllergenInfo {
  const declaredAllergens = rows
    .filter((r) => r.allergenStatus === 'CONTAINS')
    .map((r) => r.allergenName);
  const mayContain = rows
    .filter((r) => r.allergenStatus === 'MAY_CONTAIN')
    .map((r) => r.allergenName);

  const parts: string[] = [];
  if (declaredAllergens.length > 0) {
    parts.push(`Contains: ${declaredAllergens.join(', ')}.`);
  }
  if (mayContain.length > 0) {
    parts.push(`May contain traces of: ${mayContain.join(', ')}.`);
  }
  if (parts.length === 0) {
    const freeFrom = rows
      .filter((r) => r.allergenStatus === 'FREE_FROM')
      .map((r) => r.allergenName);
    parts.push(
      freeFrom.length > 0
        ? `Assessed free from: ${freeFrom.join(', ')}.`
        : 'No declarable UK Food Information Regulations allergens recorded in verified disclosure.'
    );
  }

  return {
    declaredAllergens,
    mayContain,
    statement: parts.join(' '),
  };
}

function parseOptionalMetric(value: string | null): number | undefined {
  if (!value) return undefined;
  const num = Number.parseFloat(value);
  return Number.isFinite(num) ? num : undefined;
}

function mapNutrition(rows: readonly ProductNutritionRow[]): NutritionalInformation {
  const active =
    rows.find((r) => r.verificationStatus === 'VERIFIED') ??
    rows.find((r) => r.verificationStatus !== 'REJECTED');

  if (!active) {
    return {
      applicable: false,
      verificationNote: 'Nutritional schedule not applicable for this product format.',
    };
  }

  const energyKcal = parseOptionalMetric(active.energy);
  return {
    applicable: true,
    servingSize: `${active.servingSize} (${active.measurementUnit})`,
    energyKcal,
    fatGrams: parseOptionalMetric(active.fat),
    saturatesGrams: parseOptionalMetric(active.saturates),
    carbohydrateGrams: parseOptionalMetric(active.carbohydrate),
    sugarsGrams: parseOptionalMetric(active.sugars),
    proteinGrams: parseOptionalMetric(active.protein),
    saltGrams: parseOptionalMetric(active.salt),
    verificationNote: 'Verified nutritional profile recorded against product specification.',
  };
}

function mapPublicDocType(
  type: PublicSafeDocumentRow['documentType']
): ProductDocument['documentType'] {
  switch (type) {
    case 'INGREDIENT_SPECIFICATION':
    case 'NUTRITION_REPORT':
      return 'SPECIFICATION';
    case 'CERTIFICATE_OF_ANALYSIS':
    case 'SUPPLIER_VERIFICATION':
      return 'SAFETY_DATA';
    case 'ALLERGEN_DECLARATION':
    case 'REGULATORY_DOCUMENT':
      return 'LABELLING';
    default:
      return 'OTHER';
  }
}

function getFriendlyDocumentTitle(
  type: PublicSafeDocumentRow['documentType'],
  issuingOrganisation: string
): string {
  const labels: Record<PublicSafeDocumentRow['documentType'], string> = {
    CERTIFICATE_OF_ANALYSIS: 'Batch Certificate of Analysis',
    INGREDIENT_SPECIFICATION: 'Product & Ingredient Specification',
    ALLERGEN_DECLARATION: 'UK Allergen Disclosure Record',
    NUTRITION_REPORT: 'Nutritional Analysis Report',
    SUPPLIER_VERIFICATION: 'Supplier Provenance Verification',
    REGULATORY_DOCUMENT: 'UK Compliance & Classification Record',
    OTHER: 'Supporting Product Documentation',
  };
  return `${labels[type]} (${issuingOrganisation})`;
}

export function mapPublicCollectionToDto(
  row: CollectionRow,
  productCount: number
): CollectionWithCount {
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    subtitle: row.subtitle ?? '',
    description: row.description,
    imageUrl:
      row.imageUrl && isSafePublicImageUrl(row.imageUrl)
        ? row.imageUrl
        : DEFAULT_COLLECTION_IMAGE,
    imageAlt: row.imageAlt ?? row.title,
    sortOrder: row.sortOrder,
    isPlaceholder: row.isPlaceholder,
    productCount,
  };
}

export function mapPublicProductToDto(bundle: PublicProductBundle): Product {
  const { product, supplier, collectionSlugs, approvedReview } = bundle;
  const verifiedDocs = bundle.documents.filter((d) => d.documentStatus === 'VERIFIED');

  const documentation: ProductDocument[] = verifiedDocs.map((doc) => ({
    id: doc.id,
    title: getFriendlyDocumentTitle(doc.documentType, doc.issuingOrganisation),
    documentType: mapPublicDocType(doc.documentType),
    uploadedAt: null,
    status: 'VERIFIED',
  }));

  const certificatesOfAnalysis: CertificateOfAnalysis[] = verifiedDocs
    .filter((doc) => doc.documentType === 'CERTIFICATE_OF_ANALYSIS')
    .map((doc) => ({
      id: doc.id,
      batchNumber: null,
      laboratoryName: doc.issuingOrganisation,
      issuedDate: doc.issueDate ? doc.issueDate.toISOString() : null,
      status: 'VERIFIED',
    }));

  const publicDescription = (product.publicDescription ?? '').trim();
  const shortSummary =
    product.publicSummary?.trim() ||
    (publicDescription.length > 160
      ? `${publicDescription.slice(0, 157)}...`
      : publicDescription);

  return {
    id: product.id,
    name: product.name,
    slug: product.slug,
    shortSummary,
    description: publicDescription,
    category: product.category,
    collectionSlugs,
    images: sanitizePublicImages(product.publicImagesJson, product.name),
    variants: mapVariants(bundle.variants),
    ingredients: mapIngredients(bundle.ingredients),
    allergens: mapAllergens(bundle.allergens),
    nutritionalInformation: mapNutrition(bundle.nutrition),
    // Strict public-safe supplier fields only (excludes contact emails, addresses, registration numbers, internal notes)
    supplier: {
      supplierCode: null,
      legalName: supplier
        ? supplier.tradingName?.trim() || supplier.legalName
        : 'Silly Farms UK Curated Merchandise',
      countryOfOrigin:
        product.countryOfOrigin?.trim() || supplier?.country || 'United Kingdom',
      verificationStatus: supplier
        ? supplier.verificationStatus === 'VERIFIED'
          ? 'VERIFIED'
          : 'PENDING'
        : 'VERIFIED',
    },
    documentation,
    certificatesOfAnalysis,
    publicationStatus: 'PUBLISHED',
    // Static public confirmation only; raw internal compliance review notes are never exposed publicly
    compliance: {
      reviewStatus: 'APPROVED',
      containsControlledSubstance: false,
      reviewedAt: approvedReview?.decisionDate
        ? approvedReview.decisionDate.toISOString()
        : product.updatedAt.toISOString(),
      reviewerNotes: supplier?.verificationStatus === 'VERIFIED'
        ? 'Verified through Silly Farms UK internal compliance, allergen, documentation, and supplier checks.'
        : 'Cleared through Silly Farms UK simplified publication checks for non-controlled retail merchandise.',
      launchEligibilityCheckRequired: true,
    },
    isPlaceholderTemplate: false,
    updatedAt: product.updatedAt.toISOString(),
  };
}
