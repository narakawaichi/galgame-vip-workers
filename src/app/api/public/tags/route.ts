import { NextRequest } from 'next/server';
import { ok } from '@/lib/api';
import { contentErrorResponse } from '@/lib/content-input';
import { CONTENT_POST_TYPES, getContentRepository, type ContentPostType } from '@/lib/content-repository';

function numberParam(value: string | null, fallback: number): number {
  if (!value) return fallback;
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}

export async function GET(req: NextRequest) {
  try {
    const url = new URL(req.url);
    const rawType = url.searchParams.get('type');
    const type =
      rawType && (CONTENT_POST_TYPES as readonly string[]).includes(rawType)
        ? (rawType as ContentPostType)
        : undefined;
    const data = await (await getContentRepository()).listTags({
      type,
      publishedOnly: true,
      includeEmpty: false,
      query: url.searchParams.get('q') ?? undefined,
      page: numberParam(url.searchParams.get('page'), 1),
      pageSize: numberParam(url.searchParams.get('pageSize'), 30),
    });
    return ok(data);
  } catch (error) {
    return contentErrorResponse(error);
  }
}
