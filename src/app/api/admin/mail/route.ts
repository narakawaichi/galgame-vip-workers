import { NextRequest } from 'next/server';
import { z } from 'zod';
import { ok, errorResponse } from '@/lib/api';
import { requireSuperAdmin } from '@/lib/auth/require';
import { getMailConfigForAdmin, updateMailConfig } from '@/lib/mail';
import { audit } from '@/lib/audit';
import { getClientIp, getUserAgent } from '@/lib/req';

const schema = z.object({
  enabled: z.boolean().optional(),
  smtpHost: z.string().trim().min(1).max(200).optional(),
  smtpPort: z.number().int().min(1).max(65535).optional(),
  smtpSecure: z.boolean().optional(),
  smtpUser: z.string().trim().max(200).optional(),
  smtpPass: z.string().max(500).nullable().optional(),
  fromName: z.string().trim().max(100).optional(),
  fromEmail: z.string().trim().email('发件人邮箱格式不正确').max(200).optional(),
  notifyEmail: z.union([z.literal(''), z.string().trim().email().max(200)]).optional(),
});

export async function GET() {
  try {
    const r = await requireSuperAdmin();
    if ('response' in r) return r.response;
    const cfg = await getMailConfigForAdmin();
    return ok(cfg);
  } catch (e) {
    return errorResponse(e);
  }
}

export async function PUT(req: NextRequest) {
  try {
    const r = await requireSuperAdmin();
    if ('response' in r) return r.response;
    const body = (await req.json().catch(() => null)) as unknown;
    const data = schema.parse(body);
    await updateMailConfig(data);
    // Return the freshly decrypted value so the admin form remains populated
    // after saving without requiring another request.
    const cfg = await getMailConfigForAdmin();
    await audit({
      actorId: r.user.id,
      action: 'mail.update',
      ip: getClientIp(req),
      ua: getUserAgent(req),
    });
    return ok(cfg);
  } catch (e) {
    return errorResponse(e);
  }
}
