/**
 * Homepage layout blocks backed by D1.
 *
 * The client-side editor intentionally keeps the reference project's DTOs;
 * this module only maps those DTOs to the Workers schema.
 */
import { cache } from 'react';
import { getD1Database, toBoolean } from '@/lib/cloudflare/runtime';
import { sanitizePostHtml } from '@/lib/sanitize';
import { DEFAULT_BLOCK_CONFIG, DEFAULT_BLOCK_STYLE, DEFAULT_HERO_STYLE } from './defaults';
import type { BlockConfigByType, BlockStyle, LayoutBlockDTO, LayoutBlockType } from './types';

const ALL_TYPES: LayoutBlockType[] = [
  'HERO',
  'CATEGORY_SHOWCASE',
  'RECENT_POSTS',
  'ANNOUNCEMENT',
  'SLIDESHOW',
  'CTA',
  'CUSTOM_HTML',
];

interface LayoutBlockRow {
  id: string;
  scope: string;
  block_type: string;
  sort_order: number;
  enabled: number;
  config_json: string;
  style_json: string;
}

function isLayoutType(value: unknown): value is LayoutBlockType {
  return typeof value === 'string' && (ALL_TYPES as string[]).includes(value);
}

function parseObject(value: string): Record<string, unknown> {
  try {
    const parsed: unknown = JSON.parse(value);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

function rowToDto(row: LayoutBlockRow): LayoutBlockDTO | null {
  if (!isLayoutType(row.block_type)) return null;
  const type = row.block_type;
  return {
    id: row.id,
    scope: row.scope,
    type,
    sort: row.sort_order,
    enabled: toBoolean(row.enabled),
    config: {
      ...DEFAULT_BLOCK_CONFIG[type],
      ...parseObject(row.config_json),
    } as BlockConfigByType[LayoutBlockType],
    style: {
      ...DEFAULT_BLOCK_STYLE,
      ...parseObject(row.style_json),
    } as BlockStyle,
  };
}

async function readLayoutBlocks(scope: string): Promise<LayoutBlockDTO[]> {
  const db = await getD1Database();
  const rows = await db
    .prepare(
      `SELECT id, scope, block_type, sort_order, enabled, config_json, style_json
       FROM layout_blocks
       WHERE scope = ?
       ORDER BY sort_order ASC, created_at ASC`,
    )
    .bind(scope)
    .all<LayoutBlockRow>();
  return rows.results.map(rowToDto).filter((block): block is LayoutBlockDTO => block !== null);
}

/** Returns a scope's blocks including disabled blocks for the admin editor. */
export const getAllLayoutBlocks = cache(async (scope: string): Promise<LayoutBlockDTO[]> => {
  try {
    return await readLayoutBlocks(scope);
  } catch {
    return [];
  }
});

/** Returns enabled blocks and lazily seeds the reference homepage layout. */
export const getLayoutBlocksForRender = cache(async (scope: string): Promise<LayoutBlockDTO[]> => {
  try {
    let blocks = await readLayoutBlocks(scope);
    if (scope === 'home' && blocks.length === 0) {
      await ensureHomeBlocksSeeded();
      blocks = await readLayoutBlocks(scope);
    }
    return blocks.filter((block) => block.enabled);
  } catch {
    return [];
  }
});

/**
 * First-page initialization is a single conditional INSERT. It is safe when
 * two first requests arrive together: only the request that observes an empty
 * scope writes the three default blocks.
 */
export async function ensureHomeBlocksSeeded(): Promise<void> {
  const db = await getD1Database();
  const defaults = [
    {
      id: crypto.randomUUID(),
      type: 'HERO' as const,
      sort: 0,
      config: DEFAULT_BLOCK_CONFIG.HERO,
      style: DEFAULT_HERO_STYLE,
    },
    {
      id: crypto.randomUUID(),
      type: 'CATEGORY_SHOWCASE' as const,
      sort: 10,
      config: DEFAULT_BLOCK_CONFIG.CATEGORY_SHOWCASE,
      style: DEFAULT_BLOCK_STYLE,
    },
    {
      id: crypto.randomUUID(),
      type: 'RECENT_POSTS' as const,
      sort: 20,
      config: DEFAULT_BLOCK_CONFIG.RECENT_POSTS,
      style: DEFAULT_BLOCK_STYLE,
    },
  ];

  await db
    .prepare(
      `INSERT INTO layout_blocks (id, scope, block_type, sort_order, enabled, config_json, style_json)
       SELECT ?, 'home', ?, ?, 1, ?, ?
       WHERE NOT EXISTS (SELECT 1 FROM layout_blocks WHERE scope = 'home')
       UNION ALL
       SELECT ?, 'home', ?, ?, 1, ?, ?
       WHERE NOT EXISTS (SELECT 1 FROM layout_blocks WHERE scope = 'home')
       UNION ALL
       SELECT ?, 'home', ?, ?, 1, ?, ?
       WHERE NOT EXISTS (SELECT 1 FROM layout_blocks WHERE scope = 'home')`,
    )
    .bind(
      defaults[0].id,
      defaults[0].type,
      defaults[0].sort,
      JSON.stringify(defaults[0].config),
      JSON.stringify(defaults[0].style),
      defaults[1].id,
      defaults[1].type,
      defaults[1].sort,
      JSON.stringify(defaults[1].config),
      JSON.stringify(defaults[1].style),
      defaults[2].id,
      defaults[2].type,
      defaults[2].sort,
      JSON.stringify(defaults[2].config),
      JSON.stringify(defaults[2].style),
    )
    .run();
}

/** Sanitizes rich text stored in a layout block before a D1 write. */
export function sanitizeBlockConfigForWrite<T extends LayoutBlockType>(
  type: T,
  config: BlockConfigByType[T],
): BlockConfigByType[T] {
  if (type === 'CUSTOM_HTML') {
    const custom = config as { html: string };
    return { ...config, html: sanitizePostHtml(custom.html ?? '') } as BlockConfigByType[T];
  }
  if (type === 'ANNOUNCEMENT') {
    const announcement = config as { body: string };
    return { ...config, body: sanitizePostHtml(announcement.body ?? '') } as BlockConfigByType[T];
  }
  return config;
}

export async function createLayoutBlock(input: {
  scope: string;
  type: LayoutBlockType;
  enabled: boolean;
  config: unknown;
  style: unknown;
}): Promise<string> {
  const db = await getD1Database();
  const last = await db
    .prepare(
      'SELECT COALESCE(MAX(sort_order), -10) AS sort_order FROM layout_blocks WHERE scope = ?',
    )
    .bind(input.scope)
    .first<{ sort_order: number }>();
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  await db
    .prepare(
      `INSERT INTO layout_blocks
       (id, scope, block_type, sort_order, enabled, config_json, style_json, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(
      id,
      input.scope,
      input.type,
      Number(last?.sort_order ?? -10) + 10,
      input.enabled ? 1 : 0,
      JSON.stringify(input.config ?? {}),
      JSON.stringify(input.style ?? {}),
      now,
      now,
    )
    .run();
  return id;
}

export async function updateLayoutBlock(input: {
  scope: string;
  id: string;
  type: LayoutBlockType;
  enabled: boolean;
  config: unknown;
  style: unknown;
}): Promise<boolean> {
  const db = await getD1Database();
  const result = await db
    .prepare(
      `UPDATE layout_blocks
       SET block_type = ?, enabled = ?, config_json = ?, style_json = ?, updated_at = ?
       WHERE id = ? AND scope = ?`,
    )
    .bind(
      input.type,
      input.enabled ? 1 : 0,
      JSON.stringify(input.config ?? {}),
      JSON.stringify(input.style ?? {}),
      new Date().toISOString(),
      input.id,
      input.scope,
    )
    .run();
  return Number(result.meta.changes ?? 0) > 0;
}

export async function deleteLayoutBlock(scope: string, id: string): Promise<boolean> {
  const result = await (await getD1Database())
    .prepare('DELETE FROM layout_blocks WHERE id = ? AND scope = ?')
    .bind(id, scope)
    .run();
  return Number(result.meta.changes ?? 0) > 0;
}

export async function reorderLayoutBlocks(
  scope: string,
  items: Array<{ id: string; sort: number }>,
): Promise<number> {
  if (items.length === 0) return 0;
  const db = await getD1Database();
  const now = new Date().toISOString();
  const statements = items.map((item) =>
    db
      .prepare('UPDATE layout_blocks SET sort_order = ?, updated_at = ? WHERE id = ? AND scope = ?')
      .bind(item.sort, now, item.id, scope),
  );
  const results = await db.batch(statements);
  return results.reduce((total, result) => total + Number(result.meta.changes ?? 0), 0);
}
