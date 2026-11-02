import type { NextRequest } from 'next/server';

/**
 * 从请求头提取客户端 IP。
 *
 * 默认不信任 X-Forwarded-* 等客户端可伪造头；部署在可信反代后时，显式设置
 * TRUST_PROXY_HEADERS=true 才读取这些头用于登录锁定、验证码限流和审计。
 */
export function getClientIp(req: NextRequest | Request): string {
  const headers = (req as NextRequest).headers ?? new Headers();
  // Cloudflare owns this header at the Worker edge. It is the authoritative
  // client address for D1 login lockouts and Analytics Engine events.
  const cloudflareIp = headers.get('cf-connecting-ip')?.trim();
  if (cloudflareIp) return cloudflareIp;

  // 注意：Next.js typed env 会把该变量收窄成字面量类型，用 String() 避免无意义比较报错
  if (String(process.env.TRUST_PROXY_HEADERS) === 'true') {
    const xff = headers.get('x-forwarded-for');
    if (xff) {
      const first = xff.split(',')[0]?.trim();
      if (first) return first;
    }

    const real = headers.get('x-real-ip')?.trim();
    if (real) return real;
  }

  return 'unknown';
}

export function getUserAgent(req: NextRequest | Request): string | null {
  return (req as NextRequest).headers?.get('user-agent') ?? null;
}

/**
 * 解析当前请求的「站点公开 origin」，例如 `https://example.com`
 *
 * 优先级（从高到低）：
 *  1. `SITE_URL` 环境变量（用户显式指定，绝对信任——最适合 OAuth 这种需要稳定
 *     回调 URL 的场景；不信任反代头可能被上游 CDN / 宝塔模板篡改为错误 http/host）
 *  2. `X-Forwarded-Proto` + `X-Forwarded-Host` 头（标准反代头）
 *  3. `X-Forwarded-Proto` + `Host` 头
 *  4. `Host` 头 + 按 host 猜测协议（`:443` → https、公网域名默认 https）
 *  5. `NEXT_PUBLIC_SITE_URL` env（build-time 嵌入，最后兜底）
 *  6. `req.url` 的 origin（直连时）
 *
 * 设计要点：
 *  - `SITE_URL` 放最高优先级：用户在 .env 里明确写了，就视为他知道站点真实域名，
 *    比任何反代头都可靠。多数国内部署只有一个公开域名，这是最常见也最安全的场景。
 *  - 多域名反代场景：不要在 .env 里设 `SITE_URL`，改让反代头兜底即可。
 *  - 注意 `NEXT_PUBLIC_SITE_URL` 在编译期就被内联，runtime 改 .env 不会生效，
 *    所以它只能做兜底，不能放第 1。
 *  - Host 末尾的 `:80` / `:443` 会被剥掉并据此强制协议（端口=协议的隐式信号），
 *    避免某些 nginx 配置用 `$http_host` 把客户端原样 Host（含 :443）传过来后,
 *    生成出 `http://example.com:443/...` 这种被 Discord/Steam 拒绝的怪 URL。
 *
 * 为什么需要：
 *  - 反向代理后端 Next.js 看到的 `req.url` 通常是 `http://localhost:3001/...`，
 *    `new URL(req.url).origin` 拿到的就是 localhost，导致 OAuth 回调把第三方
 *    平台带回 localhost 而不是真实域名。
 *  - 该 helper 把这层差异抹平；所有需要构造对外可访问 URL 的地方都应使用它。
 */
export function getPublicOrigin(req: NextRequest | Request): string {
  // 1. SITE_URL 显式配置：最高优先级
  const siteUrlEnv = (process.env.SITE_URL || '').trim();
  if (siteUrlEnv) {
    // 去掉末尾斜杠、保留协议+域名（允许带端口）
    const normalized = siteUrlEnv.replace(/\/+$/, '');
    // 基本校验：必须含 `://`
    if (/^https?:\/\//i.test(normalized)) {
      return normalized;
    }
  }

  const headers = (req as NextRequest).headers ?? new Headers();

  const fwdProto = (headers.get('x-forwarded-proto') || '').split(',')[0]?.trim().toLowerCase();
  const fwdHost = (headers.get('x-forwarded-host') || '').split(',')[0]?.trim();
  const rawHost = (headers.get('host') || '').trim();

  // 2+3. 反代头组合
  if (fwdHost) {
    const { host, impliedProto } = stripDefaultPort(fwdHost);
    const proto = fwdProto || impliedProto || guessProtoFor(host);
    return `${proto}://${host}`;
  }
  if (fwdProto && rawHost) {
    const { host } = stripDefaultPort(rawHost);
    return `${fwdProto}://${host}`;
  }

  // 4. 直接 Host 头（前端没反代时也可用）
  if (rawHost) {
    const { host, impliedProto } = stripDefaultPort(rawHost);
    return `${impliedProto || guessProtoFor(host)}://${host}`;
  }

  // 5. NEXT_PUBLIC_SITE_URL 兜底（build-time 嵌入）
  const publicSite = (process.env.NEXT_PUBLIC_SITE_URL || '').trim();
  if (publicSite) return publicSite.replace(/\/+$/, '');

  // 6. 最后兜底
  try {
    return new URL((req as NextRequest).url ?? '').origin;
  } catch {
    return 'http://localhost:3000';
  }
}

/**
 * 把 host 里 `:443` / `:80` 默认端口剥掉，并按端口推断协议（端口本身是协议信号）。
 * 输入示例：
 *   `example.com`        → { host: 'example.com', impliedProto: null }
 *   `example.com:443`    → { host: 'example.com', impliedProto: 'https' }
 *   `example.com:80`     → { host: 'example.com', impliedProto: 'http' }
 *   `example.com:3000`   → { host: 'example.com:3000', impliedProto: null }
 */
function stripDefaultPort(host: string): {
  host: string;
  impliedProto: 'http' | 'https' | null;
} {
  if (host.endsWith(':443')) return { host: host.slice(0, -4), impliedProto: 'https' };
  if (host.endsWith(':80')) return { host: host.slice(0, -3), impliedProto: 'http' };
  return { host, impliedProto: null };
}

/**
 * 根据 host 猜测协议：
 *   - `localhost` / `127.x` / `::1` / `10.x` / `172.16-31.x` / `192.168.x` / `.local` → http
 *   - 其余（公网域名、正常 CDN 前置等） → https
 *
 * 不看 `NODE_ENV`，因为用户经常在 .env 里填 development 导致误判。
 * 非 localhost 的公网域名 2026 年基本 HTTPS，这个默认对生产足够可靠。
 */
function guessProtoFor(host: string): 'http' | 'https' {
  const h = host.toLowerCase().replace(/:\d+$/, ''); // 去掉可能残留的端口
  if (
    h === 'localhost' ||
    h === '::1' ||
    h === '[::1]' ||
    h.endsWith('.local') ||
    h.endsWith('.localhost') ||
    /^127\./.test(h) ||
    /^10\./.test(h) ||
    /^192\.168\./.test(h) ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(h)
  ) {
    return 'http';
  }
  return 'https';
}
