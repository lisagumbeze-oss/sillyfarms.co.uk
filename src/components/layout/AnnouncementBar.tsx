import { useState } from 'react';
import { ArrowRight, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { ANNOUNCEMENT_CONFIG } from '../../config/navigation.ts';
import { DEFAULT_SEASONAL_PROMO, isSeasonalPromoActive } from '../../config/seasonalPromo.ts';

export function AnnouncementBar() {
  const [dismissed, setDismissed] = useState(false);

  if (dismissed) {
    return null;
  }

  const promoActive = isSeasonalPromoActive(DEFAULT_SEASONAL_PROMO);
  const message = promoActive
    ? DEFAULT_SEASONAL_PROMO.announcementText
    : ANNOUNCEMENT_CONFIG.message;
  const ctaLabel = promoActive ? DEFAULT_SEASONAL_PROMO.ctaLabel : ANNOUNCEMENT_CONFIG.ctaLabel;
  const ctaTo = promoActive ? DEFAULT_SEASONAL_PROMO.slug : ANNOUNCEMENT_CONFIG.ctaTo;

  return (
    <div
      role="region"
      aria-label="Storefront promotions"
      className="bg-[#111111] text-white border-b border-white/10"
    >
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-2 sm:px-6 lg:px-8">
        <div className="hidden sm:block w-7 shrink-0" aria-hidden="true" />

        <p className="flex flex-wrap items-center justify-center gap-x-2.5 gap-y-0.5 text-xs leading-snug text-white/85 text-center">
          <span>{message}</span>
          <Link
            to={ctaTo}
            className="inline-flex items-center gap-1 font-semibold text-[#ffd875] underline underline-offset-4 decoration-[#ffd875]/50 hover:decoration-[#ffd875] whitespace-nowrap"
          >
            <span>{ctaLabel}</span>
            <ArrowRight className="h-3 w-3" aria-hidden="true" />
          </Link>
        </p>

        <button
          type="button"
          onClick={() => setDismissed(true)}
          aria-label="Dismiss announcement"
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[var(--sf-radius-sm)] text-white/70 transition-colors hover:bg-white/10 hover:text-white cursor-pointer"
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
