import { permanentRedirect } from 'next/navigation';

/**
 * 旧入口：/admin/seo
 * 历史上 SEO 配置存在于「站点配置」页，后又拆到 /admin/settings/seo。
 * 这里直接 301 跳到新地址，避免旧书签先跳到 customize 再跳到 general 的双重重定向。
 */
export default function LegacySeoRedirect() {
  permanentRedirect('/admin/settings/seo');
}
