import { NextRequest } from 'next/server';
import { ok, err, errorResponse } from '@/lib/api';
import { requireAdmin } from '@/lib/auth/require';
import { commentModerateSchema } from '@/lib/validators';
import { deleteCommentTree, findComment, updateComment } from '@/lib/comment-repository';
import { notifyCommentCreated } from '@/lib/comment-notify';
import { audit } from '@/lib/audit';
import { getClientIp, getUserAgent } from '@/lib/req';

export async function PATCH(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  try {
    const access = await requireAdmin();
    if ('response' in access) return access.response;
    const { id } = await ctx.params;
    const before = await findComment(id);
    if (!before) return err('NOT_FOUND', '评论不存在', 404);
    const data = commentModerateSchema.parse((await req.json().catch(() => null)) as unknown);
    const comment = await updateComment(id, { status: data.status });
    if (!comment) return err('NOT_FOUND', '评论不存在', 404);
    await audit({
      actorId: access.user.id,
      action: 'comment.moderate',
      target: comment.id,
      detail: { from: before.status, to: comment.status },
      ip: getClientIp(req),
      ua: getUserAgent(req),
    });
    if (before.status === 'PENDING' && comment.status === 'APPROVED') {
      await notifyCommentCreated({ commentId: comment.id });
    }
    return ok(comment);
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  try {
    const access = await requireAdmin();
    if ('response' in access) return access.response;
    const { id } = await ctx.params;
    const removed = await deleteCommentTree(id);
    await audit({
      actorId: access.user.id,
      action: 'comment.delete',
      target: id,
      detail: { removed },
      ip: getClientIp(req),
      ua: getUserAgent(req),
    });
    return ok({ id, removed });
  } catch (error) {
    return errorResponse(error);
  }
}
