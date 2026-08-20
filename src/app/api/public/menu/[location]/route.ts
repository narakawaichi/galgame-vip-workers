import { NextRequest } from 'next/server';
import { ok, errorResponse } from '@/lib/api';
import { isMenuLocation, listPublicMenuItems } from '@/lib/pages-menus-repository';

export async function GET(_req: NextRequest, ctx: { params: Promise<{ location: string }> }) {
  try {
    const loc = (await ctx.params).location.toUpperCase();
    if (!isMenuLocation(loc)) return ok({ items: [] });
    const items = await listPublicMenuItems(loc);
    return ok({ items });
  } catch (e) {
    return errorResponse(e);
  }
}
