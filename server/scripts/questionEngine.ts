import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export interface QuestionEntry {
  id: string;
  question: string;
  answer: string;
  linkLabel?: string;
  linkTo?: string;
  type: 'how' | 'where' | 'what' | 'why' | 'when' | 'which' | 'can' | 'is' | 'does' | 'who';
  intent: 'informational' | 'commercial' | 'transactional' | 'navigational';
  appliesTo: string[];
  needs: string[];
  answerSource: string;
  status: 'ready' | 'needs-fact';
  source: 'template' | 'site' | 'search' | 'competitor' | 'owner';
}

export interface QuestionBankFile {
  updatedAt: string;
  questions: QuestionEntry[];
}

export interface PlannedQuestionItem {
  id: string;
  question: string;
  answer: string;
  linkLabel?: string;
  linkTo?: string;
  type: string;
  intent: string;
  answerSource: string;
}

export interface QuestionPlanFile {
  generatedAt: string;
  factsHash: string;
  bankHash: string;
  stats: {
    totalQuestionsInBank: number;
    readyCount: number;
    needsFactCount: number;
    byType: Record<string, number>;
    pageCount: number;
  };
  pages: Record<string, PlannedQuestionItem[]>;
}

const ROOT = process.cwd();
const FACTS_PATH = path.join(ROOT, 'seo', 'facts.json');
const BANK_PATH = path.join(ROOT, 'seo', 'questions.json');
const PLAN_PATH = path.join(ROOT, 'seo', 'question-plan.json');

const PAGE_KEYS = [
  '/',
  '/collections/silly-bars',
  '/collections/gummies',
  '/collections/silly-tabs',
  '/collections/clothing',
  '/collections/all',
  '/about',
  '/contact',
  '/pages/coas',
  '/how-to-pay-with-crypto',
  'product:silly-bars',
  'product:gummies',
  'product:silly-tabs',
  'product:clothing',
] as const;

function sha256Short(input: string): string {
  return crypto.createHash('sha256').update(input).digest('hex').slice(0, 16);
}

function resolvePath(obj: Record<string, unknown>, dottedPath: string): unknown {
  const parts = dottedPath.trim().split('.');
  let current: unknown = obj;
  for (const part of parts) {
    if (current === null || typeof current !== 'object' || !(part in current)) {
      return undefined;
    }
    current = (current as Record<string, unknown>)[part];
  }
  return current;
}

function readInputs(): {
  facts: Record<string, unknown>;
  bank: QuestionBankFile;
  factsHash: string;
  bankHash: string;
} {
  const factsRaw = fs.readFileSync(FACTS_PATH, 'utf8');
  const bankRaw = fs.readFileSync(BANK_PATH, 'utf8');
  const facts = JSON.parse(factsRaw) as Record<string, unknown>;
  const bank = JSON.parse(bankRaw) as QuestionBankFile;
  return {
    facts,
    bank,
    factsHash: sha256Short(factsRaw),
    bankHash: sha256Short(bankRaw),
  };
}

export function buildQuestionPlan(): QuestionPlanFile {
  const { facts, bank, factsHash, bankHash } = readInputs();

  const byType: Record<string, number> = {};
  let readyCount = 0;
  let needsFactCount = 0;

  for (const q of bank.questions) {
    byType[q.type] = (byType[q.type] ?? 0) + 1;
    if (q.status === 'ready') readyCount += 1;
    else needsFactCount += 1;
  }

  const pages: Record<string, PlannedQuestionItem[]> = {};
  for (const key of PAGE_KEYS) {
    const matching = bank.questions
      .filter((q) => q.status === 'ready' && q.appliesTo.includes(key))
      .slice(0, key.startsWith('product:') ? 8 : 10)
      .map((q) => ({
        id: q.id,
        question: q.question,
        answer: q.answer,
        ...(q.linkLabel ? { linkLabel: q.linkLabel } : {}),
        ...(q.linkTo ? { linkTo: q.linkTo } : {}),
        type: q.type,
        intent: q.intent,
        answerSource: q.answerSource,
      }));
    pages[key] = matching;
  }

  const existingRaw = fs.existsSync(PLAN_PATH) ? fs.readFileSync(PLAN_PATH, 'utf8') : null;
  let generatedAt = new Date().toISOString();
  if (existingRaw) {
    try {
      const existing = JSON.parse(existingRaw) as QuestionPlanFile;
      if (existing.factsHash === factsHash && existing.bankHash === bankHash) {
        generatedAt = existing.generatedAt;
      }
    } catch {
      // ignore malformed existing file
    }
  }

  // Validate that all ready questions resolve against facts
  for (const q of bank.questions) {
    if (q.status !== 'ready') continue;
    for (const need of q.needs) {
      if (resolvePath(facts, need) === undefined) {
        throw new Error(`Question ${q.id} is marked "ready" but missing fact "${need}" in seo/facts.json`);
      }
    }
  }

  const plan: QuestionPlanFile = {
    generatedAt,
    factsHash,
    bankHash,
    stats: {
      totalQuestionsInBank: bank.questions.length,
      readyCount,
      needsFactCount,
      byType,
      pageCount: Object.keys(pages).length,
    },
    pages,
  };

  fs.writeFileSync(PLAN_PATH, JSON.stringify(plan, null, 2) + '\n', 'utf8');
  return plan;
}

export function validateQuestionPlan(): {
  ok: boolean;
  errors: string[];
  stats: QuestionPlanFile['stats'] & { factsHash: string; bankHash: string };
} {
  const errors: string[] = [];
  const { facts, bank, factsHash, bankHash } = readInputs();

  if (!fs.existsSync(PLAN_PATH)) {
    return {
      ok: false,
      errors: ['seo/question-plan.json does not exist. Run npm run questions:build first.'],
      stats: {
        totalQuestionsInBank: bank.questions.length,
        readyCount: 0,
        needsFactCount: 0,
        byType: {},
        pageCount: 0,
        factsHash,
        bankHash,
      },
    };
  }

  const plan = JSON.parse(fs.readFileSync(PLAN_PATH, 'utf8')) as QuestionPlanFile;

  if (plan.factsHash !== factsHash) {
    errors.push(`factsHash mismatch (plan=${plan.factsHash}, current=${factsHash})`);
  }
  if (plan.bankHash !== bankHash) {
    errors.push(`bankHash mismatch (plan=${plan.bankHash}, current=${bankHash})`);
  }

  const needsFactIds = new Set(
    bank.questions.filter((q) => q.status !== 'ready').map((q) => q.id)
  );

  for (const q of bank.questions) {
    if (q.status === 'ready') {
      if (!q.answer || q.answer.trim().length === 0) {
        errors.push(`Ready question ${q.id} has an empty answer.`);
      }
      if (!q.answerSource || q.answerSource.trim().length === 0) {
        errors.push(`Ready question ${q.id} is missing answerSource.`);
      }
      for (const need of q.needs) {
        if (resolvePath(facts, need) === undefined) {
          errors.push(`Question ${q.id} references missing fact path: ${need}`);
        }
      }
    }
  }

  const seenFingerprints = new Map<string, string>();
  for (const [pageKey, items] of Object.entries(plan.pages)) {
    if (items.length < 3) {
      errors.push(`Page ${pageKey} has only ${items.length} questions (expected >= 3).`);
    }
    if (pageKey.startsWith('product:') && items.length > 8) {
      errors.push(`Product template ${pageKey} exceeds 8 questions (${items.length}).`);
    }
    if (pageKey.startsWith('/collections/') && items.length > 10) {
      errors.push(`Collection ${pageKey} exceeds 10 questions (${items.length}).`);
    }

    for (const item of items) {
      if (needsFactIds.has(item.id)) {
        errors.push(`Unverified needs-fact question ${item.id} leaked into ${pageKey}`);
      }
    }

    const fingerprint = items.map((i) => i.id).join(',');
    const prev = seenFingerprints.get(fingerprint);
    if (prev && !pageKey.startsWith('product:')) {
      errors.push(`Duplicate FAQ list between ${prev} and ${pageKey}`);
    } else if (!pageKey.startsWith('product:')) {
      seenFingerprints.set(fingerprint, pageKey);
    }
  }

  return {
    ok: errors.length === 0,
    errors,
    stats: {
      ...plan.stats,
      factsHash: plan.factsHash,
      bankHash: plan.bankHash,
    },
  };
}

const cmd = process.argv[2];
if (cmd === 'build') {
  const plan = buildQuestionPlan();
  console.log(
    `=== BUILT seo/question-plan.json (facts=${plan.factsHash}, bank=${plan.bankHash}, pages=${plan.stats.pageCount}) ===`
  );
} else if (cmd === 'check') {
  const result = validateQuestionPlan();
  console.log('=== QUESTION PLAN VALIDATION ===', result);
  if (!result.ok) {
    process.exit(1);
  }
}
