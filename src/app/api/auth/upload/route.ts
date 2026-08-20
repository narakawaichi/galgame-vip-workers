import { NextRequest } from 'next/server';
import { audit } from '@/lib/audit';
import { requireUser } from '@/lib/auth/require';
import { err, errorResponse, ok } from '@/lib/api';
import { createR2MediaAsset } from '@/lib/media-repository';
import { getClientIp, getUserAgent } from '@/lib/req';
import { getR2MediaConfig } from '@/lib/r2-media';
import { verifyUploadMime } from '@/lib/upload-validate';

const ALLOWED_MIME = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'image/avif']);
const PROFILE_UPLOAD_MAX_BYTES = 5 * 1024 * 1024;

export async function POST(req: NextRequest) {
  try {
    const access = await requireUser();
    if ('response' in access) return access.response;
    if (!req.headers.get('content-type')?.includes('multipart/form-data')) {
      return err('VALIDATION', '需要 multipart/form-data 上传', 400);
    }
    const form = await req.formData();
    const file = form.get('file');
    if (!(file instanceof File)) return err('VALIDATION', '缺少 file 字段', 400);

    const config = await getR2MediaConfig();
    const limit = Math.min(PROFILE_UPLOAD_MAX_BYTES, config.maxUploadBytes);
    if (file.size > limit) return err('PAYLOAD_TOO_LARGE', '头像或背景图片不能超过 5MB', 413);
    const body = await file.arrayBuffer();
    const mimeCheck = verifyUploadMime({
      bytes: new Uint8Array(body),
      declaredMime: file.type || 'application/octet-stream',
      allowed: ALLOWED_MIME,
    });
    if (!mimeCheck.ok) return err('VALIDATION', mimeCheck.message, 415);

    const media = await createR2MediaAsset({
      body,
      originalName: file.name || 'profile-image',
      mime: mimeCheck.mime,
      byteSize: file.size,
      uploaderId: access.user.id,
    });
    await audit({
      actorId: access.user.id,
      action: 'profile.upload',
      target: media.id,
      detail: { mime: media.mime, size: media.size, name: media.originalName },
      ip: getClientIp(req),
      ua: getUserAgent(req),
    });
    return ok({ url: media.url, mediaId: media.id, size: media.size, mime: media.mime });
  } catch (error) {
    return errorResponse(error);
  }
}
