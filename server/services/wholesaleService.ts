import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { desc, eq, inArray } from 'drizzle-orm';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import {
  calculateWholesaleBasketSummary,
  DEFAULT_WHOLESALE_CONFIG,
  type WholesaleBasketLineInput,
  type WholesaleConfig,
} from '../../src/config/wholesale.ts';
import { getDb, requireDb } from '../db/client.ts';
import {
  FREE_UK_SHIPPING_THRESHOLD_MINOR,
  STANDARD_UK_SHIPPING_MINOR,
} from '../db/repositories/orderRepository.ts';
import { products } from '../db/schema/products.ts';
import { productVariants } from '../db/schema/variants.ts';
import {
  wholesaleInvoices,
  type WholesaleInvoiceLineSnapshot,
  type WholesaleInvoiceRow,
} from '../db/schema/wholesaleInvoices.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const CONFIG_PATH = path.resolve(__dirname, '../../seo/wholesale.config.json');

export interface WholesaleQuoteRequestItem {
  readonly productId: string;
  readonly variantId: string;
  readonly quantity: number;
}

export interface WholesaleBuyerDetails {
  readonly name?: string;
  readonly company?: string;
  readonly email?: string;
  readonly phone?: string;
  readonly address?: string;
  readonly poNumber?: string;
  readonly notes?: string;
  readonly copyToStore?: boolean;
}

export interface WholesaleComputedInvoice {
  readonly invoiceNumber: string;
  readonly resumeToken: string;
  readonly issueDateIso: string;
  readonly validUntilIso: string;
  readonly currency: 'GBP';
  readonly totalUnits: number;
  readonly eligibleUnits: number;
  readonly meetsMoq: boolean;
  readonly activeTierLabel: string;
  readonly activeDiscountPercent: number;
  readonly retailSubtotalMinorUnits: number;
  readonly wholesaleSavingsMinorUnits: number;
  readonly wholesaleSubtotalMinorUnits: number;
  readonly shippingMinorUnits: number;
  readonly grandTotalMinorUnits: number;
  readonly lines: readonly WholesaleInvoiceLineSnapshot[];
}

export function loadWholesaleConfig(): WholesaleConfig {
  try {
    if (fs.existsSync(CONFIG_PATH)) {
      const raw = fs.readFileSync(CONFIG_PATH, 'utf8');
      const parsed = JSON.parse(raw) as Partial<WholesaleConfig>;
      return {
        ...DEFAULT_WHOLESALE_CONFIG,
        ...parsed,
        invoice: {
          ...DEFAULT_WHOLESALE_CONFIG.invoice,
          ...(parsed.invoice ?? {}),
        },
      };
    }
  } catch {
    // Fallback to defaults
  }
  return DEFAULT_WHOLESALE_CONFIG;
}

export function formatMinorGbpPlain(minor: number): string {
  return `£${(minor / 100).toFixed(2)}`;
}

function generateInvoiceNumber(prefix: string): string {
  const now = new Date();
  const ymd = `${now.getUTCFullYear()}${String(now.getUTCMonth() + 1).padStart(2, '0')}${String(
    now.getUTCDate()
  ).padStart(2, '0')}`;
  const rand = crypto.randomBytes(2).toString('hex').toUpperCase();
  return `${prefix}-${ymd}-${rand}`;
}

function generateResumeToken(): string {
  return crypto.randomBytes(24).toString('hex');
}

export async function computeServerWholesaleQuote(
  rawItems: readonly WholesaleQuoteRequestItem[]
): Promise<WholesaleComputedInvoice> {
  const db = requireDb();
  const config = loadWholesaleConfig();

  const deduped = new Map<string, WholesaleQuoteRequestItem>();
  for (const item of rawItems) {
    const qty = Math.max(0, Math.min(500, Math.floor(item.quantity)));
    if (qty <= 0) continue;
    const prev = deduped.get(item.variantId);
    if (prev) {
      deduped.set(item.variantId, {
        productId: item.productId,
        variantId: item.variantId,
        quantity: Math.min(500, prev.quantity + qty),
      });
    } else {
      deduped.set(item.variantId, {
        productId: item.productId,
        variantId: item.variantId,
        quantity: qty,
      });
    }
  }

  if (deduped.size === 0) {
    const err = new Error('Select at least one product with quantity greater than 0.') as Error & {
      status?: number;
    };
    err.status = 400;
    throw err;
  }

  const productIds = [...new Set([...deduped.values()].map((i) => i.productId))];
  const variantIds = [...deduped.keys()];

  const [prodRows, varRows] = await Promise.all([
    db.select().from(products).where(inArray(products.id, productIds)),
    db.select().from(productVariants).where(inArray(productVariants.id, variantIds)),
  ]);

  const prodById = new Map(prodRows.map((p) => [p.id, p]));
  const varById = new Map(varRows.map((v) => [v.id, v]));

  const basketInputs: WholesaleBasketLineInput[] = [];
  const metaByVariantId = new Map<
    string,
    {
      size: string | null;
      packaging: string | null;
      availabilityStatus: string;
    }
  >();

  for (const item of deduped.values()) {
    const prod = prodById.get(item.productId);
    const variant = varById.get(item.variantId);
    if (
      !prod ||
      !variant ||
      variant.productId !== prod.id ||
      prod.publicationStatus !== 'PUBLISHED' ||
      prod.productStatus !== 'APPROVED' ||
      prod.complianceStatus !== 'APPROVED' ||
      prod.containsControlledSubstance ||
      variant.variantStatus === 'ARCHIVED' ||
      variant.priceMinorUnits <= 0
    ) {
      const err = new Error('One or more selected products are unavailable.') as Error & {
        status?: number;
      };
      err.status = 400;
      throw err;
    }

    if (variant.availabilityStatus === 'OUT_OF_STOCK') {
      const err = new Error(`${prod.name} (${variant.variantName}) is currently out of stock.`) as Error & {
        status?: number;
      };
      err.status = 400;
      throw err;
    }

    if (
      variant.inventoryQuantity > 0 &&
      item.quantity > variant.inventoryQuantity
    ) {
      const err = new Error(
        `Requested quantity (${item.quantity}) for ${prod.name} exceeds available stock (${variant.inventoryQuantity}).`
      ) as Error & { status?: number };
      err.status = 400;
      throw err;
    }

    basketInputs.push({
      productId: prod.id,
      productSlug: prod.slug,
      productName: prod.name,
      category: prod.category,
      variantId: variant.id,
      variantTitle: variant.variantName,
      sku: variant.sku ?? 'UNASSIGNED',
      basePriceMinorUnits: variant.priceMinorUnits,
      quantity: item.quantity,
    });

    metaByVariantId.set(variant.id, {
      size: variant.size ?? null,
      packaging: variant.packaging ?? null,
      availabilityStatus: variant.availabilityStatus,
    });
  }

  const summary = calculateWholesaleBasketSummary(basketInputs, config);
  const shippingMinorUnits =
    summary.totalUnits >= config.freeShippingMinUnits ||
    summary.wholesaleSubtotalMinorUnits >= FREE_UK_SHIPPING_THRESHOLD_MINOR
      ? 0
      : STANDARD_UK_SHIPPING_MINOR;

  const grandTotalMinorUnits = summary.wholesaleSubtotalMinorUnits + shippingMinorUnits;
  const now = new Date();
  const validUntil = new Date(now.getTime() + config.invoice.validDays * 24 * 60 * 60_000);

  const lines: WholesaleInvoiceLineSnapshot[] = summary.lines.map((line) => {
    const meta = metaByVariantId.get(line.variantId);
    return {
      productId: line.productId,
      productSlug: line.productSlug,
      productName: line.productName,
      category: line.category,
      variantId: line.variantId,
      variantTitle: line.variantTitle,
      size: meta?.size ?? null,
      packaging: meta?.packaging ?? null,
      sku: line.sku,
      availabilityStatus: meta?.availabilityStatus ?? 'IN_STOCK',
      quantity: line.quantity,
      retailUnitPriceMinorUnits: line.basePriceMinorUnits,
      wholesaleUnitPriceMinorUnits: line.unitPriceMinorUnits,
      tierLabel: line.tier.label,
      discountPercent: line.tier.discountPercent,
      lineSavingsMinorUnits: line.lineSavingsMinorUnits,
      lineTotalMinorUnits: line.lineTotalMinorUnits,
    };
  });

  return {
    invoiceNumber: generateInvoiceNumber(config.invoice.prefix),
    resumeToken: generateResumeToken(),
    issueDateIso: now.toISOString(),
    validUntilIso: validUntil.toISOString(),
    currency: 'GBP',
    totalUnits: summary.totalUnits,
    eligibleUnits: summary.eligibleUnits,
    meetsMoq: summary.meetsMoq,
    activeTierLabel: summary.activeTier.label,
    activeDiscountPercent: summary.activeTier.discountPercent,
    retailSubtotalMinorUnits: summary.retailSubtotalMinorUnits,
    wholesaleSavingsMinorUnits: summary.totalSavingsMinorUnits,
    wholesaleSubtotalMinorUnits: summary.wholesaleSubtotalMinorUnits,
    shippingMinorUnits,
    grandTotalMinorUnits,
    lines,
  };
}

function wrapText(text: string, maxChars: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    if (!current) {
      current = word;
    } else if (current.length + 1 + word.length <= maxChars) {
      current += ` ${word}`;
    } else {
      lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines.length > 0 ? lines : [''];
}

export async function generateProformaInvoicePdf(input: {
  readonly quote: WholesaleComputedInvoice;
  readonly buyer?: WholesaleBuyerDetails;
  readonly appUrl: string;
}): Promise<Uint8Array> {
  const config = loadWholesaleConfig();
  const { quote, buyer, appUrl } = input;
  const pdfDoc = await PDFDocument.create();
  const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  // A4 dimensions in points (595.28 x 841.89)
  const pageWidth = 595.28;
  const pageHeight = 841.89;
  const margin = 42;
  const contentWidth = pageWidth - margin * 2;

  const darkInk = rgb(0.08, 0.08, 0.08);
  const mutedInk = rgb(0.38, 0.38, 0.38);
  const accentBg = rgb(0.96, 0.94, 0.88);
  const borderCol = rgb(0.84, 0.84, 0.84);

  let page = pdfDoc.addPage([pageWidth, pageHeight]);
  let y = pageHeight - margin;
  const pages = [page];

  const drawTableHeader = () => {
    page.drawRectangle({
      x: margin,
      y: y - 20,
      width: contentWidth,
      height: 20,
      color: rgb(0.1, 0.1, 0.1),
    });
    const white = rgb(1, 1, 1);
    page.drawText('#', { x: margin + 6, y: y - 14, size: 8, font: fontBold, color: white });
    page.drawText('Product / Variant / SKU', { x: margin + 24, y: y - 14, size: 8, font: fontBold, color: white });
    page.drawText('Qty', { x: margin + 280, y: y - 14, size: 8, font: fontBold, color: white });
    page.drawText('Unit', { x: margin + 322, y: y - 14, size: 8, font: fontBold, color: white });
    page.drawText('Tier', { x: margin + 382, y: y - 14, size: 8, font: fontBold, color: white });
    page.drawText('Total', { x: margin + 455, y: y - 14, size: 8, font: fontBold, color: white });
    y -= 26;
  };

  const addNewPage = () => {
    page = pdfDoc.addPage([pageWidth, pageHeight]);
    pages.push(page);
    y = pageHeight - margin;
    page.drawText(`${config.invoice.sellerName} — Proforma Invoice ${quote.invoiceNumber} (cont.)`, {
      x: margin,
      y,
      size: 9,
      font: fontBold,
      color: mutedInk,
    });
    y -= 18;
    drawTableHeader();
  };

  // Document Header
  page.drawText('PROFORMA INVOICE', {
    x: margin,
    y,
    size: 20,
    font: fontBold,
    color: darkInk,
  });
  page.drawText(config.invoice.sellerName, {
    x: pageWidth - margin - fontBold.widthOfTextAtSize(config.invoice.sellerName, 13),
    y: y + 2,
    size: 13,
    font: fontBold,
    color: darkInk,
  });
  y -= 18;

  const issueDateStr = quote.issueDateIso.slice(0, 10);
  const validUntilStr = quote.validUntilIso.slice(0, 10);

  page.drawText(`Invoice #: ${quote.invoiceNumber}   |   Issue Date: ${issueDateStr}   |   Valid Until: ${validUntilStr}`, {
    x: margin,
    y,
    size: 9,
    font,
    color: mutedInk,
  });
  y -= 13;
  page.drawText(`${config.invoice.sellerWebsite}   |   ${config.invoice.sellerEmail}`, {
    x: margin,
    y,
    size: 9,
    font,
    color: mutedInk,
  });
  y -= 20;

  // Buyer Box (if any buyer details supplied)
  const buyerLines: string[] = [];
  if (buyer?.name || buyer?.company) {
    buyerLines.push(`Buyer: ${[buyer.name, buyer.company].filter(Boolean).join(' — ')}`);
  }
  if (buyer?.email || buyer?.phone) {
    buyerLines.push(`Contact: ${[buyer.email, buyer.phone].filter(Boolean).join(' | ')}`);
  }
  if (buyer?.address) {
    buyerLines.push(`Delivery Address: ${buyer.address}`);
  }
  if (buyer?.poNumber) {
    buyerLines.push(`PO Reference: ${buyer.poNumber}`);
  }
  if (buyerLines.length > 0) {
    const boxHeight = 16 + buyerLines.length * 13;
    page.drawRectangle({
      x: margin,
      y: y - boxHeight,
      width: contentWidth,
      height: boxHeight,
      color: accentBg,
      borderColor: borderCol,
      borderWidth: 0.75,
    });
    let by = y - 14;
    for (const bl of buyerLines) {
      page.drawText(bl.slice(0, 95), { x: margin + 10, y: by, size: 8.5, font, color: darkInk });
      by -= 13;
    }
    y -= boxHeight + 14;
  }

  drawTableHeader();

  // Line Items (selected items only, multi-page safe for 100+ lines)
  quote.lines.forEach((line, idx) => {
    const details = [
      line.variantTitle,
      line.size ? `Size: ${line.size}` : null,
      line.packaging ? `Pack: ${line.packaging}` : null,
      `SKU: ${line.sku}`,
      line.availabilityStatus.replace(/_/g, ' '),
    ]
      .filter(Boolean)
      .join(' · ');

    const titleWrapped = wrapText(line.productName, 44);
    const detailWrapped = wrapText(details, 52);
    const rowHeight = Math.max(26, titleWrapped.length * 11 + detailWrapped.length * 10 + 8);

    if (y - rowHeight < margin + 110) {
      addNewPage();
    }

    page.drawText(String(idx + 1), {
      x: margin + 6,
      y: y - 10,
      size: 8.5,
      font,
      color: mutedInk,
    });

    let ty = y - 10;
    for (const tLine of titleWrapped) {
      page.drawText(tLine, { x: margin + 24, y: ty, size: 9, font: fontBold, color: darkInk });
      ty -= 11;
    }
    for (const dLine of detailWrapped) {
      page.drawText(dLine, { x: margin + 24, y: ty, size: 7.5, font, color: mutedInk });
      ty -= 10;
    }

    page.drawText(String(line.quantity), {
      x: margin + 280,
      y: y - 10,
      size: 9,
      font: fontBold,
      color: darkInk,
    });
    page.drawText(formatMinorGbpPlain(line.wholesaleUnitPriceMinorUnits), {
      x: margin + 322,
      y: y - 10,
      size: 9,
      font,
      color: darkInk,
    });
    page.drawText(`${line.tierLabel} (-${line.discountPercent}%)`, {
      x: margin + 382,
      y: y - 10,
      size: 8,
      font,
      color: mutedInk,
    });
    page.drawText(formatMinorGbpPlain(line.lineTotalMinorUnits), {
      x: margin + 455,
      y: y - 10,
      size: 9,
      font: fontBold,
      color: darkInk,
    });

    y -= rowHeight;
    page.drawLine({
      start: { x: margin, y: y + 2 },
      end: { x: pageWidth - margin, y: y + 2 },
      thickness: 0.5,
      color: borderCol,
    });
  });

  if (y < margin + 150) {
    addNewPage();
  }

  y -= 14;

  // Totals Block
  const totalsX = pageWidth - margin - 210;
  const drawTotalRow = (label: string, value: string, bold = false) => {
    const f = bold ? fontBold : font;
    const sz = bold ? 10.5 : 9;
    page.drawText(label, { x: totalsX, y, size: sz, font: f, color: darkInk });
    page.drawText(value, {
      x: pageWidth - margin - f.widthOfTextAtSize(value, sz),
      y,
      size: sz,
      font: f,
      color: darkInk,
    });
    y -= bold ? 16 : 13;
  };

  drawTotalRow('Retail Subtotal:', formatMinorGbpPlain(quote.retailSubtotalMinorUnits));
  drawTotalRow('Tier Savings:', `-${formatMinorGbpPlain(quote.wholesaleSavingsMinorUnits)}`);
  drawTotalRow('Wholesale Subtotal:', formatMinorGbpPlain(quote.wholesaleSubtotalMinorUnits));
  drawTotalRow(
    'UK Delivery:',
    quote.shippingMinorUnits === 0 ? 'FREE' : formatMinorGbpPlain(quote.shippingMinorUnits)
  );
  drawTotalRow('Grand Total (GBP):', formatMinorGbpPlain(quote.grandTotalMinorUnits), true);

  y -= 10;
  const resumeUrl = `${appUrl}/wholesale?invoice=${quote.resumeToken}`;
  const termLines = wrapText(config.invoice.terms, 95);
  for (const tl of termLines) {
    page.drawText(tl, { x: margin, y, size: 8, font, color: mutedInk });
    y -= 11;
  }
  y -= 4;
  page.drawText(`Resume your order online: ${resumeUrl}`, {
    x: margin,
    y,
    size: 8,
    font: fontBold,
    color: darkInk,
  });

  // Page Numbers
  pages.forEach((p, idx) => {
    const footerText = `${config.invoice.sellerName} · ${quote.invoiceNumber} · Page ${idx + 1} of ${pages.length}`;
    p.drawText(footerText, {
      x: margin,
      y: 20,
      size: 7.5,
      font,
      color: mutedInk,
    });
  });

  return pdfDoc.save();
}

export function buildWholesaleCsvExport(quote: WholesaleComputedInvoice): string {
  const header = [
    'Line',
    'Product',
    'Variant',
    'SKU',
    'Category',
    'Quantity',
    'Retail Unit (GBP)',
    'Tier',
    'Discount %',
    'Wholesale Unit (GBP)',
    'Line Savings (GBP)',
    'Line Total (GBP)',
  ].join(',');

  const rows = quote.lines.map((l, idx) =>
    [
      idx + 1,
      `"${l.productName.replace(/"/g, '""')}"`,
      `"${l.variantTitle.replace(/"/g, '""')}"`,
      l.sku,
      `"${l.category.replace(/"/g, '""')}"`,
      l.quantity,
      (l.retailUnitPriceMinorUnits / 100).toFixed(2),
      `"${l.tierLabel}"`,
      l.discountPercent,
      (l.wholesaleUnitPriceMinorUnits / 100).toFixed(2),
      (l.lineSavingsMinorUnits / 100).toFixed(2),
      (l.lineTotalMinorUnits / 100).toFixed(2),
    ].join(',')
  );

  return [header, ...rows].join('\n');
}

export async function saveWholesaleInvoiceSnapshot(input: {
  readonly quote: WholesaleComputedInvoice;
  readonly buyer?: WholesaleBuyerDetails;
  readonly status: 'GENERATED' | 'EMAILED';
}): Promise<WholesaleInvoiceRow | null> {
  const db = getDb();
  if (!db) return null;

  const { quote, buyer, status } = input;
  const [row] = await db
    .insert(wholesaleInvoices)
    .values({
      invoiceNumber: quote.invoiceNumber,
      resumeToken: quote.resumeToken,
      status,
      buyerName: buyer?.name?.trim() || null,
      buyerCompany: buyer?.company?.trim() || null,
      buyerEmail: buyer?.email?.trim().toLowerCase() || null,
      buyerPhone: buyer?.phone?.trim() || null,
      buyerAddress: buyer?.address?.trim() || null,
      buyerPoNumber: buyer?.poNumber?.trim() || null,
      buyerNotes: buyer?.notes?.trim() || null,
      copyToStore: Boolean(buyer?.copyToStore),
      currency: quote.currency,
      retailSubtotalMinorUnits: quote.retailSubtotalMinorUnits,
      wholesaleSavingsMinorUnits: quote.wholesaleSavingsMinorUnits,
      wholesaleSubtotalMinorUnits: quote.wholesaleSubtotalMinorUnits,
      shippingMinorUnits: quote.shippingMinorUnits,
      grandTotalMinorUnits: quote.grandTotalMinorUnits,
      itemsJson: [...quote.lines],
      expiresAt: new Date(quote.validUntilIso),
    })
    .returning();

  return row ?? null;
}

export async function resumeWholesaleInvoiceByToken(token: string): Promise<{
  readonly invoiceNumber: string;
  readonly expired: boolean;
  readonly priceChanged: boolean;
  readonly items: readonly { productId: string; variantId: string; quantity: number }[];
  readonly currentQuote: WholesaleComputedInvoice | null;
} | null> {
  const db = requireDb();
  const [row] = await db
    .select()
    .from(wholesaleInvoices)
    .where(eq(wholesaleInvoices.resumeToken, token))
    .limit(1);

  if (!row) return null;

  const expired = row.expiresAt.getTime() < Date.now();
  const items = row.itemsJson.map((l) => ({
    productId: l.productId,
    variantId: l.variantId,
    quantity: l.quantity,
  }));

  let currentQuote: WholesaleComputedInvoice | null = null;
  let priceChanged = false;

  if (!expired && items.length > 0) {
    try {
      currentQuote = await computeServerWholesaleQuote(items);
      priceChanged =
        currentQuote.wholesaleSubtotalMinorUnits !== row.wholesaleSubtotalMinorUnits;
    } catch {
      currentQuote = null;
      priceChanged = true;
    }
  }

  return {
    invoiceNumber: row.invoiceNumber,
    expired,
    priceChanged,
    items,
    currentQuote,
  };
}

export async function listWholesaleInvoices(limit = 50): Promise<WholesaleInvoiceRow[]> {
  const db = getDb();
  if (!db) return [];
  return db
    .select()
    .from(wholesaleInvoices)
    .orderBy(desc(wholesaleInvoices.createdAt))
    .limit(limit);
}
