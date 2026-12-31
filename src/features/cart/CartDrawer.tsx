import { useEffect } from 'react';
import { ArrowRight, Minus, Plus, ShoppingBag, Trash2, X } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { ContactChannelButtons } from '../../components/contact/ContactChannelButtons.tsx';
import { MediaFrame } from '../../components/ui/MediaFrame.tsx';
import { encodeContactItemsParam } from '../../config/contactChannels.ts';
import { getActiveTierForQuantity, getNextTier } from '../../config/wholesale.ts';
import {
  calculateSeasonalPromoDiscount,
  DEFAULT_SEASONAL_PROMO,
} from '../../config/seasonalPromo.ts';
import { formatGBP, formatMinorGBP } from '../../utils/currency.ts';
import { useCart } from './CartContext.tsx';

export function CartDrawer() {
  const navigate = useNavigate();
  const {
    isOpen,
    closeDrawer,
    summary,
    updatePreviewQuantity,
    removePreviewItem,
    clearPreviewBasket,
  } = useCart();

  useEffect(() => {
    if (!isOpen) return;

    document.body.style.overflow = 'hidden';

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        closeDrawer();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = '';
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen, closeDrawer]);

  if (!isOpen) return null;

  const minimumOrderAmount = 100;
  const remainingForMinimumOrder = Math.max(0, minimumOrderAmount - summary.subtotal);
  const meetsMinimumOrder = summary.subtotal >= minimumOrderAmount;

  const handleProceedToCheckout = () => {
    closeDrawer();
    navigate('/checkout');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-labelledby="preview-basket-heading"
    >
      <div
        className="sf-backdrop-fade fixed inset-0 bg-black/75"
        onClick={closeDrawer}
        aria-hidden="true"
      />

      <aside
        style={{ boxShadow: 'var(--sf-shadow-drawer)' }}
        className="sf-drawer-right relative z-10 flex h-full w-full max-w-md flex-col bg-[#0b0b0b] text-white border-l border-white/15"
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
                {summary.subtotal === 0
                  ? 'Minimum order: £100.00'
                  : meetsMinimumOrder
                  ? '£100.00 minimum met · Free UK Shipping unlocked'
                  : `Add ${formatGBP(remainingForMinimumOrder)} more to reach the £100.00 minimum order`}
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

              {(() => {
                const activeTier = getActiveTierForQuantity(summary.totalQuantity);
                const next = getNextTier(summary.totalQuantity);
                const subtotalMinor = Math.round(summary.subtotal * 100);
                const promo = calculateSeasonalPromoDiscount(subtotalMinor, DEFAULT_SEASONAL_PROMO);
                return (
                  <div className="rounded-xl border border-[#ffd875]/30 bg-[#ffd875]/10 px-3.5 py-2.5 text-xs text-white/85 space-y-1">
                    {promo.active ? (
                      <p>
                        {promo.discountMinorUnits > 0 ? (
                          <span className="font-semibold text-[#ffd875]">
                            Winter Offer: {formatMinorGBP(promo.discountMinorUnits)} off unlocked!{' '}
                          </span>
                        ) : null}
                        {promo.nextTier ? (
                          <span>
                            Add{' '}
                            <strong>{formatMinorGBP(promo.shortfallToNextMinorUnits)}</strong>{' '}
                            more to unlock{' '}
                            <Link to="/deals" onClick={closeDrawer} className="font-semibold text-[#ffd875] underline">
                              {promo.nextTier.label}
                            </Link>
                            .
                          </span>
                        ) : null}
                      </p>
                    ) : null}
                    {activeTier.discountPercent > 0 ? (
                      <p>
                        <span className="font-semibold text-[#ffd875]">
                          Wholesale {activeTier.label} ({activeTier.discountPercent}% off) unlocked!
                        </span>
                      </p>
                    ) : next ? (
                      <p>
                        Add <strong>{next.unitsNeeded}</strong> more unit
                        {next.unitsNeeded === 1 ? '' : 's'} to unlock{' '}
                        <Link
                          to="/wholesale"
                          onClick={closeDrawer}
                          className="font-semibold text-[#ffd875] underline"
                        >
                          {next.nextTier.label} ({next.nextTier.discountPercent}% off)
                        </Link>
                        .
                      </p>
                    ) : null}
                  </div>
                );
              })()}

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

              <div className="rounded-xl border border-[#ffd875]/25 bg-[#ffd875]/10 p-3.5 text-xs leading-relaxed text-[#ffd875]">
                <p className="font-semibold">
                  {meetsMinimumOrder
                    ? 'Minimum order met · Save 5% with Crypto'
                    : `Minimum order is £100.00 (add ${formatGBP(remainingForMinimumOrder)} more)`}
                </p>
                <p className="mt-1 text-white/75">
                  Orders from £100.00+ qualify for free UK delivery. Pay with Crypto for an instant 5% discount, or pay via UK Bank Transfer.
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="border-t border-white/12 bg-black px-6 py-5 space-y-4">
          <div className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#111111] px-3.5 py-2">
            <span className="text-xs font-medium text-white/70">
              Need help with your order?
            </span>
            <ContactChannelButtons
              variant="card"
              location="cart"
              pageType="cart"
              linkParams={{
                context: 'cart',
                items: encodeContactItemsParam(
                  summary.items.map((i) => ({
                    productSlug: i.productSlug,
                    variantId: i.variantId,
                    quantity: i.quantity,
                  }))
                ),
                path: '/checkout',
              }}
            />
          </div>

          <div className="flex items-center justify-between text-sm">
            <span className="text-white/70">Estimated Subtotal (GBP)</span>
            <span className="text-base font-semibold tabular-nums text-white">
              {formatGBP(summary.subtotal)}
            </span>
          </div>

          <button
            type="button"
            disabled={summary.items.length === 0 || !meetsMinimumOrder}
            onClick={handleProceedToCheckout}
            className="sf-btn-press inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full bg-[#ffd875] px-6 text-sm font-bold text-black hover:bg-[#ffe59c] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
          >
            <span>
              {summary.items.length === 0
                ? 'Proceed to Checkout'
                : meetsMinimumOrder
                ? 'Proceed to Checkout'
                : `Add ${formatGBP(remainingForMinimumOrder)} more (£100 min)`}
            </span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </aside>
    </div>
  );
}
