import { ProfileClient } from './profile-client';
import { getCurrentUser } from '@/lib/auth/session';
import { getD1Database } from '@/lib/cloudflare/runtime';

export const metadata = { title: '个人资料' };
export default async function ProfilePage() {
  const me = await getCurrentUser();
  if (!me) return null;
  const u = await (await getD1Database())
    .prepare('SELECT numeric_id FROM users WHERE id = ?')
    .bind(me.id)
    .first<{ numeric_id: number }>();

  return (
    <ProfileClient
      initialUser={{
        username: me.username,
        numericId: u?.numeric_id ?? 0,
        displayName: me.displayName,
        email: me.email,
        bio: me.bio,
      }}
    />
  );
}
