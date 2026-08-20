import { NextRequest, NextResponse } from 'next/server';
import { audit } from '@/lib/audit';
import { attachSessionCookie } from '@/lib/auth/session';
import { isRole } from '@/lib/auth/types';
import { getRemainingLockSeconds, recordLoginAttempt } from '@/lib/auth/lockout';
import { getD1Database, toBoolean } from '@/lib/cloudflare/runtime';
import { err, errorResponse } from '@/lib/api';
import { consumeMailCode } from '@/lib/mail';
import { getClientIp, getUserAgent } from '@/lib/req';
import { loginEmailSchema } from '@/lib/validators';

export async function POST(req: NextRequest) {
  try {
    const ip = getClientIp(req);
    const ua = getUserAgent(req) ?? undefined;
    const remaining = await getRemainingLockSeconds(ip);
    if (remaining > 0) return err('LOCKED', `登录失败次数过多，请 ${remaining} 秒后再试`, 423);

    const body = (await req.json().catch(() => null)) as unknown;
    const data = loginEmailSchema.parse(body);
    const db = await getD1Database();
    const site = await db
      .prepare('SELECT enable_email_code_login FROM site_config WHERE id = 1')
      .first<{ enable_email_code_login: number }>();
    if (!site || !toBoolean(site.enable_email_code_login)) {
      return err('FORBIDDEN', '邮箱登录已关闭', 403);
    }
    const user = await db
      .prepare(
        `SELECT id, username, display_name, role, status, email_verified_at
         FROM users WHERE email = ? LIMIT 1`,
      )
      .bind(data.email)
      .first<{
        id: string;
        username: string;
        display_name: string;
        role: string;
        status: string;
        email_verified_at: string | null;
      }>();
    if (!user || !isRole(user.role)) {
      await recordLoginAttempt({ ip, username: data.email, success: false, ua });
      return err('UNAUTHENTICATED', '邮箱或验证码错误', 401);
    }
    if (user.status !== 'ACTIVE') return err('FORBIDDEN', '账号当前无法登录', 403);

    const verification = await consumeMailCode({
      email: data.email,
      purpose: 'LOGIN',
      code: data.code,
    });
    if (!verification.ok) {
      const attempt = await recordLoginAttempt({ ip, username: data.email, success: false, ua });
      if (attempt.locked)
        return err('LOCKED', `失败次数过多，已锁定 ${attempt.lockSeconds} 秒`, 423);
      return err('UNAUTHENTICATED', '验证码错误或已过期', 401);
    }

    await recordLoginAttempt({ ip, username: user.username, success: true, ua });
    await db
      .prepare(
        `UPDATE users
         SET last_login_at = ?, last_login_ip = ?, email_verified_at = COALESCE(email_verified_at, ?)
         WHERE id = ?`,
      )
      .bind(new Date().toISOString(), ip, new Date().toISOString(), user.id)
      .run();
    await audit({
      actorId: user.id,
      action: 'auth.login',
      target: user.id,
      detail: { mode: 'email-code' },
      ip,
      ua,
    });

    const response = NextResponse.json({
      ok: true,
      data: {
        id: user.id,
        username: user.username,
        displayName: user.display_name,
        role: user.role,
      },
    });
    await attachSessionCookie(response, {
      sub: user.id,
      username: user.username,
      role: user.role,
      ip,
      userAgent: ua,
    });
    return response;
  } catch (error) {
    return errorResponse(error);
  }
}
