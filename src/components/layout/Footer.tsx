import { Mail, ShieldCheck } from 'lucide-react';
import { Link } from 'react-router-dom';
import { FOOTER_LINK_GROUPS } from '../../config/navigation.ts';
import { STORE_CONFIG } from '../../config/store.ts';
import { Container } from '../ui/Container.tsx';
import { WhatsAppIcon } from '../ui/WhatsAppIcon.tsx';

export function Footer() {
  return (
    <footer className="border-t border-white/12 bg-[#070707] text-white/75">
      <Container className="py-14 lg:py-16">
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
          {/* Brand Column */}
          <div className="lg:col-span-4 space-y-4">
            <Link to="/" className="inline-flex items-center gap-3">
              <img
                src="/images/brand/logo.webp"
                alt={STORE_CONFIG.name}
                width={165}
                height={44}
                className="h-11 w-auto object-contain"
              />
            </Link>

            <p className="font-anton text-lg uppercase tracking-wider text-[#ffd875]">
              TASTE THE DIFFERENCE
            </p>

            <p className="max-w-sm text-sm leading-relaxed text-white/65">
              Premium mushroom chocolate bars, gummies, Silly Tabs, and heavyweight apparel — crafted with transparent ingredients and published lab reports.
            </p>

            <div className="pt-1 space-y-2 text-sm">
              <div className="flex flex-wrap items-center gap-4">
                <a
                  href={`mailto:${STORE_CONFIG.email}`}
                  className="inline-flex items-center gap-2 font-medium text-[#ffd875] hover:underline underline-offset-4"
                >
                  <Mail className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{STORE_CONFIG.email}</span>
                </a>
                <a
                  href={STORE_CONFIG.whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Chat with Silly Farms UK on WhatsApp"
                  className="inline-flex items-center gap-1.5 font-medium text-[#25D366] hover:underline underline-offset-4"
                >
                  <WhatsAppIcon className="h-4 w-4 shrink-0" />
                  <span>WhatsApp</span>
                </a>
              </div>
              <p className="text-xs text-white/45">
                {STORE_CONFIG.baseUrl} · United Kingdom (GBP £)
              </p>
            </div>
          </div>

          {/* 3 Link Groups: Shop / Help / Policies */}
          <div className="grid grid-cols-2 gap-8 sm:grid-cols-3 lg:col-span-5">
            {FOOTER_LINK_GROUPS.map((group) => (
              <div key={group.heading} className="space-y-3.5">
                <h2 className="font-sans text-xs font-semibold uppercase tracking-wider text-white">
                  {group.heading}
                </h2>
                <ul className="space-y-2.5 text-sm">
                  {group.links.map((link) => (
                    <li key={link.to}>
                      <Link
                        to={link.to}
                        className="text-white/70 hover:text-[#ffd875] hover:underline underline-offset-4 transition-colors"
                      >
                        {link.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>

          {/* Right: Lab / Mushroom Emblem & Disclaimer */}
          <div className="lg:col-span-3">
            <div className="rounded-xl border border-white/12 bg-[#111111] p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-white">
                  <ShieldCheck className="h-4 w-4 text-[#ffd875] shrink-0" aria-hidden="true" />
                  <span>Adults 18+ · UK</span>
                </div>
                <img
                  src="/images/brand/mushroom-mark.webp"
                  alt=""
                  aria-hidden="true"
                  width={28}
                  height={28}
                  className="h-7 w-7 object-contain opacity-90"
                />
              </div>
              <p className="text-xs leading-relaxed text-white/60">
                Free UK delivery on eligible orders of £300+. Read all product labels and Certificates of Analysis prior to use.
              </p>
              <Link
                to="/pages/coas"
                className="inline-block text-xs font-semibold text-[#ffd875] hover:underline underline-offset-4"
              >
                Inspect Lab Reports (COAs) →
              </Link>
            </div>
          </div>
        </div>

        <div className="mt-10 border-t border-white/10 pt-6 space-y-3 text-xs text-white/45">
          <p className="leading-relaxed">
            These products are intended for adults aged 18+ in the United Kingdom and are not intended to diagnose, treat, cure, or prevent any disease. Do not operate a vehicle or heavy machinery while using ingestible mushroom products.
          </p>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <p>Copyright © {new Date().getFullYear()} {STORE_CONFIG.name}. All rights reserved.</p>
            <p className="tabular-nums">
              {STORE_CONFIG.domain} · {STORE_CONFIG.currency} ({STORE_CONFIG.currencySymbol})
            </p>
          </div>
        </div>
      </Container>
    </footer>
  );
}
