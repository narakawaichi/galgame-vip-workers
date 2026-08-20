import { listAdminMenus } from '@/lib/pages-menus-repository';
import { MenusClient } from './menus-client';

export const dynamic = 'force-dynamic';
export const metadata = { title: '菜单管理' };

export default async function AdminMenusPage() {
  return <MenusClient initial={await listAdminMenus()} />;
}
