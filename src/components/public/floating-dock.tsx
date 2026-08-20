'use client';

import { useEffect, useState } from 'react';
import { ArrowUp, Sun, Moon } from 'lucide-react';
import { useTheme } from '@/components/theme-provider';
import { cn } from '@/lib/utils';
import { QrFab } from './qr-fab';

/**
 * 右下角悬浮工具栏（二次元动漫风格毛玻璃）
 *  - 当前页面二维码（鼠标悬停上去才出现，不仅一个点击交互）
 *  - 一键切换明 / 暗主题
 *  - 回到顶部（滚动 > 400px 时出现）
 *
 * 设计：轻量浮动工具栏；手机端固定右下角。
 *
 * `liftAboveMobileNav`：当站点配置了移动端底部导航栏（MobileBottomNav, h-14 + safe-area）时，
 *   传 true 让 <lg 屏幕上的 dock 整体上移，避免被底部 nav 遮挡。
 *   >=lg 始终用默认 bottom-6。
 */
export function FloatingDock({ liftAboveMobileNav = false }: { liftAboveMobileNav?: boolean }) {
  const [mounted, setMounted] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const { resolvedTheme, setTheme } = useTheme();

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 400);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  /** 使用浏览器原生滚动行为，避免维护一套自定义缓动动画。 */
  function scrollTop() {
    if (typeof window === 'undefined') return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.scrollTo({ top: 0, left: 0, behavior: reduced ? 'auto' : 'smooth' });
  }

  function toggleTheme() {
    setTheme(resolvedTheme === 'dark' ? 'light' : 'dark');
  }

  return (
    <div
      className={cn(
        'pointer-events-none fixed right-4 z-30 flex flex-col items-end gap-2.5 sm:right-6',
        // 默认 bottom-6（24px）。站点配置了底部 nav（h-14 + safe-area）时，<lg 上整体上移避让；
        // >=lg 桌面端始终用默认 bottom-6，因为 MobileBottomNav 在 lg 下是 hidden 的
        liftAboveMobileNav
          ? 'bottom-[calc(theme(spacing.20)+env(safe-area-inset-bottom))] lg:bottom-6'
          : 'bottom-6',
      )}
    >
      {/* 当前页二维码（悬停才展开） */}
      <QrFab />

      {/* 主题切换 */}
      {mounted && (
        <button
          type="button"
          onClick={toggleTheme}
          aria-label="切换明暗"
          className="pointer-events-auto grid h-11 w-11 place-items-center rounded-full border border-border bg-background text-foreground/80 shadow-sm transition-colors hover:border-primary/40 hover:text-primary"
        >
          {resolvedTheme === 'dark' ? (
            <Sun className="h-4 w-4" />
          ) : (
            <Moon className="h-4 w-4" />
          )}
        </button>
      )}

      {/* 回到顶部：滚动后才出现，在 dock 最底端方便拇指点击 */}
      <button
        type="button"
        onClick={scrollTop}
        aria-label="回到顶部"
        data-state={scrolled ? 'open' : 'closed'}
        className={cn(
          'pointer-events-auto grid h-11 w-11 place-items-center rounded-full border border-border bg-background text-foreground/80 shadow-sm transition-colors hover:border-primary/40 hover:text-primary',
          'data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=open]:slide-in-from-bottom-2',
          scrolled
            ? 'translate-y-0 opacity-100'
            : 'pointer-events-none translate-y-3 opacity-0',
        )}
      >
        <ArrowUp className="h-4 w-4" />
      </button>
    </div>
  );
}
