import { getD1Database, toBoolean } from '@/lib/cloudflare/runtime';

/** The inbox is intentionally limited to administrator-authored broadcasts. */
export type NotificationType = 'SYSTEM';

export interface NotificationRecord {
  id: string;
  type: NotificationType;
  title: string;
  body: string | null;
  link: string | null;
  read: boolean;
  createdAt: string;
  updatedAt?: string;
}

interface NotificationRow {
  id: string;
  type: string;
  title: string;
  body: string | null;
  link: string | null;
  read_at?: string | null;
  created_at: string;
  updated_at?: string;
}

function mapNotification(row: NotificationRow): NotificationRecord {
  return {
    id: row.id,
    type: 'SYSTEM',
    title: row.title,
    body: row.body,
    link: row.link,
    read: Boolean(row.read_at),
    createdAt: row.created_at,
    ...(row.updated_at ? { updatedAt: row.updated_at } : {}),
  };
}

/**
 * List the administrator-authored broadcasts visible to one account.
 *
 * Notifications are global records. The read relation is intentionally a
 * left join, so a newly published notification appears for every user without
 * copying the body once per account.
 */
export async function listNotifications(userId: string): Promise<NotificationRecord[]> {
  const db = await getD1Database();
  const result = await db
    .prepare(
      `SELECT n.id, n.type, n.title, n.body, n.link, n.created_at, n.updated_at,
              r.read_at
       FROM notifications AS n
       LEFT JOIN notification_reads AS r
         ON r.notification_id = n.id AND r.user_id = ?
       WHERE n.type = 'SYSTEM'
       ORDER BY n.created_at DESC`,
    )
    .bind(userId)
    .all<NotificationRow>();
  return result.results.map(mapNotification);
}

/** List broadcasts for the admin editor (read state is irrelevant there). */
export async function listAdminNotifications(): Promise<NotificationRecord[]> {
  const db = await getD1Database();
  const result = await db
    .prepare(
      `SELECT id, type, title, body, link, created_at, updated_at
       FROM notifications
       WHERE type = 'SYSTEM'
       ORDER BY created_at DESC`,
    )
    .all<NotificationRow>();
  return result.results.map(mapNotification);
}

export async function markNotificationRead(
  userId: string,
  notificationId: string,
): Promise<boolean> {
  const db = await getD1Database();
  const exists = await db
    .prepare("SELECT id FROM notifications WHERE id = ? AND type = 'SYSTEM' LIMIT 1")
    .bind(notificationId)
    .first<{ id: string }>();
  if (!exists) return false;
  await db
    .prepare(
      `INSERT INTO notification_reads (notification_id, user_id, read_at)
       VALUES (?, ?, ?)
       ON CONFLICT(notification_id, user_id) DO NOTHING`,
    )
    .bind(notificationId, userId, new Date().toISOString())
    .run();
  return true;
}

export async function listUserComments(userId: string) {
  const db = await getD1Database();
  const result = await db
    .prepare(
      `SELECT comment.id, comment.post_id, comment.author_id, comment.parent_id,
              comment.content, comment.status, comment.pinned, comment.is_private, comment.edited_at,
              comment.ip, comment.user_agent, comment.created_at,
              post.id AS post_id_ref, post.title AS post_title, post.slug AS post_slug, post.post_type AS post_type
       FROM comments AS comment
       LEFT JOIN posts AS post ON post.id = comment.post_id
       WHERE comment.author_id = ?
       ORDER BY comment.created_at DESC LIMIT 100`,
    )
    .bind(userId)
    .all<{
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
      post_id_ref: string | null;
      post_title: string | null;
      post_slug: string | null;
      post_type: string | null;
    }>();
  return result.results.map((row) => ({
    id: row.id,
    postId: row.post_id,
    authorId: row.author_id,
    parentId: row.parent_id,
    content: row.content,
    status: row.status,
    pinned: toBoolean(row.pinned),
    isPrivate: toBoolean(row.is_private),
    editedAt: row.edited_at,
    ip: row.ip,
    ua: row.user_agent,
    createdAt: row.created_at,
    post:
      row.post_id_ref &&
      row.post_title &&
      row.post_slug &&
      (row.post_type === 'ARTICLE' || row.post_type === 'GAME' || row.post_type === 'PHOTO')
        ? { id: row.post_id_ref, title: row.post_title, slug: row.post_slug, type: row.post_type }
        : null,
  }));
}

export async function createAdminNotification(input: {
  title: string;
  body: string;
  link?: string | null;
}): Promise<NotificationRecord> {
  const db = await getD1Database();
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  await db
    .prepare(
      `INSERT INTO notifications (id, type, title, body, link, created_at, updated_at)
       VALUES (?, 'SYSTEM', ?, ?, ?, ?, ?)`,
    )
    .bind(id, input.title.slice(0, 200), input.body.slice(0, 200000), input.link ?? null, now, now)
    .run();
  return {
    id,
    type: 'SYSTEM',
    title: input.title.slice(0, 200),
    body: input.body.slice(0, 200000),
    link: input.link ?? null,
    read: false,
    createdAt: now,
    updatedAt: now,
  };
}

export async function updateAdminNotification(
  id: string,
  input: { title?: string; body?: string; link?: string | null },
): Promise<NotificationRecord | null> {
  const db = await getD1Database();
  const current = await db
    .prepare(
      `SELECT id, type, title, body, link, created_at, updated_at
       FROM notifications WHERE id = ? AND type = 'SYSTEM' LIMIT 1`,
    )
    .bind(id)
    .first<NotificationRow>();
  if (!current) return null;

  const title = input.title === undefined ? current.title : input.title.slice(0, 200);
  const body = input.body === undefined ? current.body : input.body.slice(0, 200000);
  const link = input.link === undefined ? current.link : input.link;
  const now = new Date().toISOString();
  await db
    .prepare(
      `UPDATE notifications
       SET title = ?, body = ?, link = ?, updated_at = ?
       WHERE id = ? AND type = 'SYSTEM'`,
    )
    .bind(title, body, link, now, id)
    .run();
  return {
    id,
    type: 'SYSTEM',
    title,
    body,
    link,
    read: false,
    createdAt: current.created_at,
    updatedAt: now,
  };
}

export async function deleteAdminNotification(id: string): Promise<boolean> {
  const db = await getD1Database();
  const result = await db
    .prepare("DELETE FROM notifications WHERE id = ? AND type = 'SYSTEM'")
    .bind(id)
    .run();
  return result.meta.changes === 1;
}
