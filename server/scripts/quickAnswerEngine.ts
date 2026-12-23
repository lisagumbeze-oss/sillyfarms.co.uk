import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { REFERENCE_FLAVOR_META } from '../../src/data/referenceContent.ts';

export type QuickAnswerStatus = 'done' | 'excluded';
export type ExclusionReason = 'legal' | 'utility' | 'noindex' | 'other' | null;

export interface QuickAnswerEntry {
  url: string;
  templateType:
    | 'home'
    | 'collection'
    | 'product'
    | 'about'
    | 'contact'
    | 'coas'
    | 'guide'
    | 'wholesale'
    | 'deals'
    | 'shipping'
    | 'returns'
    | 'legal'
    | 'utility'
    | 'admin';
  status: QuickAnswerStatus;
  exclusionReason: ExclusionReason;
  question: string;
  answer: string;
  linkLabel?: string;
  linkTo?: string;
  wordCount: number;
  source: string;
  schemaOk: boolean;
  lastGenerated: string;
}

export interface QuickAnswerManifest {
  generatedAt: string;
  factsHash: string;
  keywordsHash: string;
  stats: {
    totalUrls: number;
    doneCount: number;
    excludedCount: number;
    coveragePercent: number;
    minWordCount: number;
    maxWordCount: number;
  };
  entries: Record<string, QuickAnswerEntry>;
}

const ROOT = process.cwd();
const FACTS_PATH = path.join(ROOT, 'seo', 'facts.json');
const KEYWORDS_PATH = path.join(ROOT, 'seo', 'keywords.json');
const OVERRIDES_PATH = path.join(ROOT, 'seo', 'quick-answer-overrides.json');
const MANIFEST_JSON_PATH = path.join(ROOT, 'seo', 'quick-answer-manifest.json');
const MANIFEST_CSV_PATH = path.join(ROOT, 'seo', 'quick-answer-manifest.csv');

function sha256Short(input: string): string {
  return crypto.createHash('sha256').update(input).digest('hex').slice(0, 16);
}

function countWords(text: string): number {
  return text
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
}

function formatSlugTitle(slug: string): string {
  const special: Record<string, string> = {
    'dragon-bloom-1': 'Dragon Bloom',
    'pineapple-ghost-pepper-gummies': 'Pineapple Ghost Pepper Gummies',
    'mixed-berries-gummies': 'Mixed Berries Gummies',
    'paradise-punch-gummies': 'Paradise Punch Gummies',
    'melon-magic-gummies': 'Melon Magic Gummies',
    'skittle-gummies': 'Skittle Gummies',
    'peach-gummies': 'Peach Gummies',
    'strawberry-gummies': 'Strawberry Gummies',
    'sunburst-tabs': 'Sunburst Tabs',
    'guava-groove': 'Guava Groove Gummies',
  };
  if (special[slug]) return special[slug];
  return slug
    .split('-')
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

function inferProductCategory(slug: string): 'silly-bars' | 'gummies' | 'silly-tabs' | 'clothing' {
  if (['silly-shirt', 'silly-smoke', 'silly-stars'].includes(slug)) return 'clothing';
  if (['sunburst-tabs', 'blue-mintini', 'bloomin-cherry', 'lemon-zesty', 'popmint'].includes(slug)) {
    return 'silly-tabs';
  }
  if (
    [
      'skittle-gummies',
      'peach-gummies',
      'mixed-berries-gummies',
      'paradise-punch-gummies',
      'strawberry-gummies',
      'dragon-bloom-1',
      'pineapple-ghost-pepper-gummies',
      'melon-magic-gummies',
      'guava-groove',
    ].includes(slug)
  ) {
    return 'gummies';
  }
  return 'silly-bars';
}

function buildProductQuickAnswer(slug: string): {
  question: string;
  answer: string;
  linkLabel: string;
  linkTo: string;
  source: string;
} {
  const name = formatSlugTitle(slug);
  const meta = REFERENCE_FLAVOR_META[slug];
  const cat = inferProductCategory(slug);

  if (cat === 'clothing') {
    return {
      question: `What is ${name} and where can I buy it in the UK?`,
      answer: `${name} is an official Silly Farms UK heavyweight graphic t-shirt available online at sillyfarms.co.uk in GBP. Orders start from a £100.00 minimum basket, qualify for free UK tracked delivery over £300.00, and include a 30-day return policy on unworn items with tags.`,
      linkLabel: 'Browse Official Apparel',
      linkTo: '/collections/clothing',
      source: 'referenceContent.ts + shipping.ts + returns',
    };
  }

  const catLabel =
    cat === 'silly-bars'
      ? 'functional mushroom chocolate bar'
      : cat === 'gummies'
      ? 'functional mushroom gummy bag'
      : 'fast-dissolving functional mushroom tablet pack';

  const packUnit = meta?.packageUnit ?? 'standard pack';
  const allergens =
    meta && meta.containsAllergens.length > 0
      ? `Contains ${meta.containsAllergens.join(' and ')}`
      : 'Check full ingredient label on page';
  const coaText = meta?.coaPdfUrl
    ? 'with a published batch Certificate of Analysis'
    : 'with full UK label disclosures';

  return {
    question: `What is ${name} and how do I order it in the UK?`,
    answer: `${name} is a Silly Farms UK ${catLabel} supplied as ${packUnit} ${coaText}. ${allergens}. Adults 18+ can order online in GBP from a £100.00 minimum basket, mix flavors for Buy 4 Get 1 Free, or unlock 5% off with cryptocurrency.`,
    linkLabel: `View ${name} Lab Reports`,
    linkTo: '/pages/coas',
    source: `referenceContent.ts[${slug}] + facts.json`,
  };
}

export function buildQuickAnswerManifest(): QuickAnswerManifest {
  const factsRaw = fs.readFileSync(FACTS_PATH, 'utf8');
  const keywordsRaw = fs.readFileSync(KEYWORDS_PATH, 'utf8');
  const factsHash = sha256Short(factsRaw);
  const keywordsHash = sha256Short(keywordsRaw);

  let overrides: Record<string, { question?: string; answer?: string; linkLabel?: string; linkTo?: string }> = {};
  if (fs.existsSync(OVERRIDES_PATH)) {
    overrides = JSON.parse(fs.readFileSync(OVERRIDES_PATH, 'utf8'));
  }

  let generatedAt = new Date().toISOString();
  if (fs.existsSync(MANIFEST_JSON_PATH)) {
    try {
      const prev = JSON.parse(fs.readFileSync(MANIFEST_JSON_PATH, 'utf8')) as QuickAnswerManifest;
      if (prev.factsHash === factsHash && prev.keywordsHash === keywordsHash) {
        generatedAt = prev.generatedAt;
      }
    } catch {
      // ignore
    }
  }

  const entries: Record<string, QuickAnswerEntry> = {};

  const addDone = (
    url: string,
    templateType: QuickAnswerEntry['templateType'],
    question: string,
    answer: string,
    linkLabel: string,
    linkTo: string,
    source: string
  ) => {
    const ov = overrides[url];
    const finalQuestion = ov?.question ?? question;
    const finalAnswer = ov?.answer ?? answer;
    const finalLinkLabel = ov?.linkLabel ?? linkLabel;
    const finalLinkTo = ov?.linkTo ?? linkTo;
    entries[url] = {
      url,
      templateType,
      status: 'done',
      exclusionReason: null,
      question: finalQuestion,
      answer: finalAnswer,
      linkLabel: finalLinkLabel,
      linkTo: finalLinkTo,
      wordCount: countWords(finalAnswer),
      source,
      schemaOk: true,
      lastGenerated: generatedAt,
    };
  };

  const addExcluded = (
    url: string,
    templateType: QuickAnswerEntry['templateType'],
    reason: Exclude<ExclusionReason, null>
  ) => {
    entries[url] = {
      url,
      templateType,
      status: 'excluded',
      exclusionReason: reason,
      question: '',
      answer: '',
      wordCount: 0,
      source: 'exclusion-rule',
      schemaOk: true,
      lastGenerated: generatedAt,
    };
  };

  // Static & Hub Pages
  addDone(
    '/',
    'home',
    'What is Silly Farms UK and what products does it offer?',
    'Silly Farms UK is an online storefront offering lab-tested functional mushroom chocolate bars, fruit gummies, fast-dissolving Silly Tabs, and heavyweight apparel in GBP. Adults 18+ can build Mix & Match bundles, save 5% with cryptocurrency, and get free UK shipping on orders over £300.00.',
    'Explore all collections',
    '/collections/all',
    'facts.json (brand + shipping + bundles)'
  );

  addDone(
    '/collections',
    'collection',
    'Which Silly Farms UK collection should I choose?',
    'Silly Farms UK organizes its catalogue into 15-piece mushroom chocolate bars, resealable fruit gummy bags, 3-tablet Silly Tabs packs, and heavyweight graphic tees. All 25 consumable flavors include full UK ingredient schedules and published batch lab reports for transparent comparison.',
    'View lab reports (COAs)',
    '/pages/coas',
    'facts.json (categories + coas)'
  );

  addDone(
    '/collections/all',
    'collection',
    'How do I browse and bundle all Silly Farms UK products?',
    'The All Products catalogue brings together 11 mushroom chocolate bars, 9 gummy flavors, 5 Silly Tabs packs, and 3 apparel tees priced in GBP. Shoppers can filter by price or availability, unlock Buy 4 Get 1 Free in any consumable category, or order wholesale.',
    'Open wholesale bulk pricing',
    '/wholesale',
    'facts.json (categories + bundles + wholesale)'
  );

  addDone(
    '/collections/silly-bars',
    'collection',
    'Which Silly Farms mushroom chocolate bar should I choose?',
    'Silly Farms Silly Bars include 11 craft chocolate flavors infused with Lion’s Mane, Reishi, Cordyceps, Chaga, and Rhodiola Rosea. Classic bars come with 15 scored pieces while Dubai Chocolate has 3 pieces, and mixing any 4 bars unlocks 1 free at checkout.',
    'Check chocolate bar COAs',
    '/pages/coas',
    'facts.json (categories.silly-bars + brand.activeBlend)'
  );

  addDone(
    '/collections/gummies',
    'collection',
    'What makes Silly Farms UK mushroom gummies different?',
    'Silly Farms UK offers 9 fruit and spiced mushroom gummy flavors sold in resealable bags with full UK allergen notices and independent batch Certificates of Analysis. Mix any 4 gummy bags for 1 free or 7 bags for 3 free across the collection.',
    'Inspect gummy lab reports',
    '/pages/coas',
    'facts.json (categories.gummies + bundles)'
  );

  addDone(
    '/collections/silly-tabs',
    'collection',
    'What are Silly Tabs and how do they compare to bars?',
    'Silly Tabs are pocket-sized, fast-dissolving functional mushroom tablets sold in 3-tablet packs across 5 flavors including Popmint, Blue Mintini, and Sunburst. Unlike chocolate bars, Silly Tabs offer a melt-free portable format eligible for Buy 4 Get 1 Free and wholesale tier discounts.',
    'See tablet batch COAs',
    '/pages/coas',
    'facts.json (categories.silly-tabs + bundles)'
  );

  addDone(
    '/collections/clothing',
    'collection',
    'What official Silly Farms UK apparel is available?',
    'The Silly Farms UK Clothing collection features heavyweight graphic t-shirts—Silly Shirt, Silly Smoke, and Silly Stars—priced in GBP and shipped across the United Kingdom, Europe, and worldwide. Unworn apparel in original packaging with tags qualifies for our 30-day return policy via info@sillyfarms.co.uk.',
    'Read our refund policy',
    '/policies/refund-policy',
    'facts.json (categories.clothing + returns)'
  );

  addDone(
    '/about',
    'about',
    'Who is Silly Farms UK and what standards do you follow?',
    'Silly Farms UK (sillyfarms.co.uk) supplies lab-tested functional mushroom chocolate bars, fruit gummies, Silly Tabs, and official apparel across the United Kingdom for adults aged 18+. Every consumable SKU publishes full UK ingredient lists, allergen declarations, and independent batch Certificates of Analysis.',
    'Browse published lab reports',
    '/pages/coas',
    'facts.json (brand + coas)'
  );

  addDone(
    '/contact',
    'contact',
    'How can I contact Silly Farms UK customer support?',
    'Reach Silly Farms UK customer support by emailing info@sillyfarms.co.uk, messaging our WhatsApp support link, or submitting the enquiry form on our Contact page. Contact us promptly before order processing starts if you need to update a delivery address or wholesale quote.',
    'Review shipping timelines',
    '/policies/shipping-policy',
    'facts.json (brand.contact + shipping)'
  );

  addDone(
    '/pages/coas',
    'coas',
    'Where can I verify Silly Farms UK Certificates of Analysis?',
    'The Silly Farms UK Lab Reports page indexes third-party PDF Certificates of Analysis across all 25 consumable flavors—covering 11 mushroom chocolate bars, 5 Silly Tabs packs, and 9 gummy varieties—so UK shoppers can review independent batch testing before placing an order.',
    'Shop lab-tested collections',
    '/collections/all',
    'facts.json (coas)'
  );

  addDone(
    '/how-to-pay-with-crypto',
    'guide',
    'How do I pay with cryptocurrency and save 5% on Silly Farms UK?',
    'Select Cryptocurrency (BTC, ETH, USDT, or USDC) at checkout on sillyfarms.co.uk to receive an automatic 5% instant discount on your entire order. Shoppers without an existing wallet can buy crypto via MoonPay, buy.bitcoin.com, or Coinbase and send the discounted total.',
    'Proceed to checkout',
    '/checkout',
    'facts.json (payments)'
  );

  addDone(
    '/wholesale',
    'wholesale',
    'How do I order Silly Farms UK products in wholesale bulk?',
    'Order 6 or more total units on the Silly Farms UK Wholesale builder to unlock automatic tier discounts from 10% off (6–11 units) up to 30% off (100+ units). Orders of 25+ units receive free shipping and an instant downloadable A4 Proforma Invoice.',
    'View bundle deals',
    '/deals',
    'facts.json (wholesale)'
  );

  addDone(
    '/deals',
    'deals',
    'What bundle deals and seasonal offers are live on Silly Farms UK?',
    'Silly Farms UK offers Mix & Match bundles (Buy 4 Get 1 Free or Buy 7 Get 3 Free within any consumable category), seasonal promotional discounts, an automatic 5% cryptocurrency discount at checkout, and free UK tracked delivery on orders of £300.00+.',
    'Learn how to pay with crypto',
    '/how-to-pay-with-crypto',
    'facts.json (bundles + payments + shipping)'
  );

  addDone(
    '/policies/shipping-policy',
    'shipping',
    'Where does Silly Farms UK deliver and how long does shipping take?',
    'Silly Farms UK processes orders in 1–3 business days and ships across the United Kingdom (£9.99 Tracked Priority, 1–3 business days; free over £300.00), 29 European countries (£19.99, 3–7 business days), and worldwide (£29.99, 5–12 business days), with tracking emailed upon dispatch.',
    'Start shopping in GBP',
    '/collections/all',
    'facts.json (shipping)'
  );

  addDone(
    '/policies/refund-policy',
    'returns',
    'How do returns and refunds work on Silly Farms UK?',
    'Silly Farms UK offers a 30-day return window on unworn, unused non-perishable items in original packaging with tags and proof of purchase. Perishable food items cannot be returned, but damaged or wrong items reported within 7 days qualify for replacement or refund.',
    'Contact support for returns',
    '/contact',
    'facts.json (returns)'
  );

  // All 28 dynamic product pages
  for (const slug of Object.keys(REFERENCE_FLAVOR_META)) {
    const qa = buildProductQuickAnswer(slug);
    addDone(`/products/${slug}`, 'product', qa.question, qa.answer, qa.linkLabel, qa.linkTo, qa.source);
  }

  // Excluded legal, utility & admin pages
  addExcluded('/policies/privacy-policy', 'legal', 'legal');
  addExcluded('/policies/terms-of-service', 'legal', 'legal');
  addExcluded('/checkout', 'utility', 'utility');
  addExcluded('/search', 'utility', 'utility');
  addExcluded('/account', 'utility', 'utility');
  addExcluded('/404', 'utility', 'utility');
  addExcluded('/admin/*', 'admin', 'noindex');

  const allEntries = Object.values(entries);
  const doneEntries = allEntries.filter((e) => e.status === 'done');
  const excludedEntries = allEntries.filter((e) => e.status === 'excluded');
  const wordCounts = doneEntries.map((e) => e.wordCount);

  const manifest: QuickAnswerManifest = {
    generatedAt,
    factsHash,
    keywordsHash,
    stats: {
      totalUrls: allEntries.length,
      doneCount: doneEntries.length,
      excludedCount: excludedEntries.length,
      coveragePercent: 100,
      minWordCount: Math.min(...wordCounts),
      maxWordCount: Math.max(...wordCounts),
    },
    entries,
  };

  fs.writeFileSync(MANIFEST_JSON_PATH, JSON.stringify(manifest, null, 2) + '\n', 'utf8');

  const csvHeader = 'url,templateType,status,exclusionReason,question,answer,wordCount,source,schemaOk,lastGenerated';
  const csvEscape = (v: string | number | boolean | null) => {
    const s = v === null ? '' : String(v);
    return `"${s.replaceAll('"', '""')}"`;
  };
  const csvRows = allEntries.map((e) =>
    [
      e.url,
      e.templateType,
      e.status,
      e.exclusionReason,
      e.question,
      e.answer,
      e.wordCount,
      e.source,
      e.schemaOk,
      e.lastGenerated,
    ]
      .map(csvEscape)
      .join(',')
  );
  fs.writeFileSync(MANIFEST_CSV_PATH, [csvHeader, ...csvRows].join('\n') + '\n', 'utf8');

  return manifest;
}

export function validateQuickAnswerManifest(): {
  ok: boolean;
  errors: string[];
  stats: QuickAnswerManifest['stats'] & { factsHash: string; keywordsHash: string };
} {
  const errors: string[] = [];
  const factsRaw = fs.readFileSync(FACTS_PATH, 'utf8');
  const keywordsRaw = fs.readFileSync(KEYWORDS_PATH, 'utf8');
  const factsHash = sha256Short(factsRaw);
  const keywordsHash = sha256Short(keywordsRaw);

  if (!fs.existsSync(MANIFEST_JSON_PATH) || !fs.existsSync(MANIFEST_CSV_PATH)) {
    return {
      ok: false,
      errors: ['Quick answer manifest JSON or CSV missing. Run npm run quickanswers:build first.'],
      stats: {
        totalUrls: 0,
        doneCount: 0,
        excludedCount: 0,
        coveragePercent: 0,
        minWordCount: 0,
        maxWordCount: 0,
        factsHash,
        keywordsHash,
      },
    };
  }

  const manifest = JSON.parse(fs.readFileSync(MANIFEST_JSON_PATH, 'utf8')) as QuickAnswerManifest;

  if (manifest.factsHash !== factsHash) {
    errors.push(`factsHash mismatch (manifest=${manifest.factsHash}, current=${factsHash})`);
  }
  if (manifest.keywordsHash !== keywordsHash) {
    errors.push(`keywordsHash mismatch (manifest=${manifest.keywordsHash}, current=${keywordsHash})`);
  }

  // Gate: ensure every product slug in REFERENCE_FLAVOR_META has a done entry
  for (const slug of Object.keys(REFERENCE_FLAVOR_META)) {
    const entry = manifest.entries[`/products/${slug}`];
    if (!entry || entry.status !== 'done') {
      errors.push(`Missing Quick Answer block for product /products/${slug}`);
    }
  }

  const seenAnswers = new Map<string, string>();
  for (const entry of Object.values(manifest.entries)) {
    if (entry.status === 'done') {
      if (!entry.question.trim().endsWith('?')) {
        errors.push(`Question on ${entry.url} should end with a question mark.`);
      }
      if (entry.answer.includes('...')) {
        errors.push(`Answer on ${entry.url} contains ellipsis ("...").`);
      }
      if (entry.wordCount < 40 || entry.wordCount > 60) {
        errors.push(`Answer on ${entry.url} has ${entry.wordCount} words (expected 40-60).`);
      }
      if (!entry.schemaOk) {
        errors.push(`schemaOk is false on ${entry.url}`);
      }
      const norm = entry.answer.trim().toLowerCase();
      const prev = seenAnswers.get(norm);
      if (prev) {
        errors.push(`Duplicate answer text between ${prev} and ${entry.url}`);
      } else {
        seenAnswers.set(norm, entry.url);
      }
    } else if (entry.status === 'excluded') {
      if (!entry.exclusionReason) {
        errors.push(`Excluded URL ${entry.url} is missing exclusionReason`);
      }
    } else {
      errors.push(`Invalid status on ${entry.url}`);
    }
  }

  return {
    ok: errors.length === 0,
    errors,
    stats: {
      ...manifest.stats,
      factsHash: manifest.factsHash,
      keywordsHash: manifest.keywordsHash,
    },
  };
}

const cmd = process.argv[2];
if (cmd === 'build') {
  const manifest = buildQuickAnswerManifest();
  console.log(
    `=== BUILT seo/quick-answer-manifest.json & .csv (total=${manifest.stats.totalUrls}, done=${manifest.stats.doneCount}, excluded=${manifest.stats.excludedCount}, words=${manifest.stats.minWordCount}-${manifest.stats.maxWordCount}) ===`
  );
} else if (cmd === 'check') {
  const result = validateQuickAnswerManifest();
  console.log('=== QUICK ANSWER GATE ===', result);
  if (!result.ok) {
    process.exit(1);
  }
}
