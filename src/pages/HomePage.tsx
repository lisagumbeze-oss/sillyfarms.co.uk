import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  FileCheck2,
  Mail,
  ShieldCheck,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import heroBotanicalImg from '../assets/images/hero_botanical_studio_1796660940367.jpg';
import conservatoryCraftImg from '../assets/images/brand_conservatory_craft_1796660941356.jpg';
import { Button } from '../components/ui/Button.tsx';
import { Container } from '../components/ui/Container.tsx';
import { MediaFrame } from '../components/ui/MediaFrame.tsx';
import { SectionHeading } from '../components/ui/SectionHeading.tsx';
import { ProductGridSkeleton } from '../components/ui/Skeleton.tsx';
import { STORE_CONFIG } from '../config/store.ts';
import { ProductCard } from '../features/catalogue/ProductCard.tsx';
import { useDocumentMeta } from '../hooks/useDocumentMeta.ts';
import { commerceProvider } from '../services/commerce/index.ts';
import type { CollectionWithCount } from '../types/collection.ts';
import type { Product } from '../types/product.ts';

export function HomePage() {
  const [collections, setCollections] = useState<readonly CollectionWithCount[]>([]);
  const [featuredProducts, setFeaturedProducts] = useState<readonly Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);

  const [newsletterEmail, setNewsletterEmail] = useState('');
  const [newsletterConsent, setNewsletterConsent] = useState(false);
  const [newsletterError, setNewsletterError] = useState<string | null>(null);
  const [newsletterSuccess, setNewsletterSuccess] = useState<string | null>(null);

  const {
    hero,
    collectionsSection,
    featuredSection,
    brandIntro,
    standardsSection,
    newsletter,
  } = STORE_CONFIG.editorialContent;

  useDocumentMeta({
    title: 'Silly Farms UK — Modern British Botanical & Pantry Storefront',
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
      commerceProvider.listProducts({ page: 1, pageSize: 3 }),
    ])
      .then(([cols, prods]) => {
        if (!mounted) return;
        setCollections(cols);
        setFeaturedProducts(prods.items);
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

  const handleNewsletterSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setNewsletterError(null);
    setNewsletterSuccess(null);

    const trimmedEmail = newsletterEmail.trim();
    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (!emailPattern.test(trimmedEmail)) {
      setNewsletterError('Please enter a valid email address.');
      return;
    }

    if (!newsletterConsent) {
      setNewsletterError(
        'Please confirm the Preview Mode acknowledgement checkbox before submitting.'
      );
      return;
    }

    setNewsletterSuccess(newsletter.successMessage);
    setNewsletterEmail('');
    setNewsletterConsent(false);
  };

  return (
    <div>
      {/* A. Editorial Hero Section */}
      <section className="border-b border-[var(--sf-border-hairline)] bg-[var(--sf-bg-canvas)]">
        <Container className="py-10 sm:py-14 lg:py-20">
          <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-12 lg:gap-14">
            <div className="lg:col-span-6 space-y-6">
              <p className="sf-kicker">{hero.eyebrow}</p>

              <h1 className="text-3xl sm:text-4xl lg:text-[3.125rem] font-semibold tracking-tight leading-[1.08] text-[var(--sf-text-primary)]">
                {hero.headline}
              </h1>

              <p className="max-w-xl text-base sm:text-[17px] leading-relaxed text-[var(--sf-text-secondary)]">
                {hero.subheadline}
              </p>

              <div className="flex flex-wrap items-center gap-3.5 pt-1">
                <Link
                  to={hero.primaryCtaTo}
                  className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-[var(--sf-radius-md)] bg-[var(--sf-accent-primary)] px-6 py-3 text-sm font-medium text-[var(--sf-text-inverse)] hover:bg-[var(--sf-accent-primary-hover)] transition-colors whitespace-nowrap shrink-0"
                >
                  <span>{hero.primaryCtaLabel}</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>

                <Link
                  to={hero.secondaryCtaTo}
                  className="inline-flex min-h-[48px] items-center justify-center rounded-[var(--sf-radius-md)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-surface)] px-5 py-3 text-sm font-medium text-[var(--sf-text-primary)] hover:border-[var(--sf-text-primary)] hover:bg-[var(--sf-bg-subtle)] transition-colors whitespace-nowrap shrink-0"
                >
                  {hero.secondaryCtaLabel}
                </Link>
              </div>

              <div className="flex items-start gap-3 border-t border-[var(--sf-border-hairline)] pt-5 text-xs leading-relaxed text-[var(--sf-text-muted)]">
                <ShieldCheck
                  className="mt-0.5 h-4 w-4 shrink-0 text-[var(--sf-accent-primary)]"
                  aria-hidden="true"
                />
                <p>{hero.previewFootnote}</p>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="overflow-hidden rounded-[var(--sf-radius-lg)] border border-[var(--sf-border-hairline)] bg-[var(--sf-bg-surface)]">
                <MediaFrame
                  src={heroBotanicalImg}
                  alt="Sunlit British botanical studio counter with amber glass jars, stoneware vessels, and culinary herbs"
                  aspectClassName="aspect-[4/3] lg:aspect-[5/4]"
                  loading="eager"
                />
              </div>
            </div>
          </div>
        </Container>
      </section>

      {/* B. Collection Discovery */}
      <section className="border-b border-[var(--sf-border-hairline)] bg-[var(--sf-bg-surface)] py-16 lg:py-22">
        <Container className="space-y-10 lg:space-y-12">
          <SectionHeading
            kicker={collectionsSection.kicker}
            title={collectionsSection.title}
            description={collectionsSection.description}
            action={
              <Link
                to="/collections"
                className="inline-flex items-center gap-1.5 text-sm font-medium text-[var(--sf-accent-primary)] hover:underline underline-offset-4 whitespace-nowrap"
              >
                <span>View all departments</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            }
          />

          {loadError ? (
            <p className="text-sm text-[var(--sf-text-secondary)]">
              Unable to load collections right now. Please refresh or browse directly from the navigation bar.
            </p>
          ) : (
            <div className="grid grid-cols-1 gap-6 md:grid-cols-3 lg:gap-8">
              {collections.map((collection, index) => (
                <Link
                  key={collection.id}
                  to={`/collections/${collection.slug}`}
                  className="group flex flex-col overflow-hidden rounded-[var(--sf-radius-lg)] border border-[var(--sf-border-hairline)] bg-[var(--sf-bg-canvas)] transition-all duration-200 hover:border-[var(--sf-border-strong)] hover:-translate-y-0.5"
                >
                  <MediaFrame
                    src={collection.imageUrl}
                    alt={collection.imageAlt}
                    aspectClassName="aspect-[4/3]"
                    className="border-b border-[var(--sf-border-hairline)]"
                    imgClassName="transition-transform duration-300 ease-out group-hover:scale-[1.03]"
                  />

                  <div className="flex flex-1 flex-col justify-between p-6">
                    <div>
                      <div className="flex items-center justify-between gap-2 text-xs font-mono text-[var(--sf-text-muted)]">
                        <span>0{index + 1}</span>
                        <span>
                          {collection.productCount === 0
                            ? 'Awaiting verified items'
                            : `${collection.productCount} verified`}
                        </span>
                      </div>

                      <h3 className="mt-2.5 text-xl font-semibold text-[var(--sf-text-primary)] group-hover:text-[var(--sf-accent-primary)] transition-colors">
                        {collection.title}
                      </h3>

                      <p className="mt-2 text-sm leading-relaxed text-[var(--sf-text-secondary)]">
                        {collection.description}
                      </p>
                    </div>

                    <span className="mt-5 inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--sf-accent-primary)]">
                      <span>Explore department</span>
                      <ArrowRight
                        className="h-3.5 w-3.5 transition-transform duration-150 group-hover:translate-x-0.5"
                        aria-hidden="true"
                      />
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </Container>
      </section>

      {/* C. Featured Products (Strictly Compliance-Gated) */}
      <section className="border-b border-[var(--sf-border-hairline)] bg-[var(--sf-bg-canvas)] py-16 lg:py-22">
        <Container className="space-y-10">
          <SectionHeading
            kicker={featuredSection.kicker}
            title={featuredSection.title}
            description={featuredSection.description}
            action={
              <Link
                to="/collections"
                className="inline-flex items-center gap-1.5 text-sm font-medium text-[var(--sf-accent-primary)] hover:underline underline-offset-4 whitespace-nowrap"
              >
                <span>Open collection browser</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            }
          />

          {loading ? (
            <ProductGridSkeleton count={3} />
          ) : featuredProducts.length > 0 ? (
            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3 lg:gap-8">
              {featuredProducts.map((product) => (
                <ProductCard key={product.id} product={product} />
              ))}
            </div>
          ) : (
            <div className="rounded-[var(--sf-radius-lg)] border border-[var(--sf-border-hairline)] bg-[var(--sf-bg-surface)] p-6 sm:p-10">
              <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-center">
                <div className="lg:col-span-7 space-y-4">
                  <p className="sf-kicker">Compliance-Filtered Catalogue</p>
                  <h3 className="text-2xl font-semibold text-[var(--sf-text-primary)]">
                    {featuredSection.emptyTitle}
                  </h3>
                  <p className="max-w-2xl text-sm sm:text-base leading-relaxed text-[var(--sf-text-secondary)]">
                    {featuredSection.emptyDescription}
                  </p>
                  <div className="flex flex-wrap items-center gap-3 pt-2">
                    <Link
                      to="/collections"
                      className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-[var(--sf-radius-md)] bg-[var(--sf-accent-primary)] px-5 py-2.5 text-sm font-medium text-[var(--sf-text-inverse)] hover:bg-[var(--sf-accent-primary-hover)] transition-colors"
                    >
                      <span>Browse Collection Architecture</span>
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </Link>
                    <Link
                      to="/about#compliance"
                      className="inline-flex min-h-[44px] items-center justify-center rounded-[var(--sf-radius-md)] border border-[var(--sf-border-strong)] px-5 py-2.5 text-sm font-medium text-[var(--sf-text-primary)] hover:bg-[var(--sf-bg-subtle)] transition-colors"
                    >
                      Review Publication Rules
                    </Link>
                  </div>
                </div>

                <div className="lg:col-span-5 rounded-[var(--sf-radius-md)] border border-[var(--sf-border-hairline)] bg-[var(--sf-bg-canvas)] p-5 space-y-3.5">
                  <p className="text-xs font-semibold uppercase tracking-wider text-[var(--sf-text-primary)]">
                    Publication Gate Requirements
                  </p>
                  <ul className="space-y-3 text-xs leading-relaxed text-[var(--sf-text-secondary)]">
                    <li className="flex items-start gap-2.5">
                      <CheckCircle2
                        className="mt-0.5 h-4 w-4 shrink-0 text-[var(--sf-accent-primary)]"
                        aria-hidden="true"
                      />
                      <span>
                        <strong className="text-[var(--sf-text-primary)]">Verified Supplier &amp; Origin:</strong>{' '}
                        Supplier identity and country of origin must be confirmed before listing.
                      </span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <ClipboardCheck
                        className="mt-0.5 h-4 w-4 shrink-0 text-[var(--sf-accent-primary)]"
                        aria-hidden="true"
                      />
                      <span>
                        <strong className="text-[var(--sf-text-primary)]">Approved Compliance Status:</strong>{' '}
                        Pending, rejected, or blocked records are strictly withheld from public view.
                      </span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <FileCheck2
                        className="mt-0.5 h-4 w-4 shrink-0 text-[var(--sf-accent-primary)]"
                        aria-hidden="true"
                      />
                      <span>
                        <strong className="text-[var(--sf-text-primary)]">Controlled Substance Exclusion:</strong>{' '}
                        Zero tolerance across all storefront feeds and checkout guards.
                      </span>
                    </li>
                  </ul>
                </div>
              </div>
            </div>
          )}
        </Container>
      </section>

      {/* D. Brand Introduction */}
      <section className="border-b border-[var(--sf-border-hairline)] bg-[var(--sf-bg-subtle)]/55 py-16 lg:py-22">
        <Container>
          <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-14">
            <div className="lg:col-span-6 overflow-hidden rounded-[var(--sf-radius-lg)] border border-[var(--sf-border-hairline)] bg-[var(--sf-bg-surface)]">
              <MediaFrame
                src={conservatoryCraftImg}
                alt="Sunlit British timber glasshouse with wooden benches, clay pots, and drying botanicals"
                aspectClassName="aspect-[4/3]"
              />
            </div>

            <div className="lg:col-span-6 space-y-5">
              <p className="sf-kicker">{brandIntro.kicker}</p>
              <h2 className="text-2xl sm:text-3xl lg:text-[2.25rem] font-semibold tracking-tight leading-[1.15] text-[var(--sf-text-primary)]">
                {brandIntro.title}
              </h2>
              <p className="text-base leading-relaxed text-[var(--sf-text-secondary)]">
                {brandIntro.bodyPrimary}
              </p>
              <p className="text-sm sm:text-base leading-relaxed text-[var(--sf-text-secondary)]">
                {brandIntro.bodySecondary}
              </p>
              <div className="pt-2">
                <Link
                  to={brandIntro.ctaTo}
                  className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--sf-accent-primary)] hover:underline underline-offset-4"
                >
                  <span>{brandIntro.ctaLabel}</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </div>
            </div>
          </div>
        </Container>
      </section>

      {/* E. Brand Standards */}
      <section className="border-b border-[var(--sf-border-hairline)] bg-[var(--sf-bg-surface)] py-16 lg:py-22">
        <Container className="space-y-10 lg:space-y-12">
          <SectionHeading
            kicker={standardsSection.kicker}
            title={standardsSection.title}
            description={standardsSection.description}
          />

          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {standardsSection.pillars.map((pillar) => (
              <article
                key={pillar.index}
                className="flex flex-col justify-between rounded-[var(--sf-radius-lg)] border border-[var(--sf-border-hairline)] bg-[var(--sf-bg-canvas)] p-6 space-y-4"
              >
                <div className="space-y-3">
                  <span className="inline-block font-mono text-xs font-medium text-[var(--sf-accent-primary)]">
                    {pillar.index}
                  </span>
                  <h3 className="text-lg font-semibold text-[var(--sf-text-primary)]">
                    {pillar.title}
                  </h3>
                  <p className="text-sm leading-relaxed text-[var(--sf-text-secondary)]">
                    {pillar.description}
                  </p>
                </div>
                <div className="border-t border-[var(--sf-border-hairline)] pt-3 text-[11px] font-medium text-[var(--sf-text-muted)]">
                  Pre-launch specification slot
                </div>
              </article>
            ))}
          </div>
        </Container>
      </section>

      {/* F. Newsletter Section */}
      <section className="bg-[var(--sf-bg-dark)] text-[var(--sf-text-inverse)] py-16 lg:py-20">
        <Container>
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-center lg:gap-12">
            <div className="lg:col-span-6 space-y-3.5">
              <p className="text-xs font-semibold uppercase tracking-[0.08em] text-[var(--sf-accent-sage)]">
                {newsletter.kicker}
              </p>
              <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-[var(--sf-text-inverse)]">
                {newsletter.title}
              </h2>
              <p className="max-w-xl text-sm sm:text-base leading-relaxed text-[var(--sf-text-inverse-muted)]">
                {newsletter.description}
              </p>
            </div>

            <div className="lg:col-span-6">
              <form
                onSubmit={handleNewsletterSubmit}
                noValidate
                className="rounded-[var(--sf-radius-lg)] border border-white/15 bg-[var(--sf-bg-dark-elevated)] p-6 sm:p-7 space-y-4"
              >
                <div className="flex flex-col sm:flex-row gap-3">
                  <label htmlFor="home-newsletter-email" className="sr-only">
                    Email address
                  </label>
                  <div className="relative flex-1">
                    <Mail
                      className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--sf-text-muted)]"
                      aria-hidden="true"
                    />
                    <input
                      id="home-newsletter-email"
                      type="email"
                      required
                      value={newsletterEmail}
                      onChange={(e) => {
                        setNewsletterEmail(e.target.value);
                        setNewsletterError(null);
                      }}
                      placeholder={newsletter.placeholder}
                      className="min-h-[46px] w-full rounded-[var(--sf-radius-md)] border border-white/20 bg-[var(--sf-bg-canvas)] pl-10 pr-4 text-sm text-[var(--sf-text-primary)] placeholder:text-[var(--sf-text-muted)] focus:border-[var(--sf-accent-sage)] focus:outline-none"
                    />
                  </div>
                  <Button
                    type="submit"
                    variant="primary"
                    size="md"
                    className="min-h-[46px] bg-[var(--sf-accent-sage)] !text-[var(--sf-bg-dark)] hover:bg-white"
                  >
                    {newsletter.submitLabel}
                  </Button>
                </div>

                <label className="flex items-start gap-2.5 text-xs leading-relaxed text-[var(--sf-text-inverse-muted)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={newsletterConsent}
                    onChange={(e) => {
                      setNewsletterConsent(e.target.checked);
                      setNewsletterError(null);
                    }}
                    className="mt-0.5 h-4 w-4 rounded border-white/30 accent-[var(--sf-accent-sage)] shrink-0"
                  />
                  <span>{newsletter.consentLabel}</span>
                </label>

                {newsletterError ? (
                  <p role="alert" className="text-xs font-medium text-[#f7b7b2]">
                    {newsletterError}
                  </p>
                ) : null}

                {newsletterSuccess ? (
                  <p role="status" className="text-xs font-medium text-[var(--sf-accent-sage)]">
                    {newsletterSuccess}
                  </p>
                ) : null}
              </form>
            </div>
          </div>
        </Container>
      </section>
    </div>
  );
}
