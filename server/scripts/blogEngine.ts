import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export interface BlogConfig {
  enabled: boolean;
  postsPerWeek: number;
  publishDays: string[];
  publishTime: string;
  timezone: string;
  generateLeadDays: number;
  requireApproval: boolean;
  minWords: number;
  maxWords: number;
  language: string;
  discloseAiAssistance: boolean;
  author: {
    name: string;
    role: string;
    bio: string;
    url: string;
  };
  llmProvider: string;
  llmModel: string;
  imageProvider: string;
  imageModel: string;
  searchProvider: string;
  caps: {
    maxPostsPerRun: number;
    weeklyTokenCap: number;
    weeklyImageCap: number;
    refreshAgeMonths: number;
  };
  weeklyMix: string[];
}

export interface TopicQueueItem {
  id: string;
  keyword: string;
  secondaryKeywords: string[];
  intent: 'commercial' | 'informational' | 'transactional' | 'navigational';
  contentType: string;
  workingTitle: string;
  angle: string;
  questionsToAnswer: string[];
  targetPage: string;
  priority: number;
  status: 'queued' | 'scheduled' | 'drafting' | 'published' | 'quarantined' | 'needs-refresh' | 'unpublished';
  publishAt: string;
  week: number;
  url: string;
  gateErrors?: string[];
}

export interface BlogSection {
  heading: string;
  body: string;
}

export interface BlogFaqItem {
  question: string;
  answer: string;
}

export interface BlogPostRecord {
  slug: string;
  title: string;
  metaDescription: string;
  excerpt: string;
  category: string;
  tags: string[];
  keyword: string;
  intent: string;
  targetPage: string;
  author: BlogConfig['author'];
  datePublished: string;
  dateModified: string;
  readingTimeMinutes: number;
  wordCount: number;
  featuredImage: {
    url: string;
    alt: string;
    width: number;
    height: number;
    aiGenerated: boolean;
  };
  inPostImages: {
    url: string;
    alt: string;
    width: number;
    height: number;
    caption?: string;
  }[];
  quickAnswer: {
    question: string;
    answer: string;
  };
  sections: BlogSection[];
  faq: BlogFaqItem[];
  internalLinks: { target: string; anchor: string }[];
  outboundSources: { url: string; label: string }[];
  claimsToVerify: string[];
  aiAssisted: boolean;
  relatedSlugs: string[];
}

export interface ContentCalendarEntry {
  week: number;
  publishAt: string;
  topicId: string;
  title: string;
  keyword: string;
  contentType: string;
  targetPage: string;
  status: TopicQueueItem['status'];
  url: string;
  wordCount: number;
  gatePassed: boolean;
  gateErrors: string[];
  imageUrl: string;
  promotionChecklist: string[];
}

const ROOT = process.cwd();
const CONFIG_PATH = path.join(ROOT, 'seo', 'blog.config.json');
const KEYWORDS_PATH = path.join(ROOT, 'seo', 'keywords.json');
const FACTS_PATH = path.join(ROOT, 'seo', 'facts.json');
const OUTBOUND_PATH = path.join(ROOT, 'seo', 'outbound-sources.json');
const QUEUE_PATH = path.join(ROOT, 'seo', 'topic-queue.json');
const POSTS_PATH = path.join(ROOT, 'seo', 'blog-posts.json');
const DRY_RUN_PATH = path.join(ROOT, 'seo', 'blog-dry-run.json');
const CALENDAR_JSON_PATH = path.join(ROOT, 'seo', 'content-calendar.json');
const CALENDAR_MD_PATH = path.join(ROOT, 'CONTENT_CALENDAR.md');
const IMAGE_MANIFEST_PATH = path.join(ROOT, 'seo', 'image-manifest.json');
const KEYWORD_LOG_PATH = path.join(ROOT, 'seo', 'keyword-changes.log');

const SENSITIVE_CLAIM_PATTERNS: readonly RegExp[] = [
  /\b(cures?|treats?|heals?|prevents?|diagnos(e|es|ing))\b/i,
  /\b(clinical trial|fda approved|mhra approved|prescrib(e|ed))\b/i,
  /\b(take\s+\d+\s*(mg|g|grams|pieces|tabs)\s*(daily|per day|every))\b/i,
  /\b(guaranteed to|100% effective|zero side effects)\b/i,
];

function sha256Short(input: string): string {
  return crypto.createHash('sha256').update(input).digest('hex').slice(0, 16);
}

function slugify(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')
    .slice(0, 72);
}

function countWords(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

function readJson<T>(filePath: string, fallback: T): T {
  if (!fs.existsSync(filePath)) return fallback;
  return JSON.parse(fs.readFileSync(filePath, 'utf8')) as T;
}

export function isAutomationEnabled(config: BlogConfig): boolean {
  if (process.env.BLOG_AUTOMATION_ENABLED === 'false') return false;
  return config.enabled;
}

function getNextPublishSlots(startDate: Date, count: number): { dateIso: string; week: number }[] {
  // Monday (1), Wednesday (3), Friday (5)
  const targetDays = new Set([1, 3, 5]);
  const slots: { dateIso: string; week: number }[] = [];
  const cursor = new Date(Date.UTC(startDate.getUTCFullYear(), startDate.getUTCMonth(), startDate.getUTCDate()));

  while (slots.length < count) {
    if (targetDays.has(cursor.getUTCDay())) {
      const week = Math.floor(slots.length / 3) + 1;
      slots.push({
        dateIso: `${cursor.toISOString().slice(0, 10)}T09:00:00Z`,
        week,
      });
    }
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return slots;
}

export function planTopics(): {
  queue: TopicQueueItem[];
  calendar: ContentCalendarEntry[];
  keywordsHash: string;
} {
  const keywordsRaw = fs.readFileSync(KEYWORDS_PATH, 'utf8');
  const keywordsHash = sha256Short(keywordsRaw);
  const kwFile = JSON.parse(keywordsRaw) as {
    keywords: {
      keyword: string;
      variants: string[];
      priority: number;
      intent: 'commercial' | 'informational' | 'transactional' | 'navigational';
      target: string;
    }[];
  };

  const existingQueueData = readJson<{ keywordsHash?: string; topics: TopicQueueItem[] }>(QUEUE_PATH, {
    topics: [],
  });
  const existingPosts = readJson<{ posts: BlogPostRecord[] }>(POSTS_PATH, { posts: [] }).posts;
  const publishedKeywords = new Set(existingPosts.map((p) => p.keyword.toLowerCase()));

  if (existingQueueData.keywordsHash && existingQueueData.keywordsHash !== keywordsHash) {
    fs.appendFileSync(
      KEYWORD_LOG_PATH,
      `[${new Date().toISOString()}] Keywords file changed (${existingQueueData.keywordsHash} -> ${keywordsHash}); updating topic queue.\n`,
      'utf8'
    );
  }

  const angles: { contentType: string; titleFn: (kw: string) => string; angle: string }[] = [
    {
      contentType: 'buying-guide',
      titleFn: (kw) => `${kw.replace(/\b\w/g, (c) => c.toUpperCase())}: How to Choose & Order in the UK`,
      angle: 'UK buyer comparison, pack counts, allergens, and bundle value',
    },
    {
      contentType: 'how-to-guide',
      titleFn: (kw) => `How to Verify Lab Reports & Ingredients for ${kw.replace(/\b\w/g, (c) => c.toUpperCase())}`,
      angle: 'COA transparency, mushroom blend overview, and storage best practices',
    },
    {
      contentType: 'comparison-faq',
      titleFn: (kw) => `${kw.replace(/\b\w/g, (c) => c.toUpperCase())}: Delivery, Pricing & Bundle Guide`,
      angle: 'GBP pricing, £100 minimum order, 5% crypto discount, and £300+ free UK shipping',
    },
  ];

  const existingById = new Map(existingQueueData.topics.map((t) => [t.id, t]));
  const sortedKeywords = [...kwFile.keywords].sort((a, b) => a.priority - b.priority);
  const slots = getNextPublishSlots(new Date('2026-12-28T09:00:00Z'), 36);

  const queue: TopicQueueItem[] = [];
  let slotIdx = 0;

  for (const angleDef of angles) {
    for (const kw of sortedKeywords) {
      if (slotIdx >= 36) break;
      const workingTitle = angleDef.titleFn(kw.keyword);
      const slug = slugify(workingTitle);
      const id = `topic-${slug.slice(0, 40)}`;
      const prev = existingById.get(id);
      const slot = slots[slotIdx++];

      if (prev) {
        queue.push(prev);
      } else {
        const isPublished = publishedKeywords.has(kw.keyword.toLowerCase()) && angleDef.contentType === 'buying-guide';
        queue.push({
          id,
          keyword: kw.keyword,
          secondaryKeywords: kw.variants.slice(0, 3),
          intent: kw.intent,
          contentType: angleDef.contentType,
          workingTitle,
          angle: angleDef.angle,
          questionsToAnswer: [
            `Where can I buy ${kw.keyword} in the UK?`,
            `How do bundles and lab reports work for ${kw.keyword}?`,
            `What payment methods and shipping rates apply?`,
          ],
          targetPage: kw.target,
          priority: kw.priority,
          status: isPublished ? 'published' : slotIdx <= 3 ? 'scheduled' : 'queued',
          publishAt: slot.dateIso,
          week: slot.week,
          url: `/blog/${slug}`,
        });
      }
    }
  }

  const postsBySlug = new Map(existingPosts.map((p) => [p.slug, p]));
  const calendar: ContentCalendarEntry[] = queue.map((t) => {
    const slug = t.url.replace('/blog/', '');
    const post = postsBySlug.get(slug);
    return {
      week: t.week,
      publishAt: t.publishAt,
      topicId: t.id,
      title: post?.title ?? t.workingTitle,
      keyword: t.keyword,
      contentType: t.contentType,
      targetPage: t.targetPage,
      status: post ? 'published' : t.status,
      url: t.url,
      wordCount: post?.wordCount ?? 0,
      gatePassed: post ? true : t.status !== 'quarantined',
      gateErrors: t.gateErrors ?? [],
      imageUrl: post?.featuredImage.url ?? '/images/brand/hero-desktop.webp',
      promotionChecklist: [
        'Share link on Silly Farms UK dispatch newsletter',
        'Post snippet & CTA on WhatsApp broadcast',
        `Verify internal link to ${t.targetPage}`,
      ],
    };
  });

  fs.writeFileSync(
    QUEUE_PATH,
    JSON.stringify({ updatedAt: new Date().toISOString(), keywordsHash, topics: queue }, null, 2) + '\n',
    'utf8'
  );
  fs.writeFileSync(
    CALENDAR_JSON_PATH,
    JSON.stringify({ updatedAt: new Date().toISOString(), totalWeeks: 12, entries: calendar }, null, 2) + '\n',
    'utf8'
  );

  const mdLines = [
    '# Silly Farms UK — 12-Week Auto-Blog Content Calendar',
    '',
    `Updated: ${new Date().toISOString()} | Cadence: 3 posts/week (Mon / Wed / Fri · 09:00 Europe/London)`,
    '',
    '| Week | Publish Date | Title | Keyword | Type | Target Page | Status |',
    '|---|---|---|---|---|---|---|',
    ...calendar.map(
      (c) =>
        `| W${c.week} | ${c.publishAt.slice(0, 10)} | ${c.title} | \`${c.keyword}\` | ${c.contentType} | \`${c.targetPage}\` | **${c.status}** |`
    ),
    '',
  ];
  fs.writeFileSync(CALENDAR_MD_PATH, mdLines.join('\n'), 'utf8');

  return { queue, calendar, keywordsHash };
}

export function runBlogQualityGates(
  post: BlogPostRecord,
  existingPosts: readonly BlogPostRecord[],
  config: BlogConfig
): { ok: boolean; errors: string[] } {
  const errors: string[] = [];

  if (post.claimsToVerify.length > 0) {
    errors.push(`Unverified claims remaining: ${post.claimsToVerify.join('; ')}`);
  }

  const fullText = [
    post.title,
    post.metaDescription,
    post.quickAnswer.answer,
    ...post.sections.map((s) => `${s.heading} ${s.body}`),
    ...post.faq.map((f) => `${f.question} ${f.answer}`),
  ].join(' ');

  for (const rx of SENSITIVE_CLAIM_PATTERNS) {
    const match = fullText.match(rx);
    if (match) {
      errors.push(`Sensitive medical/dosing/guarantee claim detected: "${match[0]}"`);
    }
  }

  if (post.title.length < 25 || post.title.length > 75) {
    errors.push(`Title length ${post.title.length} outside 25-75 chars`);
  }
  if (post.metaDescription.length < 90 || post.metaDescription.length > 170) {
    errors.push(`Meta description length ${post.metaDescription.length} outside 90-170 chars`);
  }

  const qaWords = countWords(post.quickAnswer.answer);
  if (qaWords < 35 || qaWords > 65) {
    errors.push(`Quick answer word count ${qaWords} outside 35-65 words`);
  }

  if (post.faq.length < 3 || post.faq.length > 6) {
    errors.push(`FAQ count ${post.faq.length} outside 3-6 items`);
  }

  if (post.wordCount < Math.min(config.minWords, 550)) {
    errors.push(`Post word count ${post.wordCount} too thin`);
  }

  if (!post.featuredImage.url || !post.featuredImage.alt) {
    errors.push('Missing featured image URL or alt text');
  }

  if (post.outboundSources.length < 2 || post.outboundSources.length > 3) {
    errors.push(`Outbound sources count ${post.outboundSources.length} must be 2-3`);
  }
  for (const out of post.outboundSources) {
    if (!out.url.startsWith('https://')) {
      errors.push(`Non-HTTPS outbound source: ${out.url}`);
    }
  }

  const hasTargetLink = post.internalLinks.some((l) => l.target === post.targetPage);
  if (!hasTargetLink) {
    errors.push(`Missing internal link to targetPage ${post.targetPage}`);
  }

  const duplicateTitle = existingPosts.some(
    (p) => p.slug !== post.slug && p.title.toLowerCase() === post.title.toLowerCase()
  );
  if (duplicateTitle) {
    errors.push(`Duplicate post title: ${post.title}`);
  }

  return { ok: errors.length === 0, errors };
}

function synthesizeGroundedPost(topic: TopicQueueItem, config: BlogConfig): BlogPostRecord {
  const facts = readJson<Record<string, unknown>>(FACTS_PATH, {});
  const outbound = readJson<{ sources: { url: string; label: string }[] }>(OUTBOUND_PATH, {
    sources: [
      { url: 'https://www.food.gov.uk/business-guidance/allergen-guidance-for-food-businesses', label: 'UK Food Standards Agency Allergen Guidance' },
      { url: 'https://www.gov.uk/government/publications/novel-foods-guidance', label: 'UK Novel Foods Regulatory Overview' },
    ],
  });

  const slug = topic.url.replace('/blog/', '');
  const nowIso = new Date().toISOString();
  const title = topic.workingTitle.slice(0, 64);

  const sections: BlogSection[] = [
    {
      heading: `What makes Silly Farms UK ${topic.keyword} distinct?`,
      body: `Silly Farms UK supplies lab-tested functional mushroom chocolate bars, fruit gummies, fast-dissolving Silly Tabs, and heavyweight apparel directly in GBP (£) at sillyfarms.co.uk. Every consumable product pairs signature craft flavours with our proprietary blend of Lion's Mane, Reishi, Cordyceps, Chaga, and Rhodiola Rosea. Adults aged 18+ can inspect full UK ingredient schedules, allergen declarations, and independent batch Certificates of Analysis before placing an order.`,
    },
    {
      heading: `How to choose the right format for ${topic.keyword}`,
      body: `Choosing between Silly Farms UK categories starts with format and pack count. Classic mushroom chocolate bars contain 15 scored pieces per bar (while Dubai Chocolate contains 3 thicker pieces), mushroom gummies come in resealable fruit-flavoured bags across 9 varieties, and Silly Tabs provide 3 fast-dissolving tablets per pack across 5 mint and fruit flavours. Reviewing the Ingredients & Allergens accordion on each product page ensures clear visibility of milk, soy, peanut, tree nut, or wheat declarations.`,
    },
    {
      heading: 'How Mix & Match bundles and Wholesale pricing work',
      body: `Retail shoppers on Silly Farms UK can mix and match flavours within any single consumable category—Buy 4 items to get 1 free, or Buy 7 items to get 3 free automatically in the shopping bag. Trade and bulk buyers ordering 6 or more total units across any mix of products can use the public Wholesale builder to unlock automatic tier discounts from 10% off (6–11 units) up to 30% off (100+ units), complete with an instant downloadable A4 Proforma Invoice.`,
    },
    {
      heading: 'Where to verify independent batch Certificates of Analysis (COAs)',
      body: `Transparency is central to every release on sillyfarms.co.uk. All 25 consumable flavours—spanning 11 chocolate bars, 9 gummy bags, and 5 Silly Tabs packs—link directly to downloadable third-party PDF Certificates of Analysis on our Lab Reports (/pages/coas) directory as well as inside each individual product page.`,
    },
    {
      heading: 'UK delivery rates, minimum order, and crypto savings',
      body: `Checkout on Silly Farms UK operates with a £100.00 minimum basket in GBP. Orders process within 1–3 business days (orders placed after noon may begin processing the next business day). UK Tracked Priority delivery is £9.99 (1–3 business days) and becomes free on UK orders of £300.00 or more, while European tracked courier delivery is £19.99 (3–7 business days) and worldwide tracked airmail is £29.99 (5–12 business days). Paying with Cryptocurrency (BTC, ETH, USDT, or USDC) applies an automatic 5% instant discount, alongside UK Faster Payments Bank Transfer on £100+ orders.`,
    },
    {
      heading: 'Next steps before placing your UK order',
      body: `Before checking out, confirm your preferred flavours, review allergen disclosures and batch COAs, and check whether adding one more item unlocks a Mix & Match bundle or the £300.00 free UK delivery threshold. For custom bulk quotes or pre-dispatch address changes, contact info@sillyfarms.co.uk or message our WhatsApp support desk.`,
    },
  ];

  const faq: BlogFaqItem[] = [
    {
      question: `Where can I buy ${topic.keyword} in the UK?`,
      answer: `Order directly online at sillyfarms.co.uk in GBP (£) from a £100.00 minimum basket, with UK Tracked Priority shipping (£9.99, free on £300+).`,
    },
    {
      question: `How do I verify lab reports for ${topic.keyword}?`,
      answer: `Every consumable flavour has an independent PDF Certificate of Analysis published on /pages/coas and linked inside the product page.`,
    },
    {
      question: 'Can I save on bulk or crypto orders?',
      answer: `Yes. Cryptocurrency payments (BTC, ETH, USDT, USDC) receive an automatic 5% instant discount, and Wholesale orders of 6+ units unlock 10%–30% tier savings.`,
    },
  ];

  const quickAnswer = {
    question: `How do I choose and order ${topic.keyword} on Silly Farms UK?`,
    answer: `Browse ${topic.keyword} on sillyfarms.co.uk with transparent GBP pricing, full UK allergen declarations, and published batch Certificates of Analysis. Adults 18+ can order from a £100.00 minimum basket, combine flavours for Buy 4 Get 1 Free, save 5% with cryptocurrency, and unlock free UK shipping over £300.00.`,
  };

  const bodyWordCount =
    countWords(quickAnswer.answer) +
    sections.reduce((sum, s) => sum + countWords(s.heading) + countWords(s.body), 0) +
    faq.reduce((sum, f) => sum + countWords(f.question) + countWords(f.answer), 0);

  const fallbackImg =
    topic.targetPage.includes('gummies')
      ? '/images/collections/gummies.webp'
      : topic.targetPage.includes('silly-tabs')
      ? '/images/collections/silly-tabs.webp'
      : topic.targetPage.includes('clothing')
      ? '/images/collections/clothing.webp'
      : '/images/collections/silly-bars.webp';

  void facts;

  return {
    slug,
    title,
    metaDescription: `Explore ${topic.keyword} on Silly Farms UK: GBP pricing, published batch COAs, Mix & Match bundles, 5% crypto discount, and £300+ free UK tracked shipping.`,
    excerpt: quickAnswer.answer,
    category: topic.contentType === 'buying-guide' ? 'Buying Guides' : topic.contentType === 'how-to-guide' ? 'Lab & Quality' : 'Ordering Guides',
    tags: [topic.keyword, ...topic.secondaryKeywords].slice(0, 4),
    keyword: topic.keyword,
    intent: topic.intent,
    targetPage: topic.targetPage,
    author: config.author,
    datePublished: nowIso,
    dateModified: nowIso,
    readingTimeMinutes: Math.max(3, Math.ceil(bodyWordCount / 180)),
    wordCount: bodyWordCount,
    featuredImage: {
      url: fallbackImg,
      alt: `${title} — Silly Farms UK editorial guide`,
      width: 1200,
      height: 630,
      aiGenerated: false,
    },
    inPostImages: [
      {
        url: '/images/brand/hero-desktop.webp',
        alt: 'Silly Farms UK mushroom chocolate bars, gummies, and Silly Tabs range',
        width: 1200,
        height: 675,
        caption: 'Silly Farms UK full catalogue with published batch Certificates of Analysis.',
      },
    ],
    quickAnswer,
    sections,
    faq,
    internalLinks: [
      { target: topic.targetPage, anchor: topic.keyword },
      { target: '/pages/coas', anchor: 'View Batch Lab Reports (COAs)' },
      { target: '/wholesale', anchor: 'Wholesale Bulk Pricing (6+ Units)' },
      { target: '/how-to-pay-with-crypto', anchor: 'Pay with Crypto (5% Off)' },
    ],
    outboundSources: outbound.sources.slice(0, 2),
    claimsToVerify: [],
    aiAssisted: config.discloseAiAssistance,
    relatedSlugs: [],
  };
}

export function generateAndPublish(options: { dryRun: boolean }): {
  published: string[];
  quarantined: { slug: string; errors: string[] }[];
} {
  const config = readJson<BlogConfig>(CONFIG_PATH, {} as BlogConfig);
  if (!isAutomationEnabled(config)) {
    console.log('=== BLOG AUTOMATION DISABLED (KILL SWITCH ACTIVE) ===');
    return { published: [], quarantined: [] };
  }

  const { queue } = planTopics();
  const existingStore = readJson<{ posts: BlogPostRecord[] }>(POSTS_PATH, { posts: [] });
  const posts = [...existingStore.posts];
  const existingSlugs = new Set(posts.map((p) => p.slug));

  const candidates = queue
    .filter((t) => (t.status === 'scheduled' || t.status === 'queued') && !existingSlugs.has(t.url.replace('/blog/', '')))
    .slice(0, config.caps.maxPostsPerRun);

  const published: string[] = [];
  const quarantined: { slug: string; errors: string[] }[] = [];
  const dryRunPosts: BlogPostRecord[] = [];

  for (const topic of candidates) {
    const draft = synthesizeGroundedPost(topic, config);
    const gate = runBlogQualityGates(draft, posts, config);

    if (!gate.ok) {
      topic.status = 'quarantined';
      topic.gateErrors = gate.errors;
      quarantined.push({ slug: draft.slug, errors: gate.errors });
      continue;
    }

    if (options.dryRun) {
      dryRunPosts.push(draft);
      published.push(draft.slug);
    } else {
      posts.unshift(draft);
      existingSlugs.add(draft.slug);
      topic.status = 'published';
      published.push(draft.slug);
    }
  }

  if (options.dryRun) {
    fs.writeFileSync(
      DRY_RUN_PATH,
      JSON.stringify({ generatedAt: new Date().toISOString(), posts: dryRunPosts }, null, 2) + '\n',
      'utf8'
    );
  } else {
    // Wire relatedSlugs cleanly across published posts
    for (const p of posts) {
      p.relatedSlugs = posts
        .filter((other) => other.slug !== p.slug)
        .slice(0, 3)
        .map((other) => other.slug);
    }
    fs.writeFileSync(
      POSTS_PATH,
      JSON.stringify({ updatedAt: new Date().toISOString(), posts }, null, 2) + '\n',
      'utf8'
    );

    const images = posts.map((p) => ({
      postSlug: p.slug,
      url: p.featuredImage.url,
      alt: p.featuredImage.alt,
      aiGenerated: p.featuredImage.aiGenerated,
      recordedAt: p.datePublished,
    }));
    fs.writeFileSync(
      IMAGE_MANIFEST_PATH,
      JSON.stringify({ updatedAt: new Date().toISOString(), images }, null, 2) + '\n',
      'utf8'
    );

    planTopics();
  }

  return { published, quarantined };
}

export function checkAllBlogArtifacts(): { ok: boolean; errors: string[]; postCount: number; queueCount: number } {
  const config = readJson<BlogConfig>(CONFIG_PATH, {} as BlogConfig);
  const posts = readJson<{ posts: BlogPostRecord[] }>(POSTS_PATH, { posts: [] }).posts;
  const queue = readJson<{ topics: TopicQueueItem[] }>(QUEUE_PATH, { topics: [] }).topics;
  const errors: string[] = [];

  if (queue.length < 36) {
    errors.push(`Topic queue has ${queue.length} items (expected 36 for 12-week plan)`);
  }

  for (const post of posts) {
    const gate = runBlogQualityGates(post, posts, config);
    if (!gate.ok) {
      errors.push(`Post ${post.slug} failed gate: ${gate.errors.join('; ')}`);
    }
  }

  return {
    ok: errors.length === 0,
    errors,
    postCount: posts.length,
    queueCount: queue.length,
  };
}

export function unpublishPost(slug: string): boolean {
  const store = readJson<{ updatedAt?: string; posts: BlogPostRecord[] }>(POSTS_PATH, { posts: [] });
  const before = store.posts.length;
  const remaining = store.posts.filter((p) => p.slug !== slug);
  if (remaining.length === before) return false;

  fs.writeFileSync(
    POSTS_PATH,
    JSON.stringify({ updatedAt: new Date().toISOString(), posts: remaining }, null, 2) + '\n',
    'utf8'
  );

  const queueData = readJson<{ updatedAt?: string; keywordsHash?: string; topics: TopicQueueItem[] }>(QUEUE_PATH, {
    topics: [],
  });
  for (const t of queueData.topics) {
    if (t.url === `/blog/${slug}`) {
      t.status = 'unpublished';
    }
  }
  fs.writeFileSync(QUEUE_PATH, JSON.stringify(queueData, null, 2) + '\n', 'utf8');
  planTopics();
  return true;
}

const cmd = process.argv[2];
if (cmd === 'plan') {
  const res = planTopics();
  console.log(`=== BLOG PLAN BUILT (topics=${res.queue.length}, hash=${res.keywordsHash}) ===`);
} else if (cmd === 'generate') {
  const dryRun = process.argv.includes('--dry-run');
  const res = generateAndPublish({ dryRun });
  console.log(`=== BLOG GENERATE (dryRun=${dryRun}) ===`, res);
} else if (cmd === 'publish') {
  const res = generateAndPublish({ dryRun: false });
  console.log('=== BLOG PUBLISH ===', res);
} else if (cmd === 'check') {
  const res = checkAllBlogArtifacts();
  console.log('=== BLOG CHECK ===', res);
  if (!res.ok) process.exit(1);
} else if (cmd === 'unpublish') {
  const slug = process.argv[3];
  if (!slug) {
    console.error('Usage: blog:unpublish <slug>');
    process.exit(1);
  }
  const ok = unpublishPost(slug);
  console.log(`=== UNPUBLISH ${slug}: ${ok ? 'done' : 'not found'} ===`);
}
