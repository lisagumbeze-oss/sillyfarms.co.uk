import type {
  BatchMappingConfiguration,
  ImportMappedFields,
} from '../../db/schema/catalogueImport.ts';
import { slugifyCatalogueText } from './importParsers.ts';
import type {
  ContentRightsStatus,
  DuplicateComparisonProduct,
  ImportDataQualityStatus,
  ImportMatchStatus,
  NormalizedSourceRecord,
  NormalizedSourceVariant,
  PriceApprovalStatus,
  UkLegalClassificationStatus,
} from './types.ts';

export function normalizeComparableTitle(name: string): string {
  return name
    .toLowerCase()
    .replace(/\b(t-shirt|tee|bar|gummies|gummy|tabs|tablets)\b/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function computeTokenSimilarity(a: string, b: string): number {
  const tokensA = new Set(a.split(/\s+/).filter((t) => t.length > 1));
  const tokensB = new Set(b.split(/\s+/).filter((t) => t.length > 1));
  if (tokensA.size === 0 || tokensB.size === 0) return 0;
  let intersection = 0;
  for (const t of tokensA) {
    if (tokensB.has(t)) intersection += 1;
  }
  return (2 * intersection) / (tokensA.size + tokensB.size);
}

export function buildDefaultMappedFields(
  source: NormalizedSourceRecord,
  config?: BatchMappingConfiguration
): ImportMappedFields {
  const sourceCategory = source.sourceCategory?.trim() || null;
  const ukDepartmentSuggestionMap: Record<string, string | null> = {
    'Chocolate Bars': 'pantry-provisions',
    Gummies: 'pantry-provisions',
    Tabs: 'botanical-preparations',
    Clothing: null,
  };
  const suggestedSlug =
    sourceCategory && sourceCategory in ukDepartmentSuggestionMap
      ? ukDepartmentSuggestionMap[sourceCategory]
      : null;

  const mappedCategory =
    (sourceCategory && config?.defaultCategoryMap?.[sourceCategory]) ||
    sourceCategory ||
    'Botanical & Pantry Review';

  const mappedIngredients = source.ingredientsText
    ? source.ingredientsText
        .split(/[,;]+/)
        .map((part) => part.trim())
        .filter((part) => part.length > 1)
        .slice(0, 25)
        .map((ingredientName) => ({
          ingredientName,
          quantity: null,
          unit: null,
          sourceConfidence: 'VERIFIED_SOURCE' as const,
        }))
    : [];

  const mappedAllergens = source.allergensMentioned.map((allergenName) => ({
    allergenName: allergenName.charAt(0).toUpperCase() + allergenName.slice(1),
    allergenStatus: 'CONTAINS' as const,
    disclosureNotes: 'Detected in source text; requires UK allergen label verification.',
    sourceConfidence: 'INFERRED' as const,
  }));

  // IMPORTANT: Never copy copyrighted reference marketing descriptions into publicSummary/publicDescription.
  // Populate strictly internal drafting description noting source reference and audit date.
  const internalDescription = [
    `Imported source record "${source.sourceProductName}" from ${source.sourceUrl ?? source.sourceRecordKey}.`,
    `Retrieved: ${source.sourceRetrievedAt.toISOString()}.`,
    source.sourceSupplierName
      ? `Source vendor label: ${source.sourceSupplierName} (unverified for UK supply).`
      : 'Source vendor: missing.',
    source.ingredientsText
      ? `Observed source ingredients text: ${source.ingredientsText}`
      : 'Observed source ingredients text: missing.',
  ].join(' ');

  return {
    name: source.sourceProductName,
    slug: slugifyCatalogueText(source.sourceRecordKey || source.sourceProductName),
    category: mappedCategory,
    subcategory: suggestedSlug
      ? `Suggested UK department: ${suggestedSlug}`
      : 'Collection mapping uncertain — admin review required',
    productType: source.sourceCategory || 'Imported Record',
    sku: source.sourceSku || undefined,
    publicSummary: null,
    internalDescription,
    countryOfOrigin: null,
    collectionSlugs: [], // Never assign public storefront collections until UK compliance & retention are approved
    ingredientsText: source.ingredientsText,
    ingredientsList: mappedIngredients,
    allergensList: mappedAllergens,
    nutritionSummary: {
      present: source.nutritionPresent,
      notes: source.nutritionPresent
        ? 'Partial nutrition signals found; full UK nutritional panel required.'
        : 'No nutritional table available on source record.',
    },
    sourceImageUrls: [...source.sourceImageUrls],
    sourceDocumentationUrls: [...source.sourceDocumentationUrls],
    supplierReference: {
      name: source.sourceSupplierName,
      isVerifiedUkEntity: false,
      notes:
        'Vendor string from source site is not a verified UK legal supplier. Link an approved supplier record in Admin.',
    },
    fieldProvenance: { ...source.fieldProvenance },
  };
}

export function detectDuplicatesForCandidate(input: {
  sourceProductName: string;
  sourceUrl: string | null;
  sourceSku: string | null;
  sourceRecordKey: string;
  sourceCategory: string | null;
  variants: readonly NormalizedSourceVariant[];
  peerItemsInBatch: readonly {
    id?: string;
    sourceRecordKey: string;
    sourceProductName: string;
    sourceUrl: string | null;
    sourceSku: string | null;
    sourceCategory: string | null;
    variantPackSizes: readonly (string | null)[];
  }[];
  existingProducts: readonly DuplicateComparisonProduct[];
}): {
  matchStatus: ImportMatchStatus;
  duplicateGroupKey: string | null;
  matchedExistingProductId: string | null;
} {
  const normName = normalizeComparableTitle(input.sourceProductName);
  const candidateSlug = slugifyCatalogueText(input.sourceRecordKey);
  const candidateSkus = new Set(
    [
      input.sourceSku,
      ...input.variants.map((v) => v.sourceSku),
    ]
      .filter((s): s is string => Boolean(s && s.trim()))
      .map((s) => s.trim().toUpperCase())
  );

  // 1. Check against existing live/draft products in our database
  for (const prod of input.existingProducts) {
    const existingNorm = normalizeComparableTitle(prod.name);
    const existingSkus = new Set(
      [prod.sku, ...prod.variantSkus]
        .filter((s): s is string => Boolean(s && s.trim()))
        .map((s) => s.trim().toUpperCase())
    );

    const sharedSku = Array.from(candidateSkus).find((s) => existingSkus.has(s));
    if (sharedSku) {
      // Exact SKU match — check if name or category differs significantly (conflicting record)
      const sim = computeTokenSimilarity(normName, existingNorm);
      if (sim < 0.5) {
        return {
          matchStatus: 'CONFLICTING_RECORDS',
          duplicateGroupKey: `sku:${sharedSku}`,
          matchedExistingProductId: prod.id,
        };
      }
      return {
        matchStatus: 'EXACT_MATCH',
        duplicateGroupKey: `prod:${prod.id}`,
        matchedExistingProductId: prod.id,
      };
    }

    if (prod.slug === candidateSlug || prod.name.trim().toLowerCase() === input.sourceProductName.trim().toLowerCase()) {
      return {
        matchStatus: 'EXACT_MATCH',
        duplicateGroupKey: `prod:${prod.id}`,
        matchedExistingProductId: prod.id,
      };
    }

    const sim = computeTokenSimilarity(normName, existingNorm);
    if (sim >= 0.72) {
      return {
        matchStatus: 'POTENTIAL_MATCH',
        duplicateGroupKey: `name:${slugifyCatalogueText(existingNorm)}`,
        matchedExistingProductId: prod.id,
      };
    }
  }

  // 2. Check against sibling records inside the batch / previous batches
  for (const peer of input.peerItemsInBatch) {
    if (
      input.sourceUrl &&
      peer.sourceUrl &&
      input.sourceUrl.trim().toLowerCase() === peer.sourceUrl.trim().toLowerCase()
    ) {
      if (
        peer.sourceProductName.trim().toLowerCase() !==
        input.sourceProductName.trim().toLowerCase()
      ) {
        return {
          matchStatus: 'CONFLICTING_RECORDS',
          duplicateGroupKey: `url:${slugifyCatalogueText(peer.sourceUrl)}`,
          matchedExistingProductId: null,
        };
      }
      return {
        matchStatus: 'EXACT_MATCH',
        duplicateGroupKey: `url:${slugifyCatalogueText(peer.sourceUrl)}`,
        matchedExistingProductId: null,
      };
    }

    if (
      input.sourceSku &&
      peer.sourceSku &&
      input.sourceSku.trim().toUpperCase() === peer.sourceSku.trim().toUpperCase()
    ) {
      return {
        matchStatus: 'VARIANT_CONFLICT',
        duplicateGroupKey: `sku:${input.sourceSku.trim().toUpperCase()}`,
        matchedExistingProductId: null,
      };
    }

    const peerNorm = normalizeComparableTitle(peer.sourceProductName);
    if (normName && peerNorm && normName === peerNorm) {
      const myPacks = new Set(
        input.variants.map((v) => v.sourcePackSize?.toLowerCase()).filter(Boolean)
      );
      const peerPacks = new Set(
        peer.variantPackSizes.map((p) => p?.toLowerCase()).filter(Boolean)
      );
      const packDiffers =
        myPacks.size > 0 &&
        peerPacks.size > 0 &&
        Array.from(myPacks).some((p) => !peerPacks.has(p));

      return {
        matchStatus: packDiffers ? 'DIFFERENT_PACKAGING' : 'SIMILAR_PRODUCT',
        duplicateGroupKey: `name:${slugifyCatalogueText(normName)}`,
        matchedExistingProductId: null,
      };
    }

    if (computeTokenSimilarity(normName, peerNorm) >= 0.72) {
      return {
        matchStatus: 'SIMILAR_PRODUCT',
        duplicateGroupKey: `sim:${slugifyCatalogueText(normName)}`,
        matchedExistingProductId: null,
      };
    }
  }

  return {
    matchStatus: 'NEW_PRODUCT',
    duplicateGroupKey: null,
    matchedExistingProductId: null,
  };
}

export function evaluateImportItemValidation(input: {
  sourceProductName: string;
  sourceSku: string | null;
  mappedFields: ImportMappedFields;
  supplierIdLinked: boolean;
  pricingApprovalStatus: PriceApprovalStatus;
  proposedUkPriceMinorUnits: number | null;
  contentRightsStatus: ContentRightsStatus;
  legalClassificationStatus: UkLegalClassificationStatus;
  verifiedDocumentAttached: boolean;
  matchStatus: ImportMatchStatus;
  duplicateResolutionDecision: string;
}): {
  dataQualityStatus: ImportDataQualityStatus;
  validationErrors: string[];
} {
  const errors: string[] = [];

  if (!input.mappedFields.name || input.mappedFields.name.trim().length < 2) {
    errors.push('Missing mapped product name.');
  }
  if (!input.mappedFields.slug || input.mappedFields.slug.trim().length < 2) {
    errors.push('Missing mapped product slug.');
  }
  if (!input.mappedFields.category || input.mappedFields.category.trim().length < 2) {
    errors.push('Missing mapped product category.');
  } else if (
    input.mappedFields.subcategory?.includes('uncertain') ||
    input.mappedFields.category.trim().toLowerCase() === 'clothing'
  ) {
    errors.push(
      'Source collection mapping to a Silly Farms UK department is uncertain and requires administrator retention/mapping review.'
    );
  }
  if (!input.sourceSku && !input.mappedFields.sku) {
    errors.push('SKU is missing on source record and must be assigned before production approval.');
  }
  if (!input.supplierIdLinked) {
    errors.push('Verified UK supplier entity is not yet linked.');
  }
  if (
    input.pricingApprovalStatus !== 'APPROVED' ||
    !input.proposedUkPriceMinorUnits ||
    input.proposedUkPriceMinorUnits <= 0
  ) {
    errors.push('Authorised UK GBP pricing review is pending.');
  }
  if (!input.verifiedDocumentAttached) {
    errors.push('Independent compliance documentation in private storage is missing.');
  }
  if (
    input.contentRightsStatus !== 'OWNED' &&
    input.contentRightsStatus !== 'LICENSED'
  ) {
    errors.push(
      'Source images/descriptions require verified ownership, licence, or original replacement assets.'
    );
  }
  if (
    input.legalClassificationStatus === 'CONTROLLED_SUBSTANCE' ||
    input.legalClassificationStatus === 'PROHIBITED' ||
    input.legalClassificationStatus === 'BLOCKED'
  ) {
    errors.push(
      `Blocked by UK legal classification (${input.legalClassificationStatus}).`
    );
  } else if (input.legalClassificationStatus !== 'VERIFIED_LAWFUL') {
    errors.push('Mandatory human UK legal classification review is incomplete.');
  }

  if (
    (input.matchStatus === 'EXACT_MATCH' ||
      input.matchStatus === 'POTENTIAL_MATCH' ||
      input.matchStatus === 'VARIANT_CONFLICT' ||
      input.matchStatus === 'CONFLICTING_RECORDS') &&
    input.duplicateResolutionDecision === 'PENDING'
  ) {
    errors.push('Unresolved duplicate or variant conflict requires administrator decision.');
  }

  let dataQualityStatus: ImportDataQualityStatus = 'INCOMPLETE';
  if (!input.mappedFields.name || !input.mappedFields.slug || !input.mappedFields.category) {
    dataQualityStatus = 'NEEDS_MAPPING';
  } else if (!input.supplierIdLinked) {
    dataQualityStatus = 'MISSING_SUPPLIER';
  } else if (!input.verifiedDocumentAttached) {
    dataQualityStatus = 'MISSING_DOCUMENTATION';
  } else if (errors.length === 0) {
    dataQualityStatus = 'COMPLETE';
  } else {
    dataQualityStatus = 'READY_FOR_DRAFT';
  }

  return {
    dataQualityStatus,
    validationErrors: errors,
  };
}
