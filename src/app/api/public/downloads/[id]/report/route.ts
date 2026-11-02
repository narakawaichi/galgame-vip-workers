import type { NextRequest } from 'next/server';
import { z } from 'zod';
import { err, errorResponse, ok } from '@/lib/api';
import { getD1Database } from '@/lib/cloudflare/runtime';
import { getClientIp, getUserAgent } from '@/lib/req';
import { RateLimiter } from '@/lib/auth/rate-limit';

export const dynamic = 'force-dynamic';

const limiter = new RateLimiter(60_000, 5);
const bodySchema = z.object({ reason: z.string().max(500).optional().nullable() });

export async function POST(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const ip = getClientIp(req);
    if (!limiter.hit(`download-report:${ip}`).allowed) {
      return err('RATE_LIMITED', '上报过于频繁，请稍后再试', 429);
    }
    const id = (await context.params).id?.trim();
    if (!id) return err('BAD_REQUEST', '缺少资源 ID', 400);
    const input = bodySchema.parse(await req.json().catch(() => ({})));
    const db = await getD1Database();
    const link = await db
      .prepare('SELECT id, post_id FROM download_links WHERE id = ? LIMIT 1')
      .bind(id)
      .first<{ id: string; post_id: string }>();
    if (!link) return ok({ recorded: false });
    const pending = await db
      .prepare('SELECT id FROM download_reports WHERE link_id = ? AND resolved = 0 LIMIT 1')
      .bind(id)
      .first<{ id: string }>();
    if (pending) return ok({ recorded: true, duplicate: true });
    const now = new Date().toISOString();
    await db
      .prepare(
        `INSERT INTO download_reports
          (id, link_id, post_id, reason, ip, user_agent, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        crypto.randomUUID(), // id
        link.id, // link_id
        link.post_id, // post_id
        input.reason?.trim() || null, // reason
        ip, // ip
        getUserAgent(req), // user_agent
        now, // created_at
        now, // updated_at
      )
      .run();
    return ok({ recorded: true, duplicate: false });
  } catch (error) {
    return errorResponse(error);
  }
}
