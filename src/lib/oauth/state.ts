/**
 * OAuth 跨请求 state cookie：
 *
 * 在 `start` 路由中签名一段「state token」存到 HTTP-only cookie，并把同一 state
 * 一起塞进 redirect URL 里。`callback` 路由收到时用 cookie 校验，避免 CSRF。
 *
 * 同时承载「登录后跳转目标」`redirect`，避免用户从内部页面发起登录后被甩回首页。
 */
import { cookies } from 'next/headers';
import { jwtVerify, SignJWT } from 'jose';

const COOKIE_NAME = 'shiori_oauth_state';
const ALG = 'HS256';
const ISSUER = 'shiori';
const AUDIENCE = 'shiori-oauth-state';
const TTL_SEC = 10 * 60; // 10 分钟，绰绰有余

let cachedKey: Uint8Array | null = null;

function getKey(): Uint8Array {
  if (cachedKey) return cachedKey;
  const secret = process.env.SHIORI_JWT_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error('SHIORI_JWT_SECRET 未配置或长度不足 32');
  }
  cachedKey = new TextEncoder().encode(secret);
  return cachedKey;
}

export interface OAuthStatePayload {
  /** provider 标识，避免 state cookie 被跨 provider 重放 */
  p: 'steam';
  /** 随机 nonce，用于校验 redirect 回来的 state 与 cookie 一致 */
  n: string;
  /** 登录成功后跳转的相对路径（不允许绝对 URL，避免 open redirect） */
  r: string;
  /** 是否为「绑定到当前登录账号」流程（保留给后续扩展，目前回调里也支持） */
  bind?: boolean;
}

/** 生成 state，并写入 HTTP-only cookie；返回 state 字符串放进 redirect URL */
export async function issueOAuthState(payload: Omit<OAuthStatePayload, 'n'>): Promise<string> {
  const nonce = cryptoRandom(32);
  const token = await new SignJWT({ ...payload, n: nonce })
    .setProtectedHeader({ alg: ALG })
    .setIssuer(ISSUER)
    .setAudience(AUDIENCE)
    .setIssuedAt()
    .setExpirationTime(`${TTL_SEC}s`)
    .sign(getKey());
  const cookieStore = await cookies();
  cookieStore.set({
    name: COOKIE_NAME,
    value: token,
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: TTL_SEC,
  });
  return token;
}

/** 校验 callback 收到的 state 与 cookie 一致 */
export async function consumeOAuthState(
  receivedState: string,
  expectedProvider: 'steam',
): Promise<OAuthStatePayload | null> {
  if (!receivedState) return null;
  const cookieStore = await cookies();
  const cookie = cookieStore.get(COOKIE_NAME)?.value;
  if (!cookie) return null;
  // 一次性使用：先清掉 cookie
  cookieStore.delete(COOKIE_NAME);
  if (cookie !== receivedState) return null;
  try {
    const { payload } = await jwtVerify(receivedState, getKey(), {
      issuer: ISSUER,
      audience: AUDIENCE,
    });
    const p = payload.p as string;
    if (p !== expectedProvider) return null;
    return {
      p: 'steam',
      n: payload.n as string,
      r: typeof payload.r === 'string' ? payload.r : '/',
      bind: payload.bind === true,
    };
  } catch {
    return null;
  }
}

/** 生成 url-safe 随机字符串 */
function cryptoRandom(bytes: number): string {
  const buf = new Uint8Array(bytes);
  crypto.getRandomValues(buf);
  let binary = '';
  for (const byte of buf) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

/** 安全归一化用户回跳目标：仅允许同源相对路径 */
export function safeRedirect(input: string | null | undefined): string {
  if (!input) return '/';
  if (!input.startsWith('/') || input.startsWith('//')) return '/';
  return input;
}
