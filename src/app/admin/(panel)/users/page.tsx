import { getCurrentUser } from '@/lib/auth/session';
import { listAdminUsers } from '@/lib/user-repository';
import { UsersClient } from './users-client';

export const dynamic = 'force-dynamic';
export const metadata = { title: '用户管理' };

export default async function UsersAdminPage() {
  const [me, result] = await Promise.all([
    getCurrentUser(),
    listAdminUsers({ page: 1, pageSize: 200 }),
  ]);
  return (
    <UsersClient
      isSuperAdmin={me?.role === 'SUPER_ADMIN'}
      currentUserId={me?.id ?? ''}
      initial={result.items.map((user) => ({
        id: user.id,
        numericId: user.numericId,
        username: user.username,
        displayName: user.displayName,
        email: user.email,
        role: user.role,
        status: user.status,
        avatarUrl: user.avatarUrl,
        lastLoginAt: user.lastLoginAt,
        createdAt: user.createdAt,
      }))}
    />
  );
}
