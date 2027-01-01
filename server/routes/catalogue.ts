import { Router, type Response } from 'express';
import type {
  AvailabilityFilter,
  PriceRangeFilter,
  ProductFilterOptions,
  ProductSortOption,
} from '../../src/types/product.ts';
import { sanitizePlainText } from '../middleware/security.ts';
import {
  CatalogueServiceUnavailableError,
  getActiveCatalogueProvider,
  getPublicCollectionBySlug,
  getPublicProductBySlug,
  listPublicCollections,
  listPublicProducts,
  validateCheckoutPreview,
} from '../services/catalogue/publicCatalogueService.ts';

export const catalogueRouter = Router();

const ALLOWED_PRICE_RANGES = new Set<PriceRangeFilter>([
  'all',
  'under-20',
  '20-to-30',
  'over-30',
]);
const ALLOWED_AVAILABILITY = new Set<AvailabilityFilter>([
  'all',
  'in-stock',
  'pre-order',
]);
const ALLOWED_SORTS = new Set<ProductSortOption>([
  'featured',
  'name-asc',
  'name-desc',
  'price-asc',
  'price-desc',
]);

function setPublicSafeCatalogueCacheHeader(res: Response): void {
  // Short conservative edge/browser cache ONLY for approved public 200 responses
  // so compliance withdrawals/rejections take effect promptly while Vercel CDN serves repeat requests fast.
  res.setHeader('Cache-Control', 'public, max-age=30, s-maxage=300, stale-while-revalidate=3600');
}

function setNoStoreHeader(res: Response): void {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
}

function parsePositiveInt(raw: unknown, fallback: number, max: number): number {
  if (typeof raw !== 'string') return fallback;
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed) || parsed < 1) return fallback;
  return Math.min(max, parsed);
}

function parseCatalogueFilters(reqQuery: Record<string, unknown>): ProductFilterOptions {
  const collectionSlug = sanitizePlainText(reqQuery.collection, 120);
  const category = sanitizePlainText(reqQuery.category, 120);
  const variantOption = sanitizePlainText(reqQuery.variantOption, 120);
  const query = sanitizePlainText(reqQuery.q, 120);

  const rawPrice = sanitizePlainText(reqQuery.priceRange ?? reqQuery.price, 32) as PriceRangeFilter;
  const rawAvailability = sanitizePlainText(
    reqQuery.availability,
    32
  ) as AvailabilityFilter;
  const rawSort = sanitizePlainText(reqQuery.sort, 32) as ProductSortOption;

  return {
    collectionSlug: collectionSlug || undefined,
    category: category || undefined,
    priceRange: ALLOWED_PRICE_RANGES.has(rawPrice) ? rawPrice : 'all',
    availability: ALLOWED_AVAILABILITY.has(rawAvailability) ? rawAvailability : 'all',
    variantOption: variantOption || undefined,
    query: query || undefined,
    sort: ALLOWED_SORTS.has(rawSort) ? rawSort : 'featured',
    page: parsePositiveInt(reqQuery.page, 1, 500),
    pageSize: parsePositiveInt(reqQuery.pageSize, 9, 48),
  };
}

function handleCatalogueRouteError(err: unknown, res: Response, next: (e: unknown) => void): void {
  setNoStoreHeader(res);
  if (err instanceof CatalogueServiceUnavailableError) {
    res.status(503).json({
      error: 'The public catalogue database is temporarily unavailable.',
      code: err.code,
      provider: getActiveCatalogueProvider(),
    });
    return;
  }
  next(err);
}

catalogueRouter.get('/catalogue/collections', async (_req, res, next) => {
  try {
    const collections = await listPublicCollections();
    setPublicSafeCatalogueCacheHeader(res);
    res.json({
      collections,
      provider: getActiveCatalogueProvider(),
    });
  } catch (err) {
    handleCatalogueRouteError(err, res, next);
  }
});

catalogueRouter.get('/catalogue/collections/:slug', async (req, res, next) => {
  try {
    const slug = sanitizePlainText(req.params.slug, 120).toLowerCase();
    if (!slug) {
      setNoStoreHeader(res);
      res.status(404).json({ error: 'Collection not found.' });
      return;
    }

    const collection = await getPublicCollectionBySlug(slug);
    if (!collection) {
      setNoStoreHeader(res);
      res.status(404).json({ error: 'Collection not found.' });
      return;
    }

    const filters = parseCatalogueFilters(req.query as Record<string, unknown>);
    const products = await listPublicProducts({
      ...filters,
      collectionSlug: slug,
    });

    setPublicSafeCatalogueCacheHeader(res);
    res.json({
      collection,
      products,
      provider: getActiveCatalogueProvider(),
    });
  } catch (err) {
    handleCatalogueRouteError(err, res, next);
  }
});

catalogueRouter.get('/catalogue/products', async (req, res, next) => {
  try {
    const filters = parseCatalogueFilters(req.query as Record<string, unknown>);
    const result = await listPublicProducts(filters);
    setPublicSafeCatalogueCacheHeader(res);
    res.json({
      ...result,
      provider: getActiveCatalogueProvider(),
    });
  } catch (err) {
    handleCatalogueRouteError(err, res, next);
  }
});

catalogueRouter.get('/catalogue/search', async (req, res, next) => {
  try {
    const filters = parseCatalogueFilters(req.query as Record<string, unknown>);
    const result = await listPublicProducts({
      ...filters,
      pageSize: parsePositiveInt(req.query.pageSize, 12, 48),
    });
    setPublicSafeCatalogueCacheHeader(res);
    res.json({
      ...result,
      query: filters.query ?? '',
      provider: getActiveCatalogueProvider(),
    });
  } catch (err) {
    handleCatalogueRouteError(err, res, next);
  }
});

catalogueRouter.get('/catalogue/products/:slug', async (req, res, next) => {
  try {
    const slug = sanitizePlainText(req.params.slug, 160).toLowerCase();
    if (!slug) {
      setNoStoreHeader(res);
      res.status(404).json({ error: 'Catalogue item not found.' });
      return;
    }

    const found = await getPublicProductBySlug(slug);
    if (!found) {
      setNoStoreHeader(res);
      res.status(404).json({ error: 'Catalogue item not found.' });
      return;
    }

    setPublicSafeCatalogueCacheHeader(res);
    res.json({
      product: found.product,
      related: found.related,
      provider: getActiveCatalogueProvider(),
    });
  } catch (err) {
    handleCatalogueRouteError(err, res, next);
  }
});

catalogueRouter.post('/catalogue/checkout-preview', async (req, res, next) => {
  setNoStoreHeader(res);
  try {
    const body = req.body as { items?: unknown };
    const rawItems = Array.isArray(body?.items) ? body.items : [];

    const parsedItems = rawItems
      .filter(
        (entry): entry is { productId: string; variantId: string; quantity: number } =>
          typeof entry === 'object' &&
          entry !== null &&
          typeof (entry as { productId?: unknown }).productId === 'string' &&
          typeof (entry as { variantId?: unknown }).variantId === 'string' &&
          typeof (entry as { quantity?: unknown }).quantity === 'number'
      )
      .slice(0, 50)
      .map((entry) => ({
        productId: sanitizePlainText(entry.productId, 80),
        variantId: sanitizePlainText(entry.variantId, 80),
        quantity: Math.max(1, Math.min(99, Math.floor(entry.quantity))),
      }));

    const validation = await validateCheckoutPreview(parsedItems);

    res.status(403).json(validation);
  } catch (err) {
    handleCatalogueRouteError(err, res, next);
  }
});
