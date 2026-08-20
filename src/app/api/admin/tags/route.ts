import { NextRequest } from 'next/server';
import { ok } from '@/lib/api';
import { requireAdmin } from '@/lib/auth/require';
import { audit } from '@/lib/audit';
import { contentErrorResponse, createTagRequestSchema } from '@/lib/content-input';
import { getContentRepository } from '@/lib/content-repository';
import { readBulkDeleteIds } from '@/lib/bulk-delete';
import { getClientIp, getUserAgent } from '@/lib/req';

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
    const data = await (
      await getContentRepository()
    ).listTags({
      query: url.searchParams.get('q') ?? undefined,
      page: numberParam(url.searchParams.get('page'), 1),
      pageSize: numberParam(url.searchParams.get('pageSize'), 100),
      sort: 'CREATED',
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
    const tag = await (
      await getContentRepository()
    ).createTag(createTagRequestSchema.parse((await req.json().catch(() => null)) as unknown));
    await audit({
      actorId: auth.user.id,
      action: 'tag.create',
      target: tag.id,
      ip: getClientIp(req),
      ua: getUserAgent(req),
    });
    return ok(tag);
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
    const deleted = (await Promise.all(ids.map((id) => repo.deleteTag(id)))).filter(Boolean).length;
    await audit({
      actorId: auth.user.id,
      action: 'tag.batch-delete',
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
