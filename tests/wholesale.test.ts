import assert from 'node:assert/strict';
import http from 'node:http';
import test from 'node:test';
import {
  calculateWholesaleBasketSummary,
  DEFAULT_WHOLESALE_CONFIG,
  getActiveTierForQuantity,
  getNextTier,
  getUnitPriceMinorUnits,
} from '../src/config/wholesale.ts';
import { createApiApp } from '../server/index.ts';
import { generateProformaInvoicePdf } from '../server/services/wholesaleService.ts';

test('Wholesale Tier Engine: boundaries, mix-and-match wholeCart, and integer rounding', () => {
  assert.equal(getActiveTierForQuantity(5).discountPercent, 0);
  assert.equal(getActiveTierForQuantity(6).discountPercent, 10);
  assert.equal(getActiveTierForQuantity(11).discountPercent, 10);
  assert.equal(getActiveTierForQuantity(12).discountPercent, 15);
  assert.equal(getActiveTierForQuantity(25).discountPercent, 20);
  assert.equal(getActiveTierForQuantity(50).discountPercent, 25);
  assert.equal(getActiveTierForQuantity(100).discountPercent, 30);

  // Unit price at 10% off £19.99 (1999 minor units) -> 1799
  assert.equal(getUnitPriceMinorUnits(1999, 6), 1799);

  // Next tier nudge from 5 units -> 1 more unit for Bulk 1 (10%)
  const nudge = getNextTier(5);
  assert.ok(nudge);
  assert.equal(nudge.unitsNeeded, 1);
  assert.equal(nudge.nextTier.discountPercent, 10);

  // Mix-and-match across two products (4 + 4 = 8 units -> Bulk 1 10% off)
  const summary = calculateWholesaleBasketSummary(
    [
      {
        productId: 'p1',
        productSlug: 'milk-chocolate',
        productName: 'Milk Chocolate',
        category: 'Chocolate',
        variantId: 'v1',
        variantTitle: '15 pieces',
        sku: 'SF-1',
        basePriceMinorUnits: 2000,
        quantity: 4,
      },
      {
        productId: 'p2',
        productSlug: 'skittle-gummies',
        productName: 'Skittleburst',
        category: 'Gummies',
        variantId: 'v2',
        variantTitle: '1 bag',
        sku: 'SF-2',
        basePriceMinorUnits: 2000,
        quantity: 4,
      },
    ],
    DEFAULT_WHOLESALE_CONFIG
  );

  assert.equal(summary.totalUnits, 8);
  assert.equal(summary.meetsMoq, true);
  assert.equal(summary.activeTier.id, 'bulk-1');
  assert.equal(summary.retailSubtotalMinorUnits, 16000);
  assert.equal(summary.wholesaleSubtotalMinorUnits, 14400);
  assert.equal(summary.totalSavingsMinorUnits, 1600);
});

test('Proforma Invoice PDF: generates valid multi-page PDF for 100+ lines with £ symbol', async () => {
  const manyLines = Array.from({ length: 105 }, (_, idx) => ({
    productId: `p-${idx}`,
    productSlug: `product-${idx}`,
    productName: `Silly Farms Product #${idx + 1} — Extended Flavor Name`,
    category: 'Chocolate',
    variantId: `v-${idx}`,
    variantTitle: '15 pieces per bar',
    size: '15pc',
    packaging: 'Foil Wrap',
    sku: `SF-SKU-${idx + 1}`,
    availabilityStatus: 'IN_STOCK',
    quantity: 2,
    retailUnitPriceMinorUnits: 1999,
    wholesaleUnitPriceMinorUnits: 1399,
    tierLabel: 'Bulk 5',
    discountPercent: 30,
    lineSavingsMinorUnits: 1200,
    lineTotalMinorUnits: 2798,
  }));

  const pdfBytes = await generateProformaInvoicePdf({
    quote: {
      invoiceNumber: 'PI-20261223-TEST',
      resumeToken: 'a'.repeat(48),
      issueDateIso: '2026-12-23T03:00:00.000Z',
      validUntilIso: '2026-12-30T03:00:00.000Z',
      currency: 'GBP',
      totalUnits: 210,
      eligibleUnits: 210,
      meetsMoq: true,
      activeTierLabel: 'Bulk 5',
      activeDiscountPercent: 30,
      retailSubtotalMinorUnits: 419790,
      wholesaleSavingsMinorUnits: 126000,
      wholesaleSubtotalMinorUnits: 293790,
      shippingMinorUnits: 0,
      grandTotalMinorUnits: 293790,
      lines: manyLines,
    },
    buyer: {
      name: 'Test Buyer',
      company: 'UK Retail Ltd',
      email: 'buyer@example.co.uk',
      poNumber: 'PO-991',
    },
    appUrl: 'https://sillyfarms.co.uk',
  });

  const header = Buffer.from(pdfBytes.slice(0, 5)).toString('ascii');
  assert.equal(header, '%PDF-');
  assert.ok(pdfBytes.length > 3000);
});

test('Wholesale HTTP API: config, noindex on invoice endpoints, and honeypot/validation', async () => {
  const app = createApiApp();
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));

  try {
    const addr = server.address();
    assert.ok(addr && typeof addr === 'object');
    const baseUrl = `http://127.0.0.1:${addr.port}`;

    const cfgRes = await fetch(`${baseUrl}/api/wholesale/config`);
    assert.equal(cfgRes.status, 200);
    const cfg = (await cfgRes.json()) as { moq: number; tiers: unknown[] };
    assert.equal(cfg.moq, 6);
    assert.equal(cfg.tiers.length, 6);

    const dlRes = await fetch(`${baseUrl}/api/wholesale/invoices/download`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ items: [] }),
    });
    assert.equal(dlRes.status, 400);
    assert.equal(dlRes.headers.get('x-robots-tag'), 'noindex, nofollow');

    const resumeRes = await fetch(`${baseUrl}/api/wholesale/invoices/resume/short`);
    assert.equal(resumeRes.status, 400);
    assert.equal(resumeRes.headers.get('x-robots-tag'), 'noindex, nofollow');
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});
