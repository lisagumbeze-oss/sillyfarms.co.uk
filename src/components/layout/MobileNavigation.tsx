import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { ArrowRight, Search, X } from 'lucide-react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { PRIMARY_NAV_LINKS } from '../../config/navigation.ts';
import { STORE_CONFIG } from '../../config/store.ts';

interface MobileNavigationProps {
  isOpen: boolean;
  onClose: () => void;
}

export function MobileNavigation({ isOpen, onClose }: MobileNavigationProps) {
  const { pathname, hash } = useLocation();
  const navigate = useNavigate();
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (!isOpen) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleMobileSearch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = query.trim();
    onClose();
    navigate(trimmed ? `/search?q=${encodeURIComponent(trimmed)}` : '/search');
    setQuery('');
  };

  return (
    <div
      className="fixed inset-0 z-50 md:hidden"
      role="dialog"
      aria-modal="true"
      aria-label="Mobile navigation menu"
    >
      <div
        className="fixed inset-0 bg-[#16211b]/50 backdrop-blur-[1px] transition-opacity duration-200"
        onClick={onClose}
        aria-hidden="true"
      />

      <div className="fixed inset-y-0 left-0 flex w-full max-w-[320px] flex-col bg-[var(--sf-bg-canvas)] shadow-2xl border-r border-[var(--sf-border-hairline)]">
        <div className="flex items-center justify-between border-b border-[var(--sf-border-hairline)] px-5 py-4">
          <Link
            to="/"
            onClick={onClose}
            className="inline-flex items-center gap-2.5 font-[var(--font-display)] text-lg font-semibold text-[var(--sf-text-primary)]"
          >
            <img
              src="/icons/silly-farms-mark.svg"
              alt=""
              aria-hidden="true"
              className="h-6 w-6 rounded-[var(--sf-radius-sm)]"
            />
            <span>{STORE_CONFIG.name}</span>
          </Link>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close navigation menu"
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-[var(--sf-radius-sm)] text-[var(--sf-text-secondary)] hover:bg-[var(--sf-bg-subtle)] hover:text-[var(--sf-text-primary)] cursor-pointer"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="border-b border-[var(--sf-border-hairline)] px-5 py-4">
          <form onSubmit={handleMobileSearch} role="search" className="relative">
            <label htmlFor="mobile-drawer-search" className="sr-only">
              Search Silly Farms UK
            </label>
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--sf-text-muted)]"
              aria-hidden="true"
            />
            <input
              id="mobile-drawer-search"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search catalogue..."
              className="min-h-[44px] w-full rounded-[var(--sf-radius-md)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-surface)] pl-9 pr-3 text-sm text-[var(--sf-text-primary)] placeholder:text-[var(--sf-text-muted)] focus:border-[var(--sf-accent-primary)] focus:outline-none"
            />
          </form>
        </div>

        <nav aria-label="Mobile primary navigation" className="flex-1 overflow-y-auto px-4 py-5 space-y-1.5">
          {PRIMARY_NAV_LINKS.map((item) => {
            const isActive = item.to.includes('#')
              ? `${pathname}${hash}` === item.to
              : pathname === item.to ||
                (item.to === '/collections' && pathname.startsWith('/collections/'));

            return (
              <Link
                key={item.to}
                to={item.to}
                onClick={onClose}
                aria-current={isActive ? 'page' : undefined}
                className={[
                  'flex min-h-[46px] items-center justify-between rounded-[var(--sf-radius-md)] px-4 text-base font-medium transition-colors',
                  isActive
                    ? 'bg-[var(--sf-accent-sage-soft)] text-[var(--sf-accent-primary)]'
                    : 'text-[var(--sf-text-primary)] hover:bg-[var(--sf-bg-subtle)]',
                ].join(' ')}
              >
                <span>{item.label}</span>
                <ArrowRight className="h-4 w-4 opacity-50" aria-hidden="true" />
              </Link>
            );
          })}
        </nav>

        <div className="border-t border-[var(--sf-border-hairline)] bg-[var(--sf-bg-subtle)]/60 px-5 py-4 text-xs text-[var(--sf-text-muted)] space-y-1">
          <p className="font-medium text-[var(--sf-text-primary)]">
            United Kingdom · GBP (£)
          </p>
          <p>www.{STORE_CONFIG.domain}</p>
          <p>{STORE_CONFIG.email}</p>
        </div>
      </div>
    </div>
  );
}
