import Link from 'next/link';
import { ImageIcon, MessageSquare, Pin } from 'lucide-react';
import { MasonryGrid } from '@/components/public/masonry-grid';
import { PostCard, type ViewerNsfw } from '@/components/public/post-card';
import { MediaImage } from '@/components/public/media-image';
import { GameResourceCard } from '@/components/public/game-resource-card';
import type { PostCardItem } from '@/lib/post';
import { postUrl } from '@/lib/url';

export type PostListDisplay = 'masonry' | 'fixed-card' | 'list' | 'photo';

interface Props {
  items: PostCardItem[];
  viewer: ViewerNsfw;
  display: PostListDisplay;
}

/**
 * 文章列表的 4 种展示样式，所有卡片样式都用同一组数据：
 *
 *   - masonry：当前默认的瀑布流（混合高度卡片，PostCard 内部已根据 type 区分）
 *   - fixed-card：固定 16:9 封面 + 标题 + 元数据，整齐网格
 *   - list：横向卡片，左图右文，密度高，适合展示更多条目
 *   - photo：图片风（5 列瀑布缩略图，整体偏大图、标题悬浮）
 *
 * 这里实现非 masonry 的 3 种；masonry 仍由调用方传入 PostCard 渲染。
 */
export function PostList({ items, viewer, display }: Props) {
  if (display === 'masonry') {
    return (
      <MasonryGrid>
        {items.map((p) => (
          <PostCard key={p.id} post={p} viewer={viewer} />
        ))}
      </MasonryGrid>
    );
  }
  if (display === 'fixed-card') return <FixedCardGrid items={items} viewer={viewer} />;
  if (display === 'list') return <CompactList items={items} viewer={viewer} />;
  return <PhotoGrid items={items} viewer={viewer} />;
}

// ────────────────────────────────────────────────
// 1. 固定卡片网格：3-4 列，每张相同尺寸
// ────────────────────────────────────────────────

function FixedCardGrid({ items, viewer }: { items: PostCardItem[]; viewer: ViewerNsfw }) {
  return (
    <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-5">
      {items.map((p) => (
        <li key={p.id}>
          {p.type === 'GAME' ? (
            <GameResourceCard
              title={p.title}
              coverUrl={p.coverUrl}
              iconUrl={p.iconUrl}
              identifier={p.game?.steamAppId ? `AppID ${p.game.steamAppId}` : 'AppID 未填写'}
              category={
                p.category ? { name: p.category.name, href: `/category/${p.category.slug}` } : null
              }
              steamAppId={p.game?.steamAppId}
              releaseDate={p.game?.releaseDate}
              developer={p.game?.developer}
              href={postUrl(p.numericId)}
              downloadHref={postUrl(p.numericId)}
              emptyLabel="暂无下载资源"
            />
          ) : p.type === 'ARTICLE' ? (
            <PostCard post={p} viewer={viewer} />
          ) : (
            <CardLink post={p} viewer={viewer}>
              <div className="aspect-[16/10] overflow-hidden rounded-2xl bg-muted/40 ring-1 ring-border/40">
                {p.coverUrl ? (
                  <MediaImage
                    src={p.coverUrl}
                    alt={p.title}
                    className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                    loading="lazy"
                  />
                ) : (
                  <div className="grid h-full place-items-center text-foreground/30">
                    <ImageIcon className="h-8 w-8" />
                  </div>
                )}
              </div>
              <div className="mt-2.5 px-0.5">
                <div className="flex items-center gap-1 text-[10px] uppercase tracking-wider text-foreground/55">
                  {p.pinned && <Pin className="h-3 w-3 text-primary" />}
                  {p.category?.name ?? p.type}
                </div>
                <h3 className="mt-0.5 line-clamp-2 text-sm font-semibold leading-snug">{p.title}</h3>
                <Stats post={p} className="mt-1.5" />
              </div>
            </CardLink>
          )}
        </li>
      ))}
    </ul>
  );
}

// ────────────────────────────────────────────────
// 2. 紧凑横向列表：左图右文，单列
// ────────────────────────────────────────────────

function CompactList({ items, viewer }: { items: PostCardItem[]; viewer: ViewerNsfw }) {
  return (
    <ul className="space-y-2.5">
      {items.map((p) => (
        <li key={p.id}>
          {p.type === 'GAME' ? (
            <GameResourceCard
              title={p.title}
              coverUrl={p.coverUrl}
              iconUrl={p.iconUrl}
              identifier={p.game?.steamAppId ? `AppID ${p.game.steamAppId}` : 'AppID 未填写'}
              category={
                p.category ? { name: p.category.name, href: `/category/${p.category.slug}` } : null
              }
              steamAppId={p.game?.steamAppId}
              releaseDate={p.game?.releaseDate}
              developer={p.game?.developer}
              href={postUrl(p.numericId)}
              downloadHref={postUrl(p.numericId)}
              emptyLabel="暂无下载资源"
            />
          ) : p.type === 'ARTICLE' ? (
            <PostCard post={p} viewer={viewer} />
          ) : (
            <CardLink post={p} viewer={viewer}>
            <div className="flex items-stretch gap-3 rounded-2xl border border-border/50 bg-card/85 p-2.5 backdrop-blur-sm transition group-hover:border-primary/40 group-hover:shadow-card-soft">
              <div className="aspect-[4/3] w-32 shrink-0 overflow-hidden rounded-xl bg-muted/40 ring-1 ring-border/40">
                {p.coverUrl ? (
                  <MediaImage
                    src={p.coverUrl}
                    alt={p.title}
                    className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                    loading="lazy"
                  />
                ) : (
                  <div className="grid h-full place-items-center text-foreground/30">
                    <ImageIcon className="h-6 w-6" />
                  </div>
                )}
              </div>
              <div className="flex min-w-0 flex-1 flex-col py-0.5">
                <div className="flex items-center gap-1 text-[10px] uppercase tracking-wider text-foreground/55">
                  {p.pinned && <Pin className="h-3 w-3 text-primary" />}
                  {p.category?.name ?? p.type}
                  {p.publishedAt && (
                    <span className="text-foreground/40">
                      · {new Date(p.publishedAt).toLocaleDateString('zh-CN')}
                    </span>
                  )}
                </div>
                <h3 className="mt-0.5 line-clamp-2 text-sm font-semibold leading-snug">
                  {p.title}
                </h3>
                {p.excerpt && (
                  <p className="mt-1 line-clamp-2 text-xs text-foreground/60">{p.excerpt}</p>
                )}
                <Stats post={p} className="mt-auto pt-2" />
              </div>
            </div>
            </CardLink>
          )}
        </li>
      ))}
    </ul>
  );
}

// ────────────────────────────────────────────────
// 3. 图片网格：固定纵横比 + 悬浮标题；适合 PHOTO 类型
// ────────────────────────────────────────────────

function PhotoGrid({ items, viewer }: { items: PostCardItem[]; viewer: ViewerNsfw }) {
  return (
    <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
      {items.map((p) => (
        <li key={p.id} className="group relative">
          {p.type === 'ARTICLE' ? (
            <PostCard post={p} viewer={viewer} />
          ) : (
          <CardLink post={p} viewer={viewer}>
            <div className="aspect-[3/4] overflow-hidden rounded-2xl bg-muted/40">
              {p.coverUrl ? (
                <MediaImage
                  src={p.coverUrl}
                  alt={p.title}
                  className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                  loading="lazy"
                />
              ) : (
                <div className="grid h-full place-items-center text-foreground/30">
                  <ImageIcon className="h-8 w-8" />
                </div>
              )}
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/40 to-transparent p-3 text-white">
                <h3 className="line-clamp-2 text-xs font-semibold leading-snug">{p.title}</h3>
                {p.galleryCount > 0 && (
                  <div className="mt-1 inline-flex items-center gap-1 rounded-full bg-white/20 px-2 py-0.5 text-[10px] backdrop-blur">
                    <ImageIcon className="h-2.5 w-2.5" />
                    {p.galleryCount} 张
                  </div>
                )}
              </div>
            </div>
          </CardLink>
          )}
        </li>
      ))}
    </ul>
  );
}

// ────────────────────────────────────────────────
// 共用内部
// ────────────────────────────────────────────────

function CardLink({
  post,
  viewer,
  children,
}: {
  post: PostCardItem;
  viewer: ViewerNsfw;
  children: React.ReactNode;
}) {
  // 简化处理：上层已传入 hideNsfw 过滤；这里仅在 viewer!=allowed 时给 NSFW 卡片打蒙板提示
  const masked = post.nsfw && viewer !== 'allowed';
  return (
    <Link href={postUrl(post.numericId)} className="group block">
      <div className="relative">
        {children}
        {masked && (
          <div className="absolute inset-0 grid place-items-center rounded-2xl bg-black/65 text-[11px] text-white">
            18+ 内容已蒙板
          </div>
        )}
      </div>
    </Link>
  );
}

function Stats({ post, className }: { post: PostCardItem; className?: string }) {
  return (
    <div className={`flex items-center gap-2.5 text-[11px] text-foreground/55 ${className ?? ''}`}>
      <span className="inline-flex items-center gap-0.5">
        <MessageSquare className="h-3 w-3" />
        {post.commentsCount}
      </span>
    </div>
  );
}
