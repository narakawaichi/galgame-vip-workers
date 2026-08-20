import { getD1Database, toBoolean } from '@/lib/cloudflare/runtime';

export const COMMENT_STATUSES = ['PENDING', 'APPROVED', 'REJECTED', 'SPAM'] as const;
export type CommentStatus = (typeof COMMENT_STATUSES)[number];

export interface CommentActor {
  id: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
  role: 'USER' | 'ADMIN' | 'SUPER_ADMIN';
}

export interface CommentRecord {
  id: string;
  postId: string | null;
  authorId: string | null;
  parentId: string | null;
  content: string;
  status: CommentStatus;
  pinned: boolean;
  isPrivate: boolean;
  editedAt: string | null;
  ip: string | null;
  ua: string | null;
  createdAt: string;
  author: CommentActor | null;
}

export interface CommentContentOwner {
  id: string;
  authorId: string;
  status: 'PUBLISHED' | 'DRAFT' | 'PRIVATE' | 'TRASH';
  allowComments: boolean;
}

interface CommentRow {
  id: string;
  post_id: string | null;
  author_id: string | null;
  parent_id: string | null;
  content: string;
  status: string;
  pinned: number;
  is_private: number;
  edited_at: string | null;
  ip: string | null;
  user_agent: string | null;
  created_at: string;
  author_username: string | null;
  author_display_name: string | null;
  author_role: string | null;
  author_avatar_key: string | null;
  author_avatar_public_url: string | null;
}

interface AdminCommentRow extends CommentRow {
  post_id_ref: string | null;
  post_title: string | null;
  post_slug: string | null;
  post_type: string | null;
}

function isCommentStatus(value: string): value is CommentStatus {
  return (COMMENT_STATUSES as readonly string[]).includes(value);
}

function isRole(value: string | null): value is CommentActor['role'] {
  return value === 'USER' || value === 'ADMIN' || value === 'SUPER_ADMIN';
}

function mediaUrl(objectKey: string | null, publicUrl: string | null): string | null {
  if (publicUrl) return publicUrl;
  return objectKey ? `/media/${objectKey.split('/').map(encodeURIComponent).join('/')}` : null;
}

function mapComment(row: CommentRow): CommentRecord {
  const author =
    row.author_id && row.author_username && row.author_display_name
      ? {
          id: row.author_id,
          username: row.author_username,
          displayName: row.author_display_name,
          avatarUrl: mediaUrl(row.author_avatar_key, row.author_avatar_public_url),
          role: isRole(row.author_role) ? row.author_role : 'USER',
        }
      : null;

  return {
    id: row.id,
    postId: row.post_id,
    authorId: row.author_id,
    parentId: row.parent_id,
    content: row.content,
    status: isCommentStatus(row.status) ? row.status : 'PENDING',
    pinned: toBoolean(row.pinned),
    isPrivate: toBoolean(row.is_private),
    editedAt: row.edited_at,
    ip: row.ip,
    ua: row.user_agent,
    createdAt: row.created_at,
    author,
  };
}

const COMMENT_COLUMNS = `
  comment.id, comment.post_id, comment.author_id, comment.parent_id,
  comment.content, comment.status, comment.pinned, comment.is_private,
  comment.edited_at, comment.ip, comment.user_agent, comment.created_at,
  author.username AS author_username, author.display_name AS author_display_name,
  author.role AS author_role,
  avatar.object_key AS author_avatar_key,
  avatar.public_url AS author_avatar_public_url
`;

const COMMENT_JOINS = `
  FROM comments AS comment
  LEFT JOIN users AS author ON author.id = comment.author_id
  LEFT JOIN media_assets AS avatar ON avatar.id = author.avatar_media_id AND avatar.deleted_at IS NULL
`;

const COMMENT_SELECT = `SELECT ${COMMENT_COLUMNS} ${COMMENT_JOINS}`;

export async function findPublishedPostForComments(
  slug: string,
): Promise<CommentContentOwner | null> {
  const db = await getD1Database();
  const row = await db
    .prepare(
      `SELECT id, author_id, status, allow_comments
       FROM posts
       WHERE slug = ? AND post_type IN ('ARTICLE', 'GAME', 'PHOTO') AND deleted_at IS NULL
       LIMIT 1`,
    )
    .bind(slug)
    .first<{ id: string; author_id: string; status: string; allow_comments: number }>();
  if (!row) return null;
  return {
    id: row.id,
    authorId: row.author_id,
    status:
      row.status === 'PUBLISHED' || row.status === 'DRAFT' || row.status === 'PRIVATE'
        ? row.status
        : 'TRASH',
    allowComments: toBoolean(row.allow_comments),
  };
}

export async function getCommentSettings(): Promise<{
  enabled: boolean;
  requireLogin: boolean;
  auditMode: 'AUTO' | 'MANUAL' | 'OFF';
}> {
  const db = await getD1Database();
  const row = await db
    .prepare(
      `SELECT enable_comments, comment_require_login, comment_audit_mode
       FROM site_config WHERE id = 1`,
    )
    .first<{
      enable_comments: number;
      comment_require_login: number;
      comment_audit_mode: string;
    }>();
  return {
    enabled: !row || toBoolean(row.enable_comments),
    requireLogin: !row || toBoolean(row.comment_require_login),
    auditMode:
      row?.comment_audit_mode === 'MANUAL' || row?.comment_audit_mode === 'OFF'
        ? row.comment_audit_mode
        : 'AUTO',
  };
}

export async function listPublicPostComments(postId: string): Promise<CommentRecord[]> {
  const db = await getD1Database();
  const result = await db
    .prepare(
      `${COMMENT_SELECT}
       WHERE comment.post_id = ? AND comment.status = 'APPROVED'
       ORDER BY comment.pinned DESC, comment.created_at DESC
       LIMIT 200`,
    )
    .bind(postId)
    .all<CommentRow>();
  return result.results.map(mapComment);
}

export async function createPostComment(input: {
  postId: string;
  authorId: string | null;
  parentId: string | null;
  content: string;
  status: CommentStatus;
  ip: string | null;
  userAgent: string | null;
}): Promise<CommentRecord> {
  const db = await getD1Database();
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  await db
    .prepare(
      `INSERT INTO comments (
         id, post_id, author_id, parent_id, content, status, ip, user_agent, created_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(
      id,
      input.postId,
      input.authorId,
      input.parentId,
      input.content,
      input.status,
      input.ip,
      input.userAgent,
      now,
    )
    .run();
  const comment = await findComment(id);
  if (!comment) throw Object.assign(new Error('评论创建失败'), { code: 'INTERNAL' });
  return comment;
}

export async function findComment(id: string): Promise<CommentRecord | null> {
  const db = await getD1Database();
  const row = await db
    .prepare(`${COMMENT_SELECT} WHERE comment.id = ? LIMIT 1`)
    .bind(id)
    .first<CommentRow>();
  return row ? mapComment(row) : null;
}

export async function findCommentWithPostOwner(id: string): Promise<{
  comment: CommentRecord;
  postAuthorId: string;
} | null> {
  const db = await getD1Database();
  const row = await db
    .prepare(
      `SELECT ${COMMENT_COLUMNS}, post.author_id AS post_author_id
       ${COMMENT_JOINS}
       JOIN posts AS post ON post.id = comment.post_id
        WHERE comment.id = ? AND post.post_type IN ('ARTICLE', 'GAME', 'PHOTO') AND post.deleted_at IS NULL
       LIMIT 1`,
    )
    .bind(id)
    .first<CommentRow & { post_author_id: string }>();
  if (!row) return null;
  return { comment: mapComment(row), postAuthorId: row.post_author_id };
}

export async function updateComment(
  id: string,
  patch: {
    content?: string;
    isPrivate?: boolean;
    pinned?: boolean;
    status?: CommentStatus;
  },
): Promise<CommentRecord | null> {
  const columns: string[] = [];
  const params: Array<string | number | null> = [];
  if (patch.content !== undefined) {
    columns.push('content = ?', 'edited_at = ?');
    params.push(patch.content, new Date().toISOString());
  }
  if (patch.isPrivate !== undefined) {
    columns.push('is_private = ?');
    params.push(patch.isPrivate ? 1 : 0);
  }
  if (patch.pinned !== undefined) {
    columns.push('pinned = ?');
    params.push(patch.pinned ? 1 : 0);
  }
  if (patch.status !== undefined) {
    columns.push('status = ?');
    params.push(patch.status);
  }
  if (!columns.length) return findComment(id);

  const db = await getD1Database();
  const result = await db
    .prepare(`UPDATE comments SET ${columns.join(', ')} WHERE id = ?`)
    .bind(...params, id)
    .run();
  return result.meta.changes === 1 ? findComment(id) : null;
}

export async function deleteCommentTree(rootId: string): Promise<number> {
  return deleteCommentTrees([rootId]);
}

/**
 * D1 enables the self-referencing CASCADE constraint, but count the recursive
 * closure first so callers retain the existing "removed including descendants"
 * response contract.
 */
export async function deleteCommentTrees(rootIds: string[]): Promise<number> {
  const ids = [...new Set(rootIds.filter(Boolean))];
  if (!ids.length) return 0;
  const placeholders = ids.map(() => '?').join(', ');
  const db = await getD1Database();
  const count = await db
    .prepare(
      `WITH RECURSIVE descendants(id) AS (
         SELECT id FROM comments WHERE id IN (${placeholders})
         UNION
         SELECT child.id FROM comments AS child
         JOIN descendants AS parent ON child.parent_id = parent.id
       )
       SELECT COUNT(*) AS count FROM descendants`,
    )
    .bind(...ids)
    .first<{ count: number }>();
  if (!count?.count) return 0;
  await db
    .prepare(`DELETE FROM comments WHERE id IN (${placeholders})`)
    .bind(...ids)
    .run();
  return count.count;
}

function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, '\\$&');
}

export async function listAdminComments(input: {
  status?: string | null;
  query?: string | null;
  page: number;
  pageSize: number;
}): Promise<{
  items: Array<
    CommentRecord & {
      post: { id: string; title: string; slug: string; type: 'ARTICLE' | 'GAME' | 'PHOTO' } | null;
    }
  >;
  total: number;
  page: number;
  pageSize: number;
}> {
  const filters: string[] = [];
  const params: Array<string | number> = [];
  // Page comments are retained in D1 for future use but must not produce a row
  // the post client would try to render as an article.
  filters.push(
    "EXISTS (SELECT 1 FROM posts AS visible_post WHERE visible_post.id = comment.post_id AND visible_post.post_type IN ('ARTICLE', 'GAME', 'PHOTO') AND visible_post.deleted_at IS NULL)",
  );
  if (input.status && isCommentStatus(input.status)) {
    filters.push('comment.status = ?');
    params.push(input.status);
  }
  if (input.query) {
    filters.push("comment.content LIKE ? ESCAPE '\\'");
    params.push(`%${escapeLike(input.query)}%`);
  }
  const where = filters.length ? `WHERE ${filters.join(' AND ')}` : '';
  const page = Math.max(1, input.page);
  const pageSize = Math.min(100, Math.max(1, input.pageSize));
  const db = await getD1Database();
  const [itemsResult, totalResult] = await db.batch([
    db
      .prepare(
        `SELECT ${COMMENT_COLUMNS},
                post.id AS post_id_ref, post.title AS post_title, post.slug AS post_slug, post.post_type AS post_type
         ${COMMENT_JOINS}
         LEFT JOIN posts AS post ON post.id = comment.post_id
         ${where}
         ORDER BY comment.created_at DESC
         LIMIT ? OFFSET ?`,
      )
      .bind(...params, pageSize, (page - 1) * pageSize),
    db.prepare(`SELECT COUNT(*) AS count FROM comments AS comment ${where}`).bind(...params),
  ]);
  const rows = itemsResult.results as unknown as AdminCommentRow[];
  const totalRow = totalResult.results[0] as { count?: number } | undefined;
  return {
    items: rows.map((row) => ({
      ...mapComment(row),
      post:
        row.post_id_ref &&
        row.post_title &&
        row.post_slug &&
        (row.post_type === 'ARTICLE' || row.post_type === 'GAME' || row.post_type === 'PHOTO')
          ? { id: row.post_id_ref, title: row.post_title, slug: row.post_slug, type: row.post_type }
          : null,
    })),
    total: totalRow?.count ?? 0,
    page,
    pageSize,
  };
}
