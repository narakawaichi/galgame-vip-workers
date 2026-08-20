'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  X,
  Home,
  Gamepad2,
  Image as ImageIcon,
  Sparkles,
  User as UserIcon,
  LogIn,
  ChevronDown,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import type { MenuItemPublic } from '@/lib/site';
import { MediaImage } from './media-image';
import { MenuIcon } from './menu-icon';
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet';
import { ThemeToggle } from '@/components/theme-toggle';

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

interface Props {
  open: boolean;
  onClose: () => void;
  site: SiteBrand;
  menu: MenuItemPublic[];
  currentUser: CurrentUser | null;
}

/** URL → 对应图标的兜底映射；没命中也没关系 */
const ICON_MAP: Record<string, typeof Home> = {
  '/': Home,
  '/games': Gamepad2,
  '/photos': ImageIcon,
  '/search': Sparkles,
};

function isMenuItemActive(item: MenuItemPublic, pathname: string) {
  if (item.url === '#') return false;
  return item.url === '/'
    ? pathname === '/'
    : pathname === item.url || pathname.startsWith(`${item.url}/`);
}

/**
 * 移动端抽屉式菜单（二次元动漫风格）
 *  - 从右侧滑入
 *  - 顶部显示站点信息 + 用户信息
 *  - 中部显示菜单项（大按钮卡片，点击后淡出）
 *  - 底部显示登录 / 进入用户中心
 */
export function MobileDrawer({ open, onClose, site, menu, currentUser }: Props) {
  const pathname = usePathname();
  const [expandedIds, setExpandedIds] = useState<string[]>([]);

  // 路径变化 → 自动关闭
  useEffect(() => {
    onClose();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);

  const topItems = useMemo(() => menu.filter((m) => !m.parentId), [menu]);
  const childrenByParent = useMemo(() => {
    const result = new Map<string, MenuItemPublic[]>();
    for (const item of menu) {
      if (!item.parentId) continue;
      const children = result.get(item.parentId) ?? [];
      children.push(item);
      result.set(item.parentId, children);
    }
    return result;
  }, [menu]);

  useEffect(() => {
    if (!open) return;
    setExpandedIds(
      topItems
        .filter((item) =>
          (childrenByParent.get(item.id) ?? []).some((child) =>
            isMenuItemActive(child, pathname),
          ),
        )
        .map((item) => item.id),
    );
  }, [childrenByParent, open, pathname, topItems]);

  return (
    <Sheet open={open} onOpenChange={(nextOpen) => !nextOpen && onClose()}>
      <SheetContent
        side="right"
        showClose={false}
        className="w-[82%] max-w-sm gap-0 overflow-hidden p-0 lg:hidden"
      >
        <SheetTitle className="sr-only">导航菜单</SheetTitle>
        <SheetDescription className="sr-only">
          浏览站点导航、账户和内容分类
        </SheetDescription>
        {/* 顶部 */}
        <div className="flex items-center justify-between gap-3 border-b border-border/40 px-5 py-4">
          <Link href="/" onClick={onClose} aria-label={site.siteName} className="shrink-0">
            {site.logoUrl ? (
              <MediaImage
                src={site.logoUrl}
                alt={site.siteName}
                className="h-10 w-auto max-w-none object-contain"
              />
            ) : (
              <span className="font-display text-base font-semibold text-foreground">{site.siteName}</span>
            )}
          </Link>
          <button
            type="button"
            onClick={onClose}
            className="grid h-9 w-9 place-items-center rounded-full text-foreground/65 hover:bg-foreground/5"
            aria-label="关闭"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* 用户卡片 */}
        <div className="px-4 pt-4">
          {currentUser ? (
            <Link
              href={currentUser.role === 'USER' ? '/user' : '/admin/dashboard'}
              className="flex items-center gap-3 rounded-2xl border border-border/60 bg-background px-3 py-3 transition-colors hover:bg-foreground/5"
            >
              {currentUser.avatarUrl ? (
                <MediaImage
                  src={currentUser.avatarUrl}
                  alt={currentUser.displayName}
                  className="h-11 w-11 rounded-full object-cover ring-1 ring-border/40"
                />
              ) : (
                <span className="grid h-11 w-11 place-items-center rounded-full bg-fuji-100 text-fuji-700 dark:bg-sumi-700 dark:text-fuji-200">
                  {currentUser.displayName.slice(0, 1)}
                </span>
              )}
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-medium">{currentUser.displayName}</div>
                <div className="text-[11px] text-foreground/55">@{currentUser.username}</div>
              </div>
              <UserIcon className="h-4 w-4 text-foreground/40" />
            </Link>
          ) : (
            <Link
              href="/login"
              className="flex items-center justify-center gap-2 rounded-2xl bg-primary px-4 py-3 text-sm font-medium text-primary-foreground shadow-glow-fuji"
            >
              <LogIn className="h-4 w-4" />
              登录 / 注册
            </Link>
          )}
        </div>

        {/* 菜单：菜单项的 icon 字段（SVG / lucide 名）优先；未填则按 URL 推断 lucide */}
        <nav className="flex-1 space-y-1 overflow-y-auto p-4">
          {topItems.map((it) => {
            const FallbackIcon = ICON_MAP[it.url] ?? Sparkles;
            const children = childrenByParent.get(it.id) ?? [];
            const hasChildren = children.length > 0;
            const active = hasChildren
              ? children.some((child) => isMenuItemActive(child, pathname))
              : isMenuItemActive(it, pathname);

            if (hasChildren) {
              const expanded = expandedIds.includes(it.id);
              const subMenuId = `mobile-menu-${it.id}`;
              return (
                <div key={it.id} className="space-y-1">
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedIds((ids) =>
                        ids.includes(it.id)
                          ? ids.filter((id) => id !== it.id)
                          : [...ids, it.id],
                      )
                    }
                    className={cn(
                      'flex w-full items-center gap-3 rounded-2xl px-4 py-3 text-left text-sm transition',
                      active
                        ? 'bg-primary/10 text-primary'
                        : 'text-foreground/75 hover:bg-foreground/5',
                    )}
                    aria-expanded={expanded}
                    aria-controls={subMenuId}
                  >
                    <MenuIcon
                      icon={it.icon}
                      fallback={FallbackIcon}
                      className="h-4 w-4 shrink-0"
                    />
                    <span className="flex-1">{it.label}</span>
                    <ChevronDown
                      className={cn(
                        'h-4 w-4 shrink-0 transition-transform duration-200',
                        expanded && 'rotate-180',
                      )}
                      aria-hidden
                    />
                  </button>

                  {expanded && (
                    <div
                      id={subMenuId}
                      className="animate-in fade-in-0 slide-in-from-top-1 ml-6 space-y-1 border-l border-border/50 py-1 pl-3 duration-200"
                    >
                      {children.map((child) => {
                        const ChildIcon = ICON_MAP[child.url] ?? Sparkles;
                        const childActive = isMenuItemActive(child, pathname);
                        return (
                          <Link
                            key={child.id}
                            href={child.url}
                            target={child.target}
                            aria-current={childActive ? 'page' : undefined}
                            className={cn(
                              'flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition',
                              childActive
                                ? 'bg-primary/10 text-primary'
                                : 'text-foreground/70 hover:bg-foreground/5 hover:text-foreground',
                            )}
                          >
                            <MenuIcon
                              icon={child.icon}
                              fallback={ChildIcon}
                              className="h-3.5 w-3.5 shrink-0"
                            />
                            <span>{child.label}</span>
                          </Link>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            }

            return (
              <Link
                key={it.id}
                href={it.url}
                target={it.target}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'flex items-center gap-3 rounded-2xl px-4 py-3 text-sm transition',
                  active
                    ? 'bg-primary/10 text-primary'
                    : 'text-foreground/75 hover:bg-foreground/5',
                )}
              >
                <MenuIcon
                  icon={it.icon}
                  fallback={FallbackIcon}
                  className="h-4 w-4 shrink-0"
                />
                <span className="flex-1">{it.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="flex items-center justify-between border-t border-border/40 px-5 py-3">
          <span className="text-xs font-medium text-foreground/60">主题</span>
          <ThemeToggle />
        </div>

        {/* 底部装饰条 */}
        <div className="border-t border-border/40 px-5 py-3 text-center text-[10px] text-foreground/40">
          栞 Shiori · 把值得纪念的瞬间都夹好
        </div>
      </SheetContent>
    </Sheet>
  );
}
