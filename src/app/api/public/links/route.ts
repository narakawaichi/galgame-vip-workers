import { errorResponse, ok } from '@/lib/api';
import { listApprovedFriendLinks, listFriendLinkCategories } from '@/lib/friend-links-repository';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const [items, categories] = await Promise.all([
      listApprovedFriendLinks(500),
      listFriendLinkCategories(),
    ]);
    const grouped = new Map<string, typeof items>();
    for (const item of items) {
      const category = item.category || '友情链接';
      const group = grouped.get(category) ?? [];
      group.push(item);
      grouped.set(category, group);
    }
    return ok({
      items,
      categories,
      groups: [...grouped.entries()].map(([category, links]) => ({ category, items: links })),
    });
  } catch (error) {
    return errorResponse(error);
  }
}
