'use client';

/**
 * 后台布局外壳（client 组件）：
 *   - 负责「侧栏折叠 / 移动端抽屉 / 锁 body 滚动」三件事的状态管理
 *   - 桌面端：常驻 sidebar，点击折叠按钮在 w-64 / w-14 之间切换，状态写 localStorage
 *   - 移动端（< md）：sidebar 从屏幕左侧滑入，点 backdrop / Esc / 切换路径自动关闭
 *   - 顶部移动端 topbar 只在 < md 显示，包含汉堡按钮 + 站名
 *
 * 为什么要做成 client shell 而不是直接写在 layout.tsx：
 *   layout.tsx 需要 await getCurrentUser() 拿登录态，是 server component；
 *   而 sidebar 的折叠、抽屉开关是纯交互状态，必须在 client 维护；
 *   因此用这层 shell 把 server props 透给 client 渲染，结构更清晰。
 */

import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { Menu } from 'lucide-react';
import { AdminSidebar } from '@/components/admin/sidebar';
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet';

const LS_KEY = 'admin:sidebar-collapsed';

interface Props {
  user: {
    username: string;
    displayName: string;
    avatarUrl: string | null;
    role: 'USER' | 'ADMIN' | 'SUPER_ADMIN';
  };
  siteName: string;
  logoUrl: string | null;
  children: React.ReactNode;
}

export function AdminShell({ user, siteName, logoUrl, children }: Props) {
  const pathname = usePathname();
  // 折叠状态：SSR 时用 false，避免 hydration 闪动；挂载后从 localStorage 恢复
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    try {
      if (typeof window !== 'undefined' && localStorage.getItem(LS_KEY) === '1') {
        setCollapsed(true);
      }
    } catch {
      /* localStorage 被禁用时静默忽略 */
    }
  }, []);

  // 路径切换自动关抽屉，避免点完菜单还挡着内容
  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  const toggleCollapsed = () => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(LS_KEY, next ? '1' : '0');
      } catch {
        /* noop */
      }
      return next;
    });
  };

  return (
    <>
      {/*
       * 锁死 body 滚动：后台所有滚动都在 sidebar / main 各自的内部容器中进行；
       * 不锁的话 sonner Toaster 注入的 ARIA <section> 以及部分 portal 容器
       * 会让 body 实际高度略微超过 100vh，浏览器额外出现一条几乎不可滚的滚动条。
       *
       * ConfirmDialogProvider 已在 app/layout.tsx 全局挂载，admin 这里不再嵌套。
       */}
      <style
        dangerouslySetInnerHTML={{
          __html: 'body{overflow:hidden!important;height:100vh!important}',
        }}
      />

      <div className="paper-grain flex h-screen overflow-hidden bg-background">
        {/* ── 桌面端常驻侧栏（md+） ── */}
        <div className="hidden md:flex">
          <AdminSidebar
            user={user}
            siteName={siteName}
            logoUrl={logoUrl}
            collapsed={collapsed}
            onToggleCollapsed={toggleCollapsed}
          />
        </div>

        {/* ── 移动端抽屉（< md） ── */}
        <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
          <SheetContent
            side="left"
            showClose={false}
            className="w-64 max-w-[80vw] gap-0 p-0 md:hidden"
          >
            <SheetTitle className="sr-only">后台导航</SheetTitle>
            <SheetDescription className="sr-only">管理文章、媒体、用户和系统设置</SheetDescription>
            <AdminSidebar
              user={user}
              siteName={siteName}
              logoUrl={logoUrl}
              collapsed={false}
              onToggleCollapsed={() => setMobileOpen(false)}
              mobileMode
            />
          </SheetContent>
        </Sheet>

        {/* ── 主内容区（顶栏 + main） ── */}
        <div className="flex min-w-0 flex-1 flex-col">
          {/* 移动端顶栏：汉堡 + logo + 站名（md+ 隐藏） */}
          <header className="flex items-center gap-2 border-b border-border/50 bg-card px-3 py-2 md:hidden">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="打开菜单"
              title="打开菜单"
              className="grid h-9 w-9 place-items-center rounded-lg border border-border/60 text-foreground/75 hover:bg-foreground/5 hover:text-foreground"
            >
              <Menu className="h-4 w-4" />
            </button>
            {logoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={logoUrl}
                alt={siteName}
                className="h-7 w-auto max-w-none shrink-0 object-contain ring-1 ring-border/50"
              />
            ) : (
              <span className="font-display text-sm font-semibold">{siteName}</span>
            )}
            {logoUrl && <span className="flex-1" aria-hidden />}
          </header>

          <main className="scrollbar-thin flex-1 overflow-y-auto">
            <div className="px-4 py-4 sm:px-6 sm:py-6">{children}</div>
          </main>
        </div>
      </div>
    </>
  );
}
