import { err } from '@/lib/api';
import { CurrentUser, getCurrentUser } from './session';
import type { Role } from './types';

/** 角色权重：USER < ADMIN < SUPER_ADMIN */
const RANK: Record<Role, number> = {
  USER: 1,
  ADMIN: 2,
  SUPER_ADMIN: 3,
};

export function hasRole(user: { role: Role }, min: Role): boolean {
  return RANK[user.role] >= RANK[min];
}

/** 用户已登录（任意角色，含 USER） */
export async function requireUser(): Promise<{ user: CurrentUser } | { response: Response }> {
  const user = await getCurrentUser();
  if (!user) {
    return { response: err('UNAUTHENTICATED', '未登录或会话已过期', 401) };
  }
  return { user };
}

/** 至少 ADMIN 角色 */
export async function requireAdmin(): Promise<{ user: CurrentUser } | { response: Response }> {
  const r = await requireUser();
  if ('response' in r) return r;
  if (!hasRole(r.user, 'ADMIN')) {
    return { response: err('FORBIDDEN', '没有访问该资源的权限', 403) };
  }
  return r;
}

/** 必须是 SUPER_ADMIN */
export async function requireSuperAdmin(): Promise<{ user: CurrentUser } | { response: Response }> {
  const r = await requireUser();
  if ('response' in r) return r;
  if (!hasRole(r.user, 'SUPER_ADMIN')) {
    return { response: err('FORBIDDEN', '仅超级管理员可执行此操作', 403) };
  }
  return r;
}
