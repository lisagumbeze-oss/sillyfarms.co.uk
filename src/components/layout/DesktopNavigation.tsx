import { Link, useLocation } from 'react-router-dom';
import { PRIMARY_NAV_LINKS } from '../../config/navigation.ts';

function isNavItemActive(
  targetTo: string,
  pathname: string,
  hash: string
): boolean {
  if (targetTo.includes('#')) {
    const [targetPath, targetHash] = targetTo.split('#');
    return pathname === targetPath && hash === `#${targetHash}`;
  }
  if (targetTo === '/about') {
    return pathname === '/about' && hash !== '#compliance';
  }
  if (targetTo === '/collections') {
    return pathname === '/collections' || pathname.startsWith('/collections/');
  }
  return pathname === targetTo;
}

export function DesktopNavigation() {
  const { pathname, hash } = useLocation();

  return (
    <nav
      aria-label="Main navigation"
      className="hidden md:flex items-center justify-center gap-7 lg:gap-8"
    >
      {PRIMARY_NAV_LINKS.map((item) => {
        const active = isNavItemActive(item.to, pathname, hash);
        return (
          <Link
            key={item.to}
            to={item.to}
            aria-current={active ? 'page' : undefined}
            className={[
              'relative py-1.5 text-sm font-medium whitespace-nowrap shrink-0 transition-colors duration-150',
              active
                ? 'text-[var(--sf-text-primary)]'
                : 'text-[var(--sf-text-secondary)] hover:text-[var(--sf-text-primary)]',
            ].join(' ')}
          >
            <span>{item.label}</span>
            <span
              aria-hidden="true"
              className={[
                'absolute inset-x-0 -bottom-0.5 h-[2px] rounded-full transition-opacity duration-150',
                active
                  ? 'bg-[var(--sf-accent-primary)] opacity-100'
                  : 'bg-[var(--sf-border-strong)] opacity-0',
              ].join(' ')}
            />
          </Link>
        );
      })}
    </nav>
  );
}
