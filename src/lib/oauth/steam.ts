/**
 * Steam OpenID 2.0 快捷登录
 *
 * Steam 不支持 OAuth2，只暴露 OpenID 2.0。流程：
 *   1. start：把用户重定向到 https://steamcommunity.com/openid/login，带上 return_to 与 realm
 *   2. callback：Steam 回调时附带签名参数，需要原样回发给 Steam 做 check_authentication
 *   3. 验签通过后，从 openid.identity URL 中解析出 SteamID64
 *   4. 可选：用 SiteConfig / SteamConfig 里的 Web API Key 拉头像 + 昵称
 *
 * 参考：https://partner.steamgames.com/doc/features/auth#website
 */
const OPENID_URL = 'https://steamcommunity.com/openid/login';
const STEAMID_RE = /^https?:\/\/steamcommunity\.com\/openid\/id\/(\d+)\/?$/;

/** 构造 Steam OpenID 登录 URL；用户在 Steam 端确认后回跳到 returnTo */
export function buildSteamLoginUrl(opts: {
  returnTo: string; // 完整的回调 URL（绝对地址）
  realm: string; // 站点 origin（如 https://example.com）
}): string {
  const params = new URLSearchParams({
    'openid.ns': 'http://specs.openid.net/auth/2.0',
    'openid.mode': 'checkid_setup',
    'openid.return_to': opts.returnTo,
    'openid.realm': opts.realm,
    'openid.identity': 'http://specs.openid.net/auth/2.0/identifier_select',
    'openid.claimed_id': 'http://specs.openid.net/auth/2.0/identifier_select',
  });
  return `${OPENID_URL}?${params.toString()}`;
}

/**
 * 校验 Steam 回调上的 OpenID 参数：把所有 openid.* 原样回发给 Steam，
 * 把 openid.mode 改成 check_authentication，返回里 `is_valid:true` 表示签名 OK。
 *
 * 验签通过后从 `openid.claimed_id` (或 `openid.identity`) 中提取 SteamID64。
 */
export async function verifySteamOpenId(
  searchParams: URLSearchParams,
): Promise<{ ok: true; steamId: string } | { ok: false; reason: string }> {
  // 必须是 Steam 在 mode=id_res 下回来的；其它都拒绝
  if (searchParams.get('openid.mode') !== 'id_res') {
    return { ok: false, reason: 'mode 不是 id_res' };
  }
  const claimedId = searchParams.get('openid.claimed_id') || searchParams.get('openid.identity');
  if (!claimedId) return { ok: false, reason: '缺少 openid.claimed_id' };

  // 参数原样回发，仅替换 mode
  const verify = new URLSearchParams();
  for (const [k, v] of searchParams.entries()) verify.append(k, v);
  verify.set('openid.mode', 'check_authentication');

  const r = await fetch(OPENID_URL, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: verify.toString(),
  });
  if (!r.ok) return { ok: false, reason: `Steam 验签 HTTP ${r.status}` };
  const text = await r.text();
  // 返回是简单 KV 文本（每行 `key:value`）
  const isValid = /\bis_valid\s*:\s*true\b/i.test(text);
  if (!isValid) return { ok: false, reason: 'Steam 拒绝了签名' };

  const m = STEAMID_RE.exec(claimedId);
  if (!m) return { ok: false, reason: 'claimed_id 格式不对' };
  return { ok: true, steamId: m[1] };
}

export interface SteamProfile {
  steamId: string;
  personaName: string;
  avatarUrl: string;
  profileUrl: string;
  raw: Record<string, unknown>;
}

/** 用 Web API Key 拉用户档案；apiKey 缺失时返回最小档案 */
export async function fetchSteamProfile(
  steamId: string,
  apiKey: string | null,
): Promise<SteamProfile> {
  const fallback: SteamProfile = {
    steamId,
    personaName: `steam_${steamId.slice(-6)}`,
    avatarUrl: '',
    profileUrl: `https://steamcommunity.com/profiles/${steamId}`,
    raw: {},
  };
  if (!apiKey) return fallback;
  try {
    const url = `https://api.steampowered.com/ISteamUser/GetPlayerSummaries/v2/?key=${encodeURIComponent(apiKey)}&steamids=${steamId}`;
    const r = await fetch(url, { cache: 'no-store' });
    if (!r.ok) return fallback;
    const json = (await r.json().catch(() => null)) as {
      response?: { players?: Array<Record<string, unknown>> };
    } | null;
    const p = json?.response?.players?.[0];
    if (!p) return fallback;
    return {
      steamId,
      personaName: typeof p.personaname === 'string' ? p.personaname : fallback.personaName,
      avatarUrl: typeof p.avatarfull === 'string' ? p.avatarfull : '',
      profileUrl: typeof p.profileurl === 'string' ? p.profileurl : fallback.profileUrl,
      raw: p,
    };
  } catch {
    return fallback;
  }
}
