import type { EvidenceConfidence } from '../../db/schema/catalogueImport.ts';
import { sanitizePlainText } from '../../middleware/security.ts';
import type { NormalizedSourceRecord, NormalizedSourceVariant } from './types.ts';

const CONTROLLED_HARD_BLOCK_TERMS = [
  'psilocybin',
  'psilocin',
  'baeocystin',
  'dimethyltryptamine',
  'dmt',
  'lsd',
  'mdma',
  'muscimol',
  'ibotenic',
  'amanita',
  'controlled substance',
  'class a',
  'class b',
  'class c',
] as const;

const LEGAL_REVIEW_FLAG_TERMS = [
  'mushroom extract',
  'magic mushroom',
  'shroom',
  'microdose',
  'nootropic',
  'psychoactive',
  'cbd',
  'cannab',
  'thc',
  'kratom',
  'kava',
  'extract blend',
] as const;

export function parseDecimalPriceToMinorUnits(rawValue: unknown): number | null {
  if (typeof rawValue === 'number') {
    if (!Number.isFinite(rawValue) || rawValue < 0) return null;
    // Exact round to integer minor units (e.g. pence/cents)
    return Math.round(rawValue * 100);
  }
  if (typeof rawValue !== 'string') return null;
  const cleaned = rawValue.trim().replace(/[£$€,\s]/g, '');
  if (!/^\d+(?:\.\d{1,2})?$/.test(cleaned)) {
    return null;
  }
  const [wholePart, fracPart = ''] = cleaned.split('.');
  const minor =
    Number.parseInt(wholePart, 10) * 100 +
    Number.parseInt(fracPart.padEnd(2, '0').slice(0, 2), 10);
  return Number.isSafeInteger(minor) ? minor : null;
}

export function slugifyCatalogueText(input: string): string {
  const normalized = input
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 120);
  return normalized || `item-${Date.now()}`;
}

export function detectRestrictedLegalSignals(
  textSegments: readonly string[]
): {
  readonly flaggedTerms: string[];
  readonly initialStatus:
    | 'UNKNOWN'
    | 'REQUIRES_LEGAL_REVIEW'
    | 'CONTROLLED_SUBSTANCE';
} {
  const combined = textSegments.join(' ').toLowerCase();
  const hardTerms = CONTROLLED_HARD_BLOCK_TERMS.filter((term) =>
    combined.includes(term)
  );
  if (hardTerms.length > 0) {
    return {
      flaggedTerms: hardTerms,
      initialStatus: 'CONTROLLED_SUBSTANCE',
    };
  }

  const reviewTerms = LEGAL_REVIEW_FLAG_TERMS.filter((term) =>
    combined.includes(term)
  );
  if (reviewTerms.length > 0) {
    return {
      flaggedTerms: reviewTerms,
      initialStatus: 'REQUIRES_LEGAL_REVIEW',
    };
  }

  return {
    flaggedTerms: [],
    initialStatus: 'UNKNOWN',
  };
}

export function extractIngredientsAndAllergensFromText(
  plainDescription: string
): {
  readonly ingredientsText: string | null;
  readonly allergensMentioned: string[];
  readonly nutritionPresent: boolean;
} {
  const ingMatch = plainDescription.match(
    /ingredients?\s*:\s*([^.;\n]{4,500}(?:[.;][^.\n]{0,200})?)/i
  );
  const ingredientsText = ingMatch ? sanitizePlainText(ingMatch[1], 500) : null;

  const allergenKeywords = [
    'milk',
    'dairy',
    'soy',
    'soya',
    'wheat',
    'gluten',
    'pistachio',
    'peanut',
    'tree nut',
    'almond',
    'hazelnut',
    'egg',
    'sesame',
  ];
  const lower = plainDescription.toLowerCase();
  const allergensMentioned = allergenKeywords.filter((kw) => lower.includes(kw));
  const nutritionPresent =
    /\b(calories|kcal|protein|carbohydrate|saturates|nutrition facts|nutritional)\b/i.test(
      plainDescription
    );

  return {
    ingredientsText,
    allergensMentioned,
    nutritionPresent,
  };
}

export function stripHtmlTags(rawHtml: string): string {
  return rawHtml
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

export function normalizeShopifyOrRawProductObject(
  rawObj: Record<string, unknown>,
  options: {
    sourceUrl?: string | null;
    defaultCurrency?: string;
    retrievedAt?: Date;
    matchedDocumentationUrls?: readonly string[];
  } = {}
): NormalizedSourceRecord | null {
  const title = sanitizePlainText(
    rawObj.title ?? rawObj.name ?? rawObj.sourceProductName ?? rawObj.product_name,
    240
  );
  if (!title || title.length < 2) {
    return null;
  }

  const handle = sanitizePlainText(
    rawObj.handle ?? rawObj.slug ?? rawObj.sourceRecordKey,
    180
  );
  const sourceRecordKey = handle
    ? slugifyCatalogueText(handle)
    : slugifyCatalogueText(title);

  const sourceUrl =
    sanitizePlainText(
      rawObj.source_url ?? rawObj.sourceUrl ?? rawObj.url ?? options.sourceUrl,
      500
    ) || null;

  const sourceCategory =
    sanitizePlainText(
      rawObj.product_type ?? rawObj.category ?? rawObj.sourceCategory,
      160
    ) || null;
  const sourceSubcategory =
    sanitizePlainText(rawObj.subcategory ?? rawObj.sourceSubcategory, 160) || null;
  const sourceSupplierName =
    sanitizePlainText(
      rawObj.vendor ?? rawObj.supplier ?? rawObj.sourceSupplierName,
      200
    ) || null;

  const rawCurrency = sanitizePlainText(
    rawObj.currency ?? rawObj.sourceCurrency ?? options.defaultCurrency ?? 'USD',
    10
  ).toUpperCase();

  const rawBodyText =
    typeof rawObj.body_html === 'string'
      ? stripHtmlTags(rawObj.body_html)
      : sanitizePlainText(rawObj.description ?? rawObj.body ?? '', 3000);

  const rawTags = Array.isArray(rawObj.tags)
    ? rawObj.tags.map((t) => sanitizePlainText(t, 80)).filter(Boolean)
    : typeof rawObj.tags === 'string'
    ? rawObj.tags
        .split(',')
        .map((t) => sanitizePlainText(t, 80))
        .filter(Boolean)
    : [];

  const extracted = extractIngredientsAndAllergensFromText(rawBodyText);
  const explicitIngredients = sanitizePlainText(rawObj.ingredients, 500);
  const ingredientsText = explicitIngredients || extracted.ingredientsText;

  const explicitAllergens = sanitizePlainText(rawObj.allergens, 300);
  const allergensMentioned = explicitAllergens
    ? explicitAllergens
        .split(/[,;]/)
        .map((a) => sanitizePlainText(a, 60))
        .filter(Boolean)
    : extracted.allergensMentioned;

  const rawVariants = Array.isArray(rawObj.variants) ? rawObj.variants : [];
  const variants: NormalizedSourceVariant[] = [];

  for (const rv of rawVariants.slice(0, 50)) {
    if (!rv || typeof rv !== 'object') continue;
    const vObj = rv as Record<string, unknown>;
    const vTitle =
      sanitizePlainText(
        vObj.title ?? vObj.variantName ?? vObj.option1 ?? 'Default Variant',
        200
      ) || 'Default Variant';
    const vSku = sanitizePlainText(vObj.sku ?? vObj.sourceSku, 120) || null;
    const vPack =
      sanitizePlainText(vObj.pack_size ?? vObj.packSize ?? vObj.option2, 120) ||
      (typeof vObj.grams === 'number' && vObj.grams > 0 ? `${vObj.grams}g` : null);
    const vMinor =
      typeof vObj.priceMinorUnits === 'number'
        ? Math.max(0, Math.floor(vObj.priceMinorUnits))
        : parseDecimalPriceToMinorUnits(vObj.price ?? vObj.amount);

    variants.push({
      sourceVariantName: vTitle,
      sourceSku: vSku,
      sourcePackSize: vPack,
      sourcePriceMinorUnits: vMinor,
      sourceCurrency: rawCurrency || null,
      sourceAvailable:
        typeof vObj.available === 'boolean' ? vObj.available : null,
    });
  }

  // Handle flat CSV / single-variant JSON rows cleanly
  const topSku = sanitizePlainText(rawObj.sku ?? rawObj.sourceSku, 120) || null;
  const topMinor =
    typeof rawObj.priceMinorUnits === 'number'
      ? Math.max(0, Math.floor(rawObj.priceMinorUnits))
      : parseDecimalPriceToMinorUnits(
          rawObj.price ?? rawObj.sourcePrice ?? rawObj.source_price
        );

  if (variants.length === 0 && (topMinor !== null || topSku || rawObj.pack_size || rawObj.packSize)) {
    variants.push({
      sourceVariantName:
        sanitizePlainText(rawObj.variant_name ?? rawObj.variantName, 200) ||
        'Standard Unit',
      sourceSku: topSku,
      sourcePackSize:
        sanitizePlainText(rawObj.pack_size ?? rawObj.packSize, 120) || null,
      sourcePriceMinorUnits: topMinor,
      sourceCurrency: rawCurrency || null,
      sourceAvailable:
        typeof rawObj.available === 'boolean' ? rawObj.available : null,
    });
  }

  const rawImages = Array.isArray(rawObj.images)
    ? rawObj.images
        .map((img) =>
          typeof img === 'string'
            ? img
            : img && typeof img === 'object'
            ? String((img as { src?: unknown; url?: unknown }).src ?? (img as { url?: unknown }).url ?? '')
            : ''
        )
        .filter((u) => /^https?:\/\//i.test(u))
    : typeof rawObj.image_url === 'string' && /^https?:\/\//i.test(rawObj.image_url)
    ? [rawObj.image_url]
    : typeof rawObj.imageUrl === 'string' && /^https?:\/\//i.test(rawObj.imageUrl)
    ? [rawObj.imageUrl]
    : [];

  const docRefs = new Set<string>(options.matchedDocumentationUrls ?? []);
  if (typeof rawObj.coa_url === 'string' && /^https?:\/\//i.test(rawObj.coa_url)) {
    docRefs.add(rawObj.coa_url);
  }
  if (typeof rawObj.documentationUrl === 'string' && /^https?:\/\//i.test(rawObj.documentationUrl)) {
    docRefs.add(rawObj.documentationUrl);
  }

  const legalCheck = detectRestrictedLegalSignals([
    title,
    sourceCategory ?? '',
    rawTags.join(' '),
    rawBodyText.slice(0, 1500),
    ingredientsText ?? '',
  ]);

  // If explicit controlled-substance flag exists in structured JSON/CSV
  const explicitControlled =
    rawObj.containsControlledSubstance === true ||
    rawObj.contains_controlled_substance === true ||
    String(rawObj.contains_controlled_substance ?? '').toLowerCase() === 'true';

  const finalInitialLegalStatus = explicitControlled
    ? 'CONTROLLED_SUBSTANCE'
    : legalCheck.initialStatus;

  const firstVariantSku = variants.find((v) => v.sourceSku)?.sourceSku ?? topSku;
  const firstVariantPrice =
    variants.find((v) => v.sourcePriceMinorUnits !== null)?.sourcePriceMinorUnits ??
    topMinor;

  const fieldProvenance: Record<string, EvidenceConfidence> = {
    sourceProductName: 'VERIFIED_SOURCE',
    sourceCategory: sourceCategory ? 'VERIFIED_SOURCE' : 'MISSING',
    sku: firstVariantSku ? 'VERIFIED_SOURCE' : 'MISSING',
    sourcePrice: firstVariantPrice !== null ? 'VERIFIED_SOURCE' : 'MISSING',
    ingredients: ingredientsText ? 'VERIFIED_SOURCE' : 'MISSING',
    allergens: allergensMentioned.length > 0 ? 'VERIFIED_SOURCE' : 'MISSING',
    nutrition: extracted.nutritionPresent ? 'VERIFIED_SOURCE' : 'MISSING',
    ukSupplierEntity: 'MISSING', // External reference store vendor name is NEVER an authenticated UK supplier entity
    ukRetailPrice: 'MISSING',
    contentRights: 'MISSING',
  };

  // Store clean bounded metadata payload (avoid importing raw marketing HTML or exceeding payload limits)
  const boundedSourcePayload: Record<string, unknown> = {
    sourceId: rawObj.id ?? null,
    handle: handle || sourceRecordKey,
    title,
    vendor: sourceSupplierName,
    productType: sourceCategory,
    tags: rawTags.slice(0, 20),
    sourceUrl,
    sourceCurrency: rawCurrency || null,
    sourcePriceMinorUnits: firstVariantPrice,
    variantCount: variants.length,
    variants: variants.slice(0, 20),
    imageReferenceCount: rawImages.length,
    sourceImageUrls: rawImages.slice(0, 10),
    sourceDocumentationUrls: Array.from(docRefs).slice(0, 10),
    bodyPreviewTruncated: rawBodyText.slice(0, 600),
    extractedIngredients: ingredientsText,
    extractedAllergens: allergensMentioned,
    nutritionPresent: extracted.nutritionPresent,
    flaggedTerms: legalCheck.flaggedTerms,
  };

  const availabilityKnown = variants.some((v) => v.sourceAvailable !== null);

  return {
    sourceRecordKey,
    sourceUrl,
    sourceProductName: title,
    sourceCategory,
    sourceSubcategory,
    sourceSku: firstVariantSku,
    sourceSupplierName,
    sourceRetrievedAt: options.retrievedAt ?? new Date(),
    sourceCurrency: rawCurrency || null,
    sourcePriceMinorUnits: firstVariantPrice,
    variants,
    sourceImageUrls: rawImages.slice(0, 10),
    sourceDocumentationUrls: Array.from(docRefs).slice(0, 10),
    ingredientsText,
    allergensMentioned,
    nutritionPresent: extracted.nutritionPresent,
    sourceAvailabilityVerified: availabilityKnown
      ? variants.some((v) => v.sourceAvailable === true)
      : null,
    flaggedRestrictedTerms: legalCheck.flaggedTerms,
    initialLegalStatus: finalInitialLegalStatus,
    boundedSourcePayload,
    fieldProvenance,
  };
}

function splitCsvRows(rawCsv: string): string[][] {
  const text = rawCsv.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentField = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    const next = text[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        currentField += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        currentField += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      currentRow.push(currentField);
      currentField = '';
    } else if (ch === '\r' && next === '\n') {
      currentRow.push(currentField);
      rows.push(currentRow);
      currentRow = [];
      currentField = '';
      i += 1;
    } else if (ch === '\n' || ch === '\r') {
      currentRow.push(currentField);
      rows.push(currentRow);
      currentRow = [];
      currentField = '';
    } else {
      currentField += ch;
    }
  }

  if (currentField.length > 0 || currentRow.length > 0) {
    currentRow.push(currentField);
    rows.push(currentRow);
  }

  return rows.filter((row) => row.some((cell) => cell.trim().length > 0));
}

export function parseCatalogueCsv(
  csvText: string,
  options: { maxRows?: number; defaultCurrency?: string } = {}
): { records: NormalizedSourceRecord[]; errors: string[] } {
  const maxRows = options.maxRows ?? 500;
  const rows = splitCsvRows(csvText);
  if (rows.length < 2) {
    return {
      records: [],
      errors: ['CSV must contain a header row and at least one product row.'],
    };
  }

  const headers = rows[0].map((h) => h.trim().toLowerCase().replace(/\s+/g, '_'));
  const records: NormalizedSourceRecord[] = [];
  const errors: string[] = [];

  for (let idx = 1; idx < rows.length && records.length < maxRows; idx += 1) {
    const row = rows[idx];
    const rawObj: Record<string, unknown> = {};
    headers.forEach((header, colIdx) => {
      rawObj[header] = row[colIdx]?.trim() ?? '';
    });

    const mappedObj: Record<string, unknown> = {
      title:
        rawObj.name ??
        rawObj.product_name ??
        rawObj.title ??
        rawObj.source_product_name ??
        '',
      handle: rawObj.slug ?? rawObj.handle ?? rawObj.source_record_key ?? '',
      source_url: rawObj.source_url ?? rawObj.url ?? '',
      product_type: rawObj.category ?? rawObj.product_type ?? rawObj.source_category ?? '',
      subcategory: rawObj.subcategory ?? rawObj.source_subcategory ?? '',
      vendor: rawObj.supplier ?? rawObj.vendor ?? rawObj.source_supplier_name ?? '',
      sku: rawObj.sku ?? rawObj.source_sku ?? '',
      variant_name: rawObj.variant_name ?? rawObj.variant ?? '',
      pack_size: rawObj.pack_size ?? rawObj.pack ?? '',
      price: rawObj.price ?? rawObj.source_price ?? '',
      currency:
        rawObj.currency ?? rawObj.source_currency ?? options.defaultCurrency ?? 'USD',
      description: rawObj.description ?? rawObj.source_description ?? '',
      ingredients: rawObj.ingredients ?? '',
      allergens: rawObj.allergens ?? '',
      image_url: rawObj.image_url ?? rawObj.image ?? '',
      coa_url: rawObj.coa_url ?? rawObj.documentation_url ?? '',
      tags: rawObj.tags ?? '',
      contains_controlled_substance: rawObj.contains_controlled_substance ?? '',
    };

    const normalized = normalizeShopifyOrRawProductObject(mappedObj, {
      defaultCurrency: options.defaultCurrency,
    });
    if (!normalized) {
      errors.push(`Row ${idx + 1}: missing valid product title/name.`);
    } else {
      records.push(normalized);
    }
  }

  return { records, errors };
}

export function parseCatalogueJson(
  jsonText: string,
  options: { maxRows?: number; defaultCurrency?: string } = {}
): { records: NormalizedSourceRecord[]; errors: string[] } {
  const maxRows = options.maxRows ?? 500;
  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    return {
      records: [],
      errors: ['Invalid JSON payload syntax.'],
    };
  }

  const rawList: unknown[] = Array.isArray(parsed)
    ? parsed
    : parsed && typeof parsed === 'object'
    ? Array.isArray((parsed as { products?: unknown[] }).products)
      ? (parsed as { products: unknown[] }).products
      : Array.isArray((parsed as { items?: unknown[] }).items)
      ? (parsed as { items: unknown[] }).items
      : [parsed]
    : [];

  if (rawList.length === 0) {
    return {
      records: [],
      errors: ['JSON payload contained zero product objects.'],
    };
  }

  const records: NormalizedSourceRecord[] = [];
  const errors: string[] = [];

  for (let i = 0; i < rawList.length && records.length < maxRows; i += 1) {
    const item = rawList[i];
    if (!item || typeof item !== 'object') {
      errors.push(`Entry ${i + 1}: expected a JSON object.`);
      continue;
    }
    const normalized = normalizeShopifyOrRawProductObject(
      item as Record<string, unknown>,
      { defaultCurrency: options.defaultCurrency }
    );
    if (!normalized) {
      errors.push(`Entry ${i + 1}: missing valid product title/name.`);
    } else {
      records.push(normalized);
    }
  }

  return { records, errors };
}

export function escapeCsvCell(value: unknown): string {
  const str = String(value ?? '');
  // Neutralize spreadsheet formula injection characters (=, +, -, @, tab, cr)
  const formulaSafe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  if (/[",\r\n]/.test(formulaSafe)) {
    return `"${formulaSafe.replace(/"/g, '""')}"`;
  }
  return formulaSafe;
}
