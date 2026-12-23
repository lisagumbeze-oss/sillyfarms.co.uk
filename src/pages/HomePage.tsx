import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  ChevronDown,
  FlaskConical,
  Minus,
  Plus,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Star,
  Truck,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { Container } from '../components/ui/Container.tsx';
import { ProductGridSkeleton } from '../components/ui/Skeleton.tsx';
import { PromoCountdown } from '../components/ui/PromoCountdown.tsx';
import { DEFAULT_SEASONAL_PROMO, isSeasonalPromoActive } from '../config/seasonalPromo.ts';
import { STORE_CONFIG } from '../config/store.ts';
import {
  BEST_SELLER_SLUGS,
  FIVE_STAR_HIGHLIGHTS,
  REFERENCE_FAQS,
  REFERENCE_FLAVOR_META,
} from '../data/referenceContent.ts';
import { useCart } from '../features/cart/CartContext.tsx';
import { FlavorPickerSection } from '../features/catalogue/FlavorPickerSection.tsx';
import { ProductCard } from '../features/catalogue/ProductCard.tsx';
import { useDocumentMeta } from '../hooks/useDocumentMeta.ts';
import { useScrollReveal } from '../hooks/useScrollReveal.ts';
import { commerceProvider } from '../services/commerce/index.ts';
import type { CollectionWithCount } from '../types/collection.ts';
import type { Product } from '../types/product.ts';
import { formatMinorGBP } from '../utils/currency.ts';

type BundleCategory = 'silly-bars' | 'gummies' | 'silly-tabs';

export function HomePage() {
  const { addBundleItems } = useCart();
  const [collections, setCollections] = useState<readonly CollectionWithCount[]>([]);
  const [allProducts, setAllProducts] = useState<readonly Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);

  // Mix Your Own Bundle state
  const [bundleTab, setBundleTab] = useState<BundleCategory>('silly-bars');
  const [bundleCounts, setBundleCounts] = useState<Record<string, number>>({});
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(0);

  useScrollReveal([loading, allProducts.length, bundleTab]);

  useDocumentMeta({
    title: 'Silly Farms UK – Mushroom Chocolate, Gummies & Silly Tabs',
    description: STORE_CONFIG.seoDefaults.defaultDescription,
    canonicalPath: '/',
    structuredData: {
      '@context': 'https://schema.org',
      '@type': 'WebSite',
      name: STORE_CONFIG.name,
      url: STORE_CONFIG.baseUrl,
      potentialAction: {
        '@type': 'SearchAction',
        target: `${STORE_CONFIG.baseUrl}/search?q={search_term_string}`,
        'query-input': 'required name=search_term_string',
      },
    },
  });

  useEffect(() => {
    let mounted = true;
    setLoading(true);
    setLoadError(false);

    Promise.all([
      commerceProvider.listCollections(),
      commerceProvider.listProducts({ page: 1, pageSize: 48 }),
    ])
      .then(([cols, prods]) => {
        if (!mounted) return;
        setCollections(cols);
        setAllProducts(prods.items);
      })
      .catch(() => {
        if (mounted) setLoadError(true);
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });

    return () => {
      mounted = false;
    };
  }, []);

  const bestSellers = useMemo(() => {
    const bySlug = new Map(allProducts.map((p) => [p.slug, p]));
    const ordered = BEST_SELLER_SLUGS.map((s) => bySlug.get(s)).filter(
      (p): p is Product => Boolean(p)
    );
    return ordered.length > 0 ? ordered : allProducts.slice(0, 8);
  }, [allProducts]);

  const classicChocolateProducts = useMemo(
    () =>
      allProducts.filter(
        (p) => p.collectionSlugs.includes('silly-bars') && p.slug !== 'dubai-chocolate'
      ),
    [allProducts]
  );

  const gummyProducts = useMemo(
    () => allProducts.filter((p) => p.collectionSlugs.includes('gummies')),
    [allProducts]
  );

  const tabProducts = useMemo(
    () => allProducts.filter((p) => p.collectionSlugs.includes('silly-tabs')),
    [allProducts]
  );

  const clothingProducts = useMemo(
    () => allProducts.filter((p) => p.collectionSlugs.includes('clothing')),
    [allProducts]
  );

  const bundlePool = useMemo(
    () => allProducts.filter((p) => p.collectionSlugs.includes(bundleTab)),
    [allProducts, bundleTab]
  );

  const bundleStats = useMemo(() => {
    let totalItems = 0;
    let totalMinor = 0;
    const selectedEntries: { product: Product; quantity: number }[] = [];
    for (const p of bundlePool) {
      const qty = bundleCounts[p.slug] ?? 0;
      if (qty > 0) {
        totalItems += qty;
        totalMinor += (p.variants[0]?.priceMinorUnits ?? 0) * qty;
        selectedEntries.push({ product: p, quantity: qty });
      }
    }
    const freeUnlocked = totalItems >= 7 ? 3 : totalItems >= 4 ? 1 : 0;
    return { totalItems, totalMinor, freeUnlocked, selectedEntries };
  }, [bundlePool, bundleCounts]);

  const adjustBundleQty = (slug: string, delta: number) => {
    setBundleCounts((prev) => ({
      ...prev,
      [slug]: Math.max(0, Math.min(12, (prev[slug] ?? 0) + delta)),
    }));
  };

  return (
    <div className="bg-black text-white">
      {/* 1. Full-Bleed Hero Banner */}
      <section className="relative overflow-x-clip border-b border-white/12 bg-black">
        <div className="relative min-h-[540px] sm:min-h-[600px] lg:min-h-[660px] flex items-center">
          <picture className="pointer-events-none absolute inset-0 h-full w-full">
            <source media="(max-width: 767px)" srcSet="/images/brand/hero-mobile.webp" />
            <img
              src="/images/brand/hero-desktop.webp"
              alt="Silly Farms mushroom chocolate bars, gummies, and Silly Tabs"
              fetchPriority="high"
              decoding="async"
              className="h-full w-full object-cover object-center opacity-70"
            />
          </picture>
          <div
            className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black via-black/55 to-black/35"
            aria-hidden="true"
          />

          <Container className="relative z-10 py-16 sm:py-20">
            <div className="max-w-3xl space-y-6">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#ffe81b] px-3.5 py-1 text-xs font-bold uppercase tracking-wider text-black">
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  Buy 4, get 1 free
                </span>
                <span className="inline-flex items-center rounded-full border border-[#ffd875]/60 bg-black/75 px-3.5 py-1 text-xs font-bold uppercase tracking-wider text-[#ffd875]">
                  Buy 7, get 3 free
                </span>
              </div>

              <h1 className="font-anton text-5xl sm:text-6xl lg:text-7xl uppercase leading-[0.98] tracking-wide text-white drop-shadow-lg">
                Mushroom chocolate, gummies &amp; Silly Tabs
              </h1>

              <p className="max-w-xl text-base sm:text-lg leading-relaxed text-white/85">
                Mix and match flavors within one category. Craft your custom bundle or shop single bars, gummy bags, Silly Tabs, and heavyweight tees.
              </p>

              <div className="flex flex-wrap items-center gap-3.5 pt-2">
                <a
                  href="#mix-bundle"
                  className="sf-btn-press inline-flex min-h-[48px] items-center justify-center gap-2 rounded-full bg-[#ffd875] px-7 py-3 text-sm font-bold text-black hover:bg-[#ffe59c]"
                >
                  <span>Build your bundle</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </a>
                <Link
                  to="/collections/all"
                  className="sf-btn-press inline-flex min-h-[48px] items-center justify-center rounded-full border border-white/35 bg-black/75 px-7 py-3 text-sm font-semibold text-white hover:bg-white/15"
                >
                  Shop singles
                </Link>
              </div>
            </div>
          </Container>
        </div>
      </section>

      {/* 2. Quick Category Strip + Trust Row */}
      <section className="border-b border-white/12 bg-[#090909] py-6">
        <Container className="space-y-5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3" data-stagger>
            <a
              href="#chocolate"
              className="group flex items-center justify-between rounded-2xl border border-white/12 bg-[#121212] px-5 py-4 hover:border-[#ffd875]/60 transition-colors"
            >
              <div>
                <p className="text-sm font-bold text-white group-hover:text-[#ffd875]">
                  ✦ Chocolate
                </p>
                <p className="text-xs text-white/55">11 signature flavors</p>
              </div>
              <ArrowRight className="h-4 w-4 text-white/40 group-hover:text-[#ffd875]" />
            </a>
            <a
              href="#gummies"
              className="group flex items-center justify-between rounded-2xl border border-white/12 bg-[#121212] px-5 py-4 hover:border-[#ffd875]/60 transition-colors"
            >
              <div>
                <p className="text-sm font-bold text-white group-hover:text-[#ffd875]">
                  ✦ Gummies
                </p>
                <p className="text-xs text-white/55">9 bold fruit flavors</p>
              </div>
              <ArrowRight className="h-4 w-4 text-white/40 group-hover:text-[#ffd875]" />
            </a>
            <a
              href="#silly-tabs"
              className="group flex items-center justify-between rounded-2xl border border-white/12 bg-[#121212] px-5 py-4 hover:border-[#ffd875]/60 transition-colors"
            >
              <div>
                <p className="text-sm font-bold text-white group-hover:text-[#ffd875]">
                  ✦ Silly Tabs
                </p>
                <p className="text-xs text-white/55">5 crisp packs</p>
              </div>
              <ArrowRight className="h-4 w-4 text-white/40 group-hover:text-[#ffd875]" />
            </a>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-x-8 gap-y-2 border-t border-white/10 pt-4 text-xs text-white/70">
            <Link
              to="/policies/shipping-policy"
              className="inline-flex items-center gap-1.5 hover:text-[#ffd875]"
            >
              <Truck className="h-3.5 w-3.5 text-[#ffd875]" aria-hidden="true" />
              <span>Free UK shipping on £300+</span>
            </Link>
            <Link
              to="/pages/coas"
              className="inline-flex items-center gap-1.5 hover:text-[#ffd875]"
            >
              <FlaskConical className="h-3.5 w-3.5 text-[#ffd875]" aria-hidden="true" />
              <span>Lab reports (COAs) ↗</span>
            </Link>
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="h-3.5 w-3.5 text-[#ffd875]" aria-hidden="true" />
              <span>Adults 18+ only</span>
            </span>
          </div>
        </Container>
      </section>

      {/* Seasonal Promo Strip */}
      {isSeasonalPromoActive(DEFAULT_SEASONAL_PROMO) ? (
        <section className="border-b border-[#ffd875]/25 bg-gradient-to-r from-[#171306] via-[#0e0c05] to-[#171306] py-5">
          <Container>
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-1">
                <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#ffd875]">
                  {DEFAULT_SEASONAL_PROMO.badgeText} · 23 Dec – 3 Jan
                </p>
                <p className="text-base sm:text-lg font-semibold text-white">
                  {DEFAULT_SEASONAL_PROMO.announcementText}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <PromoCountdown endIso={DEFAULT_SEASONAL_PROMO.endIso} />
                <Link
                  to="/deals"
                  className="sf-btn-press inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-[#ffd875] px-5 text-xs font-bold text-black hover:bg-[#ffe59c]"
                >
                  <span>{DEFAULT_SEASONAL_PROMO.ctaLabel}</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>
            </div>
          </Container>
        </section>
      ) : null}

      {/* 3. Best Sellers Grid */}
      <section className="border-b border-white/12 bg-black py-14 lg:py-20">
        <Container className="space-y-8">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between" data-animate="fade-up">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#ffd875]">
                Customer Favorites
              </p>
              <h2 className="mt-1 font-anton text-3xl sm:text-4xl text-white">
                Best sellers
              </h2>
            </div>
            <Link
              to="/collections/all"
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#ffd875] hover:underline underline-offset-4"
            >
              <span>See all products ({allProducts.length})</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>

          {loading ? (
            <ProductGridSkeleton count={4} />
          ) : loadError ? (
            <div className="rounded-2xl border border-white/15 bg-[#101010] p-8 text-center text-sm text-white/70">
              Unable to load products right now. Please refresh the page.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4" data-stagger>
              {bestSellers.map((product) => (
                <ProductCard key={product.id} product={product} />
              ))}
            </div>
          )}
        </Container>
      </section>

      {/* 4. Interactive Chocolate Flavor Picker */}
      <FlavorPickerSection
        id="chocolate"
        eyebrow="Mushroom chocolate"
        shelfHeading="Pick your flavor"
        collectionSlug="silly-bars"
        collectionCtaLabel="Shop all chocolate"
        products={classicChocolateProducts}
      />

      {/* 5. Interactive Gummies Flavor Picker */}
      <FlavorPickerSection
        id="gummies"
        eyebrow="Mushroom gummies"
        shelfHeading="Pick your fruit"
        collectionSlug="gummies"
        collectionCtaLabel="Shop all gummies"
        products={gummyProducts}
      />

      {/* 6. Interactive Silly Tabs Flavor Picker */}
      <FlavorPickerSection
        id="silly-tabs"
        eyebrow="Silly Tabs"
        shelfHeading="Pick your pack"
        collectionSlug="silly-tabs"
        collectionCtaLabel="Shop all Silly Tabs"
        products={tabProducts}
      />

      {/* 7. Clothing Capsule & Shop by Collection */}
      <section className="border-b border-white/12 bg-[#080808] py-14 lg:py-20">
        <Container className="space-y-12">
          {/* Collections Overview */}
          <div className="space-y-6">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between" data-animate="fade-up">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#ffd875]">
                  Shop by Category
                </p>
                <h2 className="mt-1 font-anton text-3xl sm:text-4xl text-white">
                  All Collections
                </h2>
              </div>
              <Link
                to="/collections/all"
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#ffd875] hover:underline underline-offset-4"
              >
                <span>Browse complete catalogue</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>

            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4" data-stagger>
              {collections.map((col) => (
                <Link
                  key={col.id}
                  to={`/collections/${col.slug}`}
                  className="sf-card-hover group overflow-hidden rounded-2xl border border-white/12 bg-[#111111] transition-colors hover:border-[#ffd875]/60"
                >
                  <div className="aspect-[4/3] overflow-hidden border-b border-white/10 bg-black">
                    <img
                      src={col.imageUrl}
                      alt={col.title}
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                      loading="lazy"
                      decoding="async"
                    />
                  </div>
                  <div className="p-5 space-y-1.5">
                    <div className="flex items-center justify-between text-xs text-white/50">
                      <span>{col.subtitle || 'Collection'}</span>
                      <span className="font-mono tabular-nums text-[#ffd875]">
                        {col.productCount} items
                      </span>
                    </div>
                    <h3 className="text-lg font-semibold text-white group-hover:text-[#ffd875] transition-colors">
                      {col.title}
                    </h3>
                  </div>
                </Link>
              ))}
            </div>
          </div>

          {/* Clothing Capsule */}
          {clothingProducts.length > 0 ? (
            <div className="space-y-6 border-t border-white/10 pt-12">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#ffd875]">
                    Apparel Capsule
                  </p>
                  <h2 className="mt-1 font-anton text-2xl sm:text-3xl text-white">
                    Silly Farms Clothing
                  </h2>
                </div>
                <Link
                  to="/collections/clothing"
                  className="text-sm font-semibold text-[#ffd875] hover:underline underline-offset-4"
                >
                  View all tees →
                </Link>
              </div>
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-3">
                {clothingProducts.map((item) => (
                  <ProductCard key={item.id} product={item} />
                ))}
              </div>
            </div>
          ) : null}
        </Container>
      </section>

      {/* 8. Five-Star Highlights */}
      <section className="border-b border-white/12 bg-black py-14 lg:py-20">
        <Container className="space-y-8">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#ffd875]">
              Customer Reviews
            </p>
            <h2 className="mt-1 font-anton text-3xl sm:text-4xl text-white">
              Five-star highlights
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3" data-stagger>
            {FIVE_STAR_HIGHLIGHTS.map((rev, idx) => (
              <Link
                key={`${rev.productSlug}-${idx}`}
                to={`/products/${rev.productSlug}`}
                className="sf-card-hover group flex flex-col justify-between rounded-2xl border border-white/12 bg-[#101010] p-6 transition-colors hover:border-[#ffd875]/50"
              >
                <div className="space-y-3">
                  <div className="flex items-center gap-1 text-[#ffd875]" aria-label="5 out of 5 stars">
                    {Array.from({ length: rev.rating }).map((_, sIdx) => (
                      <Star key={sIdx} className="h-4 w-4 fill-current" aria-hidden="true" />
                    ))}
                  </div>
                  <p className="text-base leading-relaxed text-white/90">
                    “{rev.quote}”
                  </p>
                </div>
                <p className="mt-4 pt-3 border-t border-white/10 text-xs font-semibold text-[#ffd875] group-hover:underline">
                  {rev.productName} →
                </p>
              </Link>
            ))}
          </div>
        </Container>
      </section>

      {/* 9. Mix Your Own Bundle */}
      <section id="mix-bundle" className="border-b border-white/12 bg-[#0b0b0b] py-14 lg:py-20">
        <Container className="space-y-8">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
            <div className="space-y-2">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#ffd875]">
                Buy 4, get 1 free · Buy 7, get 3 free
              </p>
              <h2 className="font-anton text-3xl sm:text-4xl text-white">
                Mix your own bundle
              </h2>
              <p className="max-w-xl text-sm text-white/70">
                Mix flavors within one category. Choose 4 items to unlock 1 free, or 7 items to unlock 3 free.
              </p>
            </div>

            <div className="inline-flex rounded-full border border-white/15 bg-black p-1">
              {(
                [
                  ['silly-bars', 'Chocolate'],
                  ['gummies', 'Gummies'],
                  ['silly-tabs', 'Silly Tabs'],
                ] as const
              ).map(([slug, label]) => (
                <button
                  key={slug}
                  type="button"
                  onClick={() => setBundleTab(slug)}
                  className={`rounded-full px-4 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                    bundleTab === slug
                      ? 'bg-[#ffd875] text-black'
                      : 'text-white/75 hover:text-white'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {bundlePool.map((prod) => {
              const qty = bundleCounts[prod.slug] ?? 0;
              const img = prod.images[0];
              const priceMinor = prod.variants[0]?.priceMinorUnits ?? 2339;
              return (
                <div
                  key={prod.id}
                  className={`flex items-center gap-4 rounded-2xl border p-4 transition-colors ${
                    qty > 0
                      ? 'border-[#ffd875] bg-[#16140d]'
                      : 'border-white/12 bg-[#121212]'
                  }`}
                >
                  <div className="h-16 w-16 shrink-0 overflow-hidden rounded-xl bg-black p-1.5">
                    {img ? (
                      <img
                        src={img.url}
                        alt={prod.name}
                        className="h-full w-full object-contain"
                        loading="lazy"
                        decoding="async"
                      />
                    ) : null}
                  </div>

                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-white">{prod.name}</p>
                    <p className="text-xs text-white/55 tabular-nums">
                      {formatMinorGBP(priceMinor)}
                    </p>
                  </div>

                  <div className="inline-flex items-center rounded-full border border-white/15 bg-black">
                    <button
                      type="button"
                      onClick={() => adjustBundleQty(prod.slug, -1)}
                      disabled={qty === 0}
                      aria-label={`Remove one ${prod.name}`}
                      className="flex h-8 w-8 items-center justify-center text-white/75 hover:text-white disabled:opacity-30 cursor-pointer"
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </button>
                    <span className="w-7 text-center font-mono text-xs font-semibold tabular-nums text-white">
                      {qty}
                    </span>
                    <button
                      type="button"
                      onClick={() => adjustBundleQty(prod.slug, 1)}
                      aria-label={`Add one ${prod.name}`}
                      className="flex h-8 w-8 items-center justify-center text-white/75 hover:text-white cursor-pointer"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Bundle Summary Bar */}
          <div className="flex flex-col gap-4 rounded-2xl border border-white/15 bg-black p-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-2 flex-1 max-w-md">
              <p className="text-sm font-semibold text-white">
                {bundleStats.totalItems} item{bundleStats.totalItems === 1 ? '' : 's'} selected ·{' '}
                <span className="text-[#ffd875] tabular-nums">
                  {formatMinorGBP(bundleStats.totalMinor)}
                </span>
              </p>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                <div
                  className="h-full origin-left rounded-full bg-[#ffd875] transition-transform duration-300 ease-out"
                  style={{ transform: `scaleX(${Math.min(1, bundleStats.totalItems / 7)})` }}
                />
              </div>
              <p className="text-xs text-white/60">
                {bundleStats.freeUnlocked === 3
                  ? 'Unlocked: Buy 7, Get 3 Free tier!'
                  : bundleStats.freeUnlocked === 1
                  ? `Unlocked: Buy 4, Get 1 Free! Add ${7 - bundleStats.totalItems} more for 3 free.`
                  : `Add ${Math.max(1, 4 - bundleStats.totalItems)} more item${4 - bundleStats.totalItems === 1 ? '' : 's'} to unlock 1 free item.`}
              </p>
            </div>

            <button
              type="button"
              disabled={bundleStats.selectedEntries.length === 0}
              onClick={() => addBundleItems(bundleStats.selectedEntries)}
              className="sf-btn-press inline-flex h-12 items-center justify-center gap-2 rounded-full bg-[#ffd875] px-7 text-sm font-bold text-black hover:bg-[#ffe59c] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            >
              <ShoppingBag className="h-4 w-4" aria-hidden="true" />
              <span>Add Bundle to Bag</span>
            </button>
          </div>
        </Container>
      </section>

      {/* 10. Before You Order (FAQ) */}
      <section id="farm-faq" className="bg-black py-14 lg:py-20">
        <Container className="space-y-8">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between" data-animate="fade-up">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#ffd875]">
                FAQ
              </p>
              <h2 className="mt-1 font-anton text-3xl sm:text-4xl text-white">
                Before you order
              </h2>
            </div>
            <Link
              to="/pages/contact"
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#ffd875] hover:underline underline-offset-4"
            >
              <span>Contact us ↗</span>
            </Link>
          </div>

          <div className="divide-y divide-white/12 rounded-2xl border border-white/12 bg-[#0d0d0d]">
            {REFERENCE_FAQS.map((faq, idx) => {
              const isOpen = openFaqIndex === idx;
              return (
                <div key={faq.question} className="px-6 py-4">
                  <button
                    type="button"
                    onClick={() => setOpenFaqIndex(isOpen ? null : idx)}
                    aria-expanded={isOpen}
                    className="flex w-full items-center justify-between gap-4 py-1 text-left cursor-pointer"
                  >
                    <span className="text-sm sm:text-base font-semibold text-white">
                      {faq.question}
                    </span>
                    <ChevronDown
                      className={`h-4 w-4 shrink-0 text-[#ffd875] transition-transform duration-150 ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                  <div data-open={isOpen} className="sf-accordion-grid">
                    <div className="sf-accordion-inner">
                      <div className="mt-2.5 pb-1 text-sm leading-relaxed text-white/70 space-y-2">
                        <p>{faq.answer}</p>
                        {faq.linkTo && faq.linkLabel ? (
                          <Link
                            to={faq.linkTo}
                            className="inline-block text-xs font-semibold text-[#ffd875] hover:underline"
                          >
                            {faq.linkLabel} →
                          </Link>
                        ) : null}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </Container>
      </section>
    </div>
  );
}
