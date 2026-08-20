import { NextRequest } from 'next/server';
import { err, ok } from '@/lib/api';
import { contentErrorResponse } from '@/lib/content-input';
import { getContentRepository } from '@/lib/content-repository';

export async function GET(_req: NextRequest, ctx: { params: Promise<{ slug: string }> }) {
  try {
    const post = await (await getContentRepository()).getPublicPostBySlug((await ctx.params).slug);
    if (!post) return err('NOT_FOUND', 'Article not found.', 404);
    return ok(post);
  } catch (error) {
    return contentErrorResponse(error);
  }
}
