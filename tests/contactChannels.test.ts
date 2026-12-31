import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildContactRedirect,
  signOrderContactToken,
  verifyOrderContactToken,
} from '../server/services/contactChannelsService.ts';

process.env.WHATSAPP_NUMBER = '447456046099';
process.env.TELEGRAM_USERNAME = 'customerservice_jude';

test('signOrderContactToken and verifyOrderContactToken round-trip and reject tampered/expired tokens', () => {
  const token = signOrderContactToken('SF-2026-0042', 3600);
  assert.equal(verifyOrderContactToken(token), 'SF-2026-0042');

  // Tampered order number
  const tampered = token.replace('SF-2026-0042', 'SF-2026-9999');
  assert.equal(verifyOrderContactToken(tampered), null);

  // Expired token
  const expired = signOrderContactToken('SF-2026-0042', -10);
  assert.equal(verifyOrderContactToken(expired), null);

  // Garbage
  assert.equal(verifyOrderContactToken('not-a-valid-token'), null);
});

test('buildContactRedirect builds WhatsApp and Telegram product messages with real catalogue data', async () => {
  const wa = await buildContactRedirect('whatsapp', {
    p: 'dubai-chocolate',
    q: '3',
  });
  assert.equal(wa.ok, true);
  assert.ok(wa.redirectUrl?.startsWith('https://wa.me/447456046099?text='));
  const decodedWa = decodeURIComponent(wa.redirectUrl!.split('?text=')[1]!);
  assert.match(decodedWa, /Dubai Chocolate/i);
  assert.match(decodedWa, /Quantity: 3/);
  assert.match(decodedWa, /£\d+/);
  assert.match(decodedWa, /sillyfarms\.co\.uk\/products\/dubai-chocolate/);

  const tg = await buildContactRedirect('telegram', {
    p: 'dubai-chocolate',
    q: '1',
  });
  assert.equal(tg.ok, true);
  assert.ok(tg.redirectUrl?.startsWith('https://t.me/customerservice_jude?text='));
  const decodedTg = decodeURIComponent(tg.redirectUrl!.split('?text=')[1]!);
  assert.match(decodedTg, /Dubai Chocolate/i);
  assert.doesNotMatch(decodedTg, /Quantity:/);
});

test('buildContactRedirect builds cart, wholesale, crypto, and signed order messages and rejects tampered tokens', async () => {
  const cartRes = await buildContactRedirect('whatsapp', {
    ctx: 'cart',
    items: 'dubai-chocolate::2',
  });
  assert.equal(cartRes.ok, true);
  const decodedCart = decodeURIComponent(cartRes.redirectUrl!.split('?text=')[1]!);
  assert.match(decodedCart, /need help with my cart/i);
  assert.match(decodedCart, /Dubai Chocolate.*x 2/i);

  const wholesaleRes = await buildContactRedirect('telegram', {
    ctx: 'wholesale',
    items: 'dubai-chocolate::12',
  });
  assert.equal(wholesaleRes.ok, true);
  const decodedWs = decodeURIComponent(wholesaleRes.redirectUrl!.split('?text=')[1]!);
  assert.match(decodedWs, /wholesale order \(12 units/i);

  const token = signOrderContactToken('SF-1001', 3600);
  const valid = await buildContactRedirect('whatsapp', { ctx: 'order', ot: token });
  assert.equal(valid.ok, true);
  const decoded = decodeURIComponent(valid.redirectUrl!.split('?text=')[1]!);
  assert.match(decoded, /order #SF-1001/);

  // Tampered token falls back safely to general message, never error or open redirect
  const invalid = await buildContactRedirect('telegram', {
    ctx: 'order',
    ot: 'SF-9999.9999999999.bad_sig',
    path: 'https://evil.example/phish',
  });
  assert.equal(invalid.ok, true);
  assert.ok(invalid.redirectUrl?.startsWith('https://t.me/customerservice_jude?text='));
  const decodedFallback = decodeURIComponent(invalid.redirectUrl!.split('?text=')[1]!);
  assert.doesNotMatch(decodedFallback, /evil\.example/);
  assert.doesNotMatch(decodedFallback, /SF-9999/);
});
