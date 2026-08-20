import { NextRequest } from 'next/server';
import { ok, err, errorResponse } from '@/lib/api';
import { requireAdmin } from '@/lib/auth/require';
import { steamFetchSchema } from '@/lib/validators';
import { fetchSteamAppDetails, SteamFetchError } from '@/lib/steam/fetcher';
import { mapSteamToGameFields } from '@/lib/steam/mapper';
import { ensureTagsByNames } from '@/lib/tags-helpers';

export async function POST(req: NextRequest) {
  try {
    const r = await requireAdmin();
    if ('response' in r) return r.response;
    const body = (await req.json().catch(() => null)) as unknown;
    const data = steamFetchSchema.parse(body);

    const result = await fetchSteamAppDetails({
      appId: data.appId,
      language: data.language,
      countryCode: data.countryCode,
    });
    const mapped = mapSteamToGameFields(result);

    // 抽取 genres 中文 / 英文名（如「冒险 / 休闲 / 角色扮演」），
    // 一并 upsert 为系统 Tag，并把 {id, name, slug}[] 回传给前端。
    // 前端拿到后会把这些 tag id 自动追加到当前文章的 tagIds（去重，不覆盖手选）。
    const genreNames: string[] = (() => {
      try {
        if (!mapped.genres) return [];
        const arr = JSON.parse(mapped.genres) as Array<{ description?: string }>;
        if (!Array.isArray(arr)) return [];
        return arr.map((g) => g?.description ?? '').filter(Boolean);
      } catch {
        return [];
      }
    })();
    const autoTags = genreNames.length > 0 ? await ensureTagsByNames(genreNames) : [];

    return ok({ ...mapped, autoTags });
  } catch (e) {
    if (e instanceof SteamFetchError && e.status === 429) {
      return err('STEAM_RATE_LIMIT', 'Steam 查询过于频繁，请稍后再试', 429);
    }
    return errorResponse(e);
  }
}
