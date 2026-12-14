import crypto from 'crypto';
import path from 'path';
import { put } from '@vercel/blob';
import { desc, eq } from 'drizzle-orm';
import { getServerEnv } from '../../config/env.ts';
import { requireDb } from '../../db/client.ts';
import { publicMediaAssets } from '../../db/schema/media.ts';
import { appendAuditLog } from '../../db/repositories/adminRepository.ts';

const MAX_PUBLIC_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB

const ALLOWED_IMAGE_MIMES = {
  'image/png': '.png',
  'image/jpeg': '.jpg',
  'image/webp': '.webp',
} as const;

type AllowedPublicImageMime = keyof typeof ALLOWED_IMAGE_MIMES;

export interface CuratedStudioAsset {
  readonly id: string;
  readonly filename: string;
  readonly publicUrl: string;
  readonly altText: string;
  readonly source: 'studio-preset' | 'uploaded';
}

export const STUDIO_IMAGE_PRESETS: readonly CuratedStudioAsset[] = [
  {
    id: 'preset-hero-botanical',
    filename: 'hero_botanical_studio.jpg',
    publicUrl: '/src/assets/images/hero_botanical_studio_1796660940367.jpg',
    altText: 'Sunlit British botanical studio counter with amber glass jars and stoneware vessels',
    source: 'studio-preset',
  },
  {
    id: 'preset-botanical-vessels',
    filename: 'collection_botanical_vessels.jpg',
    publicUrl: '/src/assets/images/collection_botanical_vessels_1796660940343.jpg',
    altText: 'Frosted amber glass jars and matte sage ceramic vessels on a limestone surface',
    source: 'studio-preset',
  },
  {
    id: 'preset-pantry-ceramic',
    filename: 'collection_pantry_ceramic.jpg',
    publicUrl: '/src/assets/images/collection_pantry_ceramic_1796660941131.jpg',
    altText: 'Matte terracotta and cream stoneware jars with a wooden scoop on limestone',
    source: 'studio-preset',
  },
  {
    id: 'preset-conservatory-craft',
    filename: 'brand_conservatory_craft.jpg',
    publicUrl: '/src/assets/images/brand_conservatory_craft_1796660941356.jpg',
    altText: 'Sunlit glasshouse benches with botanical bundles and earthenware pots',
    source: 'studio-preset',
  },
];

function isAllowedPublicImageMime(mimeType: string): mimeType is AllowedPublicImageMime {
  return Object.prototype.hasOwnProperty.call(ALLOWED_IMAGE_MIMES, mimeType);
}

function sanitizeImageFilename(rawName: string): string {
  const base = path.basename(rawName).replace(/[^a-zA-Z0-9._-]/g, '_');
  return base.slice(0, 120) || 'product-image';
}

function matchesImageMagicBytes(mimeType: AllowedPublicImageMime, buffer: Buffer): boolean {
  if (buffer.length < 12) return false;
  if (mimeType === 'image/png') {
    return (
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47 &&
      buffer[4] === 0x0d &&
      buffer[5] === 0x0a &&
      buffer[6] === 0x1a &&
      buffer[7] === 0x0a
    );
  }
  if (mimeType === 'image/jpeg') {
    return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }
  if (mimeType === 'image/webp') {
    return (
      buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buffer.subarray(8, 12).toString('ascii') === 'WEBP'
    );
  }
  return false;
}

export async function uploadPublicCatalogueImage(input: {
  originalFilename: string;
  mimeType: string;
  base64Content: string;
  altText?: string | null;
  actorUserId: string;
  actorEmail: string;
  ipAddress?: string | null;
}) {
  if (!isAllowedPublicImageMime(input.mimeType)) {
    const err = new Error(
      'Unsupported image format. Please upload PNG, JPEG, or WEBP photography.'
    ) as Error & { status?: number };
    err.status = 400;
    throw err;
  }

  const normalized = input.base64Content.replace(/\s+/g, '');
  const buffer = Buffer.from(normalized, 'base64');

  if (buffer.length === 0 || buffer.length > MAX_PUBLIC_IMAGE_BYTES) {
    const err = new Error('Product image must be between 1 byte and 5 MB.') as Error & {
      status?: number;
    };
    err.status = 400;
    throw err;
  }

  if (!matchesImageMagicBytes(input.mimeType, buffer)) {
    const err = new Error(
      'Image file binary signature does not match the declared MIME type.'
    ) as Error & { status?: number };
    err.status = 400;
    throw err;
  }

  const db = requireDb();
  const env = getServerEnv();
  const assetId = crypto.randomUUID();
  const extension = ALLOWED_IMAGE_MIMES[input.mimeType];
  const filename = sanitizeImageFilename(input.originalFilename);
  const sha256Checksum = crypto.createHash('sha256').update(buffer).digest('hex');

  let storageProvider: 'vercel-blob' | 'postgres-media' = 'postgres-media';
  let publicUrl = `/api/media/${assetId}`;
  let dataBase64: string | null = buffer.toString('base64');

  if (env.blobReadWriteToken) {
    const blob = await put(`public-catalogue-images/${assetId}${extension}`, buffer, {
      access: 'public',
      addRandomSuffix: false,
      contentType: input.mimeType,
      token: env.blobReadWriteToken,
    });
    storageProvider = 'vercel-blob';
    publicUrl = blob.url;
    dataBase64 = null;
  }

  const [created] = await db.transaction(async (tx) => {
    const inserted = await tx
      .insert(publicMediaAssets)
      .values({
        id: assetId,
        filename,
        mimeType: input.mimeType,
        byteSize: buffer.length,
        sha256Checksum,
        storageProvider,
        publicUrl,
        dataBase64,
        altText: input.altText?.trim() || null,
        uploadedBy: input.actorUserId,
      })
      .returning({
        id: publicMediaAssets.id,
        filename: publicMediaAssets.filename,
        mimeType: publicMediaAssets.mimeType,
        byteSize: publicMediaAssets.byteSize,
        storageProvider: publicMediaAssets.storageProvider,
        publicUrl: publicMediaAssets.publicUrl,
        altText: publicMediaAssets.altText,
        createdAt: publicMediaAssets.createdAt,
      });

    await appendAuditLog(tx, {
      actorUserId: input.actorUserId,
      actorEmail: input.actorEmail,
      action: 'PUBLIC_IMAGE_UPLOADED',
      targetType: 'public_media_asset',
      targetId: assetId,
      details: {
        filename,
        mimeType: input.mimeType,
        byteSize: buffer.length,
        storageProvider,
      },
      ipAddress: input.ipAddress ?? null,
    });

    return inserted;
  });

  return created;
}

export async function listPublicCatalogueMediaAssets() {
  const db = requireDb();
  const uploaded = await db
    .select({
      id: publicMediaAssets.id,
      filename: publicMediaAssets.filename,
      mimeType: publicMediaAssets.mimeType,
      byteSize: publicMediaAssets.byteSize,
      storageProvider: publicMediaAssets.storageProvider,
      publicUrl: publicMediaAssets.publicUrl,
      altText: publicMediaAssets.altText,
      createdAt: publicMediaAssets.createdAt,
    })
    .from(publicMediaAssets)
    .orderBy(desc(publicMediaAssets.createdAt))
    .limit(50);

  return {
    uploaded,
    presets: STUDIO_IMAGE_PRESETS,
  };
}

export async function getPublicMediaAssetBinary(assetId: string): Promise<{
  mimeType: string;
  publicUrl: string;
  buffer: Buffer | null;
} | null> {
  const db = requireDb();
  const [row] = await db
    .select({
      mimeType: publicMediaAssets.mimeType,
      publicUrl: publicMediaAssets.publicUrl,
      dataBase64: publicMediaAssets.dataBase64,
    })
    .from(publicMediaAssets)
    .where(eq(publicMediaAssets.id, assetId))
    .limit(1);

  if (!row) return null;

  return {
    mimeType: row.mimeType,
    publicUrl: row.publicUrl,
    buffer: row.dataBase64 ? Buffer.from(row.dataBase64, 'base64') : null,
  };
}
