import Link from 'next/link';
import { Sparkles, TrendingUp } from 'lucide-react';
import { HeroSearchForm } from '@/components/public/blocks/hero-search-form';
import { MediaImage } from '@/components/public/media-image';

/**
 * 居中布局的 HERO（图片中那种风格）
 *
 * 视觉层次（自上而下、整体居中）：
 *   1. eyebrow 小标签
 *   2. 主标题（大粗白）
 *   3. 副标题（中号、半透明白）
 *   4. 嵌入式搜索框（玻璃态胶囊）
 *   5. 热门关键词 chips（横向）
 *
 * 容器：full-bleed 横幅 + 中央定宽内容；高度由 `height` 控制。
 * 背景：bgUrl 优先，回退站点 homeBgUrl，再回退到主题色径向渐变（确保任何情况下都好看）。
 */
export function HeroCenter({
  eyebrow,
  title,
  subtitle,
  themeColor,
  bgUrl,
  fallbackBgUrl,
  height = 'normal',
  searchEnabled,
  searchPlaceholder,
  searchDefault,
  hotKeywords,
}: {
  eyebrow: string;
  title: string;
  subtitle: string;
  themeColor: string;
  bgUrl: string | null;
  fallbackBgUrl: string | null;
  height?: 'normal' | 'tall';
  searchEnabled: boolean;
  searchPlaceholder: string;
  searchDefault?: string;
  /** 已就绪的热门词列表；空则不显示 */
  hotKeywords: { slug: string; name: string }[];
}) {
  const finalBg = bgUrl || fallbackBgUrl;
  // 高度本身已包含 64px 顶部 fixed header 的可视区
  const heightClass = height === 'tall' ? 'min-h-[640px]' : 'min-h-[520px]';

  return (
    <section
      className={`relative isolate flex w-full items-center justify-center overflow-hidden pt-16 ${heightClass}`}
      style={
        {
          // 主题色用 CSS 变量传给内部，用于按钮 / 渐变蒙层
          ['--hero-accent' as string]: themeColor,
        } as React.CSSProperties
      }
    >
      {/* 背景层 */}
      {finalBg ? (
        <>
          <MediaImage
            src={finalBg}
            alt=""
            aria-hidden
            className="absolute inset-0 h-full w-full object-cover"
            loading="eager"
          />
          {/* 暗色蒙层让文字可读 */}
          <div className="absolute inset-0 bg-black/45" aria-hidden />
          {/* 图片本身已经提供视觉层次，避免顶部径向光晕造成异常泛白。 */}
        </>
      ) : (
        <div
          className="absolute inset-0"
          aria-hidden
          style={{
            background:
              'linear-gradient(180deg, color-mix(in srgb, var(--hero-accent) 18%, #1c1f2e) 0%, #0d1018 100%)',
          }}
        />
      )}
      {/* 底部柔光过渡到页面背景 */}
      <div
        className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-b from-transparent to-background"
        aria-hidden
      />

      {/* 内容层（居中） */}
      <div className="container relative z-10 flex flex-col items-center text-center text-white">
        {eyebrow && (
          <p className="inline-flex items-center gap-1.5 rounded-full border border-white/30 bg-white/10 px-3 py-1 text-[11px] backdrop-blur">
            <Sparkles className="h-3 w-3" />
            {eyebrow}
          </p>
        )}
        <h1 className="mt-5 font-display text-3xl font-bold leading-tight drop-shadow-md sm:text-4xl md:text-5xl">
          {title}
        </h1>
        {subtitle && (
          <p className="mt-3 max-w-2xl text-sm text-white/80 sm:text-base">{subtitle}</p>
        )}
        {searchEnabled && (
          <div className="mt-7 w-full">
            <HeroSearchForm
              placeholder={searchPlaceholder}
              defaultValue={searchDefault}
              themeColor={themeColor}
            />
            {hotKeywords.length > 0 && (
              <div className="mt-4 flex flex-wrap items-center justify-center gap-1.5 px-2 text-[11px]">
                <TrendingUp className="h-3 w-3 text-white/65" aria-hidden />
                <span className="text-white/65">热门</span>
                {hotKeywords.map((kw) => (
                  <Link
                    key={kw.slug}
                    href={`/search?q=${encodeURIComponent(kw.name)}`}
                    className="rounded-full bg-white/15 px-2.5 py-1 text-white/90 transition hover:bg-white/25"
                  >
                    {kw.name}
                  </Link>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
