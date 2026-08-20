import { Suspense } from 'react';
import { notFound } from 'next/navigation';
import { FolderOpen } from 'lucide-react';
import { SiteShell } from '@/components/public/site-shell';
import { PageHero } from '@/components/public/page-hero';
import { PublicPostsPaginator } from '@/components/public/blocks/recent-posts-paginator';
import { CategoryFilterBar, type CategorySort } from '@/components/public/category-filter-bar';
import { getSitePublic } from '@/lib/site';
import { getContentRepository } from '@/lib/content-repository';
import { toPostCardItem, toPublicSort } from '@/lib/content-view';
import { getCurrentUser } from '@/lib/auth/session';
import { resolveViewerNsfw } from '@/lib/nsfw';
import { metadataFromSeo, resolvePageSeo } from '@/lib/seo';

export const dynamic = 'force-dynamic';

const VALID_SORT: CategorySort[] = ['latest', 'mostCommented', 'oldest'];

export async function generateMetadata(props: { params: Promise<{ slug: string }> }) {
  const params = await props.params;
  const repo = await getContentRepository();
  const [cat, site] = await Promise.all([
    repo.getPublicCategoryBySlug(params.slug),
    getSitePublic(),
  ]);
  return metadataFromSeo(resolvePageSeo(site, { title: cat?.name ?? '分类' }));
}

/**
 * 分类详情页
 *
 *  - 顶部 PageHero：分类信息 + 封面图
 *  - 筛选条（sticky，紧贴 header 下方）：排序 + 该分类常用标签
 *  - 瀑布流文章列表（按筛选 + 分页过滤）
 *  - 底部数字翻页器
 *
 * URL search params:
 *   - sort=latest|mostCommented|oldest
 *   - tag=<slug> 限定标签
 *   - page=N (1 起步)
 *
 * 全部走 SSR + 普通 URL 跳转，无客户端 fetch。
 * `<CategoryFilterBar>` 用 `useSearchParams`，必须包在 `<Suspense>` 中，
 * 否则 Next.js 14 会强制整页 CSR、SSR 输出里看不到筛选条。
 */
export default async function CategoryPage(props: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ sort?: string; tag?: string; page?: string }>;
}) {
  const searchParams = await props.searchParams;
  const params = await props.params;
  const repo = await getContentRepository();
  const cat = await repo.getPublicCategoryBySlug(params.slug);
  if (!cat) notFound();

  const me = await getCurrentUser();
  const viewer = resolveViewerNsfw(me);
  const hideNsfw = viewer === 'guest';

  const sort: CategorySort = (VALID_SORT as string[]).includes(searchParams.sort ?? '')
    ? (searchParams.sort as CategorySort)
    : 'latest';
  const tagSlug = searchParams.tag?.trim() || undefined;
  const pageRaw = Number(searchParams.page ?? '1');
  const page = Number.isFinite(pageRaw) && pageRaw >= 1 ? Math.floor(pageRaw) : 1;

  const [site, tags] = await Promise.all([
    getSitePublic(),
    // 该分类下常用标签（最多 12 个，按 tag 全站文章数倒序）
    repo.listPublicCategoryTags(cat.id, { hideNsfw, limit: 12 }),
  ]);

  const pageSize = site.publicPageSize;
  const list = await repo.listPublicPosts({
    categorySlug: cat.slug,
    tagSlug,
    sort: toPublicSort(sort),
    page,
    pageSize,
    hideNsfw,
  });

  const baseQuery = new URLSearchParams();
  if (sort !== 'latest') baseQuery.set('sort', sort);
  if (tagSlug) baseQuery.set('tag', tagSlug);

  return (
    <SiteShell>
      <PageHero
        eyebrow={cat.type === 'GAME' ? 'GAME · 分类' : 'PHOTO · 分类'}
        icon={<FolderOpen className="h-3.5 w-3.5" />}
        title={cat.name}
        subtitle={cat.description || `共 ${list.total ?? 0} 篇内容`}
        themeColor={site.themeColor}
        bgUrl={cat.cover?.url ?? null}
      />
      <section className="container relative z-10 -mt-12 pb-8 pt-0 sm:-mt-16 sm:pb-10">
        <Suspense fallback={<div className="mb-6 h-28 animate-pulse rounded-2xl bg-card/40" />}>
          <CategoryFilterBar
            tags={tags.map((t) => ({
              slug: t.slug,
              name: t.name,
              count: t.postCount,
            }))}
            total={list.total ?? 0}
          />
        </Suspense>

        {list.items.length === 0 ? (
          <div className="grid place-items-center rounded-3xl border border-dashed border-border/70 bg-card/40 px-6 py-16 text-sm text-foreground/55">
            该分类下暂无符合条件的内容
          </div>
        ) : (
          <PublicPostsPaginator
            mode={site.publicPaginationMode === 'AJAX' ? 'ajax' : 'numeric'}
            initialItems={list.items.map(toPostCardItem)}
            initialCursor={list.hasMore ? (list.items.at(-1)?.id ?? null) : null}
            total={list.total}
            pageSize={pageSize}
            viewer={viewer}
            initialPage={page}
            baseQuery={baseQuery.toString()}
            apiQuery={{
              category: cat.slug,
              tag: tagSlug,
              sort,
              hideNsfw: hideNsfw ? '1' : undefined,
            }}
          />
        )}
      </section>
    </SiteShell>
  );
}
