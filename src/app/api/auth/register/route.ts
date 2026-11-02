import { NextRequest } from 'next/server';
import { audit } from '@/lib/audit';
import { hashPassword } from '@/lib/auth/password';
import { attachSessionCookie } from '@/lib/auth/session';
import { err, errorResponse, ok } from '@/lib/api';
import { consumeRateLimit } from '@/lib/cloudflare/rate-limit';
import { getD1Database } from '@/lib/cloudflare/runtime';
import { getClientIp, getUserAgent } from '@/lib/req';
import { getSitePublic } from '@/lib/site';
import { consumeMailCode } from '@/lib/mail';
import { registerSchema } from '@/lib/validators';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  try {
    const ip = getClientIp(req);
    const rate = await consumeRateLimit('register', ip, 6, 60);
    if (!rate.allowed) return err('RATE_LIMIT', '请求过于频繁，请稍后再试', 429);

    const data = registerSchema.parse((await req.json().catch(() => null)) as unknown);
    const site = await getSitePublic();
    if (!site.enableRegister) return err('FORBIDDEN', '后台尚未初始化或当前站点已关闭注册', 403);
    const db = await getD1Database();
    const duplicate = await db
      .prepare(
        'SELECT username, email FROM users WHERE username = ? COLLATE NOCASE OR email = ? COLLATE NOCASE LIMIT 1',
      )
      .bind(data.username, data.email)
      .first<{ username: string; email: string }>();
    if (duplicate?.username.toLowerCase() === data.username.toLowerCase()) {
      return err('CONFLICT', '该用户名已被占用', 409);
    }
    if (duplicate) return err('CONFLICT', '该邮箱已被注册', 409);

    let emailVerifiedAt: string | null = null;
    if (site.enableEmailVerify) {
      if (!data.code) return err('VALIDATION', '请输入邮箱验证码');
      const verification = await consumeMailCode({
        email: data.email,
        purpose: 'REGISTER',
        code: data.code,
      });
      if (!verification.ok) {
        const message =
          verification.reason === 'EXPIRED'
            ? '验证码已过期，请重新获取'
            : verification.reason === 'NOT_FOUND'
              ? '验证码不存在或已使用，请重新获取'
              : '验证码错误';
        return err('VALIDATION', message);
      }
      emailVerifiedAt = new Date().toISOString();
    }

    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    const passwordHash = await hashPassword(data.password);
    const values = [
      id,
      data.username,
      data.displayName?.trim() || data.username,
      data.email,
      passwordHash,
      emailVerifiedAt,
      now,
      ip,
      now,
      now,
    ] as const;

    const result = await db
      .prepare(
        `INSERT INTO users (
           id, username, display_name, email, password_hash, role, status,
           email_verified_at, last_login_at, last_login_ip, created_at, updated_at
         ) VALUES (?, ?, ?, ?, ?, 'USER', 'ACTIVE', ?, ?, ?, ?, ?)`,
      )
      .bind(...values)
      .run();
    const created = (result.meta.changes ?? 0) > 0;
    if (!created) return err('CONFLICT', '注册失败，请稍后重试', 409);

    const userAgent = getUserAgent(req);
    await audit({ actorId: id, action: 'auth.register', target: id, ip, ua: userAgent });
    const response = ok({ id, username: data.username });
    return attachSessionCookie(response, {
      sub: id,
      username: data.username,
      role: 'USER',
      ip,
      userAgent,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : '';
    if (/unique constraint failed: users\.username/i.test(message)) {
      return err('CONFLICT', '该用户名已被占用', 409);
    }
    if (/unique constraint failed: users\.email/i.test(message)) {
      return err('CONFLICT', '该邮箱已被注册', 409);
    }
    return errorResponse(error);
  }
}
