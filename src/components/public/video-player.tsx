'use client';

/**
 * 站点统一视频播放器（Shiori VideoPlayer）
 *
 * 设计目标：
 *   1. UI 风格与 SteamLayout / 站点整体一致：玻璃拟态 + 紫色主色调（fuji）+ 圆角；
 *   2. 兼容多源：原生 mp4 / webm 直链 + HLS（.m3u8）流媒体清单；
 *      - DASH (.mpd) 暂不支持播放（无主流轻量库），调用方应优先传 hls 或直链。
 *   3. 自定义控件取代浏览器原生 controls，行为对齐 YouTube / B 站等主流播放器：
 *      - 大中央播放按钮、点击/双击切换播放与全屏
 *      - 底部控件栏：播放、进度、当前/总时长、音量、倍速、画中画、全屏
 *      - 鼠标 2.5s 不动 / 离开容器 → 控件淡出（仅当正在播放）
 *      - 加载中显示居中 spinner
 *      - 出错时回调 onError，由父组件渲染降级 UI
 *   4. 键盘：空格 = 播放/暂停；左右 = 后退/前进 5s；上下 = 音量；F = 全屏；M = 静音
 *
 * 性能：
 *   - hls.js 通过动态 import 引入，不影响首屏 bundle，仅在播放 .m3u8 时按需加载。
 *   - Safari / iOS 原生支持 HLS，不会加载 hls.js。
 */

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import {
  Play,
  Pause,
  Volume2,
  VolumeX,
  Maximize,
  Minimize,
  ChevronLeft,
  ChevronRight,
  Gauge,
  PictureInPicture2,
  Loader2,
  RotateCcw,
} from 'lucide-react';
import { cn } from '@/lib/utils';

export interface VideoPlayerProps {
  /** 视频 URL，可为 mp4 / webm 直链或 .m3u8 HLS 清单 */
  src: string;
  /** 封面图，未播放前展示 */
  poster?: string;
  /** 用于 a11y 与 onError fallback 标识 */
  title?: string;
  /** 自动播放（建议同时静音，否则浏览器会拦截） */
  autoPlay?: boolean;
  /** 静音播放 */
  muted?: boolean;
  /** 循环 */
  loop?: boolean;
  /** 播放出错时回调，父组件可显示降级 UI */
  onError?: () => void;
  /** 播放结束时回调，父组件可切下一集 */
  onEnded?: () => void;
  /** 播放进度回调，用于外层做播放记忆 */
  onTimeUpdate?: (currentTime: number, duration: number) => void;
  /** 初始跳转时间，用于恢复上次播放位置 */
  initialTime?: number;
  /** 上一集按钮，传入后显示在底部播放按钮左侧 */
  onPrevious?: () => void;
  /** 下一集按钮，传入后显示在底部播放按钮右侧 */
  onNext?: () => void;
  /** 是否存在上一集 */
  hasPrevious?: boolean;
  /** 是否存在下一集 */
  hasNext?: boolean;
  /** 额外样式 */
  className?: string;
  /**
   * 容器纵横比；传入后覆盖默认的 16:9。
   *
   * - number: width / height (例如 9/16)
   * - string: CSS aspect-ratio 字面量 (例如 "9 / 16")
   *
   * 主要给已知 width/height 的内嵌媒体场景用，
   * 避免竖屏视频被 16:9 框成两侧大片黑边。
   */
  aspectRatio?: number | string;
}

const PLAYBACK_RATES = [0.5, 0.75, 1, 1.25, 1.5, 2] as const;

function formatTime(sec: number): string {
  if (!isFinite(sec) || sec < 0) return '0:00';
  const s = Math.floor(sec);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
  }
  return `${m}:${String(r).padStart(2, '0')}`;
}

/** 判断 URL 是否为 HLS 清单 */
function isHlsUrl(url: string): boolean {
  const raw = url.trim();
  if (!raw) return false;
  try {
    const parsed = new URL(
      raw,
      typeof window === 'undefined' ? 'http://local.invalid' : window.location.href,
    );
    return (
      /\.m3u8$/i.test(parsed.pathname) ||
      /(?:^|[?&])(?:format|type|ext)=m3u8(?:&|$)/i.test(parsed.search)
    );
  } catch {
    return /\.m3u8(?:$|[?#&])/i.test(raw) || /(?:format|type|ext)=m3u8/i.test(raw);
  }
}

export function VideoPlayer({
  src,
  poster,
  title,
  autoPlay = false,
  muted: mutedProp = false,
  loop = false,
  onError,
  onEnded,
  onTimeUpdate,
  initialTime,
  onPrevious,
  onNext,
  hasPrevious = false,
  hasNext = false,
  className,
  aspectRatio,
}: VideoPlayerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const hideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // 播放状态
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [buffered, setBuffered] = useState(0);
  const [muted, setMuted] = useState(mutedProp);
  const [volume, setVolume] = useState(1);
  const [rate, setRate] = useState(1);
  const [showRate, setShowRate] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [pip, setPip] = useState(false);
  const [loading, setLoading] = useState(false);
  const [hasStarted, setHasStarted] = useState(false);
  const [errored, setErrored] = useState(false);
  const [controlsVisible, setControlsVisible] = useState(true);
  const [seekHover, setSeekHover] = useState<{ x: number; t: number } | null>(null);

  // ────────────────────────── 源加载（HLS 自动适配） ──────────────────────────

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !src) return;

    setErrored(false);
    setLoading(true);
    setHasStarted(false);
    setCurrentTime(0);
    setDuration(0);
    setBuffered(0);

    let destroyed = false;
    let fatalRecoverAttempted = false;
    const failPlayback = () => {
      setLoading(false);
      setErrored(true);
      onError?.();
    };
    // hls.js 实例：用最小接口约束，避免把 hls.js 静态类型打进首屏路径
    let hls: { destroy: () => void; startLoad: () => void; recoverMediaError: () => void } | null = null;

    const useHls = isHlsUrl(src);
    const canNativeHls = video.canPlayType('application/vnd.apple.mpegurl') !== '';

    video.removeAttribute('src');
    try {
      video.load();
    } catch {
      /* noop */
    }

    if (useHls && !canNativeHls) {
      // Chrome/Firefox/Edge 桌面端：用 hls.js MSE 接管
      (async () => {
        try {
          const mod = await import('hls.js');
          const Hls = mod.default;
          if (destroyed) return;
          if (!Hls.isSupported()) {
            failPlayback();
            return;
          }
          const instance = new Hls({
            // 较保守的缓冲：避免长视频抢占太多内存
            maxBufferLength: 30,
            maxMaxBufferLength: 60,
            lowLatencyMode: false,
            backBufferLength: 30,
            enableWorker: true,
            autoStartLoad: true,
          });
          instance.attachMedia(video);
          instance.on(Hls.Events.MEDIA_ATTACHED, () => {
            instance.loadSource(src);
          });
          instance.on(Hls.Events.MANIFEST_PARSED, () => {
            setLoading(false);
          });
          instance.on(Hls.Events.ERROR, (_evt, data) => {
            if (!data.fatal) return;

            // hls.js 的 fatal 不一定不可恢复：网络抖动重拉，媒体解码错误尝试 recover。
            if (!fatalRecoverAttempted && data.type === Hls.ErrorTypes.NETWORK_ERROR) {
              fatalRecoverAttempted = true;
              instance.startLoad();
              return;
            }
            if (!fatalRecoverAttempted && data.type === Hls.ErrorTypes.MEDIA_ERROR) {
              fatalRecoverAttempted = true;
              instance.recoverMediaError();
              return;
            }
            failPlayback();
          });
          hls = instance;
        } catch {
          failPlayback();
        }
      })();
    } else {
      // mp4 / webm / Safari 上的 m3u8 → 直接喂给 video
      video.src = src;
      // 部分浏览器需要显式 load 才会重新加载源
      try {
        video.load();
      } catch {
        /* noop */
      }
    }

    return () => {
      destroyed = true;
      if (hls) {
        try {
          hls.destroy();
        } catch {
          /* noop */
        }
      }
    };
  }, [src, onError]);

  // ────────────────────────── 媒体事件订阅 ──────────────────────────

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    const onPlay = () => setPlaying(true);
    const onPause = () => setPlaying(false);
    const onTime = () => {
      setCurrentTime(video.currentTime);
      onTimeUpdate?.(video.currentTime, video.duration || 0);
    };
    const onDur = () => setDuration(video.duration || 0);
    const onWaiting = () => setLoading(true);
    const onPlaying = () => {
      setLoading(false);
      setHasStarted(true);
    };
    const onCanPlay = () => setLoading(false);
    const onProgress = () => {
      try {
        const b = video.buffered;
        if (b.length > 0) setBuffered(b.end(b.length - 1));
      } catch {
        /* noop */
      }
    };
    const onVol = () => {
      setMuted(video.muted);
      setVolume(video.volume);
    };
    const onRate = () => setRate(video.playbackRate);
    const onErrorEvt = () => {
      setErrored(true);
      onError?.();
    };
    const onEndedEvt = () => onEnded?.();
    const onEnter = () => setPip(true);
    const onLeave = () => setPip(false);

    video.addEventListener('play', onPlay);
    video.addEventListener('pause', onPause);
    video.addEventListener('timeupdate', onTime);
    video.addEventListener('durationchange', onDur);
    video.addEventListener('loadedmetadata', onDur);
    video.addEventListener('waiting', onWaiting);
    video.addEventListener('playing', onPlaying);
    video.addEventListener('canplay', onCanPlay);
    video.addEventListener('progress', onProgress);
    video.addEventListener('volumechange', onVol);
    video.addEventListener('ratechange', onRate);
    video.addEventListener('error', onErrorEvt);
    video.addEventListener('ended', onEndedEvt);
    video.addEventListener('enterpictureinpicture', onEnter);
    video.addEventListener('leavepictureinpicture', onLeave);

    return () => {
      video.removeEventListener('play', onPlay);
      video.removeEventListener('pause', onPause);
      video.removeEventListener('timeupdate', onTime);
      video.removeEventListener('durationchange', onDur);
      video.removeEventListener('loadedmetadata', onDur);
      video.removeEventListener('waiting', onWaiting);
      video.removeEventListener('playing', onPlaying);
      video.removeEventListener('canplay', onCanPlay);
      video.removeEventListener('progress', onProgress);
      video.removeEventListener('volumechange', onVol);
      video.removeEventListener('ratechange', onRate);
      video.removeEventListener('error', onErrorEvt);
      video.removeEventListener('ended', onEndedEvt);
      video.removeEventListener('enterpictureinpicture', onEnter);
      video.removeEventListener('leavepictureinpicture', onLeave);
    };
  }, [onError, onEnded, onTimeUpdate]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || initialTime == null || initialTime <= 0) return;
    let applied = false;
    const restore = () => {
      if (applied) return;
      const durationValue = video.duration || 0;
      const safeTime = durationValue > 0 ? Math.min(initialTime, Math.max(0, durationValue - 3)) : initialTime;
      if (safeTime > 0) {
        video.currentTime = safeTime;
        applied = true;
      }
    };
    video.addEventListener('loadedmetadata', restore);
    video.addEventListener('canplay', restore);
    restore();
    return () => {
      video.removeEventListener('loadedmetadata', restore);
      video.removeEventListener('canplay', restore);
    };
  }, [src, initialTime]);

  useEffect(() => {
    const onFs = () => {
      setFullscreen(document.fullscreenElement === containerRef.current);
    };
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  // ────────────────────────── 控件自动隐藏 ──────────────────────────

  const showControls = useCallback(() => {
    setControlsVisible(true);
    if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
    hideTimerRef.current = setTimeout(() => {
      const v = videoRef.current;
      if (v && !v.paused && !showRate) setControlsVisible(false);
    }, 2500);
  }, [showRate]);

  useEffect(() => {
    return () => {
      if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
    };
  }, []);

  // ────────────────────────── 操作行为 ──────────────────────────

  const togglePlay = useCallback(() => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused || v.ended) {
      v.play().catch(() => {
        // 部分浏览器在没有用户手势 + 未静音时会拒绝；fallback：静音再试
        v.muted = true;
        v.play().catch(() => {
          setErrored(true);
          onError?.();
        });
      });
    } else {
      v.pause();
    }
  }, [onError]);

  const toggleMute = useCallback(() => {
    const v = videoRef.current;
    if (!v) return;
    v.muted = !v.muted;
    if (!v.muted && v.volume === 0) v.volume = 0.5;
  }, []);

  const setVol = useCallback((vol: number) => {
    const v = videoRef.current;
    if (!v) return;
    const clamped = Math.max(0, Math.min(1, vol));
    v.volume = clamped;
    v.muted = clamped === 0;
  }, []);

  const seek = useCallback((t: number) => {
    const v = videoRef.current;
    if (!v) return;
    const clamped = Math.max(0, Math.min(v.duration || 0, t));
    v.currentTime = clamped;
  }, []);

  const seekRel = useCallback(
    (delta: number) => {
      seek((videoRef.current?.currentTime ?? 0) + delta);
    },
    [seek],
  );

  const toggleFullscreen = useCallback(() => {
    const el = containerRef.current;
    if (!el) return;
    if (document.fullscreenElement === el) {
      document.exitFullscreen?.();
    } else {
      el.requestFullscreen?.();
    }
  }, []);

  const togglePip = useCallback(async () => {
    const v = videoRef.current;
    if (!v) return;
    try {
      if (document.pictureInPictureElement === v) {
        await document.exitPictureInPicture();
      } else if (typeof v.requestPictureInPicture === 'function') {
        await v.requestPictureInPicture();
      }
    } catch {
      /* user denied or unsupported, ignore */
    }
  }, []);

  const setPlaybackRate = useCallback((r: number) => {
    const v = videoRef.current;
    if (!v) return;
    v.playbackRate = r;
    setShowRate(false);
  }, []);

  const restart = useCallback(() => {
    const v = videoRef.current;
    if (!v) return;
    v.currentTime = 0;
    v.play().catch(() => {});
    setErrored(false);
  }, []);

  // ────────────────────────── 键盘 ──────────────────────────

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const onKey = (e: KeyboardEvent) => {
      // 仅在容器获得焦点时响应
      if (!el.contains(document.activeElement) && document.activeElement !== el) return;
      switch (e.key) {
        case ' ':
        case 'k':
        case 'K':
          e.preventDefault();
          togglePlay();
          break;
        case 'ArrowLeft':
          e.preventDefault();
          seekRel(-5);
          break;
        case 'ArrowRight':
          e.preventDefault();
          seekRel(5);
          break;
        case 'ArrowUp':
          e.preventDefault();
          setVol((videoRef.current?.volume ?? 0) + 0.1);
          break;
        case 'ArrowDown':
          e.preventDefault();
          setVol((videoRef.current?.volume ?? 0) - 0.1);
          break;
        case 'f':
        case 'F':
          e.preventDefault();
          toggleFullscreen();
          break;
        case 'm':
        case 'M':
          e.preventDefault();
          toggleMute();
          break;
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [togglePlay, seekRel, setVol, toggleFullscreen, toggleMute]);

  // ────────────────────────── 进度条交互 ──────────────────────────

  const seekBarRef = useRef<HTMLDivElement | null>(null);
  const [scrubbing, setScrubbing] = useState(false);
  const [scrubTime, setScrubTime] = useState<number | null>(null);

  const computeSeekPos = useCallback((clientX: number): number => {
    const bar = seekBarRef.current;
    if (!bar || !duration) return 0;
    const rect = bar.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    return ratio * duration;
  }, [duration]);

  useEffect(() => {
    if (!scrubbing) return;
    const onMove = (e: MouseEvent) => {
      const t = computeSeekPos(e.clientX);
      setScrubTime(t);
    };
    const onUp = (e: MouseEvent) => {
      const t = computeSeekPos(e.clientX);
      seek(t);
      setScrubbing(false);
      setScrubTime(null);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, [scrubbing, computeSeekPos, seek]);

  const onSeekHover = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      const bar = seekBarRef.current;
      if (!bar || !duration) return;
      const rect = bar.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const ratio = Math.max(0, Math.min(1, x / rect.width));
      setSeekHover({ x, t: ratio * duration });
    },
    [duration],
  );

  // ────────────────────────── 渲染 ──────────────────────────

  const progressRatio = duration > 0 ? (scrubTime ?? currentTime) / duration : 0;
  const bufferedRatio = duration > 0 ? Math.min(1, buffered / duration) : 0;
  const volumeRatio = muted ? 0 : volume;

  return (
    <div
      ref={containerRef}
      tabIndex={0}
      className={cn(
        'group/video relative w-full overflow-hidden rounded-2xl bg-black outline-none',
        aspectRatio == null && 'aspect-video',
        'focus-visible:ring-2 focus-visible:ring-primary/60',
        className,
      )}
      style={
        aspectRatio == null
          ? undefined
          : {
              aspectRatio:
                typeof aspectRatio === 'number' ? String(aspectRatio) : aspectRatio,
            }
      }
      onMouseMove={showControls}
      onMouseEnter={showControls}
      onMouseLeave={() => {
        const v = videoRef.current;
        if (v && !v.paused) setControlsVisible(false);
      }}
    >
      {/* ── 视频元素 ── */}
      <video
        ref={videoRef}
        poster={poster}
        autoPlay={autoPlay}
        muted={mutedProp}
        loop={loop}
        playsInline
        preload="metadata"
        className="absolute inset-0 h-full w-full bg-black object-contain"
        onClick={togglePlay}
        onDoubleClick={toggleFullscreen}
        aria-label={title}
      />

      {/* ── 中央大播放按钮（首次播放前 / 暂停时） ── */}
      {!playing && !loading && !errored && (
        <button
          type="button"
          onClick={togglePlay}
          aria-label="播放"
          className={cn(
            'absolute left-1/2 top-1/2 grid -translate-x-1/2 -translate-y-1/2 place-items-center',
            'h-16 w-16 rounded-full border border-white/20 bg-black/45 text-white backdrop-blur-md',
            'transition hover:scale-105 hover:bg-primary/80 hover:shadow-glow-fuji',
          )}
        >
          <Play className="ml-0.5 h-7 w-7 fill-current" />
        </button>
      )}

      {/* ── 加载 spinner ── */}
      {loading && !errored && (
        <div className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 text-white/85">
          <Loader2 className="h-10 w-10 animate-spin" />
        </div>
      )}

      {/* ── 错误降级 ── */}
      {errored && (
        <div className="absolute inset-0 grid place-items-center bg-black/60 px-6 text-center text-white">
          <div className="space-y-3">
            <p className="text-sm font-medium">视频加载失败</p>
            <p className="text-xs text-white/65">
              该视频源无法直接播放，可能是网络异常、编码不兼容或源文件超过下载限制
            </p>
            <button
              type="button"
              onClick={restart}
              className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 text-xs hover:bg-white/20"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              重试
            </button>
          </div>
        </div>
      )}

      {/* ── 顶部渐变（标题用） ── */}
      {title && hasStarted && (
        <div
          className={cn(
            'pointer-events-none absolute inset-x-0 top-0 h-16 bg-gradient-to-b from-black/55 to-transparent px-4 pt-3 transition-opacity duration-300',
            controlsVisible ? 'opacity-100' : 'opacity-0',
          )}
        >
          <p className="line-clamp-1 text-sm font-medium text-white/90">{title}</p>
        </div>
      )}

      {/* ── 底部控件栏 ── */}
      {!errored && (
        <div
          className={cn(
            'absolute inset-x-0 bottom-0 z-10 px-3 pb-2.5 pt-10',
            'bg-gradient-to-t from-black/80 via-black/40 to-transparent',
            'transition-opacity duration-300',
            controlsVisible || !playing ? 'opacity-100' : 'pointer-events-none opacity-0',
          )}
          onClick={(e) => e.stopPropagation()}
        >
          {/* ── 进度条 ── */}
          <div
            ref={seekBarRef}
            className="group/seek relative mb-2 h-4 cursor-pointer"
            onMouseDown={(e) => {
              setScrubbing(true);
              setScrubTime(computeSeekPos(e.clientX));
            }}
            onMouseMove={onSeekHover}
            onMouseLeave={() => setSeekHover(null)}
          >
            <div className="absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 overflow-hidden rounded-full bg-white/15 transition-all group-hover/seek:h-1.5">
              {/* 缓冲进度 */}
              <div
                className="absolute inset-y-0 left-0 bg-white/30"
                style={{ width: `${bufferedRatio * 100}%` }}
              />
              {/* 已播放进度 */}
              <div
                className="absolute inset-y-0 left-0 bg-primary"
                style={{ width: `${progressRatio * 100}%` }}
              />
            </div>
            {/* 拖拽圆点 */}
            <div
              className={cn(
                'absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-primary shadow-glow-fuji',
                'opacity-0 transition-opacity group-hover/seek:opacity-100',
                scrubbing && 'opacity-100',
              )}
              style={{ left: `${progressRatio * 100}%` }}
            />
            {/* 悬浮时间提示 */}
            {seekHover && !scrubbing && (
              <div
                className="pointer-events-none absolute -top-7 -translate-x-1/2 rounded bg-black/80 px-1.5 py-0.5 text-[11px] text-white"
                style={{ left: seekHover.x }}
              >
                {formatTime(seekHover.t)}
              </div>
            )}
          </div>

          {/* ── 主控件按钮区 ── */}
          <div className="flex items-center gap-2 text-white">
            {hasPrevious && onPrevious && (
              <CtrlBtn ariaLabel="上一集" onClick={onPrevious}>
                <ChevronLeft className="h-4.5 w-4.5" />
              </CtrlBtn>
            )}

            <CtrlBtn ariaLabel={playing ? '暂停' : '播放'} onClick={togglePlay}>
              {playing ? <Pause className="h-4.5 w-4.5" /> : <Play className="h-4.5 w-4.5" />}
            </CtrlBtn>

            {hasNext && onNext && (
              <CtrlBtn ariaLabel="下一集" onClick={onNext}>
                <ChevronRight className="h-4.5 w-4.5" />
              </CtrlBtn>
            )}

            {/* 音量 */}
            <div className="group/vol flex items-center">
              <CtrlBtn ariaLabel={muted ? '取消静音' : '静音'} onClick={toggleMute}>
                {muted || volume === 0 ? (
                  <VolumeX className="h-4.5 w-4.5" />
                ) : (
                  <Volume2 className="h-4.5 w-4.5" />
                )}
              </CtrlBtn>
              <div className="ml-1 w-0 overflow-hidden transition-all group-hover/vol:w-20">
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.01}
                  value={volumeRatio}
                  onChange={(e) => setVol(Number(e.target.value))}
                  aria-label="音量"
                  className="h-1 w-20 cursor-pointer appearance-none rounded-full bg-white/25 accent-primary"
                  style={{
                    background: `linear-gradient(to right, hsl(var(--primary)) 0%, hsl(var(--primary)) ${volumeRatio * 100}%, rgba(255,255,255,0.25) ${volumeRatio * 100}%, rgba(255,255,255,0.25) 100%)`,
                  }}
                />
              </div>
            </div>

            {/* 时间 */}
            <span className="ml-1 select-none font-mono text-xs tabular-nums text-white/85">
              {formatTime(currentTime)} <span className="text-white/45">/</span> {formatTime(duration)}
            </span>

            <span className="flex-1" />

            {/* 倍速 */}
            <div className="relative">
              <CtrlBtn
                ariaLabel="播放速度"
                onClick={() => setShowRate((v) => !v)}
                active={showRate}
              >
                <Gauge className="h-4.5 w-4.5" />
                <span className="ml-1 text-[11px] font-medium tabular-nums">
                  {rate === 1 ? '1x' : `${rate}x`}
                </span>
              </CtrlBtn>
              {showRate && (
                <div className="absolute bottom-full right-0 mb-2 min-w-[5rem] overflow-hidden rounded-lg border border-white/10 bg-black/85 backdrop-blur-md">
                  {PLAYBACK_RATES.map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setPlaybackRate(r)}
                      className={cn(
                        'block w-full px-3 py-1.5 text-right text-xs tabular-nums transition',
                        rate === r
                          ? 'bg-primary/30 text-white'
                          : 'text-white/80 hover:bg-white/10',
                      )}
                    >
                      {r === 1 ? '正常' : `${r}x`}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* 画中画 */}
            <CtrlBtn ariaLabel="画中画" onClick={togglePip} active={pip}>
              <PictureInPicture2 className="h-4.5 w-4.5" />
            </CtrlBtn>

            {/* 全屏 */}
            <CtrlBtn ariaLabel={fullscreen ? '退出全屏' : '全屏'} onClick={toggleFullscreen}>
              {fullscreen ? <Minimize className="h-4.5 w-4.5" /> : <Maximize className="h-4.5 w-4.5" />}
            </CtrlBtn>
          </div>
        </div>
      )}
    </div>
  );
}

// ────────────────────────── 控件按钮 ──────────────────────────

function CtrlBtn({
  children,
  onClick,
  ariaLabel,
  active,
  disabled,
}: {
  children: ReactNode;
  onClick: () => void;
  ariaLabel: string;
  active?: boolean;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={ariaLabel}
      title={ariaLabel}
      disabled={disabled}
      className={cn(
        'inline-flex h-8 items-center rounded-md px-1.5 text-white/90 transition',
        'hover:bg-white/15 hover:text-white',
        'disabled:cursor-not-allowed disabled:text-white/28 disabled:hover:bg-transparent',
        active && 'bg-white/20 text-white',
      )}
    >
      {children}
    </button>
  );
}
