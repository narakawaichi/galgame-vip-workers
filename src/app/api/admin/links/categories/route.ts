import { NextRequest } from 'next/server';
import { err, errorResponse, ok } from '@/lib/api';
import { requireAdmin } from '@/lib/auth/require';
import {
  createFriendLinkCategory,
  deleteFriendLinkCategory,
  listFriendLinkCategories,
} from '@/lib/friend-links-repository';
import { friendLinkCategoryUpsertSchema } from '@/lib/validators';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const access = await requireAdmin();
    if ('response' in access) return access.response;
    return ok({ items: await listFriendLinkCategories() });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const access = await requireAdmin();
    if ('response' in access) return access.response;
    const input = friendLinkCategoryUpsertSchema.parse(await req.json().catch(() => null));
    const category = await createFriendLinkCategory(input);
    return category ? ok(category) : err('CREATE_FAILED', '分类创建失败', 500);
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const access = await requireAdmin();
    if ('response' in access) return access.response;
    const body = (await req.json().catch(() => null)) as { id?: string } | null;
    const id = typeof body?.id === 'string' ? body.id.trim() : '';
    if (!id) return err('VALIDATION_ERROR', '分类 id 必填', 400);
    const deleted = await deleteFriendLinkCategory(id);
    return deleted ? ok({ id }) : err('NOT_FOUND', '分类不存在或不可删除', 404);
  } catch (error) {
    return errorResponse(error);
  }
}
