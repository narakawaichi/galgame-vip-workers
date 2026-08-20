import { NextRequest } from 'next/server';
import { z } from 'zod';
import { err, errorResponse, ok } from '@/lib/api';
import { getCurrentUser } from '@/lib/auth/session';
import { getD1Database, toBoolean } from '@/lib/cloudflare/runtime';
import { consumeRateLimit } from '@/lib/cloudflare/rate-limit';
import { issueMailCode, MailDeliveryError, type MailPurpose } from '@/lib/mail';
import { getClientIp } from '@/lib/req';
import { emailSchema } from '@/lib/validators';

const schema = z.object({
  email: emailSchema.optional(),
  purpose: z.enum(['LOGIN', 'REGISTER', 'RESET', 'CHANGE_PWD', 'CHANGE_EMAIL']),
});

const PLACEHOLDER_EMAIL_RE = /@oauth\.[a-z0-9_-]+\.local$/i;

export async function POST(req: NextRequest) {
  try {
    const ip = getClientIp(req);
    const rate = await consumeRateLimit('email-code', ip, 10);
    if (!rate.allowed) return err('RATE_LIMIT', '请求过于频繁，稍后再试', 429);

    const body = (await req.json().catch(() => null)) as unknown;
    const data = schema.parse(body);
    const purpose = data.purpose as MailPurpose;
    const db = await getD1Database();

    if (purpose === 'CHANGE_PWD' || purpose === 'CHANGE_EMAIL') {
      const currentUser = await getCurrentUser();
      if (!currentUser) return err('UNAUTHENTICATED', '请先登录', 401);
      if (PLACEHOLDER_EMAIL_RE.test(currentUser.email)) {
        return err('FORBIDDEN', '当前账号未绑定真实邮箱，无法使用邮箱验证码完成此操作', 403);
      }
      const issued = await issueMailCode({ email: currentUser.email, purpose, ip });
      return ok(issued);
    }

    if (!data.email) return err('VALIDATION', '请填写邮箱');
    const email = data.email.toLowerCase();
    const site = await db
      .prepare(
        `SELECT enable_registration, require_email_verification, enable_email_code_login
         FROM site_config WHERE id = 1`,
      )
      .first<{
        enable_registration: number;
        require_email_verification: number;
        enable_email_code_login: number;
      }>();
    const user = await db
      .prepare('SELECT id FROM users WHERE email = ? LIMIT 1')
      .bind(email)
      .first<{ id: string }>();

    if (purpose === 'REGISTER') {
      if (!site || !toBoolean(site.enable_registration)) {
        return err('FORBIDDEN', '当前站点已关闭注册', 403);
      }
      if (!toBoolean(site.require_email_verification)) {
        return err('FORBIDDEN', '当前未启用邮箱验证', 403);
      }
      if (user) return err('CONFLICT', '该邮箱已被注册', 409);
    }

    if (purpose === 'LOGIN' && (!site || !toBoolean(site.enable_email_code_login))) {
      return err('FORBIDDEN', '邮箱登录已关闭', 403);
    }
    // Do not reveal whether a login/reset email exists.
    if ((purpose === 'LOGIN' || purpose === 'RESET') && !user) {
      return ok({ expiresIn: 300 });
    }

    return ok(await issueMailCode({ email, purpose, ip }));
  } catch (error) {
    if (error instanceof MailDeliveryError) {
      return err('MAIL_UNAVAILABLE', error.message, 503);
    }
    return errorResponse(error);
  }
}
