import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildPriceCutPlan,
  computeGroupPercent,
  loadPriceCutConfig,
  roundPriceWithinRange,
  type CatalogVariantInput,
} from '../server/services/priceCutService.ts';

function makeVariant(overrides: Partial<CatalogVariantInput>): CatalogVariantInput {
  return {
    productId: 'p-1',
    productName: 'Milk Chocolate',
    productSlug: 'milk-chocolate',
    category: 'Chocolate',
    variantId: 'v-1',
    variantName: '15 pieces per bar',
    sku: 'SF-BAR-MILK-1',
    currency: 'GBP',
    priceMinorUnits: 2339,
    variantStatus: 'ACTIVE',
    alreadyAdjustedOriginalPrice: null,
    ...overrides,
  };
}

test('Determinism & Grouping: same seed+slug yields identical percentage across variants', () => {
  const cfg = loadPriceCutConfig();
  const p1 = computeGroupPercent(cfg, 'silly-shirt');
  const p2 = computeGroupPercent(cfg, 'silly-shirt');
  assert.equal(p1, p2);
  assert.ok(p1 >= cfg.minPercent && p1 <= cfg.maxPercent);

  const variants: CatalogVariantInput[] = [
    makeVariant({ productId: 'p-tee', productSlug: 'silly-shirt', variantId: 'v-s', variantName: 'Size S', priceMinorUnits: 4680 }),
    makeVariant({ productId: 'p-tee', productSlug: 'silly-shirt', variantId: 'v-m', variantName: 'Size M', priceMinorUnits: 4680 }),
    makeVariant({ productId: 'p-tee', productSlug: 'silly-shirt', variantId: 'v-l', variantName: 'Size L', priceMinorUnits: 4680 }),
  ];

  const plan = buildPriceCutPlan(variants, cfg);
  assert.equal(plan.changedCount, 3);
  const prices = new Set(plan.rows.map((r) => r.newPriceMinorUnits));
  assert.equal(prices.size, 1);
});

test('Rounding & Range: effective reduction stays strictly within [minPercent, maxPercent]', () => {
  for (const original of [1559, 2339, 2729, 4680]) {
    for (let pct = 10; pct <= 15; pct += 0.5) {
      const res = roundPriceWithinRange({
        originalPriceMinorUnits: original,
        targetPercent: pct,
        minPercent: 10,
        maxPercent: 15,
        endings: ['.99'],
        minimumPriceMinorUnits: 100,
      });
      assert.ok(
        res.effectivePercent >= 10 && res.effectivePercent <= 15,
        `Expected 10..15 for ${original} at ${pct}%, got ${res.effectivePercent}%`
      );
    }
  }
});

test('Idempotency & Exclusions: already adjusted and excluded items are skipped', () => {
  const cfg = {
    ...loadPriceCutConfig(),
    excludeProducts: ['dubai-chocolate'],
  };
  const variants: CatalogVariantInput[] = [
    makeVariant({ variantId: 'v-ok', productSlug: 'milk-chocolate' }),
    makeVariant({ variantId: 'v-dup', productSlug: 'buttercup', alreadyAdjustedOriginalPrice: 2339 }),
    makeVariant({ variantId: 'v-exc', productSlug: 'dubai-chocolate', priceMinorUnits: 2729 }),
  ];

  const plan = buildPriceCutPlan(variants, cfg);
  assert.equal(plan.changedCount, 1);
  assert.equal(plan.skippedCount, 2);
  assert.equal(plan.rows[1].status, 'SKIPPED_ALREADY_ADJUSTED');
  assert.equal(plan.rows[2].status, 'SKIPPED_EXCLUDED');
});
