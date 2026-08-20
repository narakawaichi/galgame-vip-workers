import { Calendar } from 'lucide-react';
import Link from 'next/link';
import type { Metadata } from 'next';
import { SiteShell } from '@/components/public/site-shell';
import { getContentRepository } from '@/lib/content-repository';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: '归档' };

interface MonthRow {
  ym: string;
  cnt: number;
}

/**
 * 全站按月归档索引：按 publishedAt 聚合 PUBLISHED 文章，按年分组展示，
 * 每个月链接到 `/archive/[year]/[month]` 列表页。
 *
 * 数据查询使用原生 SQL 的 DATE_FORMAT —— Prisma 的高层 API 不支持 GROUP BY date trunc，
 * 走 $queryRaw 比 N+1 查询代价低很多。
 */
export default async function ArchiveIndexPage() {
  const rows: MonthRow[] = (await (await getContentRepository()).listPublicArchiveMonths()).map(
    (row) => ({ ym: row.yearMonth, cnt: row.count }),
  );

  // 按年分组：{ '2025': [{ym: '2025-11', cnt: 4}, ...], ... }
  const byYear: Record<string, MonthRow[]> = {};
  for (const r of rows) {
    const year = r.ym.slice(0, 4);
    (byYear[year] ??= []).push(r);
  }
  const years = Object.keys(byYear).sort((a, b) => b.localeCompare(a));
  const totalPosts = rows.reduce((sum, r) => sum + Number(r.cnt), 0);

  return (
    <SiteShell>
      <main className="container py-8 sm:py-10">
        <header className="mb-6">
          <div className="bg-primary/12 inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-medium text-primary">
            <Calendar className="h-3 w-3" />
            归档
          </div>
          <h1 className="mt-3 font-display text-3xl font-bold sm:text-4xl">按月归档</h1>
          <p className="mt-1 text-sm text-foreground/60">
            共 <strong className="text-foreground/80">{totalPosts}</strong> 篇文章 · 跨{' '}
            <strong className="text-foreground/80">{years.length}</strong> 个年度
          </p>
        </header>

        {years.length === 0 ? (
          <p className="grid place-items-center rounded-2xl border border-dashed border-border/60 bg-card/40 py-16 text-xs text-foreground/45">
            暂无已发布文章
          </p>
        ) : (
          <div className="space-y-6">
            {years.map((year) => (
              <section
                key={year}
                className="rounded-2xl border border-border/60 bg-card/60 p-5 shadow-card-soft backdrop-blur"
              >
                <h2 className="mb-3 font-display text-lg font-semibold text-foreground/85">
                  {year} 年
                </h2>
                <ul className="flex flex-wrap gap-2">
                  {byYear[year].map((m) => {
                    const month = m.ym.slice(5, 7);
                    return (
                      <li key={m.ym}>
                        <Link
                          href={`/archive/${year}/${month}`}
                          className="group inline-flex items-center gap-2 rounded-full border border-border/40 bg-background/60 px-3 py-1.5 text-xs transition hover:border-primary/40 hover:bg-primary/5"
                        >
                          <span className="font-medium text-foreground/85">{Number(month)} 月</span>
                          <span className="rounded-full bg-foreground/10 px-1.5 py-0.5 text-[10px] text-foreground/60 group-hover:bg-primary/15 group-hover:text-primary">
                            {Number(m.cnt)} 篇
                          </span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}
          </div>
        )}
      </main>
    </SiteShell>
  );
}
