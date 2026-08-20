import { redirect } from 'next/navigation';

export const dynamic = 'force-dynamic';
export const metadata = { title: '登录' };

export default function AdminLoginPage() {
  redirect('/login?redirect=/admin/dashboard');
}
