import { NextRequest } from 'next/server';
import { ok, err, errorResponse } from '@/lib/api';
import { getCurrentUser } from '@/lib/auth/session';
import { audit } from '@/lib/audit';
import {
  createPostComment,
  findComment,
  findPublishedPostForComments,
  getCommentSettings,
  listPublicPostComments,
} from '@/lib/comment-repository';
import { notifyCommentCreated } from '@/lib/comment-notify';
import { getClientIp, getUserAgent } from '@/lib/req';
import { commentCreateSchema } from '@/lib/validators';

export async function GET(_req: NextRequest, ctx: { params: Promise<{ slug: string }> }) {
  try {
    const post = await findPublishedPostForComments((await ctx.params).slug);
    if (!post || post.status !== 'PUBLISHED') return err('NOT_FOUND', '文章不存在', 404);

    const me = await getCurrentUser();
    const isPostAuthor = me?.id === post.authorId;
    const isAdmin = me?.role === 'ADMIN' || me?.role === 'SUPER_ADMIN';
    const canSeeAllPrivate = isPostAuthor || isAdmin;
    const items = (await listPublicPostComments(post.id))
      .filter((comment) => !comment.isPrivate || canSeeAllPrivate || comment.authorId === me?.id)
      .map((comment) => ({ ...comment, isPostAuthor: comment.authorId === post.authorId }));

    return ok({
      items,
      meta: {
        postAuthorId: post.authorId,
        viewer: me ? { id: me.id, role: me.role, isPostAuthor, isAdmin } : null,
      },
    });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(req: NextRequest, ctx: { params: Promise<{ slug: string }> }) {
  try {
    const me = await getCurrentUser();
    const settings = await getCommentSettings();
    if (!settings.enabled) return err('FORBIDDEN', '评论功能已关闭', 403);
    if (settings.requireLogin && !me) return err('UNAUTHENTICATED', '请先登录后再评论', 401);

    const post = await findPublishedPostForComments((await ctx.params).slug);
    if (!post || post.status !== 'PUBLISHED') return err('NOT_FOUND', '文章不存在', 404);
    if (!post.allowComments) return err('FORBIDDEN', '本文章已关闭评论', 403);

    const body = (await req.json().catch(() => null)) as unknown;
    const data = commentCreateSchema.parse({ ...((body as object) ?? {}), postId: post.id });
    if (data.parentId) {
      const parent = await findComment(data.parentId);
      if (!parent || parent.postId !== post.id) return err('VALIDATION', '父评论不存在或不属于当前文章', 400);
      if (parent.status !== 'APPROVED') return err('VALIDATION', '不能回复未公开的评论', 400);
    }

    const comment = await createPostComment({
      postId: post.id,
      authorId: me?.id ?? null,
      parentId: data.parentId ?? null,
      content: data.content,
      status: settings.auditMode === 'MANUAL' ? 'PENDING' : 'APPROVED',
      ip: getClientIp(req),
      userAgent: getUserAgent(req),
    });
    if (me) {
      await audit({
        actorId: me.id,
        action: 'comment.create',
        target: comment.id,
        ip: getClientIp(req),
        ua: getUserAgent(req),
      });
    }
    await notifyCommentCreated({ commentId: comment.id });
    return ok({ ...comment, isPostAuthor: comment.authorId === post.authorId });
  } catch (error) {
    return errorResponse(error);
  }
}
