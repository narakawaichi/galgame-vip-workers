import { NextRequest } from 'next/server';
import { ok, errorResponse } from '@/lib/api';
import { requireAdmin } from '@/lib/auth/require';
import { audit } from '@/lib/audit';
import { deleteCommentTrees, listAdminComments } from '@/lib/comment-repository';
import { getClientIp, getUserAgent } from '@/lib/req';
import { readBulkDeleteIds } from '@/lib/bulk-delete';

export async function GET(req: NextRequest) {
  try {
    const access = await requireAdmin();
    if ('response' in access) return access.response;
    const url = new URL(req.url);
    const page = Math.max(1, Number(url.searchParams.get('page') || 1));
    const pageSize = Math.min(100, Math.max(1, Number(url.searchParams.get('pageSize') || 20)));
    return ok(
      await listAdminComments({
        status: url.searchParams.get('status'),
        query: url.searchParams.get('q')?.trim() || null,
        page,
        pageSize,
      }),
    );
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const access = await requireAdmin();
    if ('response' in access) return access.response;
    const ids = await readBulkDeleteIds(req);
    const removed = await deleteCommentTrees(ids);
    await audit({
      actorId: access.user.id,
      action: 'comment.batch-delete',
      target: `count=${removed}`,
      detail: { ids, deleted: removed },
      ip: getClientIp(req),
      ua: getUserAgent(req),
    });
    return ok({ deleted: removed, requested: ids.length });
  } catch (error) {
    return errorResponse(error);
  }
}
