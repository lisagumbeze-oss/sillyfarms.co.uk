import { Router } from 'express';
import { z } from 'zod';
import {
  createStagedImportBatch,
  executeImportBatchIntoDraftQuarantine,
  generateBatchReconciliationReport,
  getBatchImportPreflightSummary,
  getCatalogueImportBatchDetail,
  getCatalogueImportDashboardMetrics,
  listCatalogueImportAuditHistory,
  listCatalogueImportBatches,
  listCatalogueImportItems,
  reconcileImportVariantRecord,
  resolveDuplicateImportItem,
  reviewContentRightsDecision,
  reviewImportItemPricing,
  reviewImportItemUkLegalClassification,
  updateBatchMappingConfiguration,
  updateImportItemFieldMapping,
} from '../db/repositories/catalogueImportRepository.ts';
import {
  getClientIp,
  requireAdminSession,
  requireCsrf,
  requireDatabaseReady,
  requirePermission,
  type AuthenticatedAdminRequest,
} from '../middleware/adminAuth.ts';
import {
  parseCatalogueCsv,
  parseCatalogueJson,
} from '../services/catalogueImport/importParsers.ts';
import { runReferenceCatalogueAudit } from '../services/catalogueImport/referenceAuditService.ts';

export const catalogueImportRouter = Router();

catalogueImportRouter.use(requireDatabaseReady);
catalogueImportRouter.use(requireAdminSession);
catalogueImportRouter.use(requireCsrf);

const uuidSchema = z.string().uuid();

const sourceAuditSchema = z.object({
  batchName: z.string().trim().min(3).max(200),
  sourceWebsite: z
    .string()
    .trim()
    .url()
    .default('https://sillyfarms.co'),
  idempotencyKey: z.string().trim().max(160).optional().nullable(),
});

const uploadParseSchema = z.object({
  batchName: z.string().trim().min(3).max(200),
  sourceWebsite: z.string().trim().min(3).max(255),
  sourceReference: z.string().trim().min(2).max(400),
  format: z.enum(['CSV', 'JSON']),
  rawContent: z.string().min(5).max(2_000_000),
  defaultCurrency: z.string().trim().max(10).default('USD'),
  idempotencyKey: z.string().trim().max(160).optional().nullable(),
});

const updateMappingSchema = z.object({
  name: z.string().trim().min(2).max(240).optional(),
  slug: z.string().trim().min(2).max(160).optional(),
  category: z.string().trim().min(2).max(160).optional(),
  subcategory: z.string().trim().max(160).optional(),
  productType: z.string().trim().max(160).optional(),
  sku: z.string().trim().max(120).optional(),
  publicSummary: z.string().trim().max(320).optional().nullable(),
  internalDescription: z.string().trim().max(3000).optional(),
  countryOfOrigin: z.string().trim().max(100).optional().nullable(),
  ingredientsText: z.string().trim().max(2000).optional().nullable(),
});

const batchMappingConfigSchema = z.object({
  sourceFieldToInternalField: z.record(z.string(), z.string()),
  defaultCategoryMap: z.record(z.string(), z.string()),
  preserveOriginalPayload: z.boolean().default(true),
  applyToStagedItems: z.boolean().default(false),
});

const resolveDuplicateSchema = z.object({
  decision: z.enum(['CREATE_NEW', 'MERGE_INTO_EXISTING', 'SKIP_DUPLICATE']),
  targetProductId: z.string().uuid().optional().nullable(),
  confirmOverwriteVerifiedFields: z.boolean().default(false),
});

const reviewPricingSchema = z.object({
  proposedUkPriceMinorUnits: z.number().int().positive().max(10_000_000),
  pricingApprovalStatus: z.enum([
    'PENDING_REVIEW',
    'PROPOSED',
    'APPROVED',
    'REJECTED',
  ]),
  reviewNotes: z.string().trim().min(5).max(1500),
});

const reviewRightsSchema = z.object({
  ownershipStatus: z.enum([
    'UNKNOWN',
    'OWNED',
    'LICENSED',
    'PERMISSION_REQUIRED',
    'NOT_AUTHORISED',
    'REJECTED',
  ]),
  permissionReference: z.string().trim().max(255).optional().nullable(),
  permissionNotes: z.string().trim().max(2000).optional().nullable(),
  replacementRequired: z.boolean().default(true),
});

const reviewLegalSchema = z.object({
  legalClassificationStatus: z.enum([
    'UNKNOWN',
    'REQUIRES_LEGAL_REVIEW',
    'VERIFIED_LAWFUL',
    'CONTROLLED_SUBSTANCE',
    'PROHIBITED',
    'BLOCKED',
  ]),
  legalClassificationBasis: z.string().trim().max(500).default(''),
  legalReviewNotes: z.string().trim().min(10).max(3000),
});

const reconcileVariantSchema = z.object({
  sourceSku: z.string().trim().max(120).optional().nullable(),
  sourcePackSize: z.string().trim().max(120).optional().nullable(),
  proposedUkPriceMinorUnits: z.number().int().nonnegative().max(10_000_000).optional().nullable(),
  reconciliationStatus: z.enum([
    'UNRECONCILED',
    'MATCHED_EXISTING',
    'CREATE_NEW_VARIANT',
    'VARIANT_CONFLICT',
    'PACKAGING_DIFFERENCE',
    'EXCLUDED',
  ]),
  mappedVariantId: z.string().uuid().optional().nullable(),
});

const executeBatchSchema = z.object({
  explicitConfirmation: z.boolean(),
  itemIds: z.array(z.string().uuid()).max(500).optional(),
});

catalogueImportRouter.get(
  '/dashboard',
  requirePermission('products:read'),
  async (_req, res, next) => {
    try {
      const metrics = await getCatalogueImportDashboardMetrics();
      res.json({ metrics });
    } catch (err) {
      next(err);
    }
  }
);

catalogueImportRouter.get(
  '/batches',
  requirePermission('products:read'),
  async (req, res, next) => {
    try {
      const page = Number.parseInt(String(req.query.page ?? '1'), 10) || 1;
      const pageSize =
        Number.parseInt(String(req.query.pageSize ?? '20'), 10) || 20;
      const data = await listCatalogueImportBatches({ page, pageSize });
      res.json(data);
    } catch (err) {
      next(err);
    }
  }
);

catalogueImportRouter.get(
  '/batches/:id',
  requirePermission('products:read'),
  async (req, res, next) => {
    try {
      const check = uuidSchema.safeParse(req.params.id);
      if (!check.success) {
        res.status(400).json({ error: 'Invalid batch ID.' });
        return;
      }
      const detail = await getCatalogueImportBatchDetail(check.data);
      if (!detail) {
        res.status(404).json({ error: 'Import batch not found.' });
        return;
      }
      res.json(detail);
    } catch (err) {
      next(err);
    }
  }
);

catalogueImportRouter.get(
  '/batches/:id/preflight',
  requirePermission('products:read'),
  async (req, res, next) => {
    try {
      const check = uuidSchema.safeParse(req.params.id);
      if (!check.success) {
        res.status(400).json({ error: 'Invalid batch ID.' });
        return;
      }
      const preflight = await getBatchImportPreflightSummary(check.data);
      if (!preflight) {
        res.status(404).json({ error: 'Import batch not found.' });
        return;
      }
      res.json(preflight);
    } catch (err) {
      next(err);
    }
  }
);

catalogueImportRouter.get(
  '/batches/:id/report',
  requirePermission('products:read'),
  async (req, res, next) => {
    try {
      const check = uuidSchema.safeParse(req.params.id);
      if (!check.success) {
        res.status(400).json({ error: 'Invalid batch ID.' });
        return;
      }
      const generated = await generateBatchReconciliationReport(check.data);
      if (!generated) {
        res.status(404).json({ error: 'Import batch not found.' });
        return;
      }

      if (req.query.format === 'csv') {
        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader(
          'Content-Disposition',
          `attachment; filename="silly-farms-reconciliation-${check.data.slice(0, 8)}.csv"`
        );
        res.send(generated.csv);
        return;
      }

      res.json(generated.report);
    } catch (err) {
      next(err);
    }
  }
);

catalogueImportRouter.post(
  '/audit-source',
  requirePermission('products:write'),
  async (req: AuthenticatedAdminRequest, res, next) => {
    try {
      const parsed = sourceAuditSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid source audit parameters.' });
        return;
      }

      const audit = await runReferenceCatalogueAudit(parsed.data.sourceWebsite);
      const staged = await createStagedImportBatch({
        batchName: parsed.data.batchName,
        sourceWebsite: audit.sourceOrigin,
        sourceReference: `${audit.sourceOrigin}/products.json & sitemap.xml`,
        importMethod: 'SOURCE_AUDIT',
        idempotencyKey: parsed.data.idempotencyKey ?? null,
        records: audit.products,
        actorUserId: req.adminUser!.id,
        actorEmail: req.adminUser!.email,
        ipAddress: getClientIp(req),
      });

      res.status(staged.deduplicated ? 200 : 201).json({
        deduplicated: staged.deduplicated,
        batch: staged.batch,
        auditSummary: {
          sourceOrigin: audit.sourceOrigin,
          retrievedAt: audit.retrievedAt,
          robotsStatus: audit.robotsStatus,
          robotsDisallowsProductsJson: audit.robotsDisallowsProductsJson,
          sitemapProductUrlsCount: audit.sitemapProductUrlsCount,
          sitemapCollectionUrls: audit.sitemapCollectionUrls,
          discoveredCoaPdfCount: audit.discoveredCoaPdfCount,
          retrievedProductsCount: audit.retrievedProductsCount,
          notes: audit.notes,
        },
      });
    } catch (err) {
      next(err);
    }
  }
);

catalogueImportRouter.post(
  '/upload',
  requirePermission('products:write'),
  async (req: AuthenticatedAdminRequest, res, next) => {
    try {
      const parsed = uploadParseSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid CSV/JSON upload payload.' });
        return;
      }

      const result =
        parsed.data.format === 'CSV'
          ? parseCatalogueCsv(parsed.data.rawContent, {
              defaultCurrency: parsed.data.defaultCurrency,
            })
          : parseCatalogueJson(parsed.data.rawContent, {
              defaultCurrency: parsed.data.defaultCurrency,
            });

      if (result.records.length === 0) {
        res.status(422).json({
          error: 'No valid product records could be parsed from the uploaded file.',
          parseErrors: result.errors,
        });
        return;
      }

      const staged = await createStagedImportBatch({
        batchName: parsed.data.batchName,
        sourceWebsite: parsed.data.sourceWebsite,
        sourceReference: parsed.data.sourceReference,
        importMethod:
          parsed.data.format === 'CSV' ? 'CSV_UPLOAD' : 'JSON_UPLOAD',
        idempotencyKey: parsed.data.idempotencyKey ?? null,
        records: result.records,
        actorUserId: req.adminUser!.id,
        actorEmail: req.adminUser!.email,
        ipAddress: getClientIp(req),
      });

      res.status(staged.deduplicated ? 200 : 201).json({
        deduplicated: staged.deduplicated,
        batch: staged.batch,
        parseErrors: result.errors,
      });
    } catch (err) {
      next(err);
    }
  }
);

catalogueImportRouter.patch(
  '/batches/:id/mapping-config',
  requirePermission('products:write'),
  async (req: AuthenticatedAdminRequest, res, next) => {
    try {
      const check = uuidSchema.safeParse(req.params.id);
      if (!check.success) {
        res.status(400).json({ error: 'Invalid batch ID.' });
        return;
      }
      const parsed = batchMappingConfigSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid batch mapping configuration.' });
        return;
      }

      const batch = await updateBatchMappingConfiguration({
        batchId: check.data,
        mappingConfig: {
          sourceFieldToInternalField: parsed.data.sourceFieldToInternalField,
          defaultCategoryMap: parsed.data.defaultCategoryMap,
          preserveOriginalPayload: parsed.data.preserveOriginalPayload,
        },
        applyToStagedItems: parsed.data.applyToStagedItems,
        actorUserId: req.adminUser!.id,
        actorEmail: req.adminUser!.email,
        ipAddress: getClientIp(req),
      });
      res.json({ batch });
    } catch (err) {
      next(err);
    }
  }
);

catalogueImportRouter.get(
  '/items',
  requirePermission('products:read'),
  async (req, res, next) => {
    try {
      const batchId =
        typeof req.query.batchId === 'string' && uuidSchema.safeParse(req.query.batchId).success
          ? req.query.batchId
          : undefined;
      const sortRaw = String(req.query.sort ?? 'created-desc');
      const allowedSorts = new Set([
        'created-desc',
        'name-asc',
        'name-desc',
        'price-asc',
        'price-desc',
      ]);
      const data = await listCatalogueImportItems({
        batchId,
        query: typeof req.query.q === 'string' ? req.query.q : undefined,
        importStatus:
          typeof req.query.importStatus === 'string'
            ? req.query.importStatus
            : undefined,
        matchStatus:
          typeof req.query.matchStatus === 'string'
            ? req.query.matchStatus
            : undefined,
        legalClassificationStatus:
          typeof req.query.legalClassificationStatus === 'string'
            ? req.query.legalClassificationStatus
            : undefined,
        pricingApprovalStatus:
          typeof req.query.pricingApprovalStatus === 'string'
            ? req.query.pricingApprovalStatus
            : undefined,
        contentRightsStatus:
          typeof req.query.contentRightsStatus === 'string'
            ? req.query.contentRightsStatus
            : undefined,
        sort: allowedSorts.has(sortRaw)
          ? (sortRaw as
              | 'created-desc'
              | 'name-asc'
              | 'name-desc'
              | 'price-asc'
              | 'price-desc')
          : 'created-desc',
        page: Number.parseInt(String(req.query.page ?? '1'), 10) || 1,
        pageSize:
          Number.parseInt(String(req.query.pageSize ?? '15'), 10) || 15,
      });
      res.json(data);
    } catch (err) {
      next(err);
    }
  }
);

catalogueImportRouter.patch(
  '/items/:id/mapping',
  requirePermission('products:write'),
  async (req: AuthenticatedAdminRequest, res, next) => {
    try {
      const check = uuidSchema.safeParse(req.params.id);
      if (!check.success) {
        res.status(400).json({ error: 'Invalid import item ID.' });
        return;
      }
      const parsed = updateMappingSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid mapping field payload.' });
        return;
      }

      const item = await updateImportItemFieldMapping({
        itemId: check.data,
        mappedFields: parsed.data,
        actorUserId: req.adminUser!.id,
        actorEmail: req.adminUser!.email,
        ipAddress: getClientIp(req),
      });
      res.json({ item });
    } catch (err) {
      next(err);
    }
  }
);

catalogueImportRouter.patch(
  '/variants/:id',
  requirePermission('products:write'),
  async (req: AuthenticatedAdminRequest, res, next) => {
    try {
      const check = uuidSchema.safeParse(req.params.id);
      if (!check.success) {
        res.status(400).json({ error: 'Invalid import variant ID.' });
        return;
      }
      const parsed = reconcileVariantSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid variant reconciliation payload.' });
        return;
      }

      const variant = await reconcileImportVariantRecord({
        variantId: check.data,
        ...parsed.data,
        actorUserId: req.adminUser!.id,
        actorEmail: req.adminUser!.email,
        ipAddress: getClientIp(req),
      });
      res.json({ variant });
    } catch (err) {
      next(err);
    }
  }
);

catalogueImportRouter.post(
  '/items/:id/resolve-duplicate',
  requirePermission('products:write'),
  async (req: AuthenticatedAdminRequest, res, next) => {
    try {
      const check = uuidSchema.safeParse(req.params.id);
      if (!check.success) {
        res.status(400).json({ error: 'Invalid import item ID.' });
        return;
      }
      const parsed = resolveDuplicateSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid duplicate resolution payload.' });
        return;
      }

      const item = await resolveDuplicateImportItem({
        itemId: check.data,
        decision: parsed.data.decision,
        targetProductId: parsed.data.targetProductId ?? null,
        confirmOverwriteVerifiedFields: parsed.data.confirmOverwriteVerifiedFields,
        actorUserId: req.adminUser!.id,
        actorEmail: req.adminUser!.email,
        ipAddress: getClientIp(req),
      });
      res.json({ item });
    } catch (err) {
      next(err);
    }
  }
);

catalogueImportRouter.post(
  '/items/:id/price-review',
  requirePermission('products:write'),
  async (req: AuthenticatedAdminRequest, res, next) => {
    try {
      const check = uuidSchema.safeParse(req.params.id);
      if (!check.success) {
        res.status(400).json({ error: 'Invalid import item ID.' });
        return;
      }
      const parsed = reviewPricingSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid pricing review payload.' });
        return;
      }

      const item = await reviewImportItemPricing({
        itemId: check.data,
        proposedUkPriceMinorUnits: parsed.data.proposedUkPriceMinorUnits,
        pricingApprovalStatus: parsed.data.pricingApprovalStatus,
        reviewNotes: parsed.data.reviewNotes,
        actorUserId: req.adminUser!.id,
        actorEmail: req.adminUser!.email,
        ipAddress: getClientIp(req),
      });
      res.json({ item });
    } catch (err) {
      next(err);
    }
  }
);

catalogueImportRouter.post(
  '/rights/:id/review',
  requirePermission('products:write'),
  async (req: AuthenticatedAdminRequest, res, next) => {
    try {
      const check = uuidSchema.safeParse(req.params.id);
      if (!check.success) {
        res.status(400).json({ error: 'Invalid content rights ID.' });
        return;
      }
      const parsed = reviewRightsSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid content rights payload.' });
        return;
      }

      const rights = await reviewContentRightsDecision({
        rightsId: check.data,
        ownershipStatus: parsed.data.ownershipStatus,
        permissionReference: parsed.data.permissionReference ?? null,
        permissionNotes: parsed.data.permissionNotes ?? null,
        replacementRequired: parsed.data.replacementRequired,
        actorUserId: req.adminUser!.id,
        actorEmail: req.adminUser!.email,
        ipAddress: getClientIp(req),
      });
      res.json({ rights });
    } catch (err) {
      next(err);
    }
  }
);

// Legal classification requires strict compliance:review RBAC permission!
catalogueImportRouter.post(
  '/items/:id/legal-review',
  requirePermission('compliance:review'),
  async (req: AuthenticatedAdminRequest, res, next) => {
    try {
      const check = uuidSchema.safeParse(req.params.id);
      if (!check.success) {
        res.status(400).json({ error: 'Invalid import item ID.' });
        return;
      }
      const parsed = reviewLegalSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid UK legal classification payload.' });
        return;
      }

      const item = await reviewImportItemUkLegalClassification({
        itemId: check.data,
        legalClassificationStatus: parsed.data.legalClassificationStatus,
        legalClassificationBasis: parsed.data.legalClassificationBasis,
        legalReviewNotes: parsed.data.legalReviewNotes,
        actorUserId: req.adminUser!.id,
        actorEmail: req.adminUser!.email,
        ipAddress: getClientIp(req),
      });
      res.json({ item });
    } catch (err) {
      next(err);
    }
  }
);

catalogueImportRouter.post(
  '/batches/:id/execute',
  requirePermission('products:write'),
  async (req: AuthenticatedAdminRequest, res, next) => {
    try {
      const check = uuidSchema.safeParse(req.params.id);
      if (!check.success) {
        res.status(400).json({ error: 'Invalid batch ID.' });
        return;
      }
      const parsed = executeBatchSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid batch execution payload.' });
        return;
      }

      const outcome = await executeImportBatchIntoDraftQuarantine({
        batchId: check.data,
        explicitConfirmation: parsed.data.explicitConfirmation,
        itemIds: parsed.data.itemIds,
        actorUserId: req.adminUser!.id,
        actorEmail: req.adminUser!.email,
        ipAddress: getClientIp(req),
      });
      res.json(outcome);
    } catch (err) {
      next(err);
    }
  }
);

catalogueImportRouter.get(
  '/history',
  requirePermission('products:read'),
  async (req, res, next) => {
    try {
      const page = Number.parseInt(String(req.query.page ?? '1'), 10) || 1;
      const pageSize =
        Number.parseInt(String(req.query.pageSize ?? '25'), 10) || 25;
      const data = await listCatalogueImportAuditHistory(page, pageSize);
      res.json(data);
    } catch (err) {
      next(err);
    }
  }
);
