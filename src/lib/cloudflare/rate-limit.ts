import { getAppCache } from './runtime';

/**
 * A short fixed-window guard backed by Workers KV. It intentionally protects
 * abusive public endpoints without placing any user data in KV.
 */
export async function consumeRateLimit(
  namespace: string,
  subject: string,
  maxRequests: number,
  windowSeconds = 60,
): Promise<{ allowed: boolean; remaining: number }> {
  const bucket = Math.floor(Date.now() / (windowSeconds * 1000));
  const key = `rate:${namespace}:${bucket}:${subject}`;
  const kv = await getAppCache();
  const existing = Number(await kv.get(key, 'text')) || 0;
  if (existing >= maxRequests) return { allowed: false, remaining: 0 };

  // KV is eventually consistent, so this is deliberately a coarse guard. The
  // D1 lockout table remains authoritative for credential abuse.
  const next = existing + 1;
  await kv.put(key, String(next), { expirationTtl: Math.max(1, windowSeconds * 2) });
  return { allowed: true, remaining: Math.max(0, maxRequests - next) };
}
