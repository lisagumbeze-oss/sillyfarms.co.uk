import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  calculateWholesaleBasketSummary,
  type WholesaleBasketLineInput,
} from '../../src/config/wholesale.ts';
import type { Product, ProductVariant } from '../../src/types/product.ts';
import { formatGBP, formatMinorGBP } from '../../src/utils/currency.ts';
import { getServerEnv } from '../config/env.ts';
import {
  getPublicProductBySlug,
  listPublicProducts,
} from './catalogue/publicCatalogueService.ts';

export type ContactChannel = 'whatsapp' | 'telegram';

export interface ContactChannelsConfig {
  readonly enabled: boolean;
  readonly linkMode: 'server' | 'direct';
  readonly whatsapp: { readonly enabled: boolean };
  readonly telegram: { readonly enabled: boolean };
  readonly dock: {
    readonly side: 'left' | 'right';
    readonly backToTop: boolean;
    readonly showAfterScrollPx: number;
  };
  readonly iconStyle: 'brand' | 'mono' | 'themed';
  readonly showPriceInMessage: boolean;
  readonly messageTemplates: Record<string, Record<string, string>>;
  readonly excludePages: readonly string[];
  readonly telegramClipboardFallback: boolean;
}

const DEFAULT_CONFIG: ContactChannelsConfig = {
  enabled: true,
  linkMode: 'server',
  whatsapp: { enabled: true },
  telegram: { enabled: true },
  dock: { side: 'left', backToTop: true, showAfterScrollPx: 300 },
  iconStyle: 'brand',
  showPriceInMessage: true,
  messageTemplates: {},
  excludePages: ['/admin'],
  telegramClipboardFallback: false,
};

let cachedConfig: { mtimeMs: number; data: ContactChannelsConfig } | null = null;

export function getContactChannelsConfig(): ContactChannelsConfig {
  try {
    const configPath = path.join(process.cwd(), 'contact-channels.config.json');
    if (!fs.existsSync(configPath)) return DEFAULT_CONFIG;
    const stat = fs.statSync(configPath);
    if (cachedConfig && cachedConfig.mtimeMs === stat.mtimeMs) {
      return cachedConfig.data;
    }
    const raw = JSON.parse(fs.readFileSync(configPath, 'utf8')) as Partial<ContactChannelsConfig>;
    const merged: ContactChannelsConfig = {
      ...DEFAULT_CONFIG,
      ...raw,
      whatsapp: { ...DEFAULT_CONFIG.whatsapp, ...(raw.whatsapp ?? {}) },
      telegram: { ...DEFAULT_CONFIG.telegram, ...(raw.telegram ?? {}) },
      dock: { ...DEFAULT_CONFIG.dock, ...(raw.dock ?? {}) },
      messageTemplates: { ...DEFAULT_CONFIG.messageTemplates, ...(raw.messageTemplates ?? {}) },
      excludePages: Array.isArray(raw.excludePages) ? raw.excludePages : DEFAULT_CONFIG.excludePages,
    };
    cachedConfig = { mtimeMs: stat.mtimeMs, data: merged };
    return merged;
  } catch {
    return DEFAULT_CONFIG;
  }
}

// Aggregate non-PII counters (never stores phone numbers, usernames, or customer data)
const aggregateClicks = new Map<string, number>();

export function recordAggregateContactClick(input: {
  channel: ContactChannel;
  location: string;
  productId?: string | null;
  category?: string | null;
  pageType?: string | null;
}): void {
  const safeLocation = input.location.replace(/[^a-z0-9_-]/gi, '').slice(0, 32) || 'unknown';
  const key = `${input.channel}:${safeLocation}`;
  aggregateClicks.set(key, (aggregateClicks.get(key) ?? 0) + 1);
}

export function getAggregateContactClickSummary(): Record<string, number> {
  return Object.fromEntries(aggregateClicks.entries());
}

/**
 * Creates an HMAC-SHA256 signed, expiring token for an order number.
 * Ensures order numbers in contact redirect links cannot be forged or enumerated.
 */
export function signOrderContactToken(
  orderNumber: string,
  ttlSeconds = 7 * 24 * 60 * 60
): string {
  const cleanOrder = orderNumber.replace(/[^A-Za-z0-9\-_]/g, '').slice(0, 32);
  const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
  const payload = `${cleanOrder}.${exp}`;
  const secret = getServerEnv().contactTokenSecret;
  const sig = crypto.createHmac('sha256', secret).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

export function verifyOrderContactToken(token: string | undefined): string | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.trim().split('.');
  if (parts.length !== 3) return null;
  const [orderNumber, expRaw, providedSig] = parts;
  if (!orderNumber || !/^[A-Za-z0-9\-_]{3,32}$/.test(orderNumber)) return null;
  const exp = Number.parseInt(expRaw, 10);
  if (!Number.isFinite(exp) || exp < Math.floor(Date.now() / 1000)) return null;

  const secret = getServerEnv().contactTokenSecret;
  const expectedSig = crypto
    .createHmac('sha256', secret)
    .update(`${orderNumber}.${expRaw}`)
    .digest('base64url');

  const a = Buffer.from(providedSig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return null;
  }
  return orderNumber;
}

function sanitizeParam(raw: unknown, maxLen: number): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(/[\r\n\u0000-\u001F\u007F]/g, ' ').trim().slice(0, maxLen);
}

function sanitizeRelativePath(raw: unknown): string {
  const cleaned = sanitizeParam(raw, 200);
  if (!cleaned || !cleaned.startsWith('/') || cleaned.startsWith('//')) {
    return '/';
  }
  // Strip any protocol or whitespace smuggling
  const safePath = cleaned.split(/[?#]/)[0]?.replace(/[^A-Za-z0-9\-._~/]/g, '') ?? '/';
  return safePath.startsWith('/') ? safePath : '/';
}

function formatVariantPrice(variant: ProductVariant): string {
  if (
    typeof variant.priceMinorUnits === 'number' &&
    Number.isInteger(variant.priceMinorUnits) &&
    variant.priceMinorUnits > 0
  ) {
    return formatMinorGBP(variant.priceMinorUnits);
  }
  return variant.price > 0 ? formatGBP(variant.price) : '';
}

function getVariantMinorPrice(variant: ProductVariant): number {
  if (
    typeof variant.priceMinorUnits === 'number' &&
    Number.isInteger(variant.priceMinorUnits) &&
    variant.priceMinorUnits > 0
  ) {
    return variant.priceMinorUnits;
  }
  return Math.max(0, Math.round(variant.price * 100));
}

function truncateMessageForUrl(message: string, maxEncodedChars = 980): string {
  if (encodeURIComponent(message).length <= maxEncodedChars) {
    return message;
  }
  let trimmed = message;
  while (trimmed.length > 40 && encodeURIComponent(`${trimmed}...`).length > maxEncodedChars) {
    trimmed = trimmed.slice(0, Math.max(40, trimmed.length - 25));
  }
  return `${trimmed.trimEnd()}...`;
}

async function resolveProductByIdentifier(identifier: string): Promise<Product | null> {
  if (!identifier) return null;
  try {
    // First try direct slug lookup
    const bySlug = await getPublicProductBySlug(identifier);
    if (bySlug?.product) return bySlug.product;

    // Fallback: match by product UUID across public catalogue
    const list = await listPublicProducts({ page: 1, pageSize: 200 });
    return (
      list.items.find((p) => p.id === identifier || p.slug === identifier) ?? null
    );
  } catch {
    return null;
  }
}

interface ParsedItemRef {
  readonly productKey: string;
  readonly variantId?: string;
  readonly quantity: number;
}

/**
 * Parses compact item specs: "slugOrId:variantId:qty,slugOrId:variantId:qty"
 * Maximum 20 parsed refs (capped at 10 displayed lines in message).
 */
function parseItemRefs(raw: string): ParsedItemRef[] {
  if (!raw) return [];
  const entries = raw.split(',').slice(0, 20);
  const refs: ParsedItemRef[] = [];
  for (const entry of entries) {
    const parts = entry.split(':').map((s) => s.trim());
    if (parts.length < 2) continue;
    const productKey = parts[0]?.replace(/[^A-Za-z0-9\-_]/g, '').slice(0, 80);
    if (!productKey) continue;
    const variantId =
      parts.length >= 3
        ? parts[1]?.replace(/[^A-Za-z0-9\-_]/g, '').slice(0, 80) || undefined
        : undefined;
    const qtyRaw = parts.length >= 3 ? parts[2] : parts[1];
    const qty = Number.parseInt(qtyRaw ?? '1', 10);
    const clampedQty = Number.isFinite(qty) ? Math.min(999, Math.max(1, qty)) : 1;
    refs.push({ productKey, variantId, quantity: clampedQty });
  }
  return refs;
}

export interface ContactRedirectQuery {
  readonly p?: string;
  readonly v?: string;
  readonly q?: string;
  readonly ctx?: string;
  readonly items?: string;
  readonly inv?: string;
  readonly cat?: string;
  readonly ot?: string;
  readonly path?: string;
  readonly pt?: string;
  readonly loc?: string;
}

export interface ContactRedirectResult {
  readonly ok: boolean;
  readonly redirectUrl?: string;
  readonly reason?: 'DISABLED' | 'UNCONFIGURED';
}

export async function buildContactRedirect(
  channel: ContactChannel,
  rawQuery: ContactRedirectQuery
): Promise<ContactRedirectResult> {
  const config = getContactChannelsConfig();
  if (!config.enabled) {
    return { ok: false, reason: 'DISABLED' };
  }
  if (channel === 'whatsapp' && !config.whatsapp.enabled) {
    return { ok: false, reason: 'DISABLED' };
  }
  if (channel === 'telegram' && !config.telegram.enabled) {
    return { ok: false, reason: 'DISABLED' };
  }

  const env = getServerEnv();
  const destination =
    channel === 'whatsapp' ? env.whatsappNumber : env.telegramUsername;

  if (!destination) {
    return { ok: false, reason: 'UNCONFIGURED' };
  }

  const brand = env.storeName;
  const baseUrl = env.appUrl;
  const ctx = sanitizeParam(rawQuery.ctx, 32).toLowerCase();
  const productParam = sanitizeParam(rawQuery.p, 100);
  const variantParam = sanitizeParam(rawQuery.v, 100);
  const qtyParsed = Number.parseInt(sanitizeParam(rawQuery.q, 8), 10);
  const qty = Number.isFinite(qtyParsed) ? Math.min(999, Math.max(1, qtyParsed)) : 1;
  const location = sanitizeParam(rawQuery.loc, 32) || (productParam ? 'product_page' : ctx || 'dock');

  let message = '';

  // 1. Product context (product page, shop/category/search/related cards, dock on product page)
  if (productParam) {
    const product = await resolveProductByIdentifier(productParam);
    if (product) {
      const selectedVariant =
        (variantParam
          ? product.variants.find((v) => v.id === variantParam || v.sku === variantParam)
          : undefined) ?? product.variants[0];

      const lines: string[] = [
        `Hello ${brand}, I'm interested in this product:`,
        product.name,
      ];

      if (selectedVariant?.optionLabel) {
        lines.push(`Option: ${selectedVariant.optionLabel}`);
      }
      if (qty > 1) {
        lines.push(`Quantity: ${qty}`);
      }
      if (config.showPriceInMessage && selectedVariant) {
        const priceStr = formatVariantPrice(selectedVariant);
        if (priceStr) {
          lines.push(`Price: ${priceStr}`);
        }
      }
      if (selectedVariant?.sku && selectedVariant.sku !== 'UNASSIGNED') {
        lines.push(`SKU: ${selectedVariant.sku}`);
      }
      const canonicalProductUrl = `${baseUrl}/products/${encodeURIComponent(
        product.slug
      )}?utm_source=${channel}&utm_medium=chat&utm_campaign=product_enquiry`;
      lines.push(canonicalProductUrl);
      lines.push('Is it available?');

      message = lines.join('\n');
      recordAggregateContactClick({
        channel,
        location,
        productId: product.id,
        category: product.category,
        pageType: 'product',
      });
    }
  }

  // 2. Order confirmation context (signed, expiring token only — never plain parameter)
  if (!message && ctx === 'order') {
    const verifiedOrderNumber = verifyOrderContactToken(rawQuery.ot);
    if (verifiedOrderNumber) {
      message = `Hello ${brand}, I have a question about my order #${verifiedOrderNumber}.`;
      recordAggregateContactClick({ channel, location, pageType: 'order' });
    }
  }

  // 3. Cart context (server-verified items & total, max 10 lines)
  if (!message && ctx === 'cart') {
    const refs = parseItemRefs(sanitizeParam(rawQuery.items, 1200));
    if (refs.length > 0) {
      try {
        const catalogue = await listPublicProducts({ page: 1, pageSize: 200 });
        const byKey = new Map<string, Product>();
        for (const p of catalogue.items) {
          byKey.set(p.slug, p);
          byKey.set(p.id, p);
        }

        const resolvedLines: string[] = [];
        let totalMinor = 0;
        let matchedCount = 0;

        for (const ref of refs) {
          const prod = byKey.get(ref.productKey);
          if (!prod) continue;
          const variant =
            (ref.variantId ? prod.variants.find((v) => v.id === ref.variantId) : undefined) ??
            prod.variants[0];
          const unitMinor = variant ? getVariantMinorPrice(variant) : 0;
          totalMinor += unitMinor * ref.quantity;
          matchedCount += 1;

          if (resolvedLines.length < 10) {
            const optionSuffix =
              variant?.optionLabel && variant.optionLabel.toLowerCase() !== 'standard'
                ? ` (${variant.optionLabel})`
                : '';
            resolvedLines.push(`- ${prod.name}${optionSuffix} x ${ref.quantity}`);
          }
        }

        if (matchedCount > 0) {
          if (matchedCount > 10) {
            resolvedLines.push(`+ ${matchedCount - 10} more item(s)`);
          }
          const lines = [
            `Hello ${brand}, I need help with my cart:`,
            ...resolvedLines,
          ];
          if (config.showPriceInMessage && totalMinor > 0) {
            lines.push(`Estimated total: ${formatMinorGBP(totalMinor)}`);
          }
          lines.push(`${baseUrl}/checkout`);
          message = lines.join('\n');
          recordAggregateContactClick({ channel, location, pageType: 'cart' });
        }
      } catch {
        // Fall through to safe cart fallback below
      }
    }

    if (!message) {
      message = `Hello ${brand}, I need help with my cart on ${baseUrl}.`;
      recordAggregateContactClick({ channel, location, pageType: 'cart' });
    }
  }

  // 4. Wholesale / bulk context
  if (!message && ctx === 'wholesale') {
    const invoiceNum = sanitizeParam(rawQuery.inv, 40).replace(/[^A-Za-z0-9\-_]/g, '');
    const categoryName = sanitizeParam(rawQuery.cat, 60);
    const refs = parseItemRefs(sanitizeParam(rawQuery.items, 1200));

    if (invoiceNum && /^PI-[A-Za-z0-9\-]{4,32}$/i.test(invoiceNum)) {
      message = `Hello ${brand}, I'd like to discuss wholesale proforma invoice ${invoiceNum}.\n${baseUrl}/wholesale`;
    } else if (refs.length > 0) {
      try {
        const catalogue = await listPublicProducts({ page: 1, pageSize: 200 });
        const byKey = new Map<string, Product>();
        for (const p of catalogue.items) {
          byKey.set(p.slug, p);
          byKey.set(p.id, p);
        }
        const basketInputs: WholesaleBasketLineInput[] = [];
        for (const ref of refs) {
          const prod = byKey.get(ref.productKey);
          if (!prod) continue;
          const variant =
            (ref.variantId ? prod.variants.find((v) => v.id === ref.variantId) : undefined) ??
            prod.variants[0];
          if (!variant) continue;
          basketInputs.push({
            productId: prod.id,
            productSlug: prod.slug,
            productName: prod.name,
            category: prod.category,
            variantId: variant.id,
            variantTitle: variant.optionLabel,
            sku: variant.sku,
            basePriceMinorUnits: getVariantMinorPrice(variant),
            quantity: ref.quantity,
          });
        }

        if (basketInputs.length > 0) {
          const summary = calculateWholesaleBasketSummary(basketInputs);
          const itemLines = summary.lines
            .slice(0, 10)
            .map((l) => `- ${l.productName} x ${l.quantity}`);
          if (summary.lines.length > 10) {
            itemLines.push(`+ ${summary.lines.length - 10} more line(s)`);
          }
          const lines = [
            `Hello ${brand}, I'm interested in a wholesale order (${summary.totalUnits} units, ${summary.activeTier.label}):`,
            ...itemLines,
          ];
          if (config.showPriceInMessage && summary.wholesaleSubtotalMinorUnits > 0) {
            lines.push(
              `Estimated wholesale total: ${formatMinorGBP(summary.wholesaleSubtotalMinorUnits)}`
            );
          }
          lines.push(`${baseUrl}/wholesale`);
          message = lines.join('\n');
        }
      } catch {
        // Fall through to safe wholesale fallback
      }
    }

    if (!message) {
      message = categoryName
        ? `Hello ${brand}, I'd like to ask about wholesale / bulk pricing for ${categoryName}.\n${baseUrl}/wholesale`
        : `Hello ${brand}, I'd like to ask about wholesale / bulk pricing on ${baseUrl}/wholesale.`;
    }
    recordAggregateContactClick({ channel, location, pageType: 'wholesale' });
  }

  // 5. Crypto payment help context
  if (!message && ctx === 'crypto') {
    message = `Hello ${brand}, I need help with paying by cryptocurrency or sending my completed payment screenshot.\n${baseUrl}/how-to-pay-with-crypto`;
    recordAggregateContactClick({ channel, location, pageType: 'crypto' });
  }

  // 6. Safe general fallback (contact, home, 404, email, unknown/tampered IDs)
  if (!message) {
    const safePath = sanitizeRelativePath(rawQuery.path);
    const pageTitle = sanitizeParam(rawQuery.pt, 100);
    const pageUrl = `${baseUrl}${safePath === '/' ? '' : safePath}`;
    if (pageTitle && safePath !== '/') {
      message = `Hello ${brand}, I have a question regarding ${pageTitle}.\n${pageUrl}`;
    } else {
      message = `Hello ${brand}, I have a question about your products on ${pageUrl}.`;
    }
    recordAggregateContactClick({ channel, location, pageType: ctx || 'general' });
  }

  const finalText = truncateMessageForUrl(message, 980);
  const encoded = encodeURIComponent(finalText);

  // Strict non-open-redirect: ONLY the two configured official endpoints are possible
  const redirectUrl =
    channel === 'whatsapp'
      ? `https://wa.me/${destination}?text=${encoded}`
      : `https://t.me/${destination}?text=${encoded}`;

  return { ok: true, redirectUrl };
}
