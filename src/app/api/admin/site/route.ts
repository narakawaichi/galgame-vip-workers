import { NextRequest } from 'next/server';
import { errorResponse, ok } from '@/lib/api';
import { requireAdmin } from '@/lib/auth/require';
import { audit } from '@/lib/audit';
import { getClientIp, getUserAgent } from '@/lib/req';
import { getAdminSiteConfig, updateAdminSiteConfig } from '@/lib/site-admin';
import { siteConfigUpdateSchema } from '@/lib/validators';

export async function GET() {
  try {
    const access = await requireAdmin();
    if ('response' in access) return access.response;
    return ok(await getAdminSiteConfig());
  } catch (error) {
    return errorResponse(error);
  }
}

export async function PUT(req: NextRequest) {
  try {
    const access = await requireAdmin();
    if ('response' in access) return access.response;

    const body = (await req.json().catch(() => null)) as unknown;
    const data = siteConfigUpdateSchema.parse(body);
    const config = await updateAdminSiteConfig(data);

    await audit({
      actorId: access.user.id,
      action: 'site.update',
      ip: getClientIp(req),
      ua: getUserAgent(req),
    });
    return ok(config);
  } catch (error) {
    return errorResponse(error);
  }
}
