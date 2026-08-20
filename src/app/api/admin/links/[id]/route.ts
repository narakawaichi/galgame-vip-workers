import { NextRequest } from 'next/server';
import { errorResponse, ok, err } from '@/lib/api';
import { requireAdmin } from '@/lib/auth/require';
import { friendLinkUpsertSchema } from '@/lib/validators';
import {
  deleteFriendLink,
  findFriendLinkCategory,
  updateFriendLink,
} from '@/lib/friend-links-repository';

export const dynamic = 'force-dynamic';

export async function PATCH(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const access = await requireAdmin();
    if ('response' in access) return access.response;
    const input = friendLinkUpsertSchema.partial().parse(await req.json().catch(() => null));
    let normalized = input;
    if (input.category !== undefined) {
      const category = await findFriendLinkCategory(input.category);
      if (!category) return err('VALIDATION_ERROR', '请选择有效的友情链接分类', 400);
      normalized = { ...input, category: category.name };
    }
    const link = await updateFriendLink((await context.params).id, normalized);
    return link ? ok(link) : err('NOT_FOUND', '友链不存在', 404);
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE(_req: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const access = await requireAdmin();
    if ('response' in access) return access.response;
    const id = (await context.params).id;
    const deleted = await deleteFriendLink(id);
    return deleted ? ok({ id }) : err('NOT_FOUND', '友链不存在', 404);
  } catch (error) {
    return errorResponse(error);
  }
}
