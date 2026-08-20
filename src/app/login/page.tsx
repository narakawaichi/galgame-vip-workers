import type { Metadata } from 'next';
import { AuthShell } from '@/components/public/auth-shell';
import { LoginForm } from '@/components/public/login-form';
import { getSitePublic } from '@/lib/site';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: '登录' };

export default async function LoginPage() {
  const site = await getSitePublic();
  return (
    <AuthShell variant="login" title="登录账户" subtitle="使用账号或邮箱登录 Galgame VIP">
      <LoginForm
        enableEmailLogin={site.enableEmailLogin}
        steamLoginEnabled={site.steamLoginEnabled}
      />
    </AuthShell>
  );
}
