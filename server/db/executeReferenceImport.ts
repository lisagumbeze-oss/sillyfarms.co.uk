import { eq } from 'drizzle-orm';
import { closeDbPool, requireDb, verifyDatabaseConnectivity } from './client.ts';
import { runMigrations } from './migrate.ts';
import {
  createStagedImportBatch,
  executeImportBatchIntoDraftQuarantine,
  generateBatchReconciliationReport,
  getCatalogueImportBatchDetail,
} from './repositories/catalogueImportRepository.ts';
import { catalogueImportVariants } from './schema/catalogueImport.ts';
import { runReferenceCatalogueAudit } from '../services/catalogueImport/referenceAuditService.ts';

const REFERENCE_IMPORT_IDEMPOTENCY_KEY = 'sillyfarms-co-reference-full-import-v1';

async function main(): Promise<void> {
  const conn = await verifyDatabaseConnectivity();
  if (!conn.connected) {
    throw new Error('Neon PostgreSQL connection unavailable. Check DATABASE_URL.');
  }

  await runMigrations();

  // 1. Revalidate live public source catalogue under robots.txt rules
  const audit = await runReferenceCatalogueAudit('https://sillyfarms.co');
  if (audit.robotsDisallowsProductsJson) {
    throw new Error('Reference source robots.txt disallows /products.json.');
  }

  const totalSourceVariants = audit.products.reduce(
    (sum, p) => sum + p.variants.length,
    0
  );

  // 2. Stage complete idempotent import batch (no fabricated SKUs or GBP pricing)
  const staged = await createStagedImportBatch({
    batchName: 'Silly Farms Reference Catalogue Full Import (28 Products / 37 Variants)',
    sourceWebsite: audit.sourceOrigin,
    sourceReference: `${audit.sourceOrigin}/products.json & sitemap.xml & /pages/coas`,
    importMethod: 'SOURCE_AUDIT',
    idempotencyKey: REFERENCE_IMPORT_IDEMPOTENCY_KEY,
    records: audit.products,
    actorUserId: null,
    actorEmail: 'catalogue-migration@sillyfarms.co.uk',
  });

  // 3. Ensure variants without conflicts are marked CREATE_NEW_VARIANT for draft creation
  const db = requireDb();
  const stagedDetail = await getCatalogueImportBatchDetail(staged.batch.id);
  if (stagedDetail) {
    for (const item of stagedDetail.items) {
      for (const variant of item.variants) {
        if (variant.reconciliationStatus === 'UNRECONCILED') {
          await db
            .update(catalogueImportVariants)
            .set({
              reconciliationStatus: 'CREATE_NEW_VARIANT',
              updatedAt: new Date(),
            })
            .where(eq(catalogueImportVariants.id, variant.id));
        }
      }
    }
  }

  // 4. Execute confirmed batch import strictly into quarantined PENDING_REVIEW / PREVIEW_ONLY drafts
  const execution = await executeImportBatchIntoDraftQuarantine({
    batchId: staged.batch.id,
    explicitConfirmation: true,
    actorUserId: null,
    actorEmail: 'catalogue-migration@sillyfarms.co.uk',
  });

  const report = await generateBatchReconciliationReport(staged.batch.id);

  console.log(
    JSON.stringify(
      {
        auditSummary: {
          sourceOrigin: audit.sourceOrigin,
          retrievedAt: audit.retrievedAt,
          robotsStatus: audit.robotsStatus,
          robotsDisallowsProductsJson: audit.robotsDisallowsProductsJson,
          sitemapProductUrlsCount: audit.sitemapProductUrlsCount,
          sitemapCollectionUrls: audit.sitemapCollectionUrls,
          discoveredCoaPdfCount: audit.discoveredCoaPdfCount,
          retrievedProductsCount: audit.retrievedProductsCount,
          totalSourceVariants,
        },
        stagedBatch: {
          id: staged.batch.id,
          deduplicated: staged.deduplicated,
          batchStatus: staged.batch.batchStatus,
        },
        execution,
        reportTotals: report?.report.totals ?? null,
      },
      null,
      2
    )
  );
}

main()
  .catch((err) => {
    console.error('[Silly Farms UK] Reference import execution failed:', err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await closeDbPool();
  });
