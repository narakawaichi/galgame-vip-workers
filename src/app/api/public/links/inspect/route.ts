import { NextRequest } from 'next/server';
import { err, errorResponse, ok } from '@/lib/api';
import { publicLimiter } from '@/lib/auth/rate-limit';
import { getClientIp } from '@/lib/req';
import { inspectFriendLink } from '@/lib/friend-links-inspect';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const ip = getClientIp(req);
    if (!publicLimiter.hit(`friend-inspect:${ip}`).allowed) {
      return err('RATE_LIMIT', '请求过于频繁，请稍后再试', 429);
    }
    const target = req.nextUrl.searchParams.get('url')?.trim();
    if (!target) return err('VALIDATION', '缺少 url 参数', 400);
    return ok(await inspectFriendLink(target));
  } catch (error) {
    return errorResponse(error);
  }
}
