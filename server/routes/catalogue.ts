import { Router } from 'express';
import { sanitizePlainText } from '../middleware/security.ts';
import {
  getProductBySlugServer,
  listCollectionsServer,
  listProductsServer,
  validateCheckoutPreviewServer,
} from '../services/catalogueService.ts';

export const catalogueRouter = Router();

catalogueRouter.get('/catalogue/collections', (_req, res) => {
  res.json({
    collections: listCollectionsServer(),
  });
});

catalogueRouter.get('/catalogue/products', (req, res) => {
  const collectionSlug = sanitizePlainText(req.query.collection, 80);
  const category = sanitizePlainText(req.query.category, 80);
  const query = sanitizePlainText(req.query.q, 120);

  const result = listProductsServer({
    collectionSlug: collectionSlug || undefined,
    category: category || undefined,
    query: query || undefined,
  });

  res.json(result);
});

catalogueRouter.get('/catalogue/products/:slug', (req, res) => {
  const slug = sanitizePlainText(req.params.slug, 100);
  const product = getProductBySlugServer(slug);

  if (!product) {
    res.status(404).json({ error: 'Catalogue item not found.' });
    return;
  }

  res.json({ product });
});

catalogueRouter.post('/catalogue/checkout-preview', async (req, res, next) => {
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

    const validation = await validateCheckoutPreviewServer(parsedItems);

    res.status(403).json(validation);
  } catch (err) {
    next(err);
  }
});
