import { getD1Database } from '@/lib/cloudflare/runtime';
import { getSecurityPolicy } from './security-policy';

interface LockRow {
  expires_at: string;
}

export async function getRemainingLockSeconds(ip: string, now = new Date()): Promise<number> {
  const db = await getD1Database();
  const row = await db
    .prepare('SELECT expires_at FROM ip_lockouts WHERE ip = ? LIMIT 1')
    .bind(ip)
    .first<LockRow>();
  if (!row) return 0;

  const expiresAt = new Date(row.expires_at).getTime();
  const remaining = Math.ceil((expiresAt - now.getTime()) / 1000);
  if (remaining > 0) return remaining;

  await db.prepare('DELETE FROM ip_lockouts WHERE ip = ?').bind(ip).run();
  return 0;
}

export async function recordLoginAttempt(opts: {
  ip: string;
  username?: string;
  success: boolean;
  ua?: string;
}): Promise<{ locked: boolean; lockSeconds: number; remainingAttempts: number }> {
  const { ip, username, success, ua } = opts;
  const policy = await getSecurityPolicy();
  const now = new Date();
  const db = await getD1Database();

  await db
    .prepare(
      `INSERT INTO login_attempts (id, ip, username_or_email, success, user_agent, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
    )
    .bind(crypto.randomUUID(), ip, username ?? null, success ? 1 : 0, ua ?? null, now.toISOString())
    .run();

  if (success) {
    return { locked: false, lockSeconds: 0, remainingAttempts: policy.maxFailedAttempts };
  }

  const since = new Date(now.getTime() - policy.attemptWindow * 1000).toISOString();
  const row = await db
    .prepare(
      `SELECT COUNT(*) AS count
       FROM login_attempts
       WHERE ip = ? AND success = 0 AND julianday(created_at) >= julianday(?)`,
    )
    .bind(ip, since)
    .first<{ count: number }>();
  const failures = row?.count ?? 0;

  if (failures >= policy.maxFailedAttempts) {
    const expiresAt = new Date(now.getTime() + policy.lockoutDuration * 1000).toISOString();
    await db
      .prepare(
        `INSERT INTO ip_lockouts (ip, locked_at, expires_at, reason)
         VALUES (?, ?, ?, ?)
         ON CONFLICT(ip) DO UPDATE SET
           locked_at = excluded.locked_at,
           expires_at = excluded.expires_at,
           reason = excluded.reason`,
      )
      .bind(ip, now.toISOString(), expiresAt, '登录失败次数超限')
      .run();
    return { locked: true, lockSeconds: policy.lockoutDuration, remainingAttempts: 0 };
  }

  return {
    locked: false,
    lockSeconds: 0,
    remainingAttempts: Math.max(0, policy.maxFailedAttempts - failures),
  };
}

export async function unlockIp(ip: string) {
  const policy = await getSecurityPolicy();
  const since = new Date(Date.now() - policy.attemptWindow * 1000).toISOString();
  const db = await getD1Database();
  await db.batch([
    db.prepare('DELETE FROM ip_lockouts WHERE ip = ?').bind(ip),
    db
      .prepare(
        `DELETE FROM login_attempts
         WHERE ip = ? AND success = 0 AND julianday(created_at) >= julianday(?)`,
      )
      .bind(ip, since),
  ]);
}

export async function listLockedIps() {
  const db = await getD1Database();
  const result = await db
    .prepare(
      `SELECT ip, locked_at AS lockedAt, expires_at AS expiresAt, reason
       FROM ip_lockouts
       WHERE julianday(expires_at) > julianday('now')
       ORDER BY julianday(locked_at) DESC`,
    )
    .all<{ ip: string; lockedAt: string; expiresAt: string; reason: string | null }>();
  return result.results;
}
