import crypto from 'crypto';
import { Router } from 'express';
import { z } from 'zod';
import { verifyPassword } from '../auth/password.ts';
import { ADMIN_ROLES, getPermissionsForRole } from '../auth/rbac.ts';
import {
  clearSessionCookie,
  hashToken,
  setSessionCookie,
} from '../auth/session.ts';
import { getServerEnv } from '../config/env.ts';
import {
  getMigrationStatus,
  verifyDatabaseConnectivity,
} from '../db/client.ts';
import {
  appendAuditLog,
  bootstrapFirstSuperAdmin,
  countAdminUsers,
  createAdminSession,
  createAdminUserAccount,
  findAdminUserByEmail,
  invalidateSession,
  listAdminUsers,
  listAuditLogs,
  requireDbSafeAudit,
  rotateSessionCsrfToken,
  updateAdminUserRole,
} from '../db/repositories/adminRepository.ts';
import {
  deleteAdminOrder,
  getPaymentSettings,
  listAdminOrders,
  resendCustomerOrderEmail,
  updateAdminOrderDetails,
  updateAdminOrderStatus,
  updatePaymentSettings,
} from '../db/repositories/orderRepository.ts';
import {
  isAdminOrderUpdatesEnabled,
  listOrderCommunications,
  previewOrderUpdate,
  sendConfirmedOrderUpdate,
  sendTestOrderUpdate,
} from '../services/orderUpdateService.ts';
import {
  getSocialProofEventCounters,
  getSocialProofFeed,
  loadSocialProofConfig,
} from '../services/socialProofService.ts';
import { listWholesaleInvoices } from '../services/wholesaleService.ts';
import {
  getComplianceDossier,
  getPrivateDocumentForDownload,
  listAdminDocuments,
  listComplianceQueue,
  submitComplianceDecision,
  updateDocumentVerificationStatus,
  uploadPrivateProductDocument,
} from '../db/repositories/complianceRepository.ts';
import { emailService } from '../services/email/emailService.ts';
import { buildAdminLoginSecurityEmail } from '../services/email/templates/index.ts';
import {
  bulkUpdateAdminProductVariants,
  bulkUpdateProductArchiveState,
  createAdminProduct,
  createAdminProductVariant,
  getAdminDashboardMetrics,
  getAdminProductDetail,
  getAdminProductPreviewDto,
  listAdminCollectionsDetailed,
  listAdminProducts,
  simplifiedPublishOrdinaryProduct,
  updateAdminCollection,
  updateAdminCollectionProductsOrder,
  updateAdminProduct,
  updateAdminProductVariant,
} from '../db/repositories/productRepository.ts';
import {
  listPublicCatalogueMediaAssets,
  uploadPublicCatalogueImage,
} from '../services/storage/publicMediaStorage.ts';
import {
  createSupplier,
  getSupplierDetail,
  listSuppliers,
  updateSupplier,
} from '../db/repositories/supplierRepository.ts';
import {
  checkLoginRateLimit,
  clearLoginFailures,
  getClientIp,
  recordLoginFailure,
  requireAdminSession,
  requireCsrf,
  requireDatabaseReady,
  requirePermission,
  type AuthenticatedAdminRequest,
} from '../middleware/adminAuth.ts';

export const adminRouter = Router();

const uuidParamSchema = z.string().uuid();

const loginSchema = z.object({
  email: z.string().email().max(255),
  password: z.string().min(1).max(200),
});

const bootstrapSchema = z.object({
  bootstrapSecret: z.string().min(12).max(200),
  fullName: z.string().trim().min(2).max(160),
  email: z.string().email().max(255),
  password: z.string().min(12).max(200),
});

const createSupplierSchema = z.object({
  legalName: z.string().trim().min(2).max(200),
  tradingName: z.string().trim().max(200).optional().nullable(),
  registrationNumber: z.string().trim().max(100).optional().nullable(),
  country: z.string().trim().min(2).max(100),
  address: z.string().trim().min(5).max(500),
  contactName: z.string().trim().min(2).max(160),
  contactEmail: z.string().email().max(255),
  internalNotes: z.string().trim().max(2000).optional().nullable(),
});

const updateSupplierSchema = createSupplierSchema.partial().extend({
  verificationStatus: z
    .enum(['UNVERIFIED', 'PENDING', 'VERIFIED', 'REJECTED', 'SUSPENDED'])
    .optional(),
});

const publicImageSchema = z.object({
  id: z.string().trim().min(1).max(80),
  url: z.string().trim().min(1).max(500),
  alt: z.string().trim().min(1).max(255),
  width: z.number().int().positive().optional(),
  height: z.number().int().positive().optional(),
  isPrimary: z.boolean().optional(),
});

const createProductSchema = z.object({
  supplierId: z.string().uuid().optional().nullable(),
  name: z.string().trim().min(2).max(200),
  slug: z
    .string()
    .trim()
    .min(2)
    .max(160)
    .regex(/^[a-z0-9-]+$/),
  sku: z.string().trim().min(2).max(80),
  publicSummary: z.string().trim().max(320).optional().nullable(),
  publicDescription: z.string().trim().max(5000).optional().nullable(),
  publicImagesJson: z.array(publicImageSchema).max(12).optional(),
  collectionIds: z.array(z.string().uuid()).max(20).optional(),
  internalDescription: z.string().trim().min(5).max(3000),
  category: z.string().trim().min(2).max(120),
  productType: z.string().trim().min(2).max(120),
  countryOfOrigin: z.string().trim().max(100).optional().nullable(),
  containsControlledSubstance: z.boolean().optional(),
  initialVariant: z.object({
    variantName: z.string().trim().min(1).max(160),
    sku: z.string().trim().min(2).max(80),
    size: z.string().trim().max(80).optional().nullable(),
    packaging: z.string().trim().max(120).optional().nullable(),
    priceMinorUnits: z.number().int().min(0).max(100_000_00),
    inventoryQuantity: z.number().int().min(0).max(1_000_000).optional(),
    availabilityStatus: z
      .enum([
        'IN_STOCK',
        'LOW_STOCK',
        'OUT_OF_STOCK',
        'PRE_ORDER',
        'PREVIEW_UNAVAILABLE',
      ])
      .optional(),
  }),
  ingredients: z
    .array(
      z.object({
        ingredientName: z.string().trim().min(1).max(160),
        ingredientDescription: z.string().trim().max(500).optional().nullable(),
        quantity: z.string().trim().max(64).optional().nullable(),
        unit: z.string().trim().max(40).optional().nullable(),
        ingredientSource: z.string().trim().max(160).optional().nullable(),
      })
    )
    .max(50)
    .optional(),
  allergens: z
    .array(
      z.object({
        allergenName: z.string().trim().min(1).max(120),
        allergenStatus: z.enum([
          'CONTAINS',
          'MAY_CONTAIN',
          'FREE_FROM',
          'PENDING_ASSESSMENT',
        ]),
        disclosureNotes: z.string().trim().max(500).optional().nullable(),
      })
    )
    .max(30)
    .optional(),
});

const updateProductSchema = z.object({
  supplierId: z.string().uuid().optional().nullable(),
  name: z.string().trim().min(2).max(200).optional(),
  sku: z.string().trim().max(80).optional().nullable(),
  publicSummary: z.string().trim().max(320).optional().nullable(),
  publicDescription: z.string().trim().max(5000).optional().nullable(),
  publicImagesJson: z.array(publicImageSchema).max(12).optional(),
  collectionIds: z.array(z.string().uuid()).max(20).optional(),
  publicationStatus: z
    .enum(['DRAFT', 'PREVIEW_ONLY', 'PUBLISHED', 'ARCHIVED'])
    .optional(),
  archiveAction: z.enum(['ARCHIVE', 'RESTORE']).optional(),
  internalDescription: z.string().trim().min(5).max(3000).optional(),
  category: z.string().trim().min(2).max(120).optional(),
  productType: z.string().trim().min(2).max(120).optional(),
  countryOfOrigin: z.string().trim().max(100).optional().nullable(),
  containsControlledSubstance: z.boolean().optional(),
});

const bulkArchiveSchema = z.object({
  productIds: z.array(z.string().uuid()).min(1).max(100),
  action: z.enum(['ARCHIVE', 'RESTORE']),
});

const simplifiedPublishSchema = z.object({
  publish: z.boolean().default(true),
  explicitConfirmation: z.boolean().optional(),
});

const createVariantSchema = z.object({
  variantName: z.string().trim().min(1).max(160),
  sku: z.string().trim().max(80).optional().nullable(),
  size: z.string().trim().max(80).optional().nullable(),
  packaging: z.string().trim().max(120).optional().nullable(),
  priceMinorUnits: z.number().int().min(0).max(100_000_00),
  inventoryQuantity: z.number().int().min(0).max(1_000_000).default(0),
  availabilityStatus: z
    .enum([
      'IN_STOCK',
      'LOW_STOCK',
      'OUT_OF_STOCK',
      'PRE_ORDER',
      'PREVIEW_UNAVAILABLE',
    ])
    .default('PREVIEW_UNAVAILABLE'),
  variantStatus: z.enum(['ACTIVE', 'ARCHIVED']).default('ACTIVE'),
});

const updateVariantSchema = createVariantSchema.partial();

const bulkUpdateVariantsSchema = z.object({
  variants: z
    .array(
      updateVariantSchema.extend({
        variantId: z.string().uuid(),
      })
    )
    .min(1)
    .max(100),
});

const updateCollectionSchema = z.object({
  title: z.string().trim().min(2).max(160).optional(),
  subtitle: z.string().trim().max(160).optional().nullable(),
  description: z.string().trim().min(5).max(3000).optional(),
  imageUrl: z.string().trim().max(500).optional().nullable(),
  imageAlt: z.string().trim().max(255).optional().nullable(),
});

const reorderCollectionProductsSchema = z.object({
  orderedProductIds: z.array(z.string().uuid()).max(200),
});

const uploadPublicImageSchema = z.object({
  originalFilename: z.string().trim().min(1).max(255),
  mimeType: z.enum(['image/png', 'image/jpeg', 'image/webp']),
  base64Content: z.string().min(8).max(7_500_000),
  altText: z.string().trim().max(255).optional().nullable(),
});

const complianceDecisionSchema = z.object({
  requestedStatus: z.enum([
    'PENDING',
    'IN_PROGRESS',
    'NEEDS_INFORMATION',
    'APPROVED',
    'REJECTED',
    'BLOCKED',
  ]),
  ingredientsVerified: z.boolean(),
  supplierVerified: z.boolean(),
  documentationVerified: z.boolean(),
  allergenInformationVerified: z.boolean(),
  legalClassificationVerified: z.boolean(),
  regulatoryBasisReference: z.string().trim().max(500).default(''),
  reviewNotes: z.string().trim().min(10).max(3000),
  explicitConfirmation: z.boolean().default(false),
});

const uploadDocumentSchema = z.object({
  productId: z.string().uuid().optional().nullable(),
  supplierId: z.string().uuid().optional().nullable(),
  documentType: z.enum([
    'CERTIFICATE_OF_ANALYSIS',
    'INGREDIENT_SPECIFICATION',
    'ALLERGEN_DECLARATION',
    'NUTRITION_REPORT',
    'SUPPLIER_VERIFICATION',
    'REGULATORY_DOCUMENT',
    'OTHER',
  ]),
  documentReference: z.string().trim().min(2).max(160),
  issuingOrganisation: z.string().trim().min(2).max(200),
  issueDate: z.string().datetime().optional().nullable(),
  expiryDate: z.string().datetime().optional().nullable(),
  originalFilename: z.string().trim().min(1).max(255),
  mimeType: z.enum(['application/pdf', 'image/png', 'image/jpeg']),
  base64Content: z.string().min(8).max(15_000_000),
});

const updateDocumentStatusSchema = z.object({
  documentStatus: z.enum([
    'PENDING_VERIFICATION',
    'VERIFIED',
    'REJECTED',
    'EXPIRED',
  ]),
});

const createAdminUserSchema = z.object({
  fullName: z.string().trim().min(2).max(160),
  email: z.string().email().max(255),
  password: z.string().min(12).max(200),
  role: z.enum(ADMIN_ROLES),
});

const updateAdminRoleSchema = z.object({
  role: z.enum(ADMIN_ROLES),
  accountStatus: z.enum(['ACTIVE', 'SUSPENDED']).optional(),
});

// Public admin infrastructure status check (reveals zero secrets)
adminRouter.get('/status', async (_req, res) => {
  const env = getServerEnv();
  const dbCheck = await verifyDatabaseConnectivity();

  let bootstrapRequired = false;
  if (dbCheck.connected) {
    try {
      const userCount = await countAdminUsers();
      bootstrapRequired = userCount === 0;
    } catch {
      bootstrapRequired = false;
    }
  }

  res.json({
    databaseConfigured: dbCheck.configured,
    databaseConnected: dbCheck.connected,
    previewMode: env.previewMode,
    bootstrapRequired,
    bootstrapSecretConfigured: env.adminBootstrapSecret !== null,
  });
});

// Controlled one-time SUPER_ADMIN bootstrap (requires DB + server ADMIN_BOOTSTRAP_SECRET + 0 existing users)
adminRouter.post('/auth/bootstrap', requireDatabaseReady, async (req, res, next) => {
  try {
    const env = getServerEnv();
    if (!env.adminBootstrapSecret) {
      res.status(403).json({
        error:
          'Interactive bootstrap is disabled until ADMIN_BOOTSTRAP_SECRET is configured on the server.',
        code: 'BOOTSTRAP_DISABLED',
      });
      return;
    }

    const parsed = bootstrapSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid bootstrap payload.' });
      return;
    }

    const providedHash = Buffer.from(hashToken(parsed.data.bootstrapSecret), 'hex');
    const expectedHash = Buffer.from(hashToken(env.adminBootstrapSecret), 'hex');
    if (
      providedHash.length !== expectedHash.length ||
      !crypto.timingSafeEqual(providedHash, expectedHash)
    ) {
      res.status(403).json({ error: 'Invalid bootstrap secret.' });
      return;
    }

    const user = await bootstrapFirstSuperAdmin({
      fullName: parsed.data.fullName,
      email: parsed.data.email,
      password: parsed.data.password,
      ipAddress: getClientIp(req),
    });

    res.status(201).json({ user });
  } catch (err) {
    next(err);
  }
});

// Admin Login
adminRouter.post('/auth/login', requireDatabaseReady, async (req, res, next) => {
  try {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Valid email and password are required.' });
      return;
    }

    const ip = getClientIp(req);
    const normalizedEmail = parsed.data.email.trim().toLowerCase();
    const rateKey = `${ip}:${normalizedEmail}`;

    const rateStatus = await checkLoginRateLimit(rateKey);
    if (!rateStatus.allowed) {
      res.setHeader('Retry-After', String(rateStatus.retryAfterSeconds ?? 900));
      res.status(429).json({
        error: 'Too many failed login attempts. Please try again later.',
        code: 'RATE_LIMITED',
      });
      return;
    }

    const userRow = await findAdminUserByEmail(normalizedEmail);
    if (
      !userRow ||
      userRow.accountStatus !== 'ACTIVE' ||
      !verifyPassword(parsed.data.password, userRow.passwordHash)
    ) {
      await recordLoginFailure(rateKey);
      await requireDbSafeAudit({
        actorUserId: userRow?.id ?? null,
        actorEmail: normalizedEmail,
        action: 'ADMIN_LOGIN_FAILED',
        targetType: 'admin_session',
        details: { reason: userRow ? 'INVALID_CREDENTIALS_OR_STATUS' : 'UNKNOWN_EMAIL' },
        ipAddress: ip,
      });

      res.status(401).json({
        error: 'Invalid email address or password.',
        code: 'INVALID_CREDENTIALS',
      });
      return;
    }

    await clearLoginFailures(rateKey);

    const session = await createAdminSession({
      adminUserId: userRow.id,
      email: userRow.email,
      ipAddress: ip,
    });

    const securityEmail = buildAdminLoginSecurityEmail({
      adminName: userRow.fullName,
      adminEmail: userRow.email,
      occurredAtIso: new Date().toISOString(),
      contextNote: 'Administration Centre login',
    });
    void emailService
      .sendTransactionalEmail({
        to: userRow.email,
        templateName: 'admin_login_security',
        idempotencyKey: `admin-login:${hashToken(session.rawSessionToken).slice(0, 24)}`,
        subject: securityEmail.subject,
        html: securityEmail.html,
        text: securityEmail.text,
      })
      .catch(() => undefined);

    setSessionCookie(req, res, session.rawSessionToken);

    res.json({
      user: {
        id: userRow.id,
        fullName: userRow.fullName,
        email: userRow.email,
        role: userRow.role,
        permissions: getPermissionsForRole(userRow.role),
      },
      csrfToken: session.rawCsrfToken,
      expiresAt: session.expiresAt.toISOString(),
    });
  } catch (err) {
    next(err);
  }
});

// Admin Session Introspection + CSRF token refresh
adminRouter.get(
  '/auth/me',
  requireDatabaseReady,
  requireAdminSession,
  async (req: AuthenticatedAdminRequest, res, next) => {
    try {
      const user = req.adminUser!;
      const csrfToken = await rotateSessionCsrfToken(req.adminSession!.id);
      res.json({
        user: {
          ...user,
          permissions: getPermissionsForRole(user.role),
        },
        csrfToken,
      });
    } catch (err) {
      next(err);
    }
  }
);

// Protected logout
adminRouter.post(
  '/auth/logout',
  requireDatabaseReady,
  requireAdminSession,
  requireCsrf,
  async (req: AuthenticatedAdminRequest, res, next) => {
    try {
      await invalidateSession({
        sessionId: req.adminSession!.id,
        adminUserId: req.adminUser!.id,
        email: req.adminUser!.email,
        ipAddress: getClientIp(req),
      });
      clearSessionCookie(req, res);
      res.json({ loggedOut: true });
    } catch (err) {
      next(err);
    }
  }
);

// Protect all downstream /api/admin/* endpoints
adminRouter.use(requireDatabaseReady, requireAdminSession, requireCsrf);

// Dashboard Metrics
adminRouter.get(
  '/dashboard',
  requirePermission('dashboard:read'),
  async (_req, res, next) => {
    try {
      const metrics = await getAdminDashboardMetrics();
      res.json({ metrics });
    } catch (err) {
      next(err);
    }
  }
);

// Collections reference & management
adminRouter.get(
  '/collections',
  requirePermission('products:read'),
  async (_req, res, next) => {
    try {
      const items = await listAdminCollectionsDetailed();
      res.json({ items });
    } catch (err) {
      next(err);
    }
  }
);

adminRouter.patch(
  '/collections/:id',
  requirePermission('products:write'),
  async (req: AuthenticatedAdminRequest, res, next) => {
    try {
      const idCheck = uuidParamSchema.safeParse(req.params.id);
      if (!idCheck.success) {
        res.status(400).json({ error: 'Invalid collection ID format.' });
        return;
      }

      const parsed = updateCollectionSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: 'Invalid collection update payload.',
          issues: parsed.error.issues.map((i) => i.message),
        });
        return;
      }

      const collection = await updateAdminCollection({
        collectionId: idCheck.data,
        ...parsed.data,
        actorUserId: req.adminUser!.id,
        actorEmail: req.adminUser!.email,
        ipAddress: getClientIp(req),
      });
      res.json({ collection });
    } catch (err) {
      next(err);
    }
  }
);

adminRouter.put(
  '/collections/:id/products',
  requirePermission('products:write'),
  async (req: AuthenticatedAdminRequest, res, next) => {
    try {
      const idCheck = uuidParamSchema.safeParse(req.params.id);
      if (!idCheck.success) {
        res.status(400).json({ error: 'Invalid collection ID format.' });
        return;
      }

      const parsed = reorderCollectionProductsSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid collection product order payload.' });
        return;
      }

      const result = await updateAdminCollectionProductsOrder({
        collectionId: idCheck.data,
        orderedProductIds: parsed.data.orderedProductIds,
        actorUserId: req.adminUser!.id,
        actorEmail: req.adminUser!.email,
        ipAddress: getClientIp(req),
      });
      res.json(result);
    } catch (err) {
      next(err);
    }
  }
);

// Public Product & Collection Media Management
adminRouter.get(
  '/media/images',
  requirePermission('products:read'),
  async (_req, res, next) => {
    try {
      const result = await listPublicCatalogueMediaAssets();
      res.json(result);
    } catch (err) {
      next(err);
    }
  }
);

adminRouter.post(
  '/media/images',
  requirePermission('products:write'),
  async (req: AuthenticatedAdminRequest, res, next) => {
    try {
      const parsed = uploadPublicImageSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: 'Invalid image upload payload.',
          issues: parsed.error.issues.map((i) => i.message),
        });
        return;
      }

      const asset = await uploadPublicCatalogueImage({
        ...parsed.data,
        actorUserId: req.adminUser!.id,
        actorEmail: req.adminUser!.email,
        ipAddress: getClientIp(req),
      });
      res.status(201).json({ asset });
    } catch (err) {
      next(err);
    }
  }
);

// Products
adminRouter.get(
  '/products',
  requirePermission('products:read'),
  async (req, res, next) => {
    try {
      const query = typeof req.query.q === 'string' ? req.query.q : undefined;
      const category =
        typeof req.query.category === 'string' ? req.query.category : undefined;
      const productStatus =
        typeof req.query.productStatus === 'string'
          ? req.query.productStatus
          : undefined;
      const publicationStatus =
        typeof req.query.publicationStatus === 'string'
          ? req.query.publicationStatus
          : undefined;
      const complianceStatus =
        typeof req.query.complianceStatus === 'string'
          ? req.query.complianceStatus
          : undefined;
      const sort = typeof req.query.sort === 'string' ? req.query.sort : undefined;
      const page = Number.parseInt(String(req.query.page ?? '1'), 10) || 1;
      const pageSize =
        Number.parseInt(String(req.query.pageSize ?? '30'), 10) || 30;

      const result = await listAdminProducts({
        query,
        category,
        productStatus,
        publicationStatus,
        complianceStatus,
        sort,
        page,
        pageSize,
      });
      res.json(result);
    } catch (err) {
      next(err);
    }
  }
);

adminRouter.post(
  '/products',
  requirePermission('products:write'),
  async (req: AuthenticatedAdminRequest, res, next) => {
    try {
      const parsed = createProductSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: 'Invalid product payload.',
          issues: parsed.error.issues.map((i) => i.message),
        });
        return;
      }

      const product = await createAdminProduct({
        ...parsed.data,
        actorUserId: req.adminUser!.id,
        actorEmail: req.adminUser!.email,
        ipAddress: getClientIp(req),
      });
      res.status(201).json({ product });
    } catch (err) {
      next(err);
    }
  }
);

adminRouter.post(
  '/products/bulk-archive',
  requirePermission('products:write'),
  async (req: AuthenticatedAdminRequest, res, next) => {
    try {
      const parsed = bulkArchiveSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid bulk archive payload.' });
        return;
      }

      const result = await bulkUpdateProductArchiveState({
        ...parsed.data,
        actorUserId: req.adminUser!.id,
        actorEmail: req.adminUser!.email,
        ipAddress: getClientIp(req),
      });
      res.json(result);
    } catch (err) {
      next(err);
    }
  }
);

adminRouter.get(
  '/products/:id',
  requirePermission('products:read'),
  async (req, res, next) => {
    try {
      const idCheck = uuidParamSchema.safeParse(req.params.id);
      if (!idCheck.success) {
        res.status(400).json({ error: 'Invalid product ID format.' });
        return;
      }

      const detail = await getAdminProductDetail(idCheck.data);
      if (!detail) {
        res.status(404).json({ error: 'Product not found.' });
        return;
      }
      res.json(detail);
    } catch (err) {
      next(err);
    }
  }
);

adminRouter.get(
  '/products/:id/preview',
  requirePermission('products:read'),
  async (req, res, next) => {
    try {
      const idCheck = uuidParamSchema.safeParse(req.params.id);
      if (!idCheck.success) {
        res.status(400).json({ error: 'Invalid product ID format.' });
        return;
      }

      const preview = await getAdminProductPreviewDto(idCheck.data);
      if (!preview) {
        res.status(404).json({ error: 'Product not found.' });
        return;
      }
      res.json(preview);
    } catch (err) {
      next(err);
    }
  }
);

adminRouter.patch(
  '/products/:id',
  requirePermission('products:write'),
  async (req: AuthenticatedAdminRequest, res, next) => {
    try {
      const idCheck = uuidParamSchema.safeParse(req.params.id);
      if (!idCheck.success) {
        res.status(400).json({ error: 'Invalid product ID format.' });
        return;
      }

      const parsed = updateProductSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid product update payload.' });
        return;
      }

      const product = await updateAdminProduct({
        productId: idCheck.data,
        ...parsed.data,
        actorUserId: req.adminUser!.id,
        actorEmail: req.adminUser!.email,
        ipAddress: getClientIp(req),
      });
      res.json({ product });
    } catch (err) {
      next(err);
    }
  }
);

adminRouter.post(
  '/products/:id/simplified-publish',
  requirePermission('products:write'),
  async (req: AuthenticatedAdminRequest, res, next) => {
    try {
      const idCheck = uuidParamSchema.safeParse(req.params.id);
      if (!idCheck.success) {
        res.status(400).json({ error: 'Invalid product ID format.' });
        return;
      }

      const parsed = simplifiedPublishSchema.safeParse(req.body ?? {});
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid simplified publish payload.' });
        return;
      }

      const product = await simplifiedPublishOrdinaryProduct({
        productId: idCheck.data,
        publish: parsed.data.publish,
        explicitConfirmation: parsed.data.explicitConfirmation,
        actorUserId: req.adminUser!.id,
        actorEmail: req.adminUser!.email,
        ipAddress: getClientIp(req),
      });
      res.json({ product });
    } catch (err) {
      next(err);
    }
  }
);

adminRouter.post(
  '/products/:id/variants',
  requirePermission('products:write'),
  async (req: AuthenticatedAdminRequest, res, next) => {
    try {
      const idCheck = uuidParamSchema.safeParse(req.params.id);
      if (!idCheck.success) {
        res.status(400).json({ error: 'Invalid product ID format.' });
        return;
      }

      const parsed = createVariantSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: 'Invalid variant payload.',
          issues: parsed.error.issues.map((i) => i.message),
        });
        return;
      }

      const variant = await createAdminProductVariant({
        productId: idCheck.data,
        ...parsed.data,
        actorUserId: req.adminUser!.id,
        actorEmail: req.adminUser!.email,
        ipAddress: getClientIp(req),
      });
      res.status(201).json({ variant });
    } catch (err) {
      next(err);
    }
  }
);

adminRouter.patch(
  '/products/:id/variants/bulk',
  requirePermission('products:write'),
  async (req: AuthenticatedAdminRequest, res, next) => {
    try {
      const idCheck = uuidParamSchema.safeParse(req.params.id);
      if (!idCheck.success) {
        res.status(400).json({ error: 'Invalid product ID format.' });
        return;
      }

      const parsed = bulkUpdateVariantsSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: 'Invalid bulk variant update payload.',
          issues: parsed.error.issues.map((i) => i.message),
        });
        return;
      }

      const variants = await bulkUpdateAdminProductVariants({
        productId: idCheck.data,
        variants: parsed.data.variants,
        actorUserId: req.adminUser!.id,
        actorEmail: req.adminUser!.email,
        ipAddress: getClientIp(req),
      });
      res.json({ variants });
    } catch (err) {
      next(err);
    }
  }
);

adminRouter.patch(
  '/variants/:variantId',
  requirePermission('products:write'),
  async (req: AuthenticatedAdminRequest, res, next) => {
    try {
      const idCheck = uuidParamSchema.safeParse(req.params.variantId);
      if (!idCheck.success) {
        res.status(400).json({ error: 'Invalid variant ID format.' });
        return;
      }

      const parsed = updateVariantSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: 'Invalid variant update payload.',
          issues: parsed.error.issues.map((i) => i.message),
        });
        return;
      }

      const variant = await updateAdminProductVariant({
        variantId: idCheck.data,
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

// Suppliers
adminRouter.get(
  '/suppliers',
  requirePermission('suppliers:read'),
  async (_req, res, next) => {
    try {
      const items = await listSuppliers();
      res.json({ items });
    } catch (err) {
      next(err);
    }
  }
);

adminRouter.get(
  '/suppliers/:id',
  requirePermission('suppliers:read'),
  async (req, res, next) => {
    try {
      const idCheck = uuidParamSchema.safeParse(req.params.id);
      if (!idCheck.success) {
        res.status(400).json({ error: 'Invalid supplier ID format.' });
        return;
      }
      const detail = await getSupplierDetail(idCheck.data);
      if (!detail) {
        res.status(404).json({ error: 'Supplier not found.' });
        return;
      }
      res.json(detail);
    } catch (err) {
      next(err);
    }
  }
);

adminRouter.post(
  '/suppliers',
  requirePermission('suppliers:write'),
  async (req: AuthenticatedAdminRequest, res, next) => {
    try {
      const parsed = createSupplierSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid supplier payload.' });
        return;
      }

      const supplier = await createSupplier({
        ...parsed.data,
        actorUserId: req.adminUser!.id,
        actorEmail: req.adminUser!.email,
        ipAddress: getClientIp(req),
      });
      res.status(201).json({ supplier });
    } catch (err) {
      next(err);
    }
  }
);

adminRouter.patch(
  '/suppliers/:id',
  requirePermission('suppliers:write'),
  async (req: AuthenticatedAdminRequest, res, next) => {
    try {
      const idCheck = uuidParamSchema.safeParse(req.params.id);
      if (!idCheck.success) {
        res.status(400).json({ error: 'Invalid supplier ID format.' });
        return;
      }
      const parsed = updateSupplierSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid supplier update payload.' });
        return;
      }

      const supplier = await updateSupplier({
        supplierId: idCheck.data,
        ...parsed.data,
        actorUserId: req.adminUser!.id,
        actorEmail: req.adminUser!.email,
        ipAddress: getClientIp(req),
      });
      res.json({ supplier });
    } catch (err) {
      next(err);
    }
  }
);

// Compliance Review Queue & Decisions
adminRouter.get(
  '/compliance',
  requirePermission('compliance:read'),
  async (_req, res, next) => {
    try {
      const items = await listComplianceQueue();
      res.json({ items });
    } catch (err) {
      next(err);
    }
  }
);

adminRouter.get(
  '/compliance/:id',
  requirePermission('compliance:read'),
  async (req, res, next) => {
    try {
      const idCheck = uuidParamSchema.safeParse(req.params.id);
      if (!idCheck.success) {
        res.status(400).json({ error: 'Invalid product ID format.' });
        return;
      }
      const dossier = await getComplianceDossier(idCheck.data);
      if (!dossier) {
        res.status(404).json({ error: 'Compliance dossier not found.' });
        return;
      }
      res.json(dossier);
    } catch (err) {
      next(err);
    }
  }
);

adminRouter.post(
  '/compliance/:id/decision',
  requirePermission('compliance:review'),
  async (req: AuthenticatedAdminRequest, res, next) => {
    try {
      const idCheck = uuidParamSchema.safeParse(req.params.id);
      if (!idCheck.success) {
        res.status(400).json({ error: 'Invalid product ID format.' });
        return;
      }

      const parsed = complianceDecisionSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: 'Invalid compliance decision payload.',
          issues: parsed.error.issues.map((i) => i.message),
        });
        return;
      }

      const result = await submitComplianceDecision({
        productId: idCheck.data,
        reviewerId: req.adminUser!.id,
        reviewerEmail: req.adminUser!.email,
        ...parsed.data,
        ipAddress: getClientIp(req),
      });
      res.json(result);
    } catch (err) {
      next(err);
    }
  }
);

// Private Document Management
adminRouter.get(
  '/documents',
  requirePermission('documents:read'),
  async (_req, res, next) => {
    try {
      const items = await listAdminDocuments();
      res.json({ items });
    } catch (err) {
      next(err);
    }
  }
);

adminRouter.post(
  '/documents',
  requirePermission('documents:write'),
  async (req: AuthenticatedAdminRequest, res, next) => {
    try {
      const parsed = uploadDocumentSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: 'Invalid document upload payload.',
          issues: parsed.error.issues.map((i) => i.message),
        });
        return;
      }

      const document = await uploadPrivateProductDocument({
        ...parsed.data,
        actorUserId: req.adminUser!.id,
        actorEmail: req.adminUser!.email,
        ipAddress: getClientIp(req),
      });
      res.status(201).json({ document });
    } catch (err) {
      next(err);
    }
  }
);

adminRouter.get(
  '/documents/:id/download',
  requirePermission('documents:read'),
  async (req: AuthenticatedAdminRequest, res, next) => {
    try {
      const idCheck = uuidParamSchema.safeParse(req.params.id);
      if (!idCheck.success) {
        res.status(400).json({ error: 'Invalid document ID format.' });
        return;
      }

      const artifact = await getPrivateDocumentForDownload({
        documentId: idCheck.data,
        actorUserId: req.adminUser!.id,
        actorEmail: req.adminUser!.email,
        ipAddress: getClientIp(req),
      });

      const safeDownloadName = artifact.originalFilename.replace(/[^a-zA-Z0-9._-]/g, '_');
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Content-Type', artifact.mimeType);
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="${safeDownloadName}"`
      );
      res.setHeader('Content-Length', String(artifact.byteSize));
      res.status(200).send(artifact.buffer);
    } catch (err) {
      next(err);
    }
  }
);

adminRouter.patch(
  '/documents/:id',
  requirePermission('compliance:review'),
  async (req: AuthenticatedAdminRequest, res, next) => {
    try {
      const idCheck = uuidParamSchema.safeParse(req.params.id);
      if (!idCheck.success) {
        res.status(400).json({ error: 'Invalid document ID format.' });
        return;
      }
      const parsed = updateDocumentStatusSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid document status.' });
        return;
      }

      const document = await updateDocumentVerificationStatus({
        documentId: idCheck.data,
        documentStatus: parsed.data.documentStatus,
        actorUserId: req.adminUser!.id,
        actorEmail: req.adminUser!.email,
        ipAddress: getClientIp(req),
      });
      res.json({ document });
    } catch (err) {
      next(err);
    }
  }
);

// Audit Logs (read-only)
adminRouter.get(
  '/audit-logs',
  requirePermission('audit:read'),
  async (req, res, next) => {
    try {
      const page = Number.parseInt(String(req.query.page ?? '1'), 10) || 1;
      const pageSize =
        Number.parseInt(String(req.query.pageSize ?? '25'), 10) || 25;
      const action =
        typeof req.query.action === 'string' && req.query.action.trim()
          ? req.query.action.trim()
          : undefined;
      const result = await listAuditLogs({ page, pageSize, action });
      res.json(result);
    } catch (err) {
      next(err);
    }
  }
);

// Admin User & Role Management (SUPER_ADMIN only)
adminRouter.get(
  '/users',
  requirePermission('users:manage'),
  async (_req, res, next) => {
    try {
      const items = await listAdminUsers();
      res.json({ items });
    } catch (err) {
      next(err);
    }
  }
);

adminRouter.post(
  '/users',
  requirePermission('users:manage'),
  async (req: AuthenticatedAdminRequest, res, next) => {
    try {
      const parsed = createAdminUserSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid administrator account payload.' });
        return;
      }

      const user = await createAdminUserAccount({
        ...parsed.data,
        actorUserId: req.adminUser!.id,
        actorEmail: req.adminUser!.email,
        ipAddress: getClientIp(req),
      });
      res.status(201).json({ user });
    } catch (err) {
      next(err);
    }
  }
);

adminRouter.patch(
  '/users/:id',
  requirePermission('users:manage'),
  async (req: AuthenticatedAdminRequest, res, next) => {
    try {
      const idCheck = uuidParamSchema.safeParse(req.params.id);
      if (!idCheck.success) {
        res.status(400).json({ error: 'Invalid administrator ID format.' });
        return;
      }
      const parsed = updateAdminRoleSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid role update payload.' });
        return;
      }

      const user = await updateAdminUserRole({
        targetUserId: idCheck.data,
        newRole: parsed.data.role,
        accountStatus: parsed.data.accountStatus,
        actorUserId: req.adminUser!.id,
        actorEmail: req.adminUser!.email,
        ipAddress: getClientIp(req),
      });
      res.json({ user });
    } catch (err) {
      next(err);
    }
  }
);

// Safe read-only server configuration overview
adminRouter.get(
  '/settings',
  requirePermission('settings:read'),
  async (_req, res) => {
    const env = getServerEnv();
    const [dbStatus, migrationStatus] = await Promise.all([
      verifyDatabaseConnectivity(),
      getMigrationStatus(),
    ]);

    res.json({
      storeName: env.storeName,
      storeDomain: env.storeDomain,
      businessEmail: env.businessEmail,
      previewMode: env.previewMode,
      liveCheckoutEnabled: env.liveCheckoutEnabled,
      databaseConfigured: dbStatus.configured,
      databaseConnected: dbStatus.connected,
      databaseSsl: env.databaseSsl,
      databasePoolSize: env.databasePoolSize,
      appliedMigrations: migrationStatus.appliedCount,
      catalogueProvider: env.catalogueProvider,
      emailNotificationsEnabled: env.emailNotificationsEnabled,
      resendConfigured: env.resendApiKey !== null,
      resendWebhookConfigured: env.resendWebhookSecret !== null,
      blobStorageConfigured: env.blobReadWriteToken !== null,
      vercelRuntime: env.isVercel,
    });
  }
);

// Manual Orders Management
adminRouter.get(
  '/orders',
  requirePermission('products:read'),
  async (_req, res, next) => {
    try {
      const items = await listAdminOrders(150);
      res.json({ items });
    } catch (err) {
      next(err);
    }
  }
);

const updateOrderStatusSchema = z.object({
  status: z.enum([
    'AWAITING_PAYMENT',
    'PAYMENT_SUBMITTED',
    'PAID',
    'PROCESSING',
    'DISPATCHED',
    'DELIVERED',
    'CANCELLED',
    'REFUNDED',
  ]),
  reason: z.string().trim().max(300).optional(),
  trackingNumber: z.string().trim().max(120).optional(),
});

adminRouter.patch(
  '/orders/:id/status',
  requirePermission('products:write'),
  async (req: AuthenticatedAdminRequest, res, next) => {
    try {
      const idCheck = uuidParamSchema.safeParse(req.params.id);
      if (!idCheck.success) {
        res.status(400).json({ error: 'Invalid order ID format.' });
        return;
      }
      const parsed = updateOrderStatusSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid order status payload.' });
        return;
      }

      const order = await updateAdminOrderStatus({
        orderId: idCheck.data,
        status: parsed.data.status,
        actorUserId: req.adminUser!.id,
        actorEmail: req.adminUser!.email,
        ipAddress: getClientIp(req),
        reason: parsed.data.reason,
        trackingNumber: parsed.data.trackingNumber,
      });
      if (!order) {
        res.status(404).json({ error: 'Order not found.' });
        return;
      }
      res.json({ order });
    } catch (err) {
      next(err);
    }
  }
);

adminRouter.post(
  '/orders/:id/resend-email',
  requirePermission('products:write'),
  async (req: AuthenticatedAdminRequest, res, next) => {
    try {
      const idCheck = uuidParamSchema.safeParse(req.params.id);
      if (!idCheck.success) {
        res.status(400).json({ error: 'Invalid order ID format.' });
        return;
      }
      const result = await resendCustomerOrderEmail({
        orderId: idCheck.data,
        actorUserId: req.adminUser!.id,
        actorEmail: req.adminUser!.email,
        ipAddress: getClientIp(req),
      });
      if (!result) {
        res.status(404).json({ error: 'Order or email template not found.' });
        return;
      }
      res.json({ result });
    } catch (err) {
      next(err);
    }
  }
);

const editOrderSchema = z.object({
  customerName: z.string().trim().min(2).max(160).optional(),
  customerEmail: z.string().trim().email().max(255).optional(),
  customerPhone: z.string().trim().min(3).max(40).optional(),
  shippingAddressLine1: z.string().trim().min(3).max(255).optional(),
  shippingAddressLine2: z.string().trim().max(255).nullable().optional(),
  shippingCity: z.string().trim().min(2).max(120).optional(),
  shippingPostcode: z.string().trim().min(2).max(32).optional(),
  shippingCountry: z.string().trim().min(2).max(64).optional(),
  paymentReference: z.string().trim().max(180).nullable().optional(),
  orderNotes: z.string().trim().max(1000).nullable().optional(),
  status: z
    .enum([
      'AWAITING_PAYMENT',
      'PAYMENT_SUBMITTED',
      'PAID',
      'PROCESSING',
      'DISPATCHED',
      'DELIVERED',
      'CANCELLED',
      'REFUNDED',
    ])
    .optional(),
});

adminRouter.patch(
  '/orders/:id',
  requirePermission('products:write'),
  async (req: AuthenticatedAdminRequest, res, next) => {
    try {
      const idCheck = uuidParamSchema.safeParse(req.params.id);
      if (!idCheck.success) {
        res.status(400).json({ error: 'Invalid order ID format.' });
        return;
      }
      const parsed = editOrderSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid order edit payload.' });
        return;
      }
      const order = await updateAdminOrderDetails({
        orderId: idCheck.data,
        ...parsed.data,
        actorUserId: req.adminUser!.id,
        actorEmail: req.adminUser!.email,
        ipAddress: getClientIp(req),
      });
      if (!order) {
        res.status(404).json({ error: 'Order not found.' });
        return;
      }
      res.json({ order });
    } catch (err) {
      next(err);
    }
  }
);

adminRouter.delete(
  '/orders/:id',
  requirePermission('products:write'),
  async (req: AuthenticatedAdminRequest, res, next) => {
    try {
      const idCheck = uuidParamSchema.safeParse(req.params.id);
      if (!idCheck.success) {
        res.status(400).json({ error: 'Invalid order ID format.' });
        return;
      }
      const deleted = await deleteAdminOrder({
        orderId: idCheck.data,
        actorUserId: req.adminUser!.id,
        actorEmail: req.adminUser!.email,
        ipAddress: getClientIp(req),
      });
      if (!deleted) {
        res.status(404).json({ error: 'Order not found.' });
        return;
      }
      res.json({ deletedId: deleted.id, orderNumber: deleted.orderNumber });
    } catch (err) {
      next(err);
    }
  }
);

// Admin Order Update Emails (Preview-to-Send Integrity + Audit + Linked Status)
adminRouter.get(
  '/orders/:id/updates',
  requirePermission('products:read'),
  async (req, res, next) => {
    try {
      const idCheck = uuidParamSchema.safeParse(req.params.id);
      if (!idCheck.success) {
        res.status(400).json({ error: 'Invalid order ID format.' });
        return;
      }
      const data = await listOrderCommunications(idCheck.data);
      res.json({
        enabled: isAdminOrderUpdatesEnabled(),
        ...data,
      });
    } catch (err) {
      next(err);
    }
  }
);

const orderUpdatePreviewSchema = z.object({
  type: z.enum(['payment', 'tracking', 'message', 'request']),
  subtype: z.string().trim().min(1).max(64),
  subjectOverride: z.string().trim().max(180).optional(),
  note: z.string().trim().max(1000).optional(),
  hasAttachments: z.boolean().optional(),
  linkedStatusChange: z
    .enum([
      'AWAITING_PAYMENT',
      'PAYMENT_SUBMITTED',
      'PAID',
      'PROCESSING',
      'DISPATCHED',
      'DELIVERED',
      'CANCELLED',
      'REFUNDED',
    ])
    .nullable()
    .optional(),
  fields: z.record(z.string(), z.unknown()).default({}),
});

adminRouter.post(
  '/orders/:id/updates/preview',
  requirePermission('orders:email_customer'),
  async (req: AuthenticatedAdminRequest, res, next) => {
    try {
      if (!isAdminOrderUpdatesEnabled()) {
        res.status(503).json({ error: 'Admin order update emails are currently disabled.' });
        return;
      }
      const idCheck = uuidParamSchema.safeParse(req.params.id);
      if (!idCheck.success) {
        res.status(400).json({ error: 'Invalid order ID format.' });
        return;
      }
      const parsed = orderUpdatePreviewSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid order update preview payload.' });
        return;
      }

      const preview = await previewOrderUpdate({
        orderId: idCheck.data,
        adminUserId: req.adminUser!.id,
        type: parsed.data.type,
        subtype: parsed.data.subtype,
        subjectOverride: parsed.data.subjectOverride,
        note: parsed.data.note,
        hasAttachments: parsed.data.hasAttachments,
        linkedStatusChange: parsed.data.linkedStatusChange ?? null,
        fields: parsed.data.fields as Record<string, never>,
      });
      res.json(preview);
    } catch (err) {
      next(err);
    }
  }
);

const orderUpdateTestSchema = z.object({
  previewId: z.string().min(10).max(20000),
});

adminRouter.post(
  '/orders/:id/updates/send-test',
  requirePermission('orders:email_customer'),
  async (req: AuthenticatedAdminRequest, res, next) => {
    try {
      const idCheck = uuidParamSchema.safeParse(req.params.id);
      if (!idCheck.success) {
        res.status(400).json({ error: 'Invalid order ID format.' });
        return;
      }
      const parsed = orderUpdateTestSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid previewId.' });
        return;
      }
      const result = await sendTestOrderUpdate({
        previewId: parsed.data.previewId,
        orderId: idCheck.data,
        adminUserId: req.adminUser!.id,
        adminEmail: req.adminUser!.email,
      });
      res.json({ result });
    } catch (err) {
      next(err);
    }
  }
);

const orderUpdateSendSchema = z.object({
  previewId: z.string().min(10).max(20000),
  updateId: z.string().uuid(),
  renderedHtmlHash: z.string().length(64),
  copyToAdmin: z.boolean().optional(),
  attachOrderSummaryPdf: z.boolean().optional(),
  attachments: z
    .array(
      z.object({
        filename: z.string().trim().min(1).max(120),
        contentBase64: z.string().min(1),
      })
    )
    .max(5)
    .optional(),
});

adminRouter.post(
  '/orders/:id/updates/send',
  requirePermission('orders:email_customer'),
  async (req: AuthenticatedAdminRequest, res, next) => {
    try {
      if (!isAdminOrderUpdatesEnabled()) {
        res.status(503).json({ error: 'Admin order update emails are currently disabled.' });
        return;
      }
      const idCheck = uuidParamSchema.safeParse(req.params.id);
      if (!idCheck.success) {
        res.status(400).json({ error: 'Invalid order ID format.' });
        return;
      }
      const parsed = orderUpdateSendSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid order update send payload.' });
        return;
      }

      const result = await sendConfirmedOrderUpdate({
        orderId: idCheck.data,
        previewId: parsed.data.previewId,
        updateId: parsed.data.updateId,
        renderedHtmlHash: parsed.data.renderedHtmlHash,
        adminUserId: req.adminUser!.id,
        adminEmail: req.adminUser!.email,
        ipAddress: getClientIp(req),
        copyToAdmin: parsed.data.copyToAdmin,
        attachOrderSummaryPdf: parsed.data.attachOrderSummaryPdf,
        attachments: parsed.data.attachments,
      });
      res.json(result);
    } catch (err) {
      next(err);
    }
  }
);

adminRouter.get(
  '/payment-settings',
  requirePermission('settings:read'),
  async (_req, res, next) => {
    try {
      const paymentSettings = await getPaymentSettings();
      res.json({ paymentSettings });
    } catch (err) {
      next(err);
    }
  }
);

adminRouter.get('/social-proof', async (_req, res, next) => {
  try {
    const [feed, config] = await Promise.all([
      getSocialProofFeed({ bypassCache: true }),
      Promise.resolve(loadSocialProofConfig()),
    ]);
    res.json({
      enabled: feed.enabled,
      mode: feed.mode,
      qualifyingOrderCount: feed.qualifyingOrderCount,
      minOrdersToEnablePurchases: config.minOrdersToEnablePurchases,
      kThreshold: config.kThreshold,
      dataWindowDays: config.dataWindowDays,
      minimumDelayMinutes: config.minimumDelayMinutes,
      killSwitchActive:
        process.env.SOCIAL_PROOF_ENABLED?.trim().toLowerCase() === 'false' ||
        process.env.SOCIAL_PROOF_ENABLED?.trim().toLowerCase() === '0',
      counters: getSocialProofEventCounters(),
      previewItems: feed.items.slice(0, 6),
    });
  } catch (err) {
    next(err);
  }
});

adminRouter.get('/wholesale-invoices', async (_req, res, next) => {
  try {
    const items = await listWholesaleInvoices(50);
    res.json({ items });
  } catch (err) {
    next(err);
  }
});

const updatePaymentSettingsSchema = z.object({
  bankTransferEnabled: z.boolean().optional(),
  bankMinOrderMinorUnits: z.number().int().min(0).max(500000).optional(),
  bankAccountName: z.string().trim().max(160).optional(),
  bankSortCode: z.string().trim().max(32).optional(),
  bankAccountNumber: z.string().trim().max(40).optional(),
  bankIban: z.string().trim().max(64).optional(),
  bankInstructions: z.string().trim().max(1000).optional(),
  cryptoEnabled: z.boolean().optional(),
  cryptoDiscountPercent: z.number().int().min(0).max(50).optional(),
  cryptoBtcAddress: z.string().trim().max(180).optional(),
  cryptoEthAddress: z.string().trim().max(180).optional(),
  cryptoUsdtAddress: z.string().trim().max(180).optional(),
  cryptoUsdcAddress: z.string().trim().max(180).optional(),
  cryptoInstructions: z.string().trim().max(1000).optional(),
});

adminRouter.patch(
  '/payment-settings',
  requirePermission('users:manage'),
  async (req: AuthenticatedAdminRequest, res, next) => {
    try {
      const parsed = updatePaymentSettingsSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid payment settings payload.' });
        return;
      }
      const paymentSettings = await updatePaymentSettings({
        ...parsed.data,
        actorUserId: req.adminUser!.id,
        actorEmail: req.adminUser!.email,
        ipAddress: getClientIp(req),
      });
      res.json({ paymentSettings });
    } catch (err) {
      next(err);
    }
  }
);

adminRouter.get('/social-proof', async (_req, res, next) => {
  try {
    const [feed, config] = await Promise.all([
      getSocialProofFeed({ bypassCache: true }),
      Promise.resolve(loadSocialProofConfig()),
    ]);
    res.json({
      enabled: feed.enabled,
      mode: feed.mode,
      qualifyingOrderCount: feed.qualifyingOrderCount,
      minOrdersToEnablePurchases: config.minOrdersToEnablePurchases,
      kThreshold: config.kThreshold,
      dataWindowDays: config.dataWindowDays,
      minimumDelayMinutes: config.minimumDelayMinutes,
      killSwitchActive:
        process.env.SOCIAL_PROOF_ENABLED?.trim().toLowerCase() === 'false' ||
        process.env.SOCIAL_PROOF_ENABLED?.trim().toLowerCase() === '0',
      counters: getSocialProofEventCounters(),
      previewItems: feed.items.slice(0, 6),
    });
  } catch (err) {
    next(err);
  }
});

adminRouter.get('/wholesale-invoices', async (_req, res, next) => {
  try {
    const items = await listWholesaleInvoices(50);
    res.json({ items });
  } catch (err) {
    next(err);
  }
});
