import { getMailConfigForAdmin } from '@/lib/mail';
import { MailClient } from './mail-client';

export const dynamic = 'force-dynamic';
export const metadata = { title: '邮件配置' };

export default async function MailConfigPage() {
  const cfg = await getMailConfigForAdmin();
  return <MailClient initial={cfg} />;
}
