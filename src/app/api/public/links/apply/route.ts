import { NextRequest } from 'next/server';
import { err, errorResponse, ok } from '@/lib/api';
import { getSitePublic } from '@/lib/site';
import { createFriendLink, findFriendLinkCategory } from '@/lib/friend-links-repository';
import { friendLinkApplySchema } from '@/lib/validators';
import { publicLimiter } from '@/lib/auth/rate-limit';
import { getClientIp, getUserAgent } from '@/lib/req';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  try {
    const ip = getClientIp(req);
    if (!publicLimiter.hit(`friend-apply:${ip}`).allowed) {
      return err('RATE_LIMIT', '提交过于频繁，请稍后再试', 429);
    }
    const site = await getSitePublic();
    if (!site.enableFriendApply) return err('FORBIDDEN', '当前未开放友链申请', 403);
    const input = friendLinkApplySchema.parse(await req.json().catch(() => null));
    const category = await findFriendLinkCategory(input.category);
    if (!category) return err('VALIDATION_ERROR', '请选择有效的友情链接分类', 400);
    const link = await createFriendLink(
      {
        ...input,
        category: category.name,
        status: 'PENDING',
        sort: 0,
      },
      { ip, userAgent: getUserAgent(req) },
    );
    return ok({ id: link?.id ?? null });
  } catch (error) {
    return errorResponse(error);
  }
}
