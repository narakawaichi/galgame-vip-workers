/** Worker-safe helpers for mapping Steam genres to D1 tags. */
import slugify from 'slugify';
import { getD1Database } from '@/lib/cloudflare/runtime';
import { createTag, type ContentTag } from '@/lib/content-repository';

const STEAM_GENRE_SLUG_MAP: Record<string, string> = {
  动作: 'action',
  冒险: 'adventure',
  休闲: 'casual',
  角色扮演: 'rpg',
  模拟: 'simulation',
  策略: 'strategy',
  体育: 'sports',
  竞速: 'racing',
  大型多人在线: 'mmo',
  免费畅玩: 'free-to-play',
  独立: 'indie',
  早期体验: 'early-access',
  动作冒险: 'action-adventure',
  动作角色扮演: 'action-rpg',
  开放世界: 'open-world',
  生存: 'survival',
  恐怖: 'horror',
  解谜: 'puzzle',
  平台: 'platformer',
  射击: 'shooter',
  格斗: 'fighting',
  视觉小说: 'visual-novel',
  策略角色扮演: 'srpg',
  即时战略: 'rts',
  回合制: 'turn-based',
  音乐: 'music',
  教育: 'education',
};

function shortHash(input: string): string {
  // A deterministic non-cryptographic fallback is sufficient for a URL slug;
  // secrets and authentication material never use this helper.
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

export function tagNameToSlug(name: string): string {
  const trimmed = name.trim();
  if (!trimmed) return `tag-${shortHash(String(Math.random()))}`;
  const mapped = STEAM_GENRE_SLUG_MAP[trimmed];
  if (mapped) return mapped;
  const ascii = slugify(trimmed, { lower: true, strict: true });
  return ascii || `tag-${shortHash(trimmed)}`;
}

export interface EnsuredTag {
  id: string;
  name: string;
  slug: string;
}

function toEnsuredTag(tag: Pick<ContentTag, 'id' | 'name' | 'slug'>): EnsuredTag {
  return { id: tag.id, name: tag.name, slug: tag.slug };
}

function randomSuffix(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(2));
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

/** Ensure all supplied names exist in the D1 tags table. */
export async function ensureTagsByNames(names: string[]): Promise<EnsuredTag[]> {
  const cleaned = Array.from(new Set(names.map((name) => (name ?? '').trim()).filter(Boolean)));
  if (cleaned.length === 0) return [];

  const db = await getD1Database();
  const out: EnsuredTag[] = [];
  for (const name of cleaned) {
    const existing = await db
      .prepare(
        'SELECT id, slug, name, description, created_at, updated_at FROM tags WHERE name = ? COLLATE NOCASE LIMIT 1',
      )
      .bind(name)
      .first<Pick<ContentTag, 'id' | 'name' | 'slug'>>();
    if (existing) {
      out.push(toEnsuredTag(existing));
      continue;
    }

    const baseSlug = tagNameToSlug(name);
    for (let attempt = 0; attempt < 6; attempt += 1) {
      const slug = attempt === 0 ? baseSlug : `${baseSlug}-${randomSuffix()}`;
      try {
        const created = await createTag(db, { name, slug });
        out.push(toEnsuredTag(created));
        break;
      } catch {
        const raceHit = await db
          .prepare(
            'SELECT id, slug, name, description, created_at, updated_at FROM tags WHERE name = ? COLLATE NOCASE LIMIT 1',
          )
          .bind(name)
          .first<Pick<ContentTag, 'id' | 'name' | 'slug'>>();
        if (raceHit) {
          out.push(toEnsuredTag(raceHit));
          break;
        }
        if (attempt === 5) throw new Error(`无法创建标签：${name}`);
      }
    }
  }
  return out;
}
