import { PLACEHOLDER_COLLECTIONS, PLACEHOLDER_PRODUCTS } from '../../../src/data/mockCatalogue.ts';
import type { CollectionWithCount } from '../../../src/types/collection.ts';
import type { PurchaseEligibilityResult } from '../../../src/types/order.ts';
import type {
  PaginatedProductsResult,
  Product,
  ProductFilterOptions,
} from '../../../src/types/product.ts';
import { evaluateProductLaunchEligibility } from '../../../src/utils/compliance.ts';
import { getServerEnv } from '../../config/env.ts';
import { isDatabaseConfigured } from '../../db/client.ts';
import {
  evaluateDbCheckoutItemEligibility,
  getPublicCollectionBySlugFromDb,
  getPublicProductBySlugFromDb,
  listPublicCollectionsFromDb,
  listPublicProductsFromDb,
  listPublicSitemapEntriesFromDb,
} from '../../db/repositories/publicCatalogueRepository.ts';

export class CatalogueServiceUnavailableError extends Error {
  public readonly status = 503;
  public readonly code = 'CATALOGUE_DATABASE_UNAVAILABLE';

  constructor(message: string) {
    super(message);
    this.name = 'CatalogueServiceUnavailableError';
  }
}

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isMockPublicProduct(product: Product): boolean {
  return (
    product.compliance.reviewStatus === 'APPROVED' &&
    product.publicationStatus === 'PUBLISHED' &&
    !product.compliance.containsControlledSubstance
  );
}

function listMockCollections(): CollectionWithCount[] {
  const publicProducts = PLACEHOLDER_PRODUCTS.filter(isMockPublicProduct);
  return PLACEHOLDER_COLLECTIONS.map((col) => ({
    ...col,
    productCount: publicProducts.filter((p) => p.collectionSlugs.includes(col.slug)).length,
  }));
}

function listMockProducts(filters: ProductFilterOptions = {}): PaginatedProductsResult {
  let items = PLACEHOLDER_PRODUCTS.filter(isMockPublicProduct);

  if (filters.collectionSlug && filters.collectionSlug !== 'all') {
    items = items.filter((p) => p.collectionSlugs.includes(filters.collectionSlug!));
  }

  const availableCategories = Array.from(new Set(items.map((p) => p.category))).sort((a, b) =>
    a.localeCompare(b)
  );

  if (filters.category && filters.category !== 'all') {
    items = items.filter((p) => p.category === filters.category);
  }

  if (filters.query && filters.query.trim().length > 0) {
    const q = filters.query.trim().toLowerCase();
    items = items.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.shortSummary.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.variants.some((v) => v.sku.toLowerCase().includes(q))
    );
  }

  const pageSize = Math.max(1, filters.pageSize ?? 9);
  const totalCount = items.length;
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
  const page = Math.min(Math.max(1, filters.page ?? 1), totalPages);
  const start = (page - 1) * pageSize;

  return {
    items: items.slice(start, start + pageSize),
    totalCount,
    page,
    pageSize,
    totalPages,
    availableCategories,
  };
}

function assertPostgresReadyOrThrow(): void {
  if (!isDatabaseConfigured()) {
    throw new CatalogueServiceUnavailableError(
      'Public catalogue PostgreSQL database is not configured (DATABASE_URL missing).'
    );
  }
}

async function runPostgresCatalogueQuery<T>(fn: () => Promise<T>): Promise<T> {
  assertPostgresReadyOrThrow();
  try {
    return await fn();
  } catch (err) {
    if (err instanceof CatalogueServiceUnavailableError) {
      throw err;
    }
    throw new CatalogueServiceUnavailableError(
      err instanceof Error
        ? `Public catalogue database query failed: ${err.message}`
        : 'Public catalogue database is currently unavailable.'
    );
  }
}

export function getActiveCatalogueProvider(): 'postgres' | 'mock' {
  return getServerEnv().catalogueProvider;
}

export async function listPublicCollections(): Promise<CollectionWithCount[]> {
  if (getActiveCatalogueProvider() === 'mock') {
    return listMockCollections();
  }
  return runPostgresCatalogueQuery(() => listPublicCollectionsFromDb());
}

export async function getPublicCollectionBySlug(
  slug: string
): Promise<CollectionWithCount | null> {
  if (getActiveCatalogueProvider() === 'mock') {
    return listMockCollections().find((c) => c.slug === slug) ?? null;
  }
  return runPostgresCatalogueQuery(() => getPublicCollectionBySlugFromDb(slug));
}

export async function listPublicProducts(
  filters: ProductFilterOptions = {}
): Promise<PaginatedProductsResult> {
  if (getActiveCatalogueProvider() === 'mock') {
    return listMockProducts(filters);
  }
  return runPostgresCatalogueQuery(() => listPublicProductsFromDb(filters));
}

export async function getPublicProductBySlug(
  slug: string
): Promise<{ product: Product; related: Product[] } | null> {
  if (getActiveCatalogueProvider() === 'mock') {
    const product =
      PLACEHOLDER_PRODUCTS.find((p) => isMockPublicProduct(p) && p.slug === slug) ?? null;
    if (!product) return null;
    const related = PLACEHOLDER_PRODUCTS.filter(
      (candidate) =>
        isMockPublicProduct(candidate) &&
        candidate.id !== product.id &&
        candidate.collectionSlugs.some((s) => product.collectionSlugs.includes(s))
    ).slice(0, 3);
    return { product, related };
  }
  return runPostgresCatalogueQuery(() => getPublicProductBySlugFromDb(slug));
}

export async function getPublicSitemapEntries(): Promise<{
  collectionSlugs: string[];
  productSlugs: string[];
}> {
  if (getActiveCatalogueProvider() === 'mock') {
    return {
      collectionSlugs: PLACEHOLDER_COLLECTIONS.map((c) => c.slug),
      productSlugs: PLACEHOLDER_PRODUCTS.filter(isMockPublicProduct).map((p) => p.slug),
    };
  }
  return runPostgresCatalogueQuery(() => listPublicSitemapEntriesFromDb());
}

export async function validateCheckoutPreview(
  items: readonly { productId: string; variantId: string; quantity: number }[]
): Promise<{ accepted: false; rejection: PurchaseEligibilityResult }> {
  const env = getServerEnv();

  if (items.length === 0) {
    return {
      accepted: false,
      rejection: {
        purchasable: false,
        reasons: ['PREVIEW_MODE_ACTIVE', 'PAYMENT_GATEWAY_DISABLED'],
        humanReadableReason:
          'Preview Mode is active and no payment gateway is connected.',
        complianceStatus: 'PENDING_REVIEW',
        publicationStatus: 'PREVIEW_ONLY',
      },
    };
  }

  if (getActiveCatalogueProvider() === 'postgres') {
    assertPostgresReadyOrThrow();

    for (const item of items) {
      if (!UUID_REGEX.test(item.productId)) {
        return {
          accepted: false,
          rejection: {
            purchasable: false,
            reasons: ['VARIANT_NOT_FOUND'],
            humanReadableReason: 'Unrecognised catalogue item rejected by server.',
            complianceStatus: 'BLOCKED',
            publicationStatus: 'DRAFT',
          },
        };
      }

      const rejection = await runPostgresCatalogueQuery(() =>
        evaluateDbCheckoutItemEligibility(
          item.productId,
          UUID_REGEX.test(item.variantId) ? item.variantId : undefined
        )
      );

      if (!rejection.purchasable) {
        return {
          accepted: false,
          rejection,
        };
      }
    }

    return {
      accepted: false,
      rejection: {
        purchasable: false,
        reasons: ['PREVIEW_MODE_ACTIVE', 'PAYMENT_GATEWAY_DISABLED'],
        humanReadableReason:
          'Live checkout is permanently locked in Preview Mode.',
        complianceStatus: 'PENDING_REVIEW',
        publicationStatus: 'PREVIEW_ONLY',
      },
    };
  }

  // Explicit mock provider path (local development / unit test only)
  for (const item of items) {
    const product = PLACEHOLDER_PRODUCTS.find((p) => p.id === item.productId);
    if (!product) {
      return {
        accepted: false,
        rejection: {
          purchasable: false,
          reasons: ['VARIANT_NOT_FOUND'],
          humanReadableReason: 'Unrecognised catalogue item rejected by server.',
          complianceStatus: 'BLOCKED',
          publicationStatus: 'DRAFT',
        },
      };
    }

    const variant = product.variants.find((v) => v.id === item.variantId);
    const eligibility = evaluateProductLaunchEligibility(product, variant, {
      previewMode: env.previewMode,
    });
    if (!eligibility.purchasable) {
      return {
        accepted: false,
        rejection: eligibility,
      };
    }
  }

  return {
    accepted: false,
    rejection: {
      purchasable: false,
      reasons: ['PREVIEW_MODE_ACTIVE', 'PAYMENT_GATEWAY_DISABLED'],
      humanReadableReason: 'Live checkout is disabled during Preview Mode.',
      complianceStatus: 'PENDING_REVIEW',
      publicationStatus: 'PREVIEW_ONLY',
    },
  };
}
