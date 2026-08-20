'use client';

import { useEffect, useRef, useState } from 'react';

/**
 * 公告关闭逻辑（客户端）
 *
 * 实现方式：
 *   - 接收 server 渲染好的公告 children（含一个 [data-announcement-close] 按钮）
 *   - 在 children 渲染后查找该按钮，绑定 click 监听
 *   - 点击关闭：写 localStorage 并 setHidden(true)
 *
 * 这样保留了「公告内容由 server 渲染（受 sanitize-html 处理）」的安全性，
 * 而又不需要 React.cloneElement / props 透传。
 */
export function AnnouncementDismissibleWrapper({
  storageKey,
  children,
}: {
  storageKey: string;
  children: React.ReactNode;
}) {
  const [hidden, setHidden] = useState<boolean | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  // 进入时检查是否已关闭过
  useEffect(() => {
    try {
      setHidden(localStorage.getItem(storageKey) === '1');
    } catch {
      setHidden(false);
    }
  }, [storageKey]);

  // 给 [data-announcement-close] 按钮绑定关闭事件
  useEffect(() => {
    if (hidden) return;
    const root = containerRef.current;
    if (!root) return;
    const btn = root.querySelector<HTMLButtonElement>('[data-announcement-close]');
    if (!btn) return;
    function onClick() {
      try {
        localStorage.setItem(storageKey, '1');
      } catch {
        // ignore
      }
      setHidden(true);
    }
    btn.addEventListener('click', onClick);
    return () => btn.removeEventListener('click', onClick);
  }, [hidden, storageKey]);

  // 初次 mount 前：渲染占位避免闪烁；已关闭：完全不渲染
  if (hidden === null) return <div ref={containerRef}>{children}</div>;
  if (hidden) return null;
  return <div ref={containerRef}>{children}</div>;
}
