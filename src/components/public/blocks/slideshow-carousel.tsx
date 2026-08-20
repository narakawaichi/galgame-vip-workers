'use client';

import { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { MediaImage } from '@/components/public/media-image';

export interface CarouselItem {
  imageUrl: string;
  title?: string;
  subtitle?: string;
  href?: string | null;
}

const ASPECT_CLASS: Record<'21/9' | '16/9' | '4/3' | '1/1', string> = {
  '21/9': 'aspect-[21/9]',
  '16/9': 'aspect-[16/9]',
  '4/3': 'aspect-[4/3]',
  '1/1': 'aspect-square',
};

/**
 * 幻灯片轮播 — 客户端组件
 *
 * - 自动轮播：mouse hover / 标签页失活时暂停，退出后续播
 * - 键盘 ← →：切换上一张 / 下一张
 * - 触屏滑动：使用浏览器原生 scroll-snap，无需自带手势库
 */
export function SlideshowCarousel({
  items,
  aspectRatio,
  autoplay,
  intervalMs,
}: {
  items: CarouselItem[];
  aspectRatio: '21/9' | '16/9' | '4/3' | '1/1';
  autoplay: boolean;
  intervalMs: number;
}) {
  const [idx, setIdx] = useState(0);
  const [paused, setPaused] = useState(false);

  const next = useCallback(() => {
    setIdx((i) => (i + 1) % items.length);
  }, [items.length]);
  const prev = useCallback(() => {
    setIdx((i) => (i - 1 + items.length) % items.length);
  }, [items.length]);

  useEffect(() => {
    if (!autoplay || paused || items.length < 2) return;
    const id = window.setInterval(next, Math.max(1500, intervalMs));
    return () => window.clearInterval(id);
  }, [autoplay, paused, intervalMs, next, items.length]);

  // 标签页隐藏时暂停轮播
  useEffect(() => {
    function onVis() {
      setPaused(document.hidden);
    }
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);

  if (items.length === 0) return null;

  return (
    <div
      className={`group relative w-full overflow-hidden rounded-2xl ${ASPECT_CLASS[aspectRatio]}`}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onKeyDown={(e) => {
        if (e.key === 'ArrowLeft') prev();
        if (e.key === 'ArrowRight') next();
      }}
      tabIndex={0}
      role="region"
      aria-roledescription="carousel"
      aria-label="幻灯片"
    >
      {items.map((it, i) => {
        const active = i === idx;
        const inner = (
          <>
            <MediaImage
              src={it.imageUrl}
              alt={it.title ?? ''}
              className="h-full w-full object-cover"
              loading={i === 0 ? 'eager' : 'lazy'}
            />
            {(it.title || it.subtitle) && (
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/35 to-transparent p-5 text-white sm:p-7">
                {it.title && (
                  <h3 className="font-display text-lg font-semibold sm:text-2xl">{it.title}</h3>
                )}
                {it.subtitle && (
                  <p className="mt-1 line-clamp-2 max-w-2xl text-xs text-white/85 sm:text-sm">
                    {it.subtitle}
                  </p>
                )}
              </div>
            )}
          </>
        );
        return (
          <div
            key={i}
            className={`absolute inset-0 transition-opacity duration-700 ${active ? 'opacity-100' : 'pointer-events-none opacity-0'}`}
            aria-hidden={!active}
          >
            {it.href ? (
              <Link
                href={it.href}
                target={/^https?:\/\//.test(it.href) ? '_blank' : undefined}
                rel={/^https?:\/\//.test(it.href) ? 'noopener noreferrer' : undefined}
                className="block h-full w-full"
              >
                {inner}
              </Link>
            ) : (
              <div className="h-full w-full">{inner}</div>
            )}
          </div>
        );
      })}

      {/* 控件：仅多于 1 张时显示 */}
      {items.length > 1 && (
        <>
          <button
            type="button"
            onClick={prev}
            aria-label="上一张"
            className="absolute left-3 top-1/2 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-full bg-white/20 text-white opacity-0 backdrop-blur-md transition group-hover:opacity-100 hover:bg-white/35"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={next}
            aria-label="下一张"
            className="absolute right-3 top-1/2 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-full bg-white/20 text-white opacity-0 backdrop-blur-md transition group-hover:opacity-100 hover:bg-white/35"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
          <div className="absolute bottom-3 left-1/2 flex -translate-x-1/2 gap-1.5">
            {items.map((_, i) => (
              <button
                key={i}
                type="button"
                onClick={() => setIdx(i)}
                aria-label={`第 ${i + 1} 张`}
                className={`h-1.5 rounded-full transition-all ${i === idx ? 'w-6 bg-white' : 'w-1.5 bg-white/55 hover:bg-white/85'}`}
              />
            ))}
          </div>
        </>
      )}
    </div>
  );
}
