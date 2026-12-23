import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { and, desc, eq, gte, inArray, lte } from 'drizzle-orm';
import { BEST_SELLER_SLUGS, FIVE_STAR_HIGHLIGHTS } from '../../src/data/referenceContent.ts';
import { getDb } from '../db/client.ts';
import { collections } from '../db/schema/collections.ts';
import { orders, type OrderItemSnapshot } from '../db/schema/orders.ts';
import { productCollections, products } from '../db/schema/products.ts';
import { productVariants } from '../db/schema/variants.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const CONFIG_PATH = path.resolve(__dirname, '../../seo/social-proof.config.json');

export type SocialProofItemType =
  | 'purchase'
  | 'aggregate'
  | 'bestseller'
  | 'rating'
  | 'low_stock'
  | 'delivery';

export type SocialProofProductKind = 'retail' | 'wholesale' | 'promo';

export interface SocialProofConfig {
  readonly enabled: boolean;
  readonly displaySeconds: number;
  readonly startDelaySeconds: number;
  readonly intervalSeconds: number;
  readonly maxPerSession: number;
  readonly dataWindowDays: number;
  readonly minimumDelayMinutes: number;
  readonly minOrdersToEnablePurchases: number;
  readonly kThreshold: number;
  readonly locationGranularityByCountry: Readonly<Record<string, string>>;
  readonly productKindsEnabled: {
    readonly retail: boolean;
    readonly wholesale: boolean;
    readonly promo: boolean;
  };
  readonly showQuantity: boolean;
  readonly excludeCategories: readonly string[];
  readonly excludeProducts: readonly string[];
  readonly excludePages: readonly string[];
  readonly fallbackTypesEnabled: {
    readonly aggregatePurchases: boolean;
    readonly bestseller: boolean;
    readonly newArrival: boolean;
    readonly backInStock: boolean;
    readonly customerRating: boolean;
    readonly lowStock: boolean;
    readonly deliveryInfo: boolean;
  };
  readonly position: 'bottom-left' | 'bottom-right';
  readonly theme: 'dark' | 'light';
  readonly previewMode: boolean;
}

export interface SocialProofNoticeItem {
  readonly id: string;
  readonly type: SocialProofItemType;
  readonly productId: string;
  readonly productName: string;
  readonly productImage: string;
  readonly productUrl: string;
  readonly productKind: SocialProofProductKind;
  readonly locationLabel: string;
  readonly timeBucket: string;
  readonly subtitle: string;
  readonly promoName?: string;
  readonly quantityLabel?: string;
}

export interface SocialProofFeedResponse {
  readonly enabled: boolean;
  readonly mode: 'purchases' | 'fallback' | 'disabled' | 'empty';
  readonly qualifyingOrderCount: number;
  readonly items: readonly SocialProofNoticeItem[];
  readonly clientConfig: {
    readonly displaySeconds: number;
    readonly startDelaySeconds: number;
    readonly intervalSeconds: number;
    readonly maxPerSession: number;
    readonly excludePages: readonly string[];
    readonly position: 'bottom-left' | 'bottom-right';
    readonly theme: 'dark' | 'light';
  };
}

export interface EligibleProductInput {
  readonly id: string;
  readonly slug: string;
  readonly name: string;
  readonly category: string;
  readonly imageUrl: string;
  readonly collectionSlug: string;
  readonly inStock: boolean;
  readonly lowStockCount: number | null;
}

export interface QualifyingOrderInput {
  readonly id: string;
  readonly status: string;
  readonly customerEmail: string;
  readonly orderNotes: string | null;
  readonly socialProofOptOut: boolean;
  readonly shippingCity: string;
  readonly shippingCountry: string;
  readonly bundleDiscountMinorUnits: number;
  readonly cryptoDiscountMinorUnits: number;
  readonly itemsJson: readonly OrderItemSnapshot[];
  readonly createdAt: Date;
}

const DEFAULT_CONFIG: SocialProofConfig = {
  enabled: true,
  displaySeconds: 4,
  startDelaySeconds: 9,
  intervalSeconds: 30,
  maxPerSession: 4,
  dataWindowDays: 14,
  minimumDelayMinutes: 15,
  minOrdersToEnablePurchases: 5,
  kThreshold: 3,
  locationGranularityByCountry: {
    GB: 'city_or_region',
    'United Kingdom': 'city_or_region',
    US: 'state',
    'United States': 'state',
    CA: 'province',
    AU: 'state',
    NG: 'state_or_city',
    EU: 'country',
    default: 'country',
  },
  productKindsEnabled: {
    retail: true,
    wholesale: false,
    promo: true,
  },
  showQuantity: false,
  excludeCategories: [
    'medical',
    'health',
    'sexual-wellness',
    'intimate',
    'pregnancy',
    'fertility',
    'adult',
    'medications',
    'children',
  ],
  excludeProducts: [],
  excludePages: ['/checkout', '/cart', '/admin', '/pages/contact', '/contact', '/policies/', '/404'],
  fallbackTypesEnabled: {
    aggregatePurchases: true,
    bestseller: true,
    newArrival: false,
    backInStock: false,
    customerRating: true,
    lowStock: true,
    deliveryInfo: true,
  },
  position: 'bottom-left',
  theme: 'dark',
  previewMode: false,
};

const UK_CITY_TO_REGION: Readonly<Record<string, string>> = {
  london: 'England',
  manchester: 'England',
  birmingham: 'England',
  leeds: 'England',
  liverpool: 'England',
  bristol: 'England',
  sheffield: 'England',
  newcastle: 'England',
  nottingham: 'England',
  brighton: 'England',
  oxford: 'England',
  cambridge: 'England',
  york: 'England',
  edinburgh: 'Scotland',
  glasgow: 'Scotland',
  aberdeen: 'Scotland',
  dundee: 'Scotland',
  cardiff: 'Wales',
  swansea: 'Wales',
  newport: 'Wales',
  belfast: 'Northern Ireland',
  derry: 'Northern Ireland',
};

const CACHE_TTL_MS = 180_000;
let cachedFeed: { expiresAt: number; payload: SocialProofFeedResponse } | null = null;

export function clearSocialProofCacheForTests(): void {
  cachedFeed = null;
}

export function loadSocialProofConfig(): SocialProofConfig {
  let fileConfig: Partial<SocialProofConfig> = {};
  try {
    if (fs.existsSync(CONFIG_PATH)) {
      const raw = fs.readFileSync(CONFIG_PATH, 'utf8');
      fileConfig = JSON.parse(raw) as Partial<SocialProofConfig>;
    }
  } catch {
    fileConfig = {};
  }

  const envKillSwitch = process.env.SOCIAL_PROOF_ENABLED?.trim().toLowerCase();
  const isEnabled =
    envKillSwitch === 'false' || envKillSwitch === '0'
      ? false
      : fileConfig.enabled ?? DEFAULT_CONFIG.enabled;

  return {
    ...DEFAULT_CONFIG,
    ...fileConfig,
    enabled: isEnabled,
    displaySeconds: Math.max(3, fileConfig.displaySeconds ?? DEFAULT_CONFIG.displaySeconds),
    startDelaySeconds: Math.max(4, fileConfig.startDelaySeconds ?? DEFAULT_CONFIG.startDelaySeconds),
    intervalSeconds: Math.max(15, fileConfig.intervalSeconds ?? DEFAULT_CONFIG.intervalSeconds),
    maxPerSession: Math.max(1, fileConfig.maxPerSession ?? DEFAULT_CONFIG.maxPerSession),
    dataWindowDays: Math.min(30, Math.max(1, fileConfig.dataWindowDays ?? DEFAULT_CONFIG.dataWindowDays)),
    minimumDelayMinutes: Math.max(15, fileConfig.minimumDelayMinutes ?? DEFAULT_CONFIG.minimumDelayMinutes),
    minOrdersToEnablePurchases: Math.max(
      1,
      fileConfig.minOrdersToEnablePurchases ?? DEFAULT_CONFIG.minOrdersToEnablePurchases
    ),
    kThreshold: Math.max(2, fileConfig.kThreshold ?? DEFAULT_CONFIG.kThreshold),
    productKindsEnabled: {
      ...DEFAULT_CONFIG.productKindsEnabled,
      ...(fileConfig.productKindsEnabled ?? {}),
    },
    fallbackTypesEnabled: {
      ...DEFAULT_CONFIG.fallbackTypesEnabled,
      ...(fileConfig.fallbackTypesEnabled ?? {}),
    },
    previewMode:
      process.env.NODE_ENV === 'production' ? false : Boolean(fileConfig.previewMode),
  };
}

function normalizeCity(raw: string): string {
  const cleaned = raw.trim().replace(/\s+/g, ' ');
  if (!cleaned) return '';
  return cleaned
    .split(' ')
    .map((part) => (part.length > 0 ? part[0].toUpperCase() + part.slice(1).toLowerCase() : ''))
    .join(' ');
}

export function formatTimeBucket(createdAt: Date, now: Date = new Date()): string {
  const diffMs = Math.max(0, now.getTime() - createdAt.getTime());
  const diffMinutes = Math.floor(diffMs / 60_000);
  if (diffMinutes < 60) {
    const bucketed = Math.max(15, Math.floor(diffMinutes / 5) * 5);
    return `${bucketed} minutes ago`;
  }
  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours === 1) return '1 hour ago';
  if (diffHours < 24) return `${diffHours} hours ago`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays === 1) return '1 day ago';
  return `${diffDays} days ago`;
}

export function anonymizeLocation(input: {
  shippingCity: string;
  shippingCountry: string;
  cityCounts: ReadonlyMap<string, number>;
  regionCounts: ReadonlyMap<string, number>;
  kThreshold: number;
}): string {
  const country = input.shippingCountry.trim() || 'United Kingdom';
  const city = normalizeCity(input.shippingCity);
  const cityKey = `${country.toLowerCase()}::${city.toLowerCase()}`;

  if (city && (input.cityCounts.get(cityKey) ?? 0) >= input.kThreshold) {
    return city;
  }

  if (country.toLowerCase() === 'united kingdom' || country.toLowerCase() === 'gb') {
    const region = UK_CITY_TO_REGION[city.toLowerCase()] ?? '';
    if (region && (input.regionCounts.get(region.toLowerCase()) ?? 0) >= input.kThreshold) {
      return region;
    }
    return 'United Kingdom';
  }

  return country;
}

function isOrderQualifying(
  order: QualifyingOrderInput,
  config: SocialProofConfig,
  now: Date
): boolean {
  if (order.status !== 'PAID' && order.status !== 'DISPATCHED') return false;
  if (order.socialProofOptOut) return false;

  const emailLower = order.customerEmail.trim().toLowerCase();
  if (emailLower.endsWith('@sillyfarms.co.uk') || emailLower.includes('+test@')) {
    return false;
  }
  if (order.orderNotes && /\[test\]|internal\s+order/i.test(order.orderNotes)) {
    return false;
  }

  const ageMs = now.getTime() - order.createdAt.getTime();
  const minDelayMs = config.minimumDelayMinutes * 60_000;
  const maxWindowMs = config.dataWindowDays * 24 * 60 * 60_000;
  if (ageMs < minDelayMs || ageMs > maxWindowMs) {
    return false;
  }

  return Array.isArray(order.itemsJson) && order.itemsJson.length > 0;
}

function isProductExcluded(
  product: { slug: string; category: string },
  config: SocialProofConfig
): boolean {
  const catLower = product.category.trim().toLowerCase();
  if (config.excludeCategories.some((c) => catLower.includes(c.trim().toLowerCase()))) {
    return true;
  }
  if (config.excludeProducts.includes(product.slug)) {
    return true;
  }
  return false;
}

function buildEphemeralNoticeId(seed: string): string {
  return crypto.createHash('sha256').update(seed).digest('hex').slice(0, 16);
}

export function buildSocialProofFromData(input: {
  config: SocialProofConfig;
  orders: readonly QualifyingOrderInput[];
  products: readonly EligibleProductInput[];
  now?: Date;
}): SocialProofFeedResponse {
  const now = input.now ?? new Date();
  const { config } = input;

  const clientConfig = {
    displaySeconds: config.displaySeconds,
    startDelaySeconds: config.startDelaySeconds,
    intervalSeconds: config.intervalSeconds,
    maxPerSession: config.maxPerSession,
    excludePages: config.excludePages,
    position: config.position,
    theme: config.theme,
  };

  if (!config.enabled) {
    return {
      enabled: false,
      mode: 'disabled',
      qualifyingOrderCount: 0,
      items: [],
      clientConfig,
    };
  }

  const eligibleProductsById = new Map<string, EligibleProductInput>();
  for (const prod of input.products) {
    if (prod.inStock && !isProductExcluded(prod, config)) {
      eligibleProductsById.set(prod.id, prod);
    }
  }

  const qualifyingOrders = input.orders.filter(
    (o) =>
      isOrderQualifying(o, config, now) &&
      o.itemsJson.some((line) => eligibleProductsById.has(line.productId))
  );

  const cityCounts = new Map<string, number>();
  const regionCounts = new Map<string, number>();
  for (const ord of qualifyingOrders) {
    const country = (ord.shippingCountry.trim() || 'United Kingdom').toLowerCase();
    const city = normalizeCity(ord.shippingCity).toLowerCase();
    if (city) {
      const cityKey = `${country}::${city}`;
      cityCounts.set(cityKey, (cityCounts.get(cityKey) ?? 0) + 1);
      const region = UK_CITY_TO_REGION[city];
      if (region) {
        const regKey = region.toLowerCase();
        regionCounts.set(regKey, (regionCounts.get(regKey) ?? 0) + 1);
      }
    }
  }

  if (qualifyingOrders.length >= config.minOrdersToEnablePurchases) {
    const purchaseItems: SocialProofNoticeItem[] = [];
    const seenProducts = new Set<string>();

    for (const ord of qualifyingOrders) {
      if (purchaseItems.length >= 30) break;

      const locationLabel = anonymizeLocation({
        shippingCity: ord.shippingCity,
        shippingCountry: ord.shippingCountry,
        cityCounts,
        regionCounts,
        kThreshold: config.kThreshold,
      });
      const timeBucket = formatTimeBucket(ord.createdAt, now);

      const isPromo = ord.bundleDiscountMinorUnits > 0 || ord.cryptoDiscountMinorUnits > 0;
      const productKind: SocialProofProductKind = isPromo && config.productKindsEnabled.promo
        ? 'promo'
        : 'retail';

      if (productKind === 'retail' && !config.productKindsEnabled.retail) continue;

      for (const line of ord.itemsJson) {
        const prod = eligibleProductsById.get(line.productId);
        if (!prod) continue;
        if (seenProducts.has(prod.id)) continue;

        seenProducts.add(prod.id);
        const promoName =
          ord.bundleDiscountMinorUnits > 0
            ? 'Mix & Match Bundle'
            : ord.cryptoDiscountMinorUnits > 0
            ? 'Crypto 5% Off'
            : undefined;

        purchaseItems.push({
          id: buildEphemeralNoticeId(`${ord.id}:${prod.id}`),
          type: 'purchase',
          productId: prod.id,
          productName: prod.name,
          productImage: prod.imageUrl,
          productUrl: `/products/${prod.slug}`,
          productKind,
          locationLabel,
          timeBucket,
          subtitle: `${timeBucket} · Verified purchase`,
          ...(promoName ? { promoName } : {}),
          ...(config.showQuantity && line.quantity > 1
            ? { quantityLabel: `${line.quantity} units` }
            : {}),
        });
        break; // At most one notice per order
      }
    }

    if (purchaseItems.length > 0) {
      return {
        enabled: true,
        mode: 'purchases',
        qualifyingOrderCount: qualifyingOrders.length,
        items: purchaseItems,
        clientConfig,
      };
    }
  }

  // Phase 4: Truthful fallback types when qualifying purchase volume < minimum
  const fallbackItems: SocialProofNoticeItem[] = [];
  const eligibleList = [...eligibleProductsById.values()];
  const bySlug = new Map(eligibleList.map((p) => [p.slug, p]));

  if (config.fallbackTypesEnabled.bestseller) {
    for (const slug of BEST_SELLER_SLUGS) {
      const prod = bySlug.get(slug);
      if (!prod) continue;
      fallbackItems.push({
        id: buildEphemeralNoticeId(`bestseller:${prod.id}`),
        type: 'bestseller',
        productId: prod.id,
        productName: prod.name,
        productImage: prod.imageUrl,
        productUrl: `/products/${prod.slug}`,
        productKind: 'retail',
        locationLabel: 'United Kingdom',
        timeBucket: 'Customer favorite',
        subtitle: 'Bestseller · Lab-tested COA available',
      });
      if (fallbackItems.length >= 4) break;
    }
  }

  if (config.fallbackTypesEnabled.customerRating) {
    for (const rev of FIVE_STAR_HIGHLIGHTS) {
      const prod = bySlug.get(rev.productSlug);
      if (!prod) continue;
      fallbackItems.push({
        id: buildEphemeralNoticeId(`rating:${prod.id}`),
        type: 'rating',
        productId: prod.id,
        productName: prod.name,
        productImage: prod.imageUrl,
        productUrl: `/products/${prod.slug}`,
        productKind: 'retail',
        locationLabel: 'United Kingdom',
        timeBucket: `Rated ${rev.rating}/5`,
        subtitle: `Rated ${rev.rating}.0 ★ by verified customers`,
      });
      if (fallbackItems.length >= 7) break;
    }
  }

  if (config.fallbackTypesEnabled.lowStock) {
    for (const prod of eligibleList) {
      if (prod.lowStockCount !== null && prod.lowStockCount > 0 && prod.lowStockCount <= 5) {
        fallbackItems.push({
          id: buildEphemeralNoticeId(`lowstock:${prod.id}`),
          type: 'low_stock',
          productId: prod.id,
          productName: prod.name,
          productImage: prod.imageUrl,
          productUrl: `/products/${prod.slug}`,
          productKind: 'retail',
          locationLabel: 'UK Stock',
          timeBucket: `Only ${prod.lowStockCount} left`,
          subtitle: `Low stock · Only ${prod.lowStockCount} remaining`,
        });
      }
    }
  }

  if (config.fallbackTypesEnabled.deliveryInfo && eligibleList.length > 0) {
    const leadProd = bySlug.get(BEST_SELLER_SLUGS[0]) ?? eligibleList[0];
    fallbackItems.push({
      id: buildEphemeralNoticeId('delivery:free-uk-60'),
      type: 'delivery',
      productId: leadProd.id,
      productName: 'Free UK Delivery on £300+ Orders',
      productImage: leadProd.imageUrl,
      productUrl: '/collections/all',
      productKind: 'retail',
      locationLabel: 'United Kingdom',
      timeBucket: '1–3 business days',
      subtitle: 'Mix & match bundles · Buy 4 get 1 free',
    });
  }

  return {
    enabled: true,
    mode: fallbackItems.length > 0 ? 'fallback' : 'empty',
    qualifyingOrderCount: qualifyingOrders.length,
    items: fallbackItems.slice(0, 12),
    clientConfig,
  };
}

export async function getSocialProofFeed(options?: {
  bypassCache?: boolean;
}): Promise<SocialProofFeedResponse> {
  const now = new Date();
  if (!options?.bypassCache && cachedFeed && cachedFeed.expiresAt > now.getTime()) {
    return cachedFeed.payload;
  }

  const config = loadSocialProofConfig();
  const db = getDb();

  if (!config.enabled || !db) {
    const disabledPayload = buildSocialProofFromData({
      config: db ? config : { ...config, enabled: false },
      orders: [],
      products: [],
      now,
    });
    cachedFeed = { expiresAt: now.getTime() + CACHE_TTL_MS, payload: disabledPayload };
    return disabledPayload;
  }

  const windowStart = new Date(now.getTime() - config.dataWindowDays * 24 * 60 * 60_000);
  const minDelayCutoff = new Date(now.getTime() - config.minimumDelayMinutes * 60_000);

  const [orderRows, productRows, variantRows, collectionRows] = await Promise.all([
    db
      .select({
        id: orders.id,
        status: orders.status,
        customerEmail: orders.customerEmail,
        orderNotes: orders.orderNotes,
        socialProofOptOut: orders.socialProofOptOut,
        shippingCity: orders.shippingCity,
        shippingCountry: orders.shippingCountry,
        bundleDiscountMinorUnits: orders.bundleDiscountMinorUnits,
        cryptoDiscountMinorUnits: orders.cryptoDiscountMinorUnits,
        itemsJson: orders.itemsJson,
        createdAt: orders.createdAt,
      })
      .from(orders)
      .where(
        and(
          inArray(orders.status, ['PAID', 'DISPATCHED']),
          eq(orders.socialProofOptOut, false),
          gte(orders.createdAt, windowStart),
          lte(orders.createdAt, minDelayCutoff)
        )
      )
      .orderBy(desc(orders.createdAt))
      .limit(100),
    db
      .select({
        id: products.id,
        slug: products.slug,
        name: products.name,
        category: products.category,
        publicImagesJson: products.publicImagesJson,
      })
      .from(products)
      .where(
        and(
          eq(products.publicationStatus, 'PUBLISHED'),
          eq(products.productStatus, 'APPROVED'),
          eq(products.complianceStatus, 'APPROVED'),
          eq(products.containsControlledSubstance, false)
        )
      ),
    db
      .select({
        productId: productVariants.productId,
        availabilityStatus: productVariants.availabilityStatus,
        inventoryQuantity: productVariants.inventoryQuantity,
      })
      .from(productVariants)
      .where(
        and(
          eq(productVariants.variantStatus, 'ACTIVE'),
          inArray(productVariants.availabilityStatus, ['IN_STOCK', 'LOW_STOCK'])
        )
      ),
    db
      .select({
        productId: productCollections.productId,
        collectionSlug: collections.slug,
      })
      .from(productCollections)
      .innerJoin(collections, eq(productCollections.collectionId, collections.id)),
  ]);

  const stockByProductId = new Map<string, { inStock: boolean; lowStockCount: number | null }>();
  for (const v of variantRows) {
    const prev = stockByProductId.get(v.productId);
    const lowCount =
      v.availabilityStatus === 'LOW_STOCK' && v.inventoryQuantity > 0
        ? v.inventoryQuantity
        : null;
    stockByProductId.set(v.productId, {
      inStock: true,
      lowStockCount:
        prev?.lowStockCount !== null && prev?.lowStockCount !== undefined
          ? prev.lowStockCount
          : lowCount,
    });
  }

  const collectionByProductId = new Map<string, string>();
  for (const c of collectionRows) {
    if (!collectionByProductId.has(c.productId)) {
      collectionByProductId.set(c.productId, c.collectionSlug);
    }
  }

  const eligibleProducts: EligibleProductInput[] = productRows.map((p) => {
    const stock = stockByProductId.get(p.id);
    const firstImg = Array.isArray(p.publicImagesJson) ? p.publicImagesJson[0]?.url ?? '' : '';
    return {
      id: p.id,
      slug: p.slug,
      name: p.name,
      category: p.category,
      imageUrl: firstImg,
      collectionSlug: collectionByProductId.get(p.id) ?? 'all',
      inStock: Boolean(stock?.inStock),
      lowStockCount: stock?.lowStockCount ?? null,
    };
  });

  const payload = buildSocialProofFromData({
    config,
    orders: orderRows,
    products: eligibleProducts,
    now,
  });

  cachedFeed = {
    expiresAt: now.getTime() + CACHE_TTL_MS,
    payload,
  };

  return payload;
}

const eventCounters = {
  views: 0,
  clicks: 0,
  dismisses: 0,
};

export function recordSocialProofEvent(eventName: 'view' | 'click' | 'dismiss'): void {
  if (eventName === 'view') eventCounters.views += 1;
  if (eventName === 'click') eventCounters.clicks += 1;
  if (eventName === 'dismiss') eventCounters.dismisses += 1;
}

export function getSocialProofEventCounters(): Readonly<typeof eventCounters> {
  return { ...eventCounters };
}
