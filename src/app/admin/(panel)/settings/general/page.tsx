import { getAdminSiteConfig } from '@/lib/site-admin';
import { GeneralClient } from './general-client';

export const dynamic = 'force-dynamic';
export const metadata = { title: '常规设置' };

/**
 * 设置 → 常规：站点品牌 / 背景图 / 页脚。
 * 数据来源同 customize 旧页面（siteConfig 单行表 id=1）。
 */
export default async function SettingsGeneralPage() {
  const cfg = await getAdminSiteConfig();
  return (
    <GeneralClient
      initial={{
        siteName: cfg.siteName,
        siteSubtitle: cfg.siteSubtitle,
        logoUrl: cfg.logoUrl ?? '',
        faviconUrl: cfg.faviconUrl ?? '',
        homeBgUrl: cfg.homeBgUrl ?? '',
        loginBgUrl: cfg.loginBgUrl ?? '',
        themeColor: cfg.themeColor,
        footerText: cfg.footerText ?? '',
        customHtml: cfg.customHtml ?? '',
        icp: cfg.icp ?? '',
        maintenanceMode: cfg.maintenanceMode,
        maintenanceMessage: cfg.maintenanceMessage ?? '',
      }}
    />
  );
}
