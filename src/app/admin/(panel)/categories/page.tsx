import { getContentRepository } from '@/lib/content-repository';
import { CategoriesClient } from './categories-client';

export const dynamic = 'force-dynamic';
export const metadata = { title: '分类' };

export default async function CategoriesAdminPage() {
  const repository = await getContentRepository();
  const items = await repository.listCategories({ includeEmpty: true, sort: 'CREATED' });
  return (
    <CategoriesClient
      initial={items.map((c) => ({
        id: c.id,
        slug: c.slug,
        name: c.name,
        type: c.type,
        description: c.description,
        coverUrl: c.cover?.url ?? null,
        sort: c.sortOrder,
        postCount: c.postCount,
      }))}
    />
  );
}
