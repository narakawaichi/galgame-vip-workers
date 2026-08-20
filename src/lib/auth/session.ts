import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { getD1Database } from '@/lib/cloudflare/runtime';
import { type Role, isRole } from './types';
import {
  type ShioriJwtPayload,
  SESSION_COOKIE_MAX_AGE,
  SESSION_COOKIE_NAME,
  signJwt,
  verifyJwt,
} from './jwt';

export interface CurrentUser {
  id: string;
  username: string;
  displayName: string;
  email: string;
  role: Role;
  avatarUrl: string | null;
  bannerUrl: string | null;
  bio: string | null;
  allowNsfw: boolean;
  mustChangePwd: boolean;
}

interface CurrentUserRow {
  id: string;
  username: string;
  display_name: string;
  email: string;
  role: string;
  bio: string | null;
  allow_nsfw: number;
  must_change_password: number;
  avatar_key: string | null;
  avatar_public_url: string | null;
  banner_key: string | null;
  banner_public_url: string | null;
}

function publicMediaUrl(key: string | null, publicUrl: string | null): string | null {
  if (publicUrl) return publicUrl;
  if (!key) return null;
  return `/media/${key.split('/').map(encodeURIComponent).join('/')}`;
}

async function hashToken(token: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

/** Read the authenticated Worker/D1 session behind the signed cookie. */
export async function getCurrentUser(): Promise<CurrentUser | null> {
  const token = (await cookies()).get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;

  const payload = await verifyJwt(token);
  if (!payload) return null;

  try {
    const db = await getD1Database();
    const row = await db
      .prepare(
        `SELECT
           u.id,
           u.username,
           u.display_name,
           u.email,
           u.role,
           u.bio,
           u.allow_nsfw,
           u.must_change_password,
           avatar.object_key AS avatar_key,
           avatar.public_url AS avatar_public_url,
           banner.object_key AS banner_key,
           banner.public_url AS banner_public_url
         FROM auth_sessions AS session
         JOIN users AS u ON u.id = session.user_id
         LEFT JOIN media_assets AS avatar ON avatar.id = u.avatar_media_id
         LEFT JOIN media_assets AS banner ON banner.id = u.banner_media_id
         WHERE session.id = ?
           AND session.user_id = ?
           AND session.revoked_at IS NULL
           AND julianday(session.expires_at) > julianday('now')
           AND u.status = 'ACTIVE'
         LIMIT 1`,
      )
      .bind(payload.sid, payload.sub)
      .first<CurrentUserRow>();

    if (!row || !isRole(row.role)) return null;

    return {
      id: row.id,
      username: row.username,
      displayName: row.display_name,
      email: row.email,
      role: row.role,
      avatarUrl: publicMediaUrl(row.avatar_key, row.avatar_public_url),
      bannerUrl: publicMediaUrl(row.banner_key, row.banner_public_url),
      bio: row.bio,
      allowNsfw: row.allow_nsfw === 1,
      mustChangePwd: row.must_change_password === 1,
    };
  } catch {
    // Static metadata generation and an unavailable local binding are anonymous.
    return null;
  }
}

/** Direct token parsing for middleware and route helpers. */
export async function readJwtToken(token: string): Promise<ShioriJwtPayload | null> {
  return verifyJwt(token);
}

/** Writes a D1-backed signed session cookie. */
export async function attachSessionCookie(
  res: NextResponse,
  payload: { sub: string; username: string; role: Role; ip?: string; userAgent?: string | null },
): Promise<NextResponse> {
  const sid = crypto.randomUUID();
  const token = await signJwt({
    sub: payload.sub,
    username: payload.username,
    role: payload.role,
    sid,
  });
  const expiresAt = new Date(Date.now() + SESSION_COOKIE_MAX_AGE * 1000).toISOString();
  const db = await getD1Database();

  await db
    .prepare(
      `INSERT INTO auth_sessions (id, user_id, token_hash, expires_at, last_seen_at, ip, user_agent)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(
      sid,
      payload.sub,
      await hashToken(token),
      expiresAt,
      new Date().toISOString(),
      payload.ip ?? null,
      payload.userAgent ?? null,
    )
    .run();

  res.cookies.set({
    name: SESSION_COOKIE_NAME,
    value: token,
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: SESSION_COOKIE_MAX_AGE,
  });
  return res;
}

/** Clears the browser cookie. Logout routes additionally revoke the D1 session. */
export function clearSessionCookie(res: NextResponse): NextResponse {
  res.cookies.set({
    name: SESSION_COOKIE_NAME,
    value: '',
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 0,
  });
  return res;
}

export async function revokeSessionFromToken(token: string | undefined): Promise<void> {
  if (!token) return;
  const payload = await verifyJwt(token);
  if (!payload) return;
  const db = await getD1Database();
  await db
    .prepare('UPDATE auth_sessions SET revoked_at = ? WHERE id = ? AND user_id = ?')
    .bind(new Date().toISOString(), payload.sid, payload.sub)
    .run();
}
