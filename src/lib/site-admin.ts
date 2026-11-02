import { getD1Database, toBoolean } from '@/lib/cloudflare/runtime';
import { resolveImageMediaId } from '@/lib/media-repository';

export interface AdminSiteConfig {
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
  enableFriendApply: boolean;
  friendApplyNotice: string;
  enableComment: boolean;
  commentNeedLogin: boolean;
  commentAuditMode: 'AUTO' | 'MANUAL';
  nsfwMode: 'BLUR' | 'BLOCK' | 'OFF';
  publicPageSize: number;
  publicPaginationMode: 'LINK' | 'AJAX';
  seoTitle: string;
  seoDescription: string;
  seoKeywords: string;
  steamLoginEnabled: boolean;
  maintenanceMode: boolean;
  maintenanceMessage: string | null;
}

export interface AdminSiteConfigPatch {
  siteName?: string;
  siteSubtitle?: string;
  logoUrl?: string | null;
  faviconUrl?: string | null;
  homeBgUrl?: string | null;
  loginBgUrl?: string | null;
  themeColor?: string;
  footerText?: string | null;
  customHtml?: string | null;
  icp?: string | null;
  enableRegister?: boolean;
  enableEmailVerify?: boolean;
  enableEmailLogin?: boolean;
  enableFriendApply?: boolean;
  friendApplyNotice?: string;
  enableComment?: boolean;
  commentNeedLogin?: boolean;
  commentAuditMode?: 'AUTO' | 'MANUAL';
  nsfwMode?: 'BLUR' | 'BLOCK' | 'OFF';
  publicPageSize?: number;
  publicPaginationMode?: 'LINK' | 'AJAX';
  seoTitle?: string;
  seoDescription?: string;
  seoKeywords?: string;
  steamLoginEnabled?: boolean;
  maintenanceMode?: boolean;
  maintenanceMessage?: string | null;
}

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
  enable_friend_apply: number;
  friend_apply_notice: string;
  enable_comments: number;
  comment_require_login: number;
  comment_audit_mode: string;
  nsfw_mode: string;
  public_page_size: number;
  public_pagination_mode: string;
  seo_title: string;
  seo_description: string;
  seo_keywords: string;
  steam_login_enabled: number;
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
  return key ? `/media/${key.split('/').map(encodeURIComponent).join('/')}` : null;
}

function mapConfig(row: SiteRow): AdminSiteConfig {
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
    enableFriendApply: toBoolean(row.enable_friend_apply),
    friendApplyNotice: row.friend_apply_notice || '',
    enableComment: toBoolean(row.enable_comments),
    commentNeedLogin: toBoolean(row.comment_require_login),
    commentAuditMode: row.comment_audit_mode === 'MANUAL' ? 'MANUAL' : 'AUTO',
    nsfwMode: row.nsfw_mode === 'BLOCK' || row.nsfw_mode === 'OFF' ? row.nsfw_mode : 'BLUR',
    publicPageSize: Math.min(60, Math.max(1, row.public_page_size || 15)),
    publicPaginationMode:
      row.public_pagination_mode === 'LOAD_MORE' || row.public_pagination_mode === 'AJAX'
        ? 'AJAX'
        : 'LINK',
    seoTitle: row.seo_title,
    seoDescription: row.seo_description,
    seoKeywords: row.seo_keywords,
    steamLoginEnabled: toBoolean(row.steam_login_enabled),
    maintenanceMode: toBoolean(row.maintenance_mode),
    maintenanceMessage: row.maintenance_message,
  };
}

async function readRow(): Promise<SiteRow> {
  const db = await getD1Database();
  await db.prepare('INSERT OR IGNORE INTO site_config (id) VALUES (1)').run();
  const row = await db
    .prepare(
      `SELECT
         site.site_name, site.site_subtitle, site.theme_color, site.footer_html, site.custom_html, site.icp,
         site.enable_registration, site.require_email_verification,
         site.enable_email_code_login,
         site.enable_friend_apply, site.friend_apply_notice,
         site.enable_comments, site.comment_require_login, site.comment_audit_mode,
         site.nsfw_mode,
         site.public_page_size, site.public_pagination_mode,
         site.seo_title, site.seo_description, site.seo_keywords,
         site.steam_login_enabled, site.maintenance_mode, site.maintenance_message,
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
  if (!row) throw new Error('无法读取站点配置');
  return row;
}

export async function getAdminSiteConfig(): Promise<AdminSiteConfig> {
  return mapConfig(await readRow());
}

async function resolveMedia(value: string | null, fieldName: string): Promise<string | null> {
  if (value === null) return null;
  try {
    return await resolveImageMediaId(value);
  } catch (error) {
    const message = error instanceof Error ? error.message : '图片 URL 无效';
    throw new Error(`${fieldName} ${message}`);
  }
}

/** Persists the singleton configuration using D1 column names. */
export async function updateAdminSiteConfig(patch: AdminSiteConfigPatch): Promise<AdminSiteConfig> {
  const set: string[] = [];
  const values: (string | number | null)[] = [];
  const assign = (column: string, value: string | number | null) => {
    set.push(`${column} = ?`);
    values.push(value);
  };

  if (patch.siteName !== undefined) assign('site_name', patch.siteName);
  if (patch.siteSubtitle !== undefined) assign('site_subtitle', patch.siteSubtitle);
  if (patch.themeColor !== undefined) assign('theme_color', patch.themeColor);
  if (patch.footerText !== undefined) assign('footer_html', patch.footerText);
  if (patch.customHtml !== undefined) assign('custom_html', patch.customHtml);
  if (patch.icp !== undefined) assign('icp', patch.icp);
  if (patch.enableRegister !== undefined)
    assign('enable_registration', patch.enableRegister ? 1 : 0);
  if (patch.enableEmailVerify !== undefined)
    assign('require_email_verification', patch.enableEmailVerify ? 1 : 0);
  if (patch.enableEmailLogin !== undefined)
    assign('enable_email_code_login', patch.enableEmailLogin ? 1 : 0);
  if (patch.enableFriendApply !== undefined)
    assign('enable_friend_apply', patch.enableFriendApply ? 1 : 0);
  if (patch.friendApplyNotice !== undefined) assign('friend_apply_notice', patch.friendApplyNotice);
  if (patch.enableComment !== undefined) assign('enable_comments', patch.enableComment ? 1 : 0);
  if (patch.commentNeedLogin !== undefined)
    assign('comment_require_login', patch.commentNeedLogin ? 1 : 0);
  if (patch.commentAuditMode !== undefined) assign('comment_audit_mode', patch.commentAuditMode);
  if (patch.nsfwMode !== undefined) assign('nsfw_mode', patch.nsfwMode);
  if (patch.publicPageSize !== undefined) assign('public_page_size', patch.publicPageSize);
  if (patch.publicPaginationMode !== undefined)
    assign('public_pagination_mode', patch.publicPaginationMode === 'AJAX' ? 'LOAD_MORE' : 'LINK');
  if (patch.seoTitle !== undefined) assign('seo_title', patch.seoTitle);
  if (patch.seoDescription !== undefined) assign('seo_description', patch.seoDescription);
  if (patch.seoKeywords !== undefined) assign('seo_keywords', patch.seoKeywords);
  if (patch.steamLoginEnabled !== undefined)
    assign('steam_login_enabled', patch.steamLoginEnabled ? 1 : 0);
  if (patch.maintenanceMode !== undefined)
    assign('maintenance_mode', patch.maintenanceMode ? 1 : 0);
  if (patch.maintenanceMessage !== undefined)
    assign('maintenance_message', patch.maintenanceMessage);

  if (patch.logoUrl !== undefined)
    assign('logo_media_id', await resolveMedia(patch.logoUrl, 'Logo'));
  if (patch.faviconUrl !== undefined)
    assign('favicon_media_id', await resolveMedia(patch.faviconUrl, 'Favicon'));
  if (patch.homeBgUrl !== undefined)
    assign('home_background_media_id', await resolveMedia(patch.homeBgUrl, '首页背景图'));
  if (patch.loginBgUrl !== undefined)
    assign('login_background_media_id', await resolveMedia(patch.loginBgUrl, '登录页背景图'));

  const db = await getD1Database();
  await db.prepare('INSERT OR IGNORE INTO site_config (id) VALUES (1)').run();
  if (set.length > 0) {
    assign('updated_at', new Date().toISOString());
    await db
      .prepare(`UPDATE site_config SET ${set.join(', ')} WHERE id = 1`)
      .bind(...values)
      .run();
  }
  return getAdminSiteConfig();
}
