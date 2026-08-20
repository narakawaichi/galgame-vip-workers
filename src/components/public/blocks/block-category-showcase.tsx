import { FileText, Gamepad2, ImageIcon } from 'lucide-react';
import { type ViewerNsfw } from '@/components/public/post-card';
import { PostList } from '@/components/public/post-list-styles';
import { SectionHeader } from '@/components/public/section-header';
import { listPublishedPosts } from '@/lib/post';
import { getCategoriesPublic } from '@/lib/site';
import type { CategoryShowcaseConfig } from '@/lib/layout/types';

/**
 * 分类展示块：
 *   - categorySlug 指定时，仅展示该分类的最新若干篇
 *   - categorySlug 留空时，自动按文章数选 Top N 分类，每个分类展示一段
 *
 * 4 种 displayStyle：
 *   - masonry：瀑布卡片（默认，原视觉）
 *   - fixed-card：固定 16:10 卡片网格
 *   - list：横向紧凑列表
 *   - photo：5 列图片网格（适合 PHOTO 分类）
 */
export async function BlockCategoryShowcase({
  config,
  viewer,
  hideNsfw,
}: {
  config: CategoryShowcaseConfig;
  viewer: ViewerNsfw;
  hideNsfw: boolean;
}) {
  const categoriesAll = await getCategoriesPublic();

  // 单分类模式
  if (config.categorySlug) {
    const cat = categoriesAll.find((c) => c.slug === config.categorySlug);
    if (!cat) return null;
    const list = await listPublishedPosts({
      categorySlug: cat.slug,
      limit: config.perCategory,
      hideNsfw,
    });
    if (list.items.length === 0) return null;
    return (
      <CategorySegment
        slug={cat.slug}
        name={cat.name}
        type={cat.type}
        description={cat.description}
        total={cat._count.posts}
        items={list.items}
        viewer={viewer}
        showMoreLink={config.showMoreLink}
        displayStyle={config.displayStyle}
      />
    );
  }

  // 自动模式
  const featured = categoriesAll
    .filter((c) => c._count.posts > 0)
    .sort((a, b) => b._count.posts - a._count.posts)
    .slice(0, config.autoCount);

  const segments = await Promise.all(
    featured.map(async (c) => ({
      cat: c,
      list: await listPublishedPosts({
        categorySlug: c.slug,
        limit: config.perCategory,
        hideNsfw,
      }),
    })),
  );

  if (segments.length === 0 || segments.every((s) => s.list.items.length === 0)) return null;

  return (
    <div className="space-y-10">
      {segments.map(({ cat, list }) =>
        list.items.length === 0 ? null : (
          <CategorySegment
            key={cat.id}
            slug={cat.slug}
            name={cat.name}
            type={cat.type}
            description={cat.description}
            total={cat._count.posts}
            items={list.items}
            viewer={viewer}
            showMoreLink={config.showMoreLink}
            displayStyle={config.displayStyle}
          />
        ),
      )}
    </div>
  );
}

function CategorySegment({
  slug,
  name,
  type,
  description,
  total,
  items,
  viewer,
  showMoreLink,
  displayStyle,
}: {
  slug: string;
  name: string;
  type: 'ARTICLE' | 'GAME' | 'PHOTO';
  description: string | null;
  total: number;
  items: Awaited<ReturnType<typeof listPublishedPosts>>['items'];
  viewer: ViewerNsfw;
  showMoreLink: boolean;
  displayStyle: CategoryShowcaseConfig['displayStyle'];
}) {
  const Icon = type === 'ARTICLE' ? FileText : type === 'GAME' ? Gamepad2 : ImageIcon;
  const eyebrow = type === 'ARTICLE' ? 'ARTICLE · 文章' : type === 'GAME' ? 'GAME · 游戏' : 'PHOTO · 图片';
  return (
    <div>
      <SectionHeader
        icon={<Icon className="h-3.5 w-3.5" />}
        eyebrow={eyebrow}
        title={name}
        description={description}
        total={total}
        moreHref={`/category/${slug}`}
        moreLabel={`查看全部 ${total} 篇`}
        showMoreLink={showMoreLink}
      />
      <PostList items={items} viewer={viewer} display={displayStyle} />
    </div>
  );
}
