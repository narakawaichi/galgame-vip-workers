import { redirect } from 'next/navigation';
import { AdminShell } from '@/components/admin/admin-shell';
import { getCurrentUser } from '@/lib/auth/session';
import { getSitePublic } from '@/lib/site';
import { hasRole } from '@/lib/auth/require';

/** 后台路由组布局：负责鉴权、拉取站点设置，然后交给 AdminShell。 */

export default async function AdminPanelLayout({ children }: { children: React.ReactNode }) {
  const me = await getCurrentUser();
  if (!me || !hasRole(me, 'ADMIN')) {
    redirect('/login?redirect=/admin/dashboard');
  }

  const site = await getSitePublic();

  return (
    <AdminShell
      user={{
        username: me.username,
        displayName: me.displayName,
        avatarUrl: me.avatarUrl,
        role: me.role,
      }}
      siteName={site.siteName}
      logoUrl={site.logoUrl}
    >
      {children}
    </AdminShell>
  );
}
