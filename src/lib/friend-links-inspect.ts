/**
 * Fetch a public site's title, description and icon for the friend-link form.
 * Only public HTTP(S) hostnames are accepted; private address literals are
 * rejected to avoid turning this helper into an SSRF proxy.
 */
export interface FriendLinkInspectResult {
  name: string;
  description: string | null;
  logoUrl: string | null;
}

const MAX_BYTES = 512 * 1024;
const TIMEOUT_MS = 5000;

export function validateFriendLinkUrl(raw: string): URL {
  let parsed: URL;
  try {
    parsed = new URL(raw.trim());
  } catch {
    throw new Error('无效的站点地址');
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('只支持 http / https 地址');
  }
  if (isBlockedHost(parsed.hostname)) throw new Error('不允许抓取该地址');
  return parsed;
}

export async function inspectFriendLink(raw: string): Promise<FriendLinkInspectResult> {
  const target = validateFriendLinkUrl(raw);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await fetch(target.toString(), {
      method: 'GET',
      redirect: 'follow',
      signal: controller.signal,
      headers: {
        'user-agent': 'Mozilla/5.0 (compatible; GalgameVIP-LinkBot/1.0)',
        accept: 'text/html,application/xhtml+xml',
        'accept-language': 'zh-CN,zh;q=0.9,en;q=0.6',
      },
    });
    if (!response.ok) throw new Error(`目标站点返回 ${response.status}`);
    const contentType = response.headers.get('content-type') ?? '';
    if (contentType && !/text\/html|application\/xhtml/i.test(contentType)) {
      throw new Error('目标站点不是 HTML 页面');
    }
    const html = await readSnippet(response, MAX_BYTES);
    return extractMeta(html, target);
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError')
      throw new Error('抓取超时，请稍后重试');
    throw error instanceof Error ? error : new Error('无法访问目标站点');
  } finally {
    clearTimeout(timer);
  }
}

async function readSnippet(response: Response, maxBytes: number): Promise<string> {
  if (!response.body) return '';
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (total < maxBytes) {
      const { value, done } = await reader.read();
      if (done) break;
      if (!value) continue;
      const remaining = maxBytes - total;
      const chunk = value.byteLength > remaining ? value.slice(0, remaining) : value;
      chunks.push(chunk);
      total += chunk.byteLength;
      if (total >= maxBytes) break;
    }
  } finally {
    await reader.cancel().catch(() => undefined);
  }
  const merged = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder().decode(merged);
}

function extractMeta(headHtml: string, base: URL): FriendLinkInspectResult {
  const head = headHtml.split(/<\/head>/i)[0] ?? headHtml;
  const name =
    matchMeta(head, 'og:title') ||
    matchMeta(head, 'twitter:title') ||
    matchTitle(head) ||
    base.hostname;
  const description =
    matchMeta(head, 'og:description') ||
    matchMeta(head, 'twitter:description') ||
    matchMeta(head, 'description') ||
    null;
  const icon =
    matchMeta(head, 'og:image') ||
    matchLink(head, /apple-touch-icon|(?:shortcut\s+)?icon/i) ||
    '/favicon.ico';
  let logoUrl: string | null = null;
  try {
    logoUrl = new URL(icon, base).toString();
  } catch {
    logoUrl = null;
  }
  return {
    name: decodeEntities(name).slice(0, 100),
    description: description ? decodeEntities(description).slice(0, 200) : null,
    logoUrl,
  };
}

function matchMeta(html: string, key: string): string | null {
  const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(
    `<meta[^>]+(?:property|name)=["']${escaped}["'][^>]+content=["']([^"']*)["']|<meta[^>]+content=["']([^"']*)["'][^>]+(?:property|name)=["']${escaped}["']`,
    'i',
  );
  const match = re.exec(html);
  return (match?.[1] ?? match?.[2] ?? '').trim() || null;
}

function matchLink(html: string, rel: RegExp): string | null {
  const re = new RegExp(
    `<link[^>]+rel=["'][^"']*${rel.source}[^"']*["'][^>]+href=["']([^"']+)["']|<link[^>]+href=["']([^"']+)["'][^>]+rel=["'][^"']*${rel.source}[^"']*["']`,
    'i',
  );
  const match = re.exec(html);
  return (match?.[1] ?? match?.[2] ?? '').trim() || null;
}

function matchTitle(html: string): string | null {
  return /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1]?.trim() || null;
}

function decodeEntities(value: string): string {
  return value
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#039;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_, digits: string) => String.fromCharCode(Number(digits)))
    .trim();
}

function isBlockedHost(hostname: string): boolean {
  const host = hostname.toLowerCase();
  if (!host || host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local'))
    return true;
  if (host.startsWith('[') || host.includes(':')) return true;
  const parts = host.split('.').map((part) => Number(part));
  if (
    parts.length === 4 &&
    parts.every((part) => Number.isInteger(part) && part >= 0 && part <= 255)
  ) {
    const [a, b] = parts;
    return (
      a === 10 ||
      a === 127 ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 100 && b >= 64 && b <= 127)
    );
  }
  return host === 'metadata.google.internal' || host === '169.254.169.254';
}
