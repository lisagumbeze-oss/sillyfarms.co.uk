import { get, put } from '@vercel/blob';
import type {
  RetrievedDocumentArtifact,
  StorageAdapter,
  StoredDocumentArtifact,
  ValidatedDocumentBuffer,
} from './storageTypes.ts';

const VERCEL_BLOB_PREFIX = 'vercel-blob://';
const PRIVATE_BLOB_FOLDER = 'private-documents';

export class VercelBlobStorageAdapter implements StorageAdapter {
  public readonly adapterName = 'vercel-blob' as const;
  private readonly token: string;

  constructor(token: string) {
    if (!token || token.trim().length === 0) {
      const error = new Error(
        'BLOB_READ_WRITE_TOKEN is required for Vercel Private Blob storage.'
      ) as Error & { status?: number; code?: string };
      error.status = 503;
      error.code = 'STORAGE_NOT_CONFIGURED';
      throw error;
    }
    this.token = token.trim();
  }

  public async store(
    validated: ValidatedDocumentBuffer
  ): Promise<StoredDocumentArtifact> {
    const pathname = `${PRIVATE_BLOB_FOLDER}/${validated.storageId}`;
    const blob = await put(pathname, validated.buffer, {
      access: 'private',
      addRandomSuffix: false,
      contentType: validated.mimeType,
      token: this.token,
    });

    return {
      privateStorageReference: `${VERCEL_BLOB_PREFIX}${blob.pathname}`,
      byteSize: validated.buffer.length,
      sha256Checksum: validated.sha256Checksum,
      sanitizedFilename: validated.sanitizedFilename,
      storageProvider: 'vercel-blob',
    };
  }

  public async retrieve(
    privateStorageReference: string
  ): Promise<RetrievedDocumentArtifact> {
    if (!privateStorageReference.startsWith(VERCEL_BLOB_PREFIX)) {
      const err = new Error('Invalid Vercel Blob storage reference.') as Error & {
        status?: number;
      };
      err.status = 400;
      throw err;
    }

    const pathname = privateStorageReference.slice(VERCEL_BLOB_PREFIX.length);
    if (!pathname.startsWith(`${PRIVATE_BLOB_FOLDER}/`)) {
      const err = new Error('Unauthorized private blob namespace.') as Error & {
        status?: number;
      };
      err.status = 403;
      throw err;
    }

    const result = await get(pathname, {
      access: 'private',
      token: this.token,
    });

    if (!result || result.statusCode !== 200 || !result.stream) {
      const err = new Error('Document binary not found in Vercel Private Blob.') as Error & {
        status?: number;
        code?: string;
      };
      err.status = 404;
      err.code = 'DOCUMENT_FILE_NOT_FOUND';
      throw err;
    }

    const arrayBuffer = await new Response(result.stream).arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    return {
      buffer,
      contentType: result.blob.contentType || 'application/octet-stream',
      contentLength: buffer.length,
    };
  }
}
