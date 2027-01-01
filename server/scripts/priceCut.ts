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
  const rest = process.argv.slice(3);
  const roundArg = rest.find((a) => a.startsWith('--round='))?.slice('--round='.length);
  const dateArg = rest.find((a) => a.startsWith('--date='))?.slice('--date='.length);

  if (cmd === 'dry-run') {
    const config = loadPriceCutConfig();
    const variants = await fetchCatalogForPriceCut(config.seed);
    const summary = buildPriceCutPlan(variants, config);
    const dateTag = dateArg || new Date().toISOString().slice(0, 10);
    const previewTag = roundArg ? `${roundArg}-${dateTag}` : dateTag;
    const csvPath = writePreviewCsv(summary, previewTag);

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
    const res = await applyPriceCut({ roundTag: roundArg, dateTag: dateArg });
    console.log('=== APPLIED PRICE CUT ===', {
      batchId: res.batchId,
      backupPath: res.backupPath,
      adjustmentsPath: res.adjustmentsPath,
      appliedCount: res.appliedCount,
      minEffectivePercent: res.summary.minEffectivePercent,
      averageEffectivePercent: res.summary.averageEffectivePercent,
      maxEffectivePercent: res.summary.maxEffectivePercent,
      catalogValueBeforeGBP: (res.summary.catalogValueBeforeMinorUnits / 100).toFixed(2),
      catalogValueAfterGBP: (res.summary.catalogValueAfterMinorUnits / 100).toFixed(2),
    });
    return;
  }

  if (cmd === 'rollback') {
    const batchIdOrBackup = process.argv[3];
    if (!batchIdOrBackup) {
      throw new Error('Usage: npm run prices:rollback -- <batchId | backupJsonPath>');
    }
    const restored = await rollbackPriceCut(batchIdOrBackup);
    console.log(`=== ROLLED BACK ${restored} VARIANTS FOR ${batchIdOrBackup} ===`);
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
