import { ok } from '@/lib/api';
import { getCurrentUser } from '@/lib/auth/session';

export async function GET() {
  const me = await getCurrentUser();
  return ok(me);
}
