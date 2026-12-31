import { Router } from 'express';
import { z } from 'zod';
import { getServerEnv } from '../config/env.ts';
import {
  calculateManualCheckoutQuote,
  createManualOrder,
  FREE_UK_SHIPPING_THRESHOLD_MINOR,
  getPaymentSettings,
  MINIMUM_ORDER_MINOR_UNITS,
  STANDARD_UK_SHIPPING_MINOR,
  submitOrderPaymentProof,
} from '../db/repositories/orderRepository.ts';
import { getClientIp } from '../middleware/adminAuth.ts';
import { sanitizePlainText } from '../middleware/security.ts';
import { signOrderContactToken } from '../services/contactChannelsService.ts';
import { checkPersistentRateLimit, recordRateLimitFailure } from '../services/rateLimiter.ts';

export const checkoutRouter = Router();

const quoteItemSchema = z.object({
  productId: z.string().uuid(),
  variantId: z.string().uuid(),
  quantity: z.number().int().min(1).max(500),
});

const quoteRequestSchema = z.object({
  paymentMethod: z.enum(['BANK_TRANSFER', 'CRYPTO']).default('CRYPTO'),
  shippingCountry: z.string().trim().min(2).max(64).optional().default('United Kingdom'),
  items: z.array(quoteItemSchema).min(1).max(150),
});

const createOrderSchema = z.object({
  idempotencyKey: z.string().min(6).max(120).optional(),
  paymentMethod: z.enum(['BANK_TRANSFER', 'CRYPTO']),
  cryptoCurrency: z.enum(['BTC', 'ETH', 'USDT', 'USDC']).optional(),
  customerName: z.string().trim().min(2).max(160),
  customerEmail: z.string().trim().email().max(255),
  customerPhone: z.string().trim().min(6, 'Phone number is required.').max(40),
  shippingAddressLine1: z.string().trim().min(3).max(255),
  shippingAddressLine2: z.string().trim().max(255).optional(),
  shippingCity: z.string().trim().min(2).max(120),
  shippingPostcode: z.string().trim().min(3).max(32),
  shippingCountry: z.string().trim().min(2).max(64).optional().default('United Kingdom'),
  orderNotes: z.string().trim().max(1000).optional(),
  ageConfirmed: z.literal(true),
  socialProofOptOut: z.boolean().optional(),
  items: z.array(quoteItemSchema).min(1).max(150),
});

const paymentProofSchema = z.object({
  customerEmail: z.string().trim().email().max(255),
  paymentReference: z.string().trim().min(4).max(180),
});

checkoutRouter.use((_req, res, next) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  next();
});

checkoutRouter.get('/config', async (_req, res, next) => {
  try {
    const env = getServerEnv();
    const settings = await getPaymentSettings();
    res.json({
      liveCheckoutEnabled: env.liveCheckoutEnabled,
      currency: 'GBP',
      minimumOrderMinorUnits: MINIMUM_ORDER_MINOR_UNITS,
      bankTransferEnabled: settings.bankTransferEnabled,
      bankMinOrderMinorUnits: settings.bankMinOrderMinorUnits,
      cryptoEnabled: settings.cryptoEnabled,
      cryptoDiscountPercent: settings.cryptoDiscountPercent,
      supportedCryptoCurrencies: ['BTC', 'ETH', 'USDT', 'USDC'],
      freeShippingThresholdMinorUnits: FREE_UK_SHIPPING_THRESHOLD_MINOR,
      standardShippingMinorUnits: STANDARD_UK_SHIPPING_MINOR,
    });
  } catch (err) {
    next(err);
  }
});

checkoutRouter.post('/quote', async (req, res, next) => {
  try {
    const parsed = quoteRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Invalid basket items for checkout quote.',
        issues: parsed.error.issues.map((i) => i.message),
      });
      return;
    }

    const quote = await calculateManualCheckoutQuote(
      parsed.data.items,
      parsed.data.paymentMethod,
      parsed.data.shippingCountry
    );
    res.json({ quote });
  } catch (err) {
    next(err);
  }
});

checkoutRouter.post('/orders', async (req, res, next) => {
  try {
    const env = getServerEnv();
    if (env.previewMode) {
      res.status(403).json({
        error: 'Checkout is disabled while Preview Mode is active.',
        code: 'PREVIEW_MODE_ACTIVE',
      });
      return;
    }

    const ip = getClientIp(req) ?? 'unknown';
    const rate = await checkPersistentRateLimit('checkout_order', ip);
    if (!rate.allowed) {
      res.status(429).json({
        error: 'Too many order submissions. Please wait a few minutes and try again.',
      });
      return;
    }

    const parsed = createOrderSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Please check your shipping details and selected items.',
        issues: parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`),
      });
      return;
    }

    await recordRateLimitFailure({
      scope: 'checkout_order',
      key: ip,
      maxAttemptsBeforeLock: 15,
      windowMs: 10 * 60_000,
      lockoutMs: 10 * 60_000,
    });

    const headerKey = sanitizePlainText(req.header('Idempotency-Key'), 120);
    const result = await createManualOrder({
      ...parsed.data,
      idempotencyKey: headerKey || parsed.data.idempotencyKey || null,
    });

    res.status(201).json({
      order: {
        id: result.order.id,
        orderNumber: result.order.orderNumber,
        status: result.order.status,
        paymentMethod: result.order.paymentMethod,
        cryptoCurrency: result.order.cryptoCurrency,
        subtotalMinorUnits: result.order.subtotalMinorUnits,
        bundleDiscountMinorUnits: result.order.bundleDiscountMinorUnits,
        cryptoDiscountMinorUnits: result.order.cryptoDiscountMinorUnits,
        shippingMinorUnits: result.order.shippingMinorUnits,
        totalMinorUnits: result.order.totalMinorUnits,
        currency: result.order.currency,
        items: result.order.itemsJson,
        createdAt: result.order.createdAt,
        contactOrderToken: signOrderContactToken(result.order.orderNumber),
      },
      paymentInstructions: result.paymentInstructions,
    });
  } catch (err) {
    next(err);
  }
});

checkoutRouter.post('/orders/:orderNumber/payment-proof', async (req, res, next) => {
  try {
    const orderNumber = sanitizePlainText(req.params.orderNumber, 32);
    if (!orderNumber) {
      res.status(400).json({ error: 'Order number is required.' });
      return;
    }

    const parsed = paymentProofSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Please provide your order email and payment reference or transaction hash.',
      });
      return;
    }

    const updated = await submitOrderPaymentProof({
      orderNumber,
      customerEmail: parsed.data.customerEmail,
      paymentReference: parsed.data.paymentReference,
    });

    res.json({
      orderNumber: updated.orderNumber,
      status: updated.status,
      paymentReference: updated.paymentReference,
    });
  } catch (err) {
    next(err);
  }
});
