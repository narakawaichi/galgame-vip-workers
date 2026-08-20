import { listAdminFriendLinks, listFriendLinkCategories } from '@/lib/friend-links-repository';
import { LinksClient } from '../appearance/links/links-client';

export const dynamic = 'force-dynamic';
export const metadata = { title: '友情链接' };

export default async function AdminLinksPage() {
  const [initial, categories] = await Promise.all([
    listAdminFriendLinks(),
    listFriendLinkCategories(),
  ]);
  return <LinksClient initial={initial} initialCategories={categories} />;
}
