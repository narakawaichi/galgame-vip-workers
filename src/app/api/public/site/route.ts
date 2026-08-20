import { ok, errorResponse } from '@/lib/api';
import { getSitePublic } from '@/lib/site';

// 依赖数据库，禁止构建期预渲染
export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const site = await getSitePublic();
    return ok(site);
  } catch (e) {
    return errorResponse(e);
  }
}
