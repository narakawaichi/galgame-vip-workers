import { ok, errorResponse } from '@/lib/api';
import { requireAdmin } from '@/lib/auth/require';
import { getDashboardData } from '@/lib/dashboard-repository';

export async function GET() {
  try {
    const r = await requireAdmin();
    if ('response' in r) return r.response;

    const dashboard = await getDashboardData();
    const { counts, recentPosts, recentComments } = dashboard;

    return ok({
      counts: {
        gameCount: counts.gameCount,
        photoCount: counts.photoCount,
        pageCount: counts.pageCount,
        draftCount: counts.draftCount,
        pendingComments: counts.pendingComments,
        userCount: counts.userCount,
        mediaCount: counts.mediaCount,
      },
      recent: {
        posts: recentPosts,
        comments: recentComments,
      },
    });
  } catch (e) {
    return errorResponse(e);
  }
}
