import { getD1Database } from '@/lib/cloudflare/runtime';
import {
  deleteR2Object,
  generateR2ObjectKey,
  getR2MediaConfig,
  headR2Object,
  listR2Objects,
  putR2Object,
  r2MediaUrl,
} from '@/lib/r2-media';

export type MediaKind = 'IMAGE' | 'VIDEO' | 'AUDIO' | 'FILE';
export type MediaDriver = 'R2' | 'URL';

export interface MediaAssetDto {
  id: string;
  url: string;
  filename: string;
  originalName: string;
  mime: string;
  size: number;
  width: number | null;
  height: number | null;
  alt: string | null;
  title: string | null;
  driver: MediaDriver;
  objectKey: string;
  createdAt: string;
  uploader: { displayName: string } | null;
}

interface MediaRow {
  id: string;
  filename: string;
  original_name: string;
  mime_type: string;
  byte_size: number;
  width: number | null;
  height: number | null;
  alt_text: string | null;
  title: string | null;
  object_key: string;
  public_url: string | null;
  storage_driver: string;
  metadata_json: string | null;
  created_at: string;
  uploader_name: string | null;
}

function mediaKindForMime(mime: string): MediaKind {
  if (mime.startsWith('image/')) return 'IMAGE';
  if (mime.startsWith('video/')) return 'VIDEO';
  if (mime.startsWith('audio/')) return 'AUDIO';
  return 'FILE';
}

async function mapMedia(
  row: MediaRow,
  config?: Awaited<ReturnType<typeof getR2MediaConfig>>,
): Promise<MediaAssetDto> {
  const resolvedConfig = config ?? (await getR2MediaConfig());
  const external = row.storage_driver === 'URL' || hasExternalSource(row.metadata_json);
  return {
    id: row.id,
    url: external ? row.public_url || row.object_key : r2MediaUrl(row.object_key, resolvedConfig),
    filename: row.filename,
    originalName: row.original_name,
    mime: row.mime_type,
    size: row.byte_size,
    width: row.width,
    height: row.height,
    alt: row.alt_text,
    title: row.title,
    driver: external ? 'URL' : 'R2',
    objectKey: row.object_key,
    createdAt: row.created_at,
    uploader: row.uploader_name ? { displayName: row.uploader_name } : null,
  };
}

interface ListedR2Object {
  key: string;
  size: number;
  etag: string;
  uploaded: Date;
  httpMetadata?: R2HTTPMetadata;
  customMetadata?: Record<string, string>;
}

function r2MediaObjectId(objectKey: string): string {
  return `r2:${encodeURIComponent(objectKey)}`;
}

function decodeR2MediaObjectId(value: string): string | null {
  if (!value.startsWith('r2:')) return null;
  try {
    const decoded = decodeURIComponent(value.slice(3));
    return decoded && decoded.length <= 1024 ? decoded : null;
  } catch {
    return null;
  }
}

function objectBasename(objectKey: string): string {
  const name = objectKey.split('/').filter(Boolean).pop();
  return name || objectKey;
}

function inferMimeType(filename: string): string {
  const extension = filename.split(/[?#]/, 1)[0].split('.').pop()?.toLowerCase();
  const mimeByExtension: Record<string, string> = {
    avif: 'image/avif',
    bmp: 'image/bmp',
    gif: 'image/gif',
    heic: 'image/heic',
    heif: 'image/heif',
    jpeg: 'image/jpeg',
    jpg: 'image/jpeg',
    png: 'image/png',
    svg: 'image/svg+xml',
    tif: 'image/tiff',
    tiff: 'image/tiff',
    webp: 'image/webp',
    m4a: 'audio/mp4',
    mp3: 'audio/mpeg',
    oga: 'audio/ogg',
    ogg: 'audio/ogg',
    wav: 'audio/wav',
    flac: 'audio/flac',
    m3u8: 'application/vnd.apple.mpegurl',
    mov: 'video/quicktime',
    mkv: 'video/x-matroska',
    mp4: 'video/mp4',
    webm: 'video/webm',
    avi: 'video/x-msvideo',
    pdf: 'application/pdf',
    zip: 'application/zip',
    rar: 'application/vnd.rar',
    '7z': 'application/x-7z-compressed',
    gz: 'application/gzip',
    tar: 'application/x-tar',
  };
  return (extension && mimeByExtension[extension]) || 'application/octet-stream';
}

function mapR2Object(
  object: ListedR2Object,
  row: MediaRow | null,
  config: Awaited<ReturnType<typeof getR2MediaConfig>>,
): MediaAssetDto {
  const custom = object.customMetadata ?? {};
  const originalName =
    row?.original_name || custom.originalName || custom.filename || objectBasename(object.key);
  const listedMime = object.httpMetadata?.contentType;
  const mime =
    (listedMime && listedMime !== 'application/octet-stream' ? listedMime : null) ||
    row?.mime_type ||
    inferMimeType(originalName);
  return {
    id: row?.id ?? r2MediaObjectId(object.key),
    url: r2MediaUrl(object.key, config),
    filename: row?.filename || object.key,
    originalName,
    mime,
    size: object.size,
    width: row?.width ?? null,
    height: row?.height ?? null,
    alt: row?.alt_text ?? custom.alt ?? null,
    title: row?.title ?? custom.title ?? null,
    driver: 'R2',
    objectKey: object.key,
    createdAt: row?.created_at || object.uploaded.toISOString(),
    uploader: row?.uploader_name ? { displayName: row.uploader_name } : null,
  };
}

function matchesMediaKind(mime: string, kind?: 'image' | 'video' | 'audio' | 'document'): boolean {
  if (!kind) return true;
  if (kind === 'image') return mime.startsWith('image/');
  if (kind === 'video') return mime.startsWith('video/');
  if (kind === 'audio') return mime.startsWith('audio/');
  return mime === 'application/pdf';
}

function containsQuery(media: MediaAssetDto, query: string): boolean {
  if (!query) return true;
  const needle = query.toLocaleLowerCase();
  return (
    media.originalName.toLocaleLowerCase().includes(needle) ||
    media.filename.toLocaleLowerCase().includes(needle) ||
    media.objectKey.toLocaleLowerCase().includes(needle)
  );
}

function hasExternalSource(value: string | null): boolean {
  if (!value) return false;
  try {
    const parsed = JSON.parse(value) as unknown;
    return (
      typeof parsed === 'object' &&
      parsed !== null &&
      'source' in parsed &&
      (parsed as { source?: unknown }).source === 'external'
    );
  } catch {
    return false;
  }
}

/**
 * Accept an absolute HTTP(S) image URL or a same-site path. This value is
 * stored as metadata only; the Worker never fetches an arbitrary remote URL.
 */
export function normalizeImageUrl(value: string | null | undefined): string | null {
  const input = value?.trim() ?? '';
  if (!input) return null;
  if (input.startsWith('/') && !input.startsWith('//')) return input;
  try {
    const parsed = new URL(input);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

function isUnresolvedInternalPath(value: string): boolean {
  return value.startsWith('/media/') || value.startsWith('/uploads/');
}

function externalFilename(url: string): string {
  try {
    const pathname = new URL(url, 'https://galgame.vip').pathname;
    const name = pathname.split('/').filter(Boolean).pop();
    return (name || 'external-image').slice(0, 255);
  } catch {
    return 'external-image';
  }
}

function externalMime(url: string): string {
  const pathname = url.split(/[?#]/, 1)[0].toLowerCase();
  if (pathname.endsWith('.png')) return 'image/png';
  if (pathname.endsWith('.webp')) return 'image/webp';
  if (pathname.endsWith('.gif')) return 'image/gif';
  if (pathname.endsWith('.svg') || pathname.endsWith('.svgz')) return 'image/svg+xml';
  if (pathname.endsWith('.avif')) return 'image/avif';
  if (pathname.endsWith('.jpg') || pathname.endsWith('.jpeg')) return 'image/jpeg';
  return 'image/*';
}

/** Create a lightweight media row for a URL without downloading it to R2. */
export async function createExternalImageAsset(input: {
  url: string;
  uploaderId?: string | null;
}): Promise<string> {
  const url = normalizeImageUrl(input.url);
  if (!url) throw new Error('图片 URL 必须是 http(s) 地址或 / 开头的站内路径');
  if (isUnresolvedInternalPath(url)) {
    throw new Error('该站内媒体地址不存在，请重新上传或填写完整图片 URL');
  }

  const db = await getD1Database();
  const existing = await db
    .prepare(
      `SELECT id FROM media_assets
       WHERE public_url = ? AND deleted_at IS NULL AND media_kind = 'IMAGE'
       LIMIT 1`,
    )
    .bind(url)
    .first<{ id: string }>();
  if (existing) return existing.id;

  const config = await getR2MediaConfig();
  const id = crypto.randomUUID();
  const objectKey = `external/${id}`;
  const filename = externalFilename(url);
  await db
    .prepare(
      `INSERT INTO media_assets (
         id, filename, original_name, media_kind, mime_type, byte_size,
         width, height, storage_driver, r2_bucket, object_key, public_url,
         etag, alt_text, title, metadata_json, uploader_id, created_at
       ) VALUES (?, ?, ?, 'IMAGE', ?, 0, NULL, NULL, 'URL', ?, ?, ?, NULL, NULL, NULL, ?, ?, ?)`,
    )
    .bind(
      id,
      filename,
      filename,
      externalMime(url),
      config.bucketBinding,
      objectKey,
      url,
      JSON.stringify({ source: 'external' }),
      input.uploaderId ?? null,
      new Date().toISOString(),
    )
    .run();
  return id;
}

/** Resolve a user-entered image URL to an existing or virtual media row. */
export async function resolveImageMediaId(
  value: string | null | undefined,
  uploaderId?: string | null,
): Promise<string | null> {
  const input = value?.trim() ?? '';
  if (!input) return null;
  const normalized = normalizeImageUrl(input);
  if (!normalized) throw new Error('图片 URL 必须是 http(s) 地址或 / 开头的站内路径');
  const existing = await findR2MediaIdByUrl(normalized);
  if (existing) return existing;
  return createExternalImageAsset({ url: normalized, uploaderId });
}

export async function createR2MediaAsset(input: {
  body: ArrayBuffer | Uint8Array;
  originalName: string;
  mime: string;
  byteSize: number;
  uploaderId: string;
  width?: number | null;
  height?: number | null;
  title?: string | null;
  alt?: string | null;
}) {
  const config = await getR2MediaConfig();
  if (input.byteSize > config.maxUploadBytes) {
    throw new Error(`文件超过 ${(config.maxUploadBytes / 1024 / 1024).toFixed(0)}MB 上传限制`);
  }
  if (config.allowedMime.length > 0 && !config.allowedMime.includes(input.mime)) {
    throw new Error(`当前 R2 策略不允许 ${input.mime} 类型`);
  }

  const id = crypto.randomUUID();
  const objectKey = generateR2ObjectKey(input.originalName, config.uploadPrefix);
  const upload = await putR2Object({
    key: objectKey,
    body: input.body,
    contentType: input.mime,
    filename: input.originalName,
    cacheControl: config.defaultCacheControl,
  });

  try {
    const db = await getD1Database();
    const publicUrl = r2MediaUrl(objectKey, config);
    await db
      .prepare(
        `INSERT INTO media_assets (
           id, filename, original_name, media_kind, mime_type, byte_size,
           width, height, storage_driver, r2_bucket, object_key, public_url,
           etag, alt_text, title, uploader_id, created_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'R2', ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        id,
        objectKey,
        input.originalName,
        mediaKindForMime(input.mime),
        input.mime,
        input.byteSize,
        input.width ?? null,
        input.height ?? null,
        config.bucketBinding,
        objectKey,
        publicUrl,
        upload.etag,
        input.alt ?? null,
        input.title ?? null,
        input.uploaderId,
        new Date().toISOString(),
      )
      .run();

    const row = await findMediaAsset(id);
    if (!row) throw new Error('媒体元数据写入后无法读取');
    return row;
  } catch (error) {
    await deleteR2Object(objectKey).catch(() => {});
    throw error;
  }
}

export async function findMediaAsset(id: string): Promise<MediaAssetDto | null> {
  const db = await getD1Database();
  const row = await db
    .prepare(
      `SELECT media.id, media.filename, media.original_name, media.mime_type,
              media.byte_size, media.width, media.height, media.alt_text, media.title,
              media.object_key, media.public_url, media.storage_driver, media.metadata_json,
              media.created_at,
              uploader.display_name AS uploader_name
       FROM media_assets AS media
       LEFT JOIN users AS uploader ON uploader.id = media.uploader_id
       WHERE media.id = ? AND media.deleted_at IS NULL`,
    )
    .bind(id)
    .first<MediaRow>();
  return row ? mapMedia(row) : null;
}

/**
 * Resolve a URL emitted by the R2 media API back to its D1 media row.  Profile
 * and site settings store foreign keys, never arbitrary remote image URLs.
 */
export async function findR2MediaIdByUrl(value: string | null | undefined): Promise<string | null> {
  if (!value) return null;

  let objectKey: string | null = null;
  try {
    const url = new URL(value, 'https://galgame.vip');
    const match = url.pathname.match(/^\/(?:media|uploads)\/(.+)$/);
    if (match) {
      objectKey = match[1]
        .split('/')
        .map((segment) => decodeURIComponent(segment))
        .join('/');
    }
  } catch {
    return null;
  }

  const db = await getD1Database();
  const row = await db
    .prepare(
      `SELECT id
       FROM media_assets
       WHERE deleted_at IS NULL
         AND (public_url = ? OR (? IS NOT NULL AND object_key = ?))
       LIMIT 1`,
    )
    .bind(value, objectKey, objectKey)
    .first<{ id: string }>();
  return row?.id ?? null;
}

export async function listMediaAssets(input: {
  query?: string;
  kind?: 'image' | 'video' | 'audio' | 'document';
  page: number;
  pageSize: number;
}) {
  const db = await getD1Database();
  const page = Math.max(1, input.page);
  const pageSize = Math.min(100, Math.max(1, input.pageSize));

  const objects: ListedR2Object[] = [];
  let cursor: string | undefined;
  const seenCursors = new Set<string>();
  do {
    const listed = await listR2Objects({
      cursor,
      limit: 1000,
      include: ['httpMetadata', 'customMetadata'],
    });
    objects.push(...(listed.objects as ListedR2Object[]));
    if (!listed.truncated) break;
    if (!listed.cursor || seenCursors.has(listed.cursor)) break;
    seenCursors.add(listed.cursor);
    cursor = listed.cursor;
  } while (cursor);

  // R2 is authoritative. D1 contributes optional editable metadata only for
  // active R2 rows; URL-backed records and stale/missing objects never enter
  // this map and therefore cannot appear in the media library.
  const keys = objects.map((object) => object.key).filter((key) => !key.startsWith('__probe/'));
  const metadataByKey = new Map<string, MediaRow>();
  for (let offset = 0; offset < keys.length; offset += 90) {
    const chunk = keys.slice(offset, offset + 90);
    if (!chunk.length) continue;
    const placeholders = chunk.map(() => '?').join(', ');
    const result = await db
      .prepare(
        `SELECT media.id, media.filename, media.original_name, media.mime_type,
                media.byte_size, media.width, media.height, media.alt_text, media.title,
                media.object_key, media.public_url, media.storage_driver, media.metadata_json,
                media.created_at,
                uploader.display_name AS uploader_name
         FROM media_assets AS media
         LEFT JOIN users AS uploader ON uploader.id = media.uploader_id
         WHERE media.deleted_at IS NULL
           AND media.storage_driver = 'R2'
           AND media.object_key IN (${placeholders})`,
      )
      .bind(...chunk)
      .all<MediaRow>();
    for (const row of result.results) metadataByKey.set(row.object_key, row);
  }

  const config = await getR2MediaConfig();
  const query = input.query?.trim() || '';
  const filtered = objects
    .filter((object) => !object.key.startsWith('__probe/'))
    .map((object) => mapR2Object(object, metadataByKey.get(object.key) ?? null, config))
    .filter((media) => matchesMediaKind(media.mime, input.kind))
    .filter((media) => containsQuery(media, query))
    .sort((left, right) => {
      const rightTime = Date.parse(right.createdAt);
      const leftTime = Date.parse(left.createdAt);
      return (
        (Number.isFinite(rightTime) ? rightTime : 0) - (Number.isFinite(leftTime) ? leftTime : 0)
      );
    });

  const total = filtered.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const safePage = Math.min(page, totalPages);
  const start = (safePage - 1) * pageSize;
  return {
    items: filtered.slice(start, start + pageSize),
    total,
    page: safePage,
    pageSize,
  };
}

async function ensureR2MetadataRow(
  object: ListedR2Object,
  config: Awaited<ReturnType<typeof getR2MediaConfig>>,
): Promise<string> {
  const db = await getD1Database();
  const originalName =
    object.customMetadata?.originalName ||
    object.customMetadata?.filename ||
    objectBasename(object.key);
  const mime = object.httpMetadata?.contentType || inferMimeType(originalName);
  const existing = await db
    .prepare('SELECT id FROM media_assets WHERE object_key = ? LIMIT 1')
    .bind(object.key)
    .first<{ id: string }>();

  if (existing) {
    await db
      .prepare(
        `UPDATE media_assets
         SET filename = ?, original_name = ?, media_kind = ?, mime_type = ?,
             byte_size = ?, storage_driver = 'R2', r2_bucket = ?, public_url = ?,
             etag = ?, deleted_at = NULL
         WHERE id = ?`,
      )
      .bind(
        object.key,
        originalName,
        mediaKindForMime(mime),
        mime,
        object.size,
        config.bucketBinding,
        r2MediaUrl(object.key, config),
        object.etag,
        existing.id,
      )
      .run();
    return existing.id;
  }

  const id = crypto.randomUUID();
  await db
    .prepare(
      `INSERT INTO media_assets (
         id, filename, original_name, media_kind, mime_type, byte_size,
         width, height, storage_driver, r2_bucket, object_key, public_url,
         etag, metadata_json, uploader_id, created_at
       ) VALUES (?, ?, ?, ?, ?, ?, NULL, NULL, 'R2', ?, ?, ?, ?, '{}', NULL, ?)`,
    )
    .bind(
      id,
      object.key,
      originalName,
      mediaKindForMime(mime),
      mime,
      object.size,
      config.bucketBinding,
      object.key,
      r2MediaUrl(object.key, config),
      object.etag,
      object.uploaded.toISOString(),
    )
    .run();
  return id;
}

export async function updateMediaAsset(
  id: string,
  patch: { alt?: string | null; title?: string | null },
): Promise<MediaAssetDto | null> {
  const syntheticKey = decodeR2MediaObjectId(id);
  if (syntheticKey) {
    const object = await headR2Object(syntheticKey);
    if (!object) return null;
    const config = await getR2MediaConfig();
    const metadataId = await ensureR2MetadataRow(
      {
        key: syntheticKey,
        size: object.size,
        etag: object.etag,
        uploaded: object.uploaded,
        httpMetadata: object.httpMetadata,
        customMetadata: object.customMetadata,
      },
      config,
    );
    const updated: MediaAssetDto | null = await updateMediaAsset(metadataId, patch);
    return updated
      ? {
          ...updated,
          id,
          objectKey: syntheticKey,
          url: r2MediaUrl(syntheticKey, config),
        }
      : null;
  }

  const db = await getD1Database();
  const sets: string[] = [];
  const values: (string | null)[] = [];
  if (patch.alt !== undefined) {
    sets.push('alt_text = ?');
    values.push(patch.alt);
  }
  if (patch.title !== undefined) {
    sets.push('title = ?');
    values.push(patch.title);
  }
  if (sets.length === 0) return findMediaAsset(id);
  await db
    .prepare(`UPDATE media_assets SET ${sets.join(', ')} WHERE id = ? AND deleted_at IS NULL`)
    .bind(...values, id)
    .run();
  return findMediaAsset(id);
}

export interface DeleteMediaAssetResult {
  deleted: boolean;
  storageDeleted: boolean;
}

export class MediaStorageDeleteError extends Error {
  readonly name = 'MediaStorageDeleteError';
}

/**
 * Delete the R2 object before hiding its metadata row. R2 deletes are
 * idempotent, so retrying a half-finished delete is safe. If R2 fails, leave
 * the D1 record active so the user can retry instead of reporting a false
 * success and leaking an unreachable object.
 */
export async function deleteMediaAsset(id: string): Promise<DeleteMediaAssetResult> {
  const syntheticKey = decodeR2MediaObjectId(id);
  if (syntheticKey) {
    const object = await headR2Object(syntheticKey);
    if (!object) return { deleted: false, storageDeleted: false };
    try {
      await deleteR2Object(syntheticKey);
    } catch (error) {
      console.error('[media] R2 object deletion failed', { id, objectKey: syntheticKey, error });
      const detail = error instanceof Error ? error.message : String(error);
      throw new MediaStorageDeleteError(`R2 文件删除失败，媒体记录未移除：${detail}`);
    }
    return { deleted: true, storageDeleted: true };
  }

  const db = await getD1Database();
  const row = await db
    .prepare(
      'SELECT object_key, storage_driver FROM media_assets WHERE id = ? AND deleted_at IS NULL',
    )
    .bind(id)
    .first<{ object_key: string; storage_driver: string }>();
  if (!row) return { deleted: false, storageDeleted: false };

  if (row.storage_driver !== 'URL') {
    try {
      await deleteR2Object(row.object_key);
    } catch (error) {
      console.error('[media] R2 object deletion failed', { id, objectKey: row.object_key, error });
      const detail = error instanceof Error ? error.message : String(error);
      throw new MediaStorageDeleteError(`R2 文件删除失败，媒体记录未移除：${detail}`);
    }
  }
  await db
    .prepare('UPDATE media_assets SET deleted_at = ? WHERE id = ?')
    .bind(new Date().toISOString(), id)
    .run();
  return { deleted: true, storageDeleted: true };
}
