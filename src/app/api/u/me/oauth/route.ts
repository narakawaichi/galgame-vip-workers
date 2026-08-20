import { ok, errorResponse } from '@/lib/api';
import { requireUser } from '@/lib/auth/require';
import { listOAuthAccounts } from '@/lib/user-repository';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const access = await requireUser();
    if ('response' in access) return access.response;
    return ok(await listOAuthAccounts(access.user.id));
  } catch (error) {
    return errorResponse(error);
  }
}
