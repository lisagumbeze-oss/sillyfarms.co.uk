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
  res.type('text/plain').send(
    `User-agent: *\nAllow: /\nDisallow: /admin/\nDisallow: /api/\n\nSitemap: ${env.appUrl}/sitemap.xml\n`
  );
});

seoRouter.get('/sitemap.xml', async (_req, res) => {
  const env = getServerEnv();
  const baseUrl = env.appUrl;

  const staticRoutes = [
    '/',
    '/collections',
    '/deals',
    '/wholesale',
    '/how-to-pay-with-crypto',
    '/about',
    '/contact',
    '/search',
  ];

  let collectionRoutes: string[] = [];
  let productRoutes: string[] = [];

  try {
    const entries = await getPublicSitemapEntries();
    collectionRoutes = entries.collectionSlugs.map(
      (slug) => `/collections/${encodeURIComponent(slug)}`
    );
    productRoutes = entries.productSlugs.map(
      (slug) => `/products/${encodeURIComponent(slug)}`
    );
    res.setHeader('Cache-Control', 'public, max-age=30, stale-while-revalidate=60');
  } catch {
    // When catalogue database is unavailable, include only static informational routes (never unverified mock URLs)
    res.setHeader('Cache-Control', 'no-store');
  }

  const allUrls = [...staticRoutes, ...collectionRoutes, ...productRoutes];

  const xmlEntries = allUrls
    .map(
      (route) =>
        `  <url>\n    <loc>${escapeXml(`${baseUrl}${route}`)}</loc>\n    <changefreq>weekly</changefreq>\n  </url>`
    )
    .join('\n');

  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${xmlEntries}\n</urlset>\n`;

  res.type('application/xml').send(xml);
});
