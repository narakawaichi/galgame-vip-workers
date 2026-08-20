import type { Metadata } from 'next';
import Link from 'next/link';
import { Download, Trophy, Gamepad2, Image as ImageIcon, Flame, Calendar } from 'lucide-react';
import { getContentRepository, type ContentPostCard } from '@/lib/content-repository';
import { SiteShell } from '@/components/public/site-shell';
import { getSitePublic } from '@/lib/site';
import { postUrl } from '@/lib/url';
import { cn } from '@/lib/utils';
import { metadataFromSeo, resolvePageSeo } from '@/lib/seo';

export const revalidate = 300; // 5 分钟 ISR

type RankType = 'all' | 'GAME' | 'PHOTO';
type ResourcePostCard = Omit<ContentPostCard, 'type'> & { type: 'GAME' | 'PHOTO' };
type ResourceRankingItem = { post: ResourcePostCard; downloads: number };

function isResourcePost(post: ContentPostCard): post is ResourcePostCard {
  return post.type === 'GAME' || post.type === 'PHOTO';
}

export async function generateMetadata(props: {
  searchParams: Promise<{ type?: string }>;
}): Promise<Metadata> {
  const searchParams = await props.searchParams;
  const t = (searchParams.type ?? 'all') as RankType;
  const site = await getSitePublic();
  const typeLabel = t === 'GAME' ? '游戏' : t === 'PHOTO' ? '图片' : '全部';
  return metadataFromSeo(resolvePageSeo(site, { title: `下载排行榜 · ${typeLabel}` }));
}

/**
 * 公开排行榜页 `/ranking?type=all|GAME|PHOTO`
 *
 * 数据流：
 *   1. groupBy DownloadLink by postId, sum(clickCount) 取 Top 60（多取一些预留过滤）
 *   2. findMany Post（PUBLISHED + 非 NSFW + 可选类型筛选）按 id 范围
 *   3. 根据 ranks 顺序拼装结果，截 Top 50
 *
 * 性能取舍：
 *   - 非 NSFW 拦截：访客无差别屏蔽 NSFW，即使开了开关也不在排行榜里推（这是排行榜不是个性化推荐）
 *   - revalidate 5 分钟：与 click 上报频率匹配，热度新鲜但不过度刷新
 *   - 只取累计 ≥ 1 次点击的：clickCount 为 0 的没意义
 */
export default async function RankingPage(props: { searchParams: Promise<{ type?: string }> }) {
  const searchParams = await props.searchParams;
  const type = (searchParams.type ?? 'all') as RankType;
  const validType: RankType = type === 'GAME' || type === 'PHOTO' ? type : 'all';
  const site = await getSitePublic();

  const ranking = await (
    await getContentRepository()
  ).listPublicDownloadRanking(validType === 'all' ? undefined : validType, 50);
  const resourceItems = ranking.items.filter((item): item is ResourceRankingItem =>
    isResourcePost(item.post),
  );
  const items = resourceItems.map(({ post, downloads }) => ({
    post: {
      id: post.id,
      numericId: post.numericId ?? 0,
      type: post.type,
      title: post.title,
      slug: post.slug,
      excerpt: post.excerpt,
      coverUrl: post.cover?.url ?? null,
      publishedAt: post.publishedAt ? new Date(post.publishedAt) : null,
      category: post.category ? { name: post.category.name, slug: post.category.slug } : null,
    },
    downloads,
  })) satisfies RankItem[];
  const totalDownloads = ranking.totalDownloads;

  return (
    <RankingShell
      validType={validType}
      items={items}
      totalDownloads={totalDownloads}
      heroBgUrl={site.homeBgUrl}
    />
  );
}

// ───────────────────── UI ─────────────────────

interface RankItem {
  post: {
    id: string;
    numericId: number;
    type: 'GAME' | 'PHOTO';
    title: string;
    slug: string;
    excerpt: string | null;
    coverUrl: string | null;
    publishedAt: Date | null;
    category: { name: string; slug: string } | null;
  };
  downloads: number;
}

function RankingShell({
  validType,
  items,
  totalDownloads,
  heroBgUrl,
}: {
  validType: RankType;
  items: RankItem[];
  totalDownloads: number;
  heroBgUrl: string | null;
}) {
  return (
    <SiteShell>
      <div className="relative isolate overflow-hidden pt-32 sm:pt-36 lg:pt-40">
        {heroBgUrl ? (
          <div
            aria-hidden
            className="pointer-events-none absolute inset-x-0 top-0 -z-20 h-80 bg-cover bg-center opacity-55 blur-[1px]"
            style={{ backgroundImage: `url(${heroBgUrl})` }}
          />
        ) : null}
        <div
          aria-hidden
          className="via-background/82 pointer-events-none absolute inset-x-0 top-0 -z-10 h-96 bg-gradient-to-b from-background/35 to-background"
        />
        <div className="container pb-8 sm:pb-12">
          {/* Hero */}
          <header className="mb-6 flex flex-wrap items-end justify-between gap-3">
            <div>
              <div className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-amber-500/20 to-rose-500/20 px-3 py-1 text-[11px] font-medium text-amber-700 dark:text-amber-200">
                <Trophy className="h-3 w-3" />
                下载热榜
              </div>
              <h1 className="mt-2 font-display text-3xl font-bold leading-tight sm:text-4xl">
                下载排行榜
              </h1>
              <p className="mt-2 max-w-2xl text-sm leading-relaxed text-foreground/65">
                基于真实用户点击数据自动统计，Top 50 资源 · 每 5 分钟更新一次。
              </p>
            </div>
            {totalDownloads > 0 && (
              <div className="rounded-2xl border border-border/60 bg-card/60 px-4 py-3 text-right">
                <div className="text-[10px] uppercase tracking-wider text-foreground/55">
                  全站累计
                </div>
                <div className="font-display text-2xl font-bold text-primary">
                  {totalDownloads.toLocaleString('zh-CN')}
                </div>
                <div className="text-[10px] text-foreground/55">次下载</div>
              </div>
            )}
          </header>

          {/* Tabs */}
          <nav className="mb-6 inline-flex rounded-full border border-border/60 bg-card/60 p-1 text-xs shadow-sm">
            <TabLink
              href="/ranking"
              active={validType === 'all'}
              icon={<Flame className="h-3 w-3" />}
            >
              全部
            </TabLink>
            <TabLink
              href="/ranking?type=GAME"
              active={validType === 'GAME'}
              icon={<Gamepad2 className="h-3 w-3" />}
            >
              游戏
            </TabLink>
            <TabLink
              href="/ranking?type=PHOTO"
              active={validType === 'PHOTO'}
              icon={<ImageIcon className="h-3 w-3" />}
            >
              图片
            </TabLink>
          </nav>

          {items.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-border/60 bg-card/40 p-12 text-center">
              <Trophy className="mx-auto h-10 w-10 text-foreground/25" />
              <p className="mt-3 text-sm font-medium text-foreground/65">还没有任何下载记录</p>
              <p className="mt-1 text-[11px] text-foreground/45">
                当用户开始下载资源后，热门内容会出现在这里
              </p>
            </div>
          ) : (
            <ol className="space-y-2">
              {items.map((it, i) => (
                <RankRow key={it.post.id} rank={i + 1} item={it} />
              ))}
            </ol>
          )}
        </div>
      </div>
    </SiteShell>
  );
}

function TabLink({
  href,
  active,
  icon,
  children,
}: {
  href: string;
  active: boolean;
  icon: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 transition',
        active
          ? 'bg-primary text-primary-foreground shadow-glow-fuji'
          : 'text-foreground/60 hover:bg-foreground/5 hover:text-foreground',
      )}
    >
      {icon}
      {children}
    </Link>
  );
}

function RankRow({ rank, item }: { rank: number; item: RankItem }) {
  const { post, downloads } = item;
  const isTop3 = rank <= 3;
  const TypeIcon = post.type === 'GAME' ? Gamepad2 : ImageIcon;

  return (
    <li>
      <Link
        href={postUrl(post.numericId)}
        className={cn(
          'group flex items-center gap-3 rounded-xl border bg-card/60 p-3 transition-all hover:bg-card hover:shadow-card-soft',
          isTop3 ? 'border-amber-500/30' : 'border-border/40',
        )}
      >
        {/* 排名徽章 */}
        <div
          className={cn(
            'grid h-12 w-12 shrink-0 place-items-center rounded-xl font-display text-xl font-bold',
            rank === 1
              ? 'bg-gradient-to-br from-amber-400 to-amber-600 text-white shadow-md'
              : rank === 2
                ? 'bg-gradient-to-br from-zinc-300 to-zinc-500 text-white shadow-sm'
                : rank === 3
                  ? 'bg-gradient-to-br from-orange-400 to-amber-700 text-white shadow-sm'
                  : 'bg-foreground/5 text-foreground/55',
          )}
        >
          {rank}
        </div>

        {/* 封面缩略 */}
        {post.coverUrl ? (
          <div
            className="hidden h-14 w-20 shrink-0 overflow-hidden rounded-lg bg-cover bg-center sm:block"
            style={{ backgroundImage: `url(${post.coverUrl})` }}
            aria-hidden
          />
        ) : (
          <div
            className="hidden h-14 w-20 shrink-0 place-items-center rounded-lg bg-foreground/5 text-foreground/35 sm:grid"
            aria-hidden
          >
            <TypeIcon className="h-5 w-5" />
          </div>
        )}

        {/* 主体信息 */}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span
              className={cn(
                'inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[10px]',
                post.type === 'GAME'
                  ? 'bg-fuji-500/12 text-fuji-700 dark:text-fuji-300'
                  : 'bg-sakura-500/12 text-sakura-700 dark:text-sakura-300',
              )}
            >
              <TypeIcon className="h-2.5 w-2.5" />
              {post.type === 'GAME' ? '游戏' : '图片'}
            </span>
            {post.category && (
              <span className="text-[10px] text-foreground/55">{post.category.name}</span>
            )}
          </div>
          <h2 className="mt-0.5 truncate text-sm font-semibold text-foreground group-hover:text-primary">
            {post.title}
          </h2>
          {post.excerpt && (
            <p className="mt-0.5 line-clamp-1 text-[11px] text-foreground/55">{post.excerpt}</p>
          )}
        </div>

        {/* 数据指标 */}
        <div className="hidden shrink-0 flex-col items-end gap-0.5 text-right sm:flex">
          <span className="inline-flex items-center gap-1 text-sm font-bold text-primary">
            <Download className="h-3.5 w-3.5" />
            {downloads.toLocaleString('zh-CN')}
          </span>
          {post.publishedAt && (
            <span className="inline-flex items-center gap-1 text-[10px] text-foreground/45">
              <Calendar className="h-2.5 w-2.5" />
              {new Date(post.publishedAt).toLocaleDateString('zh-CN')}
            </span>
          )}
        </div>

        {/* 移动端紧凑版指标 */}
        <div className="flex shrink-0 flex-col items-end text-right sm:hidden">
          <span className="text-base font-bold text-primary">
            {downloads >= 1000
              ? `${(downloads / 1000).toFixed(1).replace(/\.0$/, '')}k`
              : downloads}
          </span>
          <span className="text-[10px] text-foreground/55">下载</span>
        </div>
      </Link>
    </li>
  );
}
