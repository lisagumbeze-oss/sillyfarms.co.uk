import crypto from 'crypto';
import path from 'path';

export const MAX_FILE_BYTES = 10 * 1024 * 1024; // 10 MB

export const ALLOWED_MIME_EXTENSIONS = {
  'application/pdf': '.pdf',
  'image/png': '.png',
  'image/jpeg': '.jpg',
} as const;

export type AllowedMimeType = keyof typeof ALLOWED_MIME_EXTENSIONS;

export interface StoredDocumentArtifact {
  readonly privateStorageReference: string;
  readonly byteSize: number;
  readonly sha256Checksum: string;
  readonly sanitizedFilename: string;
  readonly storageProvider: 'vercel-blob' | 'local-dev';
}

export interface RetrievedDocumentArtifact {
  readonly buffer: Buffer;
  readonly contentType: string;
  readonly contentLength: number;
}

export interface ValidatedDocumentBuffer {
  readonly buffer: Buffer;
  readonly mimeType: AllowedMimeType;
  readonly extension: string;
  readonly storageId: string;
  readonly sha256Checksum: string;
  readonly sanitizedFilename: string;
}

export interface StorageAdapter {
  readonly adapterName: 'vercel-blob' | 'local-dev';
  store(validated: ValidatedDocumentBuffer): Promise<StoredDocumentArtifact>;
  retrieve(privateStorageReference: string): Promise<RetrievedDocumentArtifact>;
}

export function isAllowedDocumentMime(mimeType: string): mimeType is AllowedMimeType {
  return Object.prototype.hasOwnProperty.call(ALLOWED_MIME_EXTENSIONS, mimeType);
}

export function sanitizeFilename(rawName: string): string {
  const base = path.basename(rawName).replace(/[^a-zA-Z0-9._-]/g, '_');
  return base.slice(0, 120) || 'document';
}

function matchesMimeMagicBytes(mimeType: AllowedMimeType, buffer: Buffer): boolean {
  if (buffer.length < 8) return false;
  if (mimeType === 'application/pdf') {
    return buffer.subarray(0, 5).toString('ascii') === '%PDF-';
  }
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
  return false;
}

export function validateAndDecodeDocument(input: {
  originalFilename: string;
  mimeType: string;
  base64Content: string;
}): ValidatedDocumentBuffer {
  if (!isAllowedDocumentMime(input.mimeType)) {
    const error = new Error(
      'Unsupported document MIME type. Allowed types: application/pdf, image/png, image/jpeg.'
    ) as Error & { status?: number };
    error.status = 400;
    throw error;
  }

  const normalizedBase64 = input.base64Content.replace(/\s+/g, '');
  const buffer = Buffer.from(normalizedBase64, 'base64');

  if (buffer.length === 0 || buffer.length > MAX_FILE_BYTES) {
    const error = new Error(
      'Document size must be between 1 byte and 10 MB.'
    ) as Error & { status?: number };
    error.status = 400;
    throw error;
  }

  if (!matchesMimeMagicBytes(input.mimeType, buffer)) {
    const error = new Error(
      'File binary signature does not match the declared MIME type.'
    ) as Error & { status?: number };
    error.status = 400;
    throw error;
  }

  const extension = ALLOWED_MIME_EXTENSIONS[input.mimeType];
  const storageId = `${crypto.randomUUID()}${extension}`;
  const sha256Checksum = crypto.createHash('sha256').update(buffer).digest('hex');

  return {
    buffer,
    mimeType: input.mimeType,
    extension,
    storageId,
    sha256Checksum,
    sanitizedFilename: sanitizeFilename(input.originalFilename),
  };
}
