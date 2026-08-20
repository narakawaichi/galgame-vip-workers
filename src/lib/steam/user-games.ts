import { fetchSteamAppDetails, getSteamApiKey } from '@/lib/steam/fetcher';
import { postUrl } from '@/lib/url';
import { getD1Database } from '@/lib/cloudflare/runtime';

export interface SteamOwnedGame {
  appId: number;
  name: string;
  playtimeForever: number;
  playtime2Weeks: number;
  imgIconUrl: string;
  logoUrl: string;
  hasCommunityVisibleStats: boolean;
  post: SteamMatchedPost | null;
}

export interface SteamRecentGame {
  appId: number;
  name: string;
  playtimeForever: number;
  playtime2Weeks: number;
  imgIconUrl: string;
  logoUrl: string;
  post: SteamMatchedPost | null;
}

export interface SteamWishlistGame {
  appId: number;
  name: string;
  playtimeForever: number;
  playtime2Weeks: number;
  imgIconUrl: string;
  logoUrl: string;
  releaseDate: string;
  reviewScore: number | null;
  reviewDesc: string | null;
  priority: number;
  post: SteamMatchedPost | null;
}

export interface SteamMatchedPost {
  title: string;
  href: string;
  coverUrl: string | null;
  category: { name: string; slug: string } | null;
  developer: string | null;
  releaseDate: string | null;
}

export interface SteamGamesResult<T> {
  steamId: string | null;
  hasApiKey: boolean;
  privateOrUnavailable: boolean;
  totalCount?: number;
  games: T[];
}

export interface SteamPaginationConfig {
  pageSize: number;
  paginationMode: 'LINK' | 'AJAX';
}

interface SteamOwnedGamesResponse {
  response?: {
    game_count?: number;
    games?: Array<{
      appid?: number;
      name?: string;
      playtime_forever?: number;
      playtime_2weeks?: number;
      img_icon_url?: string;
      img_logo_url?: string;
      has_community_visible_stats?: boolean;
    }>;
  };
}

interface SteamRecentGamesResponse {
  response?: {
    total_count?: number;
    games?: Array<{
      appid?: number;
      name?: string;
      playtime_forever?: number;
      playtime_2weeks?: number;
      img_icon_url?: string;
      img_logo_url?: string;
    }>;
  };
}

interface SteamWishlistResponse {
  response?: {
    items?: Array<{
      appid?: number;
      priority?: number;
      date_added?: number;
    }>;
  };
}

interface SteamWishlistEntry {
  appId: number;
  name?: string;
  capsule?: string;
  review_score?: number;
  review_desc?: string;
  release_date?: number;
  release_string?: string;
  priority?: number;
}

interface SteamReviewSummaryResponse {
  success?: number;
  query_summary?: {
    review_score?: number;
    review_score_desc?: string;
    total_positive?: number;
    total_negative?: number;
    total_reviews?: number;
  };
}

interface WishlistAppMetadata {
  name?: string;
  iconUrl?: string;
  capsule?: string;
  releaseDate?: string;
  reviewScore?: number | null;
  reviewDesc?: string | null;
}

export async function getUserSteamId(userId: string): Promise<string | null> {
  const account = await (await getD1Database())
    .prepare(
      "SELECT provider_account_id FROM oauth_accounts WHERE user_id = ? AND provider = 'STEAM' LIMIT 1",
    )
    .bind(userId)
    .first<{ provider_account_id: string }>();
  return account?.provider_account_id ?? null;
}

export async function getSteamPaginationConfig(): Promise<SteamPaginationConfig> {
  const db = await getD1Database();
  await db.prepare('INSERT OR IGNORE INTO steam_config (id) VALUES (1)').run();
  const paginationCfg = await db
    .prepare('SELECT page_size, pagination_mode FROM steam_config WHERE id = 1')
    .first<{ page_size: number; pagination_mode: string }>();
  return {
    pageSize: Math.min(60, Math.max(1, paginationCfg?.page_size || 9)),
    paginationMode: paginationCfg?.pagination_mode === 'LOAD_MORE' ? 'AJAX' : 'LINK',
  };
}

export async function getUserSteamOwnedGames(
  userId: string,
): Promise<SteamGamesResult<SteamOwnedGame>> {
  const steamId = await getUserSteamId(userId);
  const apiKey = await getSteamApiKey();
  if (!steamId || !apiKey) {
    return { steamId, hasApiKey: Boolean(apiKey), privateOrUnavailable: false, games: [] };
  }

  const url = new URL('https://api.steampowered.com/IPlayerService/GetOwnedGames/v1/');
  url.searchParams.set('key', apiKey);
  url.searchParams.set('steamid', steamId);
  url.searchParams.set('include_appinfo', '1');
  url.searchParams.set('include_played_free_games', '1');

  let json: SteamOwnedGamesResponse;
  try {
    json = await steamJson<SteamOwnedGamesResponse>(url);
  } catch {
    return { steamId, hasApiKey: true, privateOrUnavailable: true, games: [] };
  }
  const rawGames = json.response?.games ?? [];
  const appIds = rawGames.map((g) => g.appid).filter((id): id is number => Number.isFinite(id));
  const matches = await getMatchedPosts(appIds);
  const games = rawGames
    .filter((g) => Number.isFinite(g.appid) && g.name)
    .map((g) => ({
      appId: g.appid as number,
      name: g.name || `App ${g.appid}`,
      playtimeForever: g.playtime_forever ?? 0,
      playtime2Weeks: g.playtime_2weeks ?? 0,
      imgIconUrl: steamImage(g.appid, g.img_icon_url),
      // Valve 自 2023 年起从 GetOwnedGames 移除了 img_logo_url 字段，
      // 改为按 appId 直接拼商店 header（所有 Steam 游戏都成立）。
      logoUrl: steamHeader(g.appid as number),
      hasCommunityVisibleStats: Boolean(g.has_community_visible_stats),
      post: matches.get(g.appid as number) ?? null,
    }))
    .sort((a, b) => b.playtimeForever - a.playtimeForever);

  return {
    steamId,
    hasApiKey: true,
    privateOrUnavailable: rawGames.length === 0 && (json.response?.game_count ?? 0) === 0,
    totalCount: json.response?.game_count ?? games.length,
    games,
  };
}

export async function getUserSteamRecentGames(
  userId: string,
): Promise<SteamGamesResult<SteamRecentGame>> {
  const steamId = await getUserSteamId(userId);
  const apiKey = await getSteamApiKey();
  if (!steamId || !apiKey) {
    return { steamId, hasApiKey: Boolean(apiKey), privateOrUnavailable: false, games: [] };
  }

  const url = new URL('https://api.steampowered.com/IPlayerService/GetRecentlyPlayedGames/v1/');
  url.searchParams.set('key', apiKey);
  url.searchParams.set('steamid', steamId);
  url.searchParams.set('count', '20');

  let json: SteamRecentGamesResponse;
  try {
    json = await steamJson<SteamRecentGamesResponse>(url);
  } catch {
    return { steamId, hasApiKey: true, privateOrUnavailable: true, games: [] };
  }
  const rawGames = json.response?.games ?? [];
  const appIds = rawGames.map((g) => g.appid).filter((id): id is number => Number.isFinite(id));
  const matches = await getMatchedPosts(appIds);
  const games = rawGames
    .filter((g) => Number.isFinite(g.appid) && g.name)
    .map((g) => ({
      appId: g.appid as number,
      name: g.name || `App ${g.appid}`,
      playtimeForever: g.playtime_forever ?? 0,
      playtime2Weeks: g.playtime_2weeks ?? 0,
      imgIconUrl: steamImage(g.appid, g.img_icon_url),
      logoUrl: steamHeader(g.appid as number),
      post: matches.get(g.appid as number) ?? null,
    }))
    .sort((a, b) => b.playtime2Weeks - a.playtime2Weeks);

  return {
    steamId,
    hasApiKey: true,
    privateOrUnavailable: rawGames.length === 0,
    totalCount: json.response?.total_count ?? games.length,
    games,
  };
}

export async function getUserSteamWishlist(
  userId: string,
): Promise<SteamGamesResult<SteamWishlistGame>> {
  const steamId = await getUserSteamId(userId);
  const apiKey = await getSteamApiKey();
  if (!steamId) {
    return { steamId, hasApiKey: Boolean(apiKey), privateOrUnavailable: false, games: [] };
  }

  const storeUrl = new URL(
    `https://store.steampowered.com/wishlist/profiles/${steamId}/wishlistdata/`,
  );
  let storeJson: Record<string, Omit<SteamWishlistEntry, 'appId'>> = {};
  try {
    storeJson = await steamJson<Record<string, Omit<SteamWishlistEntry, 'appId'>>>(storeUrl);
  } catch {
    storeJson = {};
  }
  let entries: SteamWishlistEntry[] = Object.entries(storeJson)
    .map(([appId, game]) => ({ appId: Number(appId), ...game }))
    .filter((game) => Number.isFinite(game.appId) && game.name);

  if (entries.length === 0 && apiKey) {
    const url = new URL('https://api.steampowered.com/IWishlistService/GetWishlist/v1/');
    url.searchParams.set('key', apiKey);
    url.searchParams.set('steamid', steamId);
    let json: SteamWishlistResponse;
    try {
      json = await steamJson<SteamWishlistResponse>(url);
    } catch {
      json = {};
    }
    const items = json.response?.items ?? [];
    entries = items
      .map((item) => ({ appId: item.appid ?? 0, priority: item.priority ?? 0 }))
      .filter((item) => Number.isFinite(item.appId) && item.appId > 0);
  }

  const appIds = entries.map((game) => game.appId);
  const [matches, metadata] = await Promise.all([
    getMatchedPosts(appIds),
    getWishlistAppMetadata(appIds),
  ]);
  const games = entries
    .map((game) => {
      const meta = metadata.get(game.appId);
      return {
        appId: game.appId,
        name: game.name || meta?.name || `App ${game.appId}`,
        playtimeForever: 0,
        playtime2Weeks: 0,
        imgIconUrl: meta?.iconUrl || '',
        logoUrl: game.capsule || meta?.capsule || steamHeader(game.appId),
        releaseDate:
          game.release_string || formatSteamTimestamp(game.release_date) || meta?.releaseDate || '',
        reviewScore:
          typeof game.review_score === 'number' ? game.review_score : (meta?.reviewScore ?? null),
        reviewDesc: game.review_desc || meta?.reviewDesc || null,
        priority: game.priority ?? 0,
        post: matches.get(game.appId) ?? null,
      };
    })
    .sort((a, b) => b.priority - a.priority || a.name.localeCompare(b.name));

  return {
    steamId,
    hasApiKey: Boolean(apiKey),
    privateOrUnavailable: games.length === 0,
    totalCount: games.length,
    games,
  };
}

async function getWishlistAppMetadata(appIds: number[]): Promise<Map<number, WishlistAppMetadata>> {
  const uniqueIds = Array.from(new Set(appIds)).filter((id) => Number.isFinite(id) && id > 0);
  if (uniqueIds.length === 0) return new Map();

  const pairs = await Promise.all(
    uniqueIds.map(async (appId) => {
      try {
        const [details, review] = await Promise.all([
          fetchSteamAppDetails({ appId }).catch(() => null),
          fetchSteamReviewSummary(appId).catch(() => null),
        ]);
        const raw = details?.raw;
        const meta: WishlistAppMetadata = {
          name: raw?.name?.trim() || undefined,
          iconUrl: raw?.small_capsule_image || raw?.capsule_image || raw?.header_image || undefined,
          capsule: raw?.capsule_image || raw?.header_image || undefined,
          releaseDate: raw?.release_date?.date || undefined,
          reviewScore: review?.reviewScore ?? null,
          reviewDesc: review?.reviewDesc ?? null,
        };
        return [appId, meta] as const;
      } catch {
        return [appId, {}] as const;
      }
    }),
  );

  return new Map(pairs);
}

async function fetchSteamReviewSummary(
  appId: number,
): Promise<Pick<WishlistAppMetadata, 'reviewScore' | 'reviewDesc'> | null> {
  const url = new URL(`https://store.steampowered.com/appreviews/${appId}`);
  url.searchParams.set('json', '1');
  url.searchParams.set('language', 'all');
  url.searchParams.set('purchase_type', 'all');
  url.searchParams.set('num_per_page', '0');

  const json = await steamJson<SteamReviewSummaryResponse>(url);
  const summary = json.query_summary;
  if (!summary) return null;
  return {
    reviewScore: typeof summary.review_score === 'number' ? summary.review_score : null,
    reviewDesc:
      summary.review_score_desc || formatReviewRatio(summary.total_positive, summary.total_reviews),
  };
}

function formatSteamTimestamp(value: number | undefined): string {
  if (!value) return '';
  const date = new Date(value * 1000);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString('zh-CN');
}

function formatReviewRatio(positive: number | undefined, total: number | undefined): string | null {
  if (!positive || !total) return null;
  const percent = Math.round((positive / total) * 100);
  return `${percent}% 好评`;
}

async function steamJson<T>(url: URL): Promise<T> {
  const res = await fetch(url, {
    cache: 'no-store',
    headers: { Accept: 'application/json,text/plain;q=0.9,*/*;q=0.8' },
  });
  const contentType = res.headers.get('content-type') ?? '';
  const text = await res.text();
  if (!res.ok) throw new Error(`Steam Web API HTTP ${res.status}`);
  if (!looksLikeJson(contentType, text)) {
    throw new Error(`Steam Web API returned non-JSON content-type: ${contentType || 'unknown'}`);
  }
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new Error(`Steam Web API returned invalid JSON from ${url.hostname}`);
  }
}

function looksLikeJson(contentType: string, text: string): boolean {
  const trimmed = text.trimStart();
  return (
    contentType.toLowerCase().includes('json') || trimmed.startsWith('{') || trimmed.startsWith('[')
  );
}

async function getMatchedPosts(appIds: number[]): Promise<Map<number, SteamMatchedPost>> {
  if (appIds.length === 0) return new Map();
  const db = await getD1Database();
  const placeholders = appIds.map(() => '?').join(', ');
  const rows = await db
    .prepare(
      `SELECT game.steam_app_id, post.numeric_id, post.title, post.status,
              game.developer, game.release_date,
              category.slug AS category_slug, category.name AS category_name,
              media.public_url AS cover_public_url, media.object_key AS cover_key
       FROM game_posts AS game
       JOIN posts AS post ON post.id = game.post_id
       LEFT JOIN categories AS category ON category.id = post.category_id
       LEFT JOIN media_assets AS media ON media.id = post.cover_media_id AND media.deleted_at IS NULL
       WHERE game.steam_app_id IN (${placeholders})`,
    )
    .bind(...appIds)
    .all<{
      steam_app_id: number | null;
      numeric_id: number | null;
      title: string;
      cover_public_url: string | null;
      cover_key: string | null;
      status: string;
      developer: string | null;
      release_date: string | null;
      category_slug: string | null;
      category_name: string | null;
    }>();
  const map = new Map<number, SteamMatchedPost>();
  for (const row of rows.results) {
    if (!row.steam_app_id || !row.numeric_id || row.status !== 'PUBLISHED') continue;
    map.set(row.steam_app_id, {
      title: row.title,
      href: postUrl(row.numeric_id),
      coverUrl:
        row.cover_public_url ||
        (row.cover_key
          ? `/media/${row.cover_key.split('/').map(encodeURIComponent).join('/')}`
          : null),
      category:
        row.category_slug && row.category_name
          ? { slug: row.category_slug, name: row.category_name }
          : null,
      developer: row.developer,
      releaseDate: row.release_date,
    });
  }
  return map;
}

function steamImage(appId?: number, hash?: string): string {
  if (!appId || !hash) return '';
  return `https://media.steampowered.com/steamcommunity/public/images/apps/${appId}/${hash}.jpg`;
}

function steamHeader(appId: number): string {
  if (!Number.isFinite(appId)) return '';
  return `https://cdn.cloudflare.steamstatic.com/steam/apps/${appId}/header.jpg`;
}
