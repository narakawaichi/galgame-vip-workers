import { NextRequest } from 'next/server';
import { z } from 'zod';
import { errorResponse, ok, err } from '@/lib/api';
import { requireAdmin } from '@/lib/auth/require';
import { publicLimiter } from '@/lib/auth/rate-limit';
import { getClientIp } from '@/lib/req';
import { inspectFriendLink } from '@/lib/friend-links-inspect';

const schema = z.object({ url: z.string().trim().min(1).max(1024) });

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  try {
    const access = await requireAdmin();
    if ('response' in access) return access.response;
    if (!publicLimiter.hit(`friend-tdk:${getClientIp(req)}`).allowed) {
      return err('RATE_LIMIT', '抓取频率过高，请稍后再试', 429);
    }
    const input = schema.parse(await req.json().catch(() => null));
    return ok(await inspectFriendLink(input.url));
  } catch (error) {
    return errorResponse(error);
  }
}
