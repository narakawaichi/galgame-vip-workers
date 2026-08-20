import { ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { getSitePublic } from '@/lib/site';

/**
 * 页面顶部 Hero（参考「兽音译者」 hero-backdrop）。
 *
 * 视觉特点：
 *  - **全宽顶部带（full-bleed strip）**：不是圆角卡片，图片直接铺满整页宽度
 *  - 高度 ~480~520px，图片以 cover 显示并降透明度（0.55~0.65）
 *  - 顶部一层主题色雾气、底部一层渐变 → 自然过渡到页面背景
 *  - 三级背景兜底：本页 `bgUrl` → 后台「首页背景图」 `homeBgUrl` → 多色径向渐变
 *    **只渲染一层**：bgUrl 存在时只显示本页图；为空才回落到后台首页背景图。
 *    避免「本页图 + 后台图」叠加导致重影、与已有图片不一致的问题
 *  - 内容（eyebrow / title / subtitle / children）以 container 居左排版
 *
 * 服务端组件：通过 `getSitePublic()`（被 React `cache()` 包裹）读取后台兜底图，
 * 同请求内不会重复查表，无需各页面手动透传。
 *
 * 用法：
 * ```tsx
 * <PageHero eyebrow="GAME" title="..." subtitle="..." bgUrl={post.coverUrl} themeColor={site.themeColor} />
 * ```
 */
export async function PageHero({
  eyebrow,
  title,
  subtitle,
  icon,
  bgUrl,
  fallbackBgUrl,
  themeColor,
  align = 'left',
  height = 'normal',
  className,
  children,
}: {
  eyebrow?: string;
  title: ReactNode;
  subtitle?: ReactNode;
  icon?: ReactNode;
  bgUrl?: string | null;
  /** 显式指定兜底背景；不传则自动读取后台「首页背景图」 */
  fallbackBgUrl?: string | null;
  themeColor?: string | null;
  align?: 'left' | 'center';
  /** 默认 480px；首页 / 长文可以选 'tall' (560px) */
  height?: 'short' | 'normal' | 'tall';
  className?: string;
  children?: ReactNode;
}) {
  const tone = themeColor ?? '#7D66BE';
  const heightCls =
    height === 'tall'
      ? 'min-h-[420px] sm:min-h-[520px]'
      : height === 'short'
        ? 'min-h-[260px] sm:min-h-[320px]'
        : 'min-h-[340px] sm:min-h-[420px]';

  // 兜底背景：调用方未显式传 fallbackBgUrl 时读后台首页背景图
  let resolvedFallback = fallbackBgUrl;
  if (resolvedFallback === undefined) {
    try {
      const site = await getSitePublic();
      resolvedFallback = site.homeBgUrl;
    } catch {
      resolvedFallback = null;
    }
  }
  // 只用一张图：本页有图就只显示本页的；本页没图才回落到后台兜底
  // 不再「双层叠加」—— 否则用户已经设置过封面的页面会出现首页图和封面重影
  const renderedBg = bgUrl || resolvedFallback || null;
  const hasAnyImage = Boolean(renderedBg);

  return (
    <section
      className={cn('relative isolate overflow-hidden', heightCls, className)}
    >
      {/* 唯一背景层；URL 失效时本层不绘制，由后续径向渐变兜底 */}
      {renderedBg && (
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 z-0"
          style={{
            backgroundImage: `url('${renderedBg}')`,
            backgroundSize: 'cover',
            backgroundPosition: 'center',
            opacity: 0.6,
          }}
        />
      )}

      {/* 没图时的多色径向渐变（樱粉 + 主题紫 + 抹茶绿） */}
      {!hasAnyImage && (
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 z-0"
          style={{
            background: `linear-gradient(180deg, ${withAlpha(tone, 0.12)} 0%, hsl(var(--background)) 100%)`,
          }}
        />
      )}

      {/* 第二层：主题色雾气 + 顶/底渐变蒙版（透明结尾，让 body 的米纸+彩斑透出） */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 z-[1]"
        style={{
          background: 'none',
        }}
      />

      {/* 第三层：底部白纱层 — 让 hero 自然过渡到下方页面内容 */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 bottom-0 z-[2] h-1/2"
        style={{
          background:
            'linear-gradient(180deg, rgba(253,252,248,0) 0%, rgba(253,252,248,0.55) 70%, rgba(253,252,248,0.85) 100%)',
        }}
      />
      {/* dark 模式下用更深的蒙板兜底（用 currentColor 不行；这里直接附另一层） */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 bottom-0 z-[2] hidden h-1/2 dark:block"
        style={{
          background:
            'linear-gradient(180deg, rgba(15,12,28,0) 0%, rgba(15,12,28,0.55) 70%, rgba(15,12,28,0.85) 100%)',
        }}
      />

      {/* 内容 */}
      <div
        className={cn(
          'container relative z-10 flex h-full flex-col justify-end gap-3 pb-10 pt-24 sm:gap-4 sm:pb-14 sm:pt-32',
          align === 'center' && 'items-center text-center',
        )}
      >
        {(eyebrow || icon) && (
          <div
            className={cn(
              'inline-flex items-center gap-2 text-[11px] font-medium tracking-[0.18em] text-foreground/70 sm:text-xs',
              align === 'center' && 'self-center',
            )}
          >
            {icon && (
              <span className="grid h-6 w-6 place-items-center rounded-full bg-white/70 text-primary shadow-sm ring-1 ring-white/60 backdrop-blur-md dark:bg-white/10 dark:ring-white/15">
                {icon}
              </span>
            )}
            {eyebrow && <span className="uppercase">{eyebrow}</span>}
          </div>
        )}
        <h1 className="font-display text-3xl font-bold leading-tight text-foreground sm:text-4xl md:text-[44px]">
          {title}
        </h1>
        {subtitle && (
          <p
            className={cn(
              'max-w-2xl text-sm leading-relaxed text-foreground/75 sm:text-base',
              align === 'center' && 'mx-auto',
            )}
          >
            {subtitle}
          </p>
        )}
        {children && <div className="mt-1">{children}</div>}
      </div>
    </section>
  );
}

function withAlpha(hex: string, alpha: number): string {
  const m = /^#([0-9a-fA-F]{6})$/.exec(hex);
  if (!m) return `rgba(125,102,190,${alpha})`;
  const r = parseInt(m[1].slice(0, 2), 16);
  const g = parseInt(m[1].slice(2, 4), 16);
  const b = parseInt(m[1].slice(4, 6), 16);
  return `rgba(${r},${g},${b},${alpha})`;
}
