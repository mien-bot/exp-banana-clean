import { put } from '@vercel/blob';
import { PutObjectCommand, S3Client } from '@aws-sdk/client-s3';

export interface UploadedBlob {
  url: string;
  pathname: string;
  contentType: string;
  sizeBytes: number;
}

interface DecodedDataUrl {
  mimeType: string;
  buffer: Buffer;
}

type StorageProvider = 'cloudflare-r2' | 'vercel-blob' | 'none';

const DATA_URL_PATTERN = /^data:([^;]+);base64,(.+)$/;

declare global {
  // eslint-disable-next-line no-var
  var __nanobananaR2Client: S3Client | undefined;
}

function inferExtension(mimeType: string): string {
  if (mimeType === 'image/jpeg') {
    return 'jpg';
  }

  if (mimeType === 'image/webp') {
    return 'webp';
  }

  if (mimeType === 'image/gif') {
    return 'gif';
  }

  return 'png';
}

function decodeDataUrl(dataUrl: string): DecodedDataUrl | null {
  const match = dataUrl.match(DATA_URL_PATTERN);
  if (!match) {
    return null;
  }

  const mimeType = match[1];
  const base64Payload = match[2];

  try {
    const buffer = Buffer.from(base64Payload, 'base64');
    if (buffer.length === 0) {
      return null;
    }

    return { mimeType, buffer };
  } catch {
    return null;
  }
}

function trimTrailingSlashes(value: string): string {
  return value.replace(/\/+$/, '');
}

function parsePreferredStorageProvider(): StorageProvider | null {
  const raw = process.env.STORAGE_PROVIDER?.trim().toLowerCase();
  if (!raw) {
    return null;
  }

  if (raw === 'cloudflare_r2' || raw === 'cloudflare-r2' || raw === 'r2') {
    return 'cloudflare-r2';
  }

  if (raw === 'vercel_blob' || raw === 'vercel-blob' || raw === 'blob') {
    return 'vercel-blob';
  }

  return null;
}

function isR2Configured(): boolean {
  return Boolean(
    process.env.R2_ACCOUNT_ID &&
      process.env.R2_ACCESS_KEY_ID &&
      process.env.R2_SECRET_ACCESS_KEY &&
      process.env.R2_BUCKET
  );
}

function isVercelBlobConfigured(): boolean {
  return Boolean(process.env.BLOB_READ_WRITE_TOKEN);
}

function resolveStorageProvider(): StorageProvider {
  const preferred = parsePreferredStorageProvider();
  if (preferred === 'cloudflare-r2') {
    return isR2Configured() ? 'cloudflare-r2' : 'none';
  }

  if (preferred === 'vercel-blob') {
    return isVercelBlobConfigured() ? 'vercel-blob' : 'none';
  }

  if (isR2Configured()) {
    return 'cloudflare-r2';
  }

  if (isVercelBlobConfigured()) {
    return 'vercel-blob';
  }

  return 'none';
}

function getR2Client(): S3Client {
  if (!globalThis.__nanobananaR2Client) {
    const accountId = process.env.R2_ACCOUNT_ID as string;
    const accessKeyId = process.env.R2_ACCESS_KEY_ID as string;
    const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY as string;
    const endpoint =
      process.env.R2_ENDPOINT?.trim() || `https://${accountId}.r2.cloudflarestorage.com`;

    globalThis.__nanobananaR2Client = new S3Client({
      region: 'auto',
      endpoint,
      forcePathStyle: true,
      credentials: {
        accessKeyId,
        secretAccessKey,
      },
    });
  }

  return globalThis.__nanobananaR2Client;
}

function buildR2PublicUrl(pathname: string): string {
  const baseUrl = process.env.R2_PUBLIC_BASE_URL?.trim();
  if (baseUrl) {
    return `${trimTrailingSlashes(baseUrl)}/${pathname}`;
  }

  const accountId = process.env.R2_ACCOUNT_ID as string;
  const bucket = process.env.R2_BUCKET as string;
  return `https://${accountId}.r2.cloudflarestorage.com/${bucket}/${pathname}`;
}

async function uploadToR2(params: {
  pathname: string;
  contentType: string;
  buffer: Buffer;
}): Promise<UploadedBlob> {
  if (!isR2Configured()) {
    throw new Error(
      'Cloudflare R2 not configured. Add R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, and R2_BUCKET.'
    );
  }

  const client = getR2Client();
  const bucket = process.env.R2_BUCKET as string;

  await client.send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: params.pathname,
      Body: params.buffer,
      ContentType: params.contentType,
    })
  );

  return {
    url: buildR2PublicUrl(params.pathname),
    pathname: params.pathname,
    contentType: params.contentType,
    sizeBytes: params.buffer.byteLength,
  };
}

async function uploadToVercelBlob(params: {
  pathname: string;
  contentType: string;
  buffer: Buffer;
}): Promise<UploadedBlob> {
  if (!isVercelBlobConfigured()) {
    throw new Error('Vercel Blob not configured. Add BLOB_READ_WRITE_TOKEN.');
  }

  const upload = await put(params.pathname, params.buffer, {
    access: 'public',
    contentType: params.contentType,
  });

  return {
    url: upload.url,
    pathname: params.pathname,
    contentType: params.contentType,
    sizeBytes: params.buffer.byteLength,
  };
}

export function getStorageProviderName(): StorageProvider {
  return resolveStorageProvider();
}

export function isStorageConfigured(): boolean {
  return resolveStorageProvider() !== 'none';
}

// Legacy compatibility helper.
export function isBlobConfigured(): boolean {
  return isStorageConfigured();
}

export async function uploadGeneratedDataUrl(params: {
  projectId: string;
  generationId: string;
  dataUrl: string;
}): Promise<UploadedBlob> {
  const decoded = decodeDataUrl(params.dataUrl);
  if (!decoded) {
    throw new Error('Invalid generated image data URL.');
  }

  const extension = inferExtension(decoded.mimeType);
  const pathname = `generations/${params.projectId}/${params.generationId}.${extension}`;

  const provider = resolveStorageProvider();
  if (provider === 'cloudflare-r2') {
    return uploadToR2({
      pathname,
      contentType: decoded.mimeType,
      buffer: decoded.buffer,
    });
  }

  if (provider === 'vercel-blob') {
    return uploadToVercelBlob({
      pathname,
      contentType: decoded.mimeType,
      buffer: decoded.buffer,
    });
  }

  throw new Error(
    'No storage provider configured. Set Cloudflare R2 vars or BLOB_READ_WRITE_TOKEN.'
  );
}

export async function uploadOriginalImage(params: {
  projectId: string;
  fileName: string;
  contentType: string;
  buffer: Buffer;
}): Promise<UploadedBlob> {
  const extension = inferExtension(params.contentType);
  const timestamp = Date.now();
  const sanitizedFileName = params.fileName.replace(/[^a-zA-Z0-9.-]/g, '_').slice(0, 50);
  const pathname = `originals/${params.projectId}/${timestamp}-${sanitizedFileName}`;

  const provider = resolveStorageProvider();
  if (provider === 'cloudflare-r2') {
    return uploadToR2({
      pathname,
      contentType: params.contentType,
      buffer: params.buffer,
    });
  }

  if (provider === 'vercel-blob') {
    return uploadToVercelBlob({
      pathname,
      contentType: params.contentType,
      buffer: params.buffer,
    });
  }

  throw new Error(
    'No storage provider configured. Set Cloudflare R2 vars or BLOB_READ_WRITE_TOKEN.'
  );
}

