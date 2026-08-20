import { NextResponse } from 'next/server';
import { getD1Database } from '@/lib/cloudflare/runtime';
import { recordAnalyticsEvent } from '@/lib/cloudflare/analytics';

/**
 * GET /api/health — 探活 / 健康检查
 *
 * 用途：
 *   - Nginx upstream 探测、宝塔面板「监控」、k8s liveness/readiness、外部 uptime 监控
 *   - 完全无鉴权，但响应里**不暴露任何内部细节**（版本、env、表名等都不下发），
 *     避免成为攻击者用于探测部署形态的入口
 *
 * 协议：
 *   - 200 + `{ ok: true, db: <ms> }`：所有依赖正常
 *   - 503 + `{ ok: false, error: 'database' }`：DB 不通；让 LB 把节点摘下
 *   - 不返回堆栈 / SQL / process 信息
 */
export async function GET() {
  const t0 = performance.now();
  let dbMs: number | null = null;

  try {
    await (await getD1Database()).prepare('SELECT 1').first();
    dbMs = Math.round(performance.now() - t0);
    await recordAnalyticsEvent({ event: 'health', value: dbMs });
  } catch {
    return NextResponse.json(
      { ok: false, error: 'database' },
      {
        status: 503,
        headers: { 'Cache-Control': 'no-store' },
      },
    );
  }

  return NextResponse.json(
    { ok: true, db: dbMs },
    {
      status: 200,
      headers: { 'Cache-Control': 'no-store' },
    },
  );
}

export const dynamic = 'force-dynamic';
