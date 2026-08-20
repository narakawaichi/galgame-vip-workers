import { NextRequest } from 'next/server';
import { ok, err, errorResponse } from '@/lib/api';
import { requireAdmin, requireSuperAdmin } from '@/lib/auth/require';
import { hashPassword } from '@/lib/auth/password';
import { adminUserCreateSchema } from '@/lib/validators';
import { audit } from '@/lib/audit';
import { getClientIp, getUserAgent } from '@/lib/req';
import { readBulkDeleteIdsWithConfirmation } from '@/lib/bulk-delete';
import {
  countSuperAdmins,
  createAdminUser,
  deleteUsers,
  findUsersByIds,
  listAdminUsers,
} from '@/lib/user-repository';

export async function GET(req: NextRequest) {
  try {
    const access = await requireAdmin();
    if ('response' in access) return access.response;
    const url = new URL(req.url);
    const page = Math.max(1, Number(url.searchParams.get('page') || 1));
    const pageSize = Math.min(100, Math.max(1, Number(url.searchParams.get('pageSize') || 20)));
    return ok(
      await listAdminUsers({
        role: url.searchParams.get('role'),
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

export async function POST(req: NextRequest) {
  try {
    const access = await requireSuperAdmin();
    if ('response' in access) return access.response;
    const data = adminUserCreateSchema.parse((await req.json().catch(() => null)) as unknown);
    const user = await createAdminUser({
      username: data.username,
      displayName: data.displayName,
      email: data.email,
      passwordHash: await hashPassword(data.password),
      role: data.role,
    });
    await audit({
      actorId: access.user.id,
      action: 'user.create',
      target: user.id,
      detail: { role: user.role },
      ip: getClientIp(req),
      ua: getUserAgent(req),
    });
    return ok(user);
  } catch (error) {
    if (isUniqueUserError(error)) return err('CONFLICT', uniqueUserMessage(error), 409);
    return errorResponse(error);
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const access = await requireSuperAdmin();
    if ('response' in access) return access.response;
    const { ids, confirmed } = await readBulkDeleteIdsWithConfirmation(req);
    if (ids.includes(access.user.id)) return err('CONFLICT', '不能删除当前登录账户', 409);
    const targets = await findUsersByIds(ids);
    if (!targets.length) return ok({ deleted: 0, requested: ids.length });
    if (targets.length > 20 && !confirmed)
      return err('CONFIRM_REQUIRED', '一次删除超过 20 个用户时需要确认', 409);
    const superAdmins = targets.filter((target) => target.role === 'SUPER_ADMIN').length;
    if (superAdmins && (await countSuperAdmins()) - superAdmins < 1) {
      return err('CONFLICT', '至少需保留一名超级管理员', 409);
    }
    const deleted = await deleteUsers(targets.map((target) => target.id));
    await audit({
      actorId: access.user.id,
      action: 'user.batch-delete',
      target: `count=${deleted}`,
      detail: { ids: targets.map((target) => target.id), deleted },
      ip: getClientIp(req),
      ua: getUserAgent(req),
    });
    return ok({ deleted, requested: ids.length });
  } catch (error) {
    if (isForeignKeyError(error))
      return err('CONFLICT', '该用户仍有关联内容，需先处理其文章后再删除', 409);
    return errorResponse(error);
  }
}

function isUniqueUserError(error: unknown): boolean {
  return (
    error instanceof Error &&
    /unique constraint failed: users\.(username|email)/i.test(error.message)
  );
}

function uniqueUserMessage(error: unknown): string {
  return error instanceof Error && /users\.email/i.test(error.message)
    ? '邮箱已存在'
    : '用户名已存在';
}

function isForeignKeyError(error: unknown): boolean {
  return error instanceof Error && /foreign key constraint failed/i.test(error.message);
}
