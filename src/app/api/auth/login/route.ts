import { NextRequest, NextResponse } from 'next/server';
import { audit } from '@/lib/audit';
import { getRemainingLockSeconds, recordLoginAttempt } from '@/lib/auth/lockout';
import { verifyPassword } from '@/lib/auth/password';
import { getSecurityPolicy, isBlacklisted, passesWhitelist } from '@/lib/auth/security-policy';
import { attachSessionCookie } from '@/lib/auth/session';
import { isRole } from '@/lib/auth/types';
import { ok, err, errorResponse } from '@/lib/api';
import { getD1Database } from '@/lib/cloudflare/runtime';
import { getClientIp, getUserAgent } from '@/lib/req';
import { loginSchema } from '@/lib/validators';

interface LoginUserRow {
  id: string;
  username: string;
  display_name: string;
  password_hash: string | null;
  role: string;
  status: string;
  must_change_password: number;
}

export async function POST(req: NextRequest) {
  try {
    const ip = getClientIp(req);
    const userAgent = getUserAgent(req);
    const policy = await getSecurityPolicy();
    if (isBlacklisted(ip, policy) || !passesWhitelist(ip, policy)) {
      return err('FORBIDDEN', '当前 IP 无权访问', 403);
    }

    const remainingLockSeconds = await getRemainingLockSeconds(ip);
    if (remainingLockSeconds > 0) {
      return err('LOCKED', `登录失败次数过多，请 ${remainingLockSeconds} 秒后再试`, 423);
    }

    const body = (await req.json().catch(() => null)) as unknown;
    const data = loginSchema.parse(body);
    const db = await getD1Database();
    const identifier = data.identifier.toLowerCase();
    const user = await db
      .prepare(
        `SELECT id, username, display_name, password_hash, role, status, must_change_password
         FROM users
         WHERE username = ? COLLATE NOCASE OR email = ? COLLATE NOCASE
         LIMIT 1`,
      )
      .bind(data.identifier, identifier)
      .first<LoginUserRow>();

    if (!user || !user.password_hash || !isRole(user.role)) {
      await recordLoginAttempt({
        ip,
        username: data.identifier,
        success: false,
        ua: userAgent ?? undefined,
      });
      return err('UNAUTHENTICATED', '账号或密码错误', 401);
    }
    if (user.status !== 'ACTIVE') {
      return err('FORBIDDEN', '账号当前不可登录', 403);
    }

    const valid = await verifyPassword(data.password, user.password_hash);
    if (!valid) {
      const attempt = await recordLoginAttempt({
        ip,
        username: user.username,
        success: false,
        ua: userAgent ?? undefined,
      });
      if (attempt.locked) {
        return err('LOCKED', `失败次数过多，已锁定 ${attempt.lockSeconds} 秒`, 423);
      }
      return err('UNAUTHENTICATED', '账号或密码错误', 401, {
        remainingAttempts: attempt.remainingAttempts,
      });
    }

    await recordLoginAttempt({
      ip,
      username: user.username,
      success: true,
      ua: userAgent ?? undefined,
    });
    await db
      .prepare('UPDATE users SET last_login_at = ?, last_login_ip = ?, updated_at = ? WHERE id = ?')
      .bind(new Date().toISOString(), ip, new Date().toISOString(), user.id)
      .run();
    await audit({
      actorId: user.id,
      action: 'auth.login',
      target: user.id,
      detail: { mode: 'password' },
      ip,
      ua: userAgent,
    });

    const response = ok({
      id: user.id,
      username: user.username,
      displayName: user.display_name,
      role: user.role,
      mustChangePwd: user.must_change_password === 1,
    });
    return attachSessionCookie(response, {
      sub: user.id,
      username: user.username,
      role: user.role,
      ip,
      userAgent,
    });
  } catch (error) {
    return errorResponse(error);
  }
}
