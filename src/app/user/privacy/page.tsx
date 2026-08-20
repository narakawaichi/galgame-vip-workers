import { PrivacyClient } from './privacy-client';
import { getCurrentUser } from '@/lib/auth/session';

export const metadata = { title: '隐私设置' };

export default async function PrivacyPage() {
  const me = await getCurrentUser();
  if (!me) return null;

  return <PrivacyClient initialAllowNsfw={me.allowNsfw} />;
}
