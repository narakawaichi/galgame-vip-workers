import { getD1Database } from '@/lib/cloudflare/runtime';
import { SteamConfigClient } from './steam-client';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Steam 配置' };

export default async function SteamConfigPage() {
  const db = await getD1Database();
  await db.prepare('INSERT OR IGNORE INTO steam_config (id) VALUES (1)').run();
  const cfg = await db
    .prepare(
      'SELECT language, country_code, cache_ttl_seconds, page_size, pagination_mode, api_key_cipher FROM steam_config WHERE id = 1',
    )
    .first<{
      language: string;
      country_code: string;
      cache_ttl_seconds: number;
      page_size: number;
      pagination_mode: string;
      api_key_cipher: string | null;
    }>();
  if (!cfg) throw new Error('无法读取 Steam 配置');
  return (
    <SteamConfigClient
      initial={{
        language: cfg.language,
        countryCode: cfg.country_code,
        cacheTtl: cfg.cache_ttl_seconds,
        pageSize: Math.min(60, Math.max(1, cfg.page_size || 9)),
        paginationMode: cfg.pagination_mode === 'LOAD_MORE' ? 'AJAX' : 'LINK',
        hasApiKey: Boolean(cfg.api_key_cipher),
      }}
    />
  );
}
