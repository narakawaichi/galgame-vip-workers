import { NextRequest } from 'next/server';
import { ok, err, errorResponse } from '@/lib/api';
import { requireUser } from '@/lib/auth/require';
import { markNotificationRead } from '@/lib/engagement-repository';

export async function PATCH(_request: NextRequest, props: { params: Promise<{ id: string }> }) {
  try {
    const access = await requireUser();
    if ('response' in access) return access.response;
    const { id } = await props.params;
    if (!(await markNotificationRead(access.user.id, id)))
      return err('NOT_FOUND', '通知不存在', 404);
    return ok({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}
