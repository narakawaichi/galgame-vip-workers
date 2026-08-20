import { NextRequest } from 'next/server';
import { ok } from '@/lib/api';
import { requireAdmin } from '@/lib/auth/require';
import { audit } from '@/lib/audit';
import {
  contentErrorResponse,
  createContentPostRequestSchema,
  normalizeContentRequest,
  toCreateContentPostInput,
} from '@/lib/content-input';
import {
  CONTENT_POST_STATUSES,
  CONTENT_POST_TYPES,
  getContentRepository,
  type ContentPostStatus,
  type ContentPostType,
} from '@/lib/content-repository';
import { readBulkDeleteIds } from '@/lib/bulk-delete';
import { getClientIp, getUserAgent } from '@/lib/req';

function enumParam<T extends string>(value: string | null, allowed: readonly T[]): T | undefined {
  return value && (allowed as readonly string[]).includes(value) ? (value as T) : undefined;
}

function numberParam(value: string | null, fallback: number): number {
  if (!value) return fallback;
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}

export async function GET(req: NextRequest) {
  try {
    const auth = await requireAdmin();
    if ('response' in auth) return auth.response;
    const url = new URL(req.url);
    const repo = await getContentRepository();
    const data = await repo.listAdminPosts({
      type: enumParam<ContentPostType>(url.searchParams.get('type'), CONTENT_POST_TYPES),
      status: enumParam<ContentPostStatus>(url.searchParams.get('status'), CONTENT_POST_STATUSES),
      categoryId: url.searchParams.get('categoryId') ?? undefined,
      authorId: url.searchParams.get('authorId') ?? undefined,
      search: url.searchParams.get('q') ?? undefined,
      page: numberParam(url.searchParams.get('page'), 1),
      pageSize: numberParam(url.searchParams.get('pageSize'), 20),
      sort: enumParam(url.searchParams.get('sort'), ['UPDATED', 'CREATED', 'PUBLISHED'] as const),
    });
    return ok(data);
  } catch (error) {
    return contentErrorResponse(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await requireAdmin();
    if ('response' in auth) return auth.response;
    const body = (await req.json().catch(() => null)) as unknown;
    const input = toCreateContentPostInput(
      createContentPostRequestSchema.parse(normalizeContentRequest(body)),
      auth.user.id,
    );
    const post = await (await getContentRepository()).createPost(input);
    await audit({
      actorId: auth.user.id,
      action: 'post.create',
      target: post.id,
      detail: { type: post.type, status: post.status },
      ip: getClientIp(req),
      ua: getUserAgent(req),
    });
    return ok({ id: post.id, post });
  } catch (error) {
    return contentErrorResponse(error);
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const auth = await requireAdmin();
    if ('response' in auth) return auth.response;
    const ids = await readBulkDeleteIds(req);
    const repo = await getContentRepository();
    const deleted = (await Promise.all(ids.map((id) => repo.deletePostPermanently(id)))).filter(
      Boolean,
    ).length;
    await audit({
      actorId: auth.user.id,
      action: 'post.batch-delete',
      target: `count=${deleted}`,
      detail: { ids, deleted },
      ip: getClientIp(req),
      ua: getUserAgent(req),
    });
    return ok({ deleted, requested: ids.length });
  } catch (error) {
    return contentErrorResponse(error);
  }
}
