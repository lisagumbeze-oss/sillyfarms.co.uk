import { closeDbPool } from '../db/client.ts';
import {
  applyPriceCut,
  buildPriceCutPlan,
  fetchCatalogForPriceCut,
  loadPriceCutConfig,
  rollbackPriceCut,
  writePreviewCsv,
} from '../services/priceCutService.ts';

async function main() {
  const cmd = process.argv[2] ?? 'dry-run';

  if (cmd === 'dry-run') {
    const config = loadPriceCutConfig();
    const variants = await fetchCatalogForPriceCut();
    const summary = buildPriceCutPlan(variants, config);
    const dateTag = new Date().toISOString().slice(0, 10);
    const csvPath = writePreviewCsv(summary, dateTag);

    console.log('=== SILLY FARMS UK PRICE CUT DRY-RUN ===');
    console.log(`CSV Report: ${csvPath}`);
    console.log(
      JSON.stringify(
        {
          seed: summary.seed,
          mode: summary.mode,
          totalVariants: summary.totalVariants,
          changedCount: summary.changedCount,
          skippedCount: summary.skippedCount,
          skipReasons: summary.skipReasons,
          averageEffectivePercent: summary.averageEffectivePercent,
          medianEffectivePercent: summary.medianEffectivePercent,
          minEffectivePercent: summary.minEffectivePercent,
          maxEffectivePercent: summary.maxEffectivePercent,
          catalogValueBeforeGBP: (summary.catalogValueBeforeMinorUnits / 100).toFixed(2),
          catalogValueAfterGBP: (summary.catalogValueAfterMinorUnits / 100).toFixed(2),
          histogram: summary.histogram,
        },
        null,
        2
      )
    );
    return;
  }

  if (cmd === 'apply') {
    const res = await applyPriceCut();
    console.log('=== APPLIED PRICE CUT ===', res);
    return;
  }

  if (cmd === 'rollback') {
    const batchId = process.argv[3];
    if (!batchId) {
      throw new Error('Usage: npm run prices:rollback -- <batchId>');
    }
    const restored = await rollbackPriceCut(batchId);
    console.log(`=== ROLLED BACK ${restored} VARIANTS FOR BATCH ${batchId} ===`);
    return;
  }

  throw new Error(`Unknown command "${cmd}". Use dry-run | apply | rollback.`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await closeDbPool();
  });
