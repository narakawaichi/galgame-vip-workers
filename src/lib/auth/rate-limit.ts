import { LRUCache } from 'lru-cache';

/**
 * 通用滑动窗口限流器（内存实现）
 *   key  → 时间戳数组（毫秒）
 *
 * 用途：
 *   - 公开 API 按 IP 限流
 *   - 登录失败计数（独立 cache）
 */
export class RateLimiter {
  private cache: LRUCache<string, number[]>;

  constructor(
    private windowMs: number,
    private max: number,
    cacheMax = 5000,
  ) {
    this.cache = new LRUCache<string, number[]>({
      max: cacheMax,
      ttl: windowMs * 2,
    });
  }

  /**
   * 检查 + 记录一次请求。返回 { allowed, remaining, resetAt }
   */
  hit(key: string, now = Date.now()): { allowed: boolean; remaining: number; resetAt: number } {
    const arr = this.cache.get(key) ?? [];
    const cutoff = now - this.windowMs;
    const recent = arr.filter((t) => t > cutoff);

    if (recent.length >= this.max) {
      const oldest = recent[0]!;
      return {
        allowed: false,
        remaining: 0,
        resetAt: oldest + this.windowMs,
      };
    }

    recent.push(now);
    this.cache.set(key, recent);
    return {
      allowed: true,
      remaining: this.max - recent.length,
      resetAt: now + this.windowMs,
    };
  }

  /**
   * 不消费配额，仅查询当前剩余次数
   */
  peek(key: string, now = Date.now()): number {
    const arr = this.cache.get(key) ?? [];
    const cutoff = now - this.windowMs;
    const recent = arr.filter((t) => t > cutoff);
    return Math.max(0, this.max - recent.length);
  }

  reset(key: string) {
    this.cache.delete(key);
  }
}

// ────────────────────────────────────────────────────────────────────────────
// 单例：用于公开 API 的 IP 限流
// ────────────────────────────────────────────────────────────────────────────

const PUBLIC_WINDOW_MS = 60_000;
const DEFAULT_PUBLIC_MAX = Number(process.env.ROAR_RATE_LIMIT_PUBLIC_PER_MIN ?? 60);

export const publicLimiter = new RateLimiter(PUBLIC_WINDOW_MS, DEFAULT_PUBLIC_MAX);
