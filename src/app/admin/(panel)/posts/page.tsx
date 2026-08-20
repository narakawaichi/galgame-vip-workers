import Link from 'next/link';
import { Plus } from 'lucide-react';
import { FormSelect } from '@/components/ui/form-select';
import {
  CONTENT_POST_STATUSES,
  CONTENT_POST_TYPES,
  getContentRepository,
  type ContentPostStatus,
  type ContentPostType,
} from '@/lib/content-repository';
import { PostsTable, type PostRow } from './posts-table';

export const dynamic = 'force-dynamic';
export const metadata = { title: '所有文章' };

export default async function AdminPostsPage({
  searchParams,
}: {
  searchParams: Promise<{ type?: string; status?: string; q?: string; page?: string }>;
}) {
  const query = await searchParams;
  const page = Math.max(1, Number(query.page || 1));
  const pageSize = 20;

  const type = CONTENT_POST_TYPES.includes(query.type as ContentPostType)
    ? (query.type as ContentPostType)
    : undefined;
  const status = CONTENT_POST_STATUSES.includes(query.status as ContentPostStatus)
    ? (query.status as ContentPostStatus)
    : undefined;
  const repository = await getContentRepository();
  const { items, total } = await repository.listAdminPosts({
    type,
    status,
    search: query.q,
    page,
    pageSize,
    // 管理列表按发布时间排序；草稿/未发布文章回退到创建时间。
    sort: 'PUBLISHED',
  });

  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  // 序列化为 client component 可接收的纯 JSON
  const rows: PostRow[] = items.map((p) => ({
    id: p.id,
    numericId: p.numericId ?? 0,
    type: p.type,
    status: p.status,
    title: p.title,
    slug: p.slug,
    pinned: p.pinned,
    publishedAtIso: p.publishedAt ?? p.createdAt,
    author: { displayName: p.author.displayName },
    category: p.category ? { name: p.category.name } : null,
    commentCount: p.commentsCount,
  }));

  return (
    <div className="space-y-5">
      <header className="flex items-center justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold">所有文章</h1>
          <p className="mt-1 text-xs text-foreground/55">共 {total} 篇</p>
        </div>
        <Link
          href="/admin/posts/new"
          className="tappable inline-flex items-center gap-1.5 rounded-full bg-primary px-4 py-2 text-xs font-medium text-primary-foreground shadow-glow-fuji"
        >
          <Plus className="h-3.5 w-3.5" />
          新建文章
        </Link>
      </header>

      <form
        noValidate
        className="flex flex-wrap items-center gap-2 rounded-2xl border border-border/60 bg-card p-3 shadow-card-soft"
      >
        <FormSelect
          name="type"
          defaultValue={query.type ?? ''}
          triggerClassName="h-9 w-32 rounded-xl text-xs"
          options={[
            { value: '', label: '全部类型' },
            { value: 'ARTICLE', label: '普通文章' },
            { value: 'GAME', label: '游戏' },
            { value: 'PHOTO', label: '图片' },
          ]}
        />
        <FormSelect
          name="status"
          defaultValue={query.status ?? ''}
          triggerClassName="h-9 w-32 rounded-xl text-xs"
          options={[
            { value: '', label: '全部状态' },
            { value: 'PUBLISHED', label: '已发布' },
            { value: 'SCHEDULED', label: '定时' },
            { value: 'DRAFT', label: '草稿' },
            { value: 'PRIVATE', label: '私密' },
            { value: 'TRASH', label: '回收站' },
          ]}
        />
        <input
          name="q"
          defaultValue={query.q ?? ''}
          placeholder="搜索标题 / slug / 摘要"
          className="h-9 flex-1 rounded-xl border border-border bg-background px-3 text-xs"
        />
        <button
          type="submit"
          className="h-9 rounded-xl bg-primary px-4 text-xs font-medium text-primary-foreground"
        >
          筛选
        </button>
      </form>

      <PostsTable items={rows} />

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
