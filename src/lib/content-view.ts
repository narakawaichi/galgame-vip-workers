import type { ContentPostCard } from '@/lib/content-repository';

/** Adapts D1 content DTOs to the existing public card components. */
export function toPostCardItem(post: ContentPostCard) {
  return {
    id: post.id,
    numericId: post.numericId ?? 0,
    type: post.type,
    title: post.title,
    slug: post.slug,
    excerpt: post.excerpt,
    coverUrl: post.cover?.url ?? null,
    iconUrl: post.gameIcon?.url ?? null,
    publishedAt: post.publishedAt ? new Date(post.publishedAt) : null,
    createdAt: new Date(post.createdAt),
    pinned: post.pinned,
    nsfw: post.nsfw,
    category: post.category ? { slug: post.category.slug, name: post.category.name } : null,
    game: post.game
      ? {
          steamAppId: post.game.steamAppId,
          developer: post.game.developer,
          releaseDate: post.game.releaseDate,
          websiteUrl: post.game.websiteUrl,
        }
      : null,
    author: {
      username: post.author.username,
      displayName: post.author.displayName,
      avatarUrl: post.author.avatarUrl,
    },
    commentsCount: post.commentsCount,
    galleryCount: post.galleryCount,
  };
}

export function toPublicSort(sort: string): 'LATEST' | 'OLDEST' | 'MOST_COMMENTED' {
  switch (sort) {
    case 'oldest':
      return 'OLDEST';
    case 'mostCommented':
      return 'MOST_COMMENTED';
    default:
      return 'LATEST';
  }
}
