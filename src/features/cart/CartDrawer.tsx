import { useEffect } from 'react';
import { Lock, Minus, Plus, ShoppingBag, Trash2, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button } from '../../components/ui/Button.tsx';
import { MediaFrame } from '../../components/ui/MediaFrame.tsx';
import { formatGBP } from '../../utils/currency.ts';
import { useCart } from './CartContext.tsx';

export function CartDrawer() {
  const {
    isOpen,
    closeDrawer,
    summary,
    lastGuardResult,
    isCheckingGuard,
    updatePreviewQuantity,
    removePreviewItem,
    clearPreviewBasket,
    verifyServerCheckoutGuard,
  } = useCart();

  useEffect(() => {
    if (!isOpen) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        closeDrawer();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen, closeDrawer]);

  if (!isOpen) return null;

  const freeShippingThreshold = 60;
  const remainingForFreeShipping = Math.max(0, freeShippingThreshold - summary.subtotal);

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-labelledby="preview-basket-heading"
    >
      <div
        className="fixed inset-0 bg-black/70 backdrop-blur-xs transition-opacity duration-200"
        onClick={closeDrawer}
        aria-hidden="true"
      />

      <aside
        style={{ boxShadow: 'var(--sf-shadow-drawer)' }}
        className="relative z-10 flex h-full w-full max-w-md flex-col bg-[#0b0b0b] text-white border-l border-white/15"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/12 bg-black px-6 py-4">
          <div className="flex items-center gap-2.5">
            <ShoppingBag className="h-5 w-5 text-[#ffd875]" aria-hidden="true" />
            <div>
              <h2
                id="preview-basket-heading"
                className="font-anton text-xl tracking-wide text-white leading-none"
              >
                Your Bag ({summary.totalQuantity})
              </h2>
              <p className="mt-1 text-[11px] font-medium text-white/55">
                {remainingForFreeShipping === 0 && summary.subtotal > 0
                  ? 'Unlocked: Free UK Shipping (£60+)'
                  : `Add ${formatGBP(remainingForFreeShipping)} more for free UK shipping`}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={closeDrawer}
            aria-label="Close shopping bag drawer"
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-white/70 hover:bg-white/10 hover:text-white cursor-pointer"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-6">
          {summary.items.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center text-center py-8">
              <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-full border border-white/15 bg-white/5 text-[#ffd875]">
                <ShoppingBag className="h-5 w-5" aria-hidden="true" />
              </div>
              <h3 className="font-anton text-xl text-white">Your bag is empty</h3>
              <p className="mt-2 max-w-xs text-sm leading-relaxed text-white/60">
                Browse our mushroom chocolate bars, gummies, Silly Tabs, or build a mix-and-match bundle to get started.
              </p>
              <div className="mt-6 flex flex-col gap-3 w-full max-w-xs">
                <Link
                  to="/#mix-bundle"
                  onClick={closeDrawer}
                  className="inline-flex min-h-[44px] items-center justify-center rounded-full bg-[#ffd875] px-5 text-sm font-semibold text-black hover:bg-[#ffe59c] transition-colors"
                >
                  Build Your Bundle
                </Link>
                <Link
                  to="/collections/all"
                  onClick={closeDrawer}
                  className="inline-flex min-h-[44px] items-center justify-center rounded-full border border-white/20 px-5 text-sm font-medium text-white hover:bg-white/10 transition-colors"
                >
                  Shop All Products
                </Link>
              </div>
            </div>
          ) : (
            <div className="space-y-5">
              <div className="flex items-center justify-between border-b border-white/10 pb-3 text-xs text-white/55">
                <span>Selected Items</span>
                <button
                  type="button"
                  onClick={clearPreviewBasket}
                  className="font-medium text-white/75 hover:text-[#ffd875] underline underline-offset-4 cursor-pointer"
                >
                  Clear bag
                </button>
              </div>

              <ul className="divide-y divide-white/10 rounded-xl border border-white/12 bg-[#121212] px-4">
                {summary.items.map((item) => (
                  <li key={item.variantId} className="py-4 flex gap-4">
                    <MediaFrame
                      src={item.imageUrl}
                      alt={item.imageAlt}
                      aspectClassName="aspect-square"
                      className="h-20 w-20 shrink-0 rounded-lg border border-white/12 bg-black"
                    />
                    <div className="flex flex-1 flex-col justify-between min-w-0">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <Link
                            to={`/products/${item.productSlug}`}
                            onClick={closeDrawer}
                            className="block truncate text-sm font-semibold text-white hover:text-[#ffd875]"
                          >
                            {item.productName}
                          </Link>
                          <p className="mt-0.5 text-xs text-white/60">{item.variantTitle}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => removePreviewItem(item.variantId)}
                          aria-label={`Remove ${item.productName}`}
                          className="p-1.5 text-white/45 hover:text-[#ff6b6b] cursor-pointer"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>

                      <div className="mt-3 flex items-center justify-between">
                        <div className="inline-flex items-center rounded-full border border-white/15 bg-black">
                          <button
                            type="button"
                            onClick={() => updatePreviewQuantity(item.variantId, -1)}
                            aria-label="Decrease quantity"
                            className="flex h-8 w-8 items-center justify-center text-white/75 hover:text-white cursor-pointer"
                          >
                            <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                          <span className="w-8 text-center text-xs font-medium tabular-nums text-white">
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() => updatePreviewQuantity(item.variantId, 1)}
                            aria-label="Increase quantity"
                            className="flex h-8 w-8 items-center justify-center text-white/75 hover:text-white cursor-pointer"
                          >
                            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </div>

                        <span className="text-sm font-semibold tabular-nums text-[#ffd875]">
                          {formatGBP(item.unitPrice * item.quantity)}
                        </span>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="border-t border-white/12 bg-black px-6 py-5 space-y-4">
          <div className="flex items-center justify-between text-sm">
            <span className="text-white/70">Estimated Subtotal (GBP)</span>
            <span className="text-base font-semibold tabular-nums text-white">
              {formatGBP(summary.subtotal)}
            </span>
          </div>

          <Button
            variant="primary"
            className="w-full rounded-full"
            onClick={verifyServerCheckoutGuard}
            disabled={isCheckingGuard || summary.items.length === 0}
          >
            <Lock className="h-4 w-4" aria-hidden="true" />
            {isCheckingGuard ? 'Checking Checkout Status...' : 'Proceed to Checkout'}
          </Button>

          {lastGuardResult ? (
            <div
              role="status"
              className="rounded-xl border border-[#ffd875]/30 bg-[#ffd875]/10 p-3.5 text-xs leading-relaxed text-[#ffd875]"
            >
              <p className="font-semibold">
                Storefront Preview Mode Active
              </p>
              <p className="mt-1 text-white/80">
                Online card payments are currently paused in Preview Mode. To place an order or wholesale enquiry, email{' '}
                <a href="mailto:info@sillyfarms.co.uk" className="underline text-[#ffd875]">
                  info@sillyfarms.co.uk
                </a>
                .
              </p>
            </div>
          ) : null}
        </div>
      </aside>
    </div>
  );
}
