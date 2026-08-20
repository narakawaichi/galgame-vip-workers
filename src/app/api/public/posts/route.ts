import { NextRequest } from 'next/server';
import { ok } from '@/lib/api';
import { contentErrorResponse } from '@/lib/content-input';
import {
  CONTENT_POST_TYPES,
  DOWNLOAD_KINDS,
  getContentRepository,
  type ContentPostType,
  type DownloadKind,
  type PublicPostSort,
} from '@/lib/content-repository';

function enumParam<T extends string>(value: string | null, allowed: readonly T[]): T | undefined {
  return value && (allowed as readonly string[]).includes(value) ? (value as T) : undefined;
}

function numberParam(value: string | null, fallback: number): number {
  if (!value) return fallback;
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}

function sortParam(value: string | null): PublicPostSort | undefined {
  switch (value) {
    case 'latest':
    case 'LATEST':
      return 'LATEST';
    case 'oldest':
    case 'OLDEST':
      return 'OLDEST';
    case 'mostCommented':
    case 'MOST_COMMENTED':
      return 'MOST_COMMENTED';
    default:
      return undefined;
  }
}

export async function GET(req: NextRequest) {
  try {
    const url = new URL(req.url);
    const pageSize = numberParam(url.searchParams.get('pageSize') ?? url.searchParams.get('limit'), 24);
    const data = await (await getContentRepository()).listPublicPosts({
      type: enumParam<ContentPostType>(url.searchParams.get('type'), CONTENT_POST_TYPES),
      categorySlug: url.searchParams.get('category') ?? undefined,
      tagSlug: url.searchParams.get('tag') ?? undefined,
      authorId: url.searchParams.get('authorId') ?? undefined,
      search: url.searchParams.get('q') ?? undefined,
      downloadKind: enumParam<DownloadKind>(url.searchParams.get('downloadKind'), DOWNLOAD_KINDS),
      requireDownload: url.searchParams.get('hasDownload') === '1',
      hideNsfw: url.searchParams.get('hideNsfw') === '1',
      sort: sortParam(url.searchParams.get('sort')),
      page: numberParam(url.searchParams.get('page'), 1),
      pageSize,
    });
    return ok(data);
  } catch (error) {
    return contentErrorResponse(error);
  }
}
