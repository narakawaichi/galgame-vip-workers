import { NextRequest } from 'next/server';
import { ok } from '@/lib/api';
import { requireAdmin } from '@/lib/auth/require';
import { audit } from '@/lib/audit';
import {
  contentErrorResponse,
  createCategoryRequestSchema,
  normalizeCategoryRequest,
} from '@/lib/content-input';
import {
  CONTENT_POST_TYPES,
  getContentRepository,
  type ContentPostType,
} from '@/lib/content-repository';
import { readBulkDeleteIds } from '@/lib/bulk-delete';
import { getClientIp, getUserAgent } from '@/lib/req';

function typeParam(value: string | null): ContentPostType | undefined {
  return value && (CONTENT_POST_TYPES as readonly string[]).includes(value)
    ? (value as ContentPostType)
    : undefined;
}

export async function GET(req: NextRequest) {
  try {
    const auth = await requireAdmin();
    if ('response' in auth) return auth.response;
    const type = typeParam(new URL(req.url).searchParams.get('type'));
    const items = await (
      await getContentRepository()
    ).listCategories({
      type,
      includeEmpty: true,
      sort: 'CREATED',
    });
    return ok({ items });
  } catch (error) {
    return contentErrorResponse(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await requireAdmin();
    if ('response' in auth) return auth.response;
    const category = await (
      await getContentRepository()
    ).createCategory(
      createCategoryRequestSchema.parse(
        normalizeCategoryRequest((await req.json().catch(() => null)) as unknown),
      ),
    );
    await audit({
      actorId: auth.user.id,
      action: 'category.create',
      target: category.id,
      detail: { type: category.type },
      ip: getClientIp(req),
      ua: getUserAgent(req),
    });
    return ok(category);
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
    const deleted = (await Promise.all(ids.map((id) => repo.deleteCategory(id)))).filter(
      Boolean,
    ).length;
    await audit({
      actorId: auth.user.id,
      action: 'category.batch-delete',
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
