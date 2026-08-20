import { NextRequest } from 'next/server';
import { err, ok } from '@/lib/api';
import { requireAdmin } from '@/lib/auth/require';
import { audit } from '@/lib/audit';
import { contentErrorResponse, updateTagRequestSchema } from '@/lib/content-input';
import { getContentRepository } from '@/lib/content-repository';
import { getClientIp, getUserAgent } from '@/lib/req';

export async function PATCH(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  try {
    const auth = await requireAdmin();
    if ('response' in auth) return auth.response;
    const id = (await ctx.params).id;
    const tag = await (
      await getContentRepository()
    ).updateTag(id, updateTagRequestSchema.parse((await req.json().catch(() => null)) as unknown));
    if (!tag) return err('NOT_FOUND', 'Tag not found.', 404);
    await audit({
      actorId: auth.user.id,
      action: 'tag.update',
      target: id,
      ip: getClientIp(req),
      ua: getUserAgent(req),
    });
    return ok(tag);
  } catch (error) {
    return contentErrorResponse(error);
  }
}

export async function DELETE(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  try {
    const auth = await requireAdmin();
    if ('response' in auth) return auth.response;
    const id = (await ctx.params).id;
    const deleted = await (await getContentRepository()).deleteTag(id);
    if (!deleted) return err('NOT_FOUND', 'Tag not found.', 404);
    await audit({
      actorId: auth.user.id,
      action: 'tag.delete',
      target: id,
      ip: getClientIp(req),
      ua: getUserAgent(req),
    });
    return ok({ id });
  } catch (error) {
    return contentErrorResponse(error);
  }
}
