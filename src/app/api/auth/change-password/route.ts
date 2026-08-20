import { NextRequest } from 'next/server';
import { audit } from '@/lib/audit';
import { hashPassword, verifyPassword } from '@/lib/auth/password';
import { requireUser } from '@/lib/auth/require';
import { getD1Database } from '@/lib/cloudflare/runtime';
import { err, errorResponse, ok } from '@/lib/api';
import { consumeMailCode } from '@/lib/mail';
import { getClientIp, getUserAgent } from '@/lib/req';
import { changePasswordSchema } from '@/lib/validators';

const PLACEHOLDER_EMAIL_RE = /@oauth\.[a-z0-9_-]+\.local$/i;

export async function POST(req: NextRequest) {
  try {
    const access = await requireUser();
    if ('response' in access) return access.response;
    const body = (await req.json().catch(() => null)) as unknown;
    const data = changePasswordSchema.parse(body);
    const db = await getD1Database();
    const user = await db
      .prepare('SELECT email, password_hash FROM users WHERE id = ? LIMIT 1')
      .bind(access.user.id)
      .first<{ email: string; password_hash: string | null }>();
    if (!user) return err('NOT_FOUND', '账户异常', 404);
    if (PLACEHOLDER_EMAIL_RE.test(user.email)) {
      return err('FORBIDDEN', '当前账号未绑定真实邮箱，请先绑定邮箱后再设置密码', 403);
    }

    const verification = await consumeMailCode({
      email: user.email,
      purpose: 'CHANGE_PWD',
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
    if (user.password_hash && (await verifyPassword(data.newPassword, user.password_hash))) {
      return err('VALIDATION', '新密码不能与原密码相同');
    }

    await db
      .prepare(
        `UPDATE users
         SET password_hash = ?, must_change_password = 0, updated_at = ?
         WHERE id = ?`,
      )
      .bind(await hashPassword(data.newPassword), new Date().toISOString(), access.user.id)
      .run();
    await audit({
      actorId: access.user.id,
      action: user.password_hash ? 'auth.change-password' : 'auth.set-password',
      target: access.user.id,
      ip: getClientIp(req),
      ua: getUserAgent(req),
    });
    return ok({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}
