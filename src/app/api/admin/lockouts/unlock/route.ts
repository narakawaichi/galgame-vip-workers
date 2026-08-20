import { NextRequest } from 'next/server';
import { z } from 'zod';
import { ok, errorResponse } from '@/lib/api';
import { requireAdmin } from '@/lib/auth/require';
import { unlockIp } from '@/lib/auth/lockout';
import { audit } from '@/lib/audit';
import { getClientIp, getUserAgent } from '@/lib/req';

const schema = z.object({ ip: z.string().min(1).max(45) });

export async function POST(req: NextRequest) {
  try {
    const r = await requireAdmin();
    if ('response' in r) return r.response;
    const body = (await req.json().catch(() => null)) as unknown;
    const { ip } = schema.parse(body);
    await unlockIp(ip);
    await audit({
      actorId: r.user.id,
      action: 'lockout.unlock',
      target: ip,
      ip: getClientIp(req),
      ua: getUserAgent(req),
    });
    return ok({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}
