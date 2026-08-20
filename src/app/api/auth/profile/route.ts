import { NextRequest } from 'next/server';
import { err, errorResponse, ok } from '@/lib/api';
import { requireUser } from '@/lib/auth/require';
import { getCurrentUser } from '@/lib/auth/session';
import { getD1Database } from '@/lib/cloudflare/runtime';
import { audit } from '@/lib/audit';
import { findR2MediaIdByUrl } from '@/lib/media-repository';
import { getClientIp, getUserAgent } from '@/lib/req';
import { updateProfileSchema } from '@/lib/validators';

export async function PATCH(req: NextRequest) {
  try {
    const access = await requireUser();
    if ('response' in access) return access.response;

    const body = (await req.json().catch(() => null)) as unknown;
    const data = updateProfileSchema.parse(body);

    const avatarMediaId =
      data.avatarUrl === undefined ? undefined : await findR2MediaIdByUrl(data.avatarUrl);
    if (data.avatarUrl && !avatarMediaId) {
      return err('VALIDATION', '头像请先上传到媒体库', 400);
    }

    const bannerMediaId =
      data.bannerUrl === undefined ? undefined : await findR2MediaIdByUrl(data.bannerUrl);
    if (data.bannerUrl && !bannerMediaId) {
      return err('VALIDATION', '背景图请先上传到媒体库', 400);
    }

    const updates: string[] = [];
    const values: (string | number | null)[] = [];
    if (data.displayName !== undefined) {
      updates.push('display_name = ?');
      values.push(data.displayName);
    }
    if (data.bio !== undefined) {
      updates.push('bio = ?');
      values.push(data.bio);
    }
    if (data.allowNsfw !== undefined) {
      updates.push('allow_nsfw = ?');
      values.push(data.allowNsfw ? 1 : 0);
    }
    if (data.avatarUrl !== undefined) {
      updates.push('avatar_media_id = ?');
      values.push(avatarMediaId ?? null);
    }
    if (data.bannerUrl !== undefined) {
      updates.push('banner_media_id = ?');
      values.push(bannerMediaId ?? null);
    }

    if (updates.length > 0) {
      updates.push('updated_at = ?');
      values.push(new Date().toISOString());
      const db = await getD1Database();
      await db
        .prepare(`UPDATE users SET ${updates.join(', ')} WHERE id = ? AND status = 'ACTIVE'`)
        .bind(...values, access.user.id)
        .run();
    }

    await audit({
      actorId: access.user.id,
      action: 'auth.profile.update',
      target: access.user.id,
      detail: {
        displayName: data.displayName !== undefined,
        bio: data.bio !== undefined,
        avatar: data.avatarUrl !== undefined,
        banner: data.bannerUrl !== undefined,
        allowNsfw: data.allowNsfw !== undefined,
      },
      ip: getClientIp(req),
      ua: getUserAgent(req),
    });

    return ok(await getCurrentUser());
  } catch (error) {
    return errorResponse(error);
  }
}
