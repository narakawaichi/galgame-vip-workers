import { redirect } from 'next/navigation';
import { SiteShell } from '@/components/public/site-shell';
import { UserCenterShell } from '@/components/public/user-center-shell';
import { getCurrentUser } from '@/lib/auth/session';
import { getSitePublic } from '@/lib/site';
import { getD1Database } from '@/lib/cloudflare/runtime';

/**
 * 用 zh-CN 短日期格式输出，但故意只用 UTC 字段拼接。
 *
 * 不直接用 `toLocaleDateString('zh-CN')`：Node 默认 ICU 数据可能不完整，SSR 输出
 * 与浏览器 hydrate 时的 zh-CN 输出会不一致（"2025/1/2" vs "2025/01/02" 等），
 * 触发 React #418 hydration mismatch，把整棵子树重渲，导致 Steam 库封面闪没。
 */
function formatJoinedAt(value: string): string {
  const d = new Date(value);
  const y = d.getUTCFullYear();
  const m = d.getUTCMonth() + 1;
  const day = d.getUTCDate();
  return `${y}/${m}/${day}`;
}

export default async function UserCenterLayout({ children }: { children: React.ReactNode }) {
  const me = await getCurrentUser();
  if (!me) redirect('/login?redirect=/user');

  // banner 头扩展字段 + 站点主题色
  // 未读数已由顶栏 NotificationBell（SiteShell 预取）维护，此处不再重复
  const db = await getD1Database();
  const [extra, site] = await Promise.all([
    db
      .prepare(
        `SELECT
           user.numeric_id,
           user.created_at
         FROM users AS user
         WHERE user.id = ?`,
      )
      .bind(me.id)
      .first<{
        numeric_id: number;
        created_at: string;
      }>(),
    getSitePublic(),
  ]);

  return (
    <SiteShell>
      <UserCenterShell
        user={{
          username: me.username,
          displayName: me.displayName,
          avatarUrl: me.avatarUrl,
          bannerUrl: me.bannerUrl,
          bio: me.bio,
          role: me.role,
          email: me.email,
          numericId: extra?.numeric_id ?? 0,
          joinedAtLabel: formatJoinedAt(extra?.created_at ?? new Date().toISOString()),
        }}
        themeColor={site.themeColor}
      >
        {children}
      </UserCenterShell>
    </SiteShell>
  );
}
