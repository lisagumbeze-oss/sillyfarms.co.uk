import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { Menu, Search, ShoppingBag, X } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { STORE_CONFIG } from '../../config/store.ts';
import { useCart } from '../../features/cart/CartContext.tsx';
import { DesktopNavigation } from './DesktopNavigation.tsx';
import { MobileNavigation } from './MobileNavigation.tsx';

export function Header() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const navigate = useNavigate();
  const { openDrawer, summary } = useCart();

  useEffect(() => {
    if (searchOpen) {
      searchInputRef.current?.focus();
    }
  }, [searchOpen]);

  useEffect(() => {
    if (!searchOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setSearchOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [searchOpen]);

  const handleHeaderSearchSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = searchQuery.trim();
    setSearchOpen(false);
    navigate(trimmed ? `/search?q=${encodeURIComponent(trimmed)}` : '/search');
  };

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-[var(--sf-border-hairline)] bg-[var(--sf-bg-canvas)]/95 backdrop-blur-sm">
        <div className="mx-auto grid h-16 max-w-7xl grid-cols-[1fr_auto] md:grid-cols-[1fr_auto_1fr] items-center gap-4 px-4 sm:px-6 lg:px-8">
          {/* Left: Mobile Menu + Brand Mark */}
          <div className="flex items-center gap-2.5 justify-self-start min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-[var(--sf-radius-sm)] text-[var(--sf-text-primary)] hover:bg-[var(--sf-bg-subtle)] md:hidden cursor-pointer"
            >
              <Menu className="h-5 w-5" aria-hidden="true" />
            </button>

            <Link
              to="/"
              className="inline-flex items-center gap-2.5 font-[var(--font-display)] text-lg sm:text-xl font-semibold tracking-tight text-[var(--sf-text-primary)] whitespace-nowrap shrink-0"
            >
              <img
                src="/icons/silly-farms-mark.svg"
                alt=""
                aria-hidden="true"
                className="h-7 w-7 rounded-[var(--sf-radius-sm)] shrink-0"
              />
              <span>{STORE_CONFIG.name}</span>
            </Link>
          </div>

          {/* Center: Desktop Primary Navigation */}
          <DesktopNavigation />

          {/* Right: Search & Preview-Locked Shopping Bag */}
          <div className="flex items-center justify-self-end gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setSearchOpen((prev) => !prev)}
              aria-expanded={searchOpen}
              aria-controls="header-search-bar"
              aria-label={searchOpen ? 'Close search bar' : 'Search storefront'}
              className="flex min-h-[40px] min-w-[40px] items-center justify-center gap-2 rounded-[var(--sf-radius-md)] border border-transparent px-2.5 text-xs font-medium text-[var(--sf-text-secondary)] hover:bg-[var(--sf-bg-subtle)] hover:text-[var(--sf-text-primary)] transition-colors cursor-pointer"
            >
              {searchOpen ? (
                <X className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Search className="h-4 w-4" aria-hidden="true" />
              )}
              <span className="hidden lg:inline">Search</span>
            </button>

            <button
              type="button"
              onClick={openDrawer}
              aria-label={`Open preview bag (${summary.totalQuantity} items)`}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-[var(--sf-radius-md)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-surface)] px-3 sm:px-3.5 py-2 text-xs font-medium text-[var(--sf-text-primary)] hover:border-[var(--sf-text-primary)] hover:bg-[var(--sf-bg-subtle)] whitespace-nowrap shrink-0 cursor-pointer transition-colors"
            >
              <ShoppingBag
                className="h-4 w-4 text-[var(--sf-accent-primary)]"
                aria-hidden="true"
              />
              <span className="hidden sm:inline">Preview Bag</span>
              <span className="font-mono tabular-nums text-[var(--sf-text-muted)]">
                ({summary.totalQuantity})
              </span>
            </button>
          </div>
        </div>

        {/* Expandable Header Search Bar */}
        {searchOpen ? (
          <div
            id="header-search-bar"
            className="border-t border-[var(--sf-border-hairline)] bg-[var(--sf-bg-surface)]"
          >
            <div className="mx-auto max-w-7xl px-4 py-3 sm:px-6 lg:px-8">
              <form
                onSubmit={handleHeaderSearchSubmit}
                role="search"
                className="flex items-center gap-3"
              >
                <label htmlFor="header-quick-search" className="sr-only">
                  Search Silly Farms UK catalogue
                </label>
                <div className="relative flex-1">
                  <Search
                    className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--sf-text-muted)]"
                    aria-hidden="true"
                  />
                  <input
                    ref={searchInputRef}
                    id="header-quick-search"
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search verified releases, categories, or SKUs..."
                    className="min-h-[42px] w-full rounded-[var(--sf-radius-md)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-canvas)] pl-10 pr-4 text-sm text-[var(--sf-text-primary)] placeholder:text-[var(--sf-text-muted)] focus:border-[var(--sf-accent-primary)] focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  className="inline-flex min-h-[42px] items-center justify-center rounded-[var(--sf-radius-md)] bg-[var(--sf-accent-primary)] px-4 text-xs font-medium text-[var(--sf-text-inverse)] hover:bg-[var(--sf-accent-primary-hover)] transition-colors cursor-pointer"
                >
                  Search
                </button>
                <button
                  type="button"
                  onClick={() => setSearchOpen(false)}
                  aria-label="Close search bar"
                  className="hidden sm:inline-flex min-h-[42px] items-center justify-center rounded-[var(--sf-radius-md)] border border-[var(--sf-border-hairline)] px-3 text-xs font-medium text-[var(--sf-text-secondary)] hover:bg-[var(--sf-bg-subtle)] cursor-pointer"
                >
                  Cancel
                </button>
              </form>
            </div>
          </div>
        ) : null}
      </header>

      <MobileNavigation
        isOpen={mobileMenuOpen}
        onClose={() => setMobileMenuOpen(false)}
      />
    </>
  );
}
