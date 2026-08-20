import { Suspense } from 'react';
import { SiteShell } from '@/components/public/site-shell';
import { HeroCenter } from '@/components/public/hero-center';
import { PublicPostsPaginator } from '@/components/public/blocks/recent-posts-paginator';
import { CategoryFilterBar, type CategorySort } from '@/components/public/category-filter-bar';
import { getCategoriesPublic, getHotTags, getSitePublic } from '@/lib/site';
import { getContentRepository } from '@/lib/content-repository';
import { toPostCardItem, toPublicSort } from '@/lib/content-view';
import { getCurrentUser } from '@/lib/auth/session';
import { resolveViewerNsfw } from '@/lib/nsfw';

export const metadata = { title: '搜索' };
export const dynamic = 'force-dynamic';

const VALID_SORT: CategorySort[] = ['latest', 'mostCommented', 'oldest'];
const VALID_TYPE = ['ARTICLE', 'GAME', 'PHOTO'] as const;
const VALID_DOWNLOAD_KIND = ['GAME', 'DLC', 'MOD', 'PATCH', 'OTHER'] as const;
type SearchType = (typeof VALID_TYPE)[number];
type SearchDownloadKind = (typeof VALID_DOWNLOAD_KIND)[number];

/**
 * 搜索页
 *  - 顶部复用 HeroCenter（同首页风格：嵌入搜索 + 热词）
 *  - 有关键词时：下方展示筛选条 (排序) + 瀑布流结果 + 数字翻页
 *  - 无关键词时：提示用户输入或点击热门标签
 *
 * URL search params：
 *  - q=搜索词
 *  - sort=latest|mostCommented|oldest
 *  - page=N
 */
export default async function SearchPage(props: {
  searchParams: Promise<{
    q?: string;
    sort?: string;
    page?: string;
    type?: string;
    category?: string;
    tag?: string;
    downloadKind?: string;
    hasDownload?: string;
  }>;
}) {
  const searchParams = await props.searchParams;
  const q = searchParams.q?.trim() ?? '';
  const categorySlug = searchParams.category?.trim() || undefined;
  const tagSlug = searchParams.tag?.trim() || undefined;
  const type: SearchType | undefined = (VALID_TYPE as readonly string[]).includes(
    searchParams.type ?? '',
  )
    ? (searchParams.type as SearchType)
    : undefined;
  const downloadKind: SearchDownloadKind | undefined = (
    VALID_DOWNLOAD_KIND as readonly string[]
  ).includes(searchParams.downloadKind ?? '')
    ? (searchParams.downloadKind as SearchDownloadKind)
    : undefined;
  const requireDownload = searchParams.hasDownload === '1';
  const me = await getCurrentUser();
  const viewer = resolveViewerNsfw(me);
  const hideNsfw = viewer === 'guest';

  const sort: CategorySort = (VALID_SORT as string[]).includes(searchParams.sort ?? '')
    ? (searchParams.sort as CategorySort)
    : 'latest';
  const pageRaw = Number(searchParams.page ?? '1');
  const page = Number.isFinite(pageRaw) && pageRaw >= 1 ? Math.floor(pageRaw) : 1;

  const hasActiveFilters =
    !!q || !!type || !!categorySlug || !!tagSlug || !!downloadKind || requireDownload;
  const typeLabel =
    type === 'ARTICLE' ? '普通文章' : type === 'GAME' ? '游戏' : type === 'PHOTO' ? '图片' : null;

  const site = await getSitePublic();
  const repo = await getContentRepository();
  const pageSize = site.publicPageSize;
  const [list, hotTags, categories] = await Promise.all([
    hasActiveFilters
      ? repo.listPublicPosts({
          type,
          categorySlug,
          tagSlug,
          search: q || undefined,
          sort: toPublicSort(sort),
          page,
          pageSize,
          downloadKind,
          requireDownload,
          hideNsfw,
        })
      : Promise.resolve({ items: [], total: 0, pageSize, page: 1, hasMore: false }),
    getHotTags(10),
    getCategoriesPublic(type),
  ]);

  const baseQuery = new URLSearchParams();
  if (q) baseQuery.set('q', q);
  if (sort !== 'latest') baseQuery.set('sort', sort);
  if (type) baseQuery.set('type', type);
  if (categorySlug) baseQuery.set('category', categorySlug);
  if (tagSlug) baseQuery.set('tag', tagSlug);
  if (downloadKind) baseQuery.set('downloadKind', downloadKind);
  if (requireDownload) baseQuery.set('hasDownload', '1');

  const typeOptions: Array<{ key: SearchType | ''; label: string }> = [
    { key: '', label: '全部' },
    { key: 'ARTICLE', label: '普通文章' },
    { key: 'GAME', label: '游戏' },
    { key: 'PHOTO', label: '图片' },
  ];

  function typedHref(nextType: SearchType | '') {
    const params = new URLSearchParams(baseQuery.toString());
    if (nextType) params.set('type', nextType);
    else params.delete('type');
    params.delete('category');
    params.delete('page');
    return `/search?${params.toString()}`;
  }

  function categoryHref(nextSlug: string) {
    const params = new URLSearchParams(baseQuery.toString());
    if (nextSlug) params.set('category', nextSlug);
    else params.delete('category');
    params.delete('page');
    return `/search?${params.toString()}`;
  }

  function resourceHref(next: { downloadKind?: SearchDownloadKind | ''; hasDownload?: boolean }) {
    const params = new URLSearchParams(baseQuery.toString());
    if ('downloadKind' in next) {
      if (next.downloadKind) params.set('downloadKind', next.downloadKind);
      else params.delete('downloadKind');
    }
    if ('hasDownload' in next) {
      if (next.hasDownload) params.set('hasDownload', '1');
      else params.delete('hasDownload');
    }
    params.delete('page');
    return `/search?${params.toString()}`;
  }

  const downloadKindOptions: Array<{ key: SearchDownloadKind | ''; label: string }> = [
    { key: '', label: '全部资源' },
    { key: 'GAME', label: '本体' },
    { key: 'DLC', label: 'DLC' },
    { key: 'MOD', label: 'MOD' },
    { key: 'PATCH', label: '补丁' },
    { key: 'OTHER', label: '其他' },
  ];

  const filterTags = hotTags;

  return (
    <SiteShell>
      <HeroCenter
        eyebrow="SEARCH · 全站搜索"
        title={q ? `搜索：${q}` : typeLabel ? `${typeLabel}文章` : '全站搜索'}
        subtitle={
          hasActiveFilters ? `共 ${list.total ?? 0} 条匹配结果` : '试试用一个关键字开始你的探索吧'
        }
        themeColor={site.themeColor}
        bgUrl={null}
        fallbackBgUrl={site.homeBgUrl}
        height="normal"
        searchEnabled
        searchPlaceholder="输入关键词..."
        searchDefault={q}
        hotKeywords={hotTags}
      />

      <section className="container relative z-10 -mt-12 pb-8 pt-0 sm:-mt-16 sm:pb-10">
        {hasActiveFilters ? (
          <>
            <div className="mb-6 rounded-2xl border border-border/40 bg-card/85 px-4 py-3 shadow-card-soft backdrop-blur-xl sm:px-5">
              <div className="flex flex-col gap-2.5 text-xs">
                <FilterRow label="类型">
                  {typeOptions.map((opt) => {
                    const active = (type ?? '') === opt.key;
                    return (
                      <a
                        key={opt.key || 'all'}
                        href={typedHref(opt.key)}
                        className={chipClass(active)}
                      >
                        {opt.label}
                      </a>
                    );
                  })}
                </FilterRow>

                {categories.length > 0 && (
                  <FilterRow label="分类">
                    <a href={categoryHref('')} className={chipClass(!categorySlug)}>
                      全部
                    </a>
                    {categories.map((c) => (
                      <a
                        key={c.slug}
                        href={categoryHref(c.slug)}
                        className={chipClass(categorySlug === c.slug)}
                      >
                        {c.name}
                      </a>
                    ))}
                  </FilterRow>
                )}

                <FilterRow label="资源">
                  {downloadKindOptions.map((opt) => {
                    const active = (downloadKind ?? '') === opt.key;
                    return (
                      <a
                        key={opt.key || 'all-download-kind'}
                        href={resourceHref({ downloadKind: opt.key })}
                        className={chipClass(active)}
                      >
                        {opt.label}
                      </a>
                    );
                  })}
                  <a
                    href={resourceHref({ hasDownload: !requireDownload })}
                    className={chipClass(requireDownload)}
                  >
                    只看有下载资源
                  </a>
                </FilterRow>

                <Suspense fallback={<div className="h-8 animate-pulse rounded bg-foreground/5" />}>
                  <CategoryFilterBar
                    tags={filterTags}
                    total={list.total ?? 0}
                    embedded
                    extraReset={['type', 'category', 'downloadKind', 'hasDownload']}
                  />
                </Suspense>
              </div>
            </div>

            {list.items.length === 0 ? (
              <div className="grid place-items-center rounded-3xl border border-dashed border-border/70 bg-card/40 px-6 py-16 text-sm text-foreground/55">
                未找到相关内容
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
                  q,
                  type,
                  category: categorySlug,
                  tag: tagSlug,
                  sort,
                  downloadKind,
                  hasDownload: requireDownload ? '1' : undefined,
                  hideNsfw: hideNsfw ? '1' : undefined,
                }}
              />
            )}
          </>
        ) : (
          <p className="text-center text-xs text-foreground/55">
            ↑ 在上方搜索框中输入关键词，或点击热门标签开始
          </p>
        )}
      </section>
    </SiteShell>
  );
}

function FilterRow({ label, children }: { label: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="mr-1 inline-flex w-16 shrink-0 items-center text-[11px] font-medium uppercase tracking-wider text-foreground/45">
        {label}
      </span>
      {children}
    </div>
  );
}

function chipClass(active: boolean) {
  return active
    ? 'inline-flex items-center gap-1 rounded-full bg-primary px-2.5 py-1 text-[11px] font-medium text-primary-foreground shadow-glow-fuji'
    : 'inline-flex items-center gap-1 rounded-full border border-border/40 bg-background/60 px-2.5 py-1 text-[11px] text-foreground/65 transition hover:border-primary/40 hover:text-foreground';
}
