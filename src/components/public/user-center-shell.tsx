'use client';

/**
 * 用户中心外壳：桌面端左侧导航 + 右侧内容；移动端默认只显示导航，点击条目后用抽屉展示对应页面。
 */

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { ReactNode, useState } from 'react';
import {
  User as UserIcon,
  Heart,
  KeyRound,
  ShieldCheck,
  Calendar,
  Sparkles,
  ExternalLink,
  Camera,
  ImageIcon,
  Menu as MenuIcon,
  X as XIcon,
  EyeOff,
  UserCog,
  Gamepad2,
  Clock3,
} from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/fetcher';
import { cn } from '@/lib/utils';
import { MediaImage } from './media-image';
import { AvatarBannerModal, type AvatarBannerKind } from './avatar-banner-modal';
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet';

const NAV = [
  { href: '/user/profile', label: '个人资料', Icon: UserCog, hint: '昵称、简介、头像、背景' },
  { href: '/user/steam/library', label: 'Steam 游戏库', Icon: Gamepad2, hint: '已拥有游戏与站内匹配' },
  { href: '/user/steam/wishlist', label: 'Steam 心愿单', Icon: Heart, hint: '愿望清单与站内匹配' },
  { href: '/user/steam/recent', label: '最近游玩', Icon: Clock3, hint: '近期 Steam 游玩记录' },
  { href: '/user/security', label: '账户安全', Icon: KeyRound, hint: '密码、邮箱、第三方绑定' },
  { href: '/user/privacy', label: '隐私设置', Icon: EyeOff, hint: 'NSFW 等可见性偏好' },
] as const;

interface Props {
  user: {
    username: string;
    displayName: string;
    avatarUrl: string | null;
    bannerUrl: string | null;
    bio: string | null;
    role: 'USER' | 'ADMIN' | 'SUPER_ADMIN';
    email: string;
    numericId: number;
    joinedAtLabel: string;
  };
  themeColor: string;
  children: ReactNode;
}

export function UserCenterShell({ user, themeColor, children }: Props) {
  const pathname = usePathname();
  const router = useRouter();
  const isAdmin = user.role === 'ADMIN' || user.role === 'SUPER_ADMIN';

  const [avatarUrl, setAvatarUrl] = useState(user.avatarUrl);
  const [bannerUrl, setBannerUrl] = useState(user.bannerUrl);
  // 头像 / 背景上传 Modal
  const [modalKind, setModalKind] = useState<AvatarBannerKind | null>(null);

  /** Modal 上传成功后调用 — 持久化到 user 表 + 更新本地 state */
  async function onUploaded(url: string) {
    const field = modalKind === 'avatar' ? 'avatarUrl' : 'bannerUrl';
    await api('/api/auth/profile', { method: 'PATCH', body: { [field]: url } });
    if (modalKind === 'avatar') setAvatarUrl(url);
    else setBannerUrl(url);
    toast.success(modalKind === 'avatar' ? '头像已更新' : '背景已更新');
    router.refresh();
  }

  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  return (
    <>
      {/* ── Banner ── */}
      <section className="relative isolate overflow-hidden">
        <div className="min-h-[380px] sm:min-h-[440px]">
          {bannerUrl ? (
            <MediaImage
              src={bannerUrl}
              alt=""
              aria-hidden
              referrerPolicy="no-referrer"
              className="pointer-events-none absolute inset-0 -z-30 h-full w-full scale-[1.06] object-cover blur-[2px] opacity-70"
            />
          ) : (
            <div
              aria-hidden
              className="pointer-events-none absolute inset-0 -z-30"
              style={{
                background: `radial-gradient(55% 70% at 20% 15%, ${withAlpha(themeColor, 0.35)} 0%, transparent 62%), radial-gradient(50% 60% at 80% 25%, rgba(232,164,179,0.28) 0%, transparent 60%), radial-gradient(55% 65% at 50% 100%, rgba(126,177,118,0.18) 0%, transparent 68%)`,
              }}
            />
          )}
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 -z-20"
            style={{
              background: bannerUrl
                ? `linear-gradient(180deg, ${withAlpha(themeColor, 0.22)} 0%, rgba(0,0,0,0) 55%)`
                : `linear-gradient(180deg, ${withAlpha(themeColor, 0.18)} 0%, rgba(253,252,248,0.05) 50%, rgba(253,252,248,0) 100%)`,
            }}
          />
          <div
            aria-hidden
            className="pointer-events-none absolute inset-x-0 bottom-0 -z-10 h-1/2"
            style={{
              background:
                'linear-gradient(180deg, rgba(253,252,248,0) 0%, rgba(253,252,248,0.55) 70%, rgba(253,252,248,0.92) 100%)',
            }}
          />
          <div
            aria-hidden
            className="pointer-events-none absolute inset-x-0 bottom-0 -z-10 hidden h-1/2 dark:block"
            style={{
              background:
                'linear-gradient(180deg, rgba(15,12,28,0) 0%, rgba(15,12,28,0.55) 70%, rgba(15,12,28,0.92) 100%)',
            }}
          />
          <FloatingPetals />

          {/* 「更换背景」按钮 —— 顶部偏移 t-20 让出 header h-14 + 安全间距，避免被遮挡 */}
          <div className="absolute right-3 top-20 z-10 flex gap-2 sm:right-6 sm:top-24">
            <button
              type="button"
              onClick={() => setModalKind('banner')}
              className="inline-flex items-center gap-1.5 rounded-full bg-black/55 px-3 py-1.5 text-xs font-medium text-white shadow ring-1 ring-white/20 backdrop-blur transition hover:bg-black/70"
            >
              <ImageIcon className="h-3.5 w-3.5" />
              {bannerUrl ? '更换背景' : '上传背景图'}
            </button>
          </div>

          <div className="container relative flex min-h-[380px] flex-col justify-end pb-10 pt-20 sm:min-h-[440px] sm:pb-14 sm:pt-28">
            <div className="flex flex-col items-start gap-4 sm:flex-row sm:items-end sm:gap-6">
              <button
                type="button"
                onClick={() => setModalKind('avatar')}
                title="点击上传新头像"
                className={cn(
                  'group relative h-24 w-24 shrink-0 overflow-hidden rounded-full sm:h-32 sm:w-32',
                  'ring-4 ring-background/90 transition hover:opacity-95',
                )}
                style={{
                  boxShadow: `0 0 0 2px ${withAlpha(themeColor, 0.35)}, 0 16px 40px -8px rgba(0,0,0,0.25)`,
                }}
              >
                {avatarUrl ? (
                  <MediaImage
                    src={avatarUrl}
                    alt={user.displayName}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <span
                    className="grid h-full w-full place-items-center font-display text-3xl font-bold text-white"
                    style={{
                      background: `linear-gradient(135deg, ${themeColor}, ${withAlpha(themeColor, 0.6)})`,
                    }}
                  >
                    {user.displayName.slice(0, 1)}
                  </span>
                )}
                <span className="pointer-events-none absolute inset-0 grid place-items-center bg-black/45 opacity-0 transition group-hover:opacity-100">
                  <Camera className="h-5 w-5 text-white" />
                </span>
              </button>

              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="font-display text-2xl font-bold leading-tight drop-shadow-sm sm:text-3xl">
                    {user.displayName}
                  </h1>
                  {isAdmin && (
                    <Link
                      href="/admin/dashboard"
                      className="inline-flex items-center gap-1 rounded-full bg-fuji-500/20 px-2 py-0.5 text-[11px] font-medium text-fuji-700 ring-1 ring-fuji-400/40 backdrop-blur transition hover:bg-fuji-500/30 dark:text-fuji-100"
                      title={user.role === 'SUPER_ADMIN' ? '超级管理员' : '管理员'}
                    >
                      <ShieldCheck className="h-3 w-3" />
                      {user.role === 'SUPER_ADMIN' ? '超管' : '管理员'}
                      <ExternalLink className="h-3 w-3" />
                    </Link>
                  )}
                  <span className="rounded-full bg-white/55 px-2 py-0.5 text-[11px] font-medium tabular-nums text-foreground/80 backdrop-blur dark:bg-white/10">
                    UID {user.numericId}
                  </span>
                </div>
                <p className="mt-1.5 text-sm tabular-nums text-foreground/65 drop-shadow-sm">
                  @{user.username} · {user.email}
                </p>
                {user.bio ? (
                  <p className="mt-3 max-w-2xl whitespace-pre-line text-sm leading-relaxed text-foreground/80 drop-shadow-sm">
                    {user.bio}
                  </p>
                ) : (
                  <p className="mt-3 text-sm italic text-foreground/50 drop-shadow-sm">
                    还没填写自我介绍 — 到「个人资料」让大家认识你～
                  </p>
                )}
                <div className="mt-4 flex flex-wrap items-center gap-2 text-xs">
                  <Link
                    href={`/author/${user.username}`}
                    className="inline-flex items-center gap-1.5 rounded-full border border-white/40 bg-white/60 px-2.5 py-1 text-foreground/80 backdrop-blur transition hover:border-primary/50 hover:bg-primary/10 hover:text-primary dark:bg-white/10"
                  >
                    <UserIcon className="h-3 w-3" />
                    访问公开主页
                  </Link>
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-white/40 bg-white/60 px-2.5 py-1 text-foreground/80 backdrop-blur dark:bg-white/10">
                    <Calendar className="h-3 w-3 text-foreground/55" />
                    加入于 {user.joinedAtLabel}
                  </span>
                  <button
                    type="button"
                    onClick={() => setMobileNavOpen(true)}
                    className="inline-flex items-center gap-1.5 rounded-full border border-white/40 bg-white/60 px-2.5 py-1 text-foreground/80 backdrop-blur transition hover:border-primary/50 hover:bg-primary/10 hover:text-primary dark:bg-white/10 lg:hidden"
                  >
                    <MenuIcon className="h-3 w-3" />
                    切换模块
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── 主区：左 sidebar + 右 内容 ── */}
      <div className="container grid gap-6 py-6 sm:py-8 lg:grid-cols-[280px_1fr] lg:gap-7">
        <aside className="hidden space-y-4 lg:block">
          <SidebarContent
            activeHref={pathname}
            username={user.username}
            themeColor={themeColor}
          />
        </aside>

        <aside className="space-y-4 lg:hidden">
          <SidebarContent
            activeHref={pathname}
            username={user.username}
            themeColor={themeColor}
            mobileMode
            onMobileNavigate={() => setMobileNavOpen(true)}
          />
        </aside>

        <section className="hidden min-w-0 space-y-6 lg:block">
          {children}
        </section>
      </div>

      {/* ── 移动端抽屉 ── */}
      <Sheet open={mobileNavOpen} onOpenChange={setMobileNavOpen}>
        <SheetContent
          side="right"
          showClose={false}
          className="w-[min(92vw,560px)] max-w-none gap-4 overflow-y-auto p-4 lg:hidden"
        >
          <SheetTitle className="sr-only">当前模块</SheetTitle>
          <SheetDescription className="sr-only">
            用户中心模块内容
          </SheetDescription>
          <header className="flex items-center justify-between border-b border-border/60 pb-3">
            <span className="inline-flex items-center gap-2 font-display text-base font-semibold">
              <Sparkles className="h-4 w-4 text-primary" />
              当前模块
            </span>
            <button
              type="button"
              onClick={() => setMobileNavOpen(false)}
              className="grid h-8 w-8 place-items-center rounded-full text-foreground/70 transition-colors hover:bg-foreground/10 hover:text-foreground"
              aria-label="关闭模块内容"
            >
              <XIcon className="h-4 w-4" />
            </button>
          </header>
          <div className="min-w-0 pb-6">{children}</div>
        </SheetContent>
      </Sheet>

      {/* ── 头像 / 背景上传 Modal ── */}
      <AvatarBannerModal
        open={modalKind !== null}
        kind={modalKind ?? 'avatar'}
        currentUrl={modalKind === 'avatar' ? avatarUrl : bannerUrl}
        onUploaded={onUploaded}
        onClose={() => setModalKind(null)}
      />
    </>
  );
}

// ─────────────────────────────────────────────────
// Sidebar 内容（桌面左侧 / 移动端抽屉共用）
// ─────────────────────────────────────────────────
function SidebarContent({
  activeHref,
  username,
  themeColor,
  mobileMode = false,
  onMobileNavigate,
}: {
  activeHref: string;
  username: string;
  themeColor: string;
  mobileMode?: boolean;
  onMobileNavigate?: () => void;
}) {
  const steamItems = NAV.filter((item) => item.href.startsWith('/user/steam'));
  const settingItems = NAV.filter((item) => !item.href.startsWith('/user/steam'));

  return (
    <div className="space-y-4">
      <NavCard title="Steam 数据" items={steamItems} activeHref={activeHref} mobileMode={mobileMode} onMobileNavigate={onMobileNavigate} />
      <NavCard title="功能设置" items={settingItems} activeHref={activeHref} mobileMode={mobileMode} onMobileNavigate={onMobileNavigate} />
    </div>
  );
}

function NavCard({
  title,
  items,
  activeHref,
  mobileMode,
  onMobileNavigate,
}: {
  title: string;
  items: readonly (typeof NAV)[number][];
  activeHref: string;
  mobileMode?: boolean;
  onMobileNavigate?: () => void;
}) {
  return (
    <div className="rounded-2xl border border-border/60 bg-card p-4 shadow-card-soft">
      <h3 className="text-sm font-medium text-foreground/80">{title}</h3>
      <div className="mt-3 grid grid-cols-3 gap-2">
        {items.map(({ href, label, Icon }) => {
          const active = activeHref === href || activeHref.startsWith(`${href}/`);
          return (
            <Link
              key={href}
              href={href}
              onClick={mobileMode ? onMobileNavigate : undefined}
              className={cn(
                'group flex min-h-20 flex-col items-center justify-center gap-2 rounded-2xl px-2 py-3 text-center text-xs transition',
                active
                  ? 'bg-primary/12 text-primary ring-1 ring-primary/20'
                  : 'bg-background text-foreground/65 hover:-translate-y-0.5 hover:bg-background hover:text-foreground hover:shadow-sm',
              )}
              title={label}
            >
              <span
                className={cn(
                  'grid h-9 w-9 place-items-center rounded-2xl transition group-hover:scale-105',
                  active ? 'bg-primary text-primary-foreground shadow-sm' : navIconTone(href),
                )}
              >
                <Icon className="h-4 w-4" />
              </span>
              <span className="line-clamp-1 leading-tight">{label.replace('Steam ', '')}</span>
            </Link>
          );
        })}
      </div>
    </div>
  );
}

/** 顶部 banner 装饰：花瓣 / 星屑 */
function FloatingPetals() {
  return (
    <div className="pointer-events-none absolute inset-0 select-none overflow-hidden" aria-hidden>
      <span className="absolute left-[6%] top-[18%] text-2xl opacity-50">🌸</span>
      <span className="absolute left-[22%] top-[68%] text-base opacity-35">✦</span>
      <span className="absolute left-[48%] top-[28%] text-lg opacity-40">🌸</span>
      <span className="absolute left-[66%] top-[56%] text-base opacity-35">✦</span>
      <span className="absolute right-[8%] top-[20%] text-xl opacity-45">🌸</span>
      <span className="absolute right-[18%] top-[68%] text-sm opacity-30">✦</span>
    </div>
  );
}

function navIconTone(href: string): string {
  if (href.includes('/steam/library')) return 'bg-sky-500/12 text-sky-500';
  if (href.includes('/steam/wishlist')) return 'bg-rose-500/12 text-rose-500';
  if (href.includes('/steam/recent')) return 'bg-amber-500/12 text-amber-500';
  if (href.includes('/profile')) return 'bg-blue-500/12 text-blue-500';
  if (href.includes('/security')) return 'bg-violet-500/12 text-violet-500';
  if (href.includes('/privacy')) return 'bg-emerald-500/12 text-emerald-500';
  return 'bg-primary/10 text-primary';
}

function withAlpha(hex: string, alpha: number): string {
  const m = /^#([0-9a-fA-F]{6})$/.exec(hex);
  if (!m) return `rgba(125,102,190,${alpha})`;
  const r = parseInt(m[1].slice(0, 2), 16);
  const g = parseInt(m[1].slice(2, 4), 16);
  const b = parseInt(m[1].slice(4, 6), 16);
  return `rgba(${r},${g},${b},${alpha})`;
}
