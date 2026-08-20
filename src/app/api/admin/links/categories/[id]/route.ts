import { NextRequest } from 'next/server';
import { err, errorResponse, ok } from '@/lib/api';
import { requireAdmin } from '@/lib/auth/require';
import { updateFriendLinkCategory } from '@/lib/friend-links-repository';
import { friendLinkCategoryUpsertSchema } from '@/lib/validators';

export const dynamic = 'force-dynamic';

export async function PATCH(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const access = await requireAdmin();
    if ('response' in access) return access.response;
    const input = friendLinkCategoryUpsertSchema
      .partial()
      .parse(await req.json().catch(() => null));
    const category = await updateFriendLinkCategory((await context.params).id, input);
    return category ? ok(category) : err('NOT_FOUND', '分类不存在', 404);
  } catch (error) {
    return errorResponse(error);
  }
}
