'use client';

/**
 * Author 公开主页 · Tabs + 子筛选 + 排序导航
 *
 *  纯客户端组件 —— 不拉数据，只渲染导航 UI 并用 next/link 切换 URL searchParams。
 *  服务端 page.tsx 读 searchParams 后查对应内容、渲染列表。
 *
 *  设计：
 *    Tab nav（必选）：
 *      - posts(文章)
 *      - comments(评论)
 *    子 tab（仅 posts）：game(游戏 默认) / photo(图片)
 *    排序下拉（所有 tab，下面 SORT_OPTIONS）
 *
 */

import Link from 'next/link';
import { FileText, MessageSquare, Gamepad2, ImageIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

export type AuthorTab = 'posts' | 'comments';
export type PostSubType = 'game' | 'photo';
export type SortKey = 'newest' | 'oldest' | 'commented';

interface Props {
  username: string;
  activeTab: AuthorTab;
  subType: PostSubType;
  sort: SortKey;
}

const TAB_META: Record<
  AuthorTab,
  { label: string; Icon: React.ComponentType<{ className?: string }>; tint: string }
> = {
  posts: { label: '文章', Icon: FileText, tint: 'text-fuji-500' },
  comments: { label: '评论', Icon: MessageSquare, tint: 'text-matcha-500' },
};

const SORT_OPTIONS: Record<SortKey, string> = {
  newest: '最新',
  oldest: '最早',
  commented: '评论最多',
};

// 评论 tab 仅支持时间排序。
const COMMENTS_SORTS: SortKey[] = ['newest', 'oldest'];

export function AuthorTabs({ username, activeTab, subType, sort }: Props) {
  function tabHref(t: AuthorTab) {
    if (t === 'posts') {
      // 切到 posts 时保留子 tab + 排序
      return `/author/${username}?tab=posts&type=${subType}&sort=${sort}`;
    }
    return `/author/${username}?tab=${t}&sort=${sort}`;
  }

  function subTypeHref(s: PostSubType) {
    return `/author/${username}?tab=posts&type=${s}&sort=${sort}`;
  }

  function sortHref(k: SortKey) {
    if (activeTab === 'posts') {
      return `/author/${username}?tab=posts&type=${subType}&sort=${k}`;
    }
    return `/author/${username}?tab=${activeTab}&sort=${k}`;
  }

  const availableSorts: SortKey[] =
    activeTab === 'comments' ? COMMENTS_SORTS : (Object.keys(SORT_OPTIONS) as SortKey[]);

  return (
    <div className="space-y-3">
      {/* 主 tab nav */}
      <nav className="flex flex-wrap items-center gap-1 rounded-2xl border border-border/60 bg-card/85 p-1.5 shadow-card-soft backdrop-blur">
        {(Object.keys(TAB_META) as AuthorTab[]).map((t) => {
          const { label, Icon, tint } = TAB_META[t];
          const active = t === activeTab;
          return (
            <Link
              key={t}
              href={tabHref(t)}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-sm transition',
                active
                  ? 'bg-primary text-primary-foreground shadow'
                  : 'text-foreground/70 hover:bg-foreground/5 hover:text-foreground',
              )}
            >
              <Icon className={cn('h-3.5 w-3.5', !active && tint)} />
              {label}
            </Link>
          );
        })}
      </nav>

      {/* 子 tab (仅 posts) + 排序下拉 */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        {activeTab === 'posts' ? (
          <div className="inline-flex rounded-xl border border-border/60 bg-card/85 p-0.5 text-xs">
            <Link
              href={subTypeHref('game')}
              className={cn(
                'inline-flex items-center gap-1 rounded-lg px-2.5 py-1 transition',
                subType === 'game'
                  ? 'bg-primary/15 text-primary'
                  : 'text-foreground/60 hover:text-foreground',
              )}
            >
              <Gamepad2 className="h-3 w-3" />
              游戏
            </Link>
            <Link
              href={subTypeHref('photo')}
              className={cn(
                'inline-flex items-center gap-1 rounded-lg px-2.5 py-1 transition',
                subType === 'photo'
                  ? 'bg-primary/15 text-primary'
                  : 'text-foreground/60 hover:text-foreground',
              )}
            >
              <ImageIcon className="h-3 w-3" />
              图片
            </Link>
          </div>
        ) : (
          <span />
        )}

        <div className="inline-flex flex-wrap items-center gap-1 text-[11px] text-foreground/55">
          <span className="mr-1">排序：</span>
          {availableSorts.map((k) => (
            <Link
              key={k}
              href={sortHref(k)}
              className={cn(
                'rounded-full px-2 py-0.5 transition',
                sort === k
                  ? 'bg-primary/15 text-primary'
                  : 'text-foreground/55 hover:text-foreground',
              )}
            >
              {SORT_OPTIONS[k]}
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}
