import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { Menu, Search, ShoppingBag, X } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { STORE_CONFIG } from '../../config/store.ts';
import { useCart } from '../../features/cart/CartContext.tsx';
import { DesktopNavigation } from './DesktopNavigation.tsx';
import { MobileNavigation } from './MobileNavigation.tsx';
import { WhatsAppIcon } from '../ui/WhatsAppIcon.tsx';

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
      <header className="sticky top-0 z-40 border-b border-white/12 bg-black">
        <div className="mx-auto grid h-16 max-w-7xl grid-cols-[1fr_auto] md:grid-cols-[auto_1fr_auto] items-center gap-4 px-4 sm:px-6 lg:px-8">
          {/* Left: Mobile Menu + Silly Farms Logo */}
          <div className="flex items-center gap-3 justify-self-start min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-[var(--sf-radius-sm)] text-white hover:bg-white/10 md:hidden cursor-pointer"
            >
              <Menu className="h-5 w-5" aria-hidden="true" />
            </button>

            <Link
              to="/"
              className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0"
              aria-label={STORE_CONFIG.name}
            >
              <img
                src="/images/brand/logo.webp"
                alt={STORE_CONFIG.name}
                width={150}
                height={40}
                className="h-10 w-auto object-contain"
              />
            </Link>
          </div>

          {/* Center: Desktop Primary Navigation */}
          <DesktopNavigation />

          {/* Right: Search, WhatsApp & Cart Drawer */}
          <div className="flex items-center justify-self-end gap-2.5 shrink-0">
            <a
              href={STORE_CONFIG.whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Chat with us on WhatsApp"
              title="WhatsApp"
              className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-full border border-white/15 bg-white/5 text-[#25D366] hover:bg-white/15 transition-colors"
            >
              <WhatsAppIcon className="h-4 w-4" />
            </a>

            <button
              type="button"
              onClick={() => setSearchOpen((prev) => !prev)}
              aria-expanded={searchOpen}
              aria-controls="header-search-bar"
              aria-label={searchOpen ? 'Close search bar' : 'Search storefront'}
              className="flex min-h-[40px] min-w-[40px] items-center justify-center gap-2 rounded-full border border-white/15 bg-white/5 px-3 text-xs font-medium text-white/85 hover:bg-white/15 hover:text-white transition-colors cursor-pointer"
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
              aria-label={`Open shopping bag (${summary.totalQuantity} items)`}
              className="sf-btn-press inline-flex min-h-[40px] items-center gap-2 rounded-full border border-[#ffd875]/40 bg-[#ffd875] px-3.5 py-2 text-xs font-semibold text-black hover:bg-[#ffe59c] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ShoppingBag className="h-4 w-4" aria-hidden="true" />
              <span className="hidden sm:inline">Bag</span>
              <span
                key={summary.totalQuantity}
                className="sf-badge-bump inline-block font-mono tabular-nums"
              >
                ({summary.totalQuantity})
              </span>
            </button>
          </div>
        </div>

        {/* Expandable Header Search Bar */}
        {searchOpen ? (
          <div
            id="header-search-bar"
            className="sf-dropdown-panel border-t border-white/12 bg-[#0d0d0d]"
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
                    className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-white/45"
                    aria-hidden="true"
                  />
                  <input
                    ref={searchInputRef}
                    id="header-quick-search"
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="What are you looking for? (e.g. Dubai Chocolate, Skittleburst, Sunburst...)"
                    className="min-h-[42px] w-full rounded-full border border-white/20 bg-black pl-10 pr-4 text-sm text-white placeholder:text-white/45 focus:border-[#ffd875] focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  className="inline-flex min-h-[42px] items-center justify-center rounded-full bg-[#ffd875] px-5 text-xs font-semibold text-black hover:bg-[#ffe59c] transition-colors cursor-pointer"
                >
                  Search
                </button>
                <button
                  type="button"
                  onClick={() => setSearchOpen(false)}
                  aria-label="Close search bar"
                  className="hidden sm:inline-flex min-h-[42px] items-center justify-center rounded-full border border-white/20 px-4 text-xs font-medium text-white/80 hover:bg-white/10 cursor-pointer"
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
