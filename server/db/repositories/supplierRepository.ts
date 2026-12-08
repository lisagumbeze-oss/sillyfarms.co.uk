import { count, desc, eq } from 'drizzle-orm';
import { requireDb } from '../client.ts';
import { productDocumentation } from '../schema/documents.ts';
import { products } from '../schema/products.ts';
import { suppliers } from '../schema/suppliers.ts';
import { appendAuditLog } from './adminRepository.ts';

export type SupplierVerificationStatus =
  | 'UNVERIFIED'
  | 'PENDING'
  | 'VERIFIED'
  | 'REJECTED'
  | 'SUSPENDED';

export async function listSuppliers() {
  const db = requireDb();
  const rows = await db
    .select()
    .from(suppliers)
    .orderBy(desc(suppliers.updatedAt));

  const productCounts = await db
    .select({
      supplierId: products.supplierId,
      total: count(),
    })
    .from(products)
    .groupBy(products.supplierId);

  const docCounts = await db
    .select({
      supplierId: productDocumentation.supplierId,
      total: count(),
    })
    .from(productDocumentation)
    .groupBy(productDocumentation.supplierId);

  const productCountMap = new Map<string, number>();
  for (const row of productCounts) {
    if (row.supplierId) productCountMap.set(row.supplierId, Number(row.total));
  }

  const docCountMap = new Map<string, number>();
  for (const row of docCounts) {
    if (row.supplierId) docCountMap.set(row.supplierId, Number(row.total));
  }

  return rows.map((supplier) => ({
    ...supplier,
    productCount: productCountMap.get(supplier.id) ?? 0,
    documentCount: docCountMap.get(supplier.id) ?? 0,
  }));
}

export async function getSupplierDetail(supplierId: string) {
  const db = requireDb();
  const [supplier] = await db
    .select()
    .from(suppliers)
    .where(eq(suppliers.id, supplierId))
    .limit(1);

  if (!supplier) return null;

  const associatedProducts = await db
    .select({
      id: products.id,
      name: products.name,
      sku: products.sku,
      productStatus: products.productStatus,
      complianceStatus: products.complianceStatus,
    })
    .from(products)
    .where(eq(products.supplierId, supplierId));

  const associatedDocuments = await db
    .select({
      id: productDocumentation.id,
      documentType: productDocumentation.documentType,
      documentReference: productDocumentation.documentReference,
      issuingOrganisation: productDocumentation.issuingOrganisation,
      documentStatus: productDocumentation.documentStatus,
      issueDate: productDocumentation.issueDate,
      expiryDate: productDocumentation.expiryDate,
      createdAt: productDocumentation.createdAt,
    })
    .from(productDocumentation)
    .where(eq(productDocumentation.supplierId, supplierId));

  return {
    supplier,
    products: associatedProducts,
    documents: associatedDocuments,
  };
}

export async function createSupplier(input: {
  legalName: string;
  tradingName?: string | null;
  registrationNumber?: string | null;
  country: string;
  address: string;
  contactName: string;
  contactEmail: string;
  internalNotes?: string | null;
  actorUserId: string;
  actorEmail: string;
  ipAddress?: string | null;
}) {
  const db = requireDb();

  return db.transaction(async (tx) => {
    const [created] = await tx
      .insert(suppliers)
      .values({
        legalName: input.legalName.trim(),
        tradingName: input.tradingName?.trim() || null,
        registrationNumber: input.registrationNumber?.trim() || null,
        country: input.country.trim(),
        address: input.address.trim(),
        contactName: input.contactName.trim(),
        contactEmail: input.contactEmail.trim().toLowerCase(),
        verificationStatus: 'PENDING',
        internalNotes: input.internalNotes?.trim() || null,
      })
      .returning();

    await appendAuditLog(tx, {
      actorUserId: input.actorUserId,
      actorEmail: input.actorEmail,
      action: 'SUPPLIER_CREATED',
      targetType: 'supplier',
      targetId: created.id,
      details: {
        legalName: created.legalName,
        verificationStatus: created.verificationStatus,
      },
      ipAddress: input.ipAddress ?? null,
    });

    return created;
  });
}

export async function updateSupplier(input: {
  supplierId: string;
  legalName?: string;
  tradingName?: string | null;
  registrationNumber?: string | null;
  country?: string;
  address?: string;
  contactName?: string;
  contactEmail?: string;
  verificationStatus?: SupplierVerificationStatus;
  internalNotes?: string | null;
  actorUserId: string;
  actorEmail: string;
  ipAddress?: string | null;
}) {
  const db = requireDb();

  return db.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(suppliers)
      .where(eq(suppliers.id, input.supplierId))
      .limit(1);

    if (!existing) {
      const err = new Error('Supplier not found.') as Error & { status?: number };
      err.status = 404;
      throw err;
    }

    const [updated] = await tx
      .update(suppliers)
      .set({
        legalName: input.legalName?.trim() ?? existing.legalName,
        tradingName:
          input.tradingName !== undefined
            ? input.tradingName?.trim() || null
            : existing.tradingName,
        registrationNumber:
          input.registrationNumber !== undefined
            ? input.registrationNumber?.trim() || null
            : existing.registrationNumber,
        country: input.country?.trim() ?? existing.country,
        address: input.address?.trim() ?? existing.address,
        contactName: input.contactName?.trim() ?? existing.contactName,
        contactEmail:
          input.contactEmail?.trim().toLowerCase() ?? existing.contactEmail,
        verificationStatus:
          input.verificationStatus ?? existing.verificationStatus,
        internalNotes:
          input.internalNotes !== undefined
            ? input.internalNotes?.trim() || null
            : existing.internalNotes,
        updatedAt: new Date(),
      })
      .where(eq(suppliers.id, input.supplierId))
      .returning();

    const verificationChanged =
      input.verificationStatus &&
      input.verificationStatus !== existing.verificationStatus;

    await appendAuditLog(tx, {
      actorUserId: input.actorUserId,
      actorEmail: input.actorEmail,
      action: verificationChanged
        ? 'SUPPLIER_VERIFICATION_CHANGED'
        : 'SUPPLIER_UPDATED',
      targetType: 'supplier',
      targetId: updated.id,
      details: {
        previousVerificationStatus: existing.verificationStatus,
        newVerificationStatus: updated.verificationStatus,
      },
      ipAddress: input.ipAddress ?? null,
    });

    return updated;
  });
}
