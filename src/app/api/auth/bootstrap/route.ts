import { NextRequest } from 'next/server';
import { audit } from '@/lib/audit';
import { attachSessionCookie } from '@/lib/auth/session';
import { err, errorResponse, ok } from '@/lib/api';
import { getD1Database } from '@/lib/cloudflare/runtime';
import { hashPassword } from '@/lib/auth/password';
import { getClientIp, getUserAgent } from '@/lib/req';
import { emailSchema, passwordSchema, usernameSchema } from '@/lib/validators';
import { z } from 'zod';

const bootstrapSchema = z.object({
  username: usernameSchema,
  displayName: z.string().trim().min(1, '昵称不能为空').max(40, '昵称过长').optional(),
  email: emailSchema,
  password: passwordSchema,
});

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const db = await getD1Database();
    const row = await db.prepare('SELECT COUNT(*) AS count FROM users').first<{ count: number }>();
    return ok({ needsBootstrap: (row?.count ?? 0) === 0 });
  } catch (error) {
    return errorResponse(error);
  }
}

/** Create the one-and-only first super administrator on a fresh D1 database. */
export async function POST(req: NextRequest) {
  try {
    const data = bootstrapSchema.parse((await req.json().catch(() => null)) as unknown);
    const db = await getD1Database();
    const ip = getClientIp(req);
    const userAgent = getUserAgent(req);
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    const passwordHash = await hashPassword(data.password);

    // The conditional INSERT is the bootstrap lock: concurrent requests can
    // produce at most one first account without trusting client-side state.
    const created = await db
      .prepare(
        `INSERT INTO users (
           id, username, display_name, email, password_hash, role, status,
           email_verified_at, last_login_at, last_login_ip, created_at, updated_at
         )
         SELECT ?, ?, ?, ?, ?, 'SUPER_ADMIN', 'ACTIVE', ?, ?, ?, ?, ?
         WHERE NOT EXISTS (SELECT 1 FROM users)`,
      )
      .bind(
        id,
        data.username,
        data.displayName || data.username,
        data.email,
        passwordHash,
        now,
        now,
        ip,
        now,
        now,
      )
      .run();

    if ((created.meta.changes ?? 0) === 0) {
      return err('ALREADY_INITIALIZED', '站点已初始化，不能再创建首位管理员', 409);
    }

    await db
      .prepare(
        `UPDATE site_config
         SET enable_registration = 1, require_email_verification = 0, updated_at = ?
         WHERE id = 1`,
      )
      .bind(now)
      .run();
    await audit({
      actorId: id,
      action: 'auth.bootstrap',
      target: id,
      detail: { role: 'SUPER_ADMIN' },
      ip,
      ua: userAgent,
    });

    const response = ok({
      id,
      username: data.username,
      displayName: data.displayName || data.username,
      role: 'SUPER_ADMIN' as const,
      mustChangePwd: false,
    });
    return attachSessionCookie(response, {
      sub: id,
      username: data.username,
      role: 'SUPER_ADMIN',
      ip,
      userAgent,
    });
  } catch (error) {
    return errorResponse(error);
  }
}
