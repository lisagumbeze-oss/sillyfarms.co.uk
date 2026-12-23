import { useEffect, useState } from 'react';
import { ArrowRight, ShieldCheck, SlidersHorizontal, X } from 'lucide-react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { QuestionFaqSection } from '../components/seo/QuestionFaqSection.tsx';
import { QuickAnswer } from '../components/seo/QuickAnswer.tsx';
import { Button } from '../components/ui/Button.tsx';
import { Container } from '../components/ui/Container.tsx';
import { DEFAULT_WHOLESALE_CONFIG } from '../config/wholesale.ts';
import { EmptyState } from '../components/ui/EmptyState.tsx';
import { MediaFrame } from '../components/ui/MediaFrame.tsx';
import { ProductGridSkeleton } from '../components/ui/Skeleton.tsx';
import { ProductCard } from '../features/catalogue/ProductCard.tsx';
import { useDocumentMeta } from '../hooks/useDocumentMeta.ts';
import { useScrollReveal } from '../hooks/useScrollReveal.ts';
import { commerceProvider } from '../services/commerce/index.ts';
import type { CollectionWithCount } from '../types/collection.ts';
import type {
  AvailabilityFilter,
  PaginatedProductsResult,
  PriceRangeFilter,
  ProductSortOption,
} from '../types/product.ts';

const PAGE_SIZE = 12;

const PRICE_OPTIONS: readonly { value: PriceRangeFilter; label: string }[] = [
  { value: 'all', label: 'All prices' },
  { value: 'under-20', label: 'Under £20' },
  { value: '20-to-30', label: '£20 – £30' },
  { value: 'over-30', label: 'Over £30' },
];

const AVAILABILITY_OPTIONS: readonly { value: AvailabilityFilter; label: string }[] = [
  { value: 'all', label: 'All statuses' },
  { value: 'in-stock', label: 'In stock only' },
  { value: 'pre-order', label: 'Pre-order' },
];

export function CollectionPage() {
  const { slug } = useParams<{ slug?: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();

  const activeCollectionSlug = slug ?? 'all';
  const selectedCategory = searchParams.get('category') ?? 'all';
  const priceRange = (searchParams.get('price') as PriceRangeFilter) || 'all';
  const availability =
    (searchParams.get('availability') as AvailabilityFilter) || 'all';
  const sortBy = (searchParams.get('sort') as ProductSortOption) || 'featured';
  const pageParam = Number(searchParams.get('page') ?? '1');
  const page = Number.isFinite(pageParam) && pageParam > 0 ? pageParam : 1;

  const [collections, setCollections] = useState<readonly CollectionWithCount[]>([]);
  const [activeCollection, setActiveCollection] =
    useState<CollectionWithCount | null>(null);
  const [result, setResult] = useState<PaginatedProductsResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  useScrollReveal([loading, result?.items.length, activeCollectionSlug]);

  useDocumentMeta({
    title: activeCollection
      ? `${activeCollection.title}: How to Choose & Buy`
      : 'Collections: How to Choose & Buy',
    description:
      activeCollection?.description ??
      'Explore Silly Farms UK mushroom chocolate bars, gummies, Silly Tabs, and heavyweight apparel.',
    canonicalPath: slug ? `/collections/${slug}` : '/collections',
  });

  useEffect(() => {
    if (!mobileFiltersOpen) return;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMobileFiltersOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = '';
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [mobileFiltersOpen]);

  const [collectionNotFound, setCollectionNotFound] = useState(false);

  useEffect(() => {
    let mounted = true;
    setCollectionNotFound(false);

    commerceProvider
      .listCollections()
      .then((cols) => {
        if (!mounted) return;
        setCollections(cols);
        if (activeCollectionSlug === 'all') {
          setActiveCollection(null);
          return;
        }
        const match = cols.find((c) => c.slug === activeCollectionSlug) ?? null;
        setActiveCollection(match);
        if (!match) {
          setCollectionNotFound(true);
        }
      })
      .catch(() => {
        if (mounted) setError(true);
      });
    return () => {
      mounted = false;
    };
  }, [activeCollectionSlug]);

  useEffect(() => {
    let mounted = true;
    setLoading(true);
    setError(false);

    commerceProvider
      .listProducts({
        collectionSlug: activeCollectionSlug,
        category: selectedCategory,
        priceRange,
        availability,
        sort: sortBy,
        page,
        pageSize: PAGE_SIZE,
      })
      .then((res) => {
        if (mounted) {
          setResult(res);
        }
      })
      .catch(() => {
        if (mounted) setError(true);
      })
      .finally(() => {
        if (mounted) {
          setLoading(false);
        }
      });

    return () => {
      mounted = false;
    };
  }, [activeCollectionSlug, selectedCategory, priceRange, availability, sortBy, page]);

  const updateFilterParams = (updates: Record<string, string | null>) => {
    const next = new URLSearchParams(searchParams);
    for (const [key, val] of Object.entries(updates)) {
      if (!val || val === 'all' || (key === 'page' && val === '1')) {
        next.delete(key);
      } else {
        next.set(key, val);
      }
    }
    setSearchParams(next, { replace: true });
  };

  const handleCollectionSwitch = (targetSlug: string) => {
    setMobileFiltersOpen(false);
    if (targetSlug === 'all') {
      navigate('/collections');
    } else {
      navigate(`/collections/${targetSlug}`);
    }
  };

  const resetFilters = () => {
    setSearchParams({}, { replace: true });
  };

  const hasActiveFilters =
    selectedCategory !== 'all' ||
    priceRange !== 'all' ||
    availability !== 'all' ||
    sortBy !== 'featured';

  const filterSidebarContent = (
    <div className="space-y-6">
      {/* Department Switcher */}
      <div className="space-y-2.5">
        <p className="sf-kicker">Departments</p>
        <ul className="space-y-1 text-sm">
          <li>
            <button
              type="button"
              onClick={() => handleCollectionSwitch('all')}
              className={`flex w-full items-center justify-between rounded-[var(--sf-radius-md)] px-3 py-2 text-left transition-colors cursor-pointer ${
                activeCollectionSlug === 'all'
                  ? 'bg-[var(--sf-accent-sage-soft)] font-semibold text-[var(--sf-accent-primary)]'
                  : 'text-[var(--sf-text-secondary)] hover:bg-[var(--sf-bg-subtle)] hover:text-[var(--sf-text-primary)]'
              }`}
            >
              <span>All Collections</span>
            </button>
          </li>
          {collections.map((col) => {
            const isSelected = activeCollectionSlug === col.slug;
            return (
              <li key={col.id}>
                <button
                  type="button"
                  onClick={() => handleCollectionSwitch(col.slug)}
                  className={`flex w-full items-center justify-between gap-2 rounded-[var(--sf-radius-md)] px-3 py-2 text-left transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[var(--sf-accent-sage-soft)] font-semibold text-[var(--sf-accent-primary)]'
                      : 'text-[var(--sf-text-secondary)] hover:bg-[var(--sf-bg-subtle)] hover:text-[var(--sf-text-primary)]'
                  }`}
                >
                  <span className="truncate">{col.title}</span>
                  <span className="font-mono text-xs tabular-nums text-[var(--sf-text-muted)]">
                    {col.productCount}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>

      {/* Category Filter */}
      <div className="border-t border-[var(--sf-border-hairline)] pt-5 space-y-2.5">
        <p className="sf-kicker">Category</p>
        <div className="space-y-1.5 text-sm">
          <label className="flex items-center gap-2.5 cursor-pointer py-1">
            <input
              type="radio"
              name="category-filter"
              checked={selectedCategory === 'all'}
              onChange={() => updateFilterParams({ category: 'all', page: '1' })}
              className="accent-[var(--sf-accent-primary)]"
            />
            <span className="text-[var(--sf-text-secondary)]">All categories</span>
          </label>
          {(result?.availableCategories ?? []).map((cat) => (
            <label key={cat} className="flex items-center gap-2.5 cursor-pointer py-1">
              <input
                type="radio"
                name="category-filter"
                checked={selectedCategory === cat}
                onChange={() => updateFilterParams({ category: cat, page: '1' })}
                className="accent-[var(--sf-accent-primary)]"
              />
              <span className="text-[var(--sf-text-secondary)]">{cat}</span>
            </label>
          ))}
        </div>
      </div>

      {/* Price Range Filter */}
      <div className="border-t border-[var(--sf-border-hairline)] pt-5 space-y-2.5">
        <p className="sf-kicker">Price Bracket (GBP)</p>
        <div className="space-y-1.5 text-sm">
          {PRICE_OPTIONS.map((opt) => (
            <label
              key={opt.value}
              className="flex items-center gap-2.5 cursor-pointer py-1"
            >
              <input
                type="radio"
                name="price-filter"
                checked={priceRange === opt.value}
                onChange={() => updateFilterParams({ price: opt.value, page: '1' })}
                className="accent-[var(--sf-accent-primary)]"
              />
              <span className="text-[var(--sf-text-secondary)]">{opt.label}</span>
            </label>
          ))}
        </div>
      </div>

      {/* Availability Filter */}
      <div className="border-t border-[var(--sf-border-hairline)] pt-5 space-y-2.5">
        <p className="sf-kicker">Availability</p>
        <div className="space-y-1.5 text-sm">
          {AVAILABILITY_OPTIONS.map((opt) => (
            <label
              key={opt.value}
              className="flex items-center gap-2.5 cursor-pointer py-1"
            >
              <input
                type="radio"
                name="availability-filter"
                checked={availability === opt.value}
                onChange={() =>
                  updateFilterParams({ availability: opt.value, page: '1' })
                }
                className="accent-[var(--sf-accent-primary)]"
              />
              <span className="text-[var(--sf-text-secondary)]">{opt.label}</span>
            </label>
          ))}
        </div>
      </div>

      {hasActiveFilters ? (
        <div className="border-t border-[var(--sf-border-hairline)] pt-5">
          <Button variant="outline" size="sm" onClick={resetFilters} className="w-full">
            Reset Active Filters
          </Button>
        </div>
      ) : null}
    </div>
  );

  return (
    <div className="py-8 sm:py-12 lg:py-14">
      <Container className="space-y-8 lg:space-y-10">
        {/* Editorial Collection Header */}
        <section className="border-b border-[var(--sf-border-hairline)] pb-8">
          {activeCollection ? (
            <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-center">
              <div className="lg:col-span-7 space-y-3">
                <p className="sf-kicker">Department · Silly Farms UK</p>
                <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight text-[var(--sf-text-primary)]">
                  {activeCollection.title}
                </h1>
                <p className="max-w-2xl text-sm sm:text-base leading-relaxed text-[var(--sf-text-secondary)]">
                  {activeCollection.description}
                </p>
              </div>
              <div className="lg:col-span-5 overflow-hidden rounded-[var(--sf-radius-lg)] border border-[var(--sf-border-hairline)] bg-[var(--sf-bg-surface)]">
                <MediaFrame
                  src={activeCollection.imageUrl}
                  alt={activeCollection.imageAlt}
                  aspectClassName="aspect-[16/9]"
                />
              </div>
            </div>
          ) : (
            <div className="max-w-2xl space-y-3">
              <p className="sf-kicker">Storefront Catalogue</p>
              <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight text-[var(--sf-text-primary)]">
                All Collections
              </h1>
              <p className="text-sm sm:text-base leading-relaxed text-[var(--sf-text-secondary)]">
                Browse our British botanical, culinary pantry, and storage vessel departments. Only products with verified supplier records and approved compliance reviews appear here.
              </p>
            </div>
          )}
          <div className="mt-6">
            <QuickAnswer
              pageKey={slug ? `/collections/${slug}` : '/collections'}
              fallbackKey="/collections/all"
            />
          </div>
        </section>

        {/* Mobile Department Quick Tabs */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1 lg:hidden">
          <button
            type="button"
            onClick={() => handleCollectionSwitch('all')}
            className={`min-h-[40px] rounded-[var(--sf-radius-md)] px-4 text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
              activeCollectionSlug === 'all'
                ? 'bg-[var(--sf-accent-primary)] text-[var(--sf-text-inverse)]'
                : 'border border-[var(--sf-border-hairline)] bg-[var(--sf-bg-surface)] text-[var(--sf-text-secondary)]'
            }`}
          >
            All Collections
          </button>
          {collections.map((col) => {
            const active = activeCollectionSlug === col.slug;
            return (
              <button
                key={col.id}
                type="button"
                onClick={() => handleCollectionSwitch(col.slug)}
                className={`min-h-[40px] rounded-[var(--sf-radius-md)] px-4 text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  active
                    ? 'bg-[var(--sf-accent-primary)] text-[var(--sf-text-inverse)]'
                    : 'border border-[var(--sf-border-hairline)] bg-[var(--sf-bg-surface)] text-[var(--sf-text-secondary)]'
                }`}
              >
                {col.title}
              </button>
            );
          })}
        </div>

        {/* Wholesale Banner Strip */}
        <div className="flex flex-col gap-3 rounded-2xl border border-[#ffd875]/30 bg-[#ffd875]/10 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs sm:text-sm text-white/90">
            <strong className="text-[#ffd875]">Buying in bulk?</strong> Mix &amp; match{' '}
            {DEFAULT_WHOLESALE_CONFIG.moq}+ units and save up to{' '}
            {Math.max(...DEFAULT_WHOLESALE_CONFIG.tiers.map((t) => t.discountPercent))}% per unit with instant Proforma PDF invoices.
          </p>
          <Link
            to="/wholesale"
            className="inline-flex shrink-0 items-center gap-1.5 text-xs font-bold text-[#ffd875] underline underline-offset-4 hover:text-[#ffe59c]"
          >
            <span>See wholesale pricing →</span>
          </Link>
        </div>

        {/* Main 2-Column Layout (Desktop Sidebar + Product Grid) */}
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:gap-10">
          {/* Desktop Filter Sidebar */}
          <aside
            aria-label="Catalogue filters"
            className="hidden lg:block lg:col-span-3"
          >
            <div className="sticky top-24 rounded-[var(--sf-radius-lg)] border border-[var(--sf-border-hairline)] bg-[var(--sf-bg-surface)] p-5">
              {filterSidebarContent}
            </div>
          </aside>

          {/* Results Column */}
          <div className="lg:col-span-9 space-y-6">
            {/* Toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--sf-radius-lg)] border border-[var(--sf-border-hairline)] bg-[var(--sf-bg-surface)] px-4 py-3 sm:px-5">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setMobileFiltersOpen(true)}
                  className="inline-flex min-h-[40px] items-center gap-2 rounded-[var(--sf-radius-md)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-canvas)] px-3.5 text-xs font-medium text-[var(--sf-text-primary)] lg:hidden cursor-pointer"
                >
                  <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
                  <span>Filters</span>
                </button>

                <span className="text-xs font-medium text-[var(--sf-text-muted)] tabular-nums">
                  {loading
                    ? 'Loading catalogue...'
                    : `${result?.totalCount ?? 0} verified ${
                        result?.totalCount === 1 ? 'release' : 'releases'
                      }`}
                </span>
              </div>

              <div className="flex items-center gap-2.5">
                <label
                  htmlFor="collection-sort-select"
                  className="text-xs font-medium text-[var(--sf-text-muted)]"
                >
                  Sort
                </label>
                <select
                  id="collection-sort-select"
                  value={sortBy}
                  onChange={(e) =>
                    updateFilterParams({ sort: e.target.value, page: '1' })
                  }
                  className="min-h-[40px] rounded-[var(--sf-radius-md)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-canvas)] px-3 text-xs font-medium text-[var(--sf-text-primary)] focus:border-[var(--sf-accent-primary)] focus:outline-none"
                >
                  <option value="featured">Featured</option>
                  <option value="name-asc">Name: A to Z</option>
                  <option value="name-desc">Name: Z to A</option>
                  <option value="price-asc">Price: Low to High</option>
                  <option value="price-desc">Price: High to Low</option>
                </select>
              </div>
            </div>

            {/* Results State */}
            {error ? (
              <EmptyState
                title="Unable to Load Catalogue"
                description="There was a problem loading the public catalogue feed. Please try again or return home."
                action={
                  <Button variant="outline" onClick={() => window.location.reload()}>
                    Retry
                  </Button>
                }
              />
            ) : loading ? (
              <ProductGridSkeleton count={6} />
            ) : !result || result.items.length === 0 ? (
              <div className="space-y-8">
                <EmptyState
                  kicker="Compliance-First Publishing"
                  icon={<ShieldCheck className="h-5 w-5" aria-hidden="true" />}
                  title={
                    collectionNotFound
                      ? 'Department Not Found'
                      : hasActiveFilters
                      ? 'No Verified Releases Match Your Filters'
                      : activeCollection
                      ? `${activeCollection.title} — Awaiting Verified Releases`
                      : 'Catalogue Awaiting Verified Releases'
                  }
                  description={
                    collectionNotFound
                      ? 'The requested collection department does not exist. Select one of the prepared departments below.'
                      : hasActiveFilters
                      ? 'No approved public products match the current filter selection. Reset filters to view all published items.'
                      : 'In accordance with Silly Farms UK compliance governance, pending and unverified catalogue slots are not presented as live stock. Approved products will appear here once compliance sign-off completes.'
                  }
                  action={
                    <div className="flex flex-wrap justify-center gap-3">
                      {hasActiveFilters ? (
                        <Button variant="primary" onClick={resetFilters}>
                          Reset Filters
                        </Button>
                      ) : (
                        <Link
                          to="/about#compliance"
                          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-[var(--sf-radius-md)] bg-[var(--sf-accent-primary)] px-5 text-sm font-medium text-[var(--sf-text-inverse)] hover:bg-[var(--sf-accent-primary-hover)] transition-colors"
                        >
                          <span>Review Compliance Standards</span>
                          <ArrowRight className="h-4 w-4" aria-hidden="true" />
                        </Link>
                      )}
                      <Link
                        to="/contact"
                        className="inline-flex min-h-[44px] items-center justify-center rounded-[var(--sf-radius-md)] border border-[var(--sf-border-strong)] bg-[var(--sf-bg-surface)] px-5 text-sm font-medium text-[var(--sf-text-primary)] hover:bg-[var(--sf-bg-subtle)] transition-colors"
                      >
                        Supplier Enquiries
                      </Link>
                    </div>
                  }
                />

                {/* Department Overview Tiles when viewing All Collections */}
                {activeCollectionSlug === 'all' && collections.length > 0 ? (
                  <div className="space-y-4">
                    <h2 className="text-lg font-semibold text-[var(--sf-text-primary)]">
                      Prepared Departments
                    </h2>
                    <div className="grid grid-cols-1 gap-5 sm:grid-cols-3">
                      {collections.map((col) => (
                        <Link
                          key={col.id}
                          to={`/collections/${col.slug}`}
                          className="group overflow-hidden rounded-[var(--sf-radius-lg)] border border-[var(--sf-border-hairline)] bg-[var(--sf-bg-surface)] transition-colors hover:border-[var(--sf-border-strong)]"
                        >
                          <MediaFrame
                            src={col.imageUrl}
                            alt={col.imageAlt}
                            aspectClassName="aspect-[4/3]"
                            className="border-b border-[var(--sf-border-hairline)]"
                          />
                          <div className="p-4 space-y-1">
                            <h3 className="text-sm font-semibold text-[var(--sf-text-primary)] group-hover:text-[var(--sf-accent-primary)]">
                              {col.title}
                            </h3>
                            <p className="text-xs text-[var(--sf-text-muted)]">
                              {col.productCount} verified items
                            </p>
                          </div>
                        </Link>
                      ))}
                    </div>
                  </div>
                ) : null}
              </div>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-4 sm:gap-6 lg:grid-cols-3">
                  {result.items.map((product) => (
                    <ProductCard
                      key={product.id}
                      product={product}
                      compactMobile
                    />
                  ))}
                </div>

                {result.totalPages > 1 ? (
                  <nav
                    aria-label="Catalogue pagination"
                    className="flex items-center justify-between border-t border-[var(--sf-border-hairline)] pt-6"
                  >
                    <p className="text-xs text-[var(--sf-text-muted)] tabular-nums">
                      Page {result.page} of {result.totalPages} ({result.totalCount} total)
                    </p>
                    <div className="flex items-center gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={result.page <= 1}
                        onClick={() =>
                          updateFilterParams({
                            page: String(Math.max(1, result.page - 1)),
                          })
                        }
                      >
                        Previous
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={result.page >= result.totalPages}
                        onClick={() =>
                          updateFilterParams({
                            page: String(Math.min(result.totalPages, result.page + 1)),
                          })
                        }
                      >
                        Next
                      </Button>
                    </div>
                  </nav>
                ) : null}
              </>
            )}
          </div>
        </div>
      </Container>

      {/* Mobile Slide-Over Filter Drawer */}
      {mobileFiltersOpen ? (
        <div
          className="fixed inset-0 z-50 flex justify-start lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Catalogue filters"
        >
          <div
            className="fixed inset-0 bg-[#16211b]/50 backdrop-blur-[1px]"
            onClick={() => setMobileFiltersOpen(false)}
            aria-hidden="true"
          />
          <div className="relative z-10 flex h-full w-full max-w-xs flex-col bg-[var(--sf-bg-canvas)] border-r border-[var(--sf-border-hairline)] shadow-2xl">
            <div className="flex items-center justify-between border-b border-[var(--sf-border-hairline)] bg-[var(--sf-bg-surface)] px-5 py-4">
              <span className="text-base font-semibold text-[var(--sf-text-primary)]">
                Filter &amp; Refine
              </span>
              <button
                type="button"
                onClick={() => setMobileFiltersOpen(false)}
                aria-label="Close filters"
                className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-[var(--sf-radius-sm)] text-[var(--sf-text-secondary)] hover:bg-[var(--sf-bg-subtle)] cursor-pointer"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-5">{filterSidebarContent}</div>
            <div className="border-t border-[var(--sf-border-hairline)] bg-[var(--sf-bg-surface)] p-4">
              <Button
                variant="primary"
                className="w-full"
                onClick={() => setMobileFiltersOpen(false)}
              >
                Apply Filters
              </Button>
            </div>
          </div>
        </div>
      ) : null}

      <QuestionFaqSection
        pageKey={slug ? `/collections/${slug}` : '/collections/all'}
        fallbackKey="/collections/all"
        heading={
          activeCollection
            ? `${activeCollection.title}: Questions & Answers`
            : 'Collection Questions & Answers'
        }
      />
    </div>
  );
}
