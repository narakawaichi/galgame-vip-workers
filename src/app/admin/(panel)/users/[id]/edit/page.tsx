import { notFound, redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/auth/session';
import { hasRole } from '@/lib/auth/require';
import { getUserProfile } from '@/lib/user-repository';
import { UserEditClient } from './edit-client';

export const dynamic = 'force-dynamic';
export const metadata = { title: '编辑用户' };

export default async function EditUserPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const me = await getCurrentUser();
  if (!me || !hasRole(me, 'ADMIN')) redirect('/login?redirect=/admin/dashboard');
  const user = await getUserProfile(id);
  if (!user) notFound();
  return (
    <UserEditClient
      isSelf={me.id === user.id}
      isSuperAdmin={hasRole(me, 'SUPER_ADMIN')}
      user={{
        id: user.id,
        numericId: user.numericId,
        username: user.username,
        displayName: user.displayName,
        email: user.email,
        avatarUrl: user.avatarUrl,
        bannerUrl: user.bannerUrl,
        bio: user.bio,
        role: user.role,
        status: user.status,
        allowNsfw: user.allowNsfw,
        mustChangePwd: user.mustChangePwd,
        lastLoginAt: user.lastLoginAt,
        lastLoginIp: user.lastLoginIp,
        createdAt: user.createdAt,
        counts: user.counts,
      }}
    />
  );
}
