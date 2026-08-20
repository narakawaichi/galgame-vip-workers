import Link from 'next/link';
import { LogIn, Settings, ShieldAlert } from 'lucide-react';
import { SiteShell } from '@/components/public/site-shell';

/**
 * NSFW 文章详情页拦截界面。
 *
 *  - viewer=guest：提示未登录、引导登录
 *  - viewer=restricted：提示未开启 NSFW 查看权限、引导前往用户中心
 *
 * 使用：在 `app/post/[id]/page.tsx` 加载到 NSFW 文章但 viewer ∉ allowed 时
 * 直接 `return <NsfwGate viewer={viewer} />` 替代正常详情，仍走 SiteShell 保留导航。
 */
export function NsfwGate({ viewer }: { viewer: 'guest' | 'restricted' }) {
  const isGuest = viewer === 'guest';
  return (
    <SiteShell>
      <section className="container py-16 sm:py-24">
        <div className="mx-auto max-w-md rounded-3xl border border-border/60 bg-card/85 p-8 text-center shadow-card-float backdrop-blur-xl">
          <div className="mx-auto inline-flex h-14 w-14 items-center justify-center rounded-full bg-destructive/10 text-destructive">
            <ShieldAlert className="h-7 w-7" />
          </div>
          <h1 className="mt-4 font-display text-xl font-bold sm:text-2xl">
            该内容标记为 NSFW · 18+
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-foreground/65">
            {isGuest
              ? '本文包含成人元素，仅向已登录且在「用户中心 → 账户资料」开启「允许查看 NSFW 内容」的访客开放。'
              : '你尚未开启 NSFW 内容查看权限。请前往「用户中心 → 账户资料」勾选「允许查看 NSFW 内容」后再访问。'}
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            {isGuest ? (
              <Link
                href="/login"
                className="tappable inline-flex items-center gap-1.5 rounded-full bg-primary px-4 py-2 text-sm font-medium text-primary-foreground shadow-glow-fuji transition hover:opacity-95"
              >
                <LogIn className="h-4 w-4" />
                前往登录
              </Link>
            ) : (
              <Link
                href="/user/privacy"
                className="tappable inline-flex items-center gap-1.5 rounded-full bg-primary px-4 py-2 text-sm font-medium text-primary-foreground shadow-glow-fuji transition hover:opacity-95"
              >
                <Settings className="h-4 w-4" />
                前往用户中心开启
              </Link>
            )}
            <Link
              href="/"
              className="tappable inline-flex items-center gap-1.5 rounded-full border border-border/60 bg-background px-4 py-2 text-sm font-medium text-foreground/75 hover:border-primary/40 hover:text-primary"
            >
              返回首页
            </Link>
          </div>
        </div>
      </section>
    </SiteShell>
  );
}
