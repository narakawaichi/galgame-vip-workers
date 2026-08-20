import { NextRequest } from 'next/server';
import { ok, err, errorResponse } from '@/lib/api';
import { hasRole, requireAdmin, requireSuperAdmin } from '@/lib/auth/require';
import { hashPassword } from '@/lib/auth/password';
import { adminUserUpdateSchema } from '@/lib/validators';
import { audit } from '@/lib/audit';
import { getClientIp, getUserAgent } from '@/lib/req';
import { countSuperAdmins, deleteUser, getUserById, updateAdminUser } from '@/lib/user-repository';

export async function PATCH(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  try {
    const access = await requireAdmin();
    if ('response' in access) return access.response;
    const { id } = await ctx.params;
    const target = await getUserById(id);
    if (!target) return err('NOT_FOUND', '用户不存在', 404);
    const data = adminUserUpdateSchema.parse((await req.json().catch(() => null)) as unknown);

    if (target.role === 'SUPER_ADMIN' && !hasRole(access.user, 'SUPER_ADMIN')) {
      return err('FORBIDDEN', '无权修改超级管理员', 403);
    }
    if (data.role !== undefined && data.role !== target.role) {
      if (!hasRole(access.user, 'SUPER_ADMIN'))
        return err('FORBIDDEN', '仅超级管理员可调整角色', 403);
      if (
        target.role === 'SUPER_ADMIN' &&
        data.role !== 'SUPER_ADMIN' &&
        (await countSuperAdmins()) <= 1
      ) {
        return err('CONFLICT', '至少需保留一名超级管理员', 409);
      }
    }
    if (id === access.user.id && data.status && data.status !== 'ACTIVE') {
      return err('CONFLICT', '不能封禁或暂停当前登录账户', 409);
    }

    const passwordHash = data.password ? await hashPassword(data.password) : undefined;
    const user = await updateAdminUser(id, {
      displayName: data.displayName,
      email: data.email,
      role: data.role,
      status: data.status,
      passwordHash,
      mustChangePwd: passwordHash ? (data.mustChangePwd ?? true) : data.mustChangePwd,
      avatarUrl: data.avatarUrl,
      bannerUrl: data.bannerUrl,
      bio: data.bio,
      allowNsfw: data.allowNsfw,
    });
    if (!user) return err('NOT_FOUND', '用户不存在', 404);
    await audit({
      actorId: access.user.id,
      action: 'user.update',
      target: id,
      detail: { ...data, password: data.password ? '[redacted]' : undefined },
      ip: getClientIp(req),
      ua: getUserAgent(req),
    });
    return ok(user);
  } catch (error) {
    if (error instanceof Error && /unique constraint failed: users\.email/i.test(error.message)) {
      return err('CONFLICT', '邮箱已存在', 409);
    }
    return errorResponse(error);
  }
}

export async function DELETE(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  try {
    const access = await requireSuperAdmin();
    if ('response' in access) return access.response;
    const { id } = await ctx.params;
    if (access.user.id === id) return err('CONFLICT', '不能删除当前登录账户', 409);
    const target = await getUserById(id);
    if (!target) return err('NOT_FOUND', '用户不存在', 404);
    if (target.role === 'SUPER_ADMIN' && (await countSuperAdmins()) <= 1) {
      return err('CONFLICT', '至少需保留一名超级管理员', 409);
    }
    if (!(await deleteUser(id))) return err('NOT_FOUND', '用户不存在', 404);
    await audit({
      actorId: access.user.id,
      action: 'user.delete',
      target: id,
      ip: getClientIp(req),
      ua: getUserAgent(req),
    });
    return ok({ id });
  } catch (error) {
    if (error instanceof Error && /foreign key constraint failed/i.test(error.message)) {
      return err('CONFLICT', '该用户仍有关联内容，需先处理其文章后再删除', 409);
    }
    return errorResponse(error);
  }
}
