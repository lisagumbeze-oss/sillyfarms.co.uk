import assert from 'node:assert/strict';
import http from 'node:http';
import test from 'node:test';
import { createApiApp } from '../server/index.ts';
import {
  anonymizeLocation,
  buildSocialProofFromData,
  clearSocialProofCacheForTests,
  loadSocialProofConfig,
  type EligibleProductInput,
  type QualifyingOrderInput,
} from '../server/services/socialProofService.ts';

const SAMPLE_PRODUCTS: EligibleProductInput[] = [
  {
    id: 'prod-1',
    slug: 'milk-chocolate',
    name: 'Milk Chocolate',
    category: 'Chocolate Bars',
    imageUrl: '/images/products/milk-chocolate.webp',
    collectionSlug: 'silly-bars',
    inStock: true,
    lowStockCount: null,
  },
  {
    id: 'prod-2',
    slug: 'buttercup',
    name: 'Buttercup',
    category: 'Chocolate Bars',
    imageUrl: '/images/products/buttercup.webp',
    collectionSlug: 'silly-bars',
    inStock: true,
    lowStockCount: 3,
  },
  {
    id: 'prod-sensitive',
    slug: 'medical-item',
    name: 'Medical Item',
    category: 'Medical',
    imageUrl: '/images/products/med.webp',
    collectionSlug: 'other',
    inStock: true,
    lowStockCount: null,
  },
];

function makeOrder(overrides: Partial<QualifyingOrderInput> & { id: string }): QualifyingOrderInput {
  const twoHoursAgo = new Date(Date.now() - 2 * 60 * 60_000);
  return {
    status: 'PAID',
    customerEmail: 'jane.doe@example.co.uk',
    orderNotes: null,
    socialProofOptOut: false,
    shippingCity: 'London',
    shippingCountry: 'United Kingdom',
    bundleDiscountMinorUnits: 0,
    cryptoDiscountMinorUnits: 0,
    createdAt: twoHoursAgo,
    itemsJson: [
      {
        productId: 'prod-1',
        productSlug: 'milk-chocolate',
        productName: 'Milk Chocolate',
        collectionSlug: 'silly-bars',
        variantId: 'var-1',
        variantTitle: 'Default',
        sku: 'SF-MILK',
        unitPriceMinorUnits: 1999,
        quantity: 1,
        lineTotalMinorUnits: 1999,
        imageUrl: '/images/products/milk-chocolate.webp',
      },
    ],
    ...overrides,
  };
}

test('Truthfulness: excludes unpaid, opted-out, <15m, test, and sensitive orders', () => {
  const baseConfig = loadSocialProofConfig();
  const now = new Date();
  const fiveMinAgo = new Date(now.getTime() - 5 * 60_000);

  const orders: QualifyingOrderInput[] = [
    makeOrder({ id: 'ord-unpaid', status: 'AWAITING_PAYMENT' }),
    makeOrder({ id: 'ord-submitted', status: 'PAYMENT_SUBMITTED' }),
    makeOrder({ id: 'ord-cancelled', status: 'CANCELLED' }),
    makeOrder({ id: 'ord-optout', socialProofOptOut: true }),
    makeOrder({ id: 'ord-fresh', createdAt: fiveMinAgo }),
    makeOrder({ id: 'ord-staff', customerEmail: 'staff@sillyfarms.co.uk' }),
    makeOrder({ id: 'ord-testnote', orderNotes: '[TEST] internal QA' }),
    makeOrder({
      id: 'ord-sensitive',
      itemsJson: [
        {
          productId: 'prod-sensitive',
          productSlug: 'medical-item',
          productName: 'Medical Item',
          collectionSlug: 'other',
          variantId: 'var-s',
          variantTitle: 'Default',
          sku: 'MED-1',
          unitPriceMinorUnits: 1000,
          quantity: 1,
          lineTotalMinorUnits: 1000,
          imageUrl: '/images/products/med.webp',
        },
      ],
    }),
  ];

  // Zero qualifying orders -> must NOT produce purchase notices; falls back truthfully
  const res = buildSocialProofFromData({
    config: baseConfig,
    orders,
    products: SAMPLE_PRODUCTS,
    now,
  });

  assert.equal(res.qualifyingOrderCount, 0);
  assert.equal(res.mode, 'fallback');
  assert.ok(res.items.every((i) => i.type !== 'purchase'));
  assert.ok(res.items.every((i) => i.productId !== 'prod-sensitive'));
});

test('Privacy & K-anonymity: strips PII and broadens rare cities to region or country', () => {
  const baseConfig = loadSocialProofConfig();
  const now = new Date();

  const orders: QualifyingOrderInput[] = [
    makeOrder({ id: 'ord-1', shippingCity: 'London', customerEmail: 'alice.secret@example.com' }),
    makeOrder({
      id: 'ord-2',
      shippingCity: 'London',
      itemsJson: [
        {
          productId: 'prod-2',
          productSlug: 'buttercup',
          productName: 'Buttercup',
          collectionSlug: 'silly-bars',
          variantId: 'var-2',
          variantTitle: 'Default',
          sku: 'SF-BUT',
          unitPriceMinorUnits: 1999,
          quantity: 1,
          lineTotalMinorUnits: 1999,
          imageUrl: '/images/products/buttercup.webp',
        },
      ],
    }),
    makeOrder({ id: 'ord-3', shippingCity: 'London' }),
    makeOrder({ id: 'ord-4', shippingCity: 'York' }),
    makeOrder({ id: 'ord-5', shippingCity: 'Bristol' }),
  ];

  const res = buildSocialProofFromData({
    config: { ...baseConfig, minOrdersToEnablePurchases: 2 },
    orders,
    products: SAMPLE_PRODUCTS,
    now,
  });

  assert.equal(res.mode, 'purchases');
  assert.equal(res.qualifyingOrderCount, 5);
  assert.ok(res.items.length >= 1);

  const serialized = JSON.stringify(res);
  assert.equal(serialized.includes('alice.secret@example.com'), false);
  assert.equal(serialized.includes('ord-1'), false);
  assert.equal(serialized.includes('ord-2'), false);

  // K-anonymity check directly
  const cityCounts = new Map<string, number>([
    ['united kingdom::london', 3],
    ['united kingdom::york', 1],
  ]);
  const regionCounts = new Map<string, number>([
    ['england', 4],
    ['wales', 1],
  ]);

  assert.equal(
    anonymizeLocation({
      shippingCity: 'London',
      shippingCountry: 'United Kingdom',
      cityCounts,
      regionCounts,
      kThreshold: 3,
    }),
    'London'
  );

  assert.equal(
    anonymizeLocation({
      shippingCity: 'York',
      shippingCountry: 'United Kingdom',
      cityCounts,
      regionCounts,
      kThreshold: 3,
    }),
    'England'
  );

  assert.equal(
    anonymizeLocation({
      shippingCity: 'Cardiff',
      shippingCountry: 'United Kingdom',
      cityCounts,
      regionCounts,
      kThreshold: 3,
    }),
    'United Kingdom'
  );
});

test('Kill switch: SOCIAL_PROOF_ENABLED=false disables social proof immediately', () => {
  const prev = process.env.SOCIAL_PROOF_ENABLED;
  process.env.SOCIAL_PROOF_ENABLED = 'false';
  clearSocialProofCacheForTests();
  try {
    const cfg = loadSocialProofConfig();
    assert.equal(cfg.enabled, false);

    const res = buildSocialProofFromData({
      config: cfg,
      orders: [makeOrder({ id: 'ord-1' })],
      products: SAMPLE_PRODUCTS,
    });
    assert.equal(res.enabled, false);
    assert.equal(res.mode, 'disabled');
    assert.equal(res.items.length, 0);
  } finally {
    if (prev === undefined) {
      delete process.env.SOCIAL_PROOF_ENABLED;
    } else {
      process.env.SOCIAL_PROOF_ENABLED = prev;
    }
    clearSocialProofCacheForTests();
  }
});

test('HTTP API: GET /api/social-proof, POST /api/social-proof/events, and CORS guard', async () => {
  clearSocialProofCacheForTests();
  const app = createApiApp();
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));

  try {
    const address = server.address();
    assert.ok(address && typeof address === 'object');
    const baseUrl = `http://127.0.0.1:${address.port}`;

    const feedRes = await fetch(`${baseUrl}/api/social-proof`);
    assert.equal(feedRes.status, 200);
    const body = (await feedRes.json()) as {
      enabled: boolean;
      items: unknown[];
      clientConfig: { displaySeconds: number };
    };
    assert.equal(typeof body.enabled, 'boolean');
    assert.ok(Array.isArray(body.items));
    assert.equal(body.clientConfig.displaySeconds >= 3, true);

    const corsRes = await fetch(`${baseUrl}/api/social-proof`, {
      headers: { Origin: 'https://evil-site.example' },
    });
    assert.equal(corsRes.status, 403);

    const eventOk = await fetch(`${baseUrl}/api/social-proof/events`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ event: 'view' }),
    });
    assert.equal(eventOk.status, 204);

    const eventBad = await fetch(`${baseUrl}/api/social-proof/events`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ event: 'invalid' }),
    });
    assert.equal(eventBad.status, 400);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});
