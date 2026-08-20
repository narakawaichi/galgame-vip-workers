import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { AuthShell } from '@/components/public/auth-shell';
import { RegisterForm } from '@/components/public/register-form';
import { getD1Database } from '@/lib/cloudflare/runtime';
import { getSitePublic } from '@/lib/site';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: '注册' };

export default async function RegisterPage() {
  // A fresh deployment must go through the first-admin flow before ordinary
  // registration is exposed. Redirecting to setup makes the reason explicit
  // instead of sending the user back to a login page with no next step.
  try {
    const db = await getD1Database();
    const row = await db.prepare('SELECT COUNT(*) AS count FROM users').first<{ count: number }>();
    if ((row?.count ?? 0) === 0) redirect('/setup');
  } catch {
    // Keep the existing site-setting guard as the fallback when D1 is unavailable.
  }
  const site = await getSitePublic();
  if (!site.enableRegister) {
    redirect('/login?msg=register-disabled');
  }
  return (
    <AuthShell
      variant="register"
      title="创建账户"
      subtitle="加入 Galgame VIP，开始收藏属于你的瞬间"
    >
      <RegisterForm needEmailVerify={site.enableEmailVerify} />
    </AuthShell>
  );
}
