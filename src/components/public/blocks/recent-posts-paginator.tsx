'use client';

import { useState } from 'react';
import { usePathname } from 'next/navigation';
import { ChevronLeft, ChevronRight, Loader2 } from 'lucide-react';
import { PostCard, type ViewerNsfw } from '@/components/public/post-card';
import { MasonryGrid } from '@/components/public/masonry-grid';
import type { PostCardItem } from '@/lib/post';
import { api, ApiError } from '@/lib/fetcher';
import { cn } from '@/lib/utils';

interface PageResp {
  items: PostCardItem[];
  nextCursor: string | null;
  total: number | null;
  pageSize: number | null;
  page: number | null;
}

type PublicPostsQuery = Record<string, string | undefined>;

interface BaseProps {
  initialItems: PostCardItem[];
  initialCursor: string | null;
  total: number | null;
  pageSize: number;
  viewer: ViewerNsfw;
  /**
   * 传给 /api/public/posts 的查询参数，不含 page / limit；会自动带上 hideNsfw 等筛选条件。
   */
  apiQuery: PublicPostsQuery;
  /**
   * 当前页面用于更新地址栏的基础 query string，不含 page。
   */
  baseQuery: string;
  mode: 'ajax' | 'numeric';
  initialPage?: number;
}

/**
 * 公共文章列表分页器。
 *
 * - ajax：按 cursor 追加下一页
 * - numeric：按 page 替换当前页
 *
 * 统一用于首页最新发布块，以及分类 / 标签 / 搜索结果列表。
 */
export function PublicPostsPaginator(props: BaseProps) {
  if (props.mode === 'ajax') return <AjaxPaginator {...props} />;
  return <NumericPaginator {...props} />;
}

export const RecentPostsPaginator = PublicPostsPaginator;

function AjaxPaginator({ initialItems, initialCursor, viewer, apiQuery }: BaseProps) {
  const [items, setItems] = useState(initialItems);
  const [cursor, setCursor] = useState<string | null>(initialCursor);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function loadMore() {
    if (!cursor || loading) return;
    setLoading(true);
    setError(null);
    try {
      const data = await api<PageResp>(buildApiUrl({ ...apiQuery, cursor }));
      setItems((prev) => [...prev, ...data.items]);
      setCursor(data.nextCursor);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : '加载失败');
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <MasonryGrid>
        {items.map((p) => (
          <PostCard key={p.id} post={p} viewer={viewer} />
        ))}
      </MasonryGrid>
      <div className="mt-6 flex justify-center">
        {cursor ? (
          <button
            type="button"
            onClick={loadMore}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-full border border-border/60 bg-card px-5 py-2 text-sm font-medium transition hover:border-primary/50 hover:text-primary disabled:opacity-60"
          >
            {loading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            {loading ? '加载中…' : '加载更多'}
          </button>
        ) : items.length > 0 ? (
          <p className="text-xs text-foreground/45">— 已经到底了 —</p>
        ) : null}
      </div>
      {error && <p className="mt-2 text-center text-xs text-destructive">{error}</p>}
    </>
  );
}

function NumericPaginator({
  initialItems,
  total,
  pageSize,
  viewer,
  apiQuery,
  baseQuery,
  initialPage = 1,
}: BaseProps) {
  const pathname = usePathname();
  const [items, setItems] = useState(initialItems);
  const [page, setPage] = useState(initialPage);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const totalPages = total && pageSize ? Math.max(1, Math.ceil(total / pageSize)) : 1;

  async function gotoPage(target: number) {
    if (target === page || loading || target < 1 || target > totalPages) return;
    setLoading(true);
    setError(null);
    try {
      const data = await api<PageResp>(buildApiUrl({ ...apiQuery, page: String(target), limit: String(pageSize) }));
      setItems(data.items);
      setPage(target);
      syncUrl(pathname, baseQuery, target);
      if (typeof window !== 'undefined') {
        window.scrollTo({ top: Math.max(window.scrollY - 80, 0), behavior: 'smooth' });
      }
    } catch (e) {
      setError(e instanceof ApiError ? e.message : '加载失败');
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <MasonryGrid>
        {items.map((p) => (
          <PostCard key={p.id} post={p} viewer={viewer} />
        ))}
      </MasonryGrid>
      {totalPages > 1 && (
        <nav className="mt-8 flex flex-wrap items-center justify-center gap-1.5" aria-label="翻页">
          <PageButton
            disabled={page === 1 || loading}
            onClick={() => void gotoPage(page - 1)}
            ariaLabel="上一页"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
            上一页
          </PageButton>

          {pageNumbers(page, totalPages).map((n, i) =>
            n === '…' ? (
              <span key={`gap-${i}`} className="px-2 text-xs text-foreground/45">
                …
              </span>
            ) : (
              <PageButton
                key={n}
                active={n === page}
                disabled={loading}
                onClick={() => void gotoPage(n)}
                ariaLabel={`第 ${n} 页`}
              >
                {n}
              </PageButton>
            ),
          )}

          <PageButton
            disabled={page === totalPages || loading}
            onClick={() => void gotoPage(page + 1)}
            ariaLabel="下一页"
          >
            下一页
            <ChevronRight className="h-3.5 w-3.5" />
          </PageButton>
        </nav>
      )}
      {error && <p className="mt-2 text-center text-xs text-destructive">{error}</p>}
    </>
  );
}

function PageButton({
  active,
  disabled,
  onClick,
  ariaLabel,
  children,
}: {
  active?: boolean;
  disabled?: boolean;
  onClick: () => void;
  ariaLabel: string;
  children: React.ReactNode;
}) {
  const cls = cn(
    'inline-flex min-w-[2.25rem] items-center justify-center gap-1 rounded-lg px-2.5 py-1.5 text-xs transition',
    active
      ? 'bg-primary text-primary-foreground shadow-glow-fuji'
      : 'border border-border/60 bg-card hover:border-primary/50 hover:text-primary',
    disabled && 'pointer-events-none opacity-40',
  );

  if (active || disabled) {
    return (
      <span className={cls} aria-current={active ? 'page' : undefined}>
        {children}
      </span>
    );
  }

  return (
    <button type="button" aria-label={ariaLabel} className={cls} onClick={onClick}>
      {children}
    </button>
  );
}

function pageNumbers(current: number, total: number): (number | '…')[] {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  const arr: (number | '…')[] = [1];
  const left = Math.max(2, current - 1);
  const right = Math.min(total - 1, current + 1);
  if (left > 2) arr.push('…');
  for (let i = left; i <= right; i += 1) arr.push(i);
  if (right < total - 1) arr.push('…');
  arr.push(total);
  return arr;
}

function buildApiUrl(params: PublicPostsQuery): string {
  const u = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value) u.set(key, value);
  });
  return `/api/public/posts?${u.toString()}`;
}

function syncUrl(pathname: string, baseQuery: string, page: number) {
  if (typeof window === 'undefined') return;
  const u = new URLSearchParams(baseQuery);
  if (page === 1) u.delete('page');
  else u.set('page', String(page));
  const qs = u.toString();
  const nextUrl = qs ? `${pathname}?${qs}` : pathname;
  window.history.replaceState(window.history.state, '', nextUrl);
}