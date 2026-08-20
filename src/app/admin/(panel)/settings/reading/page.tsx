import { getAdminSiteConfig } from '@/lib/site-admin';
import { ReadingClient } from './reading-client';

export const dynamic = 'force-dynamic';
export const metadata = { title: '阅读与评论' };

export default async function SettingsReadingPage() {
  const cfg = await getAdminSiteConfig();
  return (
    <ReadingClient
      initial={{
        enableComment: cfg.enableComment,
        commentNeedLogin: cfg.commentNeedLogin,
        commentAuditMode: cfg.commentAuditMode,
        nsfwMode: cfg.nsfwMode,
        publicPageSize: cfg.publicPageSize,
        publicPaginationMode: cfg.publicPaginationMode,
      }}
    />
  );
}
