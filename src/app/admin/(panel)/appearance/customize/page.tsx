import { permanentRedirect } from 'next/navigation';

/**
 * 旧入口：/admin/appearance/customize 已拆成「设置」一级菜单下的 4 个子页。
 * 此处保留路由做 301 跳转，避免书签 / 链接失效。
 *
 * 大杂烩 customize-client.tsx 已被 settings/{general,reading,seo,oauth} 替代。
 */
export default function LegacyCustomizeRedirect() {
  permanentRedirect('/admin/settings/general');
}
