/**
 * 后台 LayoutBlock 管理 API（按 scope 隔离）
 *
 *   GET  /api/admin/layout/:scope                列出全部块（含禁用），按 sort 升序
 *   POST /api/admin/layout/:scope                新增块；body 同 layoutBlockUpsertSchema，
 *                                                插入到末尾（sort = max+10）
 *   PATCH /api/admin/layout/:scope?sort=1        批量调整顺序；body 为 layoutBlockSortSchema
 *
 * 单块的 PATCH/DELETE 在 [id]/route.ts 中实现。
 */
import { NextRequest } from 'next/server';
import { requireAdmin } from '@/lib/auth/require';
import { ok, err, errorResponse } from '@/lib/api';
import {
  createLayoutBlock,
  getAllLayoutBlocks,
  reorderLayoutBlocks,
  sanitizeBlockConfigForWrite,
} from '@/lib/layout/server';
import { layoutBlockSortSchema, layoutBlockUpsertSchema } from '@/lib/validators';

/** scope 仅允许字母数字 + 短横线，最长 64 字符；防止误传任意字符串污染表 */
function checkScope(s: string) {
  return /^[a-z0-9][a-z0-9_-]{0,63}$/i.test(s);
}

export async function GET(_req: NextRequest, ctx: { params: Promise<{ scope: string }> }) {
  try {
    const r = await requireAdmin();
    if ('response' in r) return r.response;
    const { scope } = await ctx.params;
    if (!checkScope(scope)) return err('BAD_REQUEST', 'scope 非法', 400);
    const items = await getAllLayoutBlocks(scope);
    return ok({ items });
  } catch (e) {
    return errorResponse(e);
  }
}

export async function POST(req: NextRequest, ctx: { params: Promise<{ scope: string }> }) {
  try {
    const r = await requireAdmin();
    if ('response' in r) return r.response;
    const { scope } = await ctx.params;
    if (!checkScope(scope)) return err('BAD_REQUEST', 'scope 非法', 400);

    const body = await req.json();
    const parsed = layoutBlockUpsertSchema.safeParse(body);
    if (!parsed.success) {
      return err('VALIDATION', parsed.error.errors[0]?.message ?? '参数验证失败', 422);
    }

    const data = parsed.data;
    const cleaned = sanitizeBlockConfigForWrite(data.type, data.config);

    // 查当前 max(sort)，新块插到末尾
    const id = await createLayoutBlock({
      scope,
      type: data.type,
      enabled: data.enabled,
      config: cleaned,
      style: data.style,
    });
    return ok({ id });
  } catch (e) {
    return errorResponse(e);
  }
}

export async function PATCH(req: NextRequest, ctx: { params: Promise<{ scope: string }> }) {
  try {
    const r = await requireAdmin();
    if ('response' in r) return r.response;
    const { scope } = await ctx.params;
    if (!checkScope(scope)) return err('BAD_REQUEST', 'scope 非法', 400);

    const body = await req.json();
    const parsed = layoutBlockSortSchema.safeParse(body);
    if (!parsed.success) {
      return err('VALIDATION', parsed.error.errors[0]?.message ?? '参数验证失败', 422);
    }

    // 一次事务内更新；只更新属于该 scope 的块
    const updated = await reorderLayoutBlocks(scope, parsed.data.items);
    return ok({ updated });
  } catch (e) {
    return errorResponse(e);
  }
}
