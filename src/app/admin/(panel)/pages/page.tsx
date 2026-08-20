import Link from 'next/link';
import { Plus } from 'lucide-react';
import { FormSelect } from '@/components/ui/form-select';
import { listAdminPages } from '@/lib/pages-menus-repository';
import { PagesTable, type PageRow } from './pages-table';

export const dynamic = 'force-dynamic';
export const metadata = { title: '页面' };

export default async function AdminPagesPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; q?: string; page?: string }>;
}) {
  const query = await searchParams;
  const page = Math.max(1, Number(query.page || 1));
  const pageSize = 20;
  const { items, total } = await listAdminPages({
    status: query.status,
    query: query.q,
    page,
    pageSize,
  });

  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  const rows: PageRow[] = items.map((p) => ({
    id: p.id,
    title: p.title,
    slug: p.slug,
    status: p.status as PageRow['status'],
    publishedAtIso: p.publishedAt ?? p.createdAt,
    author: { displayName: p.author.displayName },
  }));

  return (
    <div className="space-y-5">
      <header className="flex items-center justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold">页面</h1>
          <p className="mt-1 text-xs text-foreground/55">
            独立的长青静态内容（关于、使用说明等），URL：<code>/page/[slug]</code>
            ，共 {total} 个
          </p>
        </div>
        <Link
          href="/admin/pages/new"
          className="tappable inline-flex items-center gap-1.5 rounded-full bg-primary px-4 py-2 text-xs font-medium text-primary-foreground shadow-glow-fuji"
        >
          <Plus className="h-3.5 w-3.5" />
          新建页面
        </Link>
      </header>

      <form
        noValidate
        className="flex flex-wrap items-center gap-2 rounded-2xl border border-border/60 bg-card p-3 shadow-card-soft"
      >
        <FormSelect
          name="status"
          defaultValue={query.status ?? ''}
          triggerClassName="h-9 w-32 rounded-xl text-xs"
          options={[
            { value: '', label: '全部状态' },
            { value: 'PUBLISHED', label: '已发布' },
            { value: 'DRAFT', label: '草稿' },
            { value: 'PRIVATE', label: '私密' },
            { value: 'TRASH', label: '回收站' },
          ]}
        />
        <input
          name="q"
          defaultValue={query.q ?? ''}
          placeholder="搜索标题 / slug"
          className="h-9 flex-1 rounded-xl border border-border bg-background px-3 text-xs"
        />
        <button
          type="submit"
          className="h-9 rounded-xl bg-primary px-4 text-xs font-medium text-primary-foreground"
        >
          筛选
        </button>
      </form>

      <PagesTable items={rows} />

      {totalPages > 1 && (
        <div className="flex items-center justify-end gap-2 text-xs text-foreground/55">
          <span>
            第 {page} / {totalPages} 页
          </span>
          {page > 1 && (
            <Link
              href={{ query: { ...query, page: String(page - 1) } }}
              className="rounded-full border border-border/60 px-3 py-1 hover:bg-foreground/5"
            >
              上一页
            </Link>
          )}
          {page < totalPages && (
            <Link
              href={{ query: { ...query, page: String(page + 1) } }}
              className="rounded-full border border-border/60 px-3 py-1 hover:bg-foreground/5"
            >
              下一页
            </Link>
          )}
        </div>
      )}
    </div>
  );
}
