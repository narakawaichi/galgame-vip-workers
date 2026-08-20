import type { Metadata } from 'next';
import { AuthShell } from '@/components/public/auth-shell';
import { ForgotForm } from '@/components/public/forgot-form';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: '找回密码' };

export default function ForgotPage() {
  return (
    <AuthShell variant="forgot" title="找回密码" subtitle="通过邮箱验证码重置你的账户密码">
      <ForgotForm />
    </AuthShell>
  );
}
