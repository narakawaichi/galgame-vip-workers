import { redirect } from 'next/navigation';
import { AuthShell } from '@/components/public/auth-shell';
import { SetupForm } from '@/components/public/setup-form';
import { getD1Database } from '@/lib/cloudflare/runtime';

export const dynamic = 'force-dynamic';
export const metadata = { title: '创建首位管理员' };

export default async function SetupPage() {
  let needsBootstrap = true;
  try {
    const db = await getD1Database();
    const row = await db.prepare('SELECT COUNT(*) AS count FROM users').first<{ count: number }>();
    needsBootstrap = (row?.count ?? 0) === 0;
  } catch {
    // The form remains available so local Workers errors can surface as a toast.
  }
  if (!needsBootstrap) redirect('/login');

  return (
    <AuthShell
      variant="setup"
      title="创建首位管理员"
      subtitle="首次部署请在这里创建唯一的超级管理员，创建成功后会自动登录后台。"
    >
      <SetupForm />
    </AuthShell>
  );
}
