import { getD1Database, toBoolean } from '@/lib/cloudflare/runtime';
import { resolveImageMediaId } from '@/lib/media-repository';

export const USER_ROLES = ['USER', 'ADMIN', 'SUPER_ADMIN'] as const;
export const USER_STATUSES = ['ACTIVE', 'BANNED', 'PENDING'] as const;
export const OAUTH_PROVIDERS = ['STEAM'] as const;

export type UserRole = (typeof USER_ROLES)[number];
export type UserStatus = (typeof USER_STATUSES)[number];
export type OAuthProvider = (typeof OAUTH_PROVIDERS)[number];

function isRole(value: string): value is UserRole {
  return (USER_ROLES as readonly string[]).includes(value);
}

function isStatus(value: string): value is UserStatus {
  return (USER_STATUSES as readonly string[]).includes(value);
}

function mediaUrl(objectKey: string | null, publicUrl: string | null): string | null {
  if (publicUrl) return publicUrl;
  return objectKey ? `/media/${objectKey.split('/').map(encodeURIComponent).join('/')}` : null;
}

interface UserRow {
  id: string;
  numeric_id: number | null;
  username: string;
  display_name: string;
  email: string;
  email_verified_at: string | null;
  password_hash?: string | null;
  bio: string | null;
  role: string;
  status: string;
  allow_nsfw: number;
  must_change_password: number;
  last_login_at: string | null;
  last_login_ip: string | null;
  created_at: string;
  updated_at?: string;
  avatar_key: string | null;
  avatar_public_url: string | null;
  banner_key: string | null;
  banner_public_url: string | null;
}

export interface UserSummary {
  id: string;
  numericId: number;
  username: string;
  displayName: string;
  email: string;
  avatarUrl: string | null;
  bannerUrl: string | null;
  bio: string | null;
  role: UserRole;
  status: UserStatus;
  allowNsfw: boolean;
  mustChangePwd: boolean;
  emailVerified: string | null;
  lastLoginAt: string | null;
  lastLoginIp: string | null;
  createdAt: string;
}

function mapUser(row: UserRow): UserSummary {
  return {
    id: row.id,
    numericId: row.numeric_id ?? 0,
    username: row.username,
    displayName: row.display_name,
    email: row.email,
    avatarUrl: mediaUrl(row.avatar_key, row.avatar_public_url),
    bannerUrl: mediaUrl(row.banner_key, row.banner_public_url),
    bio: row.bio,
    role: isRole(row.role) ? row.role : 'USER',
    status: isStatus(row.status) ? row.status : 'PENDING',
    allowNsfw: toBoolean(row.allow_nsfw),
    mustChangePwd: toBoolean(row.must_change_password),
    emailVerified: row.email_verified_at,
    lastLoginAt: row.last_login_at,
    lastLoginIp: row.last_login_ip,
    createdAt: row.created_at,
  };
}

const USER_COLUMNS = `
  user.id, user.numeric_id, user.username, user.display_name, user.email,
  user.email_verified_at, user.password_hash, user.bio, user.role, user.status,
  user.allow_nsfw, user.must_change_password, user.last_login_at, user.last_login_ip,
  user.created_at, user.updated_at,
  avatar.object_key AS avatar_key, avatar.public_url AS avatar_public_url,
  banner.object_key AS banner_key, banner.public_url AS banner_public_url
`;

const USER_JOINS = `
  FROM users AS user
  LEFT JOIN media_assets AS avatar ON avatar.id = user.avatar_media_id AND avatar.deleted_at IS NULL
  LEFT JOIN media_assets AS banner ON banner.id = user.banner_media_id AND banner.deleted_at IS NULL
`;

export async function getUserById(id: string): Promise<UserSummary | null> {
  const db = await getD1Database();
  const row = await db
    .prepare(`SELECT ${USER_COLUMNS} ${USER_JOINS} WHERE user.id = ? LIMIT 1`)
    .bind(id)
    .first<UserRow>();
  return row ? mapUser(row) : null;
}

export async function getUserProfile(id: string): Promise<
  | (UserSummary & {
      counts: { comments: number; posts: number };
    })
  | null
> {
  const db = await getD1Database();
  const row = await db
    .prepare(
      `SELECT ${USER_COLUMNS},
              (SELECT COUNT(*) FROM comments WHERE author_id = user.id) AS comments_count,
              (SELECT COUNT(*) FROM posts WHERE author_id = user.id AND deleted_at IS NULL) AS posts_count
       ${USER_JOINS} WHERE user.id = ? LIMIT 1`,
    )
    .bind(id)
    .first<
      UserRow & {
        comments_count: number;
        posts_count: number;
      }
    >();
  if (!row) return null;
  return {
    ...mapUser(row),
    counts: {
      comments: row.comments_count ?? 0,
      posts: row.posts_count ?? 0,
    },
  };
}

export async function listAdminUsers(input: {
  role?: string | null;
  status?: string | null;
  query?: string | null;
  page: number;
  pageSize: number;
}): Promise<{ items: UserSummary[]; total: number; page: number; pageSize: number }> {
  const filters: string[] = [];
  const values: Array<string | number> = [];
  if (input.role && isRole(input.role)) {
    filters.push('user.role = ?');
    values.push(input.role);
  }
  if (input.status && isStatus(input.status)) {
    filters.push('user.status = ?');
    values.push(input.status);
  }
  if (input.query) {
    const query = `%${input.query.replace(/[\\%_]/g, '\\$&')}%`;
    filters.push(
      "(user.username LIKE ? ESCAPE '\\' OR user.email LIKE ? ESCAPE '\\' OR user.display_name LIKE ? ESCAPE '\\')",
    );
    values.push(query, query, query);
  }
  const where = filters.length ? `WHERE ${filters.join(' AND ')}` : '';
  const page = Math.max(1, input.page);
  const pageSize = Math.min(100, Math.max(1, input.pageSize));
  const db = await getD1Database();
  const [list, count] = await db.batch([
    db
      .prepare(
        `SELECT ${USER_COLUMNS} ${USER_JOINS} ${where} ORDER BY user.created_at DESC LIMIT ? OFFSET ?`,
      )
      .bind(...values, pageSize, (page - 1) * pageSize),
    db.prepare(`SELECT COUNT(*) AS count FROM users AS user ${where}`).bind(...values),
  ]);
  return {
    items: (list.results as unknown as UserRow[]).map(mapUser),
    total: (count.results[0] as { count?: number } | undefined)?.count ?? 0,
    page,
    pageSize,
  };
}

export async function createAdminUser(input: {
  username: string;
  displayName: string;
  email: string;
  passwordHash: string;
  role: UserRole;
}): Promise<UserSummary> {
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  const db = await getD1Database();
  await db
    .prepare(
      `INSERT INTO users (
         id, username, display_name, email, email_verified_at, password_hash,
         role, status, must_change_password, created_at, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, 'ACTIVE', 1, ?, ?)`,
    )
    .bind(
      id,
      input.username,
      input.displayName,
      input.email,
      now,
      input.passwordHash,
      input.role,
      now,
      now,
    )
    .run();
  const user = await getUserById(id);
  if (!user) throw Object.assign(new Error('用户创建失败'), { code: 'INTERNAL' });
  return user;
}

export async function updateAdminUser(
  userId: string,
  patch: {
    displayName?: string;
    email?: string;
    role?: UserRole;
    status?: UserStatus;
    passwordHash?: string;
    mustChangePwd?: boolean;
    avatarUrl?: string | null;
    bannerUrl?: string | null;
    bio?: string | null;
    allowNsfw?: boolean;
  },
): Promise<UserSummary | null> {
  const fields: string[] = [];
  const values: Array<string | number | null> = [];
  const assign = (column: string, value: string | number | null) => {
    fields.push(`${column} = ?`);
    values.push(value);
  };
  if (patch.displayName !== undefined) assign('display_name', patch.displayName);
  if (patch.email !== undefined) assign('email', patch.email);
  if (patch.role !== undefined) assign('role', patch.role);
  if (patch.status !== undefined) assign('status', patch.status);
  if (patch.passwordHash !== undefined) assign('password_hash', patch.passwordHash);
  if (patch.mustChangePwd !== undefined)
    assign('must_change_password', patch.mustChangePwd ? 1 : 0);
  if (patch.bio !== undefined) assign('bio', patch.bio);
  if (patch.allowNsfw !== undefined) assign('allow_nsfw', patch.allowNsfw ? 1 : 0);
  if (patch.avatarUrl !== undefined) {
    const mediaId = await resolveImageMediaId(patch.avatarUrl, userId);
    assign('avatar_media_id', mediaId);
  }
  if (patch.bannerUrl !== undefined) {
    const mediaId = await resolveImageMediaId(patch.bannerUrl, userId);
    assign('banner_media_id', mediaId);
  }
  if (!fields.length) return getUserById(userId);
  assign('updated_at', new Date().toISOString());
  const db = await getD1Database();
  const result = await db
    .prepare(`UPDATE users SET ${fields.join(', ')} WHERE id = ?`)
    .bind(...values, userId)
    .run();
  return result.meta.changes === 1 ? getUserById(userId) : null;
}

export async function countSuperAdmins(): Promise<number> {
  const db = await getD1Database();
  const row = await db
    .prepare("SELECT COUNT(*) AS count FROM users WHERE role = 'SUPER_ADMIN'")
    .first<{ count: number }>();
  return row?.count ?? 0;
}

export async function findUsersByIds(
  ids: string[],
): Promise<Array<{ id: string; role: UserRole }>> {
  const unique = [...new Set(ids.filter(Boolean))];
  if (!unique.length) return [];
  const db = await getD1Database();
  const result = await db
    .prepare(`SELECT id, role FROM users WHERE id IN (${unique.map(() => '?').join(', ')})`)
    .bind(...unique)
    .all<{ id: string; role: string }>();
  return result.results.map((row) => ({ id: row.id, role: isRole(row.role) ? row.role : 'USER' }));
}

export async function deleteUsers(ids: string[]): Promise<number> {
  const unique = [...new Set(ids.filter(Boolean))];
  if (!unique.length) return 0;
  const db = await getD1Database();
  const result = await db
    .prepare(`DELETE FROM users WHERE id IN (${unique.map(() => '?').join(', ')})`)
    .bind(...unique)
    .run();
  return result.meta.changes;
}

export async function deleteUser(id: string): Promise<boolean> {
  const db = await getD1Database();
  const result = await db.prepare('DELETE FROM users WHERE id = ?').bind(id).run();
  return result.meta.changes === 1;
}

export async function listOAuthAccounts(userId: string) {
  const db = await getD1Database();
  const result = await db
    .prepare(
      `SELECT id, provider, provider_account_id, display_name, avatar_url, created_at
       FROM oauth_accounts WHERE user_id = ? ORDER BY created_at ASC`,
    )
    .bind(userId)
    .all<{
      id: string;
      provider: string;
      provider_account_id: string;
      display_name: string | null;
      avatar_url: string | null;
      created_at: string;
    }>();
  return result.results
    .filter((row) => row.provider === 'STEAM')
    .map((row) => ({
      id: row.id,
      provider: row.provider as OAuthProvider,
      providerId: row.provider_account_id,
      displayName: row.display_name,
      avatarUrl: row.avatar_url,
      createdAt: row.created_at,
    }));
}

export async function unlinkOAuthAccount(
  userId: string,
  provider: OAuthProvider,
): Promise<{
  exists: boolean;
  canUnlink: boolean;
}> {
  const db = await getD1Database();
  const [user, count] = await db.batch([
    db.prepare('SELECT password_hash FROM users WHERE id = ?').bind(userId),
    db.prepare('SELECT COUNT(*) AS count FROM oauth_accounts WHERE user_id = ?').bind(userId),
  ]);
  const userRow = user.results[0] as { password_hash?: string | null } | undefined;
  if (!userRow) return { exists: false, canUnlink: false };
  const target = await db
    .prepare('SELECT id FROM oauth_accounts WHERE user_id = ? AND provider = ? LIMIT 1')
    .bind(userId, provider)
    .first<{ id: string }>();
  if (!target) return { exists: false, canUnlink: false };
  const remaining = Math.max(
    0,
    ((count.results[0] as { count?: number } | undefined)?.count ?? 0) - 1,
  );
  if (!userRow.password_hash && remaining === 0) return { exists: true, canUnlink: false };
  await db
    .prepare('DELETE FROM oauth_accounts WHERE id = ? AND user_id = ?')
    .bind(target.id, userId)
    .run();
  return { exists: true, canUnlink: true };
}

export interface OAuthIdentity {
  provider: OAuthProvider;
  providerId: string;
  displayName: string;
  avatarUrl: string | null;
  rawProfile: Record<string, unknown>;
}

export interface ResolvedOAuthUser {
  userId: string;
  username: string;
  role: UserRole;
  isNewUser: boolean;
}

export async function resolveOAuthLogin(
  identity: OAuthIdentity,
  bindToUserId: string | null,
): Promise<ResolvedOAuthUser> {
  const db = await getD1Database();
  const linked = await db
    .prepare(
      `SELECT account.id AS account_id, user.id AS user_id, user.username, user.role, user.status
       FROM oauth_accounts AS account JOIN users AS user ON user.id = account.user_id
       WHERE account.provider = ? AND account.provider_account_id = ? LIMIT 1`,
    )
    .bind(identity.provider, identity.providerId)
    .first<{
      account_id: string;
      user_id: string;
      username: string;
      role: string;
      status: string;
    }>();
  if (linked) {
    if (linked.status !== 'ACTIVE') throw new Error('账号已被封禁或未激活');
    await db
      .prepare(
        `UPDATE oauth_accounts
         SET display_name = ?, avatar_url = COALESCE(?, avatar_url), profile_json = ?, updated_at = ?
         WHERE id = ?`,
      )
      .bind(
        identity.displayName.slice(0, 100),
        identity.avatarUrl,
        JSON.stringify(identity.rawProfile),
        new Date().toISOString(),
        linked.account_id,
      )
      .run();
    return {
      userId: linked.user_id,
      username: linked.username,
      role: isRole(linked.role) ? linked.role : 'USER',
      isNewUser: false,
    };
  }

  if (bindToUserId) {
    const me = await db
      .prepare('SELECT id, username, role, status FROM users WHERE id = ? LIMIT 1')
      .bind(bindToUserId)
      .first<{ id: string; username: string; role: string; status: string }>();
    if (!me) throw new Error('当前会话用户不存在');
    if (me.status !== 'ACTIVE') throw new Error('账号已被封禁或未激活');
    await db
      .prepare(
        `INSERT INTO oauth_accounts (
           id, user_id, provider, provider_account_id, display_name, avatar_url, profile_json, created_at, updated_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        crypto.randomUUID(),
        me.id,
        identity.provider,
        identity.providerId,
        identity.displayName.slice(0, 100),
        identity.avatarUrl,
        JSON.stringify(identity.rawProfile),
        new Date().toISOString(),
        new Date().toISOString(),
      )
      .run();
    return {
      userId: me.id,
      username: me.username,
      role: isRole(me.role) ? me.role : 'USER',
      isNewUser: false,
    };
  }

  const username = await pickFreeOAuthUsername(identity);
  const email = await pickOAuthPlaceholderEmail(identity);
  const userId = crypto.randomUUID();
  const accountId = crypto.randomUUID();
  const now = new Date().toISOString();
  await db.batch([
    db
      .prepare(
        `INSERT INTO users (
           id, username, display_name, email, password_hash, role, status, created_at, updated_at
         ) VALUES (?, ?, ?, ?, NULL, 'USER', 'ACTIVE', ?, ?)`,
      )
      .bind(userId, username, identity.displayName.slice(0, 100) || username, email, now, now),
    db
      .prepare(
        `INSERT INTO oauth_accounts (
           id, user_id, provider, provider_account_id, display_name, avatar_url, profile_json, created_at, updated_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        accountId,
        userId,
        identity.provider,
        identity.providerId,
        identity.displayName.slice(0, 100),
        identity.avatarUrl,
        JSON.stringify(identity.rawProfile),
        now,
        now,
      ),
  ]);
  return { userId, username, role: 'USER', isNewUser: true };
}

export async function recordOAuthLogin(userId: string, ip: string | null): Promise<void> {
  const db = await getD1Database();
  await db
    .prepare('UPDATE users SET last_login_at = ?, last_login_ip = ?, updated_at = ? WHERE id = ?')
    .bind(new Date().toISOString(), ip, new Date().toISOString(), userId)
    .run();
}

function slugify(value: string): string {
  return value
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_|_$/g, '')
    .slice(0, 24);
}

async function pickFreeOAuthUsername(identity: OAuthIdentity): Promise<string> {
  const db = await getD1Database();
  const prefix = identity.provider.toLowerCase();
  const base = slugify(identity.displayName) || `${prefix}_user`;
  const candidates = [
    base,
    `${base}_${identity.providerId.slice(-4)}`,
    `${prefix}_${identity.providerId.slice(-8)}`,
    `${prefix}_${identity.providerId}`,
  ].map((value) => value.slice(0, 32));
  for (const candidate of candidates) {
    if (!candidate) continue;
    const existing = await db
      .prepare('SELECT id FROM users WHERE username = ? COLLATE NOCASE LIMIT 1')
      .bind(candidate)
      .first<{ id: string }>();
    if (!existing) return candidate.length >= 3 ? candidate : `${prefix}_${candidate}`;
  }
  for (let attempt = 0; attempt < 10; attempt += 1) {
    const candidate = `${prefix}_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
    const existing = await db
      .prepare('SELECT id FROM users WHERE username = ? COLLATE NOCASE LIMIT 1')
      .bind(candidate)
      .first<{ id: string }>();
    if (!existing) return candidate;
  }
  throw new Error('无法生成唯一用户名');
}

async function pickOAuthPlaceholderEmail(identity: OAuthIdentity): Promise<string> {
  const db = await getD1Database();
  const provider = identity.provider.toLowerCase();
  const base = `${identity.providerId}@oauth.${provider}.local`;
  const existing = await db
    .prepare('SELECT id FROM users WHERE email = ? COLLATE NOCASE LIMIT 1')
    .bind(base)
    .first<{ id: string }>();
  if (!existing) return base;
  return `${identity.providerId}.${crypto.randomUUID().slice(0, 8)}@oauth.${provider}.local`;
}
