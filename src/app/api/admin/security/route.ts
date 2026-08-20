import { NextRequest } from 'next/server';
import { z } from 'zod';
import { ok, errorResponse } from '@/lib/api';
import { requireSuperAdmin } from '@/lib/auth/require';
import { getSecurityPolicy, updateSecurityPolicy } from '@/lib/auth/security-policy';
import { audit } from '@/lib/audit';
import { getClientIp, getUserAgent } from '@/lib/req';

const schema = z.object({
  maxFailedAttempts: z.number().int().min(1).max(50).optional(),
  lockoutDuration: z.number().int().min(60).max(86400).optional(),
  attemptWindow: z.number().int().min(60).max(86400).optional(),
  publicRatePerMin: z.number().int().min(10).max(10_000).optional(),
  enableCaptcha: z.boolean().optional(),
  ipWhitelist: z.string().max(2000).optional(),
  ipBlacklist: z.string().max(2000).optional(),
});

export async function GET() {
  try {
    const r = await requireSuperAdmin();
    if ('response' in r) return r.response;
    const p = await getSecurityPolicy();
    return ok(p);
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
    await updateSecurityPolicy(data);
    await audit({
      actorId: r.user.id,
      action: 'security.update',
      ip: getClientIp(req),
      ua: getUserAgent(req),
    });
    const p = await getSecurityPolicy();
    return ok(p);
  } catch (e) {
    return errorResponse(e);
  }
}
