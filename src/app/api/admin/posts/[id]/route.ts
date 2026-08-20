import { NextRequest } from 'next/server';
import { err, ok } from '@/lib/api';
import { requireAdmin } from '@/lib/auth/require';
import { audit } from '@/lib/audit';
import {
  contentErrorResponse,
  normalizeContentRequest,
  toUpdateContentPostInput,
  updateContentPostRequestSchema,
} from '@/lib/content-input';
import { getContentRepository } from '@/lib/content-repository';
import { getClientIp, getUserAgent } from '@/lib/req';

export async function GET(_req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  try {
    const auth = await requireAdmin();
    if ('response' in auth) return auth.response;
    const post = await (await getContentRepository()).getAdminPostById((await ctx.params).id);
    if (!post) return err('NOT_FOUND', 'Article not found.', 404);
    return ok({ ...post, tagIds: post.tags.map((tag) => tag.id) });
  } catch (error) {
    return contentErrorResponse(error);
  }
}

export async function PATCH(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  try {
    const auth = await requireAdmin();
    if ('response' in auth) return auth.response;
    const id = (await ctx.params).id;
    const input = toUpdateContentPostInput(
      updateContentPostRequestSchema.parse(
        normalizeContentRequest((await req.json().catch(() => null)) as unknown),
      ),
    );
    const post = await (await getContentRepository()).updatePost(id, input);
    if (!post) return err('NOT_FOUND', 'Article not found.', 404);
    await audit({
      actorId: auth.user.id,
      action: 'post.update',
      target: id,
      detail: { status: post.status },
      ip: getClientIp(req),
      ua: getUserAgent(req),
    });
    return ok({ id: post.id, post });
  } catch (error) {
    return contentErrorResponse(error);
  }
}

export async function DELETE(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  try {
    const auth = await requireAdmin();
    if ('response' in auth) return auth.response;
    const id = (await ctx.params).id;
    const deleted = await (await getContentRepository()).deletePostPermanently(id);
    if (!deleted) return err('NOT_FOUND', 'Article not found.', 404);
    await audit({
      actorId: auth.user.id,
      action: 'post.delete',
      target: id,
      ip: getClientIp(req),
      ua: getUserAgent(req),
    });
    return ok({ id });
  } catch (error) {
    return contentErrorResponse(error);
  }
}
