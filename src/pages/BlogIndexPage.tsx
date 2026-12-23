import { useMemo, useState } from 'react';
import { ArrowRight, BookOpen, Calendar, Clock } from 'lucide-react';
import { Link } from 'react-router-dom';
import rawBlogPosts from '../../seo/blog-posts.json' with { type: 'json' };
import { Container } from '../components/ui/Container.tsx';
import { STORE_CONFIG } from '../config/store.ts';
import { useDocumentMeta } from '../hooks/useDocumentMeta.ts';

interface BlogPostItem {
  readonly slug: string;
  readonly title: string;
  readonly metaDescription: string;
  readonly excerpt: string;
  readonly category: string;
  readonly keyword: string;
  readonly datePublished: string;
  readonly readingTimeMinutes: number;
  readonly featuredImage: {
    readonly url: string;
    readonly alt: string;
    readonly width: number;
    readonly height: number;
  };
}

const POSTS = (rawBlogPosts as { posts: readonly BlogPostItem[] }).posts;

export function BlogIndexPage() {
  const [category, setCategory] = useState<string>('All');

  useDocumentMeta({
    title: 'Silly Farms UK Journal & Guides | Mushroom Chocolate, Gummies & COAs',
    description:
      'Read Silly Farms UK buying guides, lab report (COA) explainers, Mix & Match bundle tips, and UK crypto/shipping guides.',
    canonicalPath: '/blog',
    structuredData: {
      '@context': 'https://schema.org',
      '@type': 'Blog',
      name: `${STORE_CONFIG.name} Journal`,
      url: `${STORE_CONFIG.baseUrl}/blog`,
    },
  });

  const categories = useMemo(() => {
    const set = new Set(POSTS.map((p) => p.category));
    return ['All', ...Array.from(set)];
  }, []);

  const filtered = useMemo(() => {
    if (category === 'All') return POSTS;
    return POSTS.filter((p) => p.category === category);
  }, [category]);

  return (
    <div className="bg-black py-12 lg:py-16 text-white">
      <Container className="space-y-10">
        <header className="space-y-4 border-b border-white/12 pb-8">
          <nav aria-label="Breadcrumb" className="text-xs text-white/50 space-x-2">
            <Link to="/" className="hover:text-white">
              Home
            </Link>
            <span>/</span>
            <span className="text-white">Blog</span>
          </nav>
          <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.16em] text-[#ffd875]">
            <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Editorial &amp; Buyer Guides</span>
          </p>
          <h1 className="font-anton text-4xl sm:text-5xl text-white">
            Silly Farms UK Journal
          </h1>
          <p className="max-w-2xl text-sm sm:text-base leading-relaxed text-white/75">
            Grounded UK buying guides, Certificate of Analysis (COA) explainers, wholesale pricing breakdowns, and crypto checkout tips.
          </p>

          <div className="flex flex-wrap items-center gap-2 pt-2">
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`rounded-full px-4 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                  category === cat
                    ? 'bg-[#ffd875] text-black'
                    : 'border border-white/15 bg-[#121212] text-white/80 hover:border-white/40'
                }`}
              >
                {cat}
              </button>
            ))}
            <a
              href="/rss.xml"
              className="ml-auto text-xs font-semibold text-[#ffd875] hover:underline underline-offset-4"
            >
              RSS Feed ↗
            </a>
          </div>
        </header>

        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
          {filtered.map((post) => (
            <article
              key={post.slug}
              className="flex flex-col overflow-hidden rounded-2xl border border-white/12 bg-[#0d0d0d] transition-colors hover:border-[#ffd875]/50"
            >
              <Link to={`/blog/${post.slug}`} className="block aspect-[16/9] overflow-hidden bg-black">
                <img
                  src={post.featuredImage.url}
                  alt={post.featuredImage.alt}
                  width={post.featuredImage.width}
                  height={post.featuredImage.height}
                  loading="lazy"
                  className="h-full w-full object-cover transition-transform duration-300 hover:scale-[1.03]"
                />
              </Link>
              <div className="flex flex-1 flex-col justify-between p-6 space-y-4">
                <div className="space-y-2.5">
                  <div className="flex items-center gap-3 text-[11px] text-white/55">
                    <span className="font-semibold uppercase tracking-wider text-[#ffd875]">
                      {post.category}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="h-3 w-3" aria-hidden="true" />
                      {post.datePublished.slice(0, 10)}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3 w-3" aria-hidden="true" />
                      {post.readingTimeMinutes} min read
                    </span>
                  </div>
                  <h2 className="text-lg font-semibold leading-snug text-white">
                    <Link to={`/blog/${post.slug}`} className="hover:text-[#ffd875]">
                      {post.title}
                    </Link>
                  </h2>
                  <p className="text-sm leading-relaxed text-white/70 line-clamp-3">
                    {post.excerpt}
                  </p>
                </div>

                <Link
                  to={`/blog/${post.slug}`}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#ffd875] hover:underline underline-offset-4"
                >
                  <span>Read full guide</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>
            </article>
          ))}
        </div>
      </Container>
    </div>
  );
}
