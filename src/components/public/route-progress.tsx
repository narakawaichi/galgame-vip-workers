'use client';

import { useEffect, useState } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';

/**
 * 轻量级顶部路由进度条。
 *
 * 原理：
 *  - 监听 <a> / button 的 click，如果是站内链接且不是当前路径 → 显示进度条
 *  - `usePathname` + `useSearchParams` 在路由变化完成时触发 useEffect → 隐藏进度条
 *  - 零依赖，纯 CSS 动画；不会拦截任何路由逻辑
 */
export function RouteProgress() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [active, setActive] = useState(false);

  // 路由变化完成 → 关掉进度条
  useEffect(() => {
    setActive(false);
  }, [pathname, searchParams]);

  useEffect(() => {
    function shouldTrack(el: EventTarget | null): boolean {
      if (!(el instanceof Element)) return false;
      const a = el.closest('a');
      if (!a) return false;
      const href = a.getAttribute('href');
      if (!href) return false;
      // 只处理站内链接
      if (!href.startsWith('/') || href.startsWith('//')) return false;
      // 忽略新标签页 / 下载 / 哈希 / 带 target
      if ((a as HTMLAnchorElement).target === '_blank') return false;
      if (a.hasAttribute('download')) return false;
      if (href.startsWith('#')) return false;
      // 当前路径相同则不触发
      const url = new URL(href, window.location.origin);
      if (url.pathname === window.location.pathname && url.search === window.location.search) {
        return false;
      }
      return true;
    }
    function onClick(e: MouseEvent) {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      if (shouldTrack(e.target)) setActive(true);
    }
    document.addEventListener('click', onClick, true);
    return () => document.removeEventListener('click', onClick, true);
  }, []);

  if (!active) return null;
  return (
    <div className="fixed inset-x-0 top-0 z-[999] h-0.5 overflow-hidden">
      <div className="top-progress-bar h-full w-[30%] bg-gradient-to-r from-fuji-400 via-sakura-400 to-matcha-400 shadow-[0_0_10px_rgba(125,102,190,0.45)]" />
    </div>
  );
}
