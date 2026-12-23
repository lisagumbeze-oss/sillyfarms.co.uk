import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { ArrowRight, Search, X } from 'lucide-react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { MORE_MENU_GROUPS, PRIMARY_NAV_LINKS } from '../../config/navigation.ts';
import { STORE_CONFIG } from '../../config/store.ts';
import { WhatsAppIcon } from '../ui/WhatsAppIcon.tsx';

interface MobileNavigationProps {
  isOpen: boolean;
  onClose: () => void;
}

export function MobileNavigation({ isOpen, onClose }: MobileNavigationProps) {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (!isOpen) return;

    document.body.style.overflow = 'hidden';

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = '';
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
        className="sf-backdrop-fade fixed inset-0 bg-black/80"
        onClick={onClose}
        aria-hidden="true"
      />

      <div className="sf-drawer-left fixed inset-y-0 left-0 flex w-full max-w-[330px] flex-col bg-[#0b0b0b] text-white shadow-2xl border-r border-white/12">
        <div className="flex items-center justify-between border-b border-white/12 px-5 py-4">
          <Link to="/" onClick={onClose} className="inline-flex items-center gap-2.5">
            <img
              src="/images/brand/logo.webp"
              alt={STORE_CONFIG.name}
              className="h-9 w-auto object-contain"
            />
          </Link>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close navigation menu"
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-[var(--sf-radius-sm)] text-white/75 hover:bg-white/10 hover:text-white cursor-pointer"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="border-b border-white/12 px-5 py-4">
          <form onSubmit={handleMobileSearch} role="search" className="relative">
            <label htmlFor="mobile-drawer-search" className="sr-only">
              Search Silly Farms UK
            </label>
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-white/45"
              aria-hidden="true"
            />
            <input
              id="mobile-drawer-search"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="What are you looking for?"
              className="min-h-[44px] w-full rounded-full border border-white/20 bg-black pl-9 pr-3 text-sm text-white placeholder:text-white/45 focus:border-[#ffd875] focus:outline-none"
            />
          </form>
        </div>

        <nav aria-label="Mobile primary navigation" className="flex-1 overflow-y-auto px-4 py-5 space-y-5">
          <div className="space-y-1">
            {PRIMARY_NAV_LINKS.map((item) => {
              const isActive = pathname === item.to || pathname.startsWith(`${item.to}/`);
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  onClick={onClose}
                  aria-current={isActive ? 'page' : undefined}
                  className={[
                    'flex min-h-[44px] items-center justify-between rounded-lg px-4 text-base font-medium transition-colors',
                    isActive
                      ? 'bg-[#ffd875]/15 text-[#ffd875]'
                      : 'text-white hover:bg-white/10',
                  ].join(' ')}
                >
                  <span>{item.label}</span>
                  <ArrowRight className="h-4 w-4 opacity-50" aria-hidden="true" />
                </Link>
              );
            })}
          </div>

          <div className="border-t border-white/10 pt-4 space-y-2 px-2">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-white/45">
              Clothing Capsule
            </p>
            {MORE_MENU_GROUPS.clothing.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                onClick={onClose}
                className="block py-1.5 text-sm text-white/80 hover:text-[#ffd875]"
              >
                {item.label}
              </Link>
            ))}
          </div>

          <div className="border-t border-white/10 pt-4 space-y-2 px-2">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-white/45">
              Help &amp; Policies
            </p>
            <Link to="/products/dubai-chocolate" onClick={onClose} className="block py-1.5 text-sm text-white/80 hover:text-[#ffd875]">
              Dubai Chocolate
            </Link>
            <Link to="/about" onClick={onClose} className="block py-1.5 text-sm text-white/80 hover:text-[#ffd875]">
              Our Story
            </Link>
            <Link to="/pages/contact" onClick={onClose} className="block py-1.5 text-sm text-white/80 hover:text-[#ffd875]">
              Contact Us
            </Link>
          </div>
        </nav>

        <div className="border-t border-white/12 bg-black px-5 py-4 text-xs text-white/60 space-y-2">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="font-semibold text-white">United Kingdom · GBP (£)</p>
              <p>https://{STORE_CONFIG.domain}</p>
              <p>{STORE_CONFIG.email}</p>
            </div>
            <a
              href={STORE_CONFIG.whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Chat with us on WhatsApp"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/5 text-[#25D366] hover:bg-white/15"
            >
              <WhatsAppIcon className="h-4 w-4" />
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
