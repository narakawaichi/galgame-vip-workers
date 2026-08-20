import { NextRequest } from 'next/server';
import { ok, errorResponse } from '@/lib/api';
import { getD1Database } from '@/lib/cloudflare/runtime';
import { requireAdmin } from '@/lib/auth/require';
import { steamConfigUpdateSchema } from '@/lib/validators';
import { sealWorkerSecret } from '@/lib/kms-worker';
import { audit } from '@/lib/audit';
import { getClientIp, getUserAgent } from '@/lib/req';

interface SteamConfigRow {
  language: string;
  country_code: string;
  cache_ttl_seconds: number;
  page_size: number;
  pagination_mode: string;
  api_key_cipher: string | null;
  updated_at: string;
}

async function readConfig(): Promise<SteamConfigRow> {
  const db = await getD1Database();
  await db.prepare('INSERT OR IGNORE INTO steam_config (id) VALUES (1)').run();
  const row = await db
    .prepare(
      'SELECT language, country_code, cache_ttl_seconds, page_size, pagination_mode, api_key_cipher, updated_at FROM steam_config WHERE id = 1',
    )
    .first<SteamConfigRow>();
  if (!row) throw new Error('无法读取 Steam 配置');
  return row;
}

function toResponse(row: SteamConfigRow) {
  return {
    language: row.language,
    countryCode: row.country_code,
    cacheTtl: row.cache_ttl_seconds,
    pageSize: Math.min(60, Math.max(1, row.page_size || 9)),
    paginationMode: row.pagination_mode === 'LOAD_MORE' ? 'AJAX' : 'LINK',
    hasApiKey: Boolean(row.api_key_cipher),
    updatedAt: row.updated_at,
  };
}

export async function GET() {
  try {
    const auth = await requireAdmin();
    if ('response' in auth) return auth.response;
    return ok(toResponse(await readConfig()));
  } catch (error) {
    return errorResponse(error);
  }
}

export async function PUT(req: NextRequest) {
  try {
    const auth = await requireAdmin();
    if ('response' in auth) return auth.response;
    const data = steamConfigUpdateSchema.parse(await req.json().catch(() => null));
    const db = await getD1Database();
    await db.prepare('INSERT OR IGNORE INTO steam_config (id) VALUES (1)').run();

    const fields: Array<[string, unknown]> = [];
    if (data.language !== undefined) fields.push(['language', data.language]);
    if (data.countryCode !== undefined) fields.push(['country_code', data.countryCode]);
    if (data.cacheTtl !== undefined) fields.push(['cache_ttl_seconds', data.cacheTtl]);
    if (data.pageSize !== undefined) fields.push(['page_size', data.pageSize]);
    if (data.paginationMode !== undefined) {
      fields.push(['pagination_mode', data.paginationMode === 'AJAX' ? 'LOAD_MORE' : 'LINK']);
    }
    if (data.apiKey !== undefined) {
      if (!data.apiKey) {
        fields.push(['api_key_cipher', null], ['api_key_iv', null], ['api_key_tag', null]);
      } else {
        const sealed = await sealWorkerSecret(data.apiKey.trim());
        fields.push(
          ['api_key_cipher', sealed.cipher],
          ['api_key_iv', sealed.iv],
          ['api_key_tag', sealed.tag],
        );
      }
    }
    if (fields.length > 0) {
      const assignments = fields.map(([field]) => `${field} = ?`).join(', ');
      await db
        .prepare(`UPDATE steam_config SET ${assignments}, updated_at = ? WHERE id = 1`)
        .bind(...fields.map(([, value]) => value), new Date().toISOString())
        .run();
    }

    const row = await readConfig();
    await audit({
      actorId: auth.user.id,
      action: 'steam.update',
      ip: getClientIp(req),
      ua: getUserAgent(req),
    });
    return ok(toResponse(row));
  } catch (error) {
    return errorResponse(error);
  }
}
