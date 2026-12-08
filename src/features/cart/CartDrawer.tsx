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
    loadPreviewLayoutSample,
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

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-labelledby="preview-basket-heading"
    >
      <div
        className="fixed inset-0 bg-[#16211b]/50 backdrop-blur-[1px] transition-opacity duration-200"
        onClick={closeDrawer}
        aria-hidden="true"
      />

      <aside
        style={{ boxShadow: 'var(--sf-shadow-drawer)' }}
        className="relative z-10 flex h-full w-full max-w-md flex-col bg-[var(--sf-bg-canvas)] border-l border-[var(--sf-border-hairline)]"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[var(--sf-border-hairline)] bg-[var(--sf-bg-surface)] px-6 py-4">
          <div className="flex items-center gap-2.5">
            <ShoppingBag className="h-5 w-5 text-[var(--sf-accent-primary)]" aria-hidden="true" />
            <div>
              <h2
                id="preview-basket-heading"
                className="text-lg font-semibold leading-none text-[var(--sf-text-primary)]"
              >
                Shopping Bag
              </h2>
              <p className="mt-1 text-[11px] font-medium text-[var(--sf-text-muted)]">
                Preview Mode · Non-transactional
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={closeDrawer}
            aria-label="Close shopping bag drawer"
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-[var(--sf-radius-sm)] text-[var(--sf-text-secondary)] hover:bg-[var(--sf-bg-subtle)] hover:text-[var(--sf-text-primary)] cursor-pointer"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* Preview Mode Notice */}
        <div className="border-b border-[var(--sf-border-hairline)] bg-[var(--sf-status-pending-bg)] px-6 py-3.5 text-xs leading-relaxed text-[var(--sf-status-pending)]">
          <div className="flex items-start gap-2.5">
            <Lock className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <p>
              <strong>Preview Mode Active:</strong> Live ordering, payments, and additions from unverified items are locked by server policy.
            </p>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-6">
          {summary.items.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center text-center py-8">
              <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-[var(--sf-radius-md)] border border-[var(--sf-border-hairline)] bg-[var(--sf-bg-surface)] text-[var(--sf-accent-primary)]">
                <ShoppingBag className="h-5 w-5" aria-hidden="true" />
              </div>
              <h3 className="text-lg font-semibold text-[var(--sf-text-primary)]">
                Your Bag is Locked for Preview
              </h3>
              <p className="mt-2 max-w-xs text-sm leading-relaxed text-[var(--sf-text-secondary)]">
                Only compliance-approved products can be purchased once commercial trading opens. You can load a non-transactional layout sample below to inspect the bag interface.
              </p>
              <div className="mt-6 flex flex-col gap-3 w-full max-w-xs">
                <Button variant="outline" onClick={loadPreviewLayoutSample}>
                  Load Layout Sample
                </Button>
                <Link
                  to="/collections"
                  onClick={closeDrawer}
                  className="inline-flex min-h-[44px] items-center justify-center text-sm font-medium text-[var(--sf-accent-primary)] hover:underline underline-offset-4"
                >
                  Explore Collections
                </Link>
              </div>
            </div>
          ) : (
            <div className="space-y-5">
              <div className="flex items-center justify-between border-b border-[var(--sf-border-hairline)] pb-3 text-xs text-[var(--sf-text-muted)]">
                <span>Layout Sample Row (Not Purchasable)</span>
                <button
                  type="button"
                  onClick={clearPreviewBasket}
                  className="font-medium text-[var(--sf-text-secondary)] hover:text-[var(--sf-text-primary)] underline underline-offset-4 cursor-pointer"
                >
                  Clear sample
                </button>
              </div>

              <ul className="divide-y divide-[var(--sf-border-hairline)] rounded-[var(--sf-radius-lg)] border border-[var(--sf-border-hairline)] bg-[var(--sf-bg-surface)] px-4">
                {summary.items.map((item) => (
                  <li key={item.variantId} className="py-4 flex gap-4">
                    <MediaFrame
                      src={item.imageUrl}
                      alt={item.imageAlt}
                      aspectClassName="aspect-square"
                      className="h-20 w-20 shrink-0 rounded-[var(--sf-radius-md)] border border-[var(--sf-border-hairline)]"
                    />
                    <div className="flex flex-1 flex-col justify-between min-w-0">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-[var(--sf-text-primary)]">
                            {item.productName}
                          </p>
                          <p className="mt-0.5 text-xs text-[var(--sf-text-muted)]">
                            {item.variantTitle}
                          </p>
                          <p className="mt-0.5 font-mono text-[11px] text-[var(--sf-text-muted)]">
                            {item.sku}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => removePreviewItem(item.variantId)}
                          aria-label={`Remove ${item.productName} sample`}
                          className="p-1.5 text-[var(--sf-text-muted)] hover:text-[var(--sf-status-blocked)] cursor-pointer"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>

                      <div className="mt-3 flex items-center justify-between">
                        <div className="inline-flex items-center rounded-[var(--sf-radius-sm)] border border-[var(--sf-border-hairline)] bg-[var(--sf-bg-canvas)]">
                          <button
                            type="button"
                            onClick={() => updatePreviewQuantity(item.variantId, -1)}
                            aria-label="Decrease sample quantity"
                            className="flex h-8 w-8 items-center justify-center text-[var(--sf-text-secondary)] hover:bg-[var(--sf-bg-subtle)] cursor-pointer"
                          >
                            <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                          <span className="w-8 text-center text-xs font-medium tabular-nums text-[var(--sf-text-primary)]">
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() => updatePreviewQuantity(item.variantId, 1)}
                            aria-label="Increase sample quantity"
                            className="flex h-8 w-8 items-center justify-center text-[var(--sf-text-secondary)] hover:bg-[var(--sf-bg-subtle)] cursor-pointer"
                          >
                            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </div>

                        <span className="text-sm font-semibold tabular-nums text-[var(--sf-text-primary)]">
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
        <div className="border-t border-[var(--sf-border-hairline)] bg-[var(--sf-bg-surface)] px-6 py-5 space-y-4">
          <div className="flex items-center justify-between text-sm">
            <span className="text-[var(--sf-text-secondary)]">Provisional Subtotal (GBP)</span>
            <span className="text-base font-semibold tabular-nums text-[var(--sf-text-primary)]">
              {formatGBP(summary.subtotal)}
            </span>
          </div>

          <p className="text-xs leading-relaxed text-[var(--sf-text-muted)]">
            Delivery options and VAT figures remain omitted until commercial launch settings are configured.
          </p>

          <Button
            variant="secondary"
            className="w-full"
            onClick={verifyServerCheckoutGuard}
            disabled={isCheckingGuard}
          >
            <Lock className="h-4 w-4" aria-hidden="true" />
            {isCheckingGuard ? 'Verifying Server Guard...' : 'Verify Server Checkout Lock'}
          </Button>

          {lastGuardResult ? (
            <div
              role="status"
              className="rounded-[var(--sf-radius-md)] border border-[var(--sf-status-blocked)]/25 bg-[var(--sf-status-blocked-bg)] p-3.5 text-xs leading-relaxed text-[var(--sf-status-blocked)]"
            >
              <p className="font-semibold">
                Checkout Locked ({lastGuardResult.reasons.join(', ')})
              </p>
              <p className="mt-1">{lastGuardResult.humanReadableReason}</p>
            </div>
          ) : null}
        </div>
      </aside>
    </div>
  );
}
