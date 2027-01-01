import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { and, eq, isNull } from 'drizzle-orm';
import { requireDb } from '../db/client.ts';
import { priceAdjustments } from '../db/schema/priceAdjustments.ts';
import { products } from '../db/schema/products.ts';
import { productVariants } from '../db/schema/variants.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const SEO_DIR = path.resolve(__dirname, '../../seo');
const CONFIG_PATH = path.resolve(SEO_DIR, 'price-cut.config.json');

export interface PriceCutConfig {
  readonly mode: 'permanent' | 'scheduled';
  readonly minPercent: number;
  readonly maxPercent: number;
  readonly stepPercent: number;
  readonly distribution: 'uniform' | 'marginWeighted';
  readonly seed: string;
  readonly marginFloorPercent: number;
  readonly rounding: {
    readonly strategy: 'storeDefault' | 'none';
    readonly endings: readonly string[];
    readonly increment: number;
  };
  readonly onSaleProducts: 'adjustBoth' | 'skip';
  readonly groupBy: 'productSlug' | 'category';
  readonly excludeCategories: readonly string[];
  readonly excludeProducts: readonly string[];
  readonly minimumPriceMinorUnits: number;
  readonly showPriceDropBadge: boolean;
  readonly showStrikethrough: boolean;
  readonly scheduled: {
    readonly start: string | null;
    readonly end: string | null;
  };
}

export interface CatalogVariantInput {
  readonly productId: string;
  readonly productName: string;
  readonly productSlug: string;
  readonly category: string;
  readonly variantId: string;
  readonly variantName: string;
  readonly sku: string;
  readonly currency: string;
  readonly priceMinorUnits: number;
  readonly variantStatus: string;
  readonly alreadyAdjustedOriginalPrice?: number | null;
}

export interface PriceCutPlanRow {
  readonly productId: string;
  readonly productName: string;
  readonly productSlug: string;
  readonly category: string;
  readonly variantId: string;
  readonly variantName: string;
  readonly sku: string;
  readonly currency: string;
  readonly oldPriceMinorUnits: number;
  readonly targetPercent: number;
  readonly newPriceMinorUnits: number;
  readonly effectivePercent: number;
  readonly status: 'CHANGED' | 'SKIPPED_EXCLUDED' | 'SKIPPED_INVALID_PRICE' | 'SKIPPED_ALREADY_ADJUSTED' | 'SKIPPED_MIN_PRICE';
  readonly flagReason: string;
}

export interface PriceCutSummary {
  readonly seed: string;
  readonly mode: string;
  readonly totalVariants: number;
  readonly changedCount: number;
  readonly skippedCount: number;
  readonly skipReasons: Readonly<Record<string, number>>;
  readonly averageEffectivePercent: number;
  readonly medianEffectivePercent: number;
  readonly minEffectivePercent: number;
  readonly maxEffectivePercent: number;
  readonly catalogValueBeforeMinorUnits: number;
  readonly catalogValueAfterMinorUnits: number;
  readonly histogram: Readonly<Record<string, number>>;
  readonly rows: readonly PriceCutPlanRow[];
}

export function loadPriceCutConfig(): PriceCutConfig {
  const raw = fs.readFileSync(CONFIG_PATH, 'utf8');
  return JSON.parse(raw) as PriceCutConfig;
}

/**
 * Deterministic seeded uniform value in [0, 1) from SHA-256(seed + ":" + groupKey).
 */
export function computeDeterministicUnit(seed: string, groupKey: string): number {
  const hash = crypto.createHash('sha256').update(`${seed}:${groupKey}`).digest();
  const intVal = hash.readUInt32BE(0);
  return intVal / 0x1_0000_0000;
}

export function computeGroupPercent(config: PriceCutConfig, groupKey: string): number {
  const u = computeDeterministicUnit(config.seed, groupKey);
  const span = config.maxPercent - config.minPercent;
  const steps = Math.round((u * span) / config.stepPercent);
  const pct = config.minPercent + steps * config.stepPercent;
  return Number(Math.min(config.maxPercent, Math.max(config.minPercent, pct)).toFixed(2));
}

/**
 * Rounds target discounted price to nearest configured ending (e.g. ".99")
 * while strictly keeping effectivePercent within [minPercent, maxPercent].
 * Falls back to plain integer rounding if no ending fits inside the range.
 */
export function roundPriceWithinRange(input: {
  readonly originalPriceMinorUnits: number;
  readonly targetPercent: number;
  readonly minPercent: number;
  readonly maxPercent: number;
  readonly endings: readonly string[];
  readonly minimumPriceMinorUnits: number;
}): { readonly newPriceMinorUnits: number; readonly effectivePercent: number } {
  const { originalPriceMinorUnits, targetPercent, minPercent, maxPercent, endings, minimumPriceMinorUnits } = input;

  const rawTarget = Math.round(originalPriceMinorUnits * (1 - targetPercent / 100));
  const minAllowedPrice = Math.max(
    minimumPriceMinorUnits,
    Math.ceil(originalPriceMinorUnits * (1 - maxPercent / 100))
  );
  const maxAllowedPrice = Math.floor(originalPriceMinorUnits * (1 - minPercent / 100));

  const candidates: number[] = [];
  for (const ending of endings) {
    const cleaned = ending.replace('.', '').trim();
    const cents = Number.parseInt(cleaned, 10);
    if (!Number.isFinite(cents) || cents < 0 || cents > 99) continue;

    const basePounds = Math.floor(rawTarget / 100);
    for (let p = Math.max(0, basePounds - 3); p <= basePounds + 3; p += 1) {
      const candidate = p * 100 + cents;
      if (candidate >= minAllowedPrice && candidate <= maxAllowedPrice) {
        candidates.push(candidate);
      }
    }
  }

  let chosen = rawTarget;
  if (candidates.length > 0) {
    candidates.sort((a, b) => Math.abs(a - rawTarget) - Math.abs(b - rawTarget));
    chosen = candidates[0];
  } else {
    chosen = Math.min(maxAllowedPrice, Math.max(minAllowedPrice, rawTarget));
  }

  const effectivePercent = Number(
    (((originalPriceMinorUnits - chosen) / originalPriceMinorUnits) * 100).toFixed(2)
  );
  return { newPriceMinorUnits: chosen, effectivePercent };
}

export function buildPriceCutPlan(
  variants: readonly CatalogVariantInput[],
  config: PriceCutConfig
): PriceCutSummary {
  const excludeCats = new Set(config.excludeCategories.map((c) => c.trim().toLowerCase()));
  const excludeProds = new Set(config.excludeProducts.map((s) => s.trim().toLowerCase()));

  const rows: PriceCutPlanRow[] = [];
  const skipReasons: Record<string, number> = {};
  const changedPercents: number[] = [];
  const histogram: Record<string, number> = {};

  let catalogBefore = 0;
  let catalogAfter = 0;

  for (const v of variants) {
    const groupKey = config.groupBy === 'category' ? v.category : v.productSlug;
    const targetPercent = computeGroupPercent(config, groupKey);

    if (
      excludeCats.has(v.category.trim().toLowerCase()) ||
      excludeProds.has(v.productSlug.trim().toLowerCase())
    ) {
      skipReasons['excluded'] = (skipReasons['excluded'] ?? 0) + 1;
      rows.push({
        productId: v.productId,
        productName: v.productName,
        productSlug: v.productSlug,
        category: v.category,
        variantId: v.variantId,
        variantName: v.variantName,
        sku: v.sku,
        currency: v.currency,
        oldPriceMinorUnits: v.priceMinorUnits,
        targetPercent,
        newPriceMinorUnits: v.priceMinorUnits,
        effectivePercent: 0,
        status: 'SKIPPED_EXCLUDED',
        flagReason: 'excluded_by_config',
      });
      continue;
    }

    if (v.variantStatus === 'ARCHIVED' || v.priceMinorUnits <= 0) {
      skipReasons['invalid_or_archived'] = (skipReasons['invalid_or_archived'] ?? 0) + 1;
      rows.push({
        productId: v.productId,
        productName: v.productName,
        productSlug: v.productSlug,
        category: v.category,
        variantId: v.variantId,
        variantName: v.variantName,
        sku: v.sku,
        currency: v.currency,
        oldPriceMinorUnits: v.priceMinorUnits,
        targetPercent,
        newPriceMinorUnits: v.priceMinorUnits,
        effectivePercent: 0,
        status: 'SKIPPED_INVALID_PRICE',
        flagReason: 'archived_or_zero_price',
      });
      continue;
    }

    if (v.alreadyAdjustedOriginalPrice != null) {
      skipReasons['already_adjusted'] = (skipReasons['already_adjusted'] ?? 0) + 1;
      catalogBefore += v.priceMinorUnits;
      catalogAfter += v.priceMinorUnits;
      rows.push({
        productId: v.productId,
        productName: v.productName,
        productSlug: v.productSlug,
        category: v.category,
        variantId: v.variantId,
        variantName: v.variantName,
        sku: v.sku,
        currency: v.currency,
        oldPriceMinorUnits: v.priceMinorUnits,
        targetPercent,
        newPriceMinorUnits: v.priceMinorUnits,
        effectivePercent: 0,
        status: 'SKIPPED_ALREADY_ADJUSTED',
        flagReason: 'idempotent_already_adjusted',
      });
      continue;
    }

    const rounded = roundPriceWithinRange({
      originalPriceMinorUnits: v.priceMinorUnits,
      targetPercent,
      minPercent: config.minPercent,
      maxPercent: config.maxPercent,
      endings: config.rounding.endings,
      minimumPriceMinorUnits: config.minimumPriceMinorUnits,
    });

    if (rounded.newPriceMinorUnits < config.minimumPriceMinorUnits || rounded.newPriceMinorUnits <= 0) {
      skipReasons['below_minimum_price'] = (skipReasons['below_minimum_price'] ?? 0) + 1;
      catalogBefore += v.priceMinorUnits;
      catalogAfter += v.priceMinorUnits;
      rows.push({
        productId: v.productId,
        productName: v.productName,
        productSlug: v.productSlug,
        category: v.category,
        variantId: v.variantId,
        variantName: v.variantName,
        sku: v.sku,
        currency: v.currency,
        oldPriceMinorUnits: v.priceMinorUnits,
        targetPercent,
        newPriceMinorUnits: v.priceMinorUnits,
        effectivePercent: 0,
        status: 'SKIPPED_MIN_PRICE',
        flagReason: 'minimum_price_floor',
      });
      continue;
    }

    catalogBefore += v.priceMinorUnits;
    catalogAfter += rounded.newPriceMinorUnits;
    changedPercents.push(rounded.effectivePercent);

    const bucket = `${Math.floor(rounded.effectivePercent)}%–${Math.floor(rounded.effectivePercent) + 0.99}%`;
    histogram[bucket] = (histogram[bucket] ?? 0) + 1;

    rows.push({
      productId: v.productId,
      productName: v.productName,
      productSlug: v.productSlug,
      category: v.category,
      variantId: v.variantId,
      variantName: v.variantName,
      sku: v.sku,
      currency: v.currency,
      oldPriceMinorUnits: v.priceMinorUnits,
      targetPercent,
      newPriceMinorUnits: rounded.newPriceMinorUnits,
      effectivePercent: rounded.effectivePercent,
      status: 'CHANGED',
      flagReason: 'ok',
    });
  }

  const sorted = [...changedPercents].sort((a, b) => a - b);
  const avg =
    sorted.length > 0
      ? Number((sorted.reduce((s, x) => s + x, 0) / sorted.length).toFixed(2))
      : 0;
  const median =
    sorted.length > 0
      ? sorted.length % 2 === 1
        ? sorted[(sorted.length - 1) / 2]
        : Number(((sorted[sorted.length / 2 - 1] + sorted[sorted.length / 2]) / 2).toFixed(2))
      : 0;

  return {
    seed: config.seed,
    mode: config.mode,
    totalVariants: variants.length,
    changedCount: changedPercents.length,
    skippedCount: variants.length - changedPercents.length,
    skipReasons,
    averageEffectivePercent: avg,
    medianEffectivePercent: median,
    minEffectivePercent: sorted[0] ?? 0,
    maxEffectivePercent: sorted[sorted.length - 1] ?? 0,
    catalogValueBeforeMinorUnits: catalogBefore,
    catalogValueAfterMinorUnits: catalogAfter,
    histogram,
    rows,
  };
}

export async function fetchCatalogForPriceCut(seedId?: string): Promise<CatalogVariantInput[]> {
  const db = requireDb();
  const adjustmentFilter = seedId
    ? and(isNull(priceAdjustments.rolledBackAt), eq(priceAdjustments.seedId, seedId))
    : isNull(priceAdjustments.rolledBackAt);

  const [variantRows, activeAdjustments] = await Promise.all([
    db
      .select({
        productId: products.id,
        productName: products.name,
        productSlug: products.slug,
        category: products.category,
        variantId: productVariants.id,
        variantName: productVariants.variantName,
        sku: productVariants.sku,
        currency: productVariants.currency,
        priceMinorUnits: productVariants.priceMinorUnits,
        variantStatus: productVariants.variantStatus,
      })
      .from(products)
      .innerJoin(productVariants, eq(products.id, productVariants.productId)),
    db
      .select({
        variantId: priceAdjustments.variantId,
        originalPriceMinorUnits: priceAdjustments.originalPriceMinorUnits,
      })
      .from(priceAdjustments)
      .where(adjustmentFilter),
  ]);

  const activeMap = new Map(activeAdjustments.map((a) => [a.variantId, a.originalPriceMinorUnits]));

  return variantRows.map((r) => ({
    productId: r.productId,
    productName: r.productName,
    productSlug: r.productSlug,
    category: r.category,
    variantId: r.variantId,
    variantName: r.variantName,
    sku: r.sku ?? 'UNASSIGNED',
    currency: r.currency,
    priceMinorUnits: r.priceMinorUnits,
    variantStatus: r.variantStatus,
    alreadyAdjustedOriginalPrice: activeMap.get(r.variantId) ?? null,
  }));
}

export function writePreviewCsv(summary: PriceCutSummary, dateTag: string): string {
  const outPath = path.resolve(SEO_DIR, `price-cut-preview-${dateTag}.csv`);
  const header = [
    'productName',
    'productSlug',
    'sku',
    'variantName',
    'category',
    'currency',
    'oldPriceGBP',
    'targetPercent',
    'newPriceGBP',
    'effectivePercent',
    'status',
    'flagReason',
  ].join(',');

  const lines = summary.rows.map((r) =>
    [
      `"${r.productName.replace(/"/g, '""')}"`,
      r.productSlug,
      r.sku,
      `"${r.variantName.replace(/"/g, '""')}"`,
      `"${r.category.replace(/"/g, '""')}"`,
      r.currency,
      (r.oldPriceMinorUnits / 100).toFixed(2),
      r.targetPercent.toFixed(1),
      (r.newPriceMinorUnits / 100).toFixed(2),
      r.effectivePercent.toFixed(2),
      r.status,
      r.flagReason,
    ].join(',')
  );

  fs.writeFileSync(outPath, [header, ...lines].join('\n'), 'utf8');
  return outPath;
}

export async function applyPriceCut(options?: {
  readonly roundTag?: string;
  readonly dateTag?: string;
}): Promise<{
  readonly batchId: string;
  readonly backupPath: string;
  readonly adjustmentsPath: string;
  readonly appliedCount: number;
  readonly summary: PriceCutSummary;
}> {
  const db = requireDb();
  const config = loadPriceCutConfig();
  const variants = await fetchCatalogForPriceCut(config.seed);
  const summary = buildPriceCutPlan(variants, config);
  const toChange = summary.rows.filter((r) => r.status === 'CHANGED');

  const nowIso = new Date().toISOString();
  const stamp = nowIso.replace(/[:.]/g, '-');
  const roundTag = options?.roundTag?.trim();
  const dateTag = options?.dateTag?.trim() || nowIso.slice(0, 10);
  const batchId = roundTag ? `cut-${roundTag}-${dateTag}` : `cut-${stamp}`;
  const backupFilename = roundTag
    ? `price-backup-${roundTag}-${dateTag}.json`
    : `price-backup-${stamp}.json`;
  const backupPath = path.resolve(SEO_DIR, backupFilename);
  const adjustmentsFilename = roundTag
    ? `price-adjustments-${roundTag}.json`
    : `price-adjustments-${stamp}.json`;
  const adjustmentsPath = path.resolve(SEO_DIR, adjustmentsFilename);

  // Backup ALL current live prices before any mutation
  fs.writeFileSync(
    backupPath,
    JSON.stringify(
      {
        batchId,
        seed: config.seed,
        createdAt: nowIso,
        totalVariants: variants.length,
        liveSnapshot: variants.map((v) => ({
          productId: v.productId,
          productName: v.productName,
          productSlug: v.productSlug,
          category: v.category,
          variantId: v.variantId,
          variantName: v.variantName,
          sku: v.sku,
          currency: v.currency,
          priceMinorUnits: v.priceMinorUnits,
          variantStatus: v.variantStatus,
        })),
        items: toChange,
      },
      null,
      2
    ),
    'utf8'
  );

  if (toChange.length === 0) {
    return { batchId, backupPath, adjustmentsPath, appliedCount: 0, summary };
  }

  await db.transaction(async (tx) => {
    for (const item of toChange) {
      await tx
        .update(productVariants)
        .set({
          priceMinorUnits: item.newPriceMinorUnits,
          updatedAt: new Date(),
        })
        .where(eq(productVariants.id, item.variantId));

      await tx.insert(priceAdjustments).values({
        adjustmentBatchId: batchId,
        productId: item.productId,
        variantId: item.variantId,
        currency: item.currency,
        originalPriceMinorUnits: item.oldPriceMinorUnits,
        targetPercent: item.targetPercent.toFixed(2),
        newPriceMinorUnits: item.newPriceMinorUnits,
        effectivePercent: item.effectivePercent.toFixed(2),
        mode: config.mode,
        seedId: config.seed,
      });
    }
  });

  fs.writeFileSync(
    adjustmentsPath,
    JSON.stringify(
      {
        batchId,
        seedId: config.seed,
        mode: config.mode,
        appliedAt: nowIso,
        backupPath,
        totalVariants: summary.totalVariants,
        changedCount: summary.changedCount,
        skippedCount: summary.skippedCount,
        minEffectivePercent: summary.minEffectivePercent,
        averageEffectivePercent: summary.averageEffectivePercent,
        medianEffectivePercent: summary.medianEffectivePercent,
        maxEffectivePercent: summary.maxEffectivePercent,
        catalogValueBeforeMinorUnits: summary.catalogValueBeforeMinorUnits,
        catalogValueAfterMinorUnits: summary.catalogValueAfterMinorUnits,
        items: toChange,
      },
      null,
      2
    ),
    'utf8'
  );

  return { batchId, backupPath, adjustmentsPath, appliedCount: toChange.length, summary };
}

export async function rollbackPriceCut(batchIdOrBackupPath: string): Promise<number> {
  const db = requireDb();

  // Support rolling back directly from a backup JSON file path (or filename in seo/)
  const resolvedBackup = fs.existsSync(batchIdOrBackupPath)
    ? batchIdOrBackupPath
    : fs.existsSync(path.resolve(SEO_DIR, batchIdOrBackupPath))
      ? path.resolve(SEO_DIR, batchIdOrBackupPath)
      : null;

  if (resolvedBackup) {
    const backupData = JSON.parse(fs.readFileSync(resolvedBackup, 'utf8')) as {
      batchId?: string;
      liveSnapshot?: Array<{ variantId: string; priceMinorUnits: number }>;
      items?: Array<{ variantId: string; oldPriceMinorUnits: number }>;
    };
    const restoreTargets =
      backupData.liveSnapshot?.map((v) => ({
        variantId: v.variantId,
        originalPriceMinorUnits: v.priceMinorUnits,
      })) ??
      backupData.items?.map((i) => ({
        variantId: i.variantId,
        originalPriceMinorUnits: i.oldPriceMinorUnits,
      })) ??
      [];

    if (restoreTargets.length === 0) return 0;

    await db.transaction(async (tx) => {
      const now = new Date();
      for (const target of restoreTargets) {
        await tx
          .update(productVariants)
          .set({
            priceMinorUnits: target.originalPriceMinorUnits,
            updatedAt: now,
          })
          .where(eq(productVariants.id, target.variantId));
      }
      if (backupData.batchId) {
        await tx
          .update(priceAdjustments)
          .set({ rolledBackAt: now })
          .where(
            and(
              eq(priceAdjustments.adjustmentBatchId, backupData.batchId),
              isNull(priceAdjustments.rolledBackAt)
            )
          );
      }
    });

    return restoreTargets.length;
  }

  const rows = await db
    .select()
    .from(priceAdjustments)
    .where(
      and(
        eq(priceAdjustments.adjustmentBatchId, batchIdOrBackupPath),
        isNull(priceAdjustments.rolledBackAt)
      )
    );

  if (rows.length === 0) return 0;

  await db.transaction(async (tx) => {
    const now = new Date();
    for (const row of rows) {
      await tx
        .update(productVariants)
        .set({
          priceMinorUnits: row.originalPriceMinorUnits,
          updatedAt: now,
        })
        .where(eq(productVariants.id, row.variantId));

      await tx
        .update(priceAdjustments)
        .set({ rolledBackAt: now })
        .where(eq(priceAdjustments.id, row.id));
    }
  });

  return rows.length;
}
