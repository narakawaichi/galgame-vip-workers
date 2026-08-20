import { NextRequest } from 'next/server';
import { ok, err, errorResponse } from '@/lib/api';
import { requireAdmin } from '@/lib/auth/require';
import { audit } from '@/lib/audit';
import { pageUpsertSchema } from '@/lib/validators';
import { sanitizePostHtml } from '@/lib/sanitize';
import { getClientIp, getUserAgent } from '@/lib/req';
import { readBulkDeleteIds } from '@/lib/bulk-delete';
import {
  createPage,
  deletePages,
  findPageBySlug,
  listAdminPages,
} from '@/lib/pages-menus-repository';

export const dynamic = 'force-dynamic';

/**
 * 页面列表
 * GET /api/admin/pages?status=&q=&page=&pageSize=
 */
export async function GET(req: NextRequest) {
  try {
    const r = await requireAdmin();
    if ('response' in r) return r.response;
    const u = new URL(req.url);
    const status = u.searchParams.get('status') || undefined;
    const q = u.searchParams.get('q')?.trim();
    const page = Math.max(1, Number(u.searchParams.get('page') || 1));
    const pageSize = Math.min(100, Math.max(1, Number(u.searchParams.get('pageSize') || 20)));

    return ok(await listAdminPages({ status, query: q, page, pageSize }));
  } catch (e) {
    return errorResponse(e);
  }
}

/**
 * 新建页面
 * POST /api/admin/pages
 */
export async function POST(req: NextRequest) {
  try {
    const r = await requireAdmin();
    if ('response' in r) return r.response;
    const body = (await req.json().catch(() => null)) as unknown;
    const data = pageUpsertSchema.parse(body);

    const dup = await findPageBySlug(data.slug);
    if (dup) return err('CONFLICT', 'slug 已被使用', 409);

    const created = await createPage(
      { ...data, contentHtml: sanitizePostHtml(data.contentHtml) },
      r.user.id,
    );
    await audit({
      actorId: r.user.id,
      action: 'page.create',
      target: created.id,
      ip: getClientIp(req),
      ua: getUserAgent(req),
    });
    return ok(created);
  } catch (e) {
    return errorResponse(e);
  }
}

/**
 * 批量删除页面
 * DELETE /api/admin/pages   body: { ids: string[] }
 */
export async function DELETE(req: NextRequest) {
  try {
    const r = await requireAdmin();
    if ('response' in r) return r.response;

    const ids = await readBulkDeleteIds(req);
    const deleted = await deletePages(ids);

    await audit({
      actorId: r.user.id,
      action: 'page.batch-delete',
      target: `count=${deleted}`,
      detail: { ids, deleted },
      ip: getClientIp(req),
      ua: getUserAgent(req),
    });

    return ok({ deleted, requested: ids.length });
  } catch (e) {
    return errorResponse(e);
  }
}
