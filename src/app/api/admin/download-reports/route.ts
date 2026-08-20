import type { NextRequest } from 'next/server';
import { errorResponse, ok } from '@/lib/api';
import { requireAdmin } from '@/lib/auth/require';
import { getD1Database } from '@/lib/cloudflare/runtime';
import { readDangerousDeleteConfirmation } from '@/lib/bulk-delete';

export const dynamic = 'force-dynamic';

interface ReportRow {
  id: string;
  reason: string | null;
  ip: string | null;
  user_agent: string | null;
  resolved: number;
  resolved_at: string | null;
  created_at: string;
  link_id: string | null;
  link_label: string | null;
  link_url: string | null;
  link_kind: string | null;
  numeric_id: number | null;
  post_id: string;
  post_title: string;
  post_slug: string;
  post_type: string;
}

const SELECT = `
  SELECT report.id, report.reason, report.ip, report.user_agent, report.resolved,
         report.resolved_at, report.created_at,
         link.id AS link_id, link.label AS link_label, link.url AS link_url,
         link.kind AS link_kind,
         post.numeric_id, post.id AS post_id, post.title AS post_title,
         post.slug AS post_slug, post.post_type
  FROM download_reports AS report
  JOIN posts AS post ON post.id = report.post_id
  LEFT JOIN download_links AS link ON link.id = report.link_id`;

function mapReport(row: ReportRow) {
  return {
    id: row.id,
    reason: row.reason,
    ip: row.ip,
    ua: row.user_agent,
    resolved: row.resolved === 1,
    resolvedAt: row.resolved_at,
    createdAt: row.created_at,
    link: row.link_id
      ? {
          id: row.link_id,
          label: row.link_label,
          url: row.link_url,
          kind: row.link_kind,
        }
      : null,
    post: {
      id: row.post_id,
      numericId: row.numeric_id,
      title: row.post_title,
      slug: row.post_slug,
      type: row.post_type,
    },
  };
}

export async function GET(req: NextRequest) {
  try {
    const access = await requireAdmin();
    if ('response' in access) return access.response;
    const url = new URL(req.url);
    const resolved = url.searchParams.get('resolved');
    const take = Math.min(100, Math.max(1, Number(url.searchParams.get('take') || 80)));
    const skip = Math.max(0, Number(url.searchParams.get('skip') || 0));
    const clauses: string[] = [];
    const values: Array<string | number> = [];
    if (resolved === '0' || resolved === '1') {
      clauses.push('report.resolved = ?');
      values.push(Number(resolved));
    }
    const where = clauses.length ? ` WHERE ${clauses.join(' AND ')}` : '';
    const db = await getD1Database();
    const [itemsResult, totalResult, pendingResult, resolvedResult] = await db.batch([
      db
        .prepare(
          `${SELECT}${where} ORDER BY report.resolved ASC, report.created_at DESC LIMIT ? OFFSET ?`,
        )
        .bind(...values, take, skip),
      // Keep the same alias used by `clauses` (`report.resolved`) as the
      // joined list query above. Without it, filtering the admin inbox by
      // resolved state fails with "no such column: report.resolved".
      db
        .prepare(`SELECT COUNT(*) AS count FROM download_reports AS report${where}`)
        .bind(...values),
      db.prepare('SELECT COUNT(*) AS count FROM download_reports WHERE resolved = 0'),
      db.prepare('SELECT COUNT(*) AS count FROM download_reports WHERE resolved = 1'),
    ]);
    const items = (itemsResult.results as unknown as ReportRow[]).map(mapReport);
    const scalar = (result: D1Result<unknown>) =>
      Number((result.results[0] as { count?: unknown } | undefined)?.count ?? 0);
    return ok({
      items,
      total: scalar(totalResult),
      pendingCount: scalar(pendingResult),
      resolvedCount: scalar(resolvedResult),
    });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const access = await requireAdmin();
    if ('response' in access) return access.response;
    const resolved = new URL(req.url).searchParams.get('resolved');
    if (!resolved) await readDangerousDeleteConfirmation(req);
    const db = await getD1Database();
    const result =
      resolved === '0' || resolved === '1'
        ? await db
            .prepare('DELETE FROM download_reports WHERE resolved = ?')
            .bind(Number(resolved))
            .run()
        : await db.prepare('DELETE FROM download_reports').run();
    return ok({ deleted: Number(result.meta.changes ?? 0) });
  } catch (error) {
    return errorResponse(error);
  }
}
