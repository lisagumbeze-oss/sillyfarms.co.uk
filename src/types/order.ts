import type { ComplianceReviewStatus, CurrencyCode, PublicationStatus } from './product.ts';

export type CheckoutRejectionReason =
  | 'PREVIEW_MODE_ACTIVE'
  | 'COMPLIANCE_NOT_APPROVED'
  | 'CONTROLLED_SUBSTANCE_PROHIBITED'
  | 'NOT_PUBLISHED'
  | 'OUT_OF_STOCK'
  | 'VARIANT_NOT_FOUND'
  | 'PAYMENT_GATEWAY_DISABLED';

export interface PurchaseEligibilityResult {
  readonly purchasable: boolean;
  readonly reasons: readonly CheckoutRejectionReason[];
  readonly humanReadableReason: string;
  readonly complianceStatus: ComplianceReviewStatus;
  readonly publicationStatus: PublicationStatus;
}

export interface CartItem {
  readonly productId: string;
  readonly productSlug: string;
  readonly productName: string;
  readonly variantId: string;
  readonly variantTitle: string;
  readonly sku: string;
  readonly unitPrice: number;
  readonly currency: CurrencyCode;
  readonly quantity: number;
  readonly imageUrl: string;
  readonly imageAlt: string;
  readonly isPreviewReservationOnly: true;
}

export interface CartSummary {
  readonly items: readonly CartItem[];
  readonly totalQuantity: number;
  readonly subtotal: number;
  readonly currency: CurrencyCode;
}

export interface OrderDraft {
  readonly id: string;
  readonly createdAt: string;
  readonly items: readonly CartItem[];
  readonly subtotal: number;
  readonly currency: CurrencyCode;
  readonly status: 'PREVIEW_BLOCKED';
  readonly rejectionReason: CheckoutRejectionReason;
}

export interface PublicStoreRuntimeConfig {
  readonly storeName: string;
  readonly domain: string;
  readonly previewMode: boolean;
  readonly liveCheckoutEnabled: boolean;
  readonly currency: CurrencyCode;
  readonly locale: 'en-GB';
  readonly catalogueProvider?: 'postgres' | 'mock';
}
