import { Mail, ShieldCheck } from 'lucide-react';
import { Link } from 'react-router-dom';
import { FOOTER_LINK_GROUPS } from '../../config/navigation.ts';
import { STORE_CONFIG } from '../../config/store.ts';
import { Container } from '../ui/Container.tsx';

export function Footer() {
  const { footer } = STORE_CONFIG.editorialContent;

  return (
    <footer className="border-t border-[var(--sf-border-hairline)] bg-[var(--sf-bg-subtle)] text-[var(--sf-text-secondary)]">
      <Container className="py-14 lg:py-16">
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
          {/* Brand Introduction Column */}
          <div className="lg:col-span-4 space-y-4">
            <Link
              to="/"
              className="inline-flex items-center gap-2.5 font-[var(--font-display)] text-xl font-semibold text-[var(--sf-text-primary)]"
            >
              <img
                src="/icons/silly-farms-mark.svg"
                alt=""
                aria-hidden="true"
                className="h-7 w-7 rounded-[var(--sf-radius-sm)]"
              />
              <span>{STORE_CONFIG.name}</span>
            </Link>

            <p className="max-w-sm text-sm leading-relaxed text-[var(--sf-text-secondary)]">
              {footer.blurb}
            </p>

            <div className="pt-1 space-y-2 text-sm">
              <a
                href={`mailto:${STORE_CONFIG.email}`}
                className="inline-flex items-center gap-2 font-medium text-[var(--sf-accent-primary)] hover:underline underline-offset-4"
              >
                <Mail className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{STORE_CONFIG.email}</span>
              </a>
              <p className="text-xs text-[var(--sf-text-muted)]">
                www.{STORE_CONFIG.domain} · United Kingdom
              </p>
            </div>
          </div>

          {/* Navigation Groups */}
          <div className="grid grid-cols-2 gap-8 sm:grid-cols-3 lg:col-span-5">
            {FOOTER_LINK_GROUPS.map((group) => (
              <div key={group.heading} className="space-y-3.5">
                <h2 className="font-sans text-xs font-semibold uppercase tracking-wider text-[var(--sf-text-primary)]">
                  {group.heading}
                </h2>
                <ul className="space-y-2.5 text-sm">
                  {group.links.map((link) => (
                    <li key={link.to}>
                      <Link
                        to={link.to}
                        className="text-[var(--sf-text-secondary)] hover:text-[var(--sf-text-primary)] hover:underline underline-offset-4 transition-colors"
                      >
                        {link.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>

          {/* UK Storefront Status Disclosure */}
          <div className="lg:col-span-3">
            <div className="rounded-[var(--sf-radius-lg)] border border-[var(--sf-border-hairline)] bg-[var(--sf-bg-surface)] p-5 space-y-3">
              <div className="flex items-center gap-2 text-xs font-semibold text-[var(--sf-text-primary)]">
                <ShieldCheck
                  className="h-4 w-4 text-[var(--sf-accent-primary)] shrink-0"
                  aria-hidden="true"
                />
                <span>UK Preview Status</span>
              </div>
              <p className="text-xs leading-relaxed text-[var(--sf-text-secondary)]">
                {footer.ukNote}
              </p>
              <Link
                to="/contact"
                className="inline-block text-xs font-semibold text-[var(--sf-accent-primary)] hover:underline underline-offset-4"
              >
                Send an enquiry →
              </Link>
            </div>
          </div>
        </div>

        <div className="mt-12 flex flex-col gap-3 border-t border-[var(--sf-border-hairline)] pt-6 text-xs text-[var(--sf-text-muted)] sm:flex-row sm:items-center sm:justify-between">
          <p>© {new Date().getFullYear()} {STORE_CONFIG.name}. All rights reserved.</p>
          <p className="tabular-nums">
            Currency: {STORE_CONFIG.currency} ({STORE_CONFIG.currencySymbol}) · Region: United Kingdom ({STORE_CONFIG.locale})
          </p>
        </div>
      </Container>
    </footer>
  );
}
