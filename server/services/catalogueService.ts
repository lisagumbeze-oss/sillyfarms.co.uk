import { PLACEHOLDER_COLLECTIONS, PLACEHOLDER_PRODUCTS } from '../../src/data/mockCatalogue.ts';
import type { CollectionWithCount } from '../../src/types/collection.ts';
import type { PurchaseEligibilityResult } from '../../src/types/order.ts';
import type { Product, ProductFilterOptions } from '../../src/types/product.ts';
import { evaluateProductLaunchEligibility } from '../../src/utils/compliance.ts';
import { getServerEnv } from '../config/env.ts';
import { isDatabaseConfigured } from '../db/client.ts';
import { checkProductEligibilityInDb } from '../db/repositories/productRepository.ts';

function isPublicProduct(product: Product): boolean {
  return (
    product.compliance.reviewStatus === 'APPROVED' &&
    product.publicationStatus === 'PUBLISHED' &&
    !product.compliance.containsControlledSubstance
  );
}

export function listCollectionsServer(): readonly CollectionWithCount[] {
  const publicProducts = PLACEHOLDER_PRODUCTS.filter(isPublicProduct);
  return PLACEHOLDER_COLLECTIONS.map((col) => ({
    ...col,
    productCount: publicProducts.filter((p) =>
      p.collectionSlugs.includes(col.slug)
    ).length,
  }));
}

export function listProductsServer(filters: ProductFilterOptions = {}): {
  items: readonly Product[];
  totalCount: number;
} {
  let items = PLACEHOLDER_PRODUCTS.filter(isPublicProduct);

  if (filters.collectionSlug && filters.collectionSlug !== 'all') {
    items = items.filter((p) =>
      p.collectionSlugs.includes(filters.collectionSlug as string)
    );
  }

  if (filters.category && filters.category !== 'all') {
    items = items.filter((p) => p.category === filters.category);
  }

  if (filters.query && filters.query.trim().length > 0) {
    const q = filters.query.trim().toLowerCase();
    items = items.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.shortSummary.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q)
    );
  }

  return {
    items,
    totalCount: items.length,
  };
}

export function getProductBySlugServer(slug: string): Product | null {
  return (
    PLACEHOLDER_PRODUCTS.find((p) => isPublicProduct(p) && p.slug === slug) ??
    null
  );
}

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function validateCheckoutPreviewServer(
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

  for (const item of items) {
    if (isDatabaseConfigured() && UUID_REGEX.test(item.productId)) {
      const dbResult = await checkProductEligibilityInDb(
        item.productId,
        UUID_REGEX.test(item.variantId) ? item.variantId : undefined
      );
      if (!dbResult.eligible) {
        return {
          accepted: false,
          rejection: {
            purchasable: false,
            reasons: ['COMPLIANCE_NOT_APPROVED'],
            humanReadableReason: dbResult.message,
            complianceStatus: 'PENDING_REVIEW',
            publicationStatus: 'PREVIEW_ONLY',
          },
        };
      }
    }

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
      humanReadableReason:
        'Live checkout is disabled during storefront foundation phase.',
      complianceStatus: 'PENDING_REVIEW',
      publicationStatus: 'PREVIEW_ONLY',
    },
  };
}
