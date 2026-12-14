import { normalizeShopifyOrRawProductObject } from './importParsers.ts';
import type { NormalizedSourceRecord } from './types.ts';

const ALLOWED_REFERENCE_HOSTS = new Set(['sillyfarms.co', 'www.sillyfarms.co']);
const AUDIT_USER_AGENT =
  'SillyFarmsUK-CatalogueAudit/1.0 (+https://sillyfarms.co.uk)';

export interface ReferenceSourceAuditSummary {
  readonly sourceOrigin: string;
  readonly retrievedAt: string;
  readonly robotsStatus: number;
  readonly robotsDisallowsProductsJson: boolean;
  readonly sitemapProductUrlsCount: number;
  readonly sitemapCollectionUrls: readonly string[];
  readonly discoveredCoaPdfCount: number;
  readonly retrievedProductsCount: number;
  readonly products: readonly NormalizedSourceRecord[];
  readonly notes: readonly string[];
}

function assertSafePublicReferenceOrigin(rawUrl: string): URL {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error('Invalid reference source URL.');
  }

  if (parsed.protocol !== 'https:') {
    throw new Error('Only HTTPS reference source URLs are permitted.');
  }

  const host = parsed.hostname.toLowerCase();
  if (!ALLOWED_REFERENCE_HOSTS.has(host)) {
    throw new Error(
      `Host "${host}" is not on the approved public reference source allowlist (sillyfarms.co).`
    );
  }

  return parsed;
}

export function checkRobotsDisallowsPath(
  robotsTxt: string,
  targetPath: string
): boolean {
  const lines = robotsTxt.split(/\r?\n/);
  let inWildcardAgent = false;
  const disallows: string[] = [];
  const allows: string[] = [];

  for (const rawLine of lines) {
    const line = rawLine.split('#')[0]?.trim();
    if (!line) continue;
    const lower = line.toLowerCase();
    if (lower.startsWith('user-agent:')) {
      const agent = line.slice(11).trim();
      inWildcardAgent = agent === '*';
    } else if (inWildcardAgent && lower.startsWith('disallow:')) {
      const val = line.slice(9).trim();
      if (val) disallows.push(val);
    } else if (inWildcardAgent && lower.startsWith('allow:')) {
      const val = line.slice(6).trim();
      if (val) allows.push(val);
    }
  }

  const matchedAllow = allows.find((rule) => targetPath.startsWith(rule));
  if (matchedAllow) return false;
  return disallows.some((rule) => targetPath.startsWith(rule));
}

async function fetchPublicText(
  url: string,
  timeoutMs = 10_000,
  accept = 'application/json, application/xml, text/xml, text/plain, text/html'
): Promise<{
  status: number;
  text: string;
}> {
  const res = await fetch(url, {
    headers: {
      'User-Agent': AUDIT_USER_AGENT,
      Accept: accept,
    },
    redirect: 'manual',
    signal: AbortSignal.timeout(timeoutMs),
  });
  return {
    status: res.status,
    text: await res.text(),
  };
}

export async function runReferenceCatalogueAudit(
  referenceOriginUrl = 'https://sillyfarms.co'
): Promise<ReferenceSourceAuditSummary> {
  const parsedOrigin = assertSafePublicReferenceOrigin(referenceOriginUrl);
  const origin = parsedOrigin.origin;
  const retrievedAtDate = new Date();
  const notes: string[] = [];

  const robotsRes = await fetchPublicText(`${origin}/robots.txt`);
  const robotsDisallowsProductsJson =
    robotsRes.status === 200 &&
    checkRobotsDisallowsPath(robotsRes.text, '/products.json');

  // Discover child sitemaps from sitemap.xml
  const sitemapProductUrls: string[] = [];
  const sitemapCollectionUrls: string[] = [];
  let coaPageUrl: string | null = `${origin}/pages/coas`;

  const indexSitemap = await fetchPublicText(`${origin}/sitemap.xml`);
  if (indexSitemap.status === 200) {
    const childSitemaps = [
      ...indexSitemap.text.matchAll(/<loc>([^<]+)<\/loc>/g),
    ].map((m) => m[1].replace(/&amp;/g, '&'));

    for (const childUrl of childSitemaps.slice(0, 8)) {
      let childParsed: URL;
      try {
        childParsed = assertSafePublicReferenceOrigin(childUrl);
      } catch {
        continue;
      }
      if (
        childUrl.includes('sitemap_products') ||
        childUrl.includes('sitemap_collections') ||
        childUrl.includes('sitemap_pages')
      ) {
        const childRes = await fetchPublicText(childParsed.toString());
        if (childRes.status !== 200) continue;
        const locs = [...childRes.text.matchAll(/<loc>([^<]+)<\/loc>/g)].map(
          (m) => m[1].replace(/&amp;/g, '&')
        );
        if (childUrl.includes('sitemap_products')) {
          for (const l of locs) {
            if (l.includes('/products/')) sitemapProductUrls.push(l);
          }
        } else if (childUrl.includes('sitemap_collections')) {
          sitemapCollectionUrls.push(...locs);
        } else if (childUrl.includes('sitemap_pages')) {
          const foundCoa = locs.find((l) => l.includes('/coas'));
          if (foundCoa) coaPageUrl = foundCoa;
        }
      }
    }
  } else {
    notes.push(`Public sitemap.xml returned HTTP ${indexSitemap.status}.`);
  }

  // Inspect public /pages/coas references (recorded as source URL references only, never auto-verified COAs)
  const discoveredCoaCards: { titleNorm: string; url: string }[] = [];
  const discoveredCoaLinks: string[] = [];
  const normalizeForCoaMatch = (val: string) =>
    val.toLowerCase().replace(/[^a-z0-9]+/g, '');

  if (coaPageUrl) {
    try {
      const safeCoaUrl = assertSafePublicReferenceOrigin(coaPageUrl).toString();
      if (!checkRobotsDisallowsPath(robotsRes.text, '/pages/coas')) {
        const coaRes = await fetchPublicText(
          safeCoaUrl,
          10_000,
          'text/html,application/xhtml+xml,*/*;q=0.8'
        );
        if (coaRes.status === 200) {
          const cardMatches = [
            ...coaRes.text.matchAll(
              /<h3[^>]*>([\s\S]*?)<\/h3>[\s\S]{0,400}?href=["']([^"']+\.pdf[^"']*)["']/gi
            ),
          ];
          for (const m of cardMatches) {
            const cardTitle = m[1].replace(/<[^>]+>/g, '').trim();
            const pdfUrl = m[2];
            discoveredCoaCards.push({
              titleNorm: normalizeForCoaMatch(cardTitle),
              url: pdfUrl,
            });
            discoveredCoaLinks.push(pdfUrl);
          }

          const rawMatches = [
            ...coaRes.text.matchAll(/href=["']([^"']+\.pdf[^"']*)["']/gi),
          ].map((m) => m[1]);
          for (const url of rawMatches) {
            if (!discoveredCoaLinks.includes(url)) {
              discoveredCoaLinks.push(url);
            }
          }
        }
      }
    } catch {
      notes.push('Unable to inspect public /pages/coas page.');
    }
  }

  const uniqueCoaLinks = Array.from(new Set(discoveredCoaLinks));
  const normalizedRecords: NormalizedSourceRecord[] = [];

  if (robotsDisallowsProductsJson) {
    notes.push(
      'robots.txt disallows /products.json; halted automated JSON extraction in strict robots.txt compliance.'
    );
  } else {
    const prodJsonRes = await fetchPublicText(`${origin}/products.json?limit=250`, 12_000);
    if (prodJsonRes.status === 200) {
      const parsedJson = JSON.parse(prodJsonRes.text) as {
        products?: Record<string, unknown>[];
      };
      const rawProducts = Array.isArray(parsedJson.products)
        ? parsedJson.products
        : [];

      for (const rawProduct of rawProducts.slice(0, 250)) {
        const handle = String(rawProduct.handle ?? '').toLowerCase();
        const titleNorm = normalizeForCoaMatch(String(rawProduct.title ?? ''));
        const handleNorm = normalizeForCoaMatch(handle);
        const productUrl = handle ? `${origin}/products/${handle}` : null;

        const matchingCoas = new Set<string>();
        for (const card of discoveredCoaCards) {
          if (
            (titleNorm && card.titleNorm === titleNorm) ||
            (handleNorm && card.titleNorm === handleNorm)
          ) {
            matchingCoas.add(card.url);
          }
        }
        for (const link of uniqueCoaLinks) {
          const linkNorm = normalizeForCoaMatch(link);
          if (
            (handle && link.toLowerCase().includes(handle)) ||
            (titleNorm.length >= 5 && linkNorm.includes(titleNorm))
          ) {
            matchingCoas.add(link);
          }
        }

        const normalized = normalizeShopifyOrRawProductObject(rawProduct, {
          sourceUrl: productUrl,
          defaultCurrency: 'USD',
          retrievedAt: retrievedAtDate,
          matchedDocumentationUrls: Array.from(matchingCoas),
        });
        if (normalized) {
          normalizedRecords.push(normalized);
        }
      }
    } else {
      notes.push(
        `Public catalogue endpoint returned HTTP ${prodJsonRes.status}; sitemap URLs alone were not treated as verified retrieved products.`
      );
    }
  }

  notes.push(
    'Reference store pricing is displayed in USD and cannot be auto-converted to approved UK GBP prices.',
    'Reference CDN images and descriptions remain under PERMISSION_REQUIRED content rights review and are not hotlinked or published.',
    'All botanical/mushroom edible items require mandatory human UK legal classification review before any compliance workflow progression.'
  );

  return {
    sourceOrigin: origin,
    retrievedAt: retrievedAtDate.toISOString(),
    robotsStatus: robotsRes.status,
    robotsDisallowsProductsJson,
    sitemapProductUrlsCount: sitemapProductUrls.length,
    sitemapCollectionUrls,
    discoveredCoaPdfCount: discoveredCoaLinks.length,
    retrievedProductsCount: normalizedRecords.length,
    products: normalizedRecords,
    notes,
  };
}
