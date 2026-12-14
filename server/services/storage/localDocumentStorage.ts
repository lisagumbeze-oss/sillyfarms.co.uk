import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { getServerEnv } from '../../config/env.ts';
import type {
  RetrievedDocumentArtifact,
  StorageAdapter,
  StoredDocumentArtifact,
  ValidatedDocumentBuffer,
} from './storageTypes.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PRIVATE_STORAGE_ROOT = path.resolve(__dirname, '../../.private_storage');

function assertLocalStoragePermitted(): void {
  const env = getServerEnv();
  if (env.isProduction || env.isVercel) {
    const error = new Error(
      'Local filesystem document storage is prohibited in production; configure BLOB_READ_WRITE_TOKEN.'
    ) as Error & { status?: number; code?: string };
    error.status = 503;
    error.code = 'STORAGE_NOT_CONFIGURED';
    throw error;
  }
}

function extensionToMimeType(ext: string): string {
  const lower = ext.toLowerCase();
  if (lower === '.pdf') return 'application/pdf';
  if (lower === '.png') return 'image/png';
  if (lower === '.jpg' || lower === '.jpeg') return 'image/jpeg';
  return 'application/octet-stream';
}

export function storeLocalDocumentBufferSync(
  validated: ValidatedDocumentBuffer
): StoredDocumentArtifact {
  assertLocalStoragePermitted();

  fs.mkdirSync(PRIVATE_STORAGE_ROOT, { recursive: true, mode: 0o700 });

  const resolvedPath = path.resolve(PRIVATE_STORAGE_ROOT, validated.storageId);
  if (!resolvedPath.startsWith(PRIVATE_STORAGE_ROOT + path.sep)) {
    const error = new Error('Invalid storage destination.') as Error & { status?: number };
    error.status = 400;
    throw error;
  }

  fs.writeFileSync(resolvedPath, validated.buffer, { mode: 0o600 });

  return {
    privateStorageReference: `private://${validated.storageId}`,
    byteSize: validated.buffer.length,
    sha256Checksum: validated.sha256Checksum,
    sanitizedFilename: validated.sanitizedFilename,
    storageProvider: 'local-dev',
  };
}

export class LocalDevDocumentStorageAdapter implements StorageAdapter {
  public readonly adapterName = 'local-dev' as const;

  public async store(
    validated: ValidatedDocumentBuffer
  ): Promise<StoredDocumentArtifact> {
    return storeLocalDocumentBufferSync(validated);
  }

  public async retrieve(
    privateStorageReference: string
  ): Promise<RetrievedDocumentArtifact> {
    assertLocalStoragePermitted();

    if (!privateStorageReference.startsWith('private://')) {
      const err = new Error('Invalid local storage reference.') as Error & { status?: number };
      err.status = 400;
      throw err;
    }

    const rawId = privateStorageReference.slice('private://'.length);
    const safeBasename = path.basename(rawId);
    if (!safeBasename || safeBasename !== rawId) {
      const err = new Error('Invalid local storage key.') as Error & { status?: number };
      err.status = 400;
      throw err;
    }

    const resolvedPath = path.resolve(PRIVATE_STORAGE_ROOT, safeBasename);
    if (!resolvedPath.startsWith(PRIVATE_STORAGE_ROOT + path.sep)) {
      const err = new Error('Storage path out of bounds.') as Error & { status?: number };
      err.status = 400;
      throw err;
    }

    if (!fs.existsSync(resolvedPath)) {
      const err = new Error('Document file not found in local private storage.') as Error & {
        status?: number;
        code?: string;
      };
      err.status = 404;
      err.code = 'DOCUMENT_FILE_NOT_FOUND';
      throw err;
    }

    const buffer = fs.readFileSync(resolvedPath);
    return {
      buffer,
      contentType: extensionToMimeType(path.extname(safeBasename)),
      contentLength: buffer.length,
    };
  }
}
