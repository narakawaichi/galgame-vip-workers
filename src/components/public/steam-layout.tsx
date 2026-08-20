'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Download,
  Calendar,
  Building2,
  Tag as TagIcon,
  Star,
  ExternalLink,
  Cpu,
  MemoryStick,
  HardDrive,
  Monitor,
  Network,
  Disc,
  Volume2,
  Component as ComponentIcon,
  Settings as SettingsIcon,
  ChevronLeft,
  ChevronRight,
  Copy,
  Check,
  Package,
  Wrench,
  Boxes,
  Play,
} from 'lucide-react';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { VideoPlayer } from '@/components/public/video-player';
import { recordDownloadClick } from '@/lib/download-tracking';
import { DownloadReportButton } from '@/components/public/download-report-button';
import { MagnetButton, isMagneticLink } from '@/components/public/magnet-button';
import { MediaImage } from '@/components/public/media-image';
import { RichVideoEnhancer } from '@/components/public/rich-video-enhancer';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

type DownloadKind = 'GAME' | 'DLC' | 'MOD' | 'PATCH' | 'OTHER';

interface Screenshot {
  id?: number;
  path_thumbnail?: string;
  path_full?: string;
}

interface Movie {
  id?: number;
  name?: string;
  thumbnail?: string;
  // 旧版直链：webm / mp4
  webm?: { '480'?: string; max?: string };
  mp4?: { '480'?: string; max?: string };
  // 新版流媒体清单：2024 年起 Steam 部分游戏只下发这些字段
  dash_av1?: string;
  dash_h264?: string;
  hls_h264?: string;
}

interface DownloadLink {
  id: string;
  kind: DownloadKind;
  label: string;
  url: string;
  password: string | null;
  unzipPassword: string | null;
  size: string | null;
  note: string | null;
  /** 已下载次数（来自 DownloadLink.clickCount） */
  clickCount?: number;
}

const DOWNLOAD_KIND_META: Record<
  DownloadKind,
  { label: string; Icon: typeof Package; tone: string }
> = {
  GAME: { label: '游戏本体', Icon: Package, tone: 'text-fuji-600 dark:text-fuji-300' },
  DLC: { label: 'DLC 扩展', Icon: Boxes, tone: 'text-matcha-600 dark:text-matcha-300' },
  MOD: { label: 'MOD 改造', Icon: Wrench, tone: 'text-amber-600 dark:text-amber-300' },
  PATCH: { label: '补丁 / 更新', Icon: Disc, tone: 'text-rose-600 dark:text-rose-300' },
  OTHER: { label: '其他资源', Icon: SettingsIcon, tone: 'text-foreground/65' },
};

const KIND_ORDER: DownloadKind[] = ['GAME', 'DLC', 'MOD', 'PATCH', 'OTHER'];

export interface SteamLayoutProps {
  title: string;
  excerpt: string | null;
  category: { name: string; slug: string } | null;
  /** 文章封面。详情页背景只使用这一张图，Steam 元数据不会参与背景渲染。 */
  coverUrl?: string | null;
  /**
   * 系统 Tag（来自 Post.tags）。包括 Steam genres 自动同步的 + 手动添加的。
   * 用于在标题区渲染可点击的 #tag → /tag/{slug} 链接，替代旧的 Steam 内部 genres chip。
   */
  postTags?: { id: string; name: string; slug: string }[];
  game: {
    headerImage: string | null;
    capsuleImage: string | null;
    developer: string | null;
    publisher: string | null;
    releaseDate: string | null;
    isFree: boolean;
    priceCurrent: string | null;
    priceOriginal: string | null;
    discountPercent: number | null;
    shortDescription: string | null;
    aboutTheGame: string | null;
    pcRequirementsMin: string | null;
    pcRequirementsRec: string | null;
    metacriticScore: number | null;
    metacriticUrl: string | null;
    website: string | null;
    genres: { id: string; description: string }[];
    categories: { id: number; description: string }[];
    screenshots: Screenshot[];
    movies: Movie[];
    downloads: DownloadLink[];
  };
  contentHtml: string;
}

export function SteamLayout({
  title,
  excerpt,
  category,
  coverUrl,
  postTags,
  game,
  contentHtml,
}: SteamLayoutProps) {
  // 详情背景严格使用文章封面。Steam 的背景、header 和 capsule 只服务于
  // 游戏资料与媒体区，不能作为整页底图，否则会把页面带入 Steam 的深色视觉。
  const heroBg = coverUrl ?? null;

  // 旧数据兼容：之前 Steam 抓取会把「关于本作」HTML 存进 game.aboutTheGame
  // 现在改为直接灌入 contentHtml；老文章 contentHtml 为空时 fallback 渲染 aboutTheGame
  const effectiveContent = contentHtml?.trim()
    ? contentHtml
    : game.aboutTheGame
      ? game.aboutTheGame
      : '';

  // 视频 + 截图合并为同一条媒体队列。
  // 视频源选择优先级（兼容性从高到低）：
  //   1. mp4 直链 (max → 480)        : 全部浏览器原生支持
  //   2. webm 直链 (max → 480)       : Chrome / Firefox 原生
  //   3. HLS 清单 (hls_h264 .m3u8)   : Safari / iOS 原生；其他浏览器需 hls.js（暂未引入）
  // 注：DASH (.mpd) 故意不直接喂 <video>，因为没有任何浏览器原生支持，必须 dash.js。
  //     当只有 dash_* 字段时退化为「不可播」状态，<video> 会触发 onError，UI 会显示封面 + 名称。
  const media = useMemo(
    () =>
      [
        ...game.movies.map((m) => ({
          kind: 'video' as const,
          id: `movie-${m.id ?? Math.random()}`,
          thumb: m.thumbnail ?? game.headerImage ?? '',
          src:
            m.mp4?.max ??
            m.mp4?.['480'] ??
            m.webm?.max ??
            m.webm?.['480'] ??
            m.hls_h264 ??
            '',
          name: m.name,
        })),
        ...game.screenshots.map((s) => ({
          kind: 'image' as const,
          id: `shot-${s.id ?? s.path_thumbnail ?? Math.random()}`,
          thumb: s.path_thumbnail ?? '',
          src: s.path_full ?? s.path_thumbnail ?? '',
          name: undefined as string | undefined,
        })),
        // 关键：即便视频没有可播放 src（dash 清单不能直接喂 <video>），也要进入 media 队列，
        // 至少能在缩略图条里看到视频项，点击后让用户知道存在视频但浏览器无法直接播放。
        // 在 .filter 这里改判 thumb，保证视频项哪怕 src 为空也保留。
      ].filter((m) => (m.kind === 'video' ? m.thumb : m.src)),
    [game.movies, game.screenshots, game.headerImage],
  );

  const [activeIdx, setActiveIdx] = useState(0);
  const active = media[activeIdx];

  // 下载分组：按 kind 排序后归类，前台分多个折叠区块展示
  const downloadGroups = useMemo(() => {
    const groups = new Map<DownloadKind, DownloadLink[]>();
    for (const d of game.downloads) {
      const arr = groups.get(d.kind) ?? [];
      arr.push(d);
      groups.set(d.kind, arr);
    }
    return KIND_ORDER.filter((k) => groups.has(k)).map(
      (k) => [k, groups.get(k)!] as [DownloadKind, DownloadLink[]],
    );
  }, [game.downloads]);

  function goPrev() {
    if (media.length === 0) return;
    setActiveIdx((i) => (i - 1 + media.length) % media.length);
  }
  function goNext() {
    if (media.length === 0) return;
    setActiveIdx((i) => (i + 1) % media.length);
  }

  return (
    <div className="relative isolate overflow-hidden">
      {heroBg && (
        <>
          {/* 唯一背景层；不再双层叠加 */}
          <div
            className="pointer-events-none absolute inset-x-0 top-0 z-0 h-[560px] bg-cover bg-center opacity-55"
            style={{ backgroundImage: `url(${heroBg})` }}
            aria-hidden
          />
          {/* 轻度文字可读性蒙层，避免把封面再压成 Steam 式深色背景。 */}
          <div
            className="pointer-events-none absolute inset-x-0 top-0 z-[1] h-[560px]"
            aria-hidden
            style={{
              background:
                'linear-gradient(180deg, rgba(20,18,32,0.20) 0%, rgba(20,18,32,0.05) 35%, rgba(253,252,248,0) 75%, hsl(var(--background)) 100%)',
            }}
          />
        </>
      )}

      {/* pt 进一步加大：navbar(56px) + 间隔，让标题完全脱离顶栏视觉压迫 */}
      <div className="container relative z-10 pb-8 pt-20 sm:pb-10 sm:pt-28">
        <h1 className="font-display text-2xl font-bold leading-tight sm:text-3xl">{title}</h1>
        {category && (
          <p className="mt-2 text-xs text-foreground/55">
            分类：
            <a href={`/category/${category.slug}`} className="hover:text-primary">
              {category.name}
            </a>
          </p>
        )}

        <div className="mt-6 grid gap-6 lg:grid-cols-[2fr,1fr]">
          {/* 左：媒体轮播
              `min-w-0` 关键 —— 不加的话 grid item 默认 min-width: auto，会被
              内部的 aspect-ratio / 长 URL 文本撑成 intrinsic size，导致 column
              track 远比 2fr 应有的宽度大，最终 MediaStage 比屏幕都宽 */}
          <div className="min-w-0">
            <MediaStage
              active={active}
              title={title}
              hasMultiple={media.length > 1}
              onPrev={goPrev}
              onNext={goNext}
            />
            {media.length > 1 && (
              <ThumbStrip
                media={media}
                activeIdx={activeIdx}
                onPick={setActiveIdx}
              />
            )}
          </div>

          {/* 右：购买卡片 —— 同样需要 min-w-0 防止 capsule img 撑开 */}
          <aside className="min-w-0 space-y-3">
            <div className="overflow-hidden rounded-2xl border border-border/60 bg-card shadow-card-soft">
              {game.capsuleImage && (
                <MediaImage src={game.capsuleImage} alt={title} className="w-full object-cover" />
              )}
              <div className="p-4">
                {excerpt && <p className="text-sm leading-relaxed text-foreground/75">{excerpt}</p>}

                <div className="mt-4 space-y-1.5 text-xs text-foreground/65">
                  {game.developer && (
                    <p className="flex items-center gap-1.5">
                      <Building2 className="h-3 w-3" />
                      开发商：<span className="text-foreground">{game.developer}</span>
                    </p>
                  )}
                  {game.publisher && (
                    <p className="flex items-center gap-1.5">
                      <Building2 className="h-3 w-3" />
                      发行商：<span className="text-foreground">{game.publisher}</span>
                    </p>
                  )}
                  {game.releaseDate && (
                    <p className="flex items-center gap-1.5">
                      <Calendar className="h-3 w-3" />
                      发行日期：<span className="text-foreground">{game.releaseDate}</span>
                    </p>
                  )}
                  {game.metacriticScore && (
                    <p className="flex items-center gap-1.5">
                      <Star className="h-3 w-3 text-amber-500" />
                      Metacritic：
                      {game.metacriticUrl ? (
                        <a
                          href={game.metacriticUrl}
                          target="_blank"
                          rel="noopener nofollow"
                          className="text-primary hover:underline"
                        >
                          {game.metacriticScore}
                        </a>
                      ) : (
                        <span className="text-foreground">{game.metacriticScore}</span>
                      )}
                    </p>
                  )}
                </div>

                {/* 标签 chip：优先用系统 Tag（postTags，可点击跳 /tag/{slug}）；
                    若 Steam genres 中有名字未在 postTags 命中（旧文章未自动同步过），
                    降级为纯文本 chip。两边都为空时不渲染整块。 */}
                {(() => {
                  const tagBySlug = new Map<string, { name: string; slug: string }>();
                  const tagByName = new Map<string, { name: string; slug: string }>();
                  for (const t of postTags ?? []) {
                    tagBySlug.set(t.slug, t);
                    tagByName.set(t.name, t);
                  }
                  // 渲染顺序：先 Steam genres（按 Steam 顺序）；剩下的 postTags（手动添加且未命中 genres）补到最后
                  const used = new Set<string>();
                  const chips: Array<
                    | { kind: 'link'; key: string; name: string; slug: string }
                    | { kind: 'plain'; key: string; name: string }
                  > = [];
                  for (const g of game.genres) {
                    const hit = tagByName.get(g.description);
                    if (hit) {
                      used.add(hit.slug);
                      chips.push({ kind: 'link', key: `g-${g.id}`, name: hit.name, slug: hit.slug });
                    } else {
                      chips.push({ kind: 'plain', key: `g-${g.id}`, name: g.description });
                    }
                  }
                  for (const t of postTags ?? []) {
                    if (used.has(t.slug)) continue;
                    chips.push({ kind: 'link', key: `t-${t.id}`, name: t.name, slug: t.slug });
                  }
                  if (chips.length === 0) return null;
                  return (
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {chips.map((c) =>
                        c.kind === 'link' ? (
                          <a
                            key={c.key}
                            href={`/tag/${c.slug}`}
                            className="rounded-full bg-fuji-500/12 px-2 py-0.5 text-[10px] text-fuji-700 transition hover:bg-fuji-500/25 hover:text-fuji-800 dark:text-fuji-200 dark:hover:text-fuji-100"
                          >
                            <TagIcon className="mr-1 inline h-2.5 w-2.5" />
                            {c.name}
                          </a>
                        ) : (
                          <span
                            key={c.key}
                            className="rounded-full bg-fuji-500/8 px-2 py-0.5 text-[10px] text-fuji-700/80 dark:text-fuji-200/80"
                            title="该标签尚未同步到系统标签，无法跳转"
                          >
                            <TagIcon className="mr-1 inline h-2.5 w-2.5" />
                            {c.name}
                          </span>
                        ),
                      )}
                    </div>
                  );
                })()}

                {/* 价格 / 折扣 / 免费徽章已移除：业务不展示价格信息（区域价格波动 + 维护成本）。 */}

                {game.website && (
                  <a
                    href={game.website}
                    target="_blank"
                    rel="noopener nofollow"
                    className="mt-3 inline-flex items-center gap-1 text-xs text-primary hover:underline"
                  >
                    官方网站
                    <ExternalLink className="h-3 w-3" />
                  </a>
                )}
              </div>
            </div>

            {/* 下载区块：紧贴购买卡片下方，与系统需求同款卡片 + Tab 切换 */}
            {downloadGroups.length > 0 && (
              <DownloadCard groups={downloadGroups} total={game.downloads.length} />
            )}
          </aside>
        </div>

        {/* 正文 + 系统需求 —— 两列都要 min-w-0，否则正文里的长 URL / video
            会把 column track 撑爆 */}
        <div className="mt-10 grid gap-8 lg:grid-cols-[2fr,1fr]">
          <div className="min-w-0">
            {effectiveContent && (
              <section>
                <div
                  id="steam-game-content"
                  className="prose prose-sm max-w-none dark:prose-invert prose-headings:font-display prose-a:text-primary prose-img:rounded-xl [&_video]:aspect-video [&_video]:h-auto [&_video]:w-full [&_video]:rounded-xl [&_video]:bg-black"
                  dangerouslySetInnerHTML={{ __html: effectiveContent }}
                />
                <RichVideoEnhancer rootId="steam-game-content" />
              </section>
            )}
          </div>
          <div className="min-w-0">
            {(game.pcRequirementsMin || game.pcRequirementsRec) && (
              <SystemRequirements min={game.pcRequirementsMin} rec={game.pcRequirementsRec} />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

// ──────────────────────────────────────────────────────────
// 主舞台 + 切换按钮
// ──────────────────────────────────────────────────────────

function MediaStage({
  active,
  title,
  hasMultiple,
  onPrev,
  onNext,
}: {
  active: { kind: 'video' | 'image'; id: string; src: string; thumb: string; name?: string } | undefined;
  title: string;
  hasMultiple: boolean;
  onPrev: () => void;
  onNext: () => void;
}) {
  // 视频降级判定：当 src 为空（只有 dash 清单不能直接喂 video）时，显示封面 + 提示
  const isVideoUnplayable = active?.kind === 'video' && !active.src;

  // 关键三件套：
  //   1. `aspect-video` —— 锁 16:9 比例（CSS aspect-ratio: 16/9）
  //   2. `w-full` —— 撑满父列（因为父列是 grid item 且加了 min-w-0，不会反过来被撑大）
  //   3. `max-h-[70vh]` —— 大屏兜底，最多 70% 视口高，绝不可能比屏幕大
  return (
    <div className="group relative aspect-video w-full max-h-[70vh] overflow-hidden rounded-2xl border border-border/60 bg-black/85 shadow-card-soft">
      {active?.kind === 'video' && !isVideoUnplayable ? (
        // 站点统一播放器：自动适配 mp4 / webm / HLS（hls.js 动态加载），自定义控件风格
        <VideoPlayer
          key={active.id}
          src={active.src}
          poster={active.thumb}
          title={active.name ?? title}
          className="absolute inset-0 max-h-none rounded-none"
        />
      ) : isVideoUnplayable && active ? (
        // 视频降级：只有 dash 清单 → 显示封面 + 文字提示
        <>
          <MediaImage
            src={active.thumb}
            alt={active.id}
            className="absolute inset-0 h-full w-full object-cover opacity-70"
          />
          <div className="absolute inset-0 grid place-items-center bg-black/30 px-6 text-center text-sm text-white">
            <div className="space-y-1">
              <p className="font-medium">视频暂不支持在当前浏览器播放</p>
              <p className="text-xs text-white/70">
                该游戏仅提供 DASH 流，目前播放器尚未集成 DASH 解码
              </p>
            </div>
          </div>
        </>
      ) : active ? (
        <MediaImage
          key={active.id}
          src={active.src}
          alt={title}
          className="absolute inset-0 h-full w-full object-cover"
        />
      ) : (
        <div className="absolute inset-0 grid place-items-center text-foreground/40">暂无媒体</div>
      )}

      {/* 主图上的左右切换按钮：大屏 hover 才显形，移动端常驻 */}
      {hasMultiple && (
        <>
          <button
            type="button"
            onClick={onPrev}
            aria-label="上一张"
            className="absolute left-2 top-1/2 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-full bg-black/45 text-white opacity-100 backdrop-blur transition hover:bg-black/65 sm:opacity-0 sm:group-hover:opacity-100"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
          <button
            type="button"
            onClick={onNext}
            aria-label="下一张"
            className="absolute right-2 top-1/2 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-full bg-black/45 text-white opacity-100 backdrop-blur transition hover:bg-black/65 sm:opacity-0 sm:group-hover:opacity-100"
          >
            <ChevronRight className="h-5 w-5" />
          </button>
        </>
      )}
    </div>
  );
}

// ──────────────────────────────────────────────────────────
// 单行可滑动缩略图条 + 两侧分页箭头
// ──────────────────────────────────────────────────────────

function ThumbStrip({
  media,
  activeIdx,
  onPick,
}: {
  media: { id: string; thumb: string; kind: 'video' | 'image' }[];
  activeIdx: number;
  onPick: (i: number) => void;
}) {
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const [canPrev, setCanPrev] = useState(false);
  const [canNext, setCanNext] = useState(false);

  function update() {
    const el = scrollerRef.current;
    if (!el) return;
    setCanPrev(el.scrollLeft > 4);
    setCanNext(el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
  }
  useEffect(() => {
    update();
    const el = scrollerRef.current;
    if (!el) return;
    el.addEventListener('scroll', update, { passive: true });
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => {
      el.removeEventListener('scroll', update);
      ro.disconnect();
    };
  }, []);

  // 当 active 切换时把对应缩略图滚到可视区
  useEffect(() => {
    const el = scrollerRef.current;
    if (!el) return;
    const item = el.querySelector<HTMLElement>(`[data-idx="${activeIdx}"]`);
    if (item) {
      const left = item.offsetLeft - (el.clientWidth - item.clientWidth) / 2;
      el.scrollTo({ left, behavior: 'smooth' });
    }
  }, [activeIdx]);

  function scrollByPage(dir: -1 | 1) {
    const el = scrollerRef.current;
    if (!el) return;
    el.scrollBy({ left: dir * el.clientWidth * 0.85, behavior: 'smooth' });
  }

  return (
    <div className="relative mt-3">
      {canPrev && (
        <button
          type="button"
          onClick={() => scrollByPage(-1)}
          aria-label="向前滚动缩略图"
          className="absolute left-1 top-1/2 z-10 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-full bg-card/90 text-foreground shadow-md backdrop-blur transition hover:bg-card"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
      )}
      {canNext && (
        <button
          type="button"
          onClick={() => scrollByPage(1)}
          aria-label="向后滚动缩略图"
          className="absolute right-1 top-1/2 z-10 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-full bg-card/90 text-foreground shadow-md backdrop-blur transition hover:bg-card"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      )}
      <div
        ref={scrollerRef}
        className="flex gap-2 overflow-x-auto scroll-smooth pb-1"
        style={{ scrollbarWidth: 'thin', scrollSnapType: 'x mandatory' }}
      >
        {media.map((m, i) => (
          <button
            key={m.id}
            data-idx={i}
            type="button"
            onClick={() => onPick(i)}
            className={cn(
              'relative aspect-video w-[140px] shrink-0 overflow-hidden rounded-lg border-2 transition sm:w-[160px]',
              i === activeIdx
                ? 'border-primary ring-2 ring-primary/30'
                : 'border-transparent opacity-70 hover:opacity-100',
            )}
            style={{ scrollSnapAlign: 'start' }}
          >
            <MediaImage
              src={m.thumb}
              alt=""
              className="h-full w-full object-cover"
              loading="lazy"
            />
            {m.kind === 'video' && (
              <span className="absolute inset-0 grid place-items-center bg-black/30 text-white">
                <Play className="h-5 w-5 fill-current drop-shadow" aria-hidden />
              </span>
            )}
          </button>
        ))}
      </div>
    </div>
  );
}

// ──────────────────────────────────────────────────────────
// 下载区块：单卡 + Tab 切换（参考 SystemRequirements 的视觉语言）
//
// 设计要点：
//   - 把所有 kind 合并到同一张卡（圆角 + 边 + soft shadow），头部一行 Tab
//   - Tab 仅在对应 kind 至少有 1 条下载时显示；PATCH 与 OTHER 合并到「其他」 tab
//   - 切换 Tab 时只重渲列表 body；卡片本身不抖动
//   - DownloadRow 用「圆角 + ring + hover ring 高亮」 + 标签 / 备注 / 主下载按钮 / 复制 chips
// ──────────────────────────────────────────────────────────

/** 前台展示用的 4 个一级 Tab；映射到底层 DownloadKind 的子集 */
type DownloadTab = 'GAME' | 'DLC' | 'MOD' | 'OTHER';

const TAB_META: Record<DownloadTab, { label: string; Icon: typeof Package; tone: string }> = {
  GAME: { label: '游戏本体', Icon: Package, tone: 'text-fuji-600 dark:text-fuji-300' },
  DLC: { label: 'DLC', Icon: Boxes, tone: 'text-matcha-600 dark:text-matcha-300' },
  MOD: { label: 'MOD', Icon: Wrench, tone: 'text-amber-600 dark:text-amber-300' },
  OTHER: { label: '其他', Icon: SettingsIcon, tone: 'text-foreground/65' },
};

const TAB_ORDER: DownloadTab[] = ['GAME', 'DLC', 'MOD', 'OTHER'];

/** DownloadKind → 一级 Tab：PATCH 归到「其他」 */
function kindToTab(k: DownloadKind): DownloadTab {
  if (k === 'PATCH' || k === 'OTHER') return 'OTHER';
  return k;
}

function DownloadCard({
  groups,
  total,
}: {
  groups: [DownloadKind, DownloadLink[]][];
  total: number;
}) {
  const [open, setOpen] = useState(false);

  // 把已有分组按一级 tab 重新归类
  const byTab = useMemo(() => {
    const m = new Map<DownloadTab, DownloadLink[]>();
    for (const [kind, items] of groups) {
      const t = kindToTab(kind);
      const arr = m.get(t) ?? [];
      arr.push(...items);
      m.set(t, arr);
    }
    return m;
  }, [groups]);

  // 仅展示有数据的 tab，按 TAB_ORDER 排
  const visibleTabs = TAB_ORDER.filter((t) => (byTab.get(t)?.length ?? 0) > 0);
  const [tab, setTab] = useState<DownloadTab>(visibleTabs[0] ?? 'GAME');
  const items = byTab.get(tab) ?? [];
  const activeMeta = TAB_META[tab];

  return (
    <>
      <section className="overflow-hidden rounded-2xl border border-border/60 bg-card shadow-card-soft">
        {/* 头部：标题 + 总数 + Tab 切换。和 SystemRequirements 的 header 一致 */}
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border/50 bg-gradient-to-br from-primary/5 to-transparent px-4 py-3">
          <h2 className="inline-flex items-center gap-2 font-display text-base font-semibold">
            <span className="grid h-7 w-7 place-items-center rounded-full bg-primary/10 text-primary">
              <Download className="h-3.5 w-3.5" />
            </span>
            下载
            <span className="ml-1 text-[11px] font-normal text-foreground/55">
              共 {total} 个资源
            </span>
          </h2>
          {visibleTabs.length > 1 && (
            <div className="inline-flex items-center gap-1 rounded-full border border-border/60 bg-background/60 p-0.5 text-[11px] backdrop-blur">
              {visibleTabs.map((t) => {
                const meta = TAB_META[t];
                const TabIconC = meta.Icon;
                const active = tab === t;
                const count = byTab.get(t)?.length ?? 0;
                return (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setTab(t)}
                    className={cn(
                      'inline-flex items-center gap-1 rounded-full px-3 py-1 transition-colors',
                      active
                        ? 'bg-primary text-primary-foreground shadow-glow-fuji'
                        : 'text-foreground/60 hover:bg-foreground/5 hover:text-foreground',
                    )}
                  >
                    <TabIconC className={cn('h-3 w-3', active ? '' : meta.tone)} />
                    {meta.label}
                    <span className={cn('text-[10px]', active ? 'opacity-80' : 'opacity-60')}>
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </header>

        <div className="flex flex-wrap items-center justify-between gap-3 p-4">
          <div className="min-w-0 text-xs text-foreground/60">
            当前分类：
            <span className="font-medium text-foreground">{activeMeta.label}</span>
            <span className="mx-1 text-foreground/35">·</span>
            <span>{items.length} 个资源</span>
          </div>
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="tappable inline-flex h-9 items-center justify-center gap-1.5 rounded-full bg-primary px-4 text-xs font-semibold text-primary-foreground shadow-sm transition hover:brightness-110"
          >
            <Download className="h-3.5 w-3.5" />
            获取下载地址
          </button>
        </div>
      </section>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent size="lg" className="max-h-[85vh] overflow-hidden p-0">
          <div className="border-b border-border/60 px-6 py-5 pr-14">
            <DialogHeader>
              <DialogTitle className="inline-flex items-center gap-2 text-left">
                <Download className="h-5 w-5 text-primary" />
                {activeMeta.label}下载
              </DialogTitle>
              <DialogDescription className="text-left">
                当前分类共 {items.length} 个资源。点击对应资源下载，提取码和解压密码可单独复制。
              </DialogDescription>
            </DialogHeader>
          </div>

          <div className="max-h-[calc(85vh-108px)] overflow-y-auto p-4">
            <ul className="space-y-2">
              {items.map((link) => (
                <DownloadRow key={link.id} link={link} />
              ))}
            </ul>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

function DownloadRow({ link }: { link: DownloadLink }) {
  // 顶部一级 tab 已经标识了大类，这里再用同色调小图标点缀，不抢主信息
  const tabKey = kindToTab(link.kind);
  const RowIcon = TAB_META[tabKey].Icon;
  const tone = TAB_META[tabKey].tone;

  return (
    <li
      className="group flex flex-wrap items-start gap-3 rounded-xl bg-background/40 p-3 ring-1 ring-border/30 transition-all hover:bg-background/70 hover:ring-primary/40 sm:flex-nowrap sm:items-center"
    >
      <span
        className={cn(
          'grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-primary/8',
          tone,
        )}
      >
        <RowIcon className="h-4 w-4" />
      </span>

      <div className="min-w-0 flex-1 basis-[calc(100%-48px)] sm:basis-0">
        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
          <p className="min-w-0 max-w-full truncate text-sm font-medium">
            {link.label}
          </p>
        </div>
        <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-foreground/60">
          {link.size && (
            <span className="inline-flex items-center gap-0.5">
              <HardDrive className="h-3 w-3" />
              {link.size}
            </span>
          )}
          {typeof link.clickCount === 'number' && link.clickCount > 0 && (
            <span
              className="inline-flex items-center gap-0.5 text-foreground/55"
              title="累计下载点击数"
            >
              <Download className="h-3 w-3" />
              {formatCount(link.clickCount)}
            </span>
          )}
          {link.note && <span className="line-clamp-1">{link.note}</span>}
        </div>
        {(link.password || link.unzipPassword) && (
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
            {link.password && <CopyChip label="提取码" value={link.password} />}
            {link.unzipPassword && <CopyChip label="解压密码" value={link.unzipPassword} />}
          </div>
        )}
      </div>

      {/* 主下载按钮：磁力 / ed2k 用专用复制按钮；http(s) 网盘用 a[href]。
          普通链接 onClick 触发 sendBeacon 上报，不阻塞跳转。 */}
      {isMagneticLink(link.url) ? (
        <MagnetButton
          url={link.url}
          linkId={link.id}
          size={link.size}
          className="ml-12 w-[calc(100%-48px)] justify-center sm:ml-0 sm:w-auto"
        />
      ) : (
        <a
          href={link.url}
          target="_blank"
          rel="noopener nofollow"
          onClick={() => recordDownloadClick(link.id)}
          className="tappable ml-12 inline-flex w-[calc(100%-48px)] shrink-0 items-center justify-center gap-1.5 rounded-full bg-primary px-4 py-2 text-xs font-medium text-primary-foreground shadow-sm transition hover:brightness-110 active:scale-[0.98] sm:ml-0 sm:w-auto"
        >
          <Download className="h-3.5 w-3.5" />
          <span>下载</span>
        </a>
      )}
      <DownloadReportButton linkId={link.id} className="ml-12 sm:ml-0" />
    </li>
  );
}

/** 数字简写：1234 → "1.2k"，避免「已下载」过长挤压布局 */
function formatCount(n: number): string {
  if (n < 1000) return String(n);
  if (n < 10_000) return `${(n / 1000).toFixed(1).replace(/\.0$/, '')}k`;
  if (n < 1_000_000) return `${Math.round(n / 1000)}k`;
  return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, '')}m`;
}

function CopyChip({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      toast.success(`${label}已复制：${value}`);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      toast.error('复制失败，请长按选中复制');
    }
  }
  return (
    <button
      type="button"
      onClick={copy}
      title={`点击复制${label}`}
      className={cn(
        'tappable inline-flex max-w-full items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium transition sm:max-w-none',
        copied
          ? 'border-matcha-500/60 bg-matcha-500/10 text-matcha-700 dark:text-matcha-200'
          : 'border-border/60 bg-background/60 text-foreground/75 hover:border-primary hover:text-primary',
      )}
    >
      {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
      <span className="text-foreground/55">{label}</span>
      <code className="min-w-0 truncate rounded bg-foreground/5 px-1 font-mono text-[10.5px] text-foreground">
        {value}
      </code>
    </button>
  );
}

// ──────────────────────────────────────────────────────────
// 系统需求 · 智能解析 + 卡片化展示
// ──────────────────────────────────────────────────────────

interface SpecRow {
  /** 标签关键字（OS / CPU / GPU / RAM / Storage 等） */
  key: SpecKey;
  /** 中文标签（来自原 HTML 解析；如「操作系统」「处理器」） */
  label: string;
  /** 内容（HTML 已转纯文本） */
  value: string;
}

type SpecKey =
  | 'os'
  | 'cpu'
  | 'memory'
  | 'gpu'
  | 'directx'
  | 'storage'
  | 'network'
  | 'sound'
  | 'addl'
  | 'other';

const KEY_ICON: Record<SpecKey, React.ComponentType<{ className?: string }>> = {
  os: Monitor,
  cpu: Cpu,
  memory: MemoryStick,
  gpu: ComponentIcon,
  directx: Disc,
  storage: HardDrive,
  network: Network,
  sound: Volume2,
  addl: SettingsIcon,
  other: SettingsIcon,
};

/** 把标签文本（中/英文混合）映射到一个 SpecKey */
function keyOf(label: string): SpecKey {
  const l = label.toLowerCase();
  if (/(操作系统|系统|os)/i.test(l)) return 'os';
  if (/(处理器|cpu)/i.test(l)) return 'cpu';
  if (/(内存|memory|ram)/i.test(l)) return 'memory';
  if (/(显卡|graphics|gpu|video card)/i.test(l)) return 'gpu';
  if (/directx/i.test(l)) return 'directx';
  if (/(存储|storage|hard drive|disk space)/i.test(l)) return 'storage';
  if (/(网络|network|internet|broadband)/i.test(l)) return 'network';
  if (/(声卡|sound card|audio)/i.test(l)) return 'sound';
  if (/(附加|other|additional)/i.test(l)) return 'addl';
  return 'other';
}

/**
 * 解析 Steam 风格的 PC 需求 HTML（如：
 * `<strong>操作系统:</strong> Windows 10<br><strong>处理器:</strong> i5...`），
 * 提取 `[label, value]` 列表。失败时返回空数组（调用方走 prose 兜底）。
 */
function parseRequirements(html: string): SpecRow[] {
  // 去掉外层加粗的「最低配置」「推荐配置」说明
  let s = html.replace(/<strong>(?:最低|推荐|最低配置|推荐配置)[:：]?<\/strong>/gi, '');
  // 把 <br>、</li> 当行分隔符
  s = s.replace(/<br\s*\/?>/gi, '\n').replace(/<\/li>/gi, '\n');
  // 拆分 <li> 列表
  const items: string[] = [];
  const liRe = /<li[^>]*>([\s\S]*?)(?=<li|$)/gi;
  let m: RegExpExecArray | null;
  while ((m = liRe.exec(s)) !== null) items.push(m[1]);
  // 没有 li 时按行
  const lines = (items.length > 0 ? items : s.split('\n')).map((x) =>
    x.replace(/<\/?[^>]+>/g, '').replace(/\s+/g, ' ').trim(),
  );
  const rows: SpecRow[] = [];
  for (const line of lines) {
    if (!line) continue;
    const sp = line.split(/[:：]/);
    if (sp.length >= 2) {
      const label = sp.shift()!.trim();
      const value = sp.join(':').trim();
      if (label && value) rows.push({ key: keyOf(label), label, value });
    }
  }
  return rows;
}

function SystemRequirements({
  min,
  rec,
}: {
  min: string | null;
  rec: string | null;
}) {
  const [tab, setTab] = useState<'min' | 'rec'>(min ? 'min' : 'rec');
  const html = tab === 'min' ? min : rec;

  const rows = useMemo(() => (html ? parseRequirements(html) : []), [html]);
  const hasBoth = !!min && !!rec;

  return (
    <section className="overflow-hidden rounded-2xl border border-border/60 bg-card shadow-card-soft">
      {/* 头部：标题 + tab 切换 */}
      <header className="flex items-center justify-between gap-3 border-b border-border/50 bg-gradient-to-br from-primary/5 to-transparent px-4 py-3">
        <h2 className="inline-flex items-center gap-2 font-display text-base font-semibold">
          <span className="grid h-7 w-7 place-items-center rounded-full bg-primary/10 text-primary">
            <Cpu className="h-3.5 w-3.5" />
          </span>
          系统需求
        </h2>
        {hasBoth && (
          <div className="inline-flex items-center gap-1 rounded-full border border-border/60 bg-background/60 p-0.5 text-[11px] backdrop-blur">
            <SpecTabBtn active={tab === 'min'} onClick={() => setTab('min')}>
              最低
            </SpecTabBtn>
            <SpecTabBtn active={tab === 'rec'} onClick={() => setTab('rec')}>
              推荐
            </SpecTabBtn>
          </div>
        )}
      </header>

      {/* 主体 */}
      <div className="p-4">
        {rows.length > 0 ? (
          <ul className="space-y-2">
            {rows.map((r, i) => {
              const Icon = KEY_ICON[r.key];
              return (
                <li
                  key={i}
                  className="grid grid-cols-[28px_70px_1fr] items-start gap-2.5 rounded-xl bg-background/40 p-2.5 ring-1 ring-border/30 transition-colors hover:ring-primary/40"
                >
                  <span className="grid h-7 w-7 place-items-center rounded-lg bg-primary/8 text-primary">
                    <Icon className="h-3.5 w-3.5" />
                  </span>
                  <span className="line-clamp-1 pt-0.5 text-[11px] font-medium uppercase tracking-wider text-foreground/55">
                    {r.label}
                  </span>
                  <span className="text-xs leading-relaxed text-foreground">
                    {r.value}
                  </span>
                </li>
              );
            })}
          </ul>
        ) : html ? (
          // 解析失败：兜底 prose 渲染
          <div
            className="prose prose-xs max-w-none text-foreground/85 dark:prose-invert prose-li:my-0.5 prose-strong:text-foreground"
            dangerouslySetInnerHTML={{ __html: html }}
          />
        ) : (
          <p className="py-2 text-center text-xs text-foreground/45">
            暂无数据
          </p>
        )}
      </div>
    </section>
  );
}

function SpecTabBtn({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'rounded-full px-3 py-1 transition-colors',
        active
          ? 'bg-primary text-primary-foreground shadow-glow-fuji'
          : 'text-foreground/60 hover:bg-foreground/5 hover:text-foreground',
      )}
    >
      {children}
    </button>
  );
}
