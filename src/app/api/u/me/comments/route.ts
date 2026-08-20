import { ok, errorResponse } from '@/lib/api';
import { requireUser } from '@/lib/auth/require';
import { listUserComments } from '@/lib/engagement-repository';

export async function GET() {
  try {
    const access = await requireUser();
    if ('response' in access) return access.response;
    return ok({ items: await listUserComments(access.user.id) });
  } catch (error) {
    return errorResponse(error);
  }
}
