/**
 * 把 Steam 原始 JSON 映射到 GamePost 字段（写入数据库前的归一化）
 */
import type { SteamAppDetails, SteamFetchResult } from './fetcher';

export interface MappedGameFields {
  title: string | null;
  excerpt: string | null; // 用于 Post.excerpt
  coverUrl: string | null;
  // GamePost 字段
  steamAppId: number | null;
  developer: string | null;
  publisher: string | null;
  releaseDate: string | null;
  isFree: boolean;
  priceCurrent: string | null;
  priceOriginal: string | null;
  discountPercent: number | null;
  shortDescription: string | null;
  aboutTheGame: string | null;
  pcRequirementsMin: string | null;
  pcRequirementsRec: string | null;
  supportedLangs: string | null; // JSON
  genres: string | null; // JSON
  categories: string | null; // JSON
  screenshots: string | null; // JSON
  movies: string | null; // JSON
  metacriticScore: number | null;
  metacriticUrl: string | null;
  headerImage: string | null;
  capsuleImage: string | null;
  background: string | null;
  website: string | null;
  rawJson: string;
}

function pickPcReq(data: SteamAppDetails) {
  const pc = data.pc_requirements;
  if (!pc || Array.isArray(pc)) return { min: null, rec: null };
  return {
    min: pc.minimum?.trim() || null,
    rec: pc.recommended?.trim() || null,
  };
}

function jsonOrNull(v: unknown): string | null {
  if (v == null) return null;
  if (Array.isArray(v) && v.length === 0) return null;
  try {
    return JSON.stringify(v);
  } catch {
    return null;
  }
}

export function mapSteamToGameFields(result: SteamFetchResult): MappedGameFields {
  const d = result.raw;
  const pc = pickPcReq(d);
  return {
    title: d.name?.trim() || null,
    excerpt: d.short_description?.trim() || null,
    coverUrl: d.header_image || d.capsule_image || null,

    steamAppId: typeof d.steam_appid === 'number' ? d.steam_appid : null,
    developer: d.developers?.join(', ') || null,
    publisher: d.publishers?.join(', ') || null,
    releaseDate: d.release_date?.date || null,
    // 价格 / 折扣字段不再使用：业务不需要展示，且 Steam 区域价格频繁变动，统一置 null。
    // is_free 仍然保留（标识「免费游玩」），但前台已不再单独渲染价格区块。
    isFree: !!d.is_free,
    priceCurrent: null,
    priceOriginal: null,
    discountPercent: null,
    shortDescription: d.short_description ?? null,
    aboutTheGame: d.about_the_game ?? null,
    pcRequirementsMin: pc.min,
    pcRequirementsRec: pc.rec,
    supportedLangs: d.supported_languages ?? null,
    genres: jsonOrNull(d.genres),
    categories: jsonOrNull(d.categories),
    screenshots: jsonOrNull(d.screenshots),
    movies: jsonOrNull(d.movies),
    metacriticScore: typeof d.metacritic?.score === 'number' ? d.metacritic.score : null,
    metacriticUrl: d.metacritic?.url ?? null,
    headerImage: d.header_image ?? null,
    capsuleImage: d.capsule_image ?? null,
    background: d.background_raw || d.background || null,
    website: d.website ?? null,
    rawJson: result.rawJson,
  };
}

/** 反序列化 GamePost 中以 JSON 字符串形式落库的字段（前台渲染时用） */
export function parseGameJsonFields(g: {
  genres?: string | null;
  categories?: string | null;
  screenshots?: string | null;
  movies?: string | null;
}) {
  function safe<T>(s: string | null | undefined): T | null {
    if (!s) return null;
    try {
      return JSON.parse(s) as T;
    } catch {
      return null;
    }
  }
  return {
    genres: safe<{ id: string; description: string }[]>(g.genres) ?? [],
    categories: safe<{ id: number; description: string }[]>(g.categories) ?? [],
    screenshots:
      safe<{ id?: number; path_thumbnail?: string; path_full?: string }[]>(g.screenshots) ?? [],
    movies:
      safe<
        {
          id?: number;
          name?: string;
          thumbnail?: string;
          webm?: { '480'?: string; max?: string };
          mp4?: { '480'?: string; max?: string };
        }[]
      >(g.movies) ?? [],
  };
}
