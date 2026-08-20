import { getD1Database, getMediaBucket } from '@/lib/cloudflare/runtime';

const DEFAULT_CACHE_CONTROL = 'public, max-age=31536000, immutable';
const DEFAULT_UPLOAD_PREFIX = 'uploads/';

export type R2ServeMode = 'WORKER' | 'PUBLIC_DOMAIN';

export interface R2MediaConfig {
  bucketBinding: string;
  publicBaseUrl: string | null;
  uploadPrefix: string;
  maxUploadBytes: number;
  allowedMime: string[];
  defaultCacheControl: string;
  serveMode: R2ServeMode;
}

interface R2MediaConfigRow {
  bucket_binding: string;
  public_base_url: string | null;
  upload_prefix: string;
  max_upload_bytes: number;
  allowed_mime_json: string;
  default_cache_control: string;
  serve_mode: R2ServeMode;
}

function cleanPrefix(prefix: string | null | undefined): string {
  const normalized = (prefix || DEFAULT_UPLOAD_PREFIX)
    .replace(/\\/g, '/')
    .replace(/^\/+/, '')
    .replace(/\/{2,}/g, '/');
  return normalized.endsWith('/') ? normalized : `${normalized}/`;
}

function parseMimeList(value: string): string[] {
  try {
    const list = JSON.parse(value) as unknown;
    return Array.isArray(list)
      ? list.filter((item): item is string => typeof item === 'string' && item.length > 0)
      : [];
  } catch {
    return [];
  }
}

/** Read the singleton R2 policy. This intentionally contains no S3 credentials. */
export async function getR2MediaConfig(): Promise<R2MediaConfig> {
  const db = await getD1Database();
  const row = await db
    .prepare(
      `SELECT bucket_binding, public_base_url, upload_prefix, max_upload_bytes,
        allowed_mime_json, default_cache_control, serve_mode
       FROM r2_media_config WHERE id = 1`,
    )
    .first<R2MediaConfigRow>();

  if (!row) {
    // The migration seeds this row. The fallback keeps a freshly-created local
    // D1 database usable while the migration is being applied.
    return {
      bucketBinding: 'MEDIA_BUCKET',
      publicBaseUrl: null,
      uploadPrefix: DEFAULT_UPLOAD_PREFIX,
      maxUploadBytes: 50 * 1024 * 1024,
      allowedMime: [],
      defaultCacheControl: DEFAULT_CACHE_CONTROL,
      serveMode: 'WORKER',
    };
  }

  return {
    bucketBinding: row.bucket_binding,
    publicBaseUrl: normalizePublicBaseUrl(row.public_base_url),
    uploadPrefix: cleanPrefix(row.upload_prefix),
    maxUploadBytes: row.max_upload_bytes,
    allowedMime: parseMimeList(row.allowed_mime_json),
    defaultCacheControl: row.default_cache_control || DEFAULT_CACHE_CONTROL,
    serveMode: row.serve_mode,
  };
}

export function normalizeObjectKey(value: string): string | null {
  const decoded = (() => {
    try {
      return decodeURIComponent(value);
    } catch {
      return null;
    }
  })();
  if (!decoded || decoded.length > 1024 || decoded.includes('\\') || decoded.startsWith('/'))
    return null;
  const segments = decoded.split('/');
  if (
    segments.some(
      (segment) => !segment || segment === '.' || segment === '..' || segment.includes('\0'),
    )
  ) {
    return null;
  }
  return segments.join('/');
}

function normalizePublicBaseUrl(value: string | null): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
    return url.toString().replace(/\/$/, '');
  } catch {
    return null;
  }
}

function encodeObjectKey(key: string): string {
  return key.split('/').map(encodeURIComponent).join('/');
}

/** Resolve an object to the stable first-party URL or an explicitly configured public R2 domain. */
export function r2MediaUrl(
  key: string,
  config: Pick<R2MediaConfig, 'publicBaseUrl' | 'serveMode'>,
): string {
  const encodedKey = encodeObjectKey(key);
  if (config.serveMode === 'PUBLIC_DOMAIN' && config.publicBaseUrl) {
    return `${config.publicBaseUrl}/${encodedKey}`;
  }
  return `/media/${encodedKey}`;
}

export function generateR2ObjectKey(originalName: string, prefix = DEFAULT_UPLOAD_PREFIX): string {
  const extension = originalName
    .slice(originalName.lastIndexOf('.'))
    .toLowerCase()
    .replace(/[^a-z0-9.]/g, '')
    .slice(0, 12);
  const now = new Date();
  const month = String(now.getUTCMonth() + 1).padStart(2, '0');
  const bytes = new Uint8Array(12);
  crypto.getRandomValues(bytes);
  const token = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  return `${cleanPrefix(prefix)}${now.getUTCFullYear()}/${month}/${token}${extension}`;
}

export interface PutR2ObjectInput {
  key: string;
  body: ArrayBuffer | ArrayBufferView | ReadableStream;
  contentType: string;
  filename: string;
  cacheControl?: string;
}

export async function putR2Object(input: PutR2ObjectInput) {
  const key = normalizeObjectKey(input.key);
  if (!key) throw new Error('无效的 R2 对象键');
  const bucket = await getMediaBucket();
  const object = await bucket.put(key, input.body, {
    httpMetadata: {
      contentType: input.contentType,
      contentDisposition: `inline; filename*=UTF-8''${encodeURIComponent(input.filename)}`,
      cacheControl: input.cacheControl || DEFAULT_CACHE_CONTROL,
    },
  });
  if (!object) throw new Error('R2 未返回已写入对象');
  return { key, etag: object.etag, version: object.version };
}

export async function readR2Object(
  key: string,
  options?: R2GetOptions,
): Promise<R2ObjectBody | null> {
  const safeKey = normalizeObjectKey(key);
  return safeKey ? (await getMediaBucket()).get(safeKey, options) : null;
}

/** Read object metadata without downloading the object body. */
export async function headR2Object(key: string): Promise<R2Object | null> {
  const safeKey = normalizeObjectKey(key);
  return safeKey ? (await getMediaBucket()).head(safeKey) : null;
}

/**
 * List objects in the bound bucket. R2 returns at most 1,000 objects per call;
 * callers can continue with the returned cursor when `truncated` is true.
 */
export async function listR2Objects(options?: {
  prefix?: string;
  cursor?: string;
  limit?: number;
  include?: ('httpMetadata' | 'customMetadata')[];
}): Promise<R2Objects> {
  const prefix = options?.prefix
    ?.replace(/\\/g, '/')
    .replace(/^\/+/, '')
    .replace(/\/{2,}/g, '/');
  const listOptions: R2ListOptions = {
    limit: Math.min(1000, Math.max(1, Math.floor(options?.limit ?? 1000))),
    include: options?.include ?? ['httpMetadata', 'customMetadata'],
  };
  if (prefix) listOptions.prefix = prefix;
  if (options?.cursor) listOptions.cursor = options.cursor;
  return (await getMediaBucket()).list(listOptions);
}

export async function deleteR2Object(key: string): Promise<void> {
  const safeKey = normalizeObjectKey(key);
  if (!safeKey) throw new Error('无效的 R2 对象键');
  await (await getMediaBucket()).delete(safeKey);
}

export async function probeR2Media(): Promise<
  { ok: true; durationMs: number } | { ok: false; error: string }
> {
  const startedAt = Date.now();
  const key = `__probe/${crypto.randomUUID()}.txt`;
  try {
    await putR2Object({
      key,
      body: new TextEncoder().encode('galgame-vip-r2-probe'),
      contentType: 'text/plain',
      filename: 'probe.txt',
    });
    const object = await readR2Object(key);
    if (!object) throw new Error('R2 写入后无法读取探针对象');
    await deleteR2Object(key);
    return { ok: true, durationMs: Date.now() - startedAt };
  } catch (error) {
    try {
      await deleteR2Object(key);
    } catch {
      // A failed probe cleanup must not hide the primary failure.
    }
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
}
