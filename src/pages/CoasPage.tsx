import { useMemo, useState } from 'react';
import { ExternalLink, FileCheck2, Search } from 'lucide-react';
import { Link } from 'react-router-dom';
import { QuestionFaqSection } from '../components/seo/QuestionFaqSection.tsx';
import { QuickAnswer } from '../components/seo/QuickAnswer.tsx';
import { Container } from '../components/ui/Container.tsx';
import { REFERENCE_COAS } from '../data/referenceContent.ts';
import { useDocumentMeta } from '../hooks/useDocumentMeta.ts';
import { useScrollReveal } from '../hooks/useScrollReveal.ts';

type CoaCategoryFilter = 'All' | 'Chocolates' | 'Tablets' | 'Gummies';

export function CoasPage() {
  const [filter, setFilter] = useState<CoaCategoryFilter>('All');
  const [query, setQuery] = useState('');

  useScrollReveal([filter, query]);

  useDocumentMeta({
    title: 'Lab Reports (COAs): How We Test & Verify',
    description:
      'Certificates of Analysis (COAs) and independent lab test PDFs for Silly Farms UK mushroom chocolate bars, gummies, and Silly Tabs.',
    canonicalPath: '/pages/coas',
  });

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return REFERENCE_COAS.filter((item) => {
      if (filter !== 'All' && item.category !== filter) return false;
      if (q && !item.title.toLowerCase().includes(q) && !item.category.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [filter, query]);

  const groups: ('Chocolates' | 'Tablets' | 'Gummies')[] = ['Chocolates', 'Tablets', 'Gummies'];

  return (
    <div className="bg-black py-12 lg:py-16 text-white">
      <Container className="space-y-10">
        <div className="space-y-4 border-b border-white/12 pb-8">
          <nav aria-label="Breadcrumb" className="text-xs text-white/50 space-x-2">
            <Link to="/" className="hover:text-white">
              Home
            </Link>
            <span>/</span>
            <span className="text-white">COA&apos;s</span>
          </nav>

          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#ffd875]">
            Independent Testing
          </p>
          <h1 className="font-anton text-4xl sm:text-5xl text-white">
            Product COAs &amp; Lab Reports
          </h1>
          <p className="max-w-2xl text-sm sm:text-base leading-relaxed text-white/70">
            Browse Certificates of Analysis (COAs) for all 25 Silly Farms chocolate bars, Silly Tabs, and gummies.
          </p>

          <QuickAnswer pageKey="/pages/coas" />

          <div className="flex flex-col gap-3 pt-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap gap-2">
              {(['All', 'Chocolates', 'Tablets', 'Gummies'] as const).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setFilter(cat)}
                  className={`rounded-full px-4 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                    filter === cat
                      ? 'bg-[#ffd875] text-black'
                      : 'border border-white/15 bg-[#121212] text-white/80 hover:border-white/40'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            <div className="relative w-full sm:w-72">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-white/45" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search flavor..."
                className="min-h-[42px] w-full rounded-full border border-white/20 bg-[#121212] pl-10 pr-4 text-sm text-white placeholder:text-white/45 focus:border-[#ffd875] focus:outline-none"
              />
            </div>
          </div>
        </div>

        <div className="space-y-12">
          {groups.map((group) => {
            const items = filtered.filter((i) => i.category === group);
            if (items.length === 0) return null;
            return (
              <section key={group} className="space-y-5">
                <div className="flex items-center justify-between border-b border-white/10 pb-2">
                  <h2 className="font-anton text-2xl sm:text-3xl text-white">{group}</h2>
                  <span className="font-mono text-xs text-white/50">{items.length} reports</span>
                </div>

                <div data-stagger className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {items.map((coa) => (
                    <div
                      key={`${coa.category}-${coa.title}`}
                      className="flex items-center justify-between gap-4 rounded-2xl border border-white/12 bg-[#101010] p-5 hover:border-[#ffd875]/50 transition-colors"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-2">
                          <FileCheck2 className="h-4 w-4 shrink-0 text-[#ffd875]" aria-hidden="true" />
                          <Link
                            to={`/products/${coa.productSlug}`}
                            className="truncate text-sm font-bold text-white hover:text-[#ffd875]"
                          >
                            {coa.title}
                          </Link>
                        </div>
                        <p className="text-xs text-white/50">{coa.category} · Certificate of Analysis</p>
                      </div>

                      <a
                        href={coa.pdfUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[#ffd875] px-4 py-2 text-xs font-semibold text-black hover:bg-[#ffe59c] transition-colors"
                      >
                        <span>View COA</span>
                        <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                      </a>
                    </div>
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      </Container>

      <div className="mt-12">
        <QuestionFaqSection
          pageKey="/pages/coas"
          heading="How Silly Farms UK lab testing works"
        />
      </div>
    </div>
  );
}
