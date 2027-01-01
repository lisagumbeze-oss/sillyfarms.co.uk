import fs from 'node:fs';
import path from 'node:path';
import { Router } from 'express';
import { getServerEnv } from '../config/env.ts';
import { getPublicSitemapEntries } from '../services/catalogue/publicCatalogueService.ts';

interface BlogSitemapPost {
  slug: string;
  title: string;
  metaDescription: string;
  datePublished: string;
  dateModified: string;
}

function readPublishedBlogPosts(): BlogSitemapPost[] {
  try {
    const filePath = path.join(process.cwd(), 'seo', 'blog-posts.json');
    if (!fs.existsSync(filePath)) return [];
    const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8')) as { posts?: BlogSitemapPost[] };
    return parsed.posts ?? [];
  } catch {
    return [];
  }
}

export const seoRouter = Router();

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

seoRouter.get('/robots.txt', (_req, res) => {
  const env = getServerEnv();
  const lines = [
    '# Search & AI Retrieval Crawlers (Allowed)',
    'User-agent: Googlebot',
    'Allow: /',
    '',
    'User-agent: Bingbot',
    'Allow: /',
    '',
    'User-agent: OAI-SearchBot',
    'Allow: /',
    '',
    'User-agent: ChatGPT-User',
    'Allow: /',
    '',
    'User-agent: PerplexityBot',
    'Allow: /',
    '',
    'User-agent: Perplexity-User',
    'Allow: /',
    '',
    'User-agent: Claude-SearchBot',
    'Allow: /',
    '',
    'User-agent: Claude-User',
    'Allow: /',
    '',
    '# Default Rule',
    'User-agent: *',
    'Allow: /',
    'Disallow: /admin/',
    'Disallow: /api/',
    'Disallow: /checkout',
    'Disallow: /contact/whatsapp',
    'Disallow: /contact/telegram',
    '',
    `Sitemap: ${env.appUrl}/sitemap.xml`,
  ];
  res.setHeader('Cache-Control', 'public, s-maxage=3600, stale-while-revalidate=86400');
  res.type('text/plain').send(`${lines.join('\n')}\n`);
});

seoRouter.get('/sitemap.xml', async (_req, res) => {
  const env = getServerEnv();
  const baseUrl = env.appUrl;
  const todayIso = new Date().toISOString().slice(0, 10);

  const staticRoutes = [
    { path: '/', priority: '1.0', changefreq: 'daily' },
    { path: '/collections', priority: '0.9', changefreq: 'weekly' },
    { path: '/deals', priority: '0.9', changefreq: 'weekly' },
    { path: '/wholesale', priority: '0.9', changefreq: 'weekly' },
    { path: '/how-to-pay-with-crypto', priority: '0.8', changefreq: 'monthly' },
    { path: '/blog', priority: '0.8', changefreq: 'weekly' },
    { path: '/pages/coas', priority: '0.8', changefreq: 'weekly' },
    { path: '/about', priority: '0.7', changefreq: 'monthly' },
    { path: '/contact', priority: '0.6', changefreq: 'monthly' },
    { path: '/policies/shipping-policy', priority: '0.4', changefreq: 'monthly' },
    { path: '/policies/refund-policy', priority: '0.4', changefreq: 'monthly' },
    { path: '/policies/privacy-policy', priority: '0.4', changefreq: 'monthly' },
    { path: '/policies/terms-of-service', priority: '0.4', changefreq: 'monthly' },
  ];

  let collectionRoutes: { path: string; priority: string; changefreq: string }[] = [];
  let productRoutes: { path: string; priority: string; changefreq: string }[] = [];

  try {
    const entries = await getPublicSitemapEntries();
    collectionRoutes = entries.collectionSlugs.map((slug) => ({
      path: `/collections/${encodeURIComponent(slug)}`,
      priority: '0.8',
      changefreq: 'weekly',
    }));
    productRoutes = entries.productSlugs.map((slug) => ({
      path: `/products/${encodeURIComponent(slug)}`,
      priority: '0.8',
      changefreq: 'weekly',
    }));
    res.setHeader('Cache-Control', 'public, s-maxage=3600, stale-while-revalidate=86400');
  } catch {
    res.setHeader('Cache-Control', 'no-store');
  }

  const blogRoutes = readPublishedBlogPosts().map((p) => ({
    path: `/blog/${encodeURIComponent(p.slug)}`,
    priority: '0.7',
    changefreq: 'monthly',
  }));

  const allUrls = [...staticRoutes, ...collectionRoutes, ...productRoutes, ...blogRoutes];

  const xmlEntries = allUrls
    .map(
      (item) =>
        `  <url>\n    <loc>${escapeXml(`${baseUrl}${item.path}`)}</loc>\n    <lastmod>${todayIso}</lastmod>\n    <changefreq>${item.changefreq}</changefreq>\n    <priority>${item.priority}</priority>\n  </url>`
    )
    .join('\n');

  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${xmlEntries}\n</urlset>\n`;

  res.type('application/xml').send(xml);
});

seoRouter.get('/rss.xml', (_req, res) => {
  const env = getServerEnv();
  const baseUrl = env.appUrl;
  const posts = readPublishedBlogPosts();

  const itemsXml = posts
    .map(
      (p) => `    <item>
      <title>${escapeXml(p.title)}</title>
      <link>${escapeXml(`${baseUrl}/blog/${p.slug}`)}</link>
      <guid>${escapeXml(`${baseUrl}/blog/${p.slug}`)}</guid>
      <pubDate>${new Date(p.datePublished).toUTCString()}</pubDate>
      <description>${escapeXml(p.metaDescription)}</description>
    </item>`
    )
    .join('\n');

  const rss = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
  <channel>
    <title>Silly Farms UK Journal</title>
    <link>${escapeXml(`${baseUrl}/blog`)}</link>
    <description>UK mushroom chocolate, gummies, Silly Tabs, COA lab reports, and ordering guides.</description>
    <language>en-gb</language>
${itemsXml}
  </channel>
</rss>
`;
  res.setHeader('Cache-Control', 'public, s-maxage=3600, stale-while-revalidate=86400');
  res.type('application/rss+xml').send(rss);
});
