import { ok, errorResponse } from '@/lib/api';
import { requireAdmin } from '@/lib/auth/require';
import { listLockedIps } from '@/lib/auth/lockout';

export async function GET() {
  try {
    const r = await requireAdmin();
    if ('response' in r) return r.response;
    const items = await listLockedIps();
    return ok({ items });
  } catch (e) {
    return errorResponse(e);
  }
}
