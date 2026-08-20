'use client';

import { useTransition } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Link2, X } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface FriendLinkFilterCategory {
  name: string;
  count: number;
}

export function FriendLinksFilterBar({
  categories,
  total,
}: {
  categories: FriendLinkFilterCategory[];
  total: number;
}) {
  const router = useRouter();
  const params = useSearchParams();
  const [isPending, startTransition] = useTransition();
  const activeCategory = params.get('category') || '';

  function go(category: string | null) {
    const next = new URLSearchParams(params.toString());
    if (category) next.set('category', category);
    else next.delete('category');
    const query = next.toString();
    startTransition(() => router.replace(query ? `?${query}` : '?', { scroll: false }));
  }

  return (
    <div
      className={cn(
        'sticky top-16 z-20 -mx-4 mb-8 rounded-2xl border border-border/40 bg-card/85 px-4 py-3 backdrop-blur-xl shadow-card-soft sm:mx-0 sm:px-5',
        isPending && 'opacity-70',
      )}
    >
      <div className="flex flex-col gap-2.5">
        <div className="flex items-center justify-between gap-2 text-xs text-foreground/55">
          <span>
            共 <span className="font-semibold text-foreground/85">{total}</span> 个站点
            {activeCategory && (
              <span className="ml-2 text-foreground/65">
                · 分类：
                <span className="font-medium text-primary">{activeCategory}</span>
              </span>
            )}
          </span>
          {activeCategory && (
            <button
              type="button"
              onClick={() => go(null)}
              className="inline-flex items-center gap-1 rounded-full bg-foreground/5 px-2.5 py-1 text-[11px] hover:bg-foreground/10"
            >
              <X className="h-3 w-3" />
              重置筛选
            </button>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 inline-flex w-16 shrink-0 items-center gap-1 text-[11px] font-medium uppercase tracking-wider text-foreground/45">
            <Link2 className="h-3 w-3" /> 分类
          </span>
          <button
            type="button"
            onClick={() => go(null)}
            className={cn(
              'inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] transition',
              !activeCategory
                ? 'bg-primary text-primary-foreground shadow-glow-fuji'
                : 'border border-border/40 bg-background/60 text-foreground/65 hover:border-primary/40 hover:text-foreground',
            )}
          >
            全部
          </button>
          {categories.map((category) => {
            const active = activeCategory === category.name;
            return (
              <button
                key={category.name}
                type="button"
                onClick={() => go(active ? null : category.name)}
                className={cn(
                  'inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] transition',
                  active
                    ? 'bg-primary text-primary-foreground shadow-glow-fuji'
                    : 'border border-border/40 bg-background/60 text-foreground/65 hover:border-primary/40 hover:text-foreground',
                )}
              >
                {category.name}
                <span className="text-[10px] opacity-65">({category.count})</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
