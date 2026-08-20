'use client';

import { FormEvent, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Search as SearchIcon, X } from 'lucide-react';
import { cn } from '@/lib/utils';

interface Props {
  open: boolean;
  onClose: () => void;
}

/**
 * 全屏搜索弹窗（二次元动漫风格）。
 * - Esc / 点击背景 / 点击关闭按钮都能关掉
 * - 使用 shadcn/Radix 同款 data-state + animate-in/out 状态动画
 */
export function SearchModal({ open, onClose }: Props) {
  const router = useRouter();
  const [q, setQ] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const previouslyFocusedRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!open) return;
    previouslyFocusedRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const t = setTimeout(() => inputRef.current?.focus(), 10);

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
        return;
      }
      if (e.key !== 'Tab') return;

      const focusable = Array.from(
        dialogRef.current?.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ) ?? [],
      ).filter((el) => el.offsetParent !== null || el === document.activeElement);
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };

    window.addEventListener('keydown', onKey);
    return () => {
      clearTimeout(t);
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
      previouslyFocusedRef.current?.focus();
      previouslyFocusedRef.current = null;
    };
  }, [open, onClose]);

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!q.trim()) return;
    router.push(`/search?q=${encodeURIComponent(q.trim())}`);
    onClose();
  }

  return (
    <div
      className={cn(
        'fixed inset-0 z-[60] isolate',
        open ? 'pointer-events-auto' : 'pointer-events-none',
      )}
      data-state={open ? 'open' : 'closed'}
      aria-hidden={!open}
      role="dialog"
      aria-modal="true"
      aria-label="搜索"
    >
      {/* 背景遮罩：点击关闭，fade 进出 */}
      <button
        type="button"
        aria-label="关闭搜索"
        onClick={onClose}
        className={cn(
          'absolute inset-0 z-0 cursor-default bg-black/65',
          'data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0',
          open ? 'opacity-100' : 'pointer-events-none opacity-0',
        )}
        data-state={open ? 'open' : 'closed'}
      />

      {/* 居中容器：水平居中 + 顶部留白 */}
      <div className="absolute inset-x-0 top-0 z-10 flex justify-center px-4 pt-[14vh] sm:pt-[18vh]">
        <div
          ref={dialogRef}
          className={cn(
            'w-full max-w-xl rounded-2xl border border-border bg-card p-5 text-card-foreground shadow-2xl',
            'data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95',
            open ? 'scale-100 opacity-100' : 'pointer-events-none scale-95 opacity-0',
          )}
          data-state={open ? 'open' : 'closed'}
          onClick={(e) => e.stopPropagation()}
        >
          <form noValidate onSubmit={submit} className="flex items-center gap-2">
            <SearchIcon className="h-5 w-5 shrink-0 text-foreground/55" />
            <input
              ref={inputRef}
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="搜索游戏 / 图片 / 文章..."
              className="h-10 flex-1 border-none bg-transparent text-base outline-none placeholder:text-foreground/35"
            />
            {q && (
              <button
                type="button"
                onClick={() => setQ('')}
                className="grid h-8 w-8 place-items-center rounded-full text-foreground/55 hover:bg-foreground/5"
                aria-label="清空"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
            <button
              type="submit"
              className="shrink-0 rounded-full bg-primary px-4 py-1.5 text-sm font-medium text-primary-foreground shadow-glow-fuji transition active:scale-95"
            >
              搜索
            </button>
          </form>
          <div className="mt-4 flex items-center justify-between border-t border-border/30 pt-3 text-[11px] text-foreground/45">
            <span className="inline-flex items-center gap-1">
              <kbd className="rounded border border-border/60 bg-background/50 px-1.5 py-0.5 font-mono text-[10px]">
                Esc
              </kbd>
              <span>或点击空白处关闭</span>
            </span>
            <span className="inline-flex items-center gap-1">
              <kbd className="rounded border border-border/60 bg-background/50 px-1.5 py-0.5 font-mono text-[10px]">
                Enter
              </kbd>
              搜索
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
