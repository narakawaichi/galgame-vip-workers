import { NextRequest } from 'next/server';
import { ok, err, errorResponse } from '@/lib/api';
import { requireUser } from '@/lib/auth/require';
import { audit } from '@/lib/audit';
import { getClientIp, getUserAgent } from '@/lib/req';
import { unlinkOAuthAccount } from '@/lib/user-repository';

export const dynamic = 'force-dynamic';

export async function DELETE(req: NextRequest, props: { params: Promise<{ provider: string }> }) {
  try {
    const access = await requireUser();
    if ('response' in access) return access.response;
    const provider = (await props.params).provider.toUpperCase();
    if (provider !== 'STEAM') return err('BAD_REQUEST', '未知的第三方平台', 400);
    const result = await unlinkOAuthAccount(access.user.id, provider);
    if (!result.exists) return err('NOT_FOUND', '未绑定该平台', 404);
    if (!result.canUnlink) {
      return err('BAD_REQUEST', '解绑后将无任何登录方式；请先设置密码或绑定其它第三方账号', 400);
    }
    await audit({
      actorId: access.user.id,
      action: 'auth.oauth.unbind',
      target: access.user.id,
      detail: { provider },
      ip: getClientIp(req),
      ua: getUserAgent(req),
    });
    return ok({ provider });
  } catch (error) {
    return errorResponse(error);
  }
}
