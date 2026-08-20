import { NextRequest } from 'next/server';
import { z } from 'zod';
import { ok, errorResponse } from '@/lib/api';
import { requireAdmin } from '@/lib/auth/require';
import { createAdminNotification, listAdminNotifications } from '@/lib/engagement-repository';

const schema = z.object({
  title: z.string().trim().min(1, '通知标题不能为空').max(200),
  body: z.string().trim().min(1, '通知内容不能为空').max(200000),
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
    .transform((value) => (value ? value : null)),
});

export async function GET() {
  try {
    const access = await requireAdmin();
    if ('response' in access) return access.response;
    return ok({ items: await listAdminNotifications() });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const access = await requireAdmin();
    if ('response' in access) return access.response;
    const input = schema.parse(await req.json().catch(() => null));
    return ok(await createAdminNotification(input));
  } catch (error) {
    return errorResponse(error);
  }
}
