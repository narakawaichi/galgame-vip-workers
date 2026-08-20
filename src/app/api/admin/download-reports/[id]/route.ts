import type { NextRequest } from 'next/server';
import { z } from 'zod';
import { err, errorResponse, ok } from '@/lib/api';
import { requireAdmin } from '@/lib/auth/require';
import { getD1Database } from '@/lib/cloudflare/runtime';

export const dynamic = 'force-dynamic';

const patchSchema = z.object({ resolved: z.boolean() });

export async function PATCH(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const access = await requireAdmin();
    if ('response' in access) return access.response;
    const id = (await context.params).id?.trim();
    if (!id) return err('BAD_REQUEST', '缺少记录 ID', 400);
    const input = patchSchema.parse(await req.json().catch(() => ({})));
    const db = await getD1Database();
    const now = new Date().toISOString();
    const result = await db
      .prepare(
        `UPDATE download_reports
         SET resolved = ?, resolved_by = ?, resolved_at = ?, updated_at = ?
         WHERE id = ?`,
      )
      .bind(
        input.resolved ? 1 : 0,
        input.resolved ? access.user.id : null,
        input.resolved ? now : null,
        now,
        id,
      )
      .run();
    if (Number(result.meta.changes ?? 0) === 0) return err('NOT_FOUND', '记录不存在', 404);
    return ok({ id, resolved: input.resolved, resolvedAt: input.resolved ? now : null });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE(_req: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const access = await requireAdmin();
    if ('response' in access) return access.response;
    const id = (await context.params).id?.trim();
    if (!id) return err('BAD_REQUEST', '缺少记录 ID', 400);
    const result = await (await getD1Database())
      .prepare('DELETE FROM download_reports WHERE id = ?')
      .bind(id)
      .run();
    if (Number(result.meta.changes ?? 0) === 0) return err('NOT_FOUND', '记录不存在', 404);
    return ok({ deleted: true });
  } catch (error) {
    return errorResponse(error);
  }
}
