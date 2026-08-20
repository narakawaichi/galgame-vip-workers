'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/utils';
import type { MenuItemPublic } from '@/lib/site';
import { MenuIcon } from './menu-icon';

interface Props {
  items: MenuItemPublic[];
}

/**
 * 移动端底部固定导航栏（类似 App 的 TabBar）。
 *
 *  - 数据源：后台「外观 → 菜单管理 → 移动端菜单」管理员自主配置
 *      · 项数任意（常见 3~5 项；>5 会横向挤压，建议 ≤5）
 *      · icon 字段支持两种写法：① 完整 SVG 代码（推荐，最灵活）② lucide 名（如 "home"）
 *      · 未配置则不渲染（隐藏底部栏，避免站空占位）
 *  - 显示条件：仅 `lg:` 以下（<1024px）显示；桌面端顶部导航已覆盖需求
 *  - 当前路径高亮：精确 pathname 匹配；`/` 仅在 pathname==='/' 时高亮
 *  - safe-area：`pb-[env(safe-area-inset-bottom)]` 兼容 iPhone 全面屏底部横条
 *
 * 搭配：`SiteShell` 的 `<main>` 在移动端会额外加底部 padding，
 *       避免内容被固定栏遮住。
 */
export function MobileBottomNav({ items }: Props) {
  const pathname = usePathname();
  if (!items || items.length === 0) return null;

  // sort 已由 getMenuItems 在 server 侧倒序排；>5 项时为了避免挤压做简单截断
  const visible = items.slice(0, 5);

  return (
    <nav
      aria-label="移动端底部导航"
      className={cn(
        'fixed inset-x-0 bottom-0 z-40 border-t border-border/60 bg-card/95 backdrop-blur-xl',
        'pb-[env(safe-area-inset-bottom)] shadow-[0_-6px_20px_-12px_rgba(0,0,0,0.25)]',
        'lg:hidden',
      )}
    >
      <ul className={cn('mx-auto grid max-w-screen-sm', gridColsFor(visible.length))}>
        {visible.map((it) => {
          const active = isActive(pathname, it.url);
          return (
            <li key={it.id}>
              <Link
                href={it.url}
                target={it.target === '_blank' ? '_blank' : undefined}
                rel={it.target === '_blank' ? 'noopener noreferrer' : undefined}
                className={cn(
                  'group flex h-14 flex-col items-center justify-center gap-0.5 px-1 text-[10.5px] transition',
                  active
                    ? 'text-primary'
                    : 'text-foreground/65 hover:text-foreground',
                )}
              >
                <span
                  className={cn(
                    'grid h-7 w-7 place-items-center rounded-xl transition',
                    active && 'bg-primary/12',
                  )}
                >
                  <MenuIcon
                    icon={it.icon}
                    className={cn(
                      'h-5 w-5 transition',
                      active && 'scale-110',
                    )}
                  />
                </span>
                <span className="truncate leading-tight">{it.label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/** 根据 item 数量返回 tailwind 的 grid-cols 类名（3/4/5 列居多） */
function gridColsFor(n: number): string {
  switch (n) {
    case 1:
      return 'grid-cols-1';
    case 2:
      return 'grid-cols-2';
    case 3:
      return 'grid-cols-3';
    case 4:
      return 'grid-cols-4';
    default:
      return 'grid-cols-5';
  }
}

/**
 * 路径是否为"当前激活"的判断：
 *   - 外链（http(s)://）永远不激活
 *   - 首页 "/" 必须完全匹配（避免所有路径都高亮首页）
 *   - 其它路径走前缀匹配（`/photo` 会高亮 `/photo/123`）
 */
function isActive(pathname: string | null, url: string): boolean {
  if (!pathname) return false;
  if (/^https?:\/\//i.test(url)) return false;
  if (url === '/') return pathname === '/';
  return pathname === url || pathname.startsWith(`${url}/`);
}
