import { STORE_CONFIG } from '../../config/store.ts';
import { PLACEHOLDER_COLLECTIONS, PLACEHOLDER_PRODUCTS } from '../../data/mockCatalogue.ts';
import type { CollectionWithCount } from '../../types/collection.ts';
import type {
  PublicStoreRuntimeConfig,
  PurchaseEligibilityResult,
} from '../../types/order.ts';
import type {
  PaginatedProductsResult,
  Product,
  ProductFilterOptions,
} from '../../types/product.ts';
import { evaluateProductLaunchEligibility } from '../../utils/compliance.ts';
import type { CheckoutAttemptResult, CommerceProvider } from './CommerceProvider.ts';

/**
 * Strict public catalogue gate:
 * Only APPROVED, PUBLISHED items free of controlled substances may ever be
 * surfaced as genuine public storefront products. PENDING_REVIEW, REJECTED,
 * BLOCKED, DRAFT, and PREVIEW_ONLY records are excluded from public listings.
 */
export function isPubliclyPublishableProduct(product: Product): boolean {
  return (
    product.compliance.reviewStatus === 'APPROVED' &&
    product.publicationStatus === 'PUBLISHED' &&
    !product.compliance.containsControlledSubstance
  );
}

function getLowestVariantPrice(product: Product): number {
  if (product.variants.length === 0) return 0;
  return Math.min(...product.variants.map((v) => v.price));
}

function getPublicProducts(): readonly Product[] {
  return PLACEHOLDER_PRODUCTS.filter(isPubliclyPublishableProduct);
}

export class MockCommerceProvider implements CommerceProvider {
  public readonly providerName = 'MockPreviewCommerceProvider';

  private cachedConfig: PublicStoreRuntimeConfig | null = null;

  public async getRuntimeConfig(): Promise<PublicStoreRuntimeConfig> {
    if (this.cachedConfig) {
      return this.cachedConfig;
    }

    try {
      const response = await fetch('/api/store/config');
      if (response.ok) {
        const data = (await response.json()) as PublicStoreRuntimeConfig;
        this.cachedConfig = data;
        return data;
      }
    } catch {
      // Safe fallback to strict preview defaults if API is unavailable during static preview
    }

    return {
      storeName: STORE_CONFIG.name,
      domain: STORE_CONFIG.domain,
      previewMode: true,
      liveCheckoutEnabled: false,
      currency: STORE_CONFIG.currency,
      locale: STORE_CONFIG.locale,
    };
  }

  public async listCollections(): Promise<readonly CollectionWithCount[]> {
    const publicProducts = getPublicProducts();
    return PLACEHOLDER_COLLECTIONS.map((collection) => ({
      ...collection,
      productCount: publicProducts.filter((p) =>
        p.collectionSlugs.includes(collection.slug)
      ).length,
    }));
  }

  public async getCollectionBySlug(slug: string): Promise<CollectionWithCount | null> {
    const collections = await this.listCollections();
    return collections.find((c) => c.slug === slug) ?? null;
  }

  public async listProducts(
    filters: ProductFilterOptions = {}
  ): Promise<PaginatedProductsResult> {
    const {
      collectionSlug,
      category,
      complianceStatus,
      priceRange = 'all',
      availability = 'all',
      variantOption,
      query,
      sort = 'featured',
      page = 1,
      pageSize = STORE_CONFIG.previewDefaults.defaultPageSize,
    } = filters;

    let filtered = [...getPublicProducts()];

    if (collectionSlug && collectionSlug !== 'all') {
      filtered = filtered.filter((p) => p.collectionSlugs.includes(collectionSlug));
    }

    const availableCategories = Array.from(
      new Set(filtered.map((p) => p.category))
    ).sort((a, b) => a.localeCompare(b));

    if (category && category !== 'all') {
      filtered = filtered.filter((p) => p.category === category);
    }

    if (complianceStatus) {
      filtered = filtered.filter(
        (p) => p.compliance.reviewStatus === complianceStatus
      );
    }

    if (priceRange !== 'all') {
      filtered = filtered.filter((p) => {
        const price = getLowestVariantPrice(p);
        if (priceRange === 'under-20') return price < 20;
        if (priceRange === '20-to-30') return price >= 20 && price <= 30;
        if (priceRange === 'over-30') return price > 30;
        return true;
      });
    }

    if (availability !== 'all') {
      filtered = filtered.filter((p) => {
        if (availability === 'in-stock') {
          return p.variants.some(
            (v) => v.stockStatus === 'IN_STOCK' || v.stockStatus === 'LOW_STOCK'
          );
        }
        if (availability === 'pre-order') {
          return p.variants.some((v) => v.stockStatus === 'PRE_ORDER');
        }
        return true;
      });
    }

    if (variantOption && variantOption !== 'all') {
      filtered = filtered.filter((p) =>
        p.variants.some((v) => v.optionLabel === variantOption)
      );
    }

    if (query && query.trim().length > 0) {
      const normalised = query.trim().toLowerCase();
      filtered = filtered.filter(
        (p) =>
          p.name.toLowerCase().includes(normalised) ||
          p.shortSummary.toLowerCase().includes(normalised) ||
          p.description.toLowerCase().includes(normalised) ||
          p.category.toLowerCase().includes(normalised) ||
          p.variants.some((v) => v.sku.toLowerCase().includes(normalised))
      );
    }

    switch (sort) {
      case 'name-asc':
        filtered.sort((a, b) => a.name.localeCompare(b.name));
        break;
      case 'name-desc':
        filtered.sort((a, b) => b.name.localeCompare(a.name));
        break;
      case 'price-asc':
        filtered.sort((a, b) => getLowestVariantPrice(a) - getLowestVariantPrice(b));
        break;
      case 'price-desc':
        filtered.sort((a, b) => getLowestVariantPrice(b) - getLowestVariantPrice(a));
        break;
      case 'featured':
      default:
        break;
    }

    const safePageSize = Math.max(1, pageSize);
    const totalCount = filtered.length;
    const totalPages = Math.max(1, Math.ceil(totalCount / safePageSize));
    const safePage = Math.min(Math.max(1, page), totalPages);
    const startIndex = (safePage - 1) * safePageSize;

    return {
      items: filtered.slice(startIndex, startIndex + safePageSize),
      totalCount,
      page: safePage,
      pageSize: safePageSize,
      totalPages,
      availableCategories,
    };
  }

  public async getProductBySlug(slug: string): Promise<Product | null> {
    return getPublicProducts().find((p) => p.slug === slug) ?? null;
  }

  public async getRelatedProducts(
    product: Product,
    limit = 3
  ): Promise<readonly Product[]> {
    return getPublicProducts()
      .filter(
        (candidate) =>
          candidate.id !== product.id &&
          candidate.collectionSlugs.some((slug) =>
            product.collectionSlugs.includes(slug)
          )
      )
      .slice(0, limit);
  }

  public async checkPurchaseEligibility(
    productId: string,
    variantId: string
  ): Promise<PurchaseEligibilityResult> {
    const config = await this.getRuntimeConfig();
    const product = PLACEHOLDER_PRODUCTS.find((p) => p.id === productId);

    if (!product) {
      return {
        purchasable: false,
        reasons: ['VARIANT_NOT_FOUND'],
        humanReadableReason: 'Product record could not be verified.',
        complianceStatus: 'BLOCKED',
        publicationStatus: 'DRAFT',
      };
    }

    const variant = product.variants.find((v) => v.id === variantId);
    return evaluateProductLaunchEligibility(product, variant, {
      previewMode: config.previewMode,
    });
  }

  public async attemptCheckoutPreview(
    items: readonly { productId: string; variantId: string; quantity: number }[]
  ): Promise<CheckoutAttemptResult> {
    try {
      const response = await fetch('/api/catalogue/checkout-preview', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items }),
      });

      const payload = (await response.json()) as {
        accepted: false;
        rejection: PurchaseEligibilityResult;
      };

      return {
        accepted: false,
        rejection: payload.rejection,
      };
    } catch {
      return {
        accepted: false,
        rejection: {
          purchasable: false,
          reasons: ['PREVIEW_MODE_ACTIVE', 'PAYMENT_GATEWAY_DISABLED'],
          humanReadableReason:
            'Checkout is permanently locked in Preview Mode. No live payment gateway is connected.',
          complianceStatus: 'PENDING_REVIEW',
          publicationStatus: 'PREVIEW_ONLY',
        },
      };
    }
  }
}
