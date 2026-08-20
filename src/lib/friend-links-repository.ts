import { getD1Database } from '@/lib/cloudflare/runtime';

export const FRIEND_LINK_STATUSES = ['PENDING', 'APPROVED', 'REJECTED'] as const;
export type FriendLinkStatus = (typeof FRIEND_LINK_STATUSES)[number];

export interface FriendLinkCategory {
  id: string;
  name: string;
  description: string | null;
  sort: number;
  createdAt: string;
  updatedAt: string;
}

export interface FriendLinkPublic {
  id: string;
  name: string;
  url: string;
  logoUrl: string | null;
  description: string | null;
  category: string;
}

export interface FriendLinkAdmin extends FriendLinkPublic {
  email: string | null;
  status: FriendLinkStatus;
  sort: number;
  remark: string | null;
  createdAt: string;
  updatedAt: string;
  reviewedAt: string | null;
}

interface FriendLinkRow {
  id: string;
  name: string;
  url: string;
  logo_url: string | null;
  description: string | null;
  category: string;
  email: string | null;
  status: string;
  sort_order: number;
  remark: string | null;
  created_at: string;
  updated_at: string;
  reviewed_at: string | null;
}

interface FriendLinkCategoryRow {
  id: string;
  name: string;
  description: string | null;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

const SELECT_COLUMNS = `
  id, name, url, logo_url, description, category, email, status,
  sort_order, remark, created_at, updated_at, reviewed_at
`;

function mapStatus(value: string): FriendLinkStatus {
  return (FRIEND_LINK_STATUSES as readonly string[]).includes(value)
    ? (value as FriendLinkStatus)
    : 'PENDING';
}

function mapAdmin(row: FriendLinkRow): FriendLinkAdmin {
  return {
    id: row.id,
    name: row.name,
    url: row.url,
    logoUrl: row.logo_url,
    description: row.description,
    category: row.category || '友情链接',
    email: row.email,
    status: mapStatus(row.status),
    sort: Number(row.sort_order || 0),
    remark: row.remark,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    reviewedAt: row.reviewed_at,
  };
}

function mapPublic(row: FriendLinkRow): FriendLinkPublic {
  return {
    id: row.id,
    name: row.name,
    url: row.url,
    logoUrl: row.logo_url,
    description: row.description,
    category: row.category || '友情链接',
  };
}

function mapCategory(row: FriendLinkCategoryRow): FriendLinkCategory {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    sort: Number(row.sort_order || 0),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

const DEFAULT_FRIEND_LINK_CATEGORY: FriendLinkCategory = {
  id: 'default-friend-links',
  name: '友情链接',
  description: '默认友情链接分类',
  sort: 0,
  createdAt: '',
  updatedAt: '',
};

export async function listFriendLinkCategories(): Promise<FriendLinkCategory[]> {
  try {
    const db = await getD1Database();
    const result = await db
      .prepare(
        `SELECT id, name, description, sort_order, created_at, updated_at
         FROM friend_link_categories
         ORDER BY sort_order DESC, name COLLATE NOCASE ASC`,
      )
      .all<FriendLinkCategoryRow>();
    const items = result.results.map(mapCategory);
    return items.length > 0 ? items : [DEFAULT_FRIEND_LINK_CATEGORY];
  } catch {
    // Keep the public apply form usable while a fresh database is applying migrations.
    return [DEFAULT_FRIEND_LINK_CATEGORY];
  }
}

export async function findFriendLinkCategory(value: string | null | undefined) {
  const normalized = value?.trim();
  if (!normalized) return DEFAULT_FRIEND_LINK_CATEGORY;
  try {
    const db = await getD1Database();
    const row = await db
      .prepare(
        `SELECT id, name, description, sort_order, created_at, updated_at
         FROM friend_link_categories
         WHERE id = ? OR name = ? COLLATE NOCASE
         LIMIT 1`,
      )
      .bind(normalized, normalized)
      .first<FriendLinkCategoryRow>();
    return row ? mapCategory(row) : null;
  } catch {
    return normalized === DEFAULT_FRIEND_LINK_CATEGORY.name ? DEFAULT_FRIEND_LINK_CATEGORY : null;
  }
}

export async function createFriendLinkCategory(input: {
  name: string;
  description?: string | null;
  sort?: number;
}) {
  const db = await getD1Database();
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  await db
    .prepare(
      `INSERT INTO friend_link_categories
       (id, name, description, sort_order, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
    )
    .bind(id, input.name.trim(), input.description ?? null, input.sort ?? 0, now, now)
    .run();
  return findFriendLinkCategory(id);
}

export async function updateFriendLinkCategory(
  id: string,
  input: { name?: string; description?: string | null; sort?: number },
) {
  const db = await getD1Database();
  const current = await db
    .prepare('SELECT id, name FROM friend_link_categories WHERE id = ? LIMIT 1')
    .bind(id)
    .first<{ id: string; name: string }>();
  if (!current) return null;
  const fields: string[] = [];
  const values: Array<string | number | null> = [];
  const assign = (field: string, value: string | number | null) => {
    fields.push(`${field} = ?`);
    values.push(value);
  };
  if (input.name !== undefined) assign('name', input.name.trim());
  if (input.description !== undefined) assign('description', input.description);
  if (input.sort !== undefined) assign('sort_order', input.sort);
  if (fields.length === 0) return findFriendLinkCategory(id);
  assign('updated_at', new Date().toISOString());
  values.push(id);
  await db
    .prepare(`UPDATE friend_link_categories SET ${fields.join(', ')} WHERE id = ?`)
    .bind(...values)
    .run();
  if (input.name !== undefined && input.name.trim() !== current.name) {
    await db
      .prepare('UPDATE friend_links SET category = ?, updated_at = ? WHERE category = ?')
      .bind(input.name.trim(), new Date().toISOString(), current.name)
      .run();
  }
  return findFriendLinkCategory(id);
}

export async function deleteFriendLinkCategory(id: string): Promise<boolean> {
  const db = await getD1Database();
  const current = await db
    .prepare('SELECT id, name FROM friend_link_categories WHERE id = ? LIMIT 1')
    .bind(id)
    .first<{ id: string; name: string }>();
  if (!current || current.id === DEFAULT_FRIEND_LINK_CATEGORY.id) return false;
  await db
    .prepare('UPDATE friend_links SET category = ?, updated_at = ? WHERE category = ?')
    .bind(DEFAULT_FRIEND_LINK_CATEGORY.name, new Date().toISOString(), current.name)
    .run();
  const result = await db.prepare('DELETE FROM friend_link_categories WHERE id = ?').bind(id).run();
  return Number(result.meta.changes ?? 0) > 0;
}

export async function listAdminFriendLinks(status?: FriendLinkStatus | null) {
  const db = await getD1Database();
  const query = status
    ? `SELECT ${SELECT_COLUMNS} FROM friend_links WHERE status = ?
       ORDER BY status ASC, sort_order DESC, created_at DESC`
    : `SELECT ${SELECT_COLUMNS} FROM friend_links
       ORDER BY status ASC, sort_order DESC, created_at DESC`;
  const result = status
    ? await db.prepare(query).bind(status).all<FriendLinkRow>()
    : await db.prepare(query).all<FriendLinkRow>();
  return result.results.map(mapAdmin);
}

export async function listApprovedFriendLinks(
  limit = 500,
  category?: string | null,
): Promise<FriendLinkPublic[]> {
  try {
    const db = await getD1Database();
    const normalizedCategory = category?.trim() || null;
    const result = await db
      .prepare(
        `SELECT ${SELECT_COLUMNS} FROM friend_links
         WHERE status = 'APPROVED'
           AND (? IS NULL OR category = ? COLLATE NOCASE)
         ORDER BY sort_order DESC, created_at DESC
         LIMIT ?`,
      )
      .bind(normalizedCategory, normalizedCategory, Math.min(500, Math.max(1, Math.floor(limit))))
      .all<FriendLinkRow>();
    return result.results.map(mapPublic);
  } catch {
    // Keep the public shell usable while a fresh database is applying migrations.
    return [];
  }
}

/** Compatibility alias matching the original site's public repository API. */
export const getApprovedFriendLinks = listApprovedFriendLinks;

export interface FriendLinkWrite {
  name: string;
  url: string;
  logoUrl?: string | null;
  description?: string | null;
  category?: string;
  email?: string | null;
  status?: FriendLinkStatus;
  sort?: number;
  remark?: string | null;
}

export async function createFriendLink(
  input: FriendLinkWrite,
  metadata?: {
    ip?: string | null;
    userAgent?: string | null;
  },
) {
  const db = await getD1Database();
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  const status = input.status ?? 'APPROVED';
  await db
    .prepare(
      `INSERT INTO friend_links (
         id, name, url, logo_url, description, category, email, status,
         sort_order, remark, ip, user_agent, reviewed_at, created_at, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(
      id,
      input.name,
      input.url,
      input.logoUrl ?? null,
      input.description ?? null,
      input.category || '友情链接',
      input.email ?? null,
      status,
      input.sort ?? 0,
      input.remark ?? null,
      metadata?.ip ?? null,
      metadata?.userAgent ?? null,
      status === 'APPROVED' ? now : null,
      now,
      now,
    )
    .run();
  return findAdminFriendLink(id);
}

export async function findAdminFriendLink(id: string): Promise<FriendLinkAdmin | null> {
  const db = await getD1Database();
  const row = await db
    .prepare(`SELECT ${SELECT_COLUMNS} FROM friend_links WHERE id = ? LIMIT 1`)
    .bind(id)
    .first<FriendLinkRow>();
  return row ? mapAdmin(row) : null;
}

export async function updateFriendLink(id: string, input: Partial<FriendLinkWrite>) {
  const fields: string[] = [];
  const values: Array<string | number | null> = [];
  const assign = (column: string, value: string | number | null) => {
    fields.push(`${column} = ?`);
    values.push(value);
  };

  if (input.name !== undefined) assign('name', input.name);
  if (input.url !== undefined) assign('url', input.url);
  if (input.logoUrl !== undefined) assign('logo_url', input.logoUrl);
  if (input.description !== undefined) assign('description', input.description);
  if (input.category !== undefined) assign('category', input.category || '友情链接');
  if (input.email !== undefined) assign('email', input.email);
  if (input.sort !== undefined) assign('sort_order', input.sort);
  if (input.remark !== undefined) assign('remark', input.remark);
  if (input.status !== undefined) {
    assign('status', input.status);
    assign('reviewed_at', input.status === 'APPROVED' ? new Date().toISOString() : null);
  }

  if (fields.length === 0) return findAdminFriendLink(id);
  assign('updated_at', new Date().toISOString());
  values.push(id);
  const db = await getD1Database();
  const result = await db
    .prepare(`UPDATE friend_links SET ${fields.join(', ')} WHERE id = ?`)
    .bind(...values)
    .run();
  if (Number(result.meta.changes ?? 0) === 0) return null;
  return findAdminFriendLink(id);
}

export async function deleteFriendLink(id: string): Promise<boolean> {
  const db = await getD1Database();
  const result = await db.prepare('DELETE FROM friend_links WHERE id = ?').bind(id).run();
  return Number(result.meta.changes ?? 0) > 0;
}

export async function deleteFriendLinks(ids: string[]): Promise<number> {
  if (ids.length === 0) return 0;
  const db = await getD1Database();
  const placeholders = ids.map(() => '?').join(', ');
  const result = await db
    .prepare(`DELETE FROM friend_links WHERE id IN (${placeholders})`)
    .bind(...ids)
    .run();
  return Number(result.meta.changes ?? 0);
}
