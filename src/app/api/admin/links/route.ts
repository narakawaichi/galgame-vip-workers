import { NextRequest } from 'next/server';
import { err, errorResponse, ok } from '@/lib/api';
import { requireAdmin } from '@/lib/auth/require';
import { readBulkDeleteIds } from '@/lib/bulk-delete';
import { friendLinkUpsertSchema } from '@/lib/validators';
import {
  createFriendLink,
  deleteFriendLinks,
  findFriendLinkCategory,
  listAdminFriendLinks,
  type FriendLinkStatus,
} from '@/lib/friend-links-repository';

export const dynamic = 'force-dynamic';

function statusParam(value: string | null): FriendLinkStatus | undefined {
  if (!value) return undefined;
  return value === 'PENDING' || value === 'APPROVED' || value === 'REJECTED' ? value : undefined;
}

export async function GET(req: NextRequest) {
  try {
    const access = await requireAdmin();
    if ('response' in access) return access.response;
    return ok({
      items: await listAdminFriendLinks(statusParam(new URL(req.url).searchParams.get('status'))),
    });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const access = await requireAdmin();
    if ('response' in access) return access.response;
    const input = friendLinkUpsertSchema.parse(await req.json().catch(() => null));
    const category = await findFriendLinkCategory(input.category);
    if (!category) return err('VALIDATION_ERROR', '请选择有效的友情链接分类', 400);
    const link = await createFriendLink({ ...input, category: category.name });
    return ok(link);
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const access = await requireAdmin();
    if ('response' in access) return access.response;
    const ids = await readBulkDeleteIds(req);
    return ok({ deleted: await deleteFriendLinks(ids), requested: ids.length });
  } catch (error) {
    return errorResponse(error);
  }
}
