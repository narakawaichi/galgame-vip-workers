import { NextRequest, NextResponse } from 'next/server';
import { clearSessionCookie, getCurrentUser, revokeSessionFromToken } from '@/lib/auth/session';
import { audit } from '@/lib/audit';
import { getClientIp, getUserAgent } from '@/lib/req';

export async function POST(req: NextRequest) {
  const me = await getCurrentUser();
  if (me) {
    await audit({
      actorId: me.id,
      action: 'auth.logout',
      target: me.id,
      ip: getClientIp(req),
      ua: getUserAgent(req),
    });
  }
  await revokeSessionFromToken(req.cookies.get('shiori_session')?.value).catch(() => {});
  const res = NextResponse.json({ ok: true, data: null });
  return clearSessionCookie(res);
}
