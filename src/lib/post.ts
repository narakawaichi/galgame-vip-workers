/**
 * Compatibility facade for the original public card components.
 *
 * The reference project exposed Prisma-shaped helpers from this module. The
 * Workers copy keeps the component contract stable while routing every read
 * through the D1 content repository.
 */
import { cache } from 'react';
import {
  CONTENT_POST_TYPES,
  getContentRepository,
  type ContentPostDetail,
  type ContentPostStatus,
  type ContentPostType,
  type DownloadKind,
} from '@/lib/content-repository';
import { toPostCardItem, toPublicSort } from '@/lib/content-view';

export type PostType = ContentPostType;
export type PostStatus = ContentPostStatus;
export type PostStatusUnion = ContentPostStatus;
export type { DownloadKind };

export interface PostCardItem {
  id: string;
  numericId: number;
  type: PostType;
  title: string;
  slug: string;
  excerpt: string | null;
  coverUrl: string | null;
  iconUrl: string | null;
  publishedAt: Date | null;
  createdAt: Date;
  pinned: boolean;
  nsfw: boolean;
  category: { slug: string; name: string } | null;
  game: {
    steamAppId: number | null;
    developer: string | null;
    releaseDate: string | null;
    websiteUrl: string | null;
  } | null;
  author: { username: string; displayName: string; avatarUrl: string | null };
  commentsCount: number;
  galleryCount: number;
}

export interface ListPostsOptions {
  type?: PostType;
  categorySlug?: string;
  tagSlug?: string;
  search?: string;
  authorId?: string;
  cursor?: string;
  limit?: number;
  preferFullText?: boolean;
  page?: number;
  sortBy?: 'latest' | 'mostCommented' | 'oldest';
  downloadKind?: DownloadKind;
  requireDownload?: boolean;
  hideNsfw?: boolean;
}

export interface ListPostsResult {
  items: PostCardItem[];
  nextCursor: string | null;
  total: number | null;
  pageSize: number | null;
  page: number | null;
}

const DEFAULT_LIMIT = 24;
const MAX_LIMIT = 60;

/** Promote scheduled posts once per request. */
export const flushScheduledPosts = cache(async (): Promise<void> => {
  try {
    await (await getContentRepository()).publishDuePosts();
  } catch {
    // A transient D1 failure must not turn a public page into a 500 response.
  }
});

function mapType(type: PostType | undefined): PostType | undefined {
  return type && (CONTENT_POST_TYPES as readonly string[]).includes(type) ? type : undefined;
}

/** List public posts through D1 while preserving the old facade response. */
export async function listPublishedPosts(opts: ListPostsOptions = {}): Promise<ListPostsResult> {
  await flushScheduledPosts();
  const pageSize = Math.min(Math.max(opts.limit ?? DEFAULT_LIMIT, 1), MAX_LIMIT);
  const repo = await getContentRepository();
  const page = Math.max(1, Math.floor(opts.page ?? 1));
  const result = await repo.listPublicPosts({
    type: mapType(opts.type),
    categorySlug: opts.categorySlug,
    tagSlug: opts.tagSlug,
    authorId: opts.authorId,
    search: opts.search?.trim() || undefined,
    downloadKind: opts.downloadKind,
    requireDownload: opts.requireDownload,
    hideNsfw: opts.hideNsfw,
    sort: toPublicSort(opts.sortBy ?? 'latest'),
    page,
    pageSize,
  });

  let cards = result.items.map(toPostCardItem);
  // Keep old open tabs working while the client rolls over to page pagination.
  if (opts.cursor) {
    const cursorIndex = cards.findIndex((item) => item.id === opts.cursor);
    if (cursorIndex >= 0) cards = cards.slice(cursorIndex + 1);
  }

  const hasMore = result.hasMore || cards.length === pageSize;
  return {
    items: cards.slice(0, pageSize),
    nextCursor: hasMore && cards.length > 0 ? cards[cards.length - 1].id : null,
    total: opts.cursor ? null : result.total,
    pageSize,
    page,
  };
}

export async function getPostBySlug(slug: string): Promise<ContentPostDetail | null> {
  await flushScheduledPosts();
  return (await getContentRepository()).getPublicPostBySlug(slug);
}

export async function getPostByNumericId(numericId: number): Promise<ContentPostDetail | null> {
  await flushScheduledPosts();
  return (await getContentRepository()).getPublicPostByNumericId(numericId);
}
