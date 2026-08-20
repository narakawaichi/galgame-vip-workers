import { notFound } from 'next/navigation';
import { PostEditor } from '@/components/admin/post-editor';
import { getContentRepository } from '@/lib/content-repository';

export const dynamic = 'force-dynamic';
export const metadata = { title: '编辑文章' };

export default async function EditPostPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const repository = await getContentRepository();
  const [post, categories, tagsResult] = await Promise.all([
    repository.getAdminPostById(id),
    repository.listCategories({ includeEmpty: true }),
    repository.listTags({ includeEmpty: true, pageSize: 100 }),
  ]);
  const tags = tagsResult.items;

  if (!post) notFound();

  return (
    <PostEditor
      mode="edit"
      categories={categories}
      tags={tags}
      initial={{
        id: post.id,
        numericId: post.numericId ?? undefined,
        type: post.type,
        status: post.status,
        publishedAt: post.publishedAt,
        title: post.title,
        slug: post.slug,
        excerpt: post.excerpt ?? '',
        contentHtml: post.contentHtml,
        coverUrl: post.cover?.url ?? '',
        seoTitle: post.seoTitle ?? '',
        seoDesc: post.seoDescription ?? '',
        seoKeywords: post.seoKeywords ?? '',
        allowComment: post.allowComments,
        pinned: post.pinned,
        nsfw: post.nsfw,
        categoryId: post.categoryId,
        tagIds: post.tags.map((tag) => tag.id),
        game: post.game
          ? {
              steamAppId: post.game.steamAppId,
              developer: post.game.developer,
              publisher: post.game.publisher,
              releaseDate: post.game.releaseDate,
              isFree: post.game.isFree,
              priceCurrent: post.game.priceCurrent,
              priceOriginal: post.game.priceOriginal,
              discountPercent: post.game.discountPercent,
              shortDescription: post.game.shortDescription,
              aboutTheGame: post.game.aboutTheGame,
              pcRequirementsMin: post.game.pcRequirementsMin,
              pcRequirementsRec: post.game.pcRequirementsRec,
              supportedLangs: post.game.supportedLanguages.join(', '),
              genres: post.game.genres.join(', '),
              categories: post.game.categories.join(', '),
              screenshots:
                post.game.screenshots.length > 0 ? JSON.stringify(post.game.screenshots) : null,
              movies: post.game.movies.length > 0 ? JSON.stringify(post.game.movies) : null,
              metacriticScore: post.game.metacriticScore,
              metacriticUrl: post.game.metacriticUrl,
              headerImage: post.game.header?.url ?? null,
              capsuleImage: post.game.capsule?.url ?? null,
              background: post.game.background?.url ?? null,
              website: post.game.websiteUrl,
              rawJson: post.game.steamRaw ? JSON.stringify(post.game.steamRaw) : null,
            }
          : null,
        // downloads 从 Post 根级读出，GAME / PHOTO 都传给编辑器
        downloads: post.downloads.map((d) => ({
          id: d.id,
          kind: d.kind,
          label: d.label,
          url: d.url,
          password: d.extractionCode,
          unzipPassword: d.unzipPassword,
          size: d.sizeLabel,
          note: d.note,
          sort: d.sortOrder,
        })),
      }}
    />
  );
}
