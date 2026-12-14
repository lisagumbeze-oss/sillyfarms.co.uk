import { desc, eq } from 'drizzle-orm';
import {
  evaluateComplianceDecision,
  type ComplianceDecisionStatus,
} from '../../services/complianceRules.ts';
import {
  retrievePrivateDocument,
  storePrivateDocument,
} from '../../services/storage/documentStorage.ts';
import { requireDb } from '../client.ts';
import { productComplianceReviews } from '../schema/compliance.ts';
import { productDocumentation } from '../schema/documents.ts';
import { products, productStatusHistory } from '../schema/products.ts';
import { suppliers } from '../schema/suppliers.ts';
import { appendAuditLog } from './adminRepository.ts';
import { getAdminProductDetail } from './productRepository.ts';

export async function listComplianceQueue() {
  const db = requireDb();

  const rows = await db
    .select({
      productId: products.id,
      productName: products.name,
      sku: products.sku,
      category: products.category,
      productStatus: products.productStatus,
      complianceStatus: products.complianceStatus,
      containsControlledSubstance: products.containsControlledSubstance,
      supplierId: products.supplierId,
      supplierName: suppliers.legalName,
      supplierVerificationStatus: suppliers.verificationStatus,
      updatedAt: products.updatedAt,
    })
    .from(products)
    .leftJoin(suppliers, eq(products.supplierId, suppliers.id))
    .orderBy(desc(products.updatedAt));

  return rows;
}

export async function getComplianceDossier(productId: string) {
  return getAdminProductDetail(productId);
}

export async function submitComplianceDecision(input: {
  productId: string;
  reviewerId: string;
  reviewerEmail: string;
  requestedStatus: ComplianceDecisionStatus;
  ingredientsVerified: boolean;
  supplierVerified: boolean;
  documentationVerified: boolean;
  allergenInformationVerified: boolean;
  legalClassificationVerified: boolean;
  regulatoryBasisReference: string;
  reviewNotes: string;
  explicitConfirmation: boolean;
  ipAddress?: string | null;
}) {
  const db = requireDb();

  return db.transaction(async (tx) => {
    const [product] = await tx
      .select()
      .from(products)
      .where(eq(products.id, input.productId))
      .limit(1);

    if (!product) {
      const err = new Error('Product not found.') as Error & { status?: number };
      err.status = 404;
      throw err;
    }

    const [supplier] = product.supplierId
      ? await tx
          .select()
          .from(suppliers)
          .where(eq(suppliers.id, product.supplierId))
          .limit(1)
      : [];

    const docs = await tx
      .select({
        id: productDocumentation.id,
        status: productDocumentation.documentStatus,
      })
      .from(productDocumentation)
      .where(eq(productDocumentation.productId, input.productId));

    const verifiedOrPresentDocCount = docs.filter(
      (d) => d.status !== 'REJECTED' && d.status !== 'EXPIRED'
    ).length;

    const outcome = evaluateComplianceDecision({
      requestedStatus: input.requestedStatus,
      reviewerId: input.reviewerId,
      productCreatedBy: product.createdBy,
      containsControlledSubstance: product.containsControlledSubstance,
      supplierVerificationStatus: supplier?.verificationStatus ?? null,
      documentCount: docs.length,
      verifiedOrPresentDocumentCount: verifiedOrPresentDocCount,
      ingredientsVerified: input.ingredientsVerified,
      supplierVerified: input.supplierVerified,
      documentationVerified: input.documentationVerified,
      allergenInformationVerified: input.allergenInformationVerified,
      legalClassificationVerified: input.legalClassificationVerified,
      regulatoryBasisReference: input.regulatoryBasisReference,
      reviewNotes: input.reviewNotes,
      explicitConfirmation: input.explicitConfirmation,
    });

    if (!outcome.allowed) {
      // If controlled substance was flagged, persist the hard block inside the transaction
      if (outcome.rejectionCode === 'CONTROLLED_SUBSTANCE_PROHIBITED') {
        await tx
          .update(products)
          .set({
            productStatus: 'BLOCKED',
            complianceStatus: 'BLOCKED',
            publicationStatus: 'PREVIEW_ONLY',
            updatedAt: new Date(),
          })
          .where(eq(products.id, product.id));

        await appendAuditLog(tx, {
          actorUserId: input.reviewerId,
          actorEmail: input.reviewerEmail,
          action: 'PRODUCT_BLOCKED',
          targetType: 'product',
          targetId: product.id,
          details: { reason: outcome.message },
          ipAddress: input.ipAddress ?? null,
        });
      }

      const err = new Error(outcome.message) as Error & {
        status?: number;
        code?: string;
      };
      err.status = outcome.rejectionCode === 'ROLE_SEPARATION_REQUIRED' ? 403 : 422;
      err.code = outcome.rejectionCode;
      throw err;
    }

    const [reviewRecord] = await tx
      .insert(productComplianceReviews)
      .values({
        productId: product.id,
        reviewerId: input.reviewerId,
        reviewStatus: outcome.resultingComplianceStatus,
        ingredientsVerified: input.ingredientsVerified,
        supplierVerified: input.supplierVerified,
        documentationVerified: input.documentationVerified,
        allergenInformationVerified: input.allergenInformationVerified,
        legalClassificationVerified: input.legalClassificationVerified,
        regulatoryBasisReference: input.regulatoryBasisReference.trim() || null,
        reviewNotes: input.reviewNotes.trim(),
        decisionDate:
          outcome.resultingComplianceStatus === 'APPROVED' ||
          outcome.resultingComplianceStatus === 'REJECTED' ||
          outcome.resultingComplianceStatus === 'BLOCKED'
            ? new Date()
            : null,
      })
      .returning();

    const nextPublicationStatus =
      outcome.resultingComplianceStatus === 'APPROVED'
        ? product.publicationStatus
        : product.publicationStatus === 'PUBLISHED'
        ? 'PREVIEW_ONLY'
        : product.publicationStatus;

    await tx
      .update(products)
      .set({
        productStatus: outcome.resultingProductStatus,
        complianceStatus: outcome.resultingComplianceStatus,
        publicationStatus: nextPublicationStatus,
        updatedAt: new Date(),
      })
      .where(eq(products.id, product.id));

    if (
      outcome.resultingProductStatus !== product.productStatus ||
      nextPublicationStatus !== product.publicationStatus
    ) {
      await tx.insert(productStatusHistory).values({
        productId: product.id,
        previousStatus: `${product.productStatus}/${product.publicationStatus}`,
        newStatus: `${outcome.resultingProductStatus}/${nextPublicationStatus}`,
        changedBy: input.reviewerId,
        reason: input.reviewNotes.trim(),
      });
    }

    const auditAction =
      outcome.resultingComplianceStatus === 'APPROVED'
        ? 'COMPLIANCE_REVIEW_APPROVED'
        : outcome.resultingComplianceStatus === 'REJECTED'
        ? 'COMPLIANCE_REVIEW_REJECTED'
        : outcome.resultingComplianceStatus === 'BLOCKED'
        ? 'PRODUCT_BLOCKED'
        : 'COMPLIANCE_REVIEW_UPDATED';

    await appendAuditLog(tx, {
      actorUserId: input.reviewerId,
      actorEmail: input.reviewerEmail,
      action: auditAction,
      targetType: 'product',
      targetId: product.id,
      details: {
        reviewId: reviewRecord.id,
        resultingProductStatus: outcome.resultingProductStatus,
        resultingComplianceStatus: outcome.resultingComplianceStatus,
      },
      ipAddress: input.ipAddress ?? null,
    });

    return {
      review: reviewRecord,
      outcome,
    };
  });
}

export async function listAdminDocuments() {
  const db = requireDb();

  return db
    .select({
      id: productDocumentation.id,
      productId: productDocumentation.productId,
      productName: products.name,
      supplierId: productDocumentation.supplierId,
      supplierName: suppliers.legalName,
      documentType: productDocumentation.documentType,
      documentReference: productDocumentation.documentReference,
      issuingOrganisation: productDocumentation.issuingOrganisation,
      issueDate: productDocumentation.issueDate,
      expiryDate: productDocumentation.expiryDate,
      documentStatus: productDocumentation.documentStatus,
      originalFilename: productDocumentation.originalFilename,
      mimeType: productDocumentation.mimeType,
      byteSize: productDocumentation.byteSize,
      createdAt: productDocumentation.createdAt,
    })
    .from(productDocumentation)
    .leftJoin(products, eq(productDocumentation.productId, products.id))
    .leftJoin(suppliers, eq(productDocumentation.supplierId, suppliers.id))
    .orderBy(desc(productDocumentation.createdAt));
}

export async function uploadPrivateProductDocument(input: {
  productId?: string | null;
  supplierId?: string | null;
  documentType:
    | 'CERTIFICATE_OF_ANALYSIS'
    | 'INGREDIENT_SPECIFICATION'
    | 'ALLERGEN_DECLARATION'
    | 'NUTRITION_REPORT'
    | 'SUPPLIER_VERIFICATION'
    | 'REGULATORY_DOCUMENT'
    | 'OTHER';
  documentReference: string;
  issuingOrganisation: string;
  issueDate?: string | null;
  expiryDate?: string | null;
  originalFilename: string;
  mimeType: string;
  base64Content: string;
  actorUserId: string;
  actorEmail: string;
  ipAddress?: string | null;
}) {
  const db = requireDb();

  const stored = await storePrivateDocument({
    originalFilename: input.originalFilename,
    mimeType: input.mimeType,
    base64Content: input.base64Content,
  });

  return db.transaction(async (tx) => {
    const [created] = await tx
      .insert(productDocumentation)
      .values({
        productId: input.productId || null,
        supplierId: input.supplierId || null,
        documentType: input.documentType,
        documentReference: input.documentReference.trim(),
        issuingOrganisation: input.issuingOrganisation.trim(),
        issueDate: input.issueDate ? new Date(input.issueDate) : null,
        expiryDate: input.expiryDate ? new Date(input.expiryDate) : null,
        documentStatus: 'PENDING_VERIFICATION',
        privateStorageReference: stored.privateStorageReference,
        originalFilename: stored.sanitizedFilename,
        mimeType: input.mimeType,
        byteSize: stored.byteSize,
        sha256Checksum: stored.sha256Checksum,
        uploadedBy: input.actorUserId,
      })
      .returning();

    await appendAuditLog(tx, {
      actorUserId: input.actorUserId,
      actorEmail: input.actorEmail,
      action: 'DOCUMENT_UPLOADED',
      targetType: 'product_documentation',
      targetId: created.id,
      details: {
        documentType: created.documentType,
        productId: created.productId,
        supplierId: created.supplierId,
        byteSize: created.byteSize,
      },
      ipAddress: input.ipAddress ?? null,
    });

    return {
      id: created.id,
      documentType: created.documentType,
      documentReference: created.documentReference,
      issuingOrganisation: created.issuingOrganisation,
      documentStatus: created.documentStatus,
      originalFilename: created.originalFilename,
      mimeType: created.mimeType,
      byteSize: created.byteSize,
      createdAt: created.createdAt,
    };
  });
}

export async function updateDocumentVerificationStatus(input: {
  documentId: string;
  documentStatus: 'PENDING_VERIFICATION' | 'VERIFIED' | 'REJECTED' | 'EXPIRED';
  actorUserId: string;
  actorEmail: string;
  ipAddress?: string | null;
}) {
  const db = requireDb();

  return db.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(productDocumentation)
      .where(eq(productDocumentation.id, input.documentId))
      .limit(1);

    if (!existing) {
      const err = new Error('Document record not found.') as Error & { status?: number };
      err.status = 404;
      throw err;
    }

    const [updated] = await tx
      .update(productDocumentation)
      .set({ documentStatus: input.documentStatus })
      .where(eq(productDocumentation.id, input.documentId))
      .returning();

    await appendAuditLog(tx, {
      actorUserId: input.actorUserId,
      actorEmail: input.actorEmail,
      action: 'DOCUMENT_STATUS_UPDATED',
      targetType: 'product_documentation',
      targetId: updated.id,
      details: {
        previousStatus: existing.documentStatus,
        newStatus: updated.documentStatus,
      },
      ipAddress: input.ipAddress ?? null,
    });

    return {
      id: updated.id,
      documentStatus: updated.documentStatus,
    };
  });
}

export async function getPrivateDocumentForDownload(input: {
  documentId: string;
  actorUserId: string;
  actorEmail: string;
  ipAddress?: string | null;
}) {
  const db = requireDb();

  const [doc] = await db
    .select()
    .from(productDocumentation)
    .where(eq(productDocumentation.id, input.documentId))
    .limit(1);

  if (!doc) {
    const err = new Error('Document record not found.') as Error & { status?: number };
    err.status = 404;
    throw err;
  }

  const retrieved = await retrievePrivateDocument(doc.privateStorageReference);

  await appendAuditLog(db, {
    actorUserId: input.actorUserId,
    actorEmail: input.actorEmail,
    action: 'DOCUMENT_ACCESSED',
    targetType: 'product_documentation',
    targetId: doc.id,
    details: {
      documentType: doc.documentType,
      originalFilename: doc.originalFilename,
      byteSize: retrieved.contentLength,
    },
    ipAddress: input.ipAddress ?? null,
  });

  return {
    id: doc.id,
    originalFilename: doc.originalFilename,
    mimeType: doc.mimeType || retrieved.contentType,
    buffer: retrieved.buffer,
    byteSize: retrieved.contentLength,
  };
}

