import type { NextRequest } from 'next/server';
import { ok, err, errorResponse } from '@/lib/api';
import { getClientIp } from '@/lib/req';
import { RateLimiter } from '@/lib/auth/rate-limit';
import { getD1Database } from '@/lib/cloudflare/runtime';

export const dynamic = 'force-dynamic';

/**
 * 公开 API：用户点击下载按钮时由前端 navigator.sendBeacon / fetch keepalive 上报，
 * 用于 DownloadLink.clickCount 自增。
 *
 * 设计取舍：
 *   - 不强制幂等。一个用户在「下载试试 → 链接复制了 → 又点一次」会算两次，能反映「热度」即可
 *   - 按 IP 限速：同一 IP 1 分钟内最多 30 次 click 上报，足够正常用户使用，挡掉脚本刷次数
 *   - 不验证 referer：方便外站直链跳转后回到本站再上报；恶意可绕过但速率限制兜底
 *   - 即使 link 已被删除也直接返回 ok（不暴露存在性，避免被用来扫描 ID）
 */
const clickLimiter = new RateLimiter(60_000, 30);

export async function POST(req: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  try {
    const ip = getClientIp(req);
    const r = clickLimiter.hit(`dl-click:${ip}`);
    if (!r.allowed) {
      return err('RATE_LIMITED', '请求过于频繁', 429);
    }

    const id = params.id;
    if (!id || typeof id !== 'string') {
      return err('BAD_REQUEST', '缺少 id', 400);
    }

    // D1's conditional update has the same non-enumerating behavior as the
    // original Prisma update: missing links still produce a successful beacon.
    await (await getD1Database())
      .prepare('UPDATE download_links SET click_count = click_count + 1, updated_at = ? WHERE id = ?')
      .bind(new Date().toISOString(), id)
      .run();

    return ok({ recorded: true });
  } catch (e) {
    return errorResponse(e);
  }
}
