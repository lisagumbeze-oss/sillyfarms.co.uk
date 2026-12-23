import assert from 'node:assert/strict';
import http from 'node:http';
import test from 'node:test';
import {
  calculateSeasonalPromoDiscount,
  DEFAULT_SEASONAL_PROMO,
  isSeasonalPromoActive,
} from '../src/config/seasonalPromo.ts';
import { createApiApp } from '../server/index.ts';

test('Seasonal Promo Schedule: active between startIso and endIso, inactive outside', () => {
  const before = new Date('2026-12-22T23:59:59Z');
  const during = new Date('2026-12-26T12:00:00Z');
  const after = new Date('2027-01-04T00:00:00Z');

  assert.equal(isSeasonalPromoActive(DEFAULT_SEASONAL_PROMO, before), false);
  assert.equal(isSeasonalPromoActive(DEFAULT_SEASONAL_PROMO, during), true);
  assert.equal(isSeasonalPromoActive(DEFAULT_SEASONAL_PROMO, after), false);
});

test('Seasonal Promo Tier Math: £15 off £150+ and £35 off £250+ (no float drift)', () => {
  const during = new Date('2026-12-26T12:00:00Z');

  const below = calculateSeasonalPromoDiscount(14999, DEFAULT_SEASONAL_PROMO, during);
  assert.equal(below.discountMinorUnits, 0);
  assert.equal(below.shortfallToNextMinorUnits, 1);

  const tier1 = calculateSeasonalPromoDiscount(15000, DEFAULT_SEASONAL_PROMO, during);
  assert.equal(tier1.discountMinorUnits, 1500);
  assert.equal(tier1.shortfallToNextMinorUnits, 10000);

  const tier2 = calculateSeasonalPromoDiscount(25000, DEFAULT_SEASONAL_PROMO, during);
  assert.equal(tier2.discountMinorUnits, 3500);
  assert.equal(tier2.nextTier, null);
});

test('Seasonal Promo API: GET /api/promos/active respects SEASONAL_PROMO_ENABLED=false', async () => {
  const app = createApiApp();
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));

  const prev = process.env.SEASONAL_PROMO_ENABLED;
  try {
    const addr = server.address();
    assert.ok(addr && typeof addr === 'object');
    const baseUrl = `http://127.0.0.1:${addr.port}`;

    process.env.SEASONAL_PROMO_ENABLED = 'false';
    const resOff = await fetch(`${baseUrl}/api/promos/active`);
    assert.equal(resOff.status, 200);
    const bodyOff = (await resOff.json()) as { active: boolean };
    assert.equal(bodyOff.active, false);
  } finally {
    if (prev === undefined) {
      delete process.env.SEASONAL_PROMO_ENABLED;
    } else {
      process.env.SEASONAL_PROMO_ENABLED = prev;
    }
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});
