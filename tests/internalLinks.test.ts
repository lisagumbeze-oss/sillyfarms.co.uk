import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  buildLinkPlan,
  computeRegistryHash,
  validateLinkPlan,
  type KeywordRegistry,
  type OutboundSource,
} from '../server/scripts/linkEngine.ts';

test('Internal Link Engine: idempotent, zero cannibalization, 2-3 outbound links, >=3 inbound', () => {
  const rawKeywords = fs.readFileSync(path.resolve('seo/keywords.json'), 'utf8');
  const registry = JSON.parse(rawKeywords) as KeywordRegistry;
  const hash = computeRegistryHash(rawKeywords);
  const outbound = JSON.parse(
    fs.readFileSync(path.resolve('seo/outbound-sources.json'), 'utf8')
  ) as { sources: OutboundSource[] };

  const plan1 = buildLinkPlan({ registry, registryHash: hash, outboundSources: outbound.sources });
  const plan2 = buildLinkPlan({ registry, registryHash: hash, outboundSources: outbound.sources });
  assert.equal(JSON.stringify(plan1), JSON.stringify(plan2));

  const validation = validateLinkPlan(plan1, registry);
  assert.equal(validation.ok, true, `Validation errors: ${validation.errors.join(', ')}`);
  assert.equal(plan1.mode, 'provided');
});
