import { ok, errorResponse } from '@/lib/api';
import { requireUser } from '@/lib/auth/require';
import { listNotifications } from '@/lib/engagement-repository';

export async function GET() {
  try {
    const access = await requireUser();
    if ('response' in access) return access.response;
    const items = await listNotifications(access.user.id);
    return ok({ items, unread: items.filter((item) => !item.read).length });
  } catch (error) {
    return errorResponse(error);
  }
}
