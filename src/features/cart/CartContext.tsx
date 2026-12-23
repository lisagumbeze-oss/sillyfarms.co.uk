import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { commerceProvider } from '../../services/commerce/index.ts';
import type { CartItem, CartSummary, PurchaseEligibilityResult } from '../../types/order.ts';
import type { Product, ProductVariant } from '../../types/product.ts';

interface CartContextValue {
  isOpen: boolean;
  openDrawer: () => void;
  closeDrawer: () => void;
  summary: CartSummary;
  lastGuardResult: PurchaseEligibilityResult | null;
  isCheckingGuard: boolean;
  addItem: (product: Product, variant?: ProductVariant, quantity?: number) => void;
  addBundleItems: (entries: readonly { product: Product; quantity: number }[]) => void;
  addWholesaleLines: (
    entries: readonly { product: Product; variant?: ProductVariant; quantity: number }[]
  ) => void;
  updatePreviewQuantity: (variantId: string, delta: number) => void;
  removePreviewItem: (variantId: string) => void;
  clearPreviewBasket: () => void;
  verifyServerCheckoutGuard: () => Promise<void>;
}

const BAG_STORAGE_KEY = 'sf_uk_bag_v1';
const CartContext = createContext<CartContextValue | null>(null);

function loadStoredItems(): CartItem[] {
  try {
    const raw = window.localStorage.getItem(BAG_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function CartProvider({ children }: { children: ReactNode }) {
  const [isOpen, setIsOpen] = useState(false);
  const [items, setItems] = useState<readonly CartItem[]>(() => loadStoredItems());
  const [lastGuardResult, setLastGuardResult] =
    useState<PurchaseEligibilityResult | null>(null);
  const [isCheckingGuard, setIsCheckingGuard] = useState(false);

  useEffect(() => {
    try {
      window.localStorage.setItem(BAG_STORAGE_KEY, JSON.stringify(items));
    } catch {
      // ignore storage quota errors
    }
  }, [items]);

  const openDrawer = useCallback(() => setIsOpen(true), []);
  const closeDrawer = useCallback(() => setIsOpen(false), []);

  const addItem = useCallback(
    (product: Product, variant?: ProductVariant, quantity = 1) => {
      const targetVariant = variant ?? product.variants[0];
      if (!targetVariant) return;
      const primaryImg = product.images.find((i) => i.isPrimary) ?? product.images[0];
      const safeQty = Math.max(1, Math.min(500, quantity));

      setItems((prev) => {
        const existing = prev.find((i) => i.variantId === targetVariant.id);
        if (existing) {
          return prev.map((i) =>
            i.variantId === targetVariant.id
              ? { ...i, quantity: Math.min(500, i.quantity + safeQty) }
              : i
          );
        }
        return [
          ...prev,
          {
            productId: product.id,
            productSlug: product.slug,
            productName: product.name,
            variantId: targetVariant.id,
            variantTitle: targetVariant.title,
            sku: targetVariant.sku,
            unitPrice: targetVariant.price,
            currency: 'GBP',
            quantity: safeQty,
            imageUrl: primaryImg?.url ?? '',
            imageAlt: primaryImg?.alt ?? product.name,
            isPreviewReservationOnly: true,
          },
        ];
      });
      setLastGuardResult(null);
      setIsOpen(true);
    },
    []
  );

  const addBundleItems = useCallback(
    (entries: readonly { product: Product; quantity: number }[]) => {
      setItems((prev) => {
        const next = [...prev];
        for (const entry of entries) {
          const v = entry.product.variants[0];
          if (!v || entry.quantity <= 0) continue;
          const img = entry.product.images.find((i) => i.isPrimary) ?? entry.product.images[0];
          const existingIdx = next.findIndex((i) => i.variantId === v.id);
          if (existingIdx >= 0) {
            next[existingIdx] = {
              ...next[existingIdx],
              quantity: Math.min(500, next[existingIdx].quantity + entry.quantity),
            };
          } else {
            next.push({
              productId: entry.product.id,
              productSlug: entry.product.slug,
              productName: entry.product.name,
              variantId: v.id,
              variantTitle: v.title,
              sku: v.sku,
              unitPrice: v.price,
              currency: 'GBP',
              quantity: Math.min(500, entry.quantity),
              imageUrl: img?.url ?? '',
              imageAlt: img?.alt ?? entry.product.name,
              isPreviewReservationOnly: true,
            });
          }
        }
        return next;
      });
      setLastGuardResult(null);
      setIsOpen(true);
    },
    []
  );

  const addWholesaleLines = useCallback(
    (entries: readonly { product: Product; variant?: ProductVariant; quantity: number }[]) => {
      setItems((prev) => {
        const next = [...prev];
        for (const entry of entries) {
          const v = entry.variant ?? entry.product.variants[0];
          if (!v || entry.quantity <= 0) continue;
          const img = entry.product.images.find((i) => i.isPrimary) ?? entry.product.images[0];
          const existingIdx = next.findIndex((i) => i.variantId === v.id);
          const safeQty = Math.min(500, Math.max(1, Math.floor(entry.quantity)));
          if (existingIdx >= 0) {
            next[existingIdx] = {
              ...next[existingIdx],
              quantity: safeQty,
            };
          } else {
            next.push({
              productId: entry.product.id,
              productSlug: entry.product.slug,
              productName: entry.product.name,
              variantId: v.id,
              variantTitle: v.title,
              sku: v.sku,
              unitPrice: v.price,
              currency: 'GBP',
              quantity: safeQty,
              imageUrl: img?.url ?? '',
              imageAlt: img?.alt ?? entry.product.name,
              isPreviewReservationOnly: true,
            });
          }
        }
        return next;
      });
      setLastGuardResult(null);
    },
    []
  );

  const updatePreviewQuantity = useCallback((variantId: string, delta: number) => {
    setItems((prev) =>
      prev
        .map((item) =>
          item.variantId === variantId
            ? { ...item, quantity: Math.max(0, Math.min(500, item.quantity + delta)) }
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
    addItem,
    addBundleItems,
    addWholesaleLines,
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
