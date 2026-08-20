import { NextRequest } from 'next/server';
import { ok, errorResponse } from '@/lib/api';
import { requireAdmin } from '@/lib/auth/require';
import { menuUpsertSchema } from '@/lib/validators';
import { audit } from '@/lib/audit';
import { getClientIp, getUserAgent } from '@/lib/req';
import { listAdminMenus, replaceMenu } from '@/lib/pages-menus-repository';

export async function GET() {
  try {
    const r = await requireAdmin();
    if ('response' in r) return r.response;
    return ok({ items: await listAdminMenus() });
  } catch (e) {
    return errorResponse(e);
  }
}

/** 整套菜单覆盖式更新（按 location 写入） */
export async function PUT(req: NextRequest) {
  try {
    const r = await requireAdmin();
    if ('response' in r) return r.response;
    const body = (await req.json().catch(() => null)) as unknown;
    const data = menuUpsertSchema.parse(body);

    await replaceMenu(data);

    await audit({
      actorId: r.user.id,
      action: 'menu.update',
      target: data.location,
      ip: getClientIp(req),
      ua: getUserAgent(req),
    });

    return ok({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}
