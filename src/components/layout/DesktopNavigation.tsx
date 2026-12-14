import { useEffect, useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { MORE_MENU_GROUPS, PRIMARY_NAV_LINKS } from '../../config/navigation.ts';

function isNavItemActive(targetTo: string, pathname: string): boolean {
  if (targetTo === '/collections/all') {
    return pathname === '/collections' || pathname === '/collections/all';
  }
  return pathname === targetTo || pathname.startsWith(`${targetTo}/`);
}

export function DesktopNavigation() {
  const { pathname } = useLocation();
  const [moreOpen, setMoreOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setMoreOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!moreOpen) return;
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setMoreOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMoreOpen(false);
    };
    window.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [moreOpen]);

  return (
    <nav
      aria-label="Main navigation"
      className="hidden md:flex items-center justify-center gap-6 lg:gap-7"
    >
      {PRIMARY_NAV_LINKS.map((item) => {
        const active = isNavItemActive(item.to, pathname);
        return (
          <Link
            key={item.to}
            to={item.to}
            aria-current={active ? 'page' : undefined}
            className={[
              'relative py-1.5 text-sm font-medium whitespace-nowrap shrink-0 transition-colors duration-150',
              active
                ? 'text-[var(--sf-accent-primary)]'
                : 'text-white/80 hover:text-white',
            ].join(' ')}
          >
            <span>{item.label}</span>
            <span
              aria-hidden="true"
              className={[
                'absolute inset-x-0 -bottom-0.5 h-[2px] rounded-full transition-opacity duration-150',
                active ? 'bg-[var(--sf-accent-primary)] opacity-100' : 'opacity-0',
              ].join(' ')}
            />
          </Link>
        );
      })}

      {/* More Dropdown */}
      <div className="relative" ref={dropdownRef}>
        <button
          type="button"
          onClick={() => setMoreOpen((prev) => !prev)}
          aria-expanded={moreOpen}
          className="inline-flex items-center gap-1 py-1.5 text-sm font-medium text-white/80 hover:text-white transition-colors cursor-pointer"
        >
          <span>More</span>
          <ChevronDown
            className={`h-3.5 w-3.5 transition-transform duration-150 ${moreOpen ? 'rotate-180' : ''}`}
            aria-hidden="true"
          />
        </button>

        {moreOpen ? (
          <div className="absolute left-1/2 top-full mt-3 w-[480px] -translate-x-1/2 rounded-xl border border-white/15 bg-[#121212] p-5 shadow-2xl z-50">
            <div className="grid grid-cols-3 gap-5">
              <div>
                <p className="mb-2.5 text-[11px] font-semibold uppercase tracking-wider text-white/45">
                  Browse Products
                </p>
                <ul className="space-y-2 text-xs">
                  {MORE_MENU_GROUPS.browse.map((link) => (
                    <li key={link.to}>
                      <Link
                        to={link.to}
                        className="block text-white/85 hover:text-[#ffd875] transition-colors"
                      >
                        {link.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>

              <div>
                <p className="mb-2.5 text-[11px] font-semibold uppercase tracking-wider text-white/45">
                  Clothing
                </p>
                <ul className="space-y-2 text-xs">
                  {MORE_MENU_GROUPS.clothing.map((link) => (
                    <li key={link.to}>
                      <Link
                        to={link.to}
                        className="block text-white/85 hover:text-[#ffd875] transition-colors"
                      >
                        {link.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>

              <div>
                <p className="mb-2.5 text-[11px] font-semibold uppercase tracking-wider text-white/45">
                  Information
                </p>
                <ul className="space-y-2 text-xs">
                  {MORE_MENU_GROUPS.info.map((link) => (
                    <li key={link.to}>
                      <Link
                        to={link.to}
                        className="block text-white/85 hover:text-[#ffd875] transition-colors"
                      >
                        {link.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        ) : null}
      </div>
    </nav>
  );
}
