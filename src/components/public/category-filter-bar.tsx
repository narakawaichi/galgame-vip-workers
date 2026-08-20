'use client';

import { useTransition } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  Clock,
  History,
  MessageSquare,
  Tag as TagIcon,
  X,
} from 'lucide-react';
import { cn } from '@/lib/utils';

export type CategorySort = 'latest' | 'mostCommented' | 'oldest';

const SORT_OPTIONS: { key: CategorySort; label: string; Icon: typeof Clock }[] = [
  { key: 'latest', label: '最新', Icon: Clock },
  { key: 'mostCommented', label: '讨论最多', Icon: MessageSquare },
  { key: 'oldest', label: '最早', Icon: History },
];

interface TagOpt {
  slug: string;
  name: string;
  count: number;
}

/**
 * 分类页 / 标签页 / 搜索页通用的筛选条
 *
 * - 排序切换 chips（5 种）
 * - 标签筛选 chips（多选其一；选中时高亮，再次点击取消）
 * - 所有选择都同步到 URL search params；翻到第 1 页
 * - 用 router.replace（不入历史栈），避免每次切换都污染 history
 *
 * `embedded`：当组件被宿主面板包裹时（如搜索页统一筛选面板），不渲染自己的
 * 外框、sticky 与背景，只输出内部行。`extraReset` 列出宿主侧需要在重置时
 * 一并清掉的 URL 参数键。
 */
export function CategoryFilterBar({
  tags,
  total,
  embedded = false,
  extraReset = [],
}: {
  tags: TagOpt[];
  total: number;
  embedded?: boolean;
  extraReset?: string[];
}) {
  const router = useRouter();
  const params = useSearchParams();
  const [isPending, startTransition] = useTransition();

  const sort = (params.get('sort') as CategorySort) || 'latest';
  const activeTag = params.get('tag') || '';

  function go(next: Record<string, string | null>) {
    const u = new URLSearchParams(params.toString());
    Object.entries(next).forEach(([k, v]) => {
      if (v === null || v === '') u.delete(k);
      else u.set(k, v);
    });
    u.delete('page');
    const qs = u.toString();
    startTransition(() => {
      router.replace(qs ? `?${qs}` : '?', { scroll: false });
    });
  }

  const hasFilter =
    activeTag ||
    sort !== 'latest' ||
    extraReset.some((key) => params.get(key));

  const body = (
    <div className={cn('flex flex-col gap-2.5', isPending && 'opacity-70')}>
      <div className="flex items-center justify-between gap-2 text-xs text-foreground/55">
        <span>
          共 <span className="font-semibold text-foreground/85">{total}</span> 篇
          {activeTag && (
            <span className="ml-2 text-foreground/65">
              · 标签：
              <span className="font-medium text-primary">
                {tags.find((t) => t.slug === activeTag)?.name ?? activeTag}
              </span>
            </span>
          )}
        </span>
        {hasFilter && (
          <button
            type="button"
            onClick={() => {
              const reset: Record<string, string | null> = { sort: null, tag: null };
              for (const key of extraReset) reset[key] = null;
              go(reset);
            }}
            className="inline-flex items-center gap-1 rounded-full bg-foreground/5 px-2.5 py-1 text-[11px] hover:bg-foreground/10"
          >
            <X className="h-3 w-3" />
            重置筛选
          </button>
        )}
      </div>

      <FilterRow label="排序">
        {SORT_OPTIONS.map(({ key, label, Icon }) => {
          const active = sort === key;
          return (
            <button
              key={key}
              type="button"
              onClick={() => go({ sort: key === 'latest' ? null : key })}
              className={cn(
                'inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] transition',
                active
                  ? 'bg-primary text-primary-foreground shadow-glow-fuji'
                  : 'border border-border/40 bg-background/60 text-foreground/65 hover:border-primary/40 hover:text-foreground',
              )}
            >
              <Icon className="h-3 w-3" />
              {label}
            </button>
          );
        })}
      </FilterRow>

      {tags.length > 0 && (
        <FilterRow
          label={
            <span className="inline-flex items-center gap-1">
              <TagIcon className="h-3 w-3" />
              标签
            </span>
          }
        >
          {tags.map((t) => {
            const active = activeTag === t.slug;
            return (
              <button
                key={t.slug}
                type="button"
                onClick={() => go({ tag: active ? null : t.slug })}
                className={cn(
                  'inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] transition',
                  active
                    ? 'bg-primary text-primary-foreground shadow-glow-fuji'
                    : 'border border-border/40 bg-background/60 text-foreground/65 hover:border-primary/40 hover:text-foreground',
                )}
              >
                {t.name}
                <span className="text-[10px] opacity-65">({t.count})</span>
              </button>
            );
          })}
        </FilterRow>
      )}
    </div>
  );

  if (embedded) return body;

  return (
    <div
      className={cn(
        'sticky top-16 z-20 -mx-4 mb-6 rounded-2xl border border-border/40 bg-card/85 px-4 py-3 backdrop-blur-xl shadow-card-soft sm:mx-0 sm:px-5',
      )}
    >
      {body}
    </div>
  );
}

/**
 * 单行筛选项布局：左侧标签固定宽度，右侧 chips 自然换行，
 * 这样多行筛选项的 chip 起始位置对齐
 */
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
