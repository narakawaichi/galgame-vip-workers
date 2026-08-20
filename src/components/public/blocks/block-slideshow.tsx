import type { SlideshowConfig } from '@/lib/layout/types';
import { postUrl } from '@/lib/url';
import { getContentRepository } from '@/lib/content-repository';
import { SlideshowCarousel, type CarouselItem } from './slideshow-carousel';

/** 首页幻灯片：手动图片或从 D1 已发布文章生成。 */
export async function BlockSlideshow({ config }: { config: SlideshowConfig }) {
  const items =
    config.source === 'manual'
      ? config.slides.filter((slide) => slide.imageUrl).map<CarouselItem>((slide) => ({
          imageUrl: slide.imageUrl,
          title: slide.title || undefined,
          subtitle: slide.subtitle || undefined,
          href: slide.href,
        }))
      : await fetchPostsAsSlides(config);

  if (items.length === 0) return null;
  return (
    <SlideshowCarousel
      items={items}
      aspectRatio={config.aspectRatio}
      autoplay={config.autoplay}
      intervalMs={config.intervalMs}
    />
  );
}

async function fetchPostsAsSlides(config: SlideshowConfig): Promise<CarouselItem[]> {
  const repo = await getContentRepository();
  const list = await repo.listPublicPosts({
    type: config.postsType === 'ALL' ? undefined : config.postsType,
    sort: 'LATEST',
    page: 1,
    pageSize: Math.min(60, Math.max(1, config.postsLimit)),
  });

  const details = await Promise.all(
    list.items.map(async (post) => {
      if (post.cover?.url) return { post, imageUrl: post.cover.url };
      const detail = await repo.getPublicPostBySlug(post.slug);
      return { post, imageUrl: detail?.gallery[0]?.media.url ?? null };
    }),
  );

  return details
    .filter((item): item is typeof item & { imageUrl: string } => Boolean(item.imageUrl && item.post.numericId))
    .map(({ post, imageUrl }) => ({
      imageUrl,
      title: post.title,
      subtitle: post.excerpt ?? undefined,
      href: postUrl(post.numericId as number),
    }));
}
