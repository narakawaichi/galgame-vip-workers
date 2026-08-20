import { getD1Database, toBoolean } from '@/lib/cloudflare/runtime';

const DEFAULTS = {
  maxFailedAttempts: 5,
  lockoutDuration: 600,
  attemptWindow: 900,
  publicRatePerMin: 60,
  enableCaptcha: false,
  ipWhitelist: '',
  ipBlacklist: '',
};

export type SecurityPolicy = typeof DEFAULTS;

interface SecurityPolicyRow {
  max_failed_attempts: number;
  lockout_duration_seconds: number;
  attempt_window_seconds: number;
  public_rate_per_minute: number;
  enable_turnstile: number;
  ip_allowlist: string;
  ip_blocklist: string;
}

export async function getSecurityPolicy(): Promise<SecurityPolicy> {
  try {
    const db = await getD1Database();
    const row = await db
      .prepare(
        `SELECT max_failed_attempts, lockout_duration_seconds, attempt_window_seconds,
                public_rate_per_minute, enable_turnstile, ip_allowlist, ip_blocklist
         FROM security_policy WHERE id = 1`,
      )
      .first<SecurityPolicyRow>();
    if (!row) return DEFAULTS;
    return {
      maxFailedAttempts: row.max_failed_attempts,
      lockoutDuration: row.lockout_duration_seconds,
      attemptWindow: row.attempt_window_seconds,
      publicRatePerMin: row.public_rate_per_minute,
      enableCaptcha: toBoolean(row.enable_turnstile),
      ipWhitelist: row.ip_allowlist,
      ipBlacklist: row.ip_blocklist,
    };
  } catch {
    return DEFAULTS;
  }
}

export async function updateSecurityPolicy(patch: Partial<SecurityPolicy>) {
  const current = await getSecurityPolicy();
  const next = { ...current, ...patch };
  const db = await getD1Database();
  await db
    .prepare(
      `UPDATE security_policy
       SET max_failed_attempts = ?, lockout_duration_seconds = ?, attempt_window_seconds = ?,
           public_rate_per_minute = ?, enable_turnstile = ?, ip_allowlist = ?, ip_blocklist = ?,
           updated_at = ?
       WHERE id = 1`,
    )
    .bind(
      next.maxFailedAttempts,
      next.lockoutDuration,
      next.attemptWindow,
      next.publicRatePerMin,
      next.enableCaptcha ? 1 : 0,
      next.ipWhitelist,
      next.ipBlacklist,
      new Date().toISOString(),
    )
    .run();
}

export function parseIpList(value: string): string[] {
  return value
    .split(/[,\s]+/)
    .map((item) => item.trim())
    .filter(Boolean);
}

export function isBlacklisted(ip: string, policy: SecurityPolicy): boolean {
  return parseIpList(policy.ipBlacklist).includes(ip);
}

export function passesWhitelist(ip: string, policy: SecurityPolicy): boolean {
  const list = parseIpList(policy.ipWhitelist);
  return list.length === 0 || list.includes(ip);
}
