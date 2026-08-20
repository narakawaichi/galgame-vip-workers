import Link from 'next/link';
import { Compass, Home, Search } from 'lucide-react';

export const metadata = { title: '页面不存在' };

export default function NotFound() {
  return (
    <main className="grid min-h-[100dvh] place-items-center px-6 py-16">
      <div className="w-full max-w-lg text-center">
        <div className="mx-auto grid h-20 w-20 place-items-center rounded-3xl bg-gradient-to-br from-fuji-500/10 to-sakura-500/10 ring-1 ring-border/40">
          <Compass className="h-10 w-10 text-foreground/50" />
        </div>
        <h1 className="mt-6 font-display text-4xl font-bold tracking-tight">404</h1>
        <p className="mt-2 text-foreground/65">你寻找的内容可能已被移除、改名，或者从未存在过。</p>
        <div className="mt-8 inline-flex flex-wrap items-center justify-center gap-2">
          <Link
            href="/"
            className="inline-flex items-center gap-2 rounded-2xl border border-border/60 bg-card px-4 py-2 text-sm font-medium text-foreground/80 transition hover:bg-foreground/5"
          >
            <Home className="h-4 w-4" />
            回到首页
          </Link>
          <Link
            href="/search"
            className="inline-flex items-center gap-2 rounded-2xl bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition hover:opacity-90"
          >
            <Search className="h-4 w-4" />
            搜索内容
          </Link>
        </div>
      </div>
    </main>
  );
}
