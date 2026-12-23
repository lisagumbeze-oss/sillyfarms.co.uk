import { Router } from 'express';
import { getServerEnv } from '../config/env.ts';
import { getPublicSitemapEntries } from '../services/catalogue/publicCatalogueService.ts';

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
    '',
    `Sitemap: ${env.appUrl}/sitemap.xml`,
  ];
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
    res.setHeader('Cache-Control', 'public, max-age=30, stale-while-revalidate=60');
  } catch {
    res.setHeader('Cache-Control', 'no-store');
  }

  const allUrls = [...staticRoutes, ...collectionRoutes, ...productRoutes];

  const xmlEntries = allUrls
    .map(
      (item) =>
        `  <url>\n    <loc>${escapeXml(`${baseUrl}${item.path}`)}</loc>\n    <lastmod>${todayIso}</lastmod>\n    <changefreq>${item.changefreq}</changefreq>\n    <priority>${item.priority}</priority>\n  </url>`
    )
    .join('\n');

  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${xmlEntries}\n</urlset>\n`;

  res.type('application/xml').send(xml);
});
