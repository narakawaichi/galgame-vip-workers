'use client';

import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { Search, Menu, ChevronDown } from 'lucide-react';
import { ThemeToggle } from '@/components/theme-toggle';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { cn } from '@/lib/utils';
import type { MenuItemPublic } from '@/lib/site';
import { SearchModal } from './search-modal';
import { MobileDrawer } from './mobile-drawer';
import { UserPopover } from './user-popover';
import { NotificationBell, type NotifPreview } from './notification-bell';
import { MediaImage } from './media-image';

interface SiteBrand {
  siteName: string;
  logoUrl: string | null;
}

interface CurrentUser {
  username: string;
  displayName: string;
  email?: string;
  avatarUrl: string | null;
  role: 'USER' | 'ADMIN' | 'SUPER_ADMIN';
}

export interface NotificationsBootstrap {
  unread: number;
  items: NotifPreview[];
}

function isMenuItemActive(item: MenuItemPublic, pathname: string) {
  if (item.url === '#') return false;
  return item.url === '/'
    ? pathname === '/'
    : pathname === item.url || pathname.startsWith(`${item.url}/`);
}

/**
 * 站点顶部导航（二次元动漫毛玻璃风格）。
 *
 *  - 桌面端：透明开局，滚动后变浅色磨砂，保留主色发光
 *  - 移动端：汉堡按钮打开右侧抽屉菜单（MobileDrawer）
 *  - 搜索：任何分辨率下都弹出居中 SearchModal（毛玻璃 + 彩虹描边）
 */
export function Header({
  site,
  menu,
  currentUser,
  notifications,
}: {
  site: SiteBrand;
  menu: MenuItemPublic[];
  currentUser: CurrentUser | null;
  /** 已登录用户的初始通知数据（SSR 预取，避免首屏 loading 闪烁）；未登录时不传 */
  notifications?: NotificationsBootstrap;
}) {
  const pathname = usePathname();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [openDesktopMenuId, setOpenDesktopMenuId] = useState<string | null>(null);
  const desktopMenuCloseTimer = useRef<number | null>(null);

  function clearDesktopMenuCloseTimer() {
    if (desktopMenuCloseTimer.current !== null) {
      window.clearTimeout(desktopMenuCloseTimer.current);
      desktopMenuCloseTimer.current = null;
    }
  }

  function scheduleDesktopMenuClose(id: string) {
    clearDesktopMenuCloseTimer();
    desktopMenuCloseTimer.current = window.setTimeout(() => {
      setOpenDesktopMenuId((openId) => (openId === id ? null : openId));
      desktopMenuCloseTimer.current = null;
    }, 180);
  }

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // 路径变化 → 抽屉 / 搜索弹窗自动关闭
  useEffect(() => {
    setDrawerOpen(false);
    setSearchOpen(false);
    setOpenDesktopMenuId(null);
  }, [pathname]);

  useEffect(
    () => () => {
      if (desktopMenuCloseTimer.current !== null) {
        window.clearTimeout(desktopMenuCloseTimer.current);
      }
    },
    [],
  );

  // 快捷键 Cmd/Ctrl+K 打开搜索
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const topItems = menu.filter((m) => !m.parentId);
  const childrenByParent = new Map<string, MenuItemPublic[]>();
  for (const item of menu) {
    if (!item.parentId) continue;
    const children = childrenByParent.get(item.parentId) ?? [];
    children.push(item);
    childrenByParent.set(item.parentId, children);
  }

  return (
    <>
      <header
        className={cn(
          // fixed —— 让顶部 hero 的背景图能延伸到导航条后面
          'fixed inset-x-0 top-0 z-50 transition-all duration-300',
          scrolled
            ? 'border-b border-border/40 bg-background/70 shadow-card-soft backdrop-blur-xl'
            : 'border-b border-transparent bg-transparent',
        )}
      >
        <div className="container flex h-16 items-center gap-4">
          <Link href="/" className="tappable flex shrink-0 items-center" aria-label={site.siteName}>
            {site.logoUrl ? (
              <MediaImage
                src={site.logoUrl}
                alt={site.siteName}
                className="h-10 w-auto max-w-none object-contain"
              />
            ) : (
              <span className="font-display text-base font-semibold text-white drop-shadow-sm">
                {site.siteName}
              </span>
            )}
          </Link>

          <nav className="ml-2 hidden flex-1 items-center gap-1 lg:flex">
            {topItems.map((it) => {
              const children = childrenByParent.get(it.id) ?? [];
              const hasChildren = children.length > 0;
              const active = hasChildren
                ? children.some((child) => isMenuItemActive(child, pathname))
                : isMenuItemActive(it, pathname);
              const itemClassName = cn(
                'tappable relative inline-flex items-center gap-1 rounded-full px-3.5 py-1.5 text-sm transition-colors',
                active
                  ? scrolled
                    ? 'text-primary'
                    : 'text-white'
                  : scrolled
                    ? 'text-foreground/70 hover:bg-foreground/5 hover:text-foreground'
                    : 'text-white/85 hover:bg-white/15 hover:text-white',
              );

              if (hasChildren) {
                return (
                  <Popover
                    key={it.id}
                    open={openDesktopMenuId === it.id}
                    onOpenChange={(nextOpen) => {
                      clearDesktopMenuCloseTimer();
                      setOpenDesktopMenuId(nextOpen ? it.id : null);
                    }}
                  >
                    <div
                      onMouseEnter={() => {
                        clearDesktopMenuCloseTimer();
                        setOpenDesktopMenuId(it.id);
                      }}
                      onMouseLeave={() => scheduleDesktopMenuClose(it.id)}
                    >
                      <PopoverTrigger asChild>
                        <button
                          type="button"
                          className={itemClassName}
                          aria-haspopup="menu"
                          aria-expanded={openDesktopMenuId === it.id}
                        >
                          {active && (
                            <span
                              aria-hidden
                              className={cn(
                                'absolute inset-0 -z-10 rounded-full',
                                scrolled
                                  ? 'bg-gradient-to-br from-fuji-400/20 via-sakura-300/20 to-matcha-300/15'
                                  : 'bg-white/20',
                              )}
                            />
                          )}
                          {it.label}
                          <ChevronDown className="h-3.5 w-3.5" aria-hidden />
                        </button>
                      </PopoverTrigger>
                    </div>

                    <PopoverContent
                      role="menu"
                      align="start"
                      sideOffset={10}
                      className="w-52 rounded-xl p-1.5"
                      onMouseEnter={clearDesktopMenuCloseTimer}
                      onMouseLeave={() => scheduleDesktopMenuClose(it.id)}
                    >
                      {children.map((child) => {
                        const childActive = isMenuItemActive(child, pathname);
                        return (
                          <Link
                            key={child.id}
                            href={child.url}
                            target={child.target}
                            role="menuitem"
                            onClick={() => setOpenDesktopMenuId(null)}
                            className={cn(
                              'tappable flex rounded-lg px-3 py-2 text-sm transition-colors',
                              childActive
                                ? 'bg-primary/10 font-medium text-primary'
                                : 'text-foreground/75 hover:bg-foreground/5 hover:text-foreground',
                            )}
                          >
                            {child.label}
                          </Link>
                        );
                      })}
                    </PopoverContent>
                  </Popover>
                );
              }

              return (
                <Link
                  key={it.id}
                  href={it.url}
                  target={it.target}
                  aria-current={active ? 'page' : undefined}
                  className={itemClassName}
                >
                  {active && (
                    <span
                      aria-hidden
                      className={cn(
                        'absolute inset-0 -z-10 rounded-full',
                        scrolled
                          ? 'bg-gradient-to-br from-fuji-400/20 via-sakura-300/20 to-matcha-300/15'
                          : 'bg-white/20',
                      )}
                    />
                  )}
                  {it.label}
                </Link>
              );
            })}
          </nav>

          <div className="ml-auto flex items-center gap-1.5">
            {/* 搜索：弹窗而非下拉 */}
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className={cn(
                'tappable hidden h-9 items-center gap-2 rounded-full px-3 text-xs backdrop-blur sm:inline-flex',
                scrolled
                  ? 'border border-border/40 bg-background/60 text-foreground/55 hover:bg-foreground/5'
                  : 'border border-white/25 bg-white/10 text-white/85 hover:bg-white/20',
              )}
              aria-label="搜索"
              title="搜索 (Ctrl/Cmd + K)"
            >
              <Search className="h-3.5 w-3.5" />
              <span className="hidden md:inline">搜索…</span>
              <kbd
                className={cn(
                  'hidden rounded border px-1 font-mono text-[10px] md:inline',
                  scrolled
                    ? 'border-border/60 bg-background/70'
                    : 'border-white/30 bg-white/15',
                )}
              >
                ⌘K
              </kbd>
            </button>
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="tappable grid h-9 w-9 place-items-center rounded-full text-foreground/70 hover:bg-foreground/5 hover:text-foreground sm:hidden"
              aria-label="搜索"
            >
              <Search className="h-4 w-4" />
            </button>

            <div className="hidden lg:block">
              <ThemeToggle />
            </div>

            {currentUser && notifications && (
              <NotificationBell
                initialUnread={notifications.unread}
                initialItems={notifications.items}
              />
            )}

            <UserPopover currentUser={currentUser} />

            {/* 移动端汉堡 */}
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="tappable grid h-9 w-9 place-items-center rounded-full text-foreground/70 hover:bg-foreground/5 lg:hidden"
              aria-label="打开菜单"
            >
              <Menu className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      <SearchModal open={searchOpen} onClose={() => setSearchOpen(false)} />
      <MobileDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        site={site}
        menu={menu}
        currentUser={currentUser}
      />
    </>
  );
}
