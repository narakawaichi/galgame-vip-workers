import { NextRequest } from 'next/server';
import { ok, err, errorResponse } from '@/lib/api';
import { getCurrentUser } from '@/lib/auth/session';
import { audit } from '@/lib/audit';
import { deleteCommentTree, findCommentWithPostOwner, updateComment } from '@/lib/comment-repository';
import { notifyCommentCreated } from '@/lib/comment-notify';
import { getClientIp, getUserAgent } from '@/lib/req';
import { commentUpdateSchema } from '@/lib/validators';

export const dynamic = 'force-dynamic';

export async function PATCH(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  try {
    const me = await getCurrentUser();
    if (!me) return err('UNAUTHENTICATED', '请先登录', 401);
    const data = commentUpdateSchema.parse((await req.json().catch(() => null)) as unknown);
    const target = await findCommentWithPostOwner((await ctx.params).id);
    if (!target) return err('NOT_FOUND', '评论不存在', 404);

    const isAuthor = target.comment.authorId === me.id;
    const isPostAuthor = target.postAuthorId === me.id;
    const isAdmin = me.role === 'ADMIN' || me.role === 'SUPER_ADMIN';
    if (data.content !== undefined && !isAuthor) return err('FORBIDDEN', '仅评论作者可编辑', 403);
    if (data.isPrivate !== undefined && !(isAuthor || isPostAuthor || isAdmin)) return err('FORBIDDEN', '无权限修改私密状态', 403);
    if (data.pinned !== undefined && !(isPostAuthor || isAdmin)) return err('FORBIDDEN', '仅文章作者或管理员可置顶', 403);
    if (data.status !== undefined && !(isPostAuthor || isAdmin)) return err('FORBIDDEN', '仅文章作者或管理员可驳回', 403);

    const updated = await updateComment(target.comment.id, data);
    if (!updated) return err('NOT_FOUND', '评论不存在', 404);
    if (target.comment.status === 'PENDING' && updated.status === 'APPROVED') {
      await notifyCommentCreated({ commentId: updated.id });
    }
    await audit({
      actorId: me.id,
      action: 'comment.update',
      target: updated.id,
      detail: { fields: Object.keys(data) },
      ip: getClientIp(req),
      ua: getUserAgent(req),
    });
    return ok({ ...updated, isPostAuthor: updated.authorId === target.postAuthorId });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  try {
    const me = await getCurrentUser();
    if (!me) return err('UNAUTHENTICATED', '请先登录', 401);
    const target = await findCommentWithPostOwner((await ctx.params).id);
    if (!target) return err('NOT_FOUND', '评论不存在', 404);
    const allowed =
      target.comment.authorId === me.id ||
      target.postAuthorId === me.id ||
      me.role === 'ADMIN' ||
      me.role === 'SUPER_ADMIN';
    if (!allowed) return err('FORBIDDEN', '无权限删除该评论', 403);

    const removed = await deleteCommentTree(target.comment.id);
    await audit({
      actorId: me.id,
      action: 'comment.delete',
      target: target.comment.id,
      detail: { removed },
      ip: getClientIp(req),
      ua: getUserAgent(req),
    });
    return ok({ id: target.comment.id, removed });
  } catch (error) {
    return errorResponse(error);
  }
}
