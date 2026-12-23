import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  buildQuestionPlan,
  validateQuestionPlan,
} from '../server/scripts/questionEngine.ts';

test('Question SEO Engine: idempotent, zero needs-fact leaks, unique page FAQs, traced facts', () => {
  const first = buildQuestionPlan();
  const second = buildQuestionPlan();

  assert.equal(first.factsHash, second.factsHash);
  assert.equal(first.bankHash, second.bankHash);
  assert.deepEqual(first.pages, second.pages);

  const check = validateQuestionPlan();
  assert.equal(check.ok, true, `Validation errors: ${check.errors.join('; ')}`);
  assert.equal(check.errors.length, 0);

  const bank = JSON.parse(
    fs.readFileSync(path.join(process.cwd(), 'seo', 'questions.json'), 'utf8')
  ) as { questions: { id: string; status: string }[] };

  const needsFactIds = new Set(
    bank.questions.filter((q) => q.status !== 'ready').map((q) => q.id)
  );
  assert.ok(needsFactIds.size > 0, 'Expected parked needs-fact questions in bank');

  for (const [pageKey, items] of Object.entries(second.pages)) {
    assert.ok(items.length >= 3, `${pageKey} should have at least 3 questions`);
    for (const item of items) {
      assert.equal(
        needsFactIds.has(item.id),
        false,
        `needs-fact question ${item.id} leaked into ${pageKey}`
      );
      assert.ok(item.answer.trim().length > 20, `Empty answer on ${item.id}`);
      assert.ok(item.answerSource.trim().length > 0, `Missing answerSource on ${item.id}`);
    }
  }
});
