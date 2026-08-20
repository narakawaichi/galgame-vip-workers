/**
 * 单个 LayoutBlock 操作
 *
 *   PATCH  /api/admin/layout/:scope/:id     更新单块（type/enabled/config/style）
 *   DELETE /api/admin/layout/:scope/:id     删除单块
 *
 * 说明：type 字段允许在 PATCH 中变更（视为「换块」），变更时 config/style
 *       仍由 layoutBlockUpsertSchema discriminatedUnion 校验，避免错配。
 */
import { NextRequest } from 'next/server';
import { requireAdmin } from '@/lib/auth/require';
import { ok, err, errorResponse } from '@/lib/api';
import {
  deleteLayoutBlock,
  getAllLayoutBlocks,
  sanitizeBlockConfigForWrite,
  updateLayoutBlock,
} from '@/lib/layout/server';
import { layoutBlockUpsertSchema } from '@/lib/validators';

function checkScope(s: string) {
  return /^[a-z0-9][a-z0-9_-]{0,63}$/i.test(s);
}

export async function PATCH(
  req: NextRequest,
  ctx: { params: Promise<{ scope: string; id: string }> },
) {
  try {
    const r = await requireAdmin();
    if ('response' in r) return r.response;
    const { scope, id } = await ctx.params;
    if (!checkScope(scope)) return err('BAD_REQUEST', 'scope 非法', 400);

    const existing = (await getAllLayoutBlocks(scope)).find((block) => block.id === id);
    if (!existing) {
      return err('NOT_FOUND', '块不存在', 404);
    }

    const body = await req.json();
    const parsed = layoutBlockUpsertSchema.safeParse(body);
    if (!parsed.success) {
      return err('VALIDATION', parsed.error.errors[0]?.message ?? '参数验证失败', 422);
    }
    const data = parsed.data;
    const cleaned = sanitizeBlockConfigForWrite(data.type, data.config);

    const updated = await updateLayoutBlock({
      scope,
      id,
      type: data.type,
      enabled: data.enabled,
      config: cleaned,
      style: data.style,
    });
    if (!updated) return err('NOT_FOUND', '块不存在', 404);
    return ok({ id });
  } catch (e) {
    return errorResponse(e);
  }
}

export async function DELETE(
  _req: NextRequest,
  ctx: { params: Promise<{ scope: string; id: string }> },
) {
  try {
    const r = await requireAdmin();
    if ('response' in r) return r.response;
    const { scope, id } = await ctx.params;
    if (!checkScope(scope)) return err('BAD_REQUEST', 'scope 非法', 400);

    if (!(await deleteLayoutBlock(scope, id))) return err('NOT_FOUND', '块不存在', 404);
    return ok({ deleted: 1 });
  } catch (e) {
    return errorResponse(e);
  }
}
