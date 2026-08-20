import { getD1Database } from '@/lib/cloudflare/runtime';
import { getAdminSiteConfig } from '@/lib/site-admin';

export async function getDashboardData() {
  const db = await getD1Database();
  const counts = await db.batch([
    db.prepare(
      "SELECT COUNT(*) AS count FROM posts WHERE post_type = 'GAME' AND status = 'PUBLISHED' AND deleted_at IS NULL",
    ),
    db.prepare(
      "SELECT COUNT(*) AS count FROM posts WHERE post_type = 'PHOTO' AND status = 'PUBLISHED' AND deleted_at IS NULL",
    ),
    db.prepare(
      "SELECT COUNT(*) AS count FROM posts WHERE post_type = 'ARTICLE' AND status = 'PUBLISHED' AND deleted_at IS NULL",
    ),
    db.prepare(
      "SELECT COUNT(*) AS count FROM pages WHERE status = 'PUBLISHED' AND deleted_at IS NULL",
    ),
    db.prepare("SELECT COUNT(*) AS count FROM posts WHERE status = 'DRAFT' AND deleted_at IS NULL"),
    db.prepare("SELECT COUNT(*) AS count FROM comments WHERE status = 'PENDING'"),
    db.prepare('SELECT COUNT(*) AS count FROM users'),
    db.prepare('SELECT COUNT(*) AS count FROM comments'),
    db.prepare('SELECT COUNT(*) AS count FROM media_assets WHERE deleted_at IS NULL'),
    db.prepare(
      'SELECT COALESCE(SUM(byte_size), 0) AS total FROM media_assets WHERE deleted_at IS NULL',
    ),
  ]);
  const number = (index: number, key = 'count') =>
    Number((counts[index].results[0] as Record<string, unknown> | undefined)?.[key] ?? 0);

  const [recentPosts, recentComments, siteConfig, steamConfig] = await Promise.all([
    db
      .prepare(
        `SELECT id, title, post_type AS type, status,
                COALESCE(published_at, created_at) AS publishedAt
         FROM posts WHERE deleted_at IS NULL
         ORDER BY COALESCE(published_at, created_at) DESC, id DESC LIMIT 8`,
      )
      .all<{
        id: string;
        title: string;
        type: 'ARTICLE' | 'GAME' | 'PHOTO';
        status: string;
        publishedAt: string;
      }>(),
    db
      .prepare(
        `SELECT comment.id, comment.content, comment.status, comment.created_at AS createdAt,
                author.display_name AS authorName, post.title AS postTitle
         FROM comments AS comment
         LEFT JOIN users AS author ON author.id = comment.author_id
         LEFT JOIN posts AS post ON post.id = comment.post_id
         ORDER BY comment.created_at DESC LIMIT 6`,
      )
      .all<{
        id: string;
        content: string;
        status: string;
        createdAt: string;
        authorName: string | null;
        postTitle: string | null;
      }>(),
    getAdminSiteConfig().catch(() => null),
    db
      .prepare('SELECT api_key_cipher FROM steam_config WHERE id = 1')
      .first<{ api_key_cipher: string | null }>()
      .catch(() => null),
  ]);

  return {
    counts: {
      gameCount: number(0),
      photoCount: number(1),
      articleCount: number(2),
      pageCount: number(3),
      draftCount: number(4),
      pendingComments: number(5),
      userCount: number(6),
      commentCount: number(7),
      mediaCount: number(8),
      mediaTotalBytes: number(9, 'total'),
    },
    recentPosts: recentPosts.results,
    recentComments: recentComments.results,
    siteConfig,
    steamConfigured: Boolean(steamConfig?.api_key_cipher),
  };
}
