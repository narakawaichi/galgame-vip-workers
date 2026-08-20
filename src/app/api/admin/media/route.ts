import { NextRequest } from 'next/server';
import { audit } from '@/lib/audit';
import { requireAdmin } from '@/lib/auth/require';
import { err, errorResponse, ok } from '@/lib/api';
import { readBulkDeleteIdsWithConfirmation } from '@/lib/bulk-delete';
import { createR2MediaAsset, deleteMediaAsset, listMediaAssets } from '@/lib/media-repository';
import { getClientIp, getUserAgent } from '@/lib/req';
import { getR2MediaConfig } from '@/lib/r2-media';
import { verifyUploadMime } from '@/lib/upload-validate';

const ALLOWED_MIME = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
  'image/svg+xml',
  'image/avif',
  'image/heic',
  'image/heif',
  'image/bmp',
  'image/tiff',
  'image/x-icon',
  'image/vnd.microsoft.icon',
  'video/mp4',
  'video/webm',
  'video/quicktime',
  'video/x-matroska',
  'video/x-msvideo',
  'audio/mpeg',
  'audio/wav',
  'audio/ogg',
  'audio/flac',
  'audio/mp4',
  'audio/x-m4a',
  'audio/aac',
  'application/pdf',
  'application/zip',
  'application/x-rar-compressed',
  'application/vnd.rar',
  'application/x-7z-compressed',
  'application/gzip',
  'application/x-tar',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
]);

export const dynamic = 'force-dynamic';
export async function GET(req: NextRequest) {
  try {
    const access = await requireAdmin();
    if ('response' in access) return access.response;
    const url = new URL(req.url);
    const kind = url.searchParams.get('kind');
    return ok(
      await listMediaAssets({
        query: url.searchParams.get('q')?.trim() || undefined,
        kind:
          kind === 'image' || kind === 'video' || kind === 'audio' || kind === 'document'
            ? kind
            : undefined,
        page: Number(url.searchParams.get('page') || 1),
        pageSize: Number(url.searchParams.get('pageSize') || 24),
      }),
    );
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const access = await requireAdmin();
    if ('response' in access) return access.response;
    if (!req.headers.get('content-type')?.includes('multipart/form-data')) {
      return err('VALIDATION', '需要 multipart/form-data 上传', 400);
    }
    const form = await req.formData();
    const file = form.get('file');
    if (!(file instanceof File)) return err('VALIDATION', '缺少 file 字段', 400);

    const config = await getR2MediaConfig();
    if (file.size > config.maxUploadBytes) {
      return err(
        'PAYLOAD_TOO_LARGE',
        `文件超过 ${(config.maxUploadBytes / 1024 / 1024).toFixed(0)}MB 上传限制`,
        413,
      );
    }
    const body = await file.arrayBuffer();
    const mimeCheck = verifyUploadMime({
      bytes: new Uint8Array(body),
      declaredMime: file.type || 'application/octet-stream',
      allowed: ALLOWED_MIME,
      allowSvg: true,
    });
    if (!mimeCheck.ok) return err('VALIDATION', mimeCheck.message, 415);

    const media = await createR2MediaAsset({
      body,
      originalName: file.name || 'upload',
      mime: mimeCheck.mime,
      byteSize: file.size,
      uploaderId: access.user.id,
    });
    await audit({
      actorId: access.user.id,
      action: 'media.upload',
      target: media.id,
      detail: { mime: media.mime, size: media.size, name: media.originalName },
      ip: getClientIp(req),
      ua: getUserAgent(req),
    });
    return ok(media);
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const access = await requireAdmin();
    if ('response' in access) return access.response;
    const { ids, confirmed } = await readBulkDeleteIdsWithConfirmation(req);
    if (ids.length > 50 && !confirmed) {
      return err('CONFIRM_REQUIRED', '一次删除超过 50 个媒体文件时需要确认', 409);
    }

    const results = await Promise.allSettled(ids.map(deleteMediaAsset));
    const deleted = results.filter(
      (result) => result.status === 'fulfilled' && result.value.deleted,
    ).length;
    const storageFailures = results.flatMap((result, index) =>
      result.status === 'rejected'
        ? [
            {
              id: ids[index],
              message:
                result.reason instanceof Error
                  ? result.reason.message
                  : 'R2 object deletion failed',
            },
          ]
        : [],
    );
    await audit({
      actorId: access.user.id,
      action: 'media.batch-delete',
      target: `count=${deleted}`,
      detail: { ids, deleted, storageFailures: storageFailures.length },
      ip: getClientIp(req),
      ua: getUserAgent(req),
    });
    return ok({ deleted, requested: ids.length, storageFailures });
  } catch (error) {
    return errorResponse(error);
  }
}
