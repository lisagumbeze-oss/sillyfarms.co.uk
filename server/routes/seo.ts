import { Router } from 'express';
import { PLACEHOLDER_COLLECTIONS, PLACEHOLDER_PRODUCTS } from '../../src/data/mockCatalogue.ts';
import { getServerEnv } from '../config/env.ts';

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

seoRouter.get('/sitemap.xml', (_req, res) => {
  const env = getServerEnv();
  const baseUrl = env.appUrl;

  const staticRoutes = [
    '/',
    '/collections',
    '/about',
    '/contact',
    '/search',
  ];

  const collectionRoutes = PLACEHOLDER_COLLECTIONS.map(
    (c) => `/collections/${encodeURIComponent(c.slug)}`
  );
  const productRoutes = PLACEHOLDER_PRODUCTS.filter(
    (p) =>
      p.compliance.reviewStatus === 'APPROVED' &&
      p.publicationStatus === 'PUBLISHED' &&
      !p.compliance.containsControlledSubstance
  ).map((p) => `/products/${encodeURIComponent(p.slug)}`);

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
