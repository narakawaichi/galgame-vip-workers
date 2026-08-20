import { NextRequest } from 'next/server';
import { ok } from '@/lib/api';
import { contentErrorResponse } from '@/lib/content-input';
import { CONTENT_POST_TYPES, getContentRepository, type ContentPostType } from '@/lib/content-repository';

export async function GET(req: NextRequest) {
  try {
    const rawType = new URL(req.url).searchParams.get('type');
    const type =
      rawType && (CONTENT_POST_TYPES as readonly string[]).includes(rawType)
        ? (rawType as ContentPostType)
        : undefined;
    const items = await (await getContentRepository()).listPublicCategories(type);
    return ok({ items });
  } catch (error) {
    return contentErrorResponse(error);
  }
}
