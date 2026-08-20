import { NextRequest, NextResponse } from 'next/server';
import { getD1Database } from '@/lib/cloudflare/runtime';
import { buildSteamLoginUrl } from '@/lib/oauth/steam';
import { issueOAuthState, safeRedirect } from '@/lib/oauth/state';
import { getPublicOrigin } from '@/lib/req';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const db = await getD1Database();
  const config = await db
    .prepare('SELECT steam_login_enabled FROM site_config WHERE id = 1')
    .first<{ steam_login_enabled: number }>();
  if (!config?.steam_login_enabled)
    return NextResponse.json({ ok: false, message: 'Steam 登录未开启' }, { status: 404 });
  const url = new URL(req.url);
  const state = await issueOAuthState({
    p: 'steam',
    r: safeRedirect(url.searchParams.get('redirect')),
    bind: url.searchParams.get('bind') === '1',
  });
  const origin = getPublicOrigin(req);
  return NextResponse.redirect(
    buildSteamLoginUrl({
      returnTo: `${origin}/api/auth/oauth/steam/callback?state=${encodeURIComponent(state)}`,
      realm: origin,
    }),
    302,
  );
}
