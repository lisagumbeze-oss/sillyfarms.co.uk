import { ArrowRight, CheckCircle2, Coins, Sparkles, Truck } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Container } from '../components/ui/Container.tsx';
import { PromoCountdown } from '../components/ui/PromoCountdown.tsx';
import { DEFAULT_SEASONAL_PROMO, isSeasonalPromoActive } from '../config/seasonalPromo.ts';
import { STORE_CONFIG } from '../config/store.ts';
import { ProductCard } from '../features/catalogue/ProductCard.tsx';
import { useDocumentMeta } from '../hooks/useDocumentMeta.ts';
import { commerceProvider } from '../services/commerce/index.ts';
import type { Product } from '../types/product.ts';

const DEALS_FAQS = [
  {
    q: 'What is the Winter & New Year offer at Silly Farms UK and how do I get it?',
    a: 'Spend £150+ to save £15, or spend £250+ to save £35 automatically at checkout between 23 December 2026 and 3 January 2027 (23:59 GMT). No coupon code is needed.',
  },
  {
    q: 'Does this offer stack with Mix & Match bundles or Wholesale tiers?',
    a: 'No. Checkout automatically applies the single highest saving for your basket (best-of rule), and you still get 5% off when paying with Crypto plus Free UK Delivery on £300+.',
  },
  {
    q: 'Which products are included?',
    a: 'All published Silly Farms UK chocolate bars, Dubai Chocolate, fruit gummies, Silly Tabs, and heavyweight apparel qualify toward the £150+ and £250+ spend thresholds.',
  },
] as const;

export function DealsPage() {
  const active = isSeasonalPromoActive(DEFAULT_SEASONAL_PROMO);
  const [featured, setFeatured] = useState<readonly Product[]>([]);

  useDocumentMeta({
    title: active
      ? 'Winter & New Year Deals: Save up to £35 | Silly Farms UK'
      : 'Seasonal Deals & Offers | Silly Farms UK',
    description: active
      ? 'Save £15 on £150+ or £35 on £250+ automatically across Silly Farms UK mushroom chocolate bars, gummies, Silly Tabs & apparel until 3 January 2027.'
      : 'Explore current Silly Farms UK bundles, wholesale tiers, and 5% crypto savings.',
    canonicalPath: '/deals',
    structuredData: {
      '@context': 'https://schema.org',
      '@graph': [
        {
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: 'Home', item: `${STORE_CONFIG.baseUrl}/` },
            {
              '@type': 'ListItem',
              position: 2,
              name: 'Deals',
              item: `${STORE_CONFIG.baseUrl}/deals`,
            },
          ],
        },
        ...(active
          ? [
              {
                '@type': 'FAQPage',
                mainEntity: DEALS_FAQS.map((f) => ({
                  '@type': 'Question',
                  name: f.q,
                  acceptedAnswer: { '@type': 'Answer', text: f.a },
                })),
              },
            ]
          : []),
      ],
    },
  });

  useEffect(() => {
    commerceProvider
      .listProducts({ page: 1, pageSize: 8 })
      .then((res) => setFeatured(res.items.slice(0, 4)))
      .catch(() => {});
  }, []);

  if (!active) {
    return (
      <div className="bg-black py-14 text-white">
        <Container className="max-w-4xl space-y-6">
          <h1 className="font-anton text-4xl uppercase tracking-wide text-white">
            Seasonal Offers Have Ended
          </h1>
          <p className="text-sm text-white/75">
            Our Winter &amp; New Year Spend &amp; Save event has ended. You can still save every day with Mix &amp; Match Bundles, Wholesale Tiers (10%–30% off 6+ units), and 5% instant Crypto savings.
          </p>
          <div className="flex flex-wrap gap-3">
            <Link
              to="/collections/all"
              className="sf-btn-press inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#ffd875] px-6 text-sm font-bold text-black"
            >
              <span>Shop All Products</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            <Link
              to="/wholesale"
              className="sf-btn-press inline-flex min-h-[44px] items-center gap-2 rounded-full border border-white/25 px-6 text-sm font-semibold text-white"
            >
              <span>Explore Wholesale (10%–30% Off)</span>
            </Link>
          </div>
        </Container>
      </div>
    );
  }

  return (
    <div className="bg-black py-10 lg:py-14 text-white">
      <Container className="space-y-12">
        {/* Hero */}
        <section className="rounded-3xl border border-[#ffd875]/35 bg-gradient-to-br from-[#1b1506] via-[#0b0b0b] to-[#121212] p-6 sm:p-10 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="inline-flex items-center gap-2 rounded-full border border-[#ffd875]/40 bg-[#ffd875]/10 px-3.5 py-1 text-[11px] font-bold tracking-wider text-[#ffd875] uppercase">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{DEFAULT_SEASONAL_PROMO.badgeText} · 23 Dec – 3 Jan</span>
            </span>
            <PromoCountdown endIso={DEFAULT_SEASONAL_PROMO.endIso} />
          </div>

          <h1 className="font-anton text-4xl uppercase leading-tight tracking-wide text-white sm:text-5xl">
            {DEFAULT_SEASONAL_PROMO.headline}
          </h1>

          <p className="max-w-2xl text-sm leading-relaxed text-white/80 sm:text-base">
            {DEFAULT_SEASONAL_PROMO.subheadline}
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <Link
              to="/collections/all"
              className="sf-btn-press inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#ffd875] px-6 text-sm font-bold text-black hover:bg-[#ffe59c]"
            >
              <span>{DEFAULT_SEASONAL_PROMO.ctaLabel}</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            <Link
              to="/wholesale"
              className="sf-btn-press inline-flex min-h-[44px] items-center gap-2 rounded-full border border-white/25 bg-black px-5 text-sm font-semibold text-white hover:bg-white/10"
            >
              <span>Bulk &amp; Wholesale Tiers</span>
            </Link>
          </div>
        </section>

        {/* Quick Answer Block */}
        <section className="rounded-2xl border border-white/12 bg-[#0d0d0d] p-6 space-y-2">
          <h2 className="text-sm font-bold uppercase tracking-wider text-[#ffd875]">
            Quick Answer
          </h2>
          <p className="text-sm leading-relaxed text-white/85">
            {DEALS_FAQS[0].a}
          </p>
        </section>

        {/* Offer Cards */}
        <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-2xl border border-[#ffd875]/45 bg-[#171306] p-5 space-y-1.5">
            <p className="font-mono text-xs font-bold text-[#ffd875]">TIER 1</p>
            <h3 className="font-anton text-2xl text-white">Spend £150+ · Save £15</h3>
            <p className="text-xs text-white/70">Applied automatically at checkout.</p>
          </div>
          <div className="rounded-2xl border border-[#ffd875] bg-[#1d1707] p-5 space-y-1.5">
            <p className="font-mono text-xs font-bold text-[#ffd875]">TIER 2 · BEST OFFER</p>
            <h3 className="font-anton text-2xl text-white">Spend £250+ · Save £35</h3>
            <p className="text-xs text-white/70">Applied automatically at checkout.</p>
          </div>
          <div className="rounded-2xl border border-white/12 bg-[#0e0e0e] p-5 space-y-1.5">
            <Coins className="h-5 w-5 text-[#ffd875]" aria-hidden="true" />
            <h3 className="font-anton text-2xl text-white">+5% Crypto Discount</h3>
            <p className="text-xs text-white/70">Pay with BTC, ETH, USDT, or USDC.</p>
          </div>
          <div className="rounded-2xl border border-white/12 bg-[#0e0e0e] p-5 space-y-1.5">
            <Truck className="h-5 w-5 text-[#ffd875]" aria-hidden="true" />
            <h3 className="font-anton text-2xl text-white">Free UK Delivery £300+</h3>
            <p className="text-xs text-white/70">Saves £9.99 UK Tracked Priority shipping.</p>
          </div>
        </section>

        {/* Featured Eligible Products */}
        {featured.length > 0 ? (
          <section className="space-y-6">
            <div className="flex items-end justify-between gap-4">
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#ffd875]">
                  Featured Winter Picks
                </p>
                <h2 className="mt-1 font-anton text-3xl uppercase text-white">
                  Eligible Across All Categories
                </h2>
              </div>
              <Link
                to="/collections/all"
                className="text-sm font-semibold text-[#ffd875] hover:underline"
              >
                Browse all →
              </Link>
            </div>
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {featured.map((product) => (
                <ProductCard key={product.id} product={product} />
              ))}
            </div>
          </section>
        ) : null}

        {/* Terms & FAQs */}
        <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="lg:col-span-5 rounded-2xl border border-white/12 bg-[#0d0d0d] p-6 space-y-3">
            <h2 className="font-anton text-2xl uppercase text-white">Offer Terms</h2>
            <ul className="space-y-2 text-xs leading-relaxed text-white/75">
              {DEFAULT_SEASONAL_PROMO.terms.map((t) => (
                <li key={t} className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#ffd875]" aria-hidden="true" />
                  <span>{t}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="lg:col-span-7 divide-y divide-white/12 rounded-2xl border border-white/12 bg-[#0d0d0d]">
            {DEALS_FAQS.map((faq) => (
              <div key={faq.q} className="p-5 space-y-1.5">
                <h3 className="text-sm font-semibold text-[#ffd875]">{faq.q}</h3>
                <p className="text-sm text-white/75">{faq.a}</p>
              </div>
            ))}
          </div>
        </section>
      </Container>
    </div>
  );
}
