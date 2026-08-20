'use client';

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Download,
  Maximize2,
  Minimize2,
  RotateCw,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { MediaImage } from './media-image';

export interface GalleryImage {
  id: string;
  url: string;
  caption?: string | null;
  width?: number | null;
  height?: number | null;
}

const ZOOM_STEP = 0.25;
const ZOOM_MIN = 0.5;
const ZOOM_MAX = 4;

/**
 * 写真图集 + 全屏灯箱。
 *
 * 灯箱布局（自上而下）：
 *  - 顶栏（左：序号 / caption；右：缩放 + 旋转 + 全屏 + 下载 + 关闭）
 *  - 主图区域（点击空白关闭；点图片不关闭；左右大箭头切图；图片切换有交叉淡入）
 *  - 底部缩略图条（**默认折叠**：只露一行小图标按钮；点开按钮才显示完整缩略图条）
 *
 * 视觉与性能要点：
 *  - 遮罩层用 `bg-zinc-950/96`（黑灰）而非 `backdrop-blur-*`：模糊太重压不住对比度，
 *    按钮看不清；纯黑灰对比强烈、GPU 也省。
 *  - 图片默认 `max-h-[82vh] max-w-[88vw]`，留出顶栏 / 底栏 / 翻页按钮的呼吸空间，
 *    避免「图大到挡住按钮」。
 *  - 出场 / 关闭 / 切图都走 transform + opacity，纯合成层动画，不会触发 reflow。
 */
export function PhotoGallery({ images }: { images: GalleryImage[] }) {
  const [active, setActive] = useState<number | null>(null);
  const [zoom, setZoom] = useState(1);
  const [rotate, setRotate] = useState(0);
  const [isFs, setIsFs] = useState(false);
  /** 缩略图条是否展开（默认折叠以节省纵向空间） */
  const [thumbsOpen, setThumbsOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  /** 当前切图的 key —— 让图片节点重新挂载触发淡入 */
  const [imgKey, setImgKey] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);
  const thumbsRef = useRef<HTMLDivElement>(null);

  const open = active !== null;
  // 关闭过程中 active=null 后，images[active] 会变 undefined，灯箱出场动画跳不起来。
  // 用 ref 缓存最后一张可见图片，关闭动画期间仍渲染。
  const lastCurRef = useRef<GalleryImage | null>(null);
  if (open && active !== null) lastCurRef.current = images[active] ?? null;
  const cur = open && active !== null ? images[active] : lastCurRef.current;

  // 确保 createPortal 仅在浏览器渲染（避免 SSR 期间 document is not defined）
  useEffect(() => {
    setMounted(true);
  }, []);

  // 切换图片：重置缩放旋转 + 触发图片 fade
  useEffect(() => {
    setZoom(1);
    setRotate(0);
    setImgKey((k) => k + 1);
  }, [active]);

  // 当前缩略图自动滚入视野（仅在缩略图展开时）
  useEffect(() => {
    if (active === null || !thumbsOpen) return;
    const el = thumbsRef.current?.querySelector<HTMLElement>(`[data-i="${active}"]`);
    el?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
  }, [active, thumbsOpen]);

  // 灯箱打开时锁定 body 滚动
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);

  // 键盘
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (isFs) {
          document.exitFullscreen?.();
        } else {
          setActive(null);
        }
        return;
      }
      if (e.key === 'ArrowLeft') {
        setActive((i) => (i === null ? null : Math.max(0, i - 1)));
      } else if (e.key === 'ArrowRight') {
        setActive((i) =>
          i === null ? null : Math.min(images.length - 1, i + 1),
        );
      } else if (e.key === '+' || e.key === '=') {
        setZoom((z) => Math.min(ZOOM_MAX, +(z + ZOOM_STEP).toFixed(2)));
      } else if (e.key === '-' || e.key === '_') {
        setZoom((z) => Math.max(ZOOM_MIN, +(z - ZOOM_STEP).toFixed(2)));
      } else if (e.key === '0') {
        setZoom(1);
        setRotate(0);
      } else if (e.key.toLowerCase() === 'r') {
        setRotate((r) => (r + 90) % 360);
      } else if (e.key.toLowerCase() === 'f') {
        toggleFs();
      } else if (e.key.toLowerCase() === 't') {
        setThumbsOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, images.length, isFs]);

  // 全屏 API 同步
  useEffect(() => {
    const onChange = () => setIsFs(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);

  function toggleFs() {
    if (!containerRef.current) return;
    if (!document.fullscreenElement) {
      containerRef.current.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  }

  return (
    <>
      {/* 写真瀑布流：手机 2 列 → 平板 3 列 → 桌面 4-5 列 → 超宽屏 6-7 列；
          break-inside-avoid 避免某条目被列分割；col span 用 `column-count` 实现真正的瀑布而非 grid */}
      <div className="columns-2 gap-2 sm:gap-3 md:columns-3 lg:columns-4 xl:columns-5 2xl:columns-6 3xl:columns-7 [&>*]:mb-2 sm:[&>*]:mb-3 [&>*]:break-inside-avoid">
        {images.map((img, i) => (
          <button
            key={img.id}
            type="button"
            onClick={() => setActive(i)}
            className="block w-full overflow-hidden rounded-2xl border border-border/60 bg-card shadow-card-soft transition-all duration-200 ease-out hover:-translate-y-0.5 hover:shadow-card-float will-change-transform"
          >
            <MediaImage
              src={img.url}
              alt={img.caption ?? `图 ${i + 1}`}
              loading="lazy"
              className="block h-auto w-full"
            />
          </button>
        ))}
      </div>

      {mounted &&
        cur &&
        createPortal(
          <div
            ref={containerRef}
            data-state={open ? 'open' : 'closed'}
            aria-hidden={!open}
            className={cn(
              'fixed inset-0 z-[100] flex flex-col text-white',
              // 遮罩层颜色：黑灰（zinc-950 + 95% 不透明）—— 不用模糊，按钮看清
              'bg-zinc-950/95',
              'data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0',
              open ? 'opacity-100' : 'pointer-events-none opacity-0',
            )}
            role="dialog"
            aria-modal="true"
            aria-label="图片预览"
            onClick={(e) => {
              // 仅点击遮罩本身才关闭，不阻止内层按钮
              if (e.target === e.currentTarget) setActive(null);
            }}
          >
            {/* 顶栏：随灯箱整体一起淡入；额外 translateY 入场更优雅 */}
            <header
              className={cn(
                'flex items-center justify-between gap-3 px-4 py-3',
                'data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:slide-out-to-top-2 data-[state=open]:slide-in-from-top-2',
                open ? 'translate-y-0 opacity-100' : '-translate-y-2 opacity-0',
              )}
              data-state={open ? 'open' : 'closed'}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="min-w-0 flex-1">
                <div className="font-mono text-xs text-white/55">
                  {active! + 1} / {images.length}
                </div>
                {cur.caption && (
                  <div className="mt-0.5 line-clamp-1 text-sm text-white/85">
                    {cur.caption}
                  </div>
                )}
              </div>
              <div className="flex items-center gap-1">
                <ToolbarButton
                  title="缩小 (−)"
                  onClick={() =>
                    setZoom((z) => Math.max(ZOOM_MIN, +(z - ZOOM_STEP).toFixed(2)))
                  }
                  disabled={zoom <= ZOOM_MIN}
                >
                  <ZoomOut className="h-4 w-4" />
                </ToolbarButton>
                <span className="w-12 text-center text-[11px] tabular-nums text-white/65">
                  {Math.round(zoom * 100)}%
                </span>
                <ToolbarButton
                  title="放大 (+)"
                  onClick={() =>
                    setZoom((z) => Math.min(ZOOM_MAX, +(z + ZOOM_STEP).toFixed(2)))
                  }
                  disabled={zoom >= ZOOM_MAX}
                >
                  <ZoomIn className="h-4 w-4" />
                </ToolbarButton>
                <ToolbarButton title="旋转 (R)" onClick={() => setRotate((r) => (r + 90) % 360)}>
                  <RotateCw className="h-4 w-4" />
                </ToolbarButton>
                <ToolbarButton title={isFs ? '退出全屏 (F)' : '全屏 (F)'} onClick={toggleFs}>
                  {isFs ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
                </ToolbarButton>
                <a
                  href={cur.url}
                  target="_blank"
                  rel="noopener"
                  download
                  title="下载原图"
                  className="grid h-9 w-9 place-items-center rounded-full text-white/85 transition-colors duration-150 hover:bg-white/10 hover:text-white"
                >
                  <Download className="h-4 w-4" />
                </a>
                <ToolbarButton title="关闭 (Esc)" onClick={() => setActive(null)}>
                  <X className="h-4 w-4" />
                </ToolbarButton>
              </div>
            </header>

            {/* 主图 */}
            <div className="relative flex-1 overflow-hidden">
              {/* 左右翻页按钮 */}
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setActive((i) => (i === null ? null : Math.max(0, i - 1)));
                }}
                disabled={active === 0}
                className={cn(
                  'absolute left-3 top-1/2 z-10 grid h-12 w-12 -translate-y-1/2 place-items-center rounded-full text-white transition-all duration-200',
                  active === 0
                    ? 'cursor-not-allowed opacity-30'
                    : 'bg-white/10 hover:bg-white/25 hover:scale-105',
                )}
                aria-label="上一张"
              >
                <ChevronLeft className="h-6 w-6" />
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setActive((i) =>
                    i === null ? null : Math.min(images.length - 1, i + 1),
                  );
                }}
                disabled={active === images.length - 1}
                className={cn(
                  'absolute right-3 top-1/2 z-10 grid h-12 w-12 -translate-y-1/2 place-items-center rounded-full text-white transition-all duration-200',
                  active === images.length - 1
                    ? 'cursor-not-allowed opacity-30'
                    : 'bg-white/10 hover:bg-white/25 hover:scale-105',
                )}
                aria-label="下一张"
              >
                <ChevronRight className="h-6 w-6" />
              </button>

              <div
                className="grid h-full w-full place-items-center overflow-auto p-4"
                onClick={() => setActive(null)}
              >
                {/* key={imgKey} 让 React 卸载旧节点 → 新节点带 fade-in
                    动画属性放 `animation` 是为了「每次切图都从头跑一次」，
                    用 transition 切图会因为 src 还在加载而看不到效果 */}
                <MediaImage
                  key={`${cur.id}-${imgKey}`}
                  src={cur.url}
                  alt={cur.caption ?? ''}
                  onClick={(e) => e.stopPropagation()}
                  className="select-none animate-in fade-in zoom-in-95 duration-200 transition-transform ease-out"
                  style={{
                    // 默认 82vh / 88vw —— 留出顶栏 + 底栏 + 翻页按钮空间，
                    // 不再像旧版本 88vh / 92vw 那样紧贴边缘。
                    maxHeight: zoom <= 1 ? '82vh' : 'none',
                    maxWidth: zoom <= 1 ? '88vw' : 'none',
                    transform: `scale(${zoom}) rotate(${rotate}deg)`,
                  }}
                  draggable={false}
                />
              </div>
            </div>

            {/* 底部缩略图条：默认折叠 —— 只显示一个展开按钮节省空间 */}
            <div
              className={cn(
                'border-t border-white/10 bg-black/40',
                'data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:slide-out-to-bottom-2 data-[state=open]:slide-in-from-bottom-2',
                open ? 'translate-y-0 opacity-100' : 'translate-y-2 opacity-0',
              )}
              data-state={open ? 'open' : 'closed'}
              onClick={(e) => e.stopPropagation()}
            >
              {/* 展开 / 收起切换条 */}
              <button
                type="button"
                onClick={() => setThumbsOpen((v) => !v)}
                className="flex w-full items-center justify-center gap-1 py-1.5 text-[11px] text-white/55 transition-colors hover:bg-white/5 hover:text-white/85"
                title={thumbsOpen ? '收起缩略图 (T)' : '展开缩略图 (T)'}
              >
                {thumbsOpen ? (
                  <>
                    <ChevronDown className="h-3.5 w-3.5" />
                    <span>收起缩略图</span>
                  </>
                ) : (
                  <>
                    <ChevronUp className="h-3.5 w-3.5" />
                    <span>共 {images.length} 张 · 展开缩略图</span>
                  </>
                )}
              </button>

              {/* 实际缩略图条：使用 shadcn animate-in/out 状态动画 */}
              <div
                className={cn(
                  'overflow-hidden',
                  'data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=open]:slide-in-from-top-2',
                  !thumbsOpen && 'hidden',
                )}
                data-state={thumbsOpen ? 'open' : 'closed'}
                aria-hidden={!thumbsOpen}
              >
                <div className="overflow-hidden">
                  <div
                    ref={thumbsRef}
                    className="flex gap-1.5 overflow-x-auto px-3 pb-2"
                  >
                    {images.map((img, i) => (
                      <button
                        key={img.id}
                        data-i={i}
                        type="button"
                        onClick={() => setActive(i)}
                        className={cn(
                          'relative h-[64px] w-[88px] shrink-0 overflow-hidden rounded-md border-2 transition-all duration-200',
                          i === active
                            ? 'border-primary ring-2 ring-primary/40 scale-105'
                            : 'border-transparent opacity-55 hover:scale-105 hover:opacity-100',
                        )}
                        title={img.caption ?? `图 ${i + 1}`}
                      >
                        <MediaImage
                          src={img.url}
                          alt=""
                          loading="lazy"
                          className="h-full w-full object-cover"
                        />
                        <span className="absolute bottom-0 right-0 rounded-tl bg-black/55 px-1 font-mono text-[9px] text-white/80">
                          {i + 1}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}

function ToolbarButton({
  children,
  onClick,
  disabled,
  title,
}: {
  children: React.ReactNode;
  onClick: () => void;
  disabled?: boolean;
  title?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={title}
      aria-label={title}
      className={cn(
        'grid h-9 w-9 place-items-center rounded-full text-white/85 transition-all duration-150',
        disabled
          ? 'cursor-not-allowed opacity-30'
          : 'hover:bg-white/15 hover:text-white hover:scale-105 active:scale-95',
      )}
    >
      {children}
    </button>
  );
}
