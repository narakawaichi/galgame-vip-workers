import { ReactNode } from 'react';
import { Header, type NotificationsBootstrap } from './header';
import { Footer } from './footer';
import { RouteProgress } from './route-progress';
import { FloatingDock } from './floating-dock';
import { CustomHtmlInject } from './custom-html-inject';
import { MaintenancePage } from './maintenance-page';
import { MobileBottomNav } from './mobile-bottom-nav';
import { getMenuItems, getSitePublic } from '@/lib/site';
import { listApprovedFriendLinks } from '@/lib/friend-links-repository';
import { getCurrentUser } from '@/lib/auth/session';
import { getD1Database } from '@/lib/cloudflare/runtime';
import { cn } from '@/lib/utils';

/**
 * 公共前台 SiteShell（二次元动漫毛玻璃风格）。
 *
 *  - .public-shell-bg：仅前台启用的渐变 + 米纸底色；后台面板不受影响
 *  - 樱花粒子层 `.sakura-fall`：固定在背景，永不拦截交互
 *  - RouteProgress：顶部 1s 循环进度条
 *  - FloatingDock：右下角悬浮工具栏
 *  - 每个页面在 `<main>` 内部自带 `<PageHero>` 横幅，**不再有全站 hero 背景**
 */
export async function SiteShell({ children }: { children: ReactNode }) {
  const [site, primaryMenu, footerMenu, mobileMenu, me, friends] = await Promise.all([
    getSitePublic(),
    getMenuItems('PRIMARY'),
    getMenuItems('FOOTER'),
    getMenuItems('MOBILE'),
    getCurrentUser(),
    listApprovedFriendLinks(12),
  ]);

  const hasMobileNav = mobileMenu.length > 0;

  // 维护模式：访客 + 普通用户一律看到维护页；只有 ADMIN+ 仍可正常浏览前台
  // （后台 admin 路由不通过 SiteShell 渲染，因此后台不受影响）
  const isAdminOrSuper = me?.role === 'ADMIN' || me?.role === 'SUPER_ADMIN';
  if (site.maintenanceMode && !isAdminOrSuper) {
    return <MaintenancePage siteName={site.siteName} message={site.maintenanceMessage} />;
  }

  // 已登录用户：预取全部管理员通知（首屏 badge 与弹窗保持一致）。
  // 通知是全站广播，read_at 来自当前用户独立的 notification_reads 记录。
  let notifications: NotificationsBootstrap | undefined;
  if (me) {
    try {
      const db = await getD1Database();
      const result = await db
        .prepare(
          `SELECT n.id, n.type, n.title, n.body, n.link, n.created_at,
                  n.updated_at, r.read_at
           FROM notifications AS n
           LEFT JOIN notification_reads AS r
             ON r.notification_id = n.id AND r.user_id = ?
           WHERE n.type = 'SYSTEM'
           ORDER BY n.created_at DESC`,
        )
        .bind(me.id)
        .all<{
          id: string;
          type: string;
          title: string;
          body: string | null;
          link: string | null;
          read_at: string | null;
          created_at: string;
          updated_at: string;
        }>();
      notifications = {
        unread: result.results.filter((item) => !item.read_at).length,
        items: result.results.map((item) => ({
          id: item.id,
          type: 'SYSTEM',
          title: item.title,
          body: item.body,
          link: item.link,
          read: !!item.read_at,
          createdAt: item.created_at,
        })),
      };
    } catch {
      notifications = undefined;
    }
  }

  return (
    <div className="public-shell-bg relative flex min-h-screen flex-col">
        {/* 樱花粒子（不吸收点击） */}
        <div aria-hidden className="sakura-fall" />

        <RouteProgress />
        <Header
          site={{ siteName: site.siteName, logoUrl: site.logoUrl }}
          menu={primaryMenu}
          currentUser={
            me
              ? {
                  username: me.username,
                  displayName: me.displayName,
                  email: me.email,
                  avatarUrl: me.avatarUrl,
                  role: me.role,
                }
              : null
          }
          notifications={notifications}
        />
        <main
          className={cn(
            'page-enter relative flex-1',
            // 底部导航存在时，给 <main> 留移动端安全距离（只在 <lg 生效）
            hasMobileNav && 'pb-[calc(theme(spacing.16)+env(safe-area-inset-bottom))] lg:pb-0',
          )}
        >
          {children}
        </main>
        <Footer
          siteName={site.siteName}
          siteSubtitle={site.siteSubtitle}
          logoUrl={site.logoUrl}
          footerText={site.footerText}
          icp={site.icp}
          menu={footerMenu}
          friends={friends}
        />
        {/* 配置了移动端底部 nav 时，悬浮 dock 在 <lg 屏幕上往上移一格避让；>=lg 不变 */}
        <FloatingDock liftAboveMobileNav={hasMobileNav} />
        {site.customHtml ? <CustomHtmlInject html={site.customHtml} /> : null}
        {hasMobileNav && <MobileBottomNav items={mobileMenu} />}
    </div>
  );
}
