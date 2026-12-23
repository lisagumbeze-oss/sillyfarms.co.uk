import { Globe, Layers, ShieldCheck } from 'lucide-react';
import { Link } from 'react-router-dom';
import { QuestionFaqSection } from '../components/seo/QuestionFaqSection.tsx';
import { QuickAnswer } from '../components/seo/QuickAnswer.tsx';
import { Container } from '../components/ui/Container.tsx';
import { MediaFrame } from '../components/ui/MediaFrame.tsx';
import { STORE_CONFIG } from '../config/store.ts';
import { useDocumentMeta } from '../hooks/useDocumentMeta.ts';

export function AboutPage() {
  useDocumentMeta({
    title: 'Our Story & Standards | Silly Farms UK',
    description:
      'Learn about Silly Farms UK, our product compliance governance, and our British storefront architecture.',
    canonicalPath: '/about',
  });

  const { standardsSection } = STORE_CONFIG.editorialContent;

  return (
    <div className="py-12 lg:py-16">
      <Container className="space-y-16">
        {/* Intro Split */}
        <section className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-12">
          <div className="lg:col-span-6 space-y-5">
            <p className="sf-kicker">Our Story · {STORE_CONFIG.name}</p>
            <h1 className="text-3xl sm:text-4xl lg:text-[2.75rem] font-semibold tracking-tight leading-[1.1] text-[var(--sf-text-primary)]">
              TASTE THE DIFFERENCE — Craft, flavor &amp; published lab reports.
            </h1>
            <p className="text-base leading-relaxed text-[var(--sf-text-secondary)]">
              {STORE_CONFIG.name} brings our signature line of mushroom chocolate bars, fruit gummies, Silly Tabs, and heavyweight graphic tees to the United Kingdom with transparent GBP (£) pricing and full ingredient visibility.
            </p>
            <p className="text-sm sm:text-base leading-relaxed text-[var(--sf-text-secondary)]">
              Every consumable flavor includes published ingredient schedules, UK allergen declarations, and independent Certificates of Analysis (COAs) accessible right from our storefront.
            </p>
            <div className="flex flex-wrap gap-3 pt-1">
              <Link
                to="/collections/all"
                className="inline-flex min-h-[42px] items-center justify-center rounded-full bg-[var(--sf-accent-primary)] px-5 text-xs font-semibold text-black hover:bg-[var(--sf-accent-primary-hover)] transition-colors"
              >
                Shop All Products
              </Link>
              <Link
                to="/pages/coas"
                className="inline-flex min-h-[42px] items-center justify-center rounded-full border border-[var(--sf-border-strong)] px-5 text-xs font-semibold text-[var(--sf-text-primary)] hover:bg-[var(--sf-bg-subtle)] transition-colors"
              >
                View Lab Reports (COAs)
              </Link>
            </div>
          </div>

          <div className="lg:col-span-6 overflow-hidden rounded-[var(--sf-radius-lg)] border border-[var(--sf-border-hairline)] bg-[var(--sf-bg-surface)]">
            <MediaFrame
              src="/images/brand/hero-desktop.webp"
              alt="Silly Farms UK mushroom chocolate bars, gummies, and Silly Tabs"
              aspectClassName="aspect-[4/3]"
            />
          </div>
        </section>

        <QuickAnswer pageKey="/about" />

        {/* Compliance & Verification Architecture */}
        <section
          id="compliance"
          className="space-y-8 border-t border-[var(--sf-border-hairline)] pt-12 scroll-mt-24"
        >
          <div className="max-w-2xl space-y-2.5">
            <p className="sf-kicker">Standards &amp; Governance</p>
            <h2 className="text-2xl sm:text-3xl font-semibold text-[var(--sf-text-primary)]">
              Compliance Before Commerce
            </h2>
            <p className="text-sm sm:text-base leading-relaxed text-[var(--sf-text-secondary)]">
              Every product record in our system passes through explicit review gates before it can be shown as a public listing or enabled for future checkout.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-6 md:grid-cols-3 lg:gap-8">
            <article className="rounded-[var(--sf-radius-lg)] border border-[var(--sf-border-hairline)] bg-[var(--sf-bg-surface)] p-6 space-y-3">
              <ShieldCheck className="h-5 w-5 text-[var(--sf-accent-primary)]" aria-hidden="true" />
              <h3 className="text-lg font-semibold text-[var(--sf-text-primary)]">
                Explicit Compliance Gates
              </h3>
              <p className="text-sm leading-relaxed text-[var(--sf-text-secondary)]">
                Catalogue items track distinct review states (Pending Review, Approved, Rejected, or Blocked). Unapproved or controlled-substance items are withheld from public feeds.
              </p>
            </article>

            <article className="rounded-[var(--sf-radius-lg)] border border-[var(--sf-border-hairline)] bg-[var(--sf-bg-surface)] p-6 space-y-3">
              <Layers className="h-5 w-5 text-[var(--sf-accent-primary)]" aria-hidden="true" />
              <h3 className="text-lg font-semibold text-[var(--sf-text-primary)]">
                Modular Commerce Layer
              </h3>
              <p className="text-sm leading-relaxed text-[var(--sf-text-secondary)]">
                A typed commerce provider abstraction keeps our storefront UI cleanly decoupled from PostgreSQL product governance and future retail integrations.
              </p>
            </article>

            <article className="rounded-[var(--sf-radius-lg)] border border-[var(--sf-border-hairline)] bg-[var(--sf-bg-surface)] p-6 space-y-3">
              <Globe className="h-5 w-5 text-[var(--sf-accent-primary)]" aria-hidden="true" />
              <h3 className="text-lg font-semibold text-[var(--sf-text-primary)]">
                UK-First Conventions
              </h3>
              <p className="text-sm leading-relaxed text-[var(--sf-text-secondary)]">
                Designed around British English copy, GBP (£) currency presentation, WCAG 2.2 AA accessibility targets, and responsive mobile-first layouts.
              </p>
            </article>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4 pt-2">
            {standardsSection.pillars.map((pillar) => (
              <div
                key={pillar.index}
                className="rounded-[var(--sf-radius-md)] border border-[var(--sf-border-hairline)] bg-[var(--sf-bg-subtle)]/60 p-5 space-y-2"
              >
                <p className="font-mono text-xs font-medium text-[var(--sf-accent-primary)]">
                  {pillar.index}
                </p>
                <h3 className="text-sm font-semibold text-[var(--sf-text-primary)]">
                  {pillar.title}
                </h3>
                <p className="text-xs leading-relaxed text-[var(--sf-text-secondary)]">
                  {pillar.description}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* Preview Mode Explanation */}
        <section
          id="preview-mode"
          className="rounded-[var(--sf-radius-lg)] border border-[var(--sf-border-hairline)] bg-[var(--sf-bg-surface)] p-7 sm:p-10 space-y-4 scroll-mt-24"
        >
          <p className="sf-kicker">Server Policy</p>
          <h2 className="text-xl sm:text-2xl font-semibold text-[var(--sf-text-primary)]">
            Preview Mode Safeguards
          </h2>
          <p className="max-w-3xl text-sm sm:text-base leading-relaxed text-[var(--sf-text-secondary)]">
            Preview Mode is enforced on the server. Live payment gateways, order submissions, and unverified item purchasing remain disabled. For direct enquiries during pre-launch, email{' '}
            <a
              href={`mailto:${STORE_CONFIG.email}`}
              className="font-medium text-[var(--sf-accent-primary)] hover:underline underline-offset-4"
            >
              {STORE_CONFIG.email}
            </a>{' '}
            or visit our{' '}
            <Link
              to="/contact"
              className="font-medium text-[var(--sf-accent-primary)] hover:underline underline-offset-4"
            >
              Contact page
            </Link>
            .
          </p>
        </section>
      </Container>

      <div className="mt-12">
        <QuestionFaqSection
          pageKey="/about"
          heading="Common questions about Silly Farms UK"
        />
      </div>
    </div>
  );
}
