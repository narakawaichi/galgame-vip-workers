'use client';

import * as React from 'react';
import { usePathname } from 'next/navigation';
import { toDataURL } from 'qrcode';
import { Loader2, QrCode } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';

/**
 * 当前页二维码悬浮按钮（hover-only）
 *
 *  - 鼠标悬停按钮 → 弹出小卡片，内置当前页 URL 的二维码
 *  - 没有点击交互（按 user 的设计要求）
 *  - 路由变化时重新生成
 *  - 仅在客户端运行（使用 `qrcode` 包做 toDataURL）
 */
export function QrFab() {
  const pathname = usePathname();
  const [open, setOpen] = React.useState(false);
  const [dataUrl, setDataUrl] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(false);
  const [pageUrl, setPageUrl] = React.useState<string>('');
  const closeTimer = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  // 计算当前页绝对 URL（含查询串）— 直接读 window.location，避免 useSearchParams 的 Suspense 强约束
  React.useEffect(() => {
    if (typeof window === 'undefined') return;
    setPageUrl(window.location.href);
    setDataUrl(null); // 路径变了清掉旧码
  }, [pathname]);

  function clearCloseTimer() {
    if (closeTimer.current) {
      clearTimeout(closeTimer.current);
      closeTimer.current = null;
    }
  }

  function showCard() {
    clearCloseTimer();
    setOpen(true);
  }

  function hideCardSoon() {
    clearCloseTimer();
    closeTimer.current = setTimeout(() => setOpen(false), 140);
  }

  // 打开卡片时按需生成二维码；使用命名导入可兼容 Worker 的 ESM 客户端打包。
  React.useEffect(() => {
    if (!open || !pageUrl || dataUrl) return;
    let alive = true;
    setLoading(true);
    toDataURL(pageUrl, {
      margin: 1,
      width: 240,
      errorCorrectionLevel: 'M',
      color: { dark: '#322050', light: '#ffffff' },
    })
      .then((u) => {
        if (alive) setDataUrl(u);
      })
      .catch(() => {
        // 静默失败：UI 上自然显示「生成失败」
        if (alive) setDataUrl(null);
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [open, pageUrl, dataUrl]);

  React.useEffect(
    () => () => {
      if (closeTimer.current) clearTimeout(closeTimer.current);
    },
    [],
  );

  return (
    <div
      className="pointer-events-auto"
      onMouseEnter={showCard}
      onMouseLeave={hideCardSoon}
    >
      <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label="当前页二维码"
          onMouseEnter={showCard}
          onClick={showCard}
          className="pointer-events-auto grid h-11 w-11 place-items-center rounded-full border border-border bg-background text-foreground/80 shadow-sm transition-colors hover:border-primary/40 hover:text-primary"
        >
          <QrCode className="h-4 w-4" />
        </button>
      </PopoverTrigger>

      {/* 悬浮卡片 */}
      <PopoverContent
        side="left"
        align="center"
        sideOffset={10}
        className="w-[220px] rounded-2xl p-3"
        onMouseEnter={showCard}
        onMouseLeave={hideCardSoon}
      >
        <div className="grid h-[180px] place-items-center overflow-hidden rounded-xl bg-white">
          {loading && (
            <Loader2 className="h-5 w-5 animate-spin text-foreground/45" />
          )}
          {!loading && dataUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={dataUrl}
              alt="当前页二维码"
              className="h-full w-full object-contain"
            />
          )}
          {!loading && !dataUrl && (
            <span className="px-3 text-center text-[11px] text-foreground/55">
              生成失败 / URL 太长
            </span>
          )}
        </div>
        <p className="mt-2 text-center text-[10px] text-foreground/55">
          扫码打开当前页
        </p>
      </PopoverContent>
      </Popover>
    </div>
  );
}
