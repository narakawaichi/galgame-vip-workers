import { getAdminSiteConfig } from '@/lib/site-admin';
import { SeoClient } from './seo-client';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'SEO 设置' };

export default async function SettingsSeoPage() {
  const cfg = await getAdminSiteConfig();
  return (
    <SeoClient
      initial={{
        seoTitle: cfg.seoTitle,
        seoDescription: cfg.seoDescription,
        seoKeywords: cfg.seoKeywords,
      }}
    />
  );
}
