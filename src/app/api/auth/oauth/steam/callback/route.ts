import { NextRequest, NextResponse } from 'next/server';
import { getD1Database } from '@/lib/cloudflare/runtime';
import { openWorkerSecret } from '@/lib/kms-worker';
import { audit } from '@/lib/audit';
import { getClientIp, getPublicOrigin, getUserAgent } from '@/lib/req';
import { attachSessionCookie, getCurrentUser } from '@/lib/auth/session';
import { fetchSteamProfile, verifySteamOpenId } from '@/lib/oauth/steam';
import { consumeOAuthState } from '@/lib/oauth/state';
import { resolveOAuthLogin } from '@/lib/oauth/account';
import { recordOAuthLogin } from '@/lib/user-repository';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const url = new URL(req.url);
  const origin = getPublicOrigin(req);
  const state = await consumeOAuthState(url.searchParams.get('state') || '', 'steam');
  if (!state) return errorRedirect(origin, 'state 校验失败');
  const verified = await verifySteamOpenId(url.searchParams);
  if (!verified.ok) return errorRedirect(origin, `Steam 签名失败：${verified.reason}`);

  const db = await getD1Database();
  const config = await db
    .prepare('SELECT api_key_cipher, api_key_iv, api_key_tag FROM steam_config WHERE id = 1')
    .first<{
      api_key_cipher: string | null;
      api_key_iv: string | null;
      api_key_tag: string | null;
    }>();
  const apiKey = await decrypt(config);
  const profile = await fetchSteamProfile(verified.steamId, apiKey);
  const me = await getCurrentUser();
  let resolved;
  try {
    resolved = await resolveOAuthLogin(
      {
        provider: 'STEAM',
        providerId: profile.steamId,
        displayName: profile.personaName,
        avatarUrl: profile.avatarUrl || null,
        email: null,
        emailVerified: false,
        rawProfile: profile.raw,
      },
      state.bind ? (me?.id ?? null) : null,
    );
  } catch (error) {
    return errorRedirect(origin, error instanceof Error ? error.message : '登录失败');
  }

  const ip = getClientIp(req);
  const userAgent = getUserAgent(req);
  await recordOAuthLogin(resolved.userId, ip);
  await audit({
    actorId: resolved.userId,
    action: 'auth.login',
    target: resolved.userId,
    detail: { mode: 'oauth', provider: 'STEAM', isNewUser: resolved.isNewUser },
    ip,
    ua: userAgent,
  });
  const response = NextResponse.redirect(
    new URL(resolved.isNewUser ? '/user/profile?welcome=1' : state.r || '/', origin),
    302,
  );
  return attachSessionCookie(response, {
    sub: resolved.userId,
    username: resolved.username,
    role: resolved.role,
    ip,
    userAgent,
  });
}

async function decrypt(
  row: {
    api_key_cipher: string | null;
    api_key_iv: string | null;
    api_key_tag: string | null;
  } | null,
): Promise<string | null> {
  if (!row?.api_key_cipher || !row.api_key_iv || !row.api_key_tag) return null;
  try {
    return await openWorkerSecret({
      cipher: row.api_key_cipher,
      iv: row.api_key_iv,
      tag: row.api_key_tag,
    });
  } catch {
    return null;
  }
}

function errorRedirect(origin: string, message: string): NextResponse {
  const destination = new URL('/login', origin);
  destination.searchParams.set('error', `OAuth: ${message}`);
  return NextResponse.redirect(destination, 302);
}
