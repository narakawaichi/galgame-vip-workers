import { notFound } from 'next/navigation';
import Link from 'next/link';
import { ChevronLeft, Calendar } from 'lucide-react';
import type { Metadata } from 'next';
import { SiteShell } from '@/components/public/site-shell';
import { PostCard } from '@/components/public/post-card';
import { getContentRepository } from '@/lib/content-repository';
import { toPostCardItem } from '@/lib/content-view';
import { getCurrentUser } from '@/lib/auth/session';
import { resolveViewerNsfw } from '@/lib/nsfw';
import { getSitePublic } from '@/lib/site';
import { metadataFromSeo, resolvePageSeo } from '@/lib/seo';

export const dynamic = 'force-dynamic';

interface Params {
  year: string;
  month: string;
}

export async function generateMetadata(props: { params: Promise<Params> }): Promise<Metadata> {
  const params = await props.params;
  const { year, month } = parseParams(params);
  const site = await getSitePublic();
  return metadataFromSeo(
    resolvePageSeo(site, { title: year ? `${year} 年 ${month} 月 · 归档` : '归档' }),
  );
}

/**
 * 月归档详情页：列出某年某月发布的所有 PUBLISHED 文章。
 *
 * 路径合法性：year 必须 4 位、month 1-12；非法直接 404。
 */
export default async function ArchiveMonthPage(props: { params: Promise<Params> }) {
  const params = await props.params;
  const parsed = parseParams(params);
  if (!parsed.year || parsed.monthNum === null) notFound();

  // narrow：经过 if 守卫后这些一定非空。`notFound()` 类型签名上不是 never，所以
  // TS 没法自动 narrow，这里用非空断言显式告诉编译器
  const year = parsed.year!;
  const yearNum = parsed.yearNum;
  const monthNum: number = parsed.monthNum!;
  const month = parsed.month;

  const me = await getCurrentUser();
  const viewer = resolveViewerNsfw(me);
  const posts = await (
    await getContentRepository()
  ).listPublicArchivePosts(yearNum, monthNum, {
    hideNsfw: viewer === 'guest',
  });
  const items = posts.map(toPostCardItem);

  return (
    <SiteShell>
      <main className="container py-8 sm:py-10">
        <Link
          href="/archive"
          className="inline-flex items-center gap-1 text-xs text-foreground/55 hover:text-primary"
        >
          <ChevronLeft className="h-3.5 w-3.5" />
          返回归档总览
        </Link>

        <header className="mb-6 mt-3">
          <div className="bg-primary/12 inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-medium text-primary">
            <Calendar className="h-3 w-3" />
            归档 · {year} 年 {month} 月
          </div>
          <h1 className="mt-3 font-display text-3xl font-bold sm:text-4xl">
            {year} 年 {month} 月
          </h1>
          <p className="mt-1 text-sm text-foreground/60">
            共 <strong className="text-foreground/80">{items.length}</strong> 篇文章
          </p>
        </header>

        {items.length === 0 ? (
          <p className="grid place-items-center rounded-2xl border border-dashed border-border/60 bg-card/40 py-16 text-xs text-foreground/45">
            该月没有已发布文章
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 3xl:grid-cols-5">
            {items.map((p) => (
              <PostCard key={p.id} post={p} viewer={viewer} />
            ))}
          </div>
        )}
      </main>
    </SiteShell>
  );
}

/** 校验 / 规整 year + month 参数 */
function parseParams(params: Params) {
  const year = /^\d{4}$/.test(params.year) ? params.year : null;
  const monthNum = Number(params.month);
  const valid =
    Number.isFinite(monthNum) && monthNum >= 1 && monthNum <= 12 && /^\d{1,2}$/.test(params.month);
  return {
    year,
    monthNum: valid ? monthNum : null,
    yearNum: year ? Number(year) : 0,
    month: valid ? String(monthNum).padStart(2, '0') : '',
  };
}
