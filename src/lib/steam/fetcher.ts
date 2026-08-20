/**
 * Steam Store appdetails 抓取与字段映射
 *
 * - 公共商店 API：https://store.steampowered.com/api/appdetails
 *   不强依赖 API Key，但 IP 可能被速率限制；带 cc/l 参数返回本地化数据。
 * - 官方 IStoreService：https://api.steampowered.com/IStoreService/...
 *   需要 API Key；本模块仅在 GetAppList / 验证 App ID 时使用（首期不强依赖）。
 *
 * 防拦截：自定义 UA + Accept-Language；失败回退到「无 cc/无 l」请求；超时 12s。
 */
import { getAppCache, getD1Database } from '@/lib/cloudflare/runtime';
import { openWorkerSecret } from '@/lib/kms-worker';

export interface SteamFetchOptions {
  appId: number;
  language?: string; // 默认从 SteamConfig 读取
  countryCode?: string; // 默认从 SteamConfig 读取
  signal?: AbortSignal;
}

export interface SteamScreenshot {
  id?: number;
  path_thumbnail?: string;
  path_full?: string;
}

export interface SteamMovie {
  id?: number;
  name?: string;
  thumbnail?: string;
  // 旧版直链：部分游戏（尤其 2023 年前）会同时给出 mp4 / webm 两档
  webm?: { '480'?: string; max?: string };
  mp4?: { '480'?: string; max?: string };
  // 新版流媒体清单：2024 年起 Steam 对部分游戏只下发 DASH / HLS 清单 URL，
  // 不再带传统 mp4 / webm 直链。需要透传到前端，否则会被误判为「无视频源」。
  //   - dash_av1   : AV1 编码的 DASH 清单（.mpd），仅现代浏览器（Chromium 系）支持
  //   - dash_h264  : H.264 编码的 DASH 清单（.mpd），仍需 dash.js 等库 / Edge / 部分手机原生支持
  //   - hls_h264   : H.264 编码的 HLS 清单（.m3u8），Safari 原生可播；Chrome 需 hls.js
  dash_av1?: string;
  dash_h264?: string;
  hls_h264?: string;
  highlight?: boolean;
}

export interface SteamAppDetails {
  type?: string;
  name?: string;
  steam_appid?: number;
  is_free?: boolean;
  short_description?: string;
  about_the_game?: string;
  detailed_description?: string;
  supported_languages?: string;
  header_image?: string;
  small_capsule_image?: string;
  capsule_image?: string;
  capsule_imagev5?: string;
  background?: string;
  background_raw?: string;
  website?: string;
  developers?: string[];
  publishers?: string[];
  release_date?: { coming_soon?: boolean; date?: string };
  price_overview?: {
    currency?: string;
    initial?: number;
    final?: number;
    discount_percent?: number;
    initial_formatted?: string;
    final_formatted?: string;
  };
  pc_requirements?: { minimum?: string; recommended?: string } | string[];
  metacritic?: { score?: number; url?: string };
  categories?: { id: number; description: string }[];
  genres?: { id: string; description: string }[];
  screenshots?: SteamScreenshot[];
  movies?: SteamMovie[];
}

export interface SteamFetchResult {
  raw: SteamAppDetails;
  rawJson: string;
  language: string;
  countryCode: string;
}

export class SteamFetchError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = 'SteamFetchError';
    this.status = status;
  }
}

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';

const STEAM_APP_CACHE_VERSION = 1;
const MIN_STEAM_CACHE_TTL_SECONDS = 60;
const MAX_STEAM_CACHE_TTL_SECONDS = 7 * 86400;
const DEFAULT_STEAM_CACHE_TTL_SECONDS = 86400;

interface SteamAppCacheEntry {
  version: number;
  expiresAt: number;
  raw: SteamAppDetails;
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function resolveSteamCacheTtl(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return DEFAULT_STEAM_CACHE_TTL_SECONDS;
  }
  return Math.min(
    MAX_STEAM_CACHE_TTL_SECONDS,
    Math.max(MIN_STEAM_CACHE_TTL_SECONDS, Math.floor(value)),
  );
}

function steamAppCacheKey(
  appId: number,
  language: string,
  countryCode: string,
  ttlSeconds: number,
): string {
  return `steam:appdetails:v${STEAM_APP_CACHE_VERSION}:${appId}:${encodeURIComponent(language)}:${encodeURIComponent(countryCode)}:${ttlSeconds}`;
}

function parseSteamAppCacheEntry(value: string): SteamAppDetails | null {
  try {
    const parsed: unknown = JSON.parse(value);
    if (!isPlainRecord(parsed) || parsed.version !== STEAM_APP_CACHE_VERSION) return null;
    if (typeof parsed.expiresAt !== 'number' || !Number.isFinite(parsed.expiresAt)) return null;
    if (parsed.expiresAt <= Date.now() || !isPlainRecord(parsed.raw)) return null;
    return parsed.raw as SteamAppDetails;
  } catch {
    return null;
  }
}

function serializeSteamAppCacheEntry(raw: SteamAppDetails, expiresAt: number): string | null {
  try {
    const serialized = JSON.stringify({
      version: STEAM_APP_CACHE_VERSION,
      expiresAt,
      raw,
    } satisfies SteamAppCacheEntry);
    return typeof serialized === 'string' ? serialized : null;
  } catch {
    return null;
  }
}

async function callAppDetails(
  appId: number,
  cc: string | null,
  lang: string | null,
  signal?: AbortSignal,
): Promise<SteamAppDetails | null> {
  const params = new URLSearchParams({ appids: String(appId) });
  if (cc) params.set('cc', cc);
  if (lang) params.set('l', lang);
  const url = `https://store.steampowered.com/api/appdetails?${params.toString()}`;

  const res = await fetch(url, {
    headers: {
      'User-Agent': UA,
      Accept: 'application/json',
      'Accept-Language': 'zh-CN,zh;q=0.9,en;q=0.5',
    },
    cache: 'no-store',
    signal,
  });
  if (!res.ok) {
    if (res.status === 429) {
      throw new SteamFetchError(429, 'Steam appdetails 触发限流，请稍后重试');
    }
    throw new SteamFetchError(res.status, `Steam appdetails HTTP ${res.status}`);
  }
  const json = (await res.json()) as Record<string, { success: boolean; data?: SteamAppDetails }>;
  const entry = json[String(appId)];
  if (!entry?.success || !entry.data) return null;
  return entry.data;
}

/**
 * 判断一个 movie 项是否「真有视频流」：
 *   Steam appdetails 在某些 country code（特别是 cn）下会因审查/版权
 *   返回项目里只有 thumbnail，没有可播放 URL，导致前端拿不到视频源。
 *   这时需要用 hk/jp 区域回退一次把 movies 字段补全。
 *
 *   字段格式两套并存：
 *     - 旧版直链  : webm.{480,max} / mp4.{480,max}
 *     - 新版清单  : dash_av1 / dash_h264 / hls_h264 (.mpd / .m3u8)
 *   只要任何一种存在非空值就视为「有流」。
 */
function movieHasStream(m: SteamMovie | undefined | null): boolean {
  if (!m) return false;
  const candidates = [
    m.webm?.['480'],
    m.webm?.max,
    m.mp4?.['480'],
    m.mp4?.max,
    m.dash_av1,
    m.dash_h264,
    m.hls_h264,
  ];
  return candidates.some((u) => typeof u === 'string' && u.trim().length > 0);
}

/** 抓取 Steam 商店元数据（自动重试 + 回退；视频缺流时用 us 区域补全 movies） */
export async function fetchSteamAppDetails(opts: SteamFetchOptions): Promise<SteamFetchResult> {
  const db = await getD1Database();
  await db.prepare('INSERT OR IGNORE INTO steam_config (id) VALUES (1)').run();
  const cfg = await db
    .prepare('SELECT language, country_code, cache_ttl_seconds FROM steam_config WHERE id = 1')
    .first<{ language: string; country_code: string; cache_ttl_seconds: number }>();
  const language = opts.language ?? cfg?.language ?? 'schinese';
  const countryCode = opts.countryCode ?? cfg?.country_code ?? 'CN';
  const cacheTtlSeconds = resolveSteamCacheTtl(cfg?.cache_ttl_seconds);
  const cacheKey = steamAppCacheKey(opts.appId, language, countryCode, cacheTtlSeconds);

  // KV is an optimization only. A missing, expired, malformed, or unavailable
  // cache must never prevent the Steam request from completing.
  let appCache: KVNamespace | null = null;
  try {
    appCache = await getAppCache();
    const cachedValue = await appCache.get(cacheKey);
    if (cachedValue) {
      const cachedRaw = parseSteamAppCacheEntry(cachedValue);
      if (cachedRaw) {
        return {
          raw: cachedRaw,
          rawJson: JSON.stringify(cachedRaw),
          language,
          countryCode,
        };
      }
      await appCache.delete(cacheKey).catch(() => undefined);
    }
  } catch {
    appCache = null;
  }

  // 主请求
  let data: SteamAppDetails | null = null;
  try {
    data = await callAppDetails(opts.appId, countryCode, language, opts.signal);
  } catch (e) {
    // 1 次重试（去掉 cc，部分 IP 段对 cc 校验严格）
    try {
      data = await callAppDetails(opts.appId, null, language, opts.signal);
    } catch {
      throw e;
    }
  }
  if (!data) {
    // 再回退到无参数
    data = await callAppDetails(opts.appId, null, null, opts.signal);
  }
  if (!data) {
    throw new Error(`Steam App ID ${opts.appId} 未返回数据，可能不存在或区域受限`);
  }

  // 视频流补全：cn 等区域常常只返 thumbnail，按顺序尝试 hk → jp 把 movies 字段补全。
  // 优先 hk（香港，繁中文本风格更接近原 cn 的语料），其次 jp（日本，部分作品在亚洲区独占）。
  // 文本字段（中文 short_description / about_the_game）仍保留首次的；只覆盖 movies。
  if (data.movies && data.movies.length > 0 && !data.movies.some(movieHasStream)) {
    const fallbackRegions = ['hk', 'jp'].filter((cc) => cc !== countryCode?.toLowerCase());
    for (const cc of fallbackRegions) {
      try {
        const fb = await callAppDetails(opts.appId, cc, language, opts.signal);
        if (fb?.movies && fb.movies.some(movieHasStream)) {
          data.movies = fb.movies;
          break;
        }
      } catch {
        // 当前区域失败，继续尝试下一个
      }
    }
  }

  const rawJson = JSON.stringify(data);
  if (appCache) {
    const cacheValue = serializeSteamAppCacheEntry(data, Date.now() + cacheTtlSeconds * 1000);
    if (cacheValue) {
      try {
        await appCache.put(cacheKey, cacheValue, { expirationTtl: cacheTtlSeconds });
      } catch {
        // Steam data remains usable when KV is temporarily unavailable.
      }
    }
  }

  return {
    raw: data,
    rawJson,
    language,
    countryCode,
  };
}

/** 取得已配置的 Steam API Key（用于 IStoreService 类调用） */
export async function getSteamApiKey(): Promise<string | null> {
  const cfg = await (await getD1Database())
    .prepare('SELECT api_key_cipher, api_key_iv, api_key_tag FROM steam_config WHERE id = 1')
    .first<{
      api_key_cipher: string | null;
      api_key_iv: string | null;
      api_key_tag: string | null;
    }>();
  if (!cfg) return null;
  if (!cfg.api_key_cipher || !cfg.api_key_iv || !cfg.api_key_tag) return null;
  try {
    return await openWorkerSecret({
      cipher: cfg.api_key_cipher,
      iv: cfg.api_key_iv,
      tag: cfg.api_key_tag,
    });
  } catch {
    return null;
  }
}
