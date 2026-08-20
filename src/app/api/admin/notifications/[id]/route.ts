import { NextRequest } from 'next/server';
import { z } from 'zod';
import { err, errorResponse, ok } from '@/lib/api';
import { requireAdmin } from '@/lib/auth/require';
import { deleteAdminNotification, updateAdminNotification } from '@/lib/engagement-repository';

const schema = z.object({
  title: z.string().trim().min(1, '通知标题不能为空').max(200).optional(),
  body: z.string().trim().min(1, '通知内容不能为空').max(200000).optional(),
  link: z
    .union([
      z.literal(''),
      z
        .string()
        .trim()
        .max(1024)
        .refine(
          (value) => value.startsWith('/') || /^https?:\/\//i.test(value),
          '关联链接必须是站内路径或 http(s) URL',
        ),
    ])
    .optional()
    .transform((value) => (value === undefined ? undefined : value || null)),
});

export async function PATCH(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const access = await requireAdmin();
    if ('response' in access) return access.response;
    const input = schema.parse(await req.json().catch(() => null));
    const item = await updateAdminNotification((await context.params).id, input);
    return item ? ok(item) : err('NOT_FOUND', '通知不存在', 404);
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE(_req: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const access = await requireAdmin();
    if ('response' in access) return access.response;
    const id = (await context.params).id;
    const deleted = await deleteAdminNotification(id);
    return deleted ? ok({ id }) : err('NOT_FOUND', '通知不存在', 404);
  } catch (error) {
    return errorResponse(error);
  }
}
