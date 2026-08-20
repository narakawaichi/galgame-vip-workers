'use client';

import { useRouter } from 'next/navigation';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { cn } from '@/lib/utils';

/**
 * 通用 SSR 数字翻页器（用 <Link> 直接跳转 URL，无需客户端状态）
 *
 * 特性：
 *   - 当前页码会高亮
 *   - 总页数 ≤ 7 时全部展开；超过则首/末 + 当前页 ±1，其余用「…」缩略
 *   - 上一页 / 下一页按钮在边界时禁用
 *
 * URL 构造：把 page=N 写入现有 search params，其他参数保留
 */
export function PagePagination({
  total,
  page,
  pageSize,
  baseQuery = '',
  mode = 'LINK',
}: {
  total: number;
  page: number;
  pageSize: number;
  mode?: 'LINK' | 'AJAX';
  /** 当前 URL 上要保留的其他 query string（不含 leading ?，例如 "sort=latest&tag=cosplay"） */
  baseQuery?: string;
}) {
  const router = useRouter();
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  if (totalPages <= 1) return null;

  function buildHref(p: number): string {
    const u = new URLSearchParams(baseQuery);
    if (p === 1) u.delete('page');
    else u.set('page', String(p));
    const qs = u.toString();
    return qs ? `?${qs}` : '?';
  }

  function navigate(href: string) {
    if (mode === 'AJAX') {
      router.replace(href, { scroll: false });
      return;
    }
    router.push(href, { scroll: true });
  }

  const numbers = pageNumbers(page, totalPages);

  if (mode === 'AJAX') {
    return (
      <nav
        className="mt-8 flex flex-wrap items-center justify-center gap-3"
        aria-label="无刷新翻页"
      >
        <PageLink
          disabled={page === 1}
          href={buildHref(page - 1)}
          ariaLabel="上一页"
          onNavigate={navigate}
        >
          <ChevronLeft className="h-3.5 w-3.5" />
          上一页
        </PageLink>

        <span className="rounded-full border border-border/60 bg-card px-4 py-1.5 text-xs text-foreground/65 shadow-sm">
          第 <strong className="font-semibold text-foreground">{page}</strong> / {totalPages} 页
        </span>

        <PageLink
          disabled={page === totalPages}
          href={buildHref(page + 1)}
          ariaLabel="下一页"
          onNavigate={navigate}
        >
          下一页
          <ChevronRight className="h-3.5 w-3.5" />
        </PageLink>
      </nav>
    );
  }

  return (
    <nav
      className="mt-8 flex flex-wrap items-center justify-center gap-1.5"
      aria-label="翻页"
    >
      <PageLink
        disabled={page === 1}
        href={buildHref(page - 1)}
        ariaLabel="上一页"
        onNavigate={navigate}
      >
        <ChevronLeft className="h-3.5 w-3.5" />
        上一页
      </PageLink>

      {numbers.map((n, i) =>
        n === '…' ? (
          <span key={`gap-${i}`} className="px-2 text-xs text-foreground/45">
            …
          </span>
        ) : (
          <PageLink
            key={n}
            href={buildHref(n)}
            active={n === page}
            ariaLabel={`第 ${n} 页`}
            onNavigate={navigate}
          >
            {n}
          </PageLink>
        ),
      )}

      <PageLink
        disabled={page === totalPages}
        href={buildHref(page + 1)}
        ariaLabel="下一页"
        onNavigate={navigate}
      >
        下一页
        <ChevronRight className="h-3.5 w-3.5" />
      </PageLink>
    </nav>
  );
}

function PageLink({
  href,
  active,
  disabled,
  ariaLabel,
  onNavigate,
  children,
}: {
  href: string;
  active?: boolean;
  disabled?: boolean;
  ariaLabel: string;
  onNavigate: (href: string) => void;
  children: React.ReactNode;
}) {
  const cls = cn(
    'inline-flex min-w-[2.25rem] items-center justify-center gap-1 rounded-lg px-2.5 py-1.5 text-xs transition',
    active
      ? 'bg-primary text-primary-foreground shadow-glow-fuji'
      : 'border border-border/60 bg-card hover:border-primary/50 hover:text-primary',
    disabled && 'pointer-events-none opacity-40',
  );
  if (disabled || active) {
    return (
      <span className={cls} aria-current={active ? 'page' : undefined}>
        {children}
      </span>
    );
  }
  return (
    <button
      type="button"
      aria-label={ariaLabel}
      className={cls}
      onClick={() => onNavigate(href)}
    >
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
  for (let i = left; i <= right; i++) arr.push(i);
  if (right < total - 1) arr.push('…');
  arr.push(total);
  return arr;
}
