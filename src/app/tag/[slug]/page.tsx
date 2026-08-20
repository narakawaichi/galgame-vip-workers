import { Suspense } from 'react';
import { notFound } from 'next/navigation';
import { Tag as TagIcon } from 'lucide-react';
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
  const [tag, site] = await Promise.all([repo.getTagBySlug(params.slug), getSitePublic()]);
  return metadataFromSeo(resolvePageSeo(site, { title: `#${tag?.name ?? '标签'}` }));
}

/**
 * 标签详情页
 *  - 复用 CategoryFilterBar（仅排序 chips；已限定单标签不再展示「相关标签」筛选）
 *  - 翻页用 PagePagination
 */
export default async function TagPage(props: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ sort?: string; page?: string }>;
}) {
  const searchParams = await props.searchParams;
  const params = await props.params;
  const repo = await getContentRepository();
  const tag = await repo.getTagBySlug(params.slug);
  if (!tag) notFound();

  const me = await getCurrentUser();
  const viewer = resolveViewerNsfw(me);
  const hideNsfw = viewer === 'guest';

  const sort: CategorySort = (VALID_SORT as string[]).includes(searchParams.sort ?? '')
    ? (searchParams.sort as CategorySort)
    : 'latest';
  const pageRaw = Number(searchParams.page ?? '1');
  const page = Number.isFinite(pageRaw) && pageRaw >= 1 ? Math.floor(pageRaw) : 1;

  const site = await getSitePublic();
  const pageSize = site.publicPageSize;
  const list = await repo.listPublicPosts({
    tagSlug: tag.slug,
    sort: toPublicSort(sort),
    page,
    pageSize,
    hideNsfw,
  });

  const baseQuery = new URLSearchParams();
  if (sort !== 'latest') baseQuery.set('sort', sort);

  return (
    <SiteShell>
      <PageHero
        eyebrow="TAG · 标签"
        icon={<TagIcon className="h-3.5 w-3.5" />}
        title={`#${tag.name}`}
        subtitle={tag.description || `共 ${list.total ?? 0} 篇内容引用了此标签`}
        themeColor={site.themeColor}
        bgUrl={tag.background?.url ?? null}
      />
      <section className="container relative z-10 -mt-12 pb-8 pt-0 sm:-mt-16 sm:pb-10">
        <Suspense fallback={<div className="mb-6 h-20 animate-pulse rounded-2xl bg-card/40" />}>
          <CategoryFilterBar tags={[]} total={list.total ?? 0} />
        </Suspense>
        {list.items.length === 0 ? (
          <div className="grid place-items-center rounded-3xl border border-dashed border-border/70 bg-card/40 px-6 py-16 text-sm text-foreground/55">
            该标签下暂无符合条件的内容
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
              tag: tag.slug,
              sort,
              hideNsfw: hideNsfw ? '1' : undefined,
            }}
          />
        )}
      </section>
    </SiteShell>
  );
}
