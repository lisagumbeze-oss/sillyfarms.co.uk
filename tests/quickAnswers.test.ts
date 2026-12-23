import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  buildQuickAnswerManifest,
  validateQuickAnswerManifest,
} from '../server/scripts/quickAnswerEngine.ts';
import { REFERENCE_FLAVOR_META } from '../src/data/referenceContent.ts';

test('Quick Answer Engine: 100% coverage, 40-60 word answers, unique text, idempotent build', () => {
  const first = buildQuickAnswerManifest();
  const second = buildQuickAnswerManifest();

  assert.equal(first.factsHash, second.factsHash);
  assert.equal(first.keywordsHash, second.keywordsHash);
  assert.equal(first.stats.coveragePercent, 100);
  assert.deepEqual(first.entries, second.entries);

  const check = validateQuickAnswerManifest();
  assert.equal(check.ok, true, `Gate errors: ${check.errors.join('; ')}`);
  assert.equal(check.errors.length, 0);

  // Verify all 28 products are covered
  for (const slug of Object.keys(REFERENCE_FLAVOR_META)) {
    const entry = second.entries[`/products/${slug}`];
    assert.ok(entry, `Missing entry for /products/${slug}`);
    assert.equal(entry.status, 'done');
    assert.ok(entry.wordCount >= 40 && entry.wordCount <= 60);
  }

  // Verify CSV was generated alongside JSON
  const csvPath = path.join(process.cwd(), 'seo', 'quick-answer-manifest.csv');
  assert.equal(fs.existsSync(csvPath), true);
});
