import assert from 'node:assert/strict';
import http from 'node:http';
import test from 'node:test';
import { createApiApp } from '../server/index.ts';

test('SEO & GEO endpoints: robots.txt allows AI search bots and sitemap.xml lists core routes', async () => {
  const app = createApiApp();
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));

  try {
    const addr = server.address();
    assert.ok(addr && typeof addr === 'object');
    const baseUrl = `http://127.0.0.1:${addr.port}`;

    const robotsRes = await fetch(`${baseUrl}/robots.txt`);
    assert.equal(robotsRes.status, 200);
    const robotsTxt = await robotsRes.text();
    assert.ok(robotsTxt.includes('User-agent: OAI-SearchBot'));
    assert.ok(robotsTxt.includes('User-agent: PerplexityBot'));
    assert.ok(robotsTxt.includes('User-agent: Claude-SearchBot'));
    assert.ok(robotsTxt.includes('Disallow: /admin/'));
    assert.ok(robotsTxt.includes('Disallow: /checkout'));
    assert.ok(robotsTxt.includes('Sitemap:'));

    const sitemapRes = await fetch(`${baseUrl}/sitemap.xml`);
    assert.equal(sitemapRes.status, 200);
    const xml = await sitemapRes.text();
    assert.ok(xml.includes('/deals</loc>'));
    assert.ok(xml.includes('/wholesale</loc>'));
    assert.ok(xml.includes('/how-to-pay-with-crypto</loc>'));
    assert.ok(xml.includes('/pages/coas</loc>'));
    assert.equal(xml.includes('/search</loc>'), false);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});
