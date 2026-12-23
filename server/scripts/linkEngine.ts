import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const SEO_DIR = path.resolve(__dirname, '../../seo');
const KEYWORDS_PATH = path.resolve(SEO_DIR, 'keywords.json');
const OUTBOUND_PATH = path.resolve(SEO_DIR, 'outbound-sources.json');
const LINK_PLAN_PATH = path.resolve(SEO_DIR, 'link-plan.json');

export interface KeywordEntry {
  readonly keyword: string;
  readonly variants: readonly string[];
  readonly priority: number;
  readonly intent: 'informational' | 'commercial' | 'transactional' | 'navigational';
  readonly target: string;
  readonly source: string;
}

export interface KeywordRegistry {
  readonly mode: 'provided' | 'discovered';
  readonly updatedAt: string;
  readonly keywords: readonly KeywordEntry[];
}

export interface OutboundSource {
  readonly id: string;
  readonly url: string;
  readonly label: string;
  readonly topic: string;
  readonly lastVerified: string;
  readonly status: string;
}

export interface PlannedLink {
  readonly target: string;
  readonly anchor: string;
  readonly type: 'contextual' | 'related' | 'core';
}

export interface PlannedOutboundLink {
  readonly url: string;
  readonly label: string;
  readonly rel: 'noopener noreferrer';
}

export interface PageLinkPlan {
  readonly path: string;
  readonly templateType: string;
  readonly internalLinks: readonly PlannedLink[];
  readonly outboundLinks: readonly PlannedOutboundLink[];
}

export interface LinkPlanDocument {
  readonly registryHash: string;
  readonly generatedAt: string;
  readonly mode: 'provided' | 'discovered';
  readonly pages: Readonly<Record<string, PageLinkPlan>>;
}

const INDEXABLE_PAGES: readonly { path: string; templateType: string; topics: readonly string[] }[] = [
  { path: '/', templateType: 'home', topics: ['lab_testing', 'uk_commerce'] },
  { path: '/collections/all', templateType: 'category', topics: ['food_safety', 'uk_commerce'] },
  { path: '/collections/silly-bars', templateType: 'category', topics: ['food_safety', 'ingredients'] },
  { path: '/collections/gummies', templateType: 'category', topics: ['food_safety', 'ingredients'] },
  { path: '/collections/silly-tabs', templateType: 'category', topics: ['ingredients', 'lab_testing'] },
  { path: '/collections/clothing', templateType: 'category', topics: ['uk_commerce', 'shipping'] },
  { path: '/products/dubai-chocolate', templateType: 'product', topics: ['food_safety', 'ingredients'] },
  { path: '/wholesale', templateType: 'wholesale', topics: ['uk_commerce', 'shipping'] },
  { path: '/deals', templateType: 'deals', topics: ['uk_commerce', 'shipping'] },
  { path: '/how-to-pay-with-crypto', templateType: 'guide', topics: ['uk_commerce', 'shipping'] },
  { path: '/pages/coas', templateType: 'coas', topics: ['lab_testing', 'food_safety'] },
  { path: '/about', templateType: 'about', topics: ['ingredients', 'lab_testing'] },
  { path: '/contact', templateType: 'contact', topics: ['uk_commerce', 'shipping'] },
];

export function computeRegistryHash(rawJson: string): string {
  return crypto.createHash('sha256').update(rawJson).digest('hex').slice(0, 16);
}

export function buildLinkPlan(input: {
  readonly registry: KeywordRegistry;
  readonly registryHash: string;
  readonly outboundSources: readonly OutboundSource[];
}): LinkPlanDocument {
  const { registry, registryHash, outboundSources } = input;
  const pages: Record<string, PageLinkPlan> = {};

  INDEXABLE_PAGES.forEach((page, pageIdx) => {
    const internalLinks: PlannedLink[] = [];
    const seenTargets = new Set<string>([page.path]);

    // Always link back to homepage with primary/variant anchor if not on homepage
    const homeKw = registry.keywords.find((k) => k.target === '/');
    if (page.path !== '/' && homeKw) {
      const anchorPool = [homeKw.keyword, ...homeKw.variants];
      internalLinks.push({
        target: '/',
        anchor: anchorPool[pageIdx % anchorPool.length],
        type: 'core',
      });
      seenTargets.add('/');
    }

    // Rotate primary + variant anchors across remaining priority targets (cap 6 related/contextual per block)
    const orderedKeywords = [...registry.keywords].sort((a, b) => a.priority - b.priority);
    for (const kw of orderedKeywords) {
      if (internalLinks.length >= 6) break;
      if (seenTargets.has(kw.target)) continue;

      const anchorPool = [kw.keyword, ...kw.variants];
      const anchor = anchorPool[(pageIdx + internalLinks.length) % anchorPool.length];
      internalLinks.push({
        target: kw.target,
        anchor,
        type: 'related',
      });
      seenTargets.add(kw.target);
    }

    // Strictly 2 outbound links per indexable content page from vetted sources
    const activeSources = outboundSources.filter((s) => s.status === 'active');
    const matchedSources = activeSources.filter((s) => page.topics.includes(s.topic));
    const chosenSources = (matchedSources.length >= 2 ? matchedSources : activeSources).slice(0, 2);

    const outboundLinks: PlannedOutboundLink[] = chosenSources.map((s) => ({
      url: s.url,
      label: s.label,
      rel: 'noopener noreferrer',
    }));

    pages[page.path] = {
      path: page.path,
      templateType: page.templateType,
      internalLinks,
      outboundLinks,
    };
  });

  return {
    registryHash,
    generatedAt: '2026-12-23T04:10:00Z',
    mode: registry.mode,
    pages,
  };
}

export function validateLinkPlan(
  plan: LinkPlanDocument,
  registry: KeywordRegistry
): { readonly ok: boolean; readonly errors: readonly string[]; readonly stats: Record<string, unknown> } {
  const errors: string[] = [];

  // 1. Check cannibalization (same exact keyword mapped to two targets)
  const kwTargets = new Map<string, string>();
  for (const k of registry.keywords) {
    const key = k.keyword.trim().toLowerCase();
    const prev = kwTargets.get(key);
    if (prev && prev !== k.target) {
      errors.push(`Cannibalization: keyword "${k.keyword}" mapped to both ${prev} and ${k.target}`);
    }
    kwTargets.set(key, k.target);
  }

  // 2. Check inbound links, self-links, and outbound caps (2 to 3)
  const inboundCounts = new Map<string, number>();
  for (const page of Object.values(plan.pages)) {
    if (page.outboundLinks.length < 2 || page.outboundLinks.length > 3) {
      errors.push(`Outbound cap violation on ${page.path}: ${page.outboundLinks.length} (expected 2-3)`);
    }
    for (const link of page.internalLinks) {
      if (link.target === page.path) {
        errors.push(`Self-link detected on ${page.path}`);
      }
      inboundCounts.set(link.target, (inboundCounts.get(link.target) ?? 0) + 1);
    }
  }

  return {
    ok: errors.length === 0,
    errors,
    stats: {
      totalPages: Object.keys(plan.pages).length,
      totalKeywords: registry.keywords.length,
      minInboundInPlan: Math.min(...[...inboundCounts.values()]),
      registryHash: plan.registryHash,
    },
  };
}

function main() {
  const cmd = process.argv[2] ?? 'build';
  const rawKeywords = fs.readFileSync(KEYWORDS_PATH, 'utf8');
  const registry = JSON.parse(rawKeywords) as KeywordRegistry;
  const registryHash = computeRegistryHash(rawKeywords);
  const outboundData = JSON.parse(fs.readFileSync(OUTBOUND_PATH, 'utf8')) as {
    sources: OutboundSource[];
  };

  if (cmd === 'build') {
    const plan = buildLinkPlan({
      registry,
      registryHash,
      outboundSources: outboundData.sources,
    });
    fs.writeFileSync(LINK_PLAN_PATH, JSON.stringify(plan, null, 2), 'utf8');
    console.log(`=== BUILT seo/link-plan.json (hash: ${registryHash}) ===`);
    return;
  }

  if (cmd === 'check') {
    const plan = JSON.parse(fs.readFileSync(LINK_PLAN_PATH, 'utf8')) as LinkPlanDocument;
    if (plan.registryHash !== registryHash) {
      throw new Error(
        `Link plan hash (${plan.registryHash}) does not match seo/keywords.json (${registryHash}). Run npm run links:build.`
      );
    }
    const validation = validateLinkPlan(plan, registry);
    console.log('=== LINK PLAN VALIDATION ===', validation);
    if (!validation.ok) {
      throw new Error(validation.errors.join('; '));
    }
    return;
  }

  throw new Error(`Unknown command "${cmd}". Use build | check.`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  main();
}
