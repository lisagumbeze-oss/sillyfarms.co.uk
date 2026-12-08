import { createContext, useCallback, useContext, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { PLACEHOLDER_PRODUCTS } from '../../data/mockCatalogue.ts';
import { commerceProvider } from '../../services/commerce/index.ts';
import type { CartItem, CartSummary, PurchaseEligibilityResult } from '../../types/order.ts';

interface CartContextValue {
  isOpen: boolean;
  openDrawer: () => void;
  closeDrawer: () => void;
  summary: CartSummary;
  lastGuardResult: PurchaseEligibilityResult | null;
  isCheckingGuard: boolean;
  loadPreviewLayoutSample: () => void;
  updatePreviewQuantity: (variantId: string, delta: number) => void;
  removePreviewItem: (variantId: string) => void;
  clearPreviewBasket: () => void;
  verifyServerCheckoutGuard: () => Promise<void>;
}

const CartContext = createContext<CartContextValue | null>(null);

export function CartProvider({ children }: { children: ReactNode }) {
  const [isOpen, setIsOpen] = useState(false);
  const [items, setItems] = useState<readonly CartItem[]>([]);
  const [lastGuardResult, setLastGuardResult] =
    useState<PurchaseEligibilityResult | null>(null);
  const [isCheckingGuard, setIsCheckingGuard] = useState(false);

  const openDrawer = useCallback(() => setIsOpen(true), []);
  const closeDrawer = useCallback(() => setIsOpen(false), []);

  const loadPreviewLayoutSample = useCallback(() => {
    const sampleProduct = PLACEHOLDER_PRODUCTS[0];
    const sampleVariant = sampleProduct?.variants[0];
    const sampleImage = sampleProduct?.images[0];

    if (!sampleProduct || !sampleVariant || !sampleImage) return;

    setItems([
      {
        productId: sampleProduct.id,
        productSlug: sampleProduct.slug,
        productName: sampleProduct.name,
        variantId: sampleVariant.id,
        variantTitle: sampleVariant.title,
        sku: sampleVariant.sku,
        unitPrice: sampleVariant.price,
        currency: sampleVariant.currency,
        quantity: 1,
        imageUrl: sampleImage.url,
        imageAlt: sampleImage.alt,
        isPreviewReservationOnly: true,
      },
    ]);
    setLastGuardResult(null);
  }, []);

  const updatePreviewQuantity = useCallback((variantId: string, delta: number) => {
    setItems((prev) =>
      prev
        .map((item) =>
          item.variantId === variantId
            ? { ...item, quantity: Math.max(0, Math.min(20, item.quantity + delta)) }
            : item
        )
        .filter((item) => item.quantity > 0)
    );
  }, []);

  const removePreviewItem = useCallback((variantId: string) => {
    setItems((prev) => prev.filter((item) => item.variantId !== variantId));
  }, []);

  const clearPreviewBasket = useCallback(() => {
    setItems([]);
    setLastGuardResult(null);
  }, []);

  const verifyServerCheckoutGuard = useCallback(async () => {
    setIsCheckingGuard(true);
    try {
      const payload = items.map((item) => ({
        productId: item.productId,
        variantId: item.variantId,
        quantity: item.quantity,
      }));
      const result = await commerceProvider.attemptCheckoutPreview(payload);
      setLastGuardResult(result.rejection);
    } finally {
      setIsCheckingGuard(false);
    }
  }, [items]);

  const summary = useMemo<CartSummary>(() => {
    const totalQuantity = items.reduce((acc, item) => acc + item.quantity, 0);
    const subtotal = items.reduce(
      (acc, item) => acc + item.unitPrice * item.quantity,
      0
    );
    return {
      items,
      totalQuantity,
      subtotal,
      currency: 'GBP',
    };
  }, [items]);

  const value: CartContextValue = {
    isOpen,
    openDrawer,
    closeDrawer,
    summary,
    lastGuardResult,
    isCheckingGuard,
    loadPreviewLayoutSample,
    updatePreviewQuantity,
    removePreviewItem,
    clearPreviewBasket,
    verifyServerCheckoutGuard,
  };

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart(): CartContextValue {
  const ctx = useContext(CartContext);
  if (!ctx) {
    throw new Error('useCart must be used within CartProvider');
  }
  return ctx;
}
