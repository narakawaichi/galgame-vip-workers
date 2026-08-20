/**
 * Comment notification fan-out. The asynchronous callers intentionally keep
 * this best-effort: a mail provider failure never rejects a comment write.
 */
import { getD1Database, toBoolean } from '@/lib/cloudflare/runtime';
import {
  commentNotifyAuthorMail,
  commentNotifyReplyMail,
  commentPendingForAdminMail,
  getMailConfig,
  sendMail,
} from '@/lib/mail';
import { postUrl } from '@/lib/url';

interface NotifyInput {
  commentId: string;
}

interface CommentNotificationRow {
  status: string;
  content: string;
  commenter_id: string | null;
  commenter_name: string | null;
  post_numeric_id: number | null;
  post_title: string;
  post_author_id: string;
  post_author_name: string;
  post_author_email: string;
  parent_author_id: string | null;
  parent_author_name: string | null;
  parent_author_email: string | null;
  site_url: string | null;
  mail_enabled: number;
  notify_email: string;
  from_email: string;
}

export async function notifyCommentCreated(input: NotifyInput): Promise<void> {
  try {
    const db = await getD1Database();
    const row = await db
      .prepare(
        `SELECT comment.status, comment.content, comment.author_id AS commenter_id,
                commenter.display_name AS commenter_name,
                post.numeric_id AS post_numeric_id, post.title AS post_title,
                post_author.id AS post_author_id, post_author.display_name AS post_author_name,
                post_author.email AS post_author_email,
                parent_author.id AS parent_author_id,
                parent_author.display_name AS parent_author_name,
                parent_author.email AS parent_author_email,
                site.site_url, mail.enabled AS mail_enabled,
                mail.notify_email, mail.from_email
         FROM comments AS comment
         JOIN posts AS post ON post.id = comment.post_id
         JOIN users AS post_author ON post_author.id = post.author_id
         LEFT JOIN users AS commenter ON commenter.id = comment.author_id
         LEFT JOIN comments AS parent ON parent.id = comment.parent_id
         LEFT JOIN users AS parent_author ON parent_author.id = parent.author_id
         LEFT JOIN site_config AS site ON site.id = 1
         LEFT JOIN mail_config AS mail ON mail.id = 1
         WHERE comment.id = ?
           AND post.post_type IN ('ARTICLE', 'GAME', 'PHOTO') AND post.deleted_at IS NULL
         LIMIT 1`,
      )
      .bind(input.commentId)
      .first<CommentNotificationRow>();
    if (!row || row.post_numeric_id === null) return;

    const relativePostUrl = postUrl(row.post_numeric_id);
    const baseUrl = (row.site_url || 'https://galgame.vip').replace(/\/$/, '');
    const fullPostUrl = `${baseUrl}${relativePostUrl}`;
    const commenterName = row.commenter_name || '匿名访客';
    const mailEnabled = toBoolean(row.mail_enabled);
    const sentEmails = new Set<string>();

    if (row.status === 'APPROVED') {
      if (row.post_author_id !== row.commenter_id) {
        if (mailEnabled && row.post_author_email) {
          await safeSend(row.post_author_email, '你的文章收到了新评论', () =>
            commentNotifyAuthorMail({
              authorName: row.post_author_name,
              postTitle: row.post_title,
              commenterName,
              content: row.content,
              postUrl: fullPostUrl,
            }),
          );
          sentEmails.add(row.post_author_email);
        }
      }

      if (
        mailEnabled &&
        row.parent_author_id &&
        row.parent_author_id !== row.commenter_id &&
        row.parent_author_email &&
        !sentEmails.has(row.parent_author_email)
      ) {
        await safeSend(row.parent_author_email, '你的评论收到了新回复', () =>
          commentNotifyReplyMail({
            parentAuthorName: row.parent_author_name || '读者',
            postTitle: row.post_title,
            replierName: commenterName,
            content: row.content,
            postUrl: fullPostUrl,
          }),
        );
      }
    } else if (row.status === 'PENDING' && mailEnabled) {
      const adminEmail = row.notify_email || row.from_email;
      if (adminEmail) {
        await safeSend(adminEmail, '有新的评论待审', () =>
          commentPendingForAdminMail({
            postTitle: row.post_title,
            commenterName,
            content: row.content,
            reviewUrl: `${baseUrl}/admin/comments`,
          }),
        );
      }
    }
  } catch (error) {
    console.warn('[comment-notify] notification fan-out failed', error);
  }
}

async function safeSend(to: string, subject: string, render: () => string): Promise<void> {
  try {
    const mail = await getMailConfig();
    if (!mail.enabled) return;
    await sendMail({ to, subject, html: render() });
  } catch (error) {
    console.warn(`[comment-notify] mail send failed for ${to}`, error);
  }
}
