/**
 * 站内 URL 生成工具集中地。
 *
 * - 文章详情：/[numericId].html  （GAME / PHOTO 统一）
 * - 独立页面：/page/[slug]
 * - 作者主页：/author/[username]
 * - 用户中心：/user/...
 *
 * URL 格式由本模块统一管理，避免散落在组件里产生不一致。
 */

/** 生成文章详情 URL（如 `/1.html`） */
export function postUrl(numericId: number | string): string {
  return `/${numericId}.html`;
}

/** 生成独立页面 URL（如 `/page/about`） */
export function pageUrl(slug: string): string {
  return `/page/${slug}`;
}

/** 作者公开主页 URL（如 `/author/82719519`） */
export function authorUrl(username: string): string {
  return `/author/${encodeURIComponent(username)}`;
}

/** 当前用户中心首页（替代旧的 /u/me） */
export const USER_CENTER = '/user';
