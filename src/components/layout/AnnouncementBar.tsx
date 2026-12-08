import { useState } from 'react';
import { ArrowRight, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { ANNOUNCEMENT_CONFIG } from '../../config/navigation.ts';
import { useStoreConfig } from '../../hooks/useStoreConfig.tsx';

export function AnnouncementBar() {
  const [dismissed, setDismissed] = useState(false);
  const { previewMode } = useStoreConfig();

  if (dismissed || !previewMode) {
    return null;
  }

  return (
    <div
      role="region"
      aria-label="Storefront notice"
      className="bg-[var(--sf-bg-dark)] text-[var(--sf-text-inverse)] border-b border-white/10"
    >
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-2 sm:px-6 lg:px-8">
        <div className="hidden sm:block w-7 shrink-0" aria-hidden="true" />

        <p className="flex flex-wrap items-center justify-center gap-x-2 gap-y-0.5 text-xs leading-snug text-[var(--sf-text-inverse-muted)] text-center">
          <span>{ANNOUNCEMENT_CONFIG.message}</span>
          <Link
            to={ANNOUNCEMENT_CONFIG.ctaTo}
            className="inline-flex items-center gap-1 font-medium text-[var(--sf-text-inverse)] underline underline-offset-4 decoration-white/40 hover:decoration-white whitespace-nowrap"
          >
            <span>{ANNOUNCEMENT_CONFIG.ctaLabel}</span>
            <ArrowRight className="h-3 w-3" aria-hidden="true" />
          </Link>
        </p>

        <button
          type="button"
          onClick={() => setDismissed(true)}
          aria-label="Dismiss storefront preview announcement"
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[var(--sf-radius-sm)] text-white/75 transition-colors hover:bg-white/10 hover:text-white cursor-pointer"
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
