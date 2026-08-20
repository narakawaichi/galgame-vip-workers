'use client';

/**
 * 后台侧边栏（两级手风琴 · 可折叠 · 移动端复用）
 *
 * 本组件只负责「渲染」：
 *   - 菜单结构由 MENU_SECTIONS 集中定义（运营分段内为分组或单项；分组下挂二级页面）
 *   - 折叠状态 / 展开组 / 退出登录 都由 props 注入，状态提升到 AdminShell
 *   - 因此同一个组件可同时用于「桌面常驻侧栏」和「移动端抽屉」，只要切换 props 即可
 *
 * UI 约定：
 *   - 展开宽度 256px（w-64），折叠宽度 56px（w-14）
 *   - 折叠模式下只显示图标，点击顶级分组 = 展开侧栏 + 自动打开该组
 *   - 当前路径会自动展开所在组；用户手动折叠/展开的状态会覆盖自动态
 */

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import {
  LayoutDashboard,
  FileText,
  Tags,
  Tag,
  ImageIcon,
  MessageSquare,
  Users,
  Menu as MenuIcon,
  Palette,
  Layers,
  Gamepad2,
  ScrollText,
  LogOut,
  Settings2,
  ExternalLink,
  ChevronDown,
  PanelLeftClose,
  PanelLeftOpen,
  X,
  FolderKanban,
  Sliders,
  BookOpen,
  Search,
  KeyRound,
  Mail,
  Bell,
  ShieldCheck,
  Sun,
  Moon,
  Monitor,
  Link as LinkIcon,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { ThemeToggle } from '@/components/theme-toggle';
import { useTheme } from '@/components/theme-provider';
import { toast } from 'sonner';
import { apiPost, ApiError } from '@/lib/fetcher';

// ────────────────────────── 菜单数据 ──────────────────────────

type IconType = typeof FileText;

interface MenuSingle {
  type: 'single';
  key: string;
  href: string;
  label: string;
  Icon: IconType;
  superOnly?: boolean;
}

interface MenuItem {
  href: string;
  label: string;
  Icon: IconType;
  superOnly?: boolean;
}

interface MenuGroup {
  type: 'group';
  key: string;
  label: string;
  Icon: IconType;
  items: MenuItem[];
}

type MenuNode = MenuSingle | MenuGroup;

interface MenuSection {
  key: string;
  label: string;
  items: MenuNode[];
}

/**
 * 后台菜单只暴露博客运营需要的模块。D1、R2、KV 等 Cloudflare 资源由 Wrangler
 * 绑定管理，不在后台重复提供传统服务器配置或维护页面。
 */
export const MENU_SECTIONS: MenuSection[] = [
  {
    key: 'workspace',
    label: '工作台',
    items: [
      {
        type: 'single',
        key: 'dashboard',
        href: '/admin/dashboard',
        label: '仪表盘',
        Icon: LayoutDashboard,
      },
    ],
  },
  {
    key: 'content',
    label: '内容与资源',
    items: [
      {
        type: 'group',
        key: 'content',
        label: '内容管理',
        Icon: FolderKanban,
        items: [
          { href: '/admin/posts', label: '所有文章', Icon: FileText },
          { href: '/admin/pages', label: '独立页面', Icon: ScrollText },
          { href: '/admin/categories', label: '分类', Icon: Tags },
          { href: '/admin/tags', label: '标签', Icon: Tag },
          { href: '/admin/comments', label: '评论审核', Icon: MessageSquare },
        ],
      },
      {
        type: 'single',
        key: 'media',
        href: '/admin/media',
        label: '媒体库',
        Icon: ImageIcon,
      },
      {
        type: 'single',
        key: 'steam',
        href: '/admin/steam',
        label: 'Steam 同步',
        Icon: Gamepad2,
      },
    ],
  },
  {
    key: 'operations',
    label: '站点运营',
    items: [
      {
        type: 'group',
        key: 'appearance',
        label: '外观与导航',
        Icon: Palette,
        items: [
          { href: '/admin/appearance/layout', label: '首页布局', Icon: Layers },
          { href: '/admin/appearance/menus', label: '菜单管理', Icon: MenuIcon },
        ],
      },
      {
        type: 'single',
        key: 'links',
        href: '/admin/links',
        label: '友情链接',
        Icon: LinkIcon,
      },
      {
        type: 'single',
        key: 'notifications',
        href: '/admin/notifications',
        label: '站内通知',
        Icon: Bell,
      },
      {
        type: 'single',
        key: 'users',
        href: '/admin/users',
        label: '用户管理',
        Icon: Users,
      },
    ],
  },
  {
    key: 'system',
    label: '系统设置',
    items: [
      {
        type: 'group',
        key: 'settings',
        label: '站点设置',
        Icon: Sliders,
        items: [
          { href: '/admin/settings/general', label: '常规', Icon: Settings2 },
          { href: '/admin/settings/reading', label: '阅读与评论', Icon: BookOpen },
          { href: '/admin/settings/seo', label: 'SEO', Icon: Search },
          { href: '/admin/settings/auth', label: '登录注册', Icon: KeyRound },
          { href: '/admin/mail', label: '邮件', Icon: Mail },
          { href: '/admin/system/download-reports', label: '失效反馈', Icon: MessageSquare },
          { href: '/admin/security', label: '安全策略', Icon: ShieldCheck, superOnly: true },
        ],
      },
    ],
  },
];

/** 兼容既有导入，并为当前路径匹配提供平铺后的菜单节点。 */
export const MENU_GROUPS = MENU_SECTIONS.flatMap((section) => section.items);

// ────────────────────────── 工具 ──────────────────────────

function isActive(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}

function findActiveGroupKey(pathname: string): string | null {
  for (const g of MENU_GROUPS) {
    if (g.type !== 'group') continue;
    if (g.items.some((it) => isActive(pathname, it.href))) return g.key;
  }
  return null;
}

// ────────────────────────── 侧边栏主体 ──────────────────────────

interface Props {
  user: {
    username: string;
    displayName: string;
    avatarUrl: string | null;
    role: 'USER' | 'ADMIN' | 'SUPER_ADMIN';
  };
  siteName: string;
  logoUrl: string | null;
  /** 是否折叠到只显示图标（仅桌面端有效） */
  collapsed: boolean;
  /** 点击折叠/展开按钮；移动端模式下等同于「关闭抽屉」 */
  onToggleCollapsed: () => void;
  /** 移动端抽屉模式：强制 expanded 宽度，折叠按钮变成关闭 X */
  mobileMode?: boolean;
}

export function AdminSidebar({
  user,
  siteName,
  logoUrl,
  collapsed,
  onToggleCollapsed,
  mobileMode = false,
}: Props) {
  const pathname = usePathname();
  const router = useRouter();

  // 折叠模式下不再显示二级菜单，所以组展开状态只在 expanded / mobile 下有意义
  const effectiveCollapsed = mobileMode ? false : collapsed;

  // 初始展开：包含当前 pathname 所在的组
  const [openGroups, setOpenGroups] = useState<Set<string>>(() => {
    const s = new Set<string>();
    const active = findActiveGroupKey(pathname);
    if (active) s.add(active);
    return s;
  });

  // 路径变化时，自动保证当前组处于展开状态（不会折叠用户手动展开的其它组）
  useEffect(() => {
    const active = findActiveGroupKey(pathname);
    if (!active) return;
    setOpenGroups((prev) => {
      if (prev.has(active)) return prev;
      const next = new Set(prev);
      next.add(active);
      return next;
    });
  }, [pathname]);

  const toggleGroup = (key: string) => {
    setOpenGroups((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  /** 折叠状态下点击一级图标：回到展开 + 确保该组打开 */
  const expandAndOpen = (key: string) => {
    onToggleCollapsed();
    setOpenGroups((prev) => {
      const next = new Set(prev);
      next.add(key);
      return next;
    });
  };

  async function logout() {
    try {
      await apiPost('/api/auth/logout');
      toast.success('已退出登录');
      router.replace('/login');
      router.refresh();
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : '退出失败');
    }
  }

  // 折叠时按钮图标：PanelLeftOpen（再次展开）；展开时：PanelLeftClose
  const ToggleIcon = mobileMode ? X : effectiveCollapsed ? PanelLeftOpen : PanelLeftClose;

  return (
    <aside
      className={cn(
        // 抽屉/侧栏使用实色面板，避免 backdrop-blur 让文字随页面背景发虚。
        'flex h-full shrink-0 flex-col border-r border-border/60 bg-card',
        'transition-[width] duration-200 ease-out',
        effectiveCollapsed ? 'w-14' : 'w-64',
      )}
    >
      {/* ── 顶部 logo 区 + 折叠按钮 ── */}
      <div
        className={cn(
          'flex items-center border-b border-border/50',
          effectiveCollapsed ? 'flex-col gap-2 px-2 py-3' : 'gap-2 px-3 py-3',
        )}
      >
        {logoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={logoUrl}
            alt={siteName}
            className={cn(
              effectiveCollapsed
                ? 'h-9 w-9 shrink-0 rounded-xl object-cover ring-1 ring-border/50'
                : 'h-9 w-auto max-w-none shrink-0 object-contain',
            )}
          />
        ) : (
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-fuji-500 to-sakura-500 font-display text-lg font-bold text-white">
            栞
          </span>
        )}
        {!effectiveCollapsed && !logoUrl && (
          <div className="min-w-0 flex-1">
            <div className="line-clamp-1 font-display text-sm font-semibold">{siteName}</div>
          </div>
        )}
        <button
          type="button"
          onClick={onToggleCollapsed}
          title={mobileMode ? '关闭菜单' : effectiveCollapsed ? '展开侧栏' : '折叠侧栏'}
          aria-label={mobileMode ? '关闭菜单' : '折叠侧栏'}
          className={cn(
            'grid h-7 w-7 shrink-0 place-items-center rounded-md text-foreground/60 hover:bg-foreground/5 hover:text-foreground',
            effectiveCollapsed && !mobileMode && 'mx-auto',
          )}
        >
          <ToggleIcon className="h-4 w-4" />
        </button>
      </div>

      {/* ── 菜单主体 ── */}
      <nav
        className={cn(
          'scrollbar-thin flex-1 overflow-y-auto overflow-x-hidden',
          effectiveCollapsed ? 'px-1.5 py-2' : 'px-2 py-3',
        )}
      >
        {MENU_SECTIONS.map((section, sectionIndex) => (
          <div
            key={section.key}
            className={cn(
              sectionIndex > 0 && (effectiveCollapsed ? 'mt-3 pt-3' : 'mt-4'),
              sectionIndex > 0 && effectiveCollapsed && 'border-t border-border/50',
            )}
          >
            {!effectiveCollapsed && (
              <p className="mb-1 px-3 text-[10px] font-semibold text-foreground/45">
                {section.label}
              </p>
            )}
            {section.items.map((node) => {
              if (node.type === 'single') {
                return (
                  <SingleNode
                    key={node.key}
                    node={node}
                    pathname={pathname}
                    collapsed={effectiveCollapsed}
                  />
                );
              }
              // 过滤 superOnly 项后为空则整组不显示
              const visibleItems = node.items.filter(
                (it) => !it.superOnly || user.role === 'SUPER_ADMIN',
              );
              if (visibleItems.length === 0) return null;

              return (
                <GroupNode
                  key={node.key}
                  node={{ ...node, items: visibleItems }}
                  pathname={pathname}
                  collapsed={effectiveCollapsed}
                  open={openGroups.has(node.key)}
                  onToggle={() => toggleGroup(node.key)}
                  onExpandSidebar={() => expandAndOpen(node.key)}
                />
              );
            })}
          </div>
        ))}
      </nav>

      {/* ── 底部账号区 ── */}
      <div className={cn('border-t border-border/50', effectiveCollapsed ? 'px-1.5 py-2' : 'p-3')}>
        {effectiveCollapsed ? (
          <div className="flex flex-col items-center gap-1.5">
            <AvatarChip user={user} size="sm" />
            <CollapsedThemeToggle />
            <button
              type="button"
              onClick={logout}
              title="退出登录"
              aria-label="退出登录"
              className="grid h-8 w-8 place-items-center rounded-md text-destructive hover:bg-destructive/10"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        ) : (
          <div className="rounded-xl bg-foreground/[0.035] p-2">
            <div className="flex items-center gap-2.5">
              <AvatarChip user={user} size="md" />
              <div className="min-w-0 flex-1">
                <div className="line-clamp-1 text-xs font-medium">{user.displayName}</div>
                <div className="text-[10px] text-foreground/50">
                  {user.role === 'SUPER_ADMIN' ? '超级管理员' : '管理员'}
                </div>
              </div>
              <ThemeToggle />
            </div>
            <div className="mt-2 grid grid-cols-2 gap-1.5">
              <Link
                href="/"
                target="_blank"
                className="grid place-items-center rounded-lg border border-border/60 bg-background/60 px-2 py-1.5 text-[11px] text-foreground/70 transition hover:bg-background hover:text-foreground"
              >
                <span className="inline-flex items-center gap-1">
                  <ExternalLink className="h-3 w-3" />
                  访问前台
                </span>
              </Link>
              <button
                type="button"
                onClick={logout}
                className="grid place-items-center rounded-lg border border-destructive/30 bg-background/60 px-2 py-1.5 text-[11px] text-destructive transition hover:bg-destructive/5"
              >
                <span className="inline-flex items-center gap-1">
                  <LogOut className="h-3 w-3" />
                  退出
                </span>
              </button>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}

// ────────────────────────── 子组件 ──────────────────────────

function AvatarChip({ user, size }: { user: Props['user']; size: 'sm' | 'md' }) {
  const dim = size === 'sm' ? 'h-8 w-8' : 'h-8 w-8';
  return user.avatarUrl ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={user.avatarUrl}
      alt={user.displayName}
      className={cn(dim, 'rounded-full object-cover ring-1 ring-border/40')}
    />
  ) : (
    <span
      className={cn(
        dim,
        'grid place-items-center rounded-full bg-fuji-100 text-fuji-700 dark:bg-sumi-700 dark:text-fuji-200',
      )}
    >
      {user.displayName.slice(0, 1)}
    </span>
  );
}

function SingleNode({
  node,
  pathname,
  collapsed,
}: {
  node: MenuSingle;
  pathname: string;
  collapsed: boolean;
}) {
  const active = isActive(pathname, node.href);
  const Icon = node.Icon;
  return (
    <Link
      href={node.href}
      title={collapsed ? node.label : undefined}
      aria-current={active ? 'page' : undefined}
      className={cn(
        'mb-0.5 flex items-center gap-2 rounded-xl text-sm font-medium transition-colors',
        collapsed ? 'h-10 justify-center px-0' : 'h-10 px-3',
        active
          ? 'bg-primary/10 text-primary shadow-sm'
          : 'text-foreground/75 hover:bg-foreground/5 hover:text-foreground',
      )}
    >
      <Icon className="h-4 w-4 shrink-0" />
      {!collapsed && <span className="truncate">{node.label}</span>}
    </Link>
  );
}

function GroupNode({
  node,
  pathname,
  collapsed,
  open,
  onToggle,
  onExpandSidebar,
}: {
  node: MenuGroup;
  pathname: string;
  collapsed: boolean;
  open: boolean;
  onToggle: () => void;
  onExpandSidebar: () => void;
}) {
  const hasActiveChild = node.items.some((it) => isActive(pathname, it.href));
  const GroupIcon = node.Icon;

  if (collapsed) {
    // 折叠状态：顶级显示为一个图标按钮；点击回到展开模式并打开该组
    return (
      <button
        type="button"
        onClick={onExpandSidebar}
        title={node.label}
        aria-label={node.label}
        className={cn(
          'mb-0.5 grid h-10 w-full place-items-center rounded-xl text-sm transition-colors',
          hasActiveChild
            ? 'bg-primary/10 text-primary shadow-sm'
            : 'text-foreground/75 hover:bg-foreground/5 hover:text-foreground',
        )}
      >
        <GroupIcon className="h-4 w-4" />
      </button>
    );
  }

  return (
    <div className="mb-1">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        aria-controls={`admin-menu-group-${node.key}`}
        className={cn(
          'group flex h-10 w-full items-center gap-2 rounded-xl px-3 text-sm transition-colors',
          hasActiveChild
            ? 'bg-primary/10 text-primary shadow-sm'
            : open
              ? 'bg-foreground/[0.035] text-foreground'
              : 'text-foreground/80 hover:bg-foreground/5 hover:text-foreground',
        )}
      >
        <GroupIcon className="h-4 w-4 shrink-0" />
        <span className="flex-1 truncate text-left font-medium">{node.label}</span>
        {/* 当前组有激活子项且关闭时显示圆点提示 */}
        {hasActiveChild && !open && (
          <span className="h-1.5 w-1.5 rounded-full bg-primary" aria-hidden />
        )}
        <ChevronDown
          className={cn(
            'h-3.5 w-3.5 shrink-0 text-foreground/40 transition-transform duration-200',
            open && 'rotate-180',
          )}
        />
      </button>

      {/* 子菜单：CSS grid 1fr/0fr 平滑展开 */}
      <div
        id={`admin-menu-group-${node.key}`}
        className={cn(
          'grid transition-[grid-template-rows] duration-200 ease-out',
          open ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]',
        )}
      >
        <ul className="ml-3 mt-0.5 overflow-hidden border-l border-border/50 pl-2">
          {node.items.map((it) => {
            const active = isActive(pathname, it.href);
            const ItemIcon = it.Icon;
            return (
              <li key={it.href}>
                <Link
                  href={it.href}
                  aria-current={active ? 'page' : undefined}
                  className={cn(
                    'flex items-center gap-2 rounded-lg px-2.5 py-2 text-[13px] transition-colors',
                    active
                      ? 'bg-primary/10 font-medium text-primary'
                      : 'text-foreground/70 hover:bg-foreground/5 hover:text-foreground',
                  )}
                >
                  <ItemIcon className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">{it.label}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}

/**
 * 折叠态使用的「单按钮主题切换」：
 *   - 显示当前主题对应图标（light=Sun / dark=Moon / system=Monitor）
 *   - 点击循环 light → dark → system → light
 *   - 56px 折叠宽度装不下原版三档横排 fieldset，用单按钮替代
 */
function CollapsedThemeToggle() {
  const { theme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  const current = mounted ? theme : 'system';
  const next = current === 'light' ? 'dark' : current === 'dark' ? 'system' : 'light';
  const Icon = current === 'light' ? Sun : current === 'dark' ? Moon : Monitor;
  const label =
    current === 'light'
      ? '浅色（点击切深色）'
      : current === 'dark'
        ? '深色（点击切跟随系统）'
        : '跟随系统（点击切浅色）';

  return (
    <button
      type="button"
      onClick={() => setTheme(next)}
      title={label}
      aria-label={label}
      className="grid h-8 w-8 place-items-center rounded-md text-foreground/60 transition hover:bg-foreground/5 hover:text-primary"
    >
      <Icon className="h-4 w-4" />
    </button>
  );
}

// 显式导出 hook：父组件需要根据 pathname 决定是否关闭移动端抽屉等
export function useActiveMenuGroup(pathname: string): string | null {
  return useMemo(() => findActiveGroupKey(pathname), [pathname]);
}
