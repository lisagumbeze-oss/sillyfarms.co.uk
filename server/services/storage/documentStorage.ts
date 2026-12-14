import { getServerEnv, type ServerEnvironmentConfig } from '../../config/env.ts';
import {
  LocalDevDocumentStorageAdapter,
  storeLocalDocumentBufferSync,
} from './localDocumentStorage.ts';
import {
  isAllowedDocumentMime,
  sanitizeFilename,
  validateAndDecodeDocument,
  type RetrievedDocumentArtifact,
  type StorageAdapter,
  type StoredDocumentArtifact,
} from './storageTypes.ts';
import { VercelBlobStorageAdapter } from './vercelBlobStorage.ts';

export {
  isAllowedDocumentMime,
  sanitizeFilename,
  type RetrievedDocumentArtifact,
  type StorageAdapter,
  type StoredDocumentArtifact,
};

export function resolveDocumentStorageAdapter(
  envOverride?: Pick<ServerEnvironmentConfig, 'isProduction' | 'isVercel' | 'blobReadWriteToken'>
): StorageAdapter {
  const env = envOverride ?? getServerEnv();

  if (env.blobReadWriteToken) {
    return new VercelBlobStorageAdapter(env.blobReadWriteToken);
  }

  if (env.isProduction || env.isVercel) {
    const error = new Error(
      'Private Vercel Blob storage is not configured (BLOB_READ_WRITE_TOKEN is missing). Local filesystem fallback is disabled in production.'
    ) as Error & { status?: number; code?: string };
    error.status = 503;
    error.code = 'STORAGE_NOT_CONFIGURED';
    throw error;
  }

  return new LocalDevDocumentStorageAdapter();
}

export async function storePrivateDocument(input: {
  originalFilename: string;
  mimeType: string;
  base64Content: string;
}): Promise<StoredDocumentArtifact> {
  const validated = validateAndDecodeDocument(input);
  const adapter = resolveDocumentStorageAdapter();
  return adapter.store(validated);
}

export async function retrievePrivateDocument(
  privateStorageReference: string
): Promise<RetrievedDocumentArtifact> {
  const env = getServerEnv();

  if (privateStorageReference.startsWith('vercel-blob://')) {
    if (!env.blobReadWriteToken) {
      const error = new Error(
        'Cannot retrieve Vercel Blob document without BLOB_READ_WRITE_TOKEN.'
      ) as Error & { status?: number; code?: string };
      error.status = 503;
      error.code = 'STORAGE_NOT_CONFIGURED';
      throw error;
    }
    const adapter = new VercelBlobStorageAdapter(env.blobReadWriteToken);
    return adapter.retrieve(privateStorageReference);
  }

  const localAdapter = new LocalDevDocumentStorageAdapter();
  return localAdapter.retrieve(privateStorageReference);
}

/**
 * Synchronous local validation & storage helper preserved for local development and unit testing.
 * Strictly blocks filesystem writes when running in Vercel or production environments.
 */
export function storePrivateDocumentBuffer(input: {
  originalFilename: string;
  mimeType: string;
  base64Content: string;
}): StoredDocumentArtifact {
  const validated = validateAndDecodeDocument(input);
  return storeLocalDocumentBufferSync(validated);
}
