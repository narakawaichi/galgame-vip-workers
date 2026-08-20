import { getD1Database, toBoolean } from '@/lib/cloudflare/runtime';
import { resolveImageMediaId } from '@/lib/media-repository';

export const PAGE_STATUSES = ['DRAFT', 'PUBLISHED', 'PRIVATE', 'TRASH'] as const;
export type PageStatus = (typeof PAGE_STATUSES)[number];

export const MENU_LOCATIONS = ['PRIMARY', 'FOOTER', 'MOBILE', 'EXTRA'] as const;
export type MenuLocation = (typeof MENU_LOCATIONS)[number];

export function isMenuLocation(value: string): value is MenuLocation {
  return (MENU_LOCATIONS as readonly string[]).includes(value);
}

export interface PageWriteInput {
  status?: PageStatus;
  title?: string;
  slug?: string;
  excerpt?: string | null;
  contentHtml?: string;
  coverUrl?: string | null;
  seoTitle?: string | null;
  seoDesc?: string | null;
  seoKeywords?: string | null;
  publishedAt?: string | null;
}

export interface AdminPageListItem {
  id: string;
  numericId: number | null;
  title: string;
  slug: string;
  status: PageStatus;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
  author: { displayName: string };
}

export interface AdminPageDetail {
  id: string;
  numericId: number | null;
  title: string;
  slug: string;
  excerpt: string | null;
  contentHtml: string;
  coverUrl: string | null;
  status: PageStatus;
  seoTitle: string | null;
  seoDesc: string | null;
  seoKeywords: string | null;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
  author: { id: string; displayName: string };
}

export interface PublicPageDetail {
  id: string;
  title: string;
  slug: string;
  excerpt: string | null;
  contentHtml: string;
  coverUrl: string | null;
  seoTitle: string | null;
  seoDesc: string | null;
  seoKeywords: string | null;
  status: 'PUBLISHED';
  publishedAt: string | null;
  author: { username: string; displayName: string; avatarUrl: string | null };
}

interface PageRow {
  id: string;
  numeric_id: number | null;
  title: string;
  slug: string;
  excerpt: string | null;
  content_html: string;
  status: string;
  seo_title: string | null;
  seo_description: string | null;
  seo_keywords: string | null;
  published_at: string | null;
  created_at: string;
  updated_at: string;
  author_id: string;
  author_username: string;
  author_display_name: string;
  author_avatar_key: string | null;
  author_avatar_public_url: string | null;
  cover_key: string | null;
  cover_public_url: string | null;
}

interface PageListRow {
  id: string;
  numeric_id: number | null;
  title: string;
  slug: string;
  status: string;
  published_at: string | null;
  created_at: string;
  updated_at: string;
  author_display_name: string;
}

function isPageStatus(value: string): value is PageStatus {
  return (PAGE_STATUSES as readonly string[]).includes(value);
}

function encodeObjectKey(key: string): string {
  return key.split('/').map(encodeURIComponent).join('/');
}

function mediaUrl(objectKey: string | null, publicUrl: string | null): string | null {
  if (publicUrl) return publicUrl;
  return objectKey ? `/media/${encodeObjectKey(objectKey)}` : null;
}

function mapAdminPage(row: PageRow): AdminPageDetail {
  return {
    id: row.id,
    numericId: row.numeric_id,
    title: row.title,
    slug: row.slug,
    excerpt: row.excerpt,
    contentHtml: row.content_html,
    coverUrl: mediaUrl(row.cover_key, row.cover_public_url),
    status: isPageStatus(row.status) ? row.status : 'DRAFT',
    seoTitle: row.seo_title,
    seoDesc: row.seo_description,
    seoKeywords: row.seo_keywords,
    publishedAt: row.published_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    author: { id: row.author_id, displayName: row.author_display_name },
  };
}

const PAGE_DETAIL_SELECT = `
  SELECT page.id, page.numeric_id, page.title, page.slug, page.excerpt,
         page.content_html, page.status, page.seo_title, page.seo_description,
         page.seo_keywords,
         page.published_at, page.created_at, page.updated_at,
         author.id AS author_id, author.username AS author_username,
         author.display_name AS author_display_name,
         avatar.object_key AS author_avatar_key,
         avatar.public_url AS author_avatar_public_url,
         cover.object_key AS cover_key, cover.public_url AS cover_public_url
  FROM pages AS page
  JOIN users AS author ON author.id = page.author_id
  LEFT JOIN media_assets AS cover ON cover.id = page.cover_media_id AND cover.deleted_at IS NULL
  LEFT JOIN media_assets AS avatar ON avatar.id = author.avatar_media_id AND avatar.deleted_at IS NULL
`;

function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, '\\$&');
}

function htmlToPlainText(html: string): string {
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&(amp|quot|#39);/gi, (_match, entity: string) =>
      entity.toLowerCase() === 'amp' ? '&' : entity.toLowerCase() === 'quot' ? '"' : "'",
    )
    .replace(/\s+/g, ' ')
    .trim();
}

function toIsoDate(value: string | null | undefined): string | null {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime()))
    throw Object.assign(new Error('发布时间格式无效'), { code: 'VALIDATION' });
  return date.toISOString();
}

function pagePublicationDate(
  status: PageStatus,
  inputPublishedAt: string | null | undefined,
  previousPublishedAt?: string | null,
): string | null {
  const requested = inputPublishedAt === undefined ? undefined : toIsoDate(inputPublishedAt);

  if (status === 'PUBLISHED') {
    return requested !== undefined
      ? requested || new Date().toISOString()
      : previousPublishedAt || new Date().toISOString();
  }

  if (requested !== undefined) {
    return requested;
  }

  return previousPublishedAt || null;
}

async function resolveCoverMediaId(
  value: string | null | undefined,
  uploaderId?: string | null,
): Promise<string | null> {
  return resolveImageMediaId(value, uploaderId);
}

export async function listAdminPages(input: {
  status?: string | null;
  query?: string | null;
  page: number;
  pageSize: number;
}) {
  const filters = ['page.deleted_at IS NULL'];
  const params: Array<string | number> = [];
  if (input.status && isPageStatus(input.status)) {
    filters.push('page.status = ?');
    params.push(input.status);
  }
  if (input.query) {
    const pattern = `%${escapeLike(input.query)}%`;
    filters.push("(page.title LIKE ? ESCAPE '\\' OR page.slug LIKE ? ESCAPE '\\')");
    params.push(pattern, pattern);
  }

  const page = Math.max(1, input.page);
  const pageSize = Math.min(100, Math.max(1, input.pageSize));
  const where = filters.join(' AND ');
  const db = await getD1Database();
  const [itemsResult, totalResult] = await db.batch([
    db
      .prepare(
        `SELECT page.id, page.numeric_id, page.title, page.slug, page.status,
                page.published_at, page.created_at, page.updated_at,
                author.display_name AS author_display_name
         FROM pages AS page
         JOIN users AS author ON author.id = page.author_id
         WHERE ${where}
         ORDER BY COALESCE(page.published_at, page.created_at) DESC, page.id DESC
         LIMIT ? OFFSET ?`,
      )
      .bind(...params, pageSize, (page - 1) * pageSize),
    db.prepare(`SELECT COUNT(*) AS count FROM pages AS page WHERE ${where}`).bind(...params),
  ]);

  const rows = itemsResult.results as unknown as PageListRow[];
  const countRow = totalResult.results[0] as { count?: number } | undefined;
  return {
    items: rows.map<AdminPageListItem>((row) => ({
      id: row.id,
      numericId: row.numeric_id,
      title: row.title,
      slug: row.slug,
      status: isPageStatus(row.status) ? row.status : 'DRAFT',
      publishedAt: row.published_at,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      author: { displayName: row.author_display_name },
    })),
    total: countRow?.count ?? 0,
    page,
    pageSize,
  };
}

export async function findAdminPage(id: string): Promise<AdminPageDetail | null> {
  const db = await getD1Database();
  const row = await db
    .prepare(`${PAGE_DETAIL_SELECT} WHERE page.id = ? AND page.deleted_at IS NULL LIMIT 1`)
    .bind(id)
    .first<PageRow>();
  return row ? mapAdminPage(row) : null;
}

export async function findPageBySlug(
  slug: string,
): Promise<Pick<AdminPageDetail, 'id' | 'slug' | 'status'> | null> {
  const db = await getD1Database();
  const row = await db
    .prepare(`SELECT id, slug, status FROM pages WHERE slug = ? AND deleted_at IS NULL LIMIT 1`)
    .bind(slug)
    .first<{ id: string; slug: string; status: string }>();
  if (!row) return null;
  return { id: row.id, slug: row.slug, status: isPageStatus(row.status) ? row.status : 'DRAFT' };
}

export async function createPage(
  input: Required<Pick<PageWriteInput, 'status' | 'title' | 'slug' | 'contentHtml'>> &
    PageWriteInput,
  authorId: string,
) {
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  const coverMediaId = await resolveCoverMediaId(input.coverUrl, authorId);
  const publishedAt = pagePublicationDate(input.status, input.publishedAt);
  const db = await getD1Database();
  await db
    .prepare(
      `INSERT INTO pages (
         id, title, slug, excerpt, content_html, content_plain,
         cover_media_id, status, seo_title, seo_description, seo_keywords,
         published_at, author_id, created_at, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(
      id,
      input.title,
      input.slug,
      input.excerpt ?? null,
      input.contentHtml,
      htmlToPlainText(input.contentHtml),
      coverMediaId,
      input.status,
      input.seoTitle ?? null,
      input.seoDesc ?? null,
      input.seoKeywords ?? null,
      publishedAt,
      authorId,
      now,
      now,
    )
    .run();
  const created = await findAdminPage(id);
  if (!created) throw new Error('页面创建后无法读取');
  return created;
}

export async function updatePage(
  id: string,
  input: PageWriteInput,
): Promise<AdminPageDetail | null> {
  const existing = await findAdminPage(id);
  if (!existing) return null;

  const db = await getD1Database();
  const fields: string[] = [];
  const values: Array<string | number | null> = [];
  if (input.title !== undefined) {
    fields.push('title = ?');
    values.push(input.title);
  }
  if (input.slug !== undefined) {
    fields.push('slug = ?');
    values.push(input.slug);
  }
  if (input.excerpt !== undefined) {
    fields.push('excerpt = ?');
    values.push(input.excerpt);
  }
  if (input.contentHtml !== undefined) {
    fields.push('content_html = ?', 'content_plain = ?');
    values.push(input.contentHtml, htmlToPlainText(input.contentHtml));
  }
  if (input.coverUrl !== undefined) {
    fields.push('cover_media_id = ?');
    values.push(await resolveCoverMediaId(input.coverUrl, existing.author.id));
  }
  if (input.seoTitle !== undefined) {
    fields.push('seo_title = ?');
    values.push(input.seoTitle);
  }
  if (input.seoDesc !== undefined) {
    fields.push('seo_description = ?');
    values.push(input.seoDesc);
  }
  if (input.seoKeywords !== undefined) {
    fields.push('seo_keywords = ?');
    values.push(input.seoKeywords);
  }
  if (input.status !== undefined || input.publishedAt !== undefined) {
    const status = input.status ?? existing.status;
    if (input.status !== undefined) {
      fields.push('status = ?');
      values.push(status);
    }
    fields.push('published_at = ?');
    values.push(pagePublicationDate(status, input.publishedAt, existing.publishedAt));
  }

  if (fields.length === 0) return existing;
  fields.push('updated_at = ?');
  values.push(new Date().toISOString(), id);
  await db
    .prepare(`UPDATE pages SET ${fields.join(', ')} WHERE id = ? AND deleted_at IS NULL`)
    .bind(...values)
    .run();
  return findAdminPage(id);
}

export async function deletePage(id: string): Promise<boolean> {
  const db = await getD1Database();
  const result = await db
    .prepare('DELETE FROM pages WHERE id = ? AND deleted_at IS NULL')
    .bind(id)
    .run();
  return (result.meta.changes ?? 0) > 0;
}

export async function deletePages(ids: string[]): Promise<number> {
  if (ids.length === 0) return 0;
  const placeholders = ids.map(() => '?').join(', ');
  const db = await getD1Database();
  const result = await db
    .prepare(`DELETE FROM pages WHERE id IN (${placeholders}) AND deleted_at IS NULL`)
    .bind(...ids)
    .run();
  return result.meta.changes ?? 0;
}

export async function findPublishedPage(slug: string): Promise<PublicPageDetail | null> {
  const db = await getD1Database();
  const row = await db
    .prepare(
      `${PAGE_DETAIL_SELECT}
       WHERE page.slug = ? AND page.status = 'PUBLISHED' AND page.deleted_at IS NULL
       LIMIT 1`,
    )
    .bind(slug)
    .first<PageRow>();
  if (!row) return null;
  return {
    id: row.id,
    title: row.title,
    slug: row.slug,
    excerpt: row.excerpt,
    contentHtml: row.content_html,
    coverUrl: mediaUrl(row.cover_key, row.cover_public_url),
    seoTitle: row.seo_title,
    seoDesc: row.seo_description,
    seoKeywords: row.seo_keywords,
    status: 'PUBLISHED',
    publishedAt: row.published_at,
    author: {
      username: row.author_username,
      displayName: row.author_display_name,
      avatarUrl: mediaUrl(row.author_avatar_key, row.author_avatar_public_url),
    },
  };
}

export interface MenuItemInput {
  id?: string;
  label: string;
  url: string;
  target: '_self' | '_blank';
  icon?: string | null;
  parentId?: string | null;
  sort: number;
}

export interface AdminMenuItem {
  id: string;
  label: string;
  url: string;
  target: '_self' | '_blank';
  icon: string | null;
  parentId: string | null;
  sort: number;
}

export interface AdminMenu {
  id: string;
  name: string;
  location: MenuLocation;
  items: AdminMenuItem[];
}

interface MenuRow {
  id: string;
  name: string;
  location: string;
  item_id: string | null;
  label: string | null;
  link_type: string | null;
  url: string | null;
  target_blank: number | null;
  icon: string | null;
  parent_id: string | null;
  sort_order: number | null;
  category_slug: string | null;
  page_slug: string | null;
}

function menuItemUrl(
  row: Pick<MenuRow, 'link_type' | 'url' | 'category_slug' | 'page_slug'>,
): string {
  if (row.link_type === 'GROUP') return '#';
  if (row.link_type === 'CATEGORY' && row.category_slug) return `/category/${row.category_slug}`;
  if (row.link_type === 'PAGE' && row.page_slug) return `/page/${row.page_slug}`;
  return row.url || '/';
}

function mapMenuItem(row: MenuRow): AdminMenuItem | null {
  if (!row.item_id || !row.label || row.sort_order === null) return null;
  return {
    id: row.item_id,
    label: row.label,
    url: menuItemUrl(row),
    target: toBoolean(row.target_blank) ? '_blank' : '_self',
    icon: row.icon,
    parentId: row.parent_id,
    sort: row.sort_order,
  };
}

const MENU_SELECT = `
  SELECT menu.id, menu.name, menu.location,
         item.id AS item_id, item.label, item.link_type, item.url,
         item.target_blank, item.icon, item.parent_id, item.sort_order,
         category.slug AS category_slug, page.slug AS page_slug
  FROM menus AS menu
  LEFT JOIN menu_items AS item ON item.menu_id = menu.id
  LEFT JOIN categories AS category ON category.id = item.category_id
  LEFT JOIN pages AS page ON page.id = item.page_id
`;

export async function listAdminMenus(): Promise<AdminMenu[]> {
  const db = await getD1Database();
  const rows = await db
    .prepare(
      `${MENU_SELECT} ORDER BY menu.location ASC, item.parent_id ASC, item.sort_order ASC, item.label COLLATE NOCASE ASC`,
    )
    .all<MenuRow>();
  const menus = new Map<string, AdminMenu>();
  for (const row of rows.results) {
    if (!isMenuLocation(row.location)) continue;
    let menu = menus.get(row.id);
    if (!menu) {
      menu = { id: row.id, name: row.name, location: row.location, items: [] };
      menus.set(row.id, menu);
    }
    const item = mapMenuItem(row);
    if (item) menu.items.push(item);
  }
  return [...menus.values()];
}

function normaliseMenuItems(items: MenuItemInput[]) {
  const inputIds = new Set<string>();
  for (const item of items) {
    if (item.id && inputIds.has(item.id)) {
      throw Object.assign(new Error('菜单项 ID 重复'), { code: 'VALIDATION' });
    }
    if (item.id) inputIds.add(item.id);
  }

  const sourceIds = items.map((item, index) => item.id ?? `new-${index}`);
  const childIds = new Set(items.map((item) => item.parentId).filter((id): id is string => !!id));
  const knownIds = new Set(sourceIds);
  for (const parentId of childIds) {
    if (!knownIds.has(parentId)) {
      throw Object.assign(new Error('子菜单引用了不存在的父菜单'), { code: 'VALIDATION' });
    }
  }

  const itemBySourceId = new Map(sourceIds.map((sourceId, index) => [sourceId, items[index]]));
  for (const item of items) {
    if (!item.parentId) continue;
    const parent = itemBySourceId.get(item.parentId);
    if (parent?.parentId) {
      throw Object.assign(new Error('菜单最多支持两级'), { code: 'VALIDATION' });
    }
  }

  return items.map((item, index) => ({
    sourceId: item.id ?? `new-${index}`,
    label: item.label,
    parentSourceId: item.parentId ?? null,
    linkType: childIds.has(item.id ?? `new-${index}`) ? 'GROUP' : 'URL',
    url: childIds.has(item.id ?? `new-${index}`) ? null : item.url,
    targetBlank: childIds.has(item.id ?? `new-${index}`) ? 0 : item.target === '_blank' ? 1 : 0,
    icon: item.icon ?? null,
    sort: item.sort,
  }));
}

export async function replaceMenu(input: {
  location: MenuLocation;
  name: string;
  items: MenuItemInput[];
}): Promise<void> {
  if (input.location !== 'PRIMARY' && input.items.some((item) => item.parentId)) {
    throw Object.assign(new Error('二级菜单仅支持主菜单'), { code: 'VALIDATION' });
  }
  const items = normaliseMenuItems(input.items);
  const db = await getD1Database();
  const existing = await db
    .prepare('SELECT id FROM menus WHERE location = ? LIMIT 1')
    .bind(input.location)
    .first<{ id: string }>();
  const menuId = existing?.id ?? crypto.randomUUID();
  const now = new Date().toISOString();
  const statements: D1PreparedStatement[] = [
    db
      .prepare(
        `INSERT INTO menus (id, name, location, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(location) DO UPDATE SET name = excluded.name, updated_at = excluded.updated_at`,
      )
      .bind(menuId, input.name, input.location, now, now),
    db.prepare('DELETE FROM menu_items WHERE menu_id = ?').bind(menuId),
  ];

  const idMap = new Map<string, string>();
  const pending = items.slice();
  while (pending.length > 0) {
    let inserted = 0;
    for (let index = pending.length - 1; index >= 0; index -= 1) {
      const item = pending[index];
      if (item.parentSourceId && !idMap.has(item.parentSourceId)) continue;
      const id = crypto.randomUUID();
      idMap.set(item.sourceId, id);
      statements.push(
        db
          .prepare(
            `INSERT INTO menu_items (
               id, menu_id, parent_id, label, link_type, url, category_id, page_id,
               target_blank, icon, sort_order, created_at, updated_at
             ) VALUES (?, ?, ?, ?, ?, ?, NULL, NULL, ?, ?, ?, ?, ?)`,
          )
          .bind(
            id,
            menuId,
            item.parentSourceId ? (idMap.get(item.parentSourceId) ?? null) : null,
            item.label,
            item.linkType,
            item.url,
            item.targetBlank,
            item.icon,
            item.sort,
            now,
            now,
          ),
      );
      pending.splice(index, 1);
      inserted += 1;
    }
    if (inserted === 0) {
      throw Object.assign(new Error('菜单层级无效或存在循环引用'), { code: 'VALIDATION' });
    }
  }

  await db.batch(statements);
}

export async function listPublicMenuItems(location: MenuLocation): Promise<AdminMenuItem[]> {
  const db = await getD1Database();
  const rows = await db
    .prepare(
      `${MENU_SELECT}
       WHERE menu.location = ?
       ORDER BY item.sort_order ASC, item.label COLLATE NOCASE ASC`,
    )
    .bind(location)
    .all<MenuRow>();
  return rows.results.map(mapMenuItem).filter((item): item is AdminMenuItem => item !== null);
}
