import { NextRequest } from 'next/server';
import { audit } from '@/lib/audit';
import { hashPassword } from '@/lib/auth/password';
import { consumeRateLimit } from '@/lib/cloudflare/rate-limit';
import { getD1Database } from '@/lib/cloudflare/runtime';
import { err, errorResponse, ok } from '@/lib/api';
import { consumeMailCode } from '@/lib/mail';
import { getClientIp, getUserAgent } from '@/lib/req';
import { resetSchema } from '@/lib/validators';

export async function POST(req: NextRequest) {
  try {
    const ip = getClientIp(req);
    const rate = await consumeRateLimit('password-reset', ip, 10);
    if (!rate.allowed) return err('RATE_LIMIT', '请求过于频繁，请稍后再试', 429);

    const body = (await req.json().catch(() => null)) as unknown;
    const data = resetSchema.parse(body);
    const verification = await consumeMailCode({
      email: data.email,
      purpose: 'RESET',
      code: data.code,
    });
    if (!verification.ok) return err('VALIDATION', '验证码错误或已过期');

    const db = await getD1Database();
    const user = await db
      .prepare('SELECT id FROM users WHERE email = ? LIMIT 1')
      .bind(data.email)
      .first<{ id: string }>();
    if (!user) return err('NOT_FOUND', '账户不存在', 404);

    await db
      .prepare(
        `UPDATE users
         SET password_hash = ?, must_change_password = 0, updated_at = ?
         WHERE id = ?`,
      )
      .bind(await hashPassword(data.password), new Date().toISOString(), user.id)
      .run();
    await audit({
      actorId: user.id,
      action: 'auth.reset-password',
      target: user.id,
      ip,
      ua: getUserAgent(req),
    });
    return ok({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}
