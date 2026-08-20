import { PostEditor } from '@/components/admin/post-editor';
import { getContentRepository } from '@/lib/content-repository';

export const dynamic = 'force-dynamic';
export const metadata = { title: '新建文章' };

export default async function NewPostPage() {
  const repository = await getContentRepository();
  const [categories, tagsResult] = await Promise.all([
    repository.listCategories({ includeEmpty: true }),
    repository.listTags({ includeEmpty: true, pageSize: 100 }),
  ]);
  const tags = tagsResult.items;

  return (
    <PostEditor
      mode="create"
      categories={categories}
      tags={tags}
      initial={{
        type: 'GAME',
        status: 'DRAFT',
        title: '',
        slug: '',
        excerpt: '',
        contentHtml: '',
        coverUrl: '',
        seoTitle: '',
        seoDesc: '',
        seoKeywords: '',
        allowComment: true,
        pinned: false,
        nsfw: false,
        categoryId: null,
        tagIds: [],
        game: null,
        downloads: [],
      }}
    />
  );
}
