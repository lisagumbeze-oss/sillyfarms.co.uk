import { useEffect, useState } from 'react';
import { ArrowRight, Search } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { ContactChannelButtons } from '../components/contact/ContactChannelButtons.tsx';
import { Button } from '../components/ui/Button.tsx';
import { Container } from '../components/ui/Container.tsx';
import { EmptyState } from '../components/ui/EmptyState.tsx';
import { ProductGridSkeleton } from '../components/ui/Skeleton.tsx';
import { ProductCard } from '../features/catalogue/ProductCard.tsx';
import { SearchBar } from '../features/search/SearchBar.tsx';
import { useDocumentMeta } from '../hooks/useDocumentMeta.ts';
import { commerceProvider } from '../services/commerce/index.ts';
import type { CollectionWithCount } from '../types/collection.ts';
import type { Product } from '../types/product.ts';

export function SearchPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const activeQuery = searchParams.get('q') ?? '';
  const [inputValue, setInputValue] = useState(activeQuery);
  const [results, setResults] = useState<readonly Product[]>([]);
  const [collections, setCollections] = useState<readonly CollectionWithCount[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  useDocumentMeta({
    title: activeQuery
      ? `Search "${activeQuery}" | Silly Farms UK`
      : 'Search Storefront | Silly Farms UK',
    description:
      'Search Silly Farms UK mushroom chocolate bars, gummies, Silly Tabs, clothing, and SKUs.',
    canonicalPath: '/search',
  });

  useEffect(() => {
    commerceProvider.listCollections().then(setCollections).catch(() => {});
  }, []);

  useEffect(() => {
    setInputValue(activeQuery);
    let mounted = true;
    setLoading(true);
    setError(false);

    commerceProvider
      .listProducts({ query: activeQuery, page: 1, pageSize: 12 })
      .then((res) => {
        if (mounted) {
          setResults(res.items);
        }
      })
      .catch(() => {
        if (mounted) setError(true);
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });

    return () => {
      mounted = false;
    };
  }, [activeQuery]);

  const handleSearchSubmit = (nextQuery: string) => {
    const trimmed = nextQuery.trim();
    if (trimmed) {
      setSearchParams({ q: trimmed });
    } else {
      setSearchParams({});
    }
  };

  const clearSearch = () => {
    setInputValue('');
    setSearchParams({});
  };

  return (
    <div className="py-12 lg:py-16">
      <Container className="space-y-8">
        <div className="max-w-2xl space-y-3">
          <p className="sf-kicker">Catalogue Search</p>
          <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight text-[var(--sf-text-primary)]">
            Search the Storefront
          </h1>
          <p className="text-sm sm:text-base leading-relaxed text-[var(--sf-text-secondary)]">
            Search Silly Farms UK mushroom chocolate bars, gummies, Silly Tabs, clothing, or SKUs.
          </p>
        </div>

        <div className="max-w-2xl space-y-3">
          <SearchBar
            value={inputValue}
            onChange={setInputValue}
            onSubmit={handleSearchSubmit}
            onClear={clearSearch}
          />

          {collections.length > 0 ? (
            <div className="flex flex-wrap items-center gap-2 pt-1 text-xs">
              <span className="text-[var(--sf-text-muted)]">Departments:</span>
              {collections.map((col) => (
                <Link
                  key={col.id}
                  to={`/collections/${col.slug}`}
                  className="inline-flex items-center gap-1 rounded-[var(--sf-radius-sm)] border border-[var(--sf-border-hairline)] bg-[var(--sf-bg-surface)] px-2.5 py-1 font-medium text-[var(--sf-text-secondary)] hover:border-[var(--sf-border-strong)] hover:text-[var(--sf-text-primary)] transition-colors"
                >
                  <span>{col.title}</span>
                </Link>
              ))}
            </div>
          ) : null}
        </div>

        <div className="border-t border-[var(--sf-border-hairline)] pt-8">
          {error ? (
            <EmptyState
              title="Search Temporarily Unavailable"
              description="We could not complete your search request right now. Please try again."
              action={
                <Button variant="outline" onClick={clearSearch}>
                  Reset Search
                </Button>
              }
            />
          ) : loading ? (
            <ProductGridSkeleton count={3} />
          ) : results.length === 0 ? (
            <EmptyState
              icon={<Search className="h-5 w-5" aria-hidden="true" />}
              title={
                activeQuery
                  ? `No verified results for "${activeQuery}"`
                  : 'No Verified Releases Published Yet'
              }
              description={
                activeQuery
                  ? 'No approved public listings matched your query. Try clearing the search or browsing our prepared departments.'
                  : 'All catalogue items are currently awaiting compliance verification before public release. Browse our departments or review our publication standards.'
              }
              action={
                <div className="flex flex-col items-center gap-4">
                  <div className="flex flex-wrap justify-center gap-3">
                    {activeQuery ? (
                      <Button variant="outline" onClick={clearSearch}>
                        Clear Search
                      </Button>
                    ) : null}
                    <Link
                      to="/collections"
                      className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-[var(--sf-radius-md)] bg-[var(--sf-accent-primary)] px-5 text-sm font-medium text-[var(--sf-text-inverse)] hover:bg-[var(--sf-accent-primary-hover)] transition-colors"
                    >
                      <span>Browse Departments</span>
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </Link>
                  </div>
                  <div className="flex items-center gap-3 pt-1">
                    <span className="text-xs text-[var(--sf-text-muted)]">Can&apos;t find it? Ask our team:</span>
                    <ContactChannelButtons
                      variant="card"
                      location="search_empty"
                      pageType="search"
                      linkParams={{
                        context: 'search',
                        path: '/search',
                        pageTitle: activeQuery ? `Search: ${activeQuery}` : 'Storefront Search',
                      }}
                    />
                  </div>
                </div>
              }
            />
          ) : (
            <div className="space-y-6">
              <p className="text-xs text-[var(--sf-text-muted)] tabular-nums">
                {activeQuery
                  ? `Showing ${results.length} verified results for "${activeQuery}"`
                  : `Showing ${results.length} verified releases`}
              </p>
              <div className="grid grid-cols-2 gap-4 sm:gap-6 lg:grid-cols-3">
                {results.map((product) => (
                  <ProductCard key={product.id} product={product} compactMobile />
                ))}
              </div>
            </div>
          )}
        </div>
      </Container>
    </div>
  );
}
