import { NextRequest } from 'next/server';
import { err, ok } from '@/lib/api';
import { requireAdmin } from '@/lib/auth/require';
import { audit } from '@/lib/audit';
import {
  contentErrorResponse,
  normalizeCategoryRequest,
  updateCategoryRequestSchema,
} from '@/lib/content-input';
import { getContentRepository } from '@/lib/content-repository';
import { getClientIp, getUserAgent } from '@/lib/req';

export async function PATCH(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  try {
    const auth = await requireAdmin();
    if ('response' in auth) return auth.response;
    const id = (await ctx.params).id;
    const category = await (
      await getContentRepository()
    ).updateCategory(
      id,
      updateCategoryRequestSchema.parse(
        normalizeCategoryRequest((await req.json().catch(() => null)) as unknown),
      ),
    );
    if (!category) return err('NOT_FOUND', 'Category not found.', 404);
    await audit({
      actorId: auth.user.id,
      action: 'category.update',
      target: id,
      ip: getClientIp(req),
      ua: getUserAgent(req),
    });
    return ok(category);
  } catch (error) {
    return contentErrorResponse(error);
  }
}

export async function DELETE(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  try {
    const auth = await requireAdmin();
    if ('response' in auth) return auth.response;
    const id = (await ctx.params).id;
    const deleted = await (await getContentRepository()).deleteCategory(id);
    if (!deleted) return err('NOT_FOUND', 'Category not found.', 404);
    await audit({
      actorId: auth.user.id,
      action: 'category.delete',
      target: id,
      ip: getClientIp(req),
      ua: getUserAgent(req),
    });
    return ok({ id });
  } catch (error) {
    return contentErrorResponse(error);
  }
}
