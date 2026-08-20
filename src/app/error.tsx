'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { AlertTriangle, RotateCcw, Home } from 'lucide-react';

/**
 * 全局运行时错误边界。
 * Next.js 在 RSC / 客户端渲染中抛出的异常会落到这里。
 */
export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    // 把错误送到 console，方便宝塔 / pm2 logs 排查
    console.error('[ui] runtime error:', error);
  }, [error]);

  return (
    <main className="grid min-h-[100dvh] place-items-center px-6 py-16">
      <div className="w-full max-w-lg text-center">
        <div className="mx-auto grid h-20 w-20 place-items-center rounded-3xl bg-rose-500/10 ring-1 ring-rose-500/20">
          <AlertTriangle className="h-10 w-10 text-rose-500" />
        </div>
        <h1 className="mt-6 font-display text-3xl font-bold tracking-tight">页面出错了</h1>
        <p className="mt-2 text-sm text-foreground/65">
          抱歉，渲染过程中发生了意外。你可以尝试重试，或回到首页。
        </p>
        {error.digest && (
          <p className="mt-3 inline-block rounded-md bg-foreground/5 px-2 py-1 font-mono text-[11px] text-foreground/50">
            error id: {error.digest}
          </p>
        )}
        <div className="mt-8 inline-flex flex-wrap items-center justify-center gap-2">
          <button
            type="button"
            onClick={reset}
            className="inline-flex items-center gap-2 rounded-2xl bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition hover:opacity-90"
          >
            <RotateCcw className="h-4 w-4" />
            重试
          </button>
          <Link
            href="/"
            className="inline-flex items-center gap-2 rounded-2xl border border-border/60 bg-card px-4 py-2 text-sm font-medium text-foreground/80 transition hover:bg-foreground/5"
          >
            <Home className="h-4 w-4" />
            回到首页
          </Link>
        </div>
      </div>
    </main>
  );
}
