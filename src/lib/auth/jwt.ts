import { jwtVerify, SignJWT } from 'jose';
import { isRole, type Role } from './types';

/**
 * Shiori JWT 载荷（统一用户与管理员，由 role 区分权限）
 */
export interface ShioriJwtPayload {
  sub: string; // userId
  username: string;
  role: Role;
  sid: string;
  iat?: number;
  exp?: number;
}

const ALG = 'HS256';
const ISSUER = 'shiori';
const AUDIENCE = 'shiori-session';
const TTL_SEC = 60 * 60 * 24 * 7; // 7d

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

/** 签发 JWT */
export async function signJwt(payload: Omit<ShioriJwtPayload, 'iat' | 'exp'>): Promise<string> {
  return new SignJWT({ username: payload.username, role: payload.role, sid: payload.sid })
    .setProtectedHeader({ alg: ALG })
    .setIssuer(ISSUER)
    .setAudience(AUDIENCE)
    .setIssuedAt()
    .setExpirationTime(`${TTL_SEC}s`)
    .setSubject(payload.sub)
    .sign(getKey());
}

/** 验证 JWT；失败返回 null */
export async function verifyJwt(token: string): Promise<ShioriJwtPayload | null> {
  try {
    const { payload } = await jwtVerify(token, getKey(), {
      issuer: ISSUER,
      audience: AUDIENCE,
    });
    if (typeof payload.sub !== 'string') return null;
    if (typeof payload.username !== 'string') return null;
    if (!isRole(payload.role)) return null;
    if (typeof payload.sid !== 'string' || !payload.sid) return null;
    return {
      sub: payload.sub,
      username: payload.username,
      role: payload.role,
      sid: payload.sid,
      iat: typeof payload.iat === 'number' ? payload.iat : undefined,
      exp: typeof payload.exp === 'number' ? payload.exp : undefined,
    };
  } catch {
    return null;
  }
}

export const SESSION_COOKIE_NAME = 'shiori_session';
export const SESSION_COOKIE_MAX_AGE = TTL_SEC;
