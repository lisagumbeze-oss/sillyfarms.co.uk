import crypto from 'crypto';
import { desc, eq, inArray } from 'drizzle-orm';
import { requireDb } from '../client.ts';
import { collections } from '../schema/collections.ts';
import {
  orders,
  paymentSettings,
  type OrderItemSnapshot,
  type OrderRow,
  type PaymentSettingsRow,
} from '../schema/orders.ts';
import { productCollections, products } from '../schema/products.ts';
import { productVariants } from '../schema/variants.ts';
import {
  calculateWholesaleBasketSummary,
  DEFAULT_WHOLESALE_CONFIG,
} from '../../../src/config/wholesale.ts';
import {
  FREE_UK_SHIPPING_THRESHOLD_MINOR as SHARED_FREE_UK_THRESHOLD,
  resolveShippingOption,
  UK_SHIPPING_MINOR,
} from '../../../src/config/shipping.ts';
import {
  calculateSeasonalPromoDiscount,
  DEFAULT_SEASONAL_PROMO,
} from '../../../src/config/seasonalPromo.ts';
import { getServerEnv } from '../../config/env.ts';
import { emailService } from '../../services/email/emailService.ts';
import {
  buildAdminNewOrderEmail,
  buildCustomerOrderCreatedEmail,
  buildCustomerOrderStatusEmail,
} from '../../services/email/templates/orderTemplates.ts';
import { appendAuditLog } from './adminRepository.ts';

export type ManualPaymentMethod = 'BANK_TRANSFER' | 'CRYPTO';
export type CryptoCurrencyCode = 'BTC' | 'ETH' | 'USDT' | 'USDC';
export type OrderStatus =
  | 'AWAITING_PAYMENT'
  | 'PAYMENT_SUBMITTED'
  | 'PAID'
  | 'PROCESSING'
  | 'DISPATCHED'
  | 'DELIVERED'
  | 'CANCELLED'
  | 'REFUNDED';

const ALLOWED_ORDER_TRANSITIONS: Readonly<Record<OrderStatus, ReadonlySet<OrderStatus>>> = {
  AWAITING_PAYMENT: new Set(['PAYMENT_SUBMITTED', 'PAID', 'CANCELLED']),
  PAYMENT_SUBMITTED: new Set(['PAID', 'CANCELLED']),
  PAID: new Set(['PROCESSING', 'DISPATCHED', 'DELIVERED', 'CANCELLED', 'REFUNDED']),
  PROCESSING: new Set(['DISPATCHED', 'DELIVERED', 'CANCELLED', 'REFUNDED']),
  DISPATCHED: new Set(['DELIVERED', 'REFUNDED']),
  DELIVERED: new Set(['REFUNDED']),
  CANCELLED: new Set([]),
  REFUNDED: new Set([]),
};

export const FREE_UK_SHIPPING_THRESHOLD_MINOR = SHARED_FREE_UK_THRESHOLD; // £300.00
export const MINIMUM_ORDER_MINOR_UNITS = 10000; // £100.00
export const STANDARD_UK_SHIPPING_MINOR = UK_SHIPPING_MINOR; // £9.99
const BUNDLE_COLLECTION_SLUGS = new Set(['silly-bars', 'gummies', 'silly-tabs']);

export interface CheckoutQuoteInputItem {
  readonly productId: string;
  readonly variantId: string;
  readonly quantity: number;
}

export interface CheckoutQuoteResult {
  readonly items: OrderItemSnapshot[];
  readonly subtotalMinorUnits: number;
  readonly bundleDiscountMinorUnits: number;
  readonly appliedPromoLabel: string | null;
  readonly cryptoDiscountMinorUnits: number;
  readonly shippingMinorUnits: number;
  readonly totalMinorUnits: number;
  readonly preCryptoTotalMinorUnits: number;
  readonly minimumOrderMinorUnits: number;
  readonly meetsMinimumOrder: boolean;
  readonly bankTransferMinOrderMinorUnits: number;
  readonly bankTransferEligible: boolean;
  readonly cryptoDiscountPercent: number;
  readonly freeShippingThresholdMinorUnits: number;
}

export interface PublicPaymentInstructions {
  readonly paymentMethod: ManualPaymentMethod;
  readonly cryptoCurrency: CryptoCurrencyCode | null;
  readonly amountGbpMinorUnits: number;
  readonly referenceToQuote: string;
  readonly bankDetails?: {
    readonly accountName: string;
    readonly sortCode: string;
    readonly accountNumber: string;
    readonly iban: string;
    readonly instructions: string;
  };
  readonly cryptoDetails?: {
    readonly currency: CryptoCurrencyCode;
    readonly walletAddress: string;
    readonly discountPercent: number;
    readonly instructions: string;
  };
}

function mergeEnvPaymentFallbacks(row: PaymentSettingsRow): PaymentSettingsRow {
  return {
    ...row,
    bankAccountName:
      row.bankAccountName.trim() ||
      process.env.MANUAL_BANK_ACCOUNT_NAME?.trim() ||
      'Silly Farms UK Ltd',
    bankSortCode: row.bankSortCode.trim() || process.env.MANUAL_BANK_SORT_CODE?.trim() || '',
    bankAccountNumber:
      row.bankAccountNumber.trim() || process.env.MANUAL_BANK_ACCOUNT_NUMBER?.trim() || '',
    bankIban: row.bankIban.trim() || process.env.MANUAL_BANK_IBAN?.trim() || '',
    cryptoBtcAddress:
      row.cryptoBtcAddress.trim() || process.env.MANUAL_CRYPTO_BTC_ADDRESS?.trim() || '',
    cryptoEthAddress:
      row.cryptoEthAddress.trim() || process.env.MANUAL_CRYPTO_ETH_ADDRESS?.trim() || '',
    cryptoUsdtAddress:
      row.cryptoUsdtAddress.trim() || process.env.MANUAL_CRYPTO_USDT_ADDRESS?.trim() || '',
    cryptoUsdcAddress:
      row.cryptoUsdcAddress.trim() || process.env.MANUAL_CRYPTO_USDC_ADDRESS?.trim() || '',
  };
}

export async function getPaymentSettings(): Promise<PaymentSettingsRow> {
  const db = requireDb();
  const [existing] = await db
    .select()
    .from(paymentSettings)
    .where(eq(paymentSettings.settingKey, 'default'))
    .limit(1);

  if (existing) {
    return mergeEnvPaymentFallbacks(existing);
  }

  const [created] = await db
    .insert(paymentSettings)
    .values({
      settingKey: 'default',
      bankTransferEnabled: true,
      bankMinOrderMinorUnits: 10000,
      cryptoEnabled: true,
      cryptoDiscountPercent: 5,
    })
    .returning();

  return mergeEnvPaymentFallbacks(created);
}

export async function updatePaymentSettings(input: {
  bankTransferEnabled?: boolean;
  bankMinOrderMinorUnits?: number;
  bankAccountName?: string;
  bankSortCode?: string;
  bankAccountNumber?: string;
  bankIban?: string;
  bankInstructions?: string;
  cryptoEnabled?: boolean;
  cryptoDiscountPercent?: number;
  cryptoBtcAddress?: string;
  cryptoEthAddress?: string;
  cryptoUsdtAddress?: string;
  cryptoUsdcAddress?: string;
  cryptoInstructions?: string;
  actorUserId?: string;
  actorEmail?: string;
  ipAddress?: string | null;
}): Promise<PaymentSettingsRow> {
  const db = requireDb();
  const current = await getPaymentSettings();

  const [updated] = await db
    .update(paymentSettings)
    .set({
      bankTransferEnabled: input.bankTransferEnabled ?? current.bankTransferEnabled,
      bankMinOrderMinorUnits: input.bankMinOrderMinorUnits ?? current.bankMinOrderMinorUnits,
      bankAccountName: input.bankAccountName ?? current.bankAccountName,
      bankSortCode: input.bankSortCode ?? current.bankSortCode,
      bankAccountNumber: input.bankAccountNumber ?? current.bankAccountNumber,
      bankIban: input.bankIban ?? current.bankIban,
      bankInstructions: input.bankInstructions ?? current.bankInstructions,
      cryptoEnabled: input.cryptoEnabled ?? current.cryptoEnabled,
      cryptoDiscountPercent: input.cryptoDiscountPercent ?? current.cryptoDiscountPercent,
      cryptoBtcAddress: input.cryptoBtcAddress ?? current.cryptoBtcAddress,
      cryptoEthAddress: input.cryptoEthAddress ?? current.cryptoEthAddress,
      cryptoUsdtAddress: input.cryptoUsdtAddress ?? current.cryptoUsdtAddress,
      cryptoUsdcAddress: input.cryptoUsdcAddress ?? current.cryptoUsdcAddress,
      cryptoInstructions: input.cryptoInstructions ?? current.cryptoInstructions,
      updatedAt: new Date(),
    })
    .where(eq(paymentSettings.id, current.id))
    .returning();

  await appendAuditLog(db, {
    actorUserId: input.actorUserId ?? null,
    actorEmail: input.actorEmail ?? null,
    action: 'PAYMENT_SETTINGS_UPDATED',
    targetType: 'payment_settings',
    targetId: updated.id,
    details: {
      bankTransferEnabled: updated.bankTransferEnabled,
      bankMinOrderMinorUnits: updated.bankMinOrderMinorUnits,
      cryptoEnabled: updated.cryptoEnabled,
      cryptoDiscountPercent: updated.cryptoDiscountPercent,
    },
    ipAddress: input.ipAddress ?? null,
  });

  return mergeEnvPaymentFallbacks(updated);
}

function calculateCategoryFreeCount(totalQuantity: number): number {
  const fullSevens = Math.floor(totalQuantity / 7);
  const remainder = totalQuantity % 7;
  return fullSevens * 3 + (remainder >= 4 ? 1 : 0);
}

export async function calculateManualCheckoutQuote(
  rawItems: readonly CheckoutQuoteInputItem[],
  paymentMethod: ManualPaymentMethod,
  shippingCountry = 'United Kingdom'
): Promise<CheckoutQuoteResult> {
  if (rawItems.length === 0) {
    const err = new Error('Your shopping bag is empty.') as Error & { status?: number };
    err.status = 400;
    throw err;
  }

  const db = requireDb();
  const settings = await getPaymentSettings();

  const productIds = Array.from(new Set(rawItems.map((i) => i.productId)));
  const variantIds = Array.from(new Set(rawItems.map((i) => i.variantId)));

  const [prodRows, varRows, colRows] = await Promise.all([
    db.select().from(products).where(inArray(products.id, productIds)),
    db.select().from(productVariants).where(inArray(productVariants.id, variantIds)),
    db
      .select({
        productId: productCollections.productId,
        slug: collections.slug,
      })
      .from(productCollections)
      .innerJoin(collections, eq(productCollections.collectionId, collections.id))
      .where(inArray(productCollections.productId, productIds)),
  ]);

  const prodById = new Map(prodRows.map((p) => [p.id, p]));
  const varById = new Map(varRows.map((v) => [v.id, v]));
  const colSlugByProdId = new Map<string, string>();
  for (const c of colRows) {
    if (!colSlugByProdId.has(c.productId)) {
      colSlugByProdId.set(c.productId, c.slug);
    }
  }

  // Merge duplicate variants
  const qtyByVariant = new Map<string, { productId: string; variantId: string; quantity: number }>();
  for (const item of rawItems) {
    const safeQty = Math.max(1, Math.min(500, Math.floor(item.quantity)));
    const existing = qtyByVariant.get(item.variantId);
    if (existing) {
      existing.quantity = Math.min(500, existing.quantity + safeQty);
    } else {
      qtyByVariant.set(item.variantId, {
        productId: item.productId,
        variantId: item.variantId,
        quantity: safeQty,
      });
    }
  }

  const items: OrderItemSnapshot[] = [];
  const bundleUnitPricesByCat = new Map<string, number[]>();
  let subtotalMinorUnits = 0;

  for (const entry of qtyByVariant.values()) {
    const product = prodById.get(entry.productId);
    const variant = varById.get(entry.variantId);

    if (
      !product ||
      !variant ||
      variant.productId !== product.id ||
      product.publicationStatus !== 'PUBLISHED' ||
      product.productStatus !== 'APPROVED' ||
      product.complianceStatus !== 'APPROVED' ||
      product.containsControlledSubstance ||
      variant.variantStatus === 'ARCHIVED' ||
      variant.priceMinorUnits <= 0
    ) {
      const err = new Error(
        `One or more items in your bag are unavailable for checkout.`
      ) as Error & { status?: number };
      err.status = 400;
      throw err;
    }

    const colSlug = colSlugByProdId.get(product.id) ?? 'all';
    const lineTotal = variant.priceMinorUnits * entry.quantity;
    subtotalMinorUnits += lineTotal;

    const firstImg = Array.isArray(product.publicImagesJson)
      ? product.publicImagesJson[0]?.url ?? ''
      : '';

    items.push({
      productId: product.id,
      productSlug: product.slug,
      productName: product.name,
      collectionSlug: colSlug,
      variantId: variant.id,
      variantTitle: variant.variantName,
      sku: variant.sku ?? 'UNASSIGNED',
      unitPriceMinorUnits: variant.priceMinorUnits,
      quantity: entry.quantity,
      lineTotalMinorUnits: lineTotal,
      imageUrl: firstImg,
    });

    if (BUNDLE_COLLECTION_SLUGS.has(colSlug)) {
      const list = bundleUnitPricesByCat.get(colSlug) ?? [];
      for (let i = 0; i < entry.quantity; i += 1) {
        list.push(variant.priceMinorUnits);
      }
      bundleUnitPricesByCat.set(colSlug, list);
    }
  }

  let bundleDiscountMinorUnits = 0;
  for (const prices of bundleUnitPricesByCat.values()) {
    const freeCount = calculateCategoryFreeCount(prices.length);
    if (freeCount > 0) {
      const sortedAsc = [...prices].sort((a, b) => a - b);
      for (let i = 0; i < freeCount && i < sortedAsc.length; i += 1) {
        bundleDiscountMinorUnits += sortedAsc[i];
      }
    }
  }

  const wholesaleSummary = calculateWholesaleBasketSummary(
    items.map((i) => ({
      productId: i.productId,
      productSlug: i.productSlug,
      productName: i.productName,
      category: prodById.get(i.productId)?.category ?? i.collectionSlug,
      variantId: i.variantId,
      variantTitle: i.variantTitle,
      sku: i.sku,
      basePriceMinorUnits: i.unitPriceMinorUnits,
      quantity: i.quantity,
    })),
    DEFAULT_WHOLESALE_CONFIG
  );

  const promoKillSwitch = process.env.SEASONAL_PROMO_ENABLED?.trim().toLowerCase();
  const promoConfig =
    promoKillSwitch === 'false' || promoKillSwitch === '0'
      ? { ...DEFAULT_SEASONAL_PROMO, enabled: false }
      : DEFAULT_SEASONAL_PROMO;
  const seasonalPromo = calculateSeasonalPromoDiscount(subtotalMinorUnits, promoConfig);

  // Never double-stack retail bundle, wholesale tier, or seasonal promo discounts: apply the single best discount
  const appliedDiscountMinorUnits = Math.max(
    bundleDiscountMinorUnits,
    wholesaleSummary.totalSavingsMinorUnits,
    seasonalPromo.discountMinorUnits
  );

  const appliedPromoLabel =
    appliedDiscountMinorUnits <= 0
      ? null
      : wholesaleSummary.totalSavingsMinorUnits >= bundleDiscountMinorUnits &&
        wholesaleSummary.totalSavingsMinorUnits >= seasonalPromo.discountMinorUnits
      ? `Wholesale ${wholesaleSummary.activeTier.label} Savings`
      : seasonalPromo.discountMinorUnits > bundleDiscountMinorUnits
      ? `${promoConfig.title} (${seasonalPromo.appliedTier?.label ?? ''})`
      : 'Mix & Match Bundle Savings';

  const afterBundleMinor = Math.max(0, subtotalMinorUnits - appliedDiscountMinorUnits);
  const shippingInfo = resolveShippingOption(shippingCountry, afterBundleMinor);
  const shippingMinorUnits = shippingInfo.effectiveMinorUnits;
  const preCryptoTotalMinorUnits = afterBundleMinor + shippingMinorUnits;

  const cryptoDiscountMinorUnits =
    paymentMethod === 'CRYPTO'
      ? Math.round((afterBundleMinor * settings.cryptoDiscountPercent) / 100)
      : 0;

  const totalMinorUnits = Math.max(0, preCryptoTotalMinorUnits - cryptoDiscountMinorUnits);
  const meetsMinimumOrder = preCryptoTotalMinorUnits >= MINIMUM_ORDER_MINOR_UNITS;
  const bankTransferEligible =
    settings.bankTransferEnabled &&
    meetsMinimumOrder &&
    preCryptoTotalMinorUnits >= settings.bankMinOrderMinorUnits;

  return {
    items,
    subtotalMinorUnits,
    bundleDiscountMinorUnits: appliedDiscountMinorUnits,
    appliedPromoLabel,
    cryptoDiscountMinorUnits,
    shippingMinorUnits,
    totalMinorUnits,
    preCryptoTotalMinorUnits,
    minimumOrderMinorUnits: MINIMUM_ORDER_MINOR_UNITS,
    meetsMinimumOrder,
    bankTransferMinOrderMinorUnits: settings.bankMinOrderMinorUnits,
    bankTransferEligible,
    cryptoDiscountPercent: settings.cryptoDiscountPercent,
    freeShippingThresholdMinorUnits: FREE_UK_SHIPPING_THRESHOLD_MINOR,
  };
}

export function buildPaymentInstructionsForOrder(
  order: OrderRow,
  settings: PaymentSettingsRow
): PublicPaymentInstructions {
  const method = order.paymentMethod as ManualPaymentMethod;
  if (method === 'BANK_TRANSFER') {
    return {
      paymentMethod: 'BANK_TRANSFER',
      cryptoCurrency: null,
      amountGbpMinorUnits: order.totalMinorUnits,
      referenceToQuote: order.orderNumber,
      bankDetails: {
        accountName: settings.bankAccountName || 'Silly Farms UK Ltd',
        sortCode: settings.bankSortCode || 'Contact info@sillyfarms.co.uk for UK Sort Code',
        accountNumber:
          settings.bankAccountNumber || 'Contact info@sillyfarms.co.uk for Account Number',
        iban: settings.bankIban || '',
        instructions: settings.bankInstructions,
      },
    };
  }

  const coin = (order.cryptoCurrency as CryptoCurrencyCode | null) ?? 'BTC';
  const walletMap: Record<CryptoCurrencyCode, string> = {
    BTC: settings.cryptoBtcAddress,
    ETH: settings.cryptoEthAddress,
    USDT: settings.cryptoUsdtAddress,
    USDC: settings.cryptoUsdcAddress,
  };

  return {
    paymentMethod: 'CRYPTO',
    cryptoCurrency: coin,
    amountGbpMinorUnits: order.totalMinorUnits,
    referenceToQuote: order.orderNumber,
    cryptoDetails: {
      currency: coin,
      walletAddress:
        walletMap[coin] ||
        `Contact info@sillyfarms.co.uk quoting ${order.orderNumber} for ${coin} deposit address`,
      discountPercent: settings.cryptoDiscountPercent,
      instructions: settings.cryptoInstructions,
    },
  };
}

function generateOrderNumber(): string {
  const now = new Date();
  const ymd = `${now.getUTCFullYear()}${String(now.getUTCMonth() + 1).padStart(2, '0')}${String(
    now.getUTCDate()
  ).padStart(2, '0')}`;
  const rand = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `SF-${ymd}-${rand}`;
}

export async function createManualOrder(input: {
  idempotencyKey?: string | null;
  paymentMethod: ManualPaymentMethod;
  cryptoCurrency?: CryptoCurrencyCode | null;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  shippingAddressLine1: string;
  shippingAddressLine2?: string | null;
  shippingCity: string;
  shippingPostcode: string;
  shippingCountry?: string;
  orderNotes?: string | null;
  socialProofOptOut?: boolean;
  items: readonly CheckoutQuoteInputItem[];
}): Promise<{ order: OrderRow; paymentInstructions: PublicPaymentInstructions }> {
  const db = requireDb();
  const settings = await getPaymentSettings();

  if (input.idempotencyKey) {
    const [existing] = await db
      .select()
      .from(orders)
      .where(eq(orders.idempotencyKey, input.idempotencyKey))
      .limit(1);
    if (existing) {
      return {
        order: existing,
        paymentInstructions: buildPaymentInstructionsForOrder(existing, settings),
      };
    }
  }

  if (input.paymentMethod === 'BANK_TRANSFER' && !settings.bankTransferEnabled) {
    const err = new Error('Bank transfer payments are currently unavailable.') as Error & {
      status?: number;
    };
    err.status = 400;
    throw err;
  }

  if (input.paymentMethod === 'CRYPTO' && !settings.cryptoEnabled) {
    const err = new Error('Cryptocurrency payments are currently unavailable.') as Error & {
      status?: number;
    };
    err.status = 400;
    throw err;
  }

  const shippingCountry = input.shippingCountry?.trim() || 'United Kingdom';
  const quote = await calculateManualCheckoutQuote(
    input.items,
    input.paymentMethod,
    shippingCountry
  );

  if (!quote.meetsMinimumOrder) {
    const shortfall = ((MINIMUM_ORDER_MINOR_UNITS - quote.preCryptoTotalMinorUnits) / 100).toFixed(2);
    const err = new Error(
      `Minimum order is £100.00. Please add £${shortfall} more to your bag before placing an order.`
    ) as Error & { status?: number };
    err.status = 400;
    throw err;
  }

  if (input.paymentMethod === 'BANK_TRANSFER' && !quote.bankTransferEligible) {
    const minPounds = (settings.bankMinOrderMinorUnits / 100).toFixed(2);
    const err = new Error(
      `Bank transfer is only available for orders of £${minPounds} or more. Choose Cryptocurrency for all order amounts with a ${settings.cryptoDiscountPercent}% discount.`
    ) as Error & { status?: number };
    err.status = 400;
    throw err;
  }

  const orderNumber = generateOrderNumber();
  const selectedCrypto =
    input.paymentMethod === 'CRYPTO' ? input.cryptoCurrency ?? 'BTC' : null;

  const [created] = await db
    .insert(orders)
    .values({
      orderNumber,
      idempotencyKey: input.idempotencyKey ?? null,
      status: 'AWAITING_PAYMENT',
      paymentMethod: input.paymentMethod,
      cryptoCurrency: selectedCrypto,
      customerName: input.customerName.trim(),
      customerEmail: input.customerEmail.trim().toLowerCase(),
      customerPhone: input.customerPhone.trim(),
      shippingAddressLine1: input.shippingAddressLine1.trim(),
      shippingAddressLine2: input.shippingAddressLine2?.trim() || null,
      shippingCity: input.shippingCity.trim(),
      shippingPostcode: input.shippingPostcode.trim().toUpperCase(),
      shippingCountry,
      orderNotes: input.orderNotes?.trim() || null,
      socialProofOptOut: Boolean(input.socialProofOptOut),
      subtotalMinorUnits: quote.subtotalMinorUnits,
      bundleDiscountMinorUnits: quote.bundleDiscountMinorUnits,
      cryptoDiscountMinorUnits: quote.cryptoDiscountMinorUnits,
      shippingMinorUnits: quote.shippingMinorUnits,
      totalMinorUnits: quote.totalMinorUnits,
      currency: 'GBP',
      itemsJson: quote.items,
    })
    .returning();

  const paymentInstructions = buildPaymentInstructionsForOrder(created, settings);

  // Non-blocking new-order emails: Customer + separate Admin send
  try {
    const env = getServerEnv();
    const customerEmailContent = buildCustomerOrderCreatedEmail({
      order: created,
      paymentInstructions,
    });
    await emailService.sendTransactionalEmail({
      to: created.customerEmail,
      templateName: customerEmailContent.templateName,
      idempotencyKey: `order:${created.id}:CREATED:customer`,
      subject: customerEmailContent.subject,
      html: customerEmailContent.html,
      text: customerEmailContent.text,
    });

    if (env.newOrderAdminTrigger === 'created') {
      const adminEmailContent = buildAdminNewOrderEmail(created);
      for (const adminRecipient of env.adminOrderEmails) {
        await emailService.sendTransactionalEmail({
          to: adminRecipient,
          templateName: adminEmailContent.templateName,
          idempotencyKey: `order:${created.id}:CREATED:admin:${adminRecipient}`,
          subject: adminEmailContent.subject,
          html: adminEmailContent.html,
          text: adminEmailContent.text,
        });
      }
    }
  } catch {
    // Email failure must never block order creation
  }

  return {
    order: created,
    paymentInstructions,
  };
}

export async function submitOrderPaymentProof(input: {
  orderNumber: string;
  customerEmail: string;
  paymentReference: string;
}): Promise<OrderRow> {
  const db = requireDb();
  const [existing] = await db
    .select()
    .from(orders)
    .where(eq(orders.orderNumber, input.orderNumber.trim().toUpperCase()))
    .limit(1);

  if (!existing) {
    const err = new Error('Order not found.') as Error & { status?: number };
    err.status = 404;
    throw err;
  }

  if (existing.customerEmail.toLowerCase() !== input.customerEmail.trim().toLowerCase()) {
    const err = new Error('Order email does not match this order.') as Error & { status?: number };
    err.status = 403;
    throw err;
  }

  const nextStatus =
    existing.status === 'AWAITING_PAYMENT' ? 'PAYMENT_SUBMITTED' : existing.status;

  const [updated] = await db
    .update(orders)
    .set({
      paymentReference: input.paymentReference.trim(),
      status: nextStatus,
      updatedAt: new Date(),
    })
    .where(eq(orders.id, existing.id))
    .returning();

  return updated;
}

export async function listAdminOrders(limit = 100): Promise<OrderRow[]> {
  const db = requireDb();
  return db
    .select()
    .from(orders)
    .orderBy(desc(orders.createdAt))
    .limit(Math.min(200, Math.max(1, limit)));
}

export async function updateAdminOrderStatus(input: {
  orderId: string;
  status: OrderStatus;
  actorUserId: string;
  actorEmail: string;
  ipAddress?: string | null;
  reason?: string | null;
  trackingNumber?: string | null;
  emailMode?: 'auto' | 'linked-update';
}): Promise<OrderRow | null> {
  const db = requireDb();

  const [existing] = await db
    .select()
    .from(orders)
    .where(eq(orders.id, input.orderId))
    .limit(1);

  if (!existing) return null;
  if (existing.status === input.status) {
    return existing;
  }

  const allowedNext = ALLOWED_ORDER_TRANSITIONS[existing.status as OrderStatus];
  if (allowedNext && !allowedNext.has(input.status)) {
    const err = new Error(
      `Invalid order status transition from ${existing.status} to ${input.status}.`
    ) as Error & { status?: number };
    err.status = 400;
    throw err;
  }

  const [updated] = await db
    .update(orders)
    .set({
      status: input.status,
      updatedAt: new Date(),
    })
    .where(eq(orders.id, input.orderId))
    .returning();

  if (!updated) return null;

  await appendAuditLog(db, {
    actorUserId: input.actorUserId,
    actorEmail: input.actorEmail,
    action: 'ORDER_STATUS_UPDATED',
    targetType: 'order',
    targetId: updated.id,
    details: {
      orderNumber: updated.orderNumber,
      previousStatus: existing.status,
      status: input.status,
      reason: input.reason ?? null,
    },
    ipAddress: input.ipAddress ?? null,
  });

  // Strict rule: status-change emails go to the CUSTOMER ONLY (never admin, never CC/BCC)
  // When triggered via linked-update from Admin Order Update Emails, suppress the automatic email
  // so only ONE customer email is sent.
  try {
    if (input.emailMode !== 'linked-update') {
      const statusEmail = buildCustomerOrderStatusEmail({
        order: updated,
        newStatus: input.status,
        trackingNumber: input.trackingNumber,
        reason: input.reason,
      });
      if (statusEmail) {
        await emailService.sendTransactionalEmail({
          to: updated.customerEmail,
          templateName: statusEmail.templateName,
          idempotencyKey: `order:${updated.id}:${input.status}:customer`,
          subject: statusEmail.subject,
          html: statusEmail.html,
          text: statusEmail.text,
        });
      }
    }

    const env = getServerEnv();
    if (env.newOrderAdminTrigger === 'paid' && input.status === 'PAID') {
      const adminEmailContent = buildAdminNewOrderEmail(updated);
      for (const adminRecipient of env.adminOrderEmails) {
        await emailService.sendTransactionalEmail({
          to: adminRecipient,
          templateName: adminEmailContent.templateName,
          idempotencyKey: `order:${updated.id}:CREATED:admin:${adminRecipient}`,
          subject: adminEmailContent.subject,
          html: adminEmailContent.html,
          text: adminEmailContent.text,
        });
      }
    }
  } catch {
    // Email failure must never roll back status update
  }

  return updated;
}

export async function resendCustomerOrderEmail(input: {
  orderId: string;
  actorUserId: string;
  actorEmail: string;
  ipAddress?: string | null;
}) {
  const db = requireDb();
  const [order] = await db.select().from(orders).where(eq(orders.id, input.orderId)).limit(1);
  if (!order) return null;

  const settings = await getPaymentSettings();
  const emailContent =
    order.status === 'AWAITING_PAYMENT' || order.status === 'PAYMENT_SUBMITTED'
      ? buildCustomerOrderCreatedEmail({
          order,
          paymentInstructions: buildPaymentInstructionsForOrder(order, settings),
        })
      : buildCustomerOrderStatusEmail({ order, newStatus: order.status });

  if (!emailContent) return null;

  const result = await emailService.sendTransactionalEmail({
    to: order.customerEmail,
    templateName: emailContent.templateName,
    idempotencyKey: `order:${order.id}:${order.status}:customer:resend:${Date.now()}`,
    subject: emailContent.subject,
    html: emailContent.html,
    text: emailContent.text,
  });

  await appendAuditLog(db, {
    actorUserId: input.actorUserId,
    actorEmail: input.actorEmail,
    action: 'ORDER_EMAIL_RESENT',
    targetType: 'order',
    targetId: order.id,
    details: { orderNumber: order.orderNumber, status: order.status, deliveryStatus: result.status },
    ipAddress: input.ipAddress ?? null,
  });

  return result;
}

export async function updateAdminOrderDetails(input: {
  orderId: string;
  customerName?: string;
  customerEmail?: string;
  customerPhone?: string;
  shippingAddressLine1?: string;
  shippingAddressLine2?: string | null;
  shippingCity?: string;
  shippingPostcode?: string;
  shippingCountry?: string;
  paymentReference?: string | null;
  orderNotes?: string | null;
  status?: OrderStatus;
  actorUserId: string;
  actorEmail: string;
  ipAddress?: string | null;
}): Promise<OrderRow | null> {
  const db = requireDb();
  const [existing] = await db.select().from(orders).where(eq(orders.id, input.orderId)).limit(1);
  if (!existing) return null;

  const [updated] = await db
    .update(orders)
    .set({
      customerName: input.customerName?.trim() ?? existing.customerName,
      customerEmail: input.customerEmail?.trim().toLowerCase() ?? existing.customerEmail,
      customerPhone: input.customerPhone?.trim() ?? existing.customerPhone,
      shippingAddressLine1: input.shippingAddressLine1?.trim() ?? existing.shippingAddressLine1,
      shippingAddressLine2:
        input.shippingAddressLine2 !== undefined
          ? input.shippingAddressLine2?.trim() || null
          : existing.shippingAddressLine2,
      shippingCity: input.shippingCity?.trim() ?? existing.shippingCity,
      shippingPostcode:
        input.shippingPostcode?.trim().toUpperCase() ?? existing.shippingPostcode,
      shippingCountry: input.shippingCountry?.trim() ?? existing.shippingCountry,
      paymentReference:
        input.paymentReference !== undefined
          ? input.paymentReference?.trim() || null
          : existing.paymentReference,
      orderNotes:
        input.orderNotes !== undefined
          ? input.orderNotes?.trim() || null
          : existing.orderNotes,
      status: input.status ?? existing.status,
      updatedAt: new Date(),
    })
    .where(eq(orders.id, input.orderId))
    .returning();

  if (!updated) return null;

  await appendAuditLog(db, {
    actorUserId: input.actorUserId,
    actorEmail: input.actorEmail,
    action: 'ORDER_EDITED',
    targetType: 'order',
    targetId: updated.id,
    details: { orderNumber: updated.orderNumber, status: updated.status },
    ipAddress: input.ipAddress ?? null,
  });

  return updated;
}

export async function deleteAdminOrder(input: {
  orderId: string;
  actorUserId: string;
  actorEmail: string;
  ipAddress?: string | null;
}): Promise<OrderRow | null> {
  const db = requireDb();
  const [deleted] = await db
    .delete(orders)
    .where(eq(orders.id, input.orderId))
    .returning();

  if (!deleted) return null;

  await appendAuditLog(db, {
    actorUserId: input.actorUserId,
    actorEmail: input.actorEmail,
    action: 'ORDER_DELETED',
    targetType: 'order',
    targetId: deleted.id,
    details: { orderNumber: deleted.orderNumber, customerEmail: deleted.customerEmail },
    ipAddress: input.ipAddress ?? null,
  });

  return deleted;
}
