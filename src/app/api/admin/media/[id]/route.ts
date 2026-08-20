import { NextRequest } from 'next/server';
import { z } from 'zod';
import { audit } from '@/lib/audit';
import { requireAdmin } from '@/lib/auth/require';
import { err, errorResponse, ok } from '@/lib/api';
import {
  deleteMediaAsset,
  MediaStorageDeleteError,
  updateMediaAsset,
} from '@/lib/media-repository';
import { getClientIp, getUserAgent } from '@/lib/req';

const patchSchema = z.object({
  alt: z.string().trim().max(500).nullable().optional(),
  title: z.string().trim().max(200).nullable().optional(),
});

function decodeRouteId(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

export async function PATCH(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  try {
    const access = await requireAdmin();
    if ('response' in access) return access.response;
    const data = patchSchema.parse((await req.json().catch(() => null)) as unknown);
    const id = decodeRouteId((await ctx.params).id);
    const updated = await updateMediaAsset(id, {
      ...(data.alt !== undefined ? { alt: data.alt || null } : {}),
      ...(data.title !== undefined ? { title: data.title || null } : {}),
    });
    if (!updated) return err('NOT_FOUND', '媒体不存在', 404);
    await audit({
      actorId: access.user.id,
      action: 'media.update',
      target: id,
      detail: { alt: updated.alt, title: updated.title },
      ip: getClientIp(req),
      ua: getUserAgent(req),
    });
    return ok(updated);
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  try {
    const access = await requireAdmin();
    if ('response' in access) return access.response;
    const id = decodeRouteId((await ctx.params).id);
    const result = await deleteMediaAsset(id);
    if (!result.deleted) return err('NOT_FOUND', '媒体不存在', 404);
    await audit({
      actorId: access.user.id,
      action: 'media.delete',
      target: id,
      ip: getClientIp(req),
      ua: getUserAgent(req),
    });
    return ok({ id, storageDeleted: result.storageDeleted });
  } catch (error) {
    if (error instanceof MediaStorageDeleteError) {
      return err('STORAGE_DELETE_FAILED', error.message, 502);
    }
    return errorResponse(error);
  }
}
