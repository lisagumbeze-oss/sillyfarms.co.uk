import { ArrowRight, Calendar, ChevronDown, Clock, ExternalLink, ShieldCheck } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import rawBlogPosts from '../../seo/blog-posts.json' with { type: 'json' };
import { Container } from '../components/ui/Container.tsx';
import { STORE_CONFIG } from '../config/store.ts';
import { useDocumentMeta } from '../hooks/useDocumentMeta.ts';

interface BlogPostFull {
  readonly slug: string;
  readonly title: string;
  readonly metaDescription: string;
  readonly excerpt: string;
  readonly category: string;
  readonly keyword: string;
  readonly targetPage: string;
  readonly author: {
    readonly name: string;
    readonly role: string;
    readonly bio: string;
    readonly url: string;
  };
  readonly datePublished: string;
  readonly dateModified: string;
  readonly readingTimeMinutes: number;
  readonly featuredImage: {
    readonly url: string;
    readonly alt: string;
    readonly width: number;
    readonly height: number;
  };
  readonly inPostImages: readonly {
    readonly url: string;
    readonly alt: string;
    readonly width: number;
    readonly height: number;
    readonly caption?: string;
  }[];
  readonly quickAnswer: {
    readonly question: string;
    readonly answer: string;
  };
  readonly sections: readonly {
    readonly heading: string;
    readonly body: string;
  }[];
  readonly faq: readonly {
    readonly question: string;
    readonly answer: string;
  }[];
  readonly internalLinks: readonly {
    readonly target: string;
    readonly anchor: string;
  }[];
  readonly outboundSources: readonly {
    readonly url: string;
    readonly label: string;
  }[];
  readonly aiAssisted: boolean;
  readonly relatedSlugs: readonly string[];
}

const POSTS = (rawBlogPosts as { posts: readonly BlogPostFull[] }).posts;

export function BlogPostPage() {
  const { slug } = useParams<{ slug: string }>();
  const post = POSTS.find((p) => p.slug === slug);

  useDocumentMeta({
    title: post ? `${post.title} | Silly Farms UK` : 'Article Not Found | Silly Farms UK',
    description: post?.metaDescription ?? 'Requested Silly Farms UK journal article could not be found.',
    canonicalPath: post ? `/blog/${post.slug}` : '/blog',
    ogType: 'article',
    ogImage: post ? `${STORE_CONFIG.baseUrl}${post.featuredImage.url}` : undefined,
    structuredData: post
      ? {
          '@context': 'https://schema.org',
          '@graph': [
            {
              '@type': 'BlogPosting',
              headline: post.title,
              description: post.metaDescription,
              image: `${STORE_CONFIG.baseUrl}${post.featuredImage.url}`,
              datePublished: post.datePublished,
              dateModified: post.dateModified,
              author: {
                '@type': 'Organization',
                name: post.author.name,
                url: `${STORE_CONFIG.baseUrl}${post.author.url}`,
              },
              publisher: {
                '@type': 'Organization',
                name: STORE_CONFIG.name,
                url: STORE_CONFIG.baseUrl,
              },
              mainEntityOfPage: `${STORE_CONFIG.baseUrl}/blog/${post.slug}`,
            },
            {
              '@type': 'BreadcrumbList',
              itemListElement: [
                { '@type': 'ListItem', position: 1, name: 'Home', item: STORE_CONFIG.baseUrl },
                { '@type': 'ListItem', position: 2, name: 'Blog', item: `${STORE_CONFIG.baseUrl}/blog` },
                { '@type': 'ListItem', position: 3, name: post.title, item: `${STORE_CONFIG.baseUrl}/blog/${post.slug}` },
              ],
            },
            {
              '@type': 'FAQPage',
              mainEntity: [
                {
                  '@type': 'Question',
                  name: post.quickAnswer.question,
                  acceptedAnswer: { '@type': 'Answer', text: post.quickAnswer.answer },
                },
                ...post.faq.map((f) => ({
                  '@type': 'Question',
                  name: f.question,
                  acceptedAnswer: { '@type': 'Answer', text: f.answer },
                })),
              ],
            },
          ],
        }
      : undefined,
  });

  if (!post) {
    return (
      <div className="bg-black py-16 text-white">
        <Container className="max-w-3xl space-y-4">
          <h1 className="font-anton text-4xl">Article Not Found</h1>
          <p className="text-sm text-white/70">
            The requested guide could not be located. Browse our latest UK guides below.
          </p>
          <Link
            to="/blog"
            className="inline-flex rounded-full bg-[#ffd875] px-5 py-2.5 text-xs font-bold text-black"
          >
            Back to Silly Farms UK Blog
          </Link>
        </Container>
      </div>
    );
  }

  const related = POSTS.filter((p) => post.relatedSlugs.includes(p.slug));

  return (
    <article className="bg-black py-12 lg:py-16 text-white">
      <Container className="max-w-4xl space-y-10">
        <header className="space-y-5 border-b border-white/12 pb-8">
          <nav aria-label="Breadcrumb" className="text-xs text-white/50 space-x-2">
            <Link to="/" className="hover:text-white">
              Home
            </Link>
            <span>/</span>
            <Link to="/blog" className="hover:text-white">
              Blog
            </Link>
            <span>/</span>
            <span className="text-white">{post.title}</span>
          </nav>

          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#ffd875]">
            {post.category}
          </p>

          <h1 className="font-anton text-3xl sm:text-5xl leading-tight text-white">
            {post.title}
          </h1>

          <div className="flex flex-wrap items-center gap-4 text-xs text-white/65">
            <Link to={post.author.url} className="font-semibold text-white hover:text-[#ffd875]">
              {post.author.name}
            </Link>
            <span className="inline-flex items-center gap-1">
              <Calendar className="h-3.5 w-3.5 text-[#ffd875]" aria-hidden="true" />
              Published {post.datePublished.slice(0, 10)}
            </span>
            <span className="inline-flex items-center gap-1">
              <Clock className="h-3.5 w-3.5 text-[#ffd875]" aria-hidden="true" />
              {post.readingTimeMinutes} min read
            </span>
          </div>

          <section
            data-qa-auto="1"
            aria-label="Quick answer"
            className="quick-answer rounded-2xl border border-white/12 border-l-4 border-l-[#ffd875] bg-[#0d0d0d] px-5 py-4 sm:px-6"
          >
            <h2 className="text-sm sm:text-base font-semibold text-white">
              <span className="text-[#ffd875]">Quick answer:</span> {post.quickAnswer.question}
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-white/80">
              {post.quickAnswer.answer}{' '}
              <Link to={post.targetPage} className="font-semibold text-[#ffd875] hover:underline">
                Explore {post.keyword} →
              </Link>
            </p>
          </section>
        </header>

        <div className="overflow-hidden rounded-2xl border border-white/12 bg-[#0d0d0d]">
          <img
            src={post.featuredImage.url}
            alt={post.featuredImage.alt}
            width={post.featuredImage.width}
            height={post.featuredImage.height}
            fetchPriority="high"
            className="h-auto w-full object-cover"
          />
        </div>

        {/* Table of Contents */}
        <nav
          aria-label="Table of contents"
          className="rounded-2xl border border-white/12 bg-[#0d0d0d] p-5 space-y-2.5"
        >
          <p className="text-xs font-bold uppercase tracking-wider text-[#ffd875]">
            In This Guide
          </p>
          <ol className="space-y-1.5 text-sm text-white/80 list-decimal list-inside">
            {post.sections.map((sec, idx) => (
              <li key={idx}>
                <a href={`#sec-${idx}`} className="hover:text-[#ffd875]">
                  {sec.heading}
                </a>
              </li>
            ))}
          </ol>
        </nav>

        {/* Body Sections */}
        <div className="space-y-8">
          {post.sections.map((sec, idx) => (
            <section key={idx} id={`sec-${idx}`} className="space-y-3 scroll-mt-24">
              <h2 className="font-anton text-2xl sm:text-3xl text-white">
                {sec.heading}
              </h2>
              <p className="text-base leading-relaxed text-white/80">{sec.body}</p>
              {idx === 1 && post.inPostImages[0] ? (
                <figure className="mt-4 overflow-hidden rounded-2xl border border-white/12 bg-[#0d0d0d]">
                  <img
                    src={post.inPostImages[0].url}
                    alt={post.inPostImages[0].alt}
                    width={post.inPostImages[0].width}
                    height={post.inPostImages[0].height}
                    loading="lazy"
                    className="h-auto w-full object-cover"
                  />
                  {post.inPostImages[0].caption ? (
                    <figcaption className="px-4 py-2.5 text-xs text-white/60">
                      {post.inPostImages[0].caption}
                    </figcaption>
                  ) : null}
                </figure>
              ) : null}
            </section>
          ))}
        </div>

        {/* CTA Module */}
        <section className="rounded-2xl border border-[#ffd875]/40 bg-[#171306] p-6 sm:p-8 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <p className="text-xs font-bold uppercase tracking-wider text-[#ffd875]">
              Ready to Browse?
            </p>
            <h2 className="font-anton text-2xl text-white">
              Shop {post.keyword} in GBP (£)
            </h2>
            <p className="text-xs text-white/75">
              £100+ min order · 5% off with Crypto · Free UK delivery £300+
            </p>
          </div>
          <Link
            to={post.targetPage}
            className="sf-btn-press inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#ffd875] px-6 text-sm font-bold text-black hover:bg-[#ffe59c] shrink-0"
          >
            <span>Open Collection</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </section>

        {/* Post FAQ */}
        <section className="space-y-4">
          <h2 className="font-anton text-2xl sm:text-3xl text-white">
            Frequently Asked Questions
          </h2>
          <div className="divide-y divide-white/12 rounded-2xl border border-white/12 bg-[#0d0d0d]">
            {post.faq.map((f, idx) => (
              <details key={idx} open={idx === 0} className="group px-5 py-4">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-sm sm:text-base font-semibold text-white marker:content-none">
                  <span>{f.question}</span>
                  <ChevronDown className="h-4 w-4 text-[#ffd875] transition-transform group-open:rotate-180" />
                </summary>
                <p className="mt-2.5 text-sm leading-relaxed text-white/75">{f.answer}</p>
              </details>
            ))}
          </div>
        </section>

        {/* Sources & Editorial Note */}
        <section className="rounded-2xl border border-white/12 bg-[#0d0d0d] p-6 space-y-3 text-xs text-white/70">
          <p className="inline-flex items-center gap-1.5 font-semibold text-white">
            <ShieldCheck className="h-4 w-4 text-[#ffd875]" aria-hidden="true" />
            <span>Sources &amp; Editorial Standards</span>
          </p>
          <p>{post.author.bio}</p>
          {post.aiAssisted ? (
            <p className="text-white/55">
              Editorial disclosure: Drafted with AI assistance and grounded strictly in verified Silly Farms UK catalogue &amp; policy facts.
            </p>
          ) : null}
          <div className="flex flex-wrap gap-4 pt-1">
            {post.outboundSources.map((src) => (
              <a
                key={src.url}
                href={src.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[#ffd875] hover:underline"
              >
                <span>{src.label}</span>
                <ExternalLink className="h-3 w-3" aria-hidden="true" />
              </a>
            ))}
          </div>
        </section>

        {/* Related Posts */}
        {related.length > 0 ? (
          <section className="space-y-4 border-t border-white/12 pt-8">
            <h2 className="font-anton text-2xl text-white">Related Guides</h2>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {related.map((rel) => (
                <Link
                  key={rel.slug}
                  to={`/blog/${rel.slug}`}
                  className="rounded-xl border border-white/12 bg-[#0d0d0d] p-4 hover:border-[#ffd875]/50 transition-colors"
                >
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[#ffd875]">
                    {rel.category}
                  </p>
                  <p className="mt-1 text-sm font-semibold text-white">{rel.title}</p>
                </Link>
              ))}
            </div>
          </section>
        ) : null}
      </Container>
    </article>
  );
}
