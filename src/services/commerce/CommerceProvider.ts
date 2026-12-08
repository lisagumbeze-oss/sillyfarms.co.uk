import type { CollectionWithCount } from '../../types/collection.ts';
import type {
  PaginatedProductsResult,
  Product,
  ProductFilterOptions,
} from '../../types/product.ts';
import type {
  OrderDraft,
  PublicStoreRuntimeConfig,
  PurchaseEligibilityResult,
} from '../../types/order.ts';

export interface CheckoutAttemptResult {
  readonly accepted: false;
  readonly rejection: PurchaseEligibilityResult;
  readonly draft?: OrderDraft;
}

export interface CommerceProvider {
  readonly providerName: string;
  getRuntimeConfig(): Promise<PublicStoreRuntimeConfig>;
  listCollections(): Promise<readonly CollectionWithCount[]>;
  getCollectionBySlug(slug: string): Promise<CollectionWithCount | null>;
  listProducts(filters?: ProductFilterOptions): Promise<PaginatedProductsResult>;
  getProductBySlug(slug: string): Promise<Product | null>;
  getRelatedProducts(product: Product, limit?: number): Promise<readonly Product[]>;
  checkPurchaseEligibility(
    productId: string,
    variantId: string
  ): Promise<PurchaseEligibilityResult>;
  attemptCheckoutPreview(
    items: readonly { productId: string; variantId: string; quantity: number }[]
  ): Promise<CheckoutAttemptResult>;
}
