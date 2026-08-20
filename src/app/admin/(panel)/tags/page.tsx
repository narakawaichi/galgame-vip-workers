import { getContentRepository } from '@/lib/content-repository';
import { TagsClient } from './tags-client';

export const dynamic = 'force-dynamic';
export const metadata = { title: '标签' };

export default async function TagsAdminPage() {
  const repository = await getContentRepository();
  const { items } = await repository.listTags({
    includeEmpty: true,
    pageSize: 100,
    sort: 'CREATED',
  });
  return (
    <TagsClient
      initial={items.map((t) => ({
        id: t.id,
        slug: t.slug,
        name: t.name,
        description: t.description,
        backgroundUrl: t.background?.url ?? null,
        postCount: t.postCount,
      }))}
    />
  );
}
