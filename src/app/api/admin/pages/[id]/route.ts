import { NextRequest } from 'next/server';
import { ok, err, errorResponse } from '@/lib/api';
import { requireAdmin } from '@/lib/auth/require';
import { audit } from '@/lib/audit';
import { pageUpsertSchema } from '@/lib/validators';
import { sanitizePostHtml } from '@/lib/sanitize';
import { getClientIp, getUserAgent } from '@/lib/req';
import {
  deletePage,
  findAdminPage,
  findPageBySlug,
  updatePage,
} from '@/lib/pages-menus-repository';

/**
 * 获取单个页面详情（用于编辑器回填）
 */
export async function GET(_req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  try {
    const r = await requireAdmin();
    if ('response' in r) return r.response;
    const page = await findAdminPage((await ctx.params).id);
    if (!page) return err('NOT_FOUND', '页面不存在', 404);
    return ok(page);
  } catch (e) {
    return errorResponse(e);
  }
}

/**
 * 更新页面（部分字段）
 */
export async function PATCH(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  try {
    const r = await requireAdmin();
    if ('response' in r) return r.response;
    const body = (await req.json().catch(() => null)) as unknown;
    const data = pageUpsertSchema.partial().parse(body);

    const id = (await ctx.params).id;
    const exists = await findAdminPage(id);
    if (!exists) return err('NOT_FOUND', '页面不存在', 404);

    if (data.slug && data.slug !== exists.slug) {
      const dup = await findPageBySlug(data.slug);
      if (dup) return err('CONFLICT', 'slug 已被使用', 409);
    }

    const updated = await updatePage(id, {
      ...data,
      ...(data.contentHtml !== undefined
        ? { contentHtml: sanitizePostHtml(data.contentHtml) }
        : {}),
    });
    if (!updated) return err('NOT_FOUND', '页面不存在', 404);
    await audit({
      actorId: r.user.id,
      action: 'page.update',
      target: updated.id,
      ip: getClientIp(req),
      ua: getUserAgent(req),
    });
    return ok(updated);
  } catch (e) {
    return errorResponse(e);
  }
}

/**
 * 删除页面（硬删除）
 */
export async function DELETE(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  try {
    const r = await requireAdmin();
    if ('response' in r) return r.response;
    const id = (await ctx.params).id;
    if (!(await deletePage(id))) return err('NOT_FOUND', '页面不存在', 404);
    await audit({
      actorId: r.user.id,
      action: 'page.delete',
      target: id,
      ip: getClientIp(req),
      ua: getUserAgent(req),
    });
    return ok({ id });
  } catch (e) {
    return errorResponse(e);
  }
}
