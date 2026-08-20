import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import { Calendar, FileText, MessageSquare, Shield } from 'lucide-react';
import { SiteShell } from '@/components/public/site-shell';
import { getContentRepository } from '@/lib/content-repository';
import { getSitePublic } from '@/lib/site';
import { getCurrentUser } from '@/lib/auth/session';
import { resolveViewerNsfw } from '@/lib/nsfw';
import { cn } from '@/lib/utils';
import { MediaImage } from '@/components/public/media-image';
import { AuthorTabs, type AuthorTab, type PostSubType, type SortKey } from './author-tabs';
import { AuthorContent } from './author-content';
import { metadataFromSeo, resolvePageSeo } from '@/lib/seo';

export const dynamic = 'force-dynamic';

type SearchParams = {
  tab?: string;
  type?: string;
  sort?: string;
};

const TABS: AuthorTab[] = ['posts', 'comments'];
const POST_SUBTYPES: PostSubType[] = ['game', 'photo'];
const SORT_KEYS: SortKey[] = ['newest', 'oldest', 'commented'];

function parseTab(v: string | undefined): AuthorTab {
  return (TABS as readonly string[]).includes(v ?? '') ? (v as AuthorTab) : 'posts';
}
function parseSubType(v: string | undefined): PostSubType {
  return (POST_SUBTYPES as readonly string[]).includes(v ?? '') ? (v as PostSubType) : 'game';
}
function parseSort(v: string | undefined): SortKey {
  return (SORT_KEYS as readonly string[]).includes(v ?? '') ? (v as SortKey) : 'newest';
}

export async function generateMetadata(props: {
  params: Promise<{ username: string }>;
}): Promise<Metadata> {
  const params = await props.params;
  const repo = await getContentRepository();
  const [u, site] = await Promise.all([
    repo.getPublicAuthorByUsername(params.username),
    getSitePublic(),
  ]);
  return metadataFromSeo(
    resolvePageSeo(site, { title: u ? `${u.displayName} 的主页` : '用户不存在' }),
  );
}

/**
 * 作者公开主页 v2 · /author/[username]
 *
 * Hero（对齐用户中心）：
 *  - 背景：作者自己设置的 user.bannerUrl；未设置回退主题色径向渐变（不再用文章封面）
 *  - 大头像 + 昵称 + bio + 角色徽章 + UID + 加入日期
 *
 * 内容区：4 个 tab 切换
 *  - posts(文章 默认) — 子 tab: game(游戏) / photo(图片)
 *  - comments(评论过的内容)
 *
 * 文章 tab 支持按最新、最早和评论数排序；评论 tab 使用同一组轻量排序。
 *
 *  Tab 切换通过 URL searchParams 控制，整页 server 渲染。
 */
export default async function AuthorPage(props: {
  params: Promise<{ username: string }>;
  searchParams?: Promise<SearchParams>;
}) {
  const searchParams = await props.searchParams;
  const params = await props.params;
  const repo = await getContentRepository();
  const author = await repo.getPublicAuthorByUsername(params.username);
  if (!author) notFound();

  const me = await getCurrentUser();
  const viewer = resolveViewerNsfw(me);
  const hideNsfw = viewer === 'guest';

  const tab = parseTab(searchParams?.tab);
  const subType = parseSubType(searchParams?.type);
  const sort = parseSort(searchParams?.sort);

  const site = await getSitePublic();

  // 顶部统计胶囊（始终展示作者发布内容统计 + 评论总数）
  const agg = await repo.getPublicAuthorStats(author.id, { hideNsfw });

  const isAdmin = author.role === 'ADMIN' || author.role === 'SUPER_ADMIN';

  return (
    <SiteShell>
      {/* ── Hero：对齐用户中心 banner 风格 ── */}
      <AuthorHero
        author={author}
        themeColor={site.themeColor}
        isAdmin={isAdmin}
        agg={{
          posts: agg.posts,
          comments: agg.comments,
        }}
      />

      <section className="container py-6 sm:py-8">
        <AuthorTabs username={author.username} activeTab={tab} subType={subType} sort={sort} />
        <div className="mt-5">
          <AuthorContent
            authorId={author.id}
            username={author.username}
            viewer={viewer}
            tab={tab}
            subType={subType}
            sort={sort}
            hideNsfw={hideNsfw}
          />
        </div>
      </section>
    </SiteShell>
  );
}

/* ───────── Hero（server 组件） ───────── */

function AuthorHero({
  author,
  themeColor,
  isAdmin,
  agg,
}: {
  author: {
    username: string;
    displayName: string;
    avatarUrl: string | null;
    bannerUrl: string | null;
    bio: string | null;
    numericId: number | null;
    role: string;
    createdAt: string;
  };
  themeColor: string;
  isAdmin: boolean;
  agg: { posts: number; comments: number };
}) {
  return (
    <section className="relative isolate overflow-hidden">
      <div className="min-h-[340px] sm:min-h-[400px]">
        {/* 背景层 1：user.bannerUrl 模糊铺底，否则主题色径向兜底 */}
        {author.bannerUrl ? (
          <MediaImage
            src={author.bannerUrl}
            alt=""
            aria-hidden
            referrerPolicy="no-referrer"
            className="pointer-events-none absolute inset-0 -z-30 h-full w-full scale-[1.06] object-cover opacity-70 blur-[2px]"
          />
        ) : (
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 -z-30"
            style={{
              background: `radial-gradient(55% 70% at 20% 15%, ${withAlpha(themeColor, 0.35)} 0%, transparent 62%), radial-gradient(50% 60% at 80% 25%, rgba(232,164,179,0.28) 0%, transparent 60%), radial-gradient(55% 65% at 50% 100%, rgba(126,177,118,0.18) 0%, transparent 68%)`,
            }}
          />
        )}
        {/* 背景层 2：主题色雾 */}
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 -z-20"
          style={{
            background: author.bannerUrl
              ? `linear-gradient(180deg, ${withAlpha(themeColor, 0.22)} 0%, rgba(0,0,0,0) 55%)`
              : `linear-gradient(180deg, ${withAlpha(themeColor, 0.18)} 0%, rgba(253,252,248,0.05) 50%, rgba(253,252,248,0) 100%)`,
          }}
        />
        {/* 背景层 3：底部白纱 */}
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 bottom-0 -z-10 h-1/2"
          style={{
            background:
              'linear-gradient(180deg, rgba(253,252,248,0) 0%, rgba(253,252,248,0.55) 70%, rgba(253,252,248,0.92) 100%)',
          }}
        />
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 bottom-0 -z-10 hidden h-1/2 dark:block"
          style={{
            background:
              'linear-gradient(180deg, rgba(15,12,28,0) 0%, rgba(15,12,28,0.55) 70%, rgba(15,12,28,0.92) 100%)',
          }}
        />

        <div className="container relative flex min-h-[340px] flex-col justify-end pb-8 pt-16 sm:min-h-[400px] sm:pb-12 sm:pt-24">
          <div className="flex flex-col items-start gap-4 sm:flex-row sm:items-end sm:gap-6">
            <div
              className={cn(
                'relative h-24 w-24 shrink-0 overflow-hidden rounded-full sm:h-32 sm:w-32',
                'ring-4 ring-background/90',
              )}
              style={{
                boxShadow: `0 0 0 2px ${withAlpha(themeColor, 0.35)}, 0 16px 40px -8px rgba(0,0,0,0.25)`,
              }}
            >
              {author.avatarUrl ? (
                <MediaImage
                  src={author.avatarUrl}
                  alt={author.displayName}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              ) : (
                <span
                  className="grid h-full w-full place-items-center font-display text-3xl font-bold text-white"
                  style={{
                    background: `linear-gradient(135deg, ${themeColor}, ${withAlpha(themeColor, 0.6)})`,
                  }}
                >
                  {author.displayName.slice(0, 1)}
                </span>
              )}
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="font-display text-2xl font-bold leading-tight drop-shadow-sm sm:text-3xl">
                  {author.displayName}
                </h1>
                {isAdmin && (
                  <span
                    className="inline-flex items-center gap-1 rounded-full bg-fuji-500/20 px-2 py-0.5 text-[11px] font-medium text-fuji-700 ring-1 ring-fuji-400/40 backdrop-blur dark:text-fuji-100"
                    title={author.role === 'SUPER_ADMIN' ? '超级管理员' : '管理员'}
                  >
                    <Shield className="h-3 w-3" />
                    {author.role === 'SUPER_ADMIN' ? '超管' : '管理员'}
                  </span>
                )}
                <span className="rounded-full bg-white/55 px-2 py-0.5 text-[11px] font-medium tabular-nums text-foreground/80 backdrop-blur dark:bg-white/10">
                  UID {author.numericId ?? 0}
                </span>
              </div>
              <p className="mt-1.5 text-sm tabular-nums text-foreground/65 drop-shadow-sm">
                @{author.username}
              </p>
              {author.bio ? (
                <p className="mt-3 max-w-2xl whitespace-pre-line text-sm leading-relaxed text-foreground/80 drop-shadow-sm">
                  {author.bio}
                </p>
              ) : (
                <p className="mt-3 text-sm italic text-foreground/50 drop-shadow-sm">
                  这个作者还没有写下自己的简介…
                </p>
              )}
              <div className="mt-4 flex flex-wrap gap-2 text-xs">
                <StatChip icon={<FileText className="h-3 w-3" />} label="文章" value={agg.posts} />
                <StatChip
                  icon={<MessageSquare className="h-3 w-3" />}
                  label="评论"
                  value={agg.comments}
                />
                <StatChip
                  icon={<Calendar className="h-3 w-3" />}
                  label="加入"
                  value={new Date(author.createdAt).toLocaleDateString('zh-CN')}
                />
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function StatChip({
  icon,
  label,
  value,
}: {
  icon: React.ReactNode;
  label: string;
  value: number | string;
}) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-white/40 bg-white/60 px-2.5 py-1 text-foreground/80 backdrop-blur dark:bg-white/10">
      <span className="text-foreground/55">{icon}</span>
      <span className="font-medium tabular-nums text-foreground">{value}</span>
      <span className="text-foreground/55">{label}</span>
    </span>
  );
}

function withAlpha(hex: string, alpha: number): string {
  const m = /^#([0-9a-fA-F]{6})$/.exec(hex);
  if (!m) return `rgba(125,102,190,${alpha})`;
  const r = parseInt(m[1].slice(0, 2), 16);
  const g = parseInt(m[1].slice(2, 4), 16);
  const b = parseInt(m[1].slice(4, 6), 16);
  return `rgba(${r},${g},${b},${alpha})`;
}
