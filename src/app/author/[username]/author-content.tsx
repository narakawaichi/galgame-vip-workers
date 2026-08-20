/**
 * Author 公开主页 · Tab 内容（server 组件，按 tab 查询并渲染数据）
 *
 *  2 个 tab 各自独立 SQL：
 *    - posts(文章)：作者发布的 GAME / PHOTO（按子 tab 过滤）
 *    - comments(评论过)：作者发表的评论，附带原文链接
 *
 *  排序：见 sortToOrderBy（评论 tab 只支持 newest/oldest）。
 *
 *  显示：3 个文章类 tab 都用 PostCard / MasonryGrid 渲染；comments tab 用列表样式。
 *
 *  TODO（未来扩展）：分页 + 无限滚动；当前每个 tab 一次取 60 条
 */

import Link from 'next/link';
import { MessageSquare, ImageIcon, ArrowRight } from 'lucide-react';
import { getContentRepository } from '@/lib/content-repository';
import { PostCard, type ViewerNsfw } from '@/components/public/post-card';
import { MasonryGrid } from '@/components/public/masonry-grid';
import { toPostCardItem } from '@/lib/content-view';
import { postUrl } from '@/lib/url';
import { cn } from '@/lib/utils';
import type { AuthorTab, PostSubType, SortKey } from './author-tabs';

const TAKE = 60;

interface Props {
  authorId: string;
  username: string;
  viewer: ViewerNsfw;
  tab: AuthorTab;
  subType: PostSubType;
  sort: SortKey;
  /** 游客 SQL 过滤掉 nsfw */
  hideNsfw: boolean;
}

export async function AuthorContent({
  authorId,
  username,
  viewer,
  tab,
  subType,
  sort,
  hideNsfw,
}: Props) {
  if (tab === 'posts') {
    return (
      <PostsTab
        authorId={authorId}
        viewer={viewer}
        subType={subType}
        sort={sort}
        hideNsfw={hideNsfw}
      />
    );
  }
  return <CommentsTab authorId={authorId} username={username} sort={sort} hideNsfw={hideNsfw} />;
}

/* ───────── Posts ───────── */

async function PostsTab({
  authorId,
  viewer,
  subType,
  sort,
  hideNsfw,
}: {
  authorId: string;
  viewer: ViewerNsfw;
  subType: PostSubType;
  sort: SortKey;
  hideNsfw: boolean;
}) {
  const posts = await (
    await getContentRepository()
  ).listPublicAuthorPosts(authorId, {
    type: subType === 'game' ? 'GAME' : 'PHOTO',
    sort: toAuthorSort(sort),
    hideNsfw,
    limit: TAKE,
  });
  const items = posts.map(toPostCardItem);
  if (items.length === 0) {
    return (
      <Empty
        text={subType === 'game' ? '还没有发布任何游戏' : '还没有发布任何图片'}
        hint="去发布一些精彩内容吧"
      />
    );
  }
  return (
    <MasonryGrid>
      {items.map((p) => (
        <PostCard key={p.id} post={p} viewer={viewer} />
      ))}
    </MasonryGrid>
  );
}

/* ───────── Comments ───────── */

async function CommentsTab({
  authorId,
  username,
  sort,
  hideNsfw,
}: {
  authorId: string;
  username: string;
  sort: SortKey;
  hideNsfw: boolean;
}) {
  const comments = await (
    await getContentRepository()
  ).listPublicAuthorComments(authorId, {
    oldest: sort === 'oldest',
    hideNsfw,
    limit: TAKE,
  });

  if (comments.length === 0) {
    return <Empty text="还没有发表过评论" hint="找到喜欢的作品聊几句吧" />;
  }

  return (
    <ul className="space-y-2">
      {comments.map((c) => (
        <li
          key={c.id}
          className="rounded-2xl border border-border/60 bg-card p-3 shadow-card-soft transition hover:border-primary/40"
        >
          <Link
            href={postUrl(c.post.numericId ?? 0)}
            className="group flex items-start gap-3 sm:gap-4"
          >
            {c.post.cover?.url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={c.post.cover.url}
                alt={c.post.title}
                className="h-16 w-16 shrink-0 rounded-lg object-cover ring-1 ring-border/40 sm:h-20 sm:w-20"
                referrerPolicy="no-referrer"
              />
            ) : (
              <span className="grid h-16 w-16 shrink-0 place-items-center rounded-lg bg-muted text-foreground/30 sm:h-20 sm:w-20">
                <ImageIcon className="h-5 w-5" />
              </span>
            )}
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2 text-[11px] text-foreground/55">
                <span className="inline-flex items-center gap-0.5">
                  <MessageSquare className="h-3 w-3" />
                  在《
                  <span className="line-clamp-1 max-w-[260px] font-medium text-foreground/80 transition group-hover:text-primary">
                    {c.post.title}
                  </span>
                  》留言
                </span>
                <span>· {new Date(c.createdAt).toLocaleString('zh-CN')}</span>
                {c.status === 'PENDING' && (
                  <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-medium text-amber-700 dark:text-amber-300">
                    审核中
                  </span>
                )}
              </div>
              <p className="mt-1.5 line-clamp-2 text-sm leading-relaxed text-foreground/85">
                {c.content}
              </p>
            </div>
            <ArrowRight className="mt-1 h-4 w-4 shrink-0 text-foreground/30 transition group-hover:translate-x-0.5 group-hover:text-primary" />
          </Link>
        </li>
      ))}
    </ul>
  );
}

/* ───────── 工具 ───────── */

function toAuthorSort(sort: SortKey) {
  switch (sort) {
    case 'oldest':
      return 'OLDEST' as const;
    case 'commented':
      return 'COMMENTED' as const;
    case 'newest':
    default:
      return 'NEWEST' as const;
  }
}

function Empty({ text, hint }: { text: string; hint?: string }) {
  return (
    <div className={cn('rounded-2xl border border-dashed border-border/60 py-12 text-center')}>
      <p className="text-sm text-foreground/55">{text}</p>
      {hint && <p className="mt-1 text-xs text-foreground/40">{hint}</p>}
    </div>
  );
}
