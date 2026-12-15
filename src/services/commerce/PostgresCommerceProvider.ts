import { STORE_CONFIG } from '../../config/store.ts';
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
import type { CheckoutAttemptResult, CommerceProvider } from './CommerceProvider.ts';

export class CatalogueUnavailableError extends Error {
  public readonly status: number;
  public readonly code: string;

  constructor(message: string, status = 503, code = 'CATALOGUE_DATABASE_UNAVAILABLE') {
    super(message);
    this.name = 'CatalogueUnavailableError';
    this.status = status;
    this.code = code;
  }
}

export class PostgresCommerceProvider implements CommerceProvider {
  public readonly providerName = 'PostgresApiCommerceProvider';

  private cachedConfig: PublicStoreRuntimeConfig | null = null;
  private relatedCache = new Map<string, readonly Product[]>();
  private collectionsCache: { data: readonly CollectionWithCount[]; expiresAt: number } | null = null;
  private productsCache = new Map<string, { data: PaginatedProductsResult; expiresAt: number }>();

  private async fetchJson<T>(url: string, init?: RequestInit): Promise<T> {
    let response: Response;
    try {
      response = await fetch(url, { ...init });
    } catch {
      throw new CatalogueUnavailableError(
        'Unable to reach the Silly Farms UK catalogue API.'
      );
    }

    if (!response.ok) {
      let message = `Catalogue request failed (${response.status}).`;
      let code = 'CATALOGUE_REQUEST_FAILED';
      try {
        const errBody = (await response.json()) as { error?: string; code?: string };
        if (errBody.error) message = errBody.error;
        if (errBody.code) code = errBody.code;
      } catch {
        // ignore JSON parse issues on error responses
      }
      throw new CatalogueUnavailableError(message, response.status, code);
    }

    return (await response.json()) as T;
  }

  public async getRuntimeConfig(): Promise<PublicStoreRuntimeConfig> {
    if (this.cachedConfig) {
      return this.cachedConfig;
    }

    try {
      const data = await this.fetchJson<PublicStoreRuntimeConfig>('/api/store/config');
      this.cachedConfig = data;
      return data;
    } catch {
      return {
        storeName: STORE_CONFIG.name,
        domain: STORE_CONFIG.domain,
        previewMode: true,
        liveCheckoutEnabled: false,
        currency: STORE_CONFIG.currency,
        locale: STORE_CONFIG.locale,
        catalogueProvider: 'postgres',
      };
    }
  }

  public async listCollections(): Promise<readonly CollectionWithCount[]> {
    if (this.collectionsCache && this.collectionsCache.expiresAt > Date.now()) {
      return this.collectionsCache.data;
    }
    const data = await this.fetchJson<{ collections: CollectionWithCount[] }>(
      '/api/catalogue/collections'
    );
    this.collectionsCache = {
      data: data.collections,
      expiresAt: Date.now() + 60_000,
    };
    return data.collections;
  }

  public async getCollectionBySlug(slug: string): Promise<CollectionWithCount | null> {
    let response: Response;
    try {
      response = await fetch(`/api/catalogue/collections/${encodeURIComponent(slug)}`, {
        cache: 'no-store',
      });
    } catch {
      throw new CatalogueUnavailableError(
        'Unable to reach the Silly Farms UK catalogue API.'
      );
    }

    if (response.status === 404) {
      return null;
    }

    if (!response.ok) {
      throw new CatalogueUnavailableError(
        'Collection lookup unavailable.',
        response.status
      );
    }

    const data = (await response.json()) as { collection: CollectionWithCount };
    return data.collection;
  }

  public async listProducts(
    filters: ProductFilterOptions = {}
  ): Promise<PaginatedProductsResult> {
    const params = new URLSearchParams();
    if (filters.collectionSlug && filters.collectionSlug !== 'all') {
      params.set('collection', filters.collectionSlug);
    }
    if (filters.category && filters.category !== 'all') {
      params.set('category', filters.category);
    }
    if (filters.priceRange && filters.priceRange !== 'all') {
      params.set('priceRange', filters.priceRange);
    }
    if (filters.availability && filters.availability !== 'all') {
      params.set('availability', filters.availability);
    }
    if (filters.variantOption && filters.variantOption !== 'all') {
      params.set('variantOption', filters.variantOption);
    }
    if (filters.query && filters.query.trim().length > 0) {
      params.set('q', filters.query.trim());
    }
    if (filters.sort) {
      params.set('sort', filters.sort);
    }
    if (filters.page && filters.page > 0) {
      params.set('page', String(filters.page));
    }
    if (filters.pageSize && filters.pageSize > 0) {
      params.set('pageSize', String(filters.pageSize));
    }

    const endpoint =
      filters.query && filters.query.trim().length > 0
        ? '/api/catalogue/search'
        : '/api/catalogue/products';

    const qs = params.toString();
    const cacheKey = qs || '__default__';
    const cached = this.productsCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.data;
    }
    const result = await this.fetchJson<PaginatedProductsResult>(qs ? `${endpoint}?${qs}` : endpoint);
    this.productsCache.set(cacheKey, { data: result, expiresAt: Date.now() + 60_000 });
    return result;
  }

  public async getProductBySlug(slug: string): Promise<Product | null> {
    let response: Response;
    try {
      response = await fetch(`/api/catalogue/products/${encodeURIComponent(slug)}`, {
        cache: 'no-store',
      });
    } catch {
      throw new CatalogueUnavailableError(
        'Unable to reach the Silly Farms UK catalogue API.'
      );
    }

    if (response.status === 404) {
      return null;
    }

    if (!response.ok) {
      throw new CatalogueUnavailableError(
        'Product lookup unavailable.',
        response.status
      );
    }

    const data = (await response.json()) as {
      product: Product;
      related?: Product[];
    };
    this.relatedCache.delete(data.product.id);
    if (Array.isArray(data.related)) {
      this.relatedCache.set(data.product.id, data.related);
    }
    return data.product;
  }

  public async getRelatedProducts(
    product: Product,
    limit = 3
  ): Promise<readonly Product[]> {
    const cached = this.relatedCache.get(product.id);
    if (cached) {
      this.relatedCache.delete(product.id);
      return cached.slice(0, limit);
    }

    const primaryCollection = product.collectionSlugs[0];
    const res = await this.listProducts({
      collectionSlug: primaryCollection,
      page: 1,
      pageSize: Math.min(12, limit + 1),
    });
    return res.items.filter((item) => item.id !== product.id).slice(0, limit);
  }

  public async checkPurchaseEligibility(
    productId: string,
    variantId: string
  ): Promise<PurchaseEligibilityResult> {
    const attempt = await this.attemptCheckoutPreview([
      { productId, variantId, quantity: 1 },
    ]);
    return attempt.rejection;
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
        accepted?: false;
        rejection?: PurchaseEligibilityResult;
        error?: string;
      };

      if (payload.rejection) {
        return {
          accepted: false,
          rejection: payload.rejection,
        };
      }

      return {
        accepted: false,
        rejection: {
          purchasable: false,
          reasons: ['PREVIEW_MODE_ACTIVE', 'PAYMENT_GATEWAY_DISABLED'],
          humanReadableReason:
            payload.error ??
            'Checkout verification failed or catalogue database is unavailable.',
          complianceStatus: 'PENDING_REVIEW',
          publicationStatus: 'PREVIEW_ONLY',
        },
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
