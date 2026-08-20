import { NextRequest } from 'next/server';
import { audit } from '@/lib/audit';
import { requireUser } from '@/lib/auth/require';
import { getD1Database } from '@/lib/cloudflare/runtime';
import { err, errorResponse, ok } from '@/lib/api';
import { consumeMailCode } from '@/lib/mail';
import { getClientIp, getUserAgent } from '@/lib/req';
import { changeEmailSchema } from '@/lib/validators';

const PLACEHOLDER_EMAIL_RE = /@oauth\.[a-z0-9_-]+\.local$/i;

export async function POST(req: NextRequest) {
  try {
    const access = await requireUser();
    if ('response' in access) return access.response;
    const body = (await req.json().catch(() => null)) as unknown;
    const data = changeEmailSchema.parse(body);
    const newEmail = data.newEmail.toLowerCase();
    const db = await getD1Database();
    const user = await db
      .prepare('SELECT email FROM users WHERE id = ? LIMIT 1')
      .bind(access.user.id)
      .first<{ email: string }>();
    if (!user) return err('NOT_FOUND', '账户异常', 404);
    if (PLACEHOLDER_EMAIL_RE.test(user.email) || PLACEHOLDER_EMAIL_RE.test(newEmail)) {
      return err('FORBIDDEN', 'OAuth 占位邮箱不能通过此方式换绑', 403);
    }
    if (newEmail === user.email) return err('VALIDATION', '新邮箱与当前邮箱相同');

    const existing = await db
      .prepare('SELECT id FROM users WHERE email = ? AND id <> ? LIMIT 1')
      .bind(newEmail, access.user.id)
      .first<{ id: string }>();
    if (existing) return err('CONFLICT', '该邮箱已被其他账号使用', 409);

    const verification = await consumeMailCode({
      email: user.email,
      purpose: 'CHANGE_EMAIL',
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

    const updated = await db
      .prepare(
        `UPDATE users
         SET email = ?, email_verified_at = ?, updated_at = ?
         WHERE id = ? AND NOT EXISTS (
           SELECT 1 FROM users AS conflict WHERE conflict.email = ? AND conflict.id <> ?
         )`,
      )
      .bind(
        newEmail,
        new Date().toISOString(),
        new Date().toISOString(),
        access.user.id,
        newEmail,
        access.user.id,
      )
      .run();
    if (updated.meta.changes !== 1) return err('CONFLICT', '该邮箱已被其他账号使用', 409);

    await audit({
      actorId: access.user.id,
      action: 'auth.change-email',
      target: access.user.id,
      detail: { from: user.email, to: newEmail },
      ip: getClientIp(req),
      ua: getUserAgent(req),
    });
    return ok({ email: newEmail });
  } catch (error) {
    return errorResponse(error);
  }
}
