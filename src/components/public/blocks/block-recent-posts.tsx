import { Sparkles } from 'lucide-react';
import { MasonryGrid } from '@/components/public/masonry-grid';
import { PostCard, type ViewerNsfw } from '@/components/public/post-card';
import { SectionHeader } from '@/components/public/section-header';
import { listPublishedPosts } from '@/lib/post';
import type { RecentPostsConfig } from '@/lib/layout/types';
import { RecentPostsPaginator } from './recent-posts-paginator';

/**
 * 最新发布块：跨分类按发布时间倒序，可限定分类/标签/类型。
 *
 * pagination 模式：
 *   - none：仅渲染 limit 条静态内容（保留原有行为）
 *   - ajax：首屏渲染 pageSize，后续点击「加载更多」拉 cursor
 *   - numeric：首屏渲染 pageSize，下方显示数字翻页器
 *
 * 注意：自带 SectionHeader 与瀑布列表，BlockShell 仅提供容器/背景。
 */
export async function BlockRecentPosts({
  config,
  viewer,
  hideNsfw,
}: {
  config: RecentPostsConfig;
  viewer: ViewerNsfw;
  hideNsfw: boolean;
}) {
  const typeFilter = config.type === 'ALL' ? undefined : config.type;
  const queryShared = {
    type: typeFilter,
    categorySlug: config.categorySlug ?? undefined,
    tagSlug: config.tagSlug ?? undefined,
    hideNsfw,
  };

  if (config.pagination === 'none') {
    const list = await listPublishedPosts({
      ...queryShared,
      limit: config.limit,
    });
    if (list.items.length === 0) return null;
    return (
      <Frame config={config}>
        <MasonryGrid>
          {list.items.map((p) => (
            <PostCard key={p.id} post={p} viewer={viewer} />
          ))}
        </MasonryGrid>
      </Frame>
    );
  }

  // ajax / numeric 模式：首屏取 pageSize 条，由客户端组件接管后续翻页
  const pageSize = config.pageSize;
  if (config.pagination === 'numeric') {
    const list = await listPublishedPosts({
      ...queryShared,
      page: 1,
      limit: pageSize,
    });
    if (list.items.length === 0) return null;
    return (
      <Frame config={config}>
        <RecentPostsPaginator
          mode="numeric"
          initialItems={list.items}
          initialCursor={list.nextCursor}
          total={list.total}
          pageSize={pageSize}
          viewer={viewer}
          apiQuery={{
            type: typeFilter,
            category: config.categorySlug ?? undefined,
            tag: config.tagSlug ?? undefined,
            hideNsfw: hideNsfw ? '1' : undefined,
          }}
          baseQuery=""
        />
      </Frame>
    );
  }

  // ajax
  const list = await listPublishedPosts({
    ...queryShared,
    limit: pageSize,
  });
  if (list.items.length === 0) return null;
  return (
    <Frame config={config}>
      <RecentPostsPaginator
        mode="ajax"
        initialItems={list.items}
        initialCursor={list.nextCursor}
        total={null}
        pageSize={pageSize}
        viewer={viewer}
        apiQuery={{
          type: typeFilter,
          category: config.categorySlug ?? undefined,
          tag: config.tagSlug ?? undefined,
          hideNsfw: hideNsfw ? '1' : undefined,
        }}
        baseQuery=""
      />
    </Frame>
  );
}

function Frame({
  config,
  children,
}: {
  config: RecentPostsConfig;
  children: React.ReactNode;
}) {
  return (
    <div className="py-2">
      <SectionHeader
        icon={<Sparkles className="h-3.5 w-3.5" />}
        title={config.title}
        hint={config.description}
        showMoreLink={config.showMoreLink}
        moreHref={config.moreHref}
        moreLabel="查看全部"
      />
      {children}
    </div>
  );
}
