import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/auth/session';
import { getSecurityPolicy } from '@/lib/auth/security-policy';
import { listLockedIps } from '@/lib/auth/lockout';
import { SecurityClient } from './security-client';

export const dynamic = 'force-dynamic';
export const metadata = { title: '安全策略' };

export default async function SecurityPage() {
  const me = await getCurrentUser();
  if (!me || me.role !== 'SUPER_ADMIN') {
    redirect('/admin/dashboard');
  }
  const [policy, locks] = await Promise.all([getSecurityPolicy(), listLockedIps()]);
  return (
    <SecurityClient
      initial={policy}
      lockouts={locks.map((l) => ({
        id: l.ip,
        ip: l.ip,
        lockedAt: l.lockedAt,
        expiresAt: l.expiresAt,
        reason: l.reason,
      }))}
    />
  );
}
