import { cache } from 'react';
import { getD1Database, toBoolean } from '@/lib/cloudflare/runtime';

export const MENU_LOCATIONS = ['PRIMARY', 'FOOTER', 'MOBILE', 'EXTRA'] as const;
export type MenuLocation = (typeof MENU_LOCATIONS)[number];
export type PostType = 'ARTICLE' | 'GAME' | 'PHOTO';

export interface SitePublic {
  siteName: string;
  siteSubtitle: string;
  logoUrl: string | null;
  faviconUrl: string | null;
  homeBgUrl: string | null;
  loginBgUrl: string | null;
  themeColor: string;
  footerText: string | null;
  customHtml: string | null;
  icp: string | null;
  enableRegister: boolean;
  enableEmailVerify: boolean;
  enableEmailLogin: boolean;
  steamLoginEnabled: boolean;
  enableFriendApply: boolean;
  friendApplyNotice: string;
  enableComment: boolean;
  commentNeedLogin: boolean;
  nsfwMode: 'BLUR' | 'BLOCK' | 'OFF';
  publicPageSize: number;
  publicPaginationMode: 'LINK' | 'AJAX';
  seoTitle: string;
  seoDescription: string;
  seoKeywords: string;
  maintenanceMode: boolean;
  maintenanceMessage: string | null;
}

const FALLBACK_SITE: SitePublic = {
  siteName: 'Galgame VIP',
  siteSubtitle: 'Galgame 游戏与写真收藏',
  logoUrl: null,
  faviconUrl: null,
  homeBgUrl: null,
  loginBgUrl: null,
  themeColor: '#7D66BE',
  footerText: null,
  customHtml: null,
  icp: null,
  enableRegister: false,
  enableEmailVerify: false,
  enableEmailLogin: false,
  steamLoginEnabled: false,
  enableFriendApply: true,
  friendApplyNotice: '',
  enableComment: true,
  commentNeedLogin: true,
  nsfwMode: 'BLUR',
  publicPageSize: 15,
  publicPaginationMode: 'LINK',
  seoTitle: '',
  seoDescription: '',
  seoKeywords: '',
  maintenanceMode: false,
  maintenanceMessage: null,
};

interface SiteRow {
  site_name: string;
  site_subtitle: string;
  theme_color: string;
  footer_html: string | null;
  custom_html: string | null;
  icp: string | null;
  enable_registration: number;
  require_email_verification: number;
  enable_email_code_login: number;
  steam_login_enabled: number;
  enable_friend_apply: number;
  friend_apply_notice: string;
  enable_comments: number;
  comment_require_login: number;
  nsfw_mode: string;
  public_page_size: number;
  public_pagination_mode: string;
  seo_title: string;
  seo_description: string;
  seo_keywords: string;
  maintenance_mode: number;
  maintenance_message: string | null;
  logo_key: string | null;
  logo_public_url: string | null;
  favicon_key: string | null;
  favicon_public_url: string | null;
  home_background_key: string | null;
  home_background_public_url: string | null;
  login_background_key: string | null;
  login_background_public_url: string | null;
}

function mediaUrl(key: string | null, publicUrl: string | null): string | null {
  if (publicUrl) return publicUrl;
  if (!key) return null;
  return `/media/${key.split('/').map(encodeURIComponent).join('/')}`;
}

/** Public singleton mapped from D1's snake_case site_config schema. */
export const getSitePublic = cache(async (): Promise<SitePublic> => {
  try {
    const db = await getD1Database();
    const row = await db
      .prepare(
        `SELECT
           site.site_name, site.site_subtitle, site.theme_color, site.footer_html, site.custom_html, site.icp,
           site.enable_registration, site.require_email_verification,
           site.enable_email_code_login,
           site.steam_login_enabled,
           site.enable_friend_apply, site.friend_apply_notice,
           site.enable_comments, site.comment_require_login,
           site.nsfw_mode,
           site.public_page_size, site.public_pagination_mode,
           site.seo_title, site.seo_description, site.seo_keywords,
           site.maintenance_mode, site.maintenance_message,
           logo.object_key AS logo_key, logo.public_url AS logo_public_url,
           favicon.object_key AS favicon_key, favicon.public_url AS favicon_public_url,
           home_background.object_key AS home_background_key,
           home_background.public_url AS home_background_public_url,
           login_background.object_key AS login_background_key,
           login_background.public_url AS login_background_public_url
         FROM site_config AS site
         LEFT JOIN media_assets AS logo ON logo.id = site.logo_media_id
         LEFT JOIN media_assets AS favicon ON favicon.id = site.favicon_media_id
         LEFT JOIN media_assets AS home_background ON home_background.id = site.home_background_media_id
         LEFT JOIN media_assets AS login_background ON login_background.id = site.login_background_media_id
         WHERE site.id = 1`,
      )
      .first<SiteRow>();
    if (!row) return FALLBACK_SITE;

    return {
      siteName: row.site_name,
      siteSubtitle: row.site_subtitle,
      logoUrl: mediaUrl(row.logo_key, row.logo_public_url),
      faviconUrl: mediaUrl(row.favicon_key, row.favicon_public_url),
      homeBgUrl: mediaUrl(row.home_background_key, row.home_background_public_url),
      loginBgUrl: mediaUrl(row.login_background_key, row.login_background_public_url),
      themeColor: row.theme_color,
      footerText: row.footer_html,
      customHtml: row.custom_html,
      icp: row.icp,
      enableRegister: toBoolean(row.enable_registration),
      enableEmailVerify: toBoolean(row.require_email_verification),
      enableEmailLogin: toBoolean(row.enable_email_code_login),
      steamLoginEnabled: toBoolean(row.steam_login_enabled),
      enableFriendApply: toBoolean(row.enable_friend_apply),
      friendApplyNotice: row.friend_apply_notice || '',
      enableComment: toBoolean(row.enable_comments),
      commentNeedLogin: toBoolean(row.comment_require_login),
      nsfwMode: row.nsfw_mode === 'BLOCK' || row.nsfw_mode === 'OFF' ? row.nsfw_mode : 'BLUR',
      publicPageSize: Math.min(60, Math.max(1, row.public_page_size || 15)),
      publicPaginationMode:
        row.public_pagination_mode === 'AJAX' || row.public_pagination_mode === 'LOAD_MORE'
          ? 'AJAX'
          : 'LINK',
      seoTitle: row.seo_title,
      seoDescription: row.seo_description,
      seoKeywords: row.seo_keywords,
      maintenanceMode: toBoolean(row.maintenance_mode),
      maintenanceMessage: row.maintenance_message,
    };
  } catch {
    return FALLBACK_SITE;
  }
});

export { getApprovedFriendLinks, listApprovedFriendLinks } from '@/lib/friend-links-repository';
export type { FriendLinkPublic } from '@/lib/friend-links-repository';

export interface MenuItemPublic {
  id: string;
  label: string;
  url: string;
  target: string;
  icon: string | null;
  parentId: string | null;
  sort: number;
}

interface MenuRow {
  id: string;
  label: string;
  link_type: string;
  url: string | null;
  target_blank: number;
  icon: string | null;
  parent_id: string | null;
  sort_order: number;
  category_slug: string | null;
  page_slug: string | null;
}

export async function getMenuItems(location: MenuLocation): Promise<MenuItemPublic[]> {
  try {
    const db = await getD1Database();
    const rows = await db
      .prepare(
        `SELECT item.id, item.label, item.link_type, item.url, item.target_blank,
                item.icon, item.parent_id, item.sort_order,
                category.slug AS category_slug, page.slug AS page_slug
         FROM menus AS menu
         JOIN menu_items AS item ON item.menu_id = menu.id
         LEFT JOIN categories AS category ON category.id = item.category_id
         LEFT JOIN pages AS page ON page.id = item.page_id
         WHERE menu.location = ?
         ORDER BY item.sort_order ASC, item.label COLLATE NOCASE ASC`,
      )
      .bind(location)
      .all<MenuRow>();

    return rows.results.map((row) => ({
      id: row.id,
      label: row.label,
      url:
        row.link_type === 'CATEGORY' && row.category_slug
          ? `/category/${row.category_slug}`
          : row.link_type === 'PAGE' && row.page_slug
            ? `/page/${row.page_slug}`
            : row.link_type === 'GROUP'
              ? '#'
              : row.url || '/',
      target: toBoolean(row.target_blank) ? '_blank' : '_self',
      icon: row.icon,
      parentId: row.parent_id,
      sort: row.sort_order,
    }));
  } catch {
    return [];
  }
}

interface CategoryRow {
  id: string;
  slug: string;
  name: string;
  content_type: PostType;
  description: string | null;
  cover_key: string | null;
  cover_public_url: string | null;
  post_count: number;
  sort_order: number;
}

export async function getCategoriesPublic(type?: PostType) {
  try {
    const db = await getD1Database();
    const query = type
      ? `SELECT category.id, category.slug, category.name, category.content_type,
                category.description, category.sort_order,
                cover.object_key AS cover_key, cover.public_url AS cover_public_url,
                COUNT(post.id) AS post_count
         FROM categories AS category
         LEFT JOIN media_assets AS cover ON cover.id = category.cover_media_id
         LEFT JOIN posts AS post ON post.category_id = category.id
           AND post.status = 'PUBLISHED' AND post.deleted_at IS NULL
         WHERE category.content_type = ?
         GROUP BY category.id
         ORDER BY category.sort_order ASC, category.name COLLATE NOCASE ASC`
      : `SELECT category.id, category.slug, category.name, category.content_type,
                category.description, category.sort_order,
                cover.object_key AS cover_key, cover.public_url AS cover_public_url,
                COUNT(post.id) AS post_count
         FROM categories AS category
         LEFT JOIN media_assets AS cover ON cover.id = category.cover_media_id
         LEFT JOIN posts AS post ON post.category_id = category.id
           AND post.status = 'PUBLISHED' AND post.deleted_at IS NULL
         GROUP BY category.id
         ORDER BY category.sort_order ASC, category.name COLLATE NOCASE ASC`;
    const rows = type
      ? await db.prepare(query).bind(type).all<CategoryRow>()
      : await db.prepare(query).all<CategoryRow>();
    return rows.results.map((row) => ({
      id: row.id,
      slug: row.slug,
      name: row.name,
      type: row.content_type,
      description: row.description,
      coverUrl: mediaUrl(row.cover_key, row.cover_public_url),
      _count: { posts: row.post_count },
      sort: row.sort_order,
    }));
  } catch {
    return [];
  }
}

export const getHotTags = cache(
  async (limit = 10): Promise<{ slug: string; name: string; count: number }[]> => {
    try {
      const db = await getD1Database();
      const rows = await db
        .prepare(
          `SELECT tag.slug, tag.name, COUNT(post_tag.post_id) AS count
         FROM tags AS tag
         JOIN post_tags AS post_tag ON post_tag.tag_id = tag.id
         JOIN posts AS post ON post.id = post_tag.post_id
           AND post.status = 'PUBLISHED' AND post.deleted_at IS NULL
         GROUP BY tag.id
         HAVING COUNT(post_tag.post_id) > 0
         ORDER BY count DESC, tag.name COLLATE NOCASE ASC
         LIMIT ?`,
        )
        .bind(Math.min(100, Math.max(1, limit)))
        .all<{ slug: string; name: string; count: number }>();
      return rows.results;
    } catch {
      return [];
    }
  },
);
