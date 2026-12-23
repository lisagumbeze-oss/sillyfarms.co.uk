import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  checkAllBlogArtifacts,
  isAutomationEnabled,
  planTopics,
  runBlogQualityGates,
} from '../server/scripts/blogEngine.ts';
import type { BlogConfig, BlogPostRecord } from '../server/scripts/blogEngine.ts';

test('Auto Blog Engine: 12-week plan, quality gates, sensitive-claim quarantine, and kill switch', () => {
  const { queue } = planTopics();
  assert.equal(queue.length, 36, '12-week plan must contain 36 topics');

  const check = checkAllBlogArtifacts();
  assert.equal(check.ok, true, `Blog check failed: ${check.errors.join('; ')}`);
  assert.ok(check.postCount >= 3, 'Expected at least 3 published posts');

  const config = JSON.parse(
    fs.readFileSync(path.join(process.cwd(), 'seo', 'blog.config.json'), 'utf8')
  ) as BlogConfig;
  const posts = (
    JSON.parse(
      fs.readFileSync(path.join(process.cwd(), 'seo', 'blog-posts.json'), 'utf8')
    ) as { posts: BlogPostRecord[] }
  ).posts;

  // Gate test: sensitive medical/dosing claim must be quarantined
  const flawedPost: BlogPostRecord = {
    ...posts[0],
    slug: 'flawed-medical-claim-test',
    title: 'Flawed Medical Claim Test Post for Quarantine Gate',
    sections: [
      {
        heading: 'Bad Claim',
        body: 'This product cures anxiety and you should take 500 mg daily for clinical results.',
      },
    ],
  };
  const gateRes = runBlogQualityGates(flawedPost, posts, config);
  assert.equal(gateRes.ok, false);
  assert.ok(
    gateRes.errors.some((e) => e.includes('Sensitive medical/dosing/guarantee claim')),
    'Expected sensitive claim detector to catch medical/dosing phrasing'
  );

  // Kill switch test
  assert.equal(isAutomationEnabled({ ...config, enabled: false }), false);
});
