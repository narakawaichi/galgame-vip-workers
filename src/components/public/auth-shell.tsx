import Link from 'next/link';
import { ArrowLeft, Sparkles } from 'lucide-react';
import { ReactNode } from 'react';
import { getSitePublic } from '@/lib/site';
import { MediaImage } from './media-image';

interface Props {
  title: string;
  subtitle?: string;
  children: ReactNode;
  /** 是否使用 Logo + 站点信息侧栏 */
  withSidebar?: boolean;
  /** 认证页面类型，用于展示对应的侧栏欢迎/提示文案。 */
  variant?: 'login' | 'register' | 'forgot' | 'setup';
}

const AUTH_COPY = {
  login: {
    badge: '欢迎回来',
    title: '继续你的 Galgame 旅程',
    description: '登录后管理个人资料、Steam 游戏数据，发现更多视觉小说内容。',
  },
  register: {
    badge: '欢迎加入',
    title: '从一份喜欢开始探索',
    description: '创建账户，整理你的 Galgame、照片与游玩记录。',
  },
  forgot: {
    badge: '账号安全',
    title: '找回你的访问权限',
    description: '验证邮箱后即可重置密码，个人资料与 Steam 数据都会保留。',
  },
  setup: {
    badge: '首次部署',
    title: '先建立你的管理空间',
    description: '创建首位管理员，开始配置站点、分类和内容。',
  },
} as const;

export async function AuthShell({
  title,
  subtitle,
  children,
  withSidebar = true,
  variant = 'login',
}: Props) {
  const site = await getSitePublic();
  const copy = AUTH_COPY[variant];

  return (
    <main className="relative min-h-screen overflow-hidden bg-background paper-grain">
      <Link
        href="/"
        className="tappable absolute left-4 top-4 z-30 inline-flex items-center gap-1 rounded-full border border-border/60 bg-background/70 px-3 py-1.5 text-xs text-foreground/65 backdrop-blur hover:text-foreground"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        返回首页
      </Link>

      <div className={withSidebar ? 'grid min-h-screen lg:grid-cols-2' : 'grid min-h-screen place-items-center'}>
        {withSidebar && (
          <aside
            className="relative hidden overflow-hidden lg:block"
            style={{
              clipPath: 'polygon(0 0, 100% 0, 88% 100%, 0% 100%)',
              backgroundImage: site.loginBgUrl
                ? `linear-gradient(180deg, rgba(20,20,29,0) 0%, rgba(20,20,29,0.55) 100%), url('${site.loginBgUrl}')`
                : `linear-gradient(135deg, ${site.themeColor} 0%, #DF7A93 55%, #7CB176 120%)`,
              backgroundSize: 'cover',
              backgroundPosition: 'center',
            }}
          >
            <div
              className="absolute inset-0 opacity-30 mix-blend-overlay"
              style={{
                background:
                  'repeating-linear-gradient(45deg, rgba(255,255,255,.08) 0 2px, transparent 2px 18px)',
              }}
            />
            <div className="relative z-10 flex h-full flex-col justify-between p-10">
              <div className="flex items-center gap-2 text-white/95">
                {site.logoUrl ? (
                  <MediaImage
                    src={site.logoUrl}
                    alt="logo"
                    className="h-9 w-9 rounded-xl object-cover ring-1 ring-white/40"
                  />
                ) : (
                  <span className="grid h-9 w-9 place-items-center rounded-xl bg-white/15 text-base font-bold backdrop-blur">
                    栞
                  </span>
                )}
                <div className="leading-none">
                  <div className="font-display text-base font-semibold">{site.siteName}</div>
                  <div className="text-[11px] text-white/70">{site.siteSubtitle}</div>
                </div>
              </div>
              <div className="text-white">
                <p className="inline-flex items-center gap-2 rounded-full border border-white/30 bg-white/10 px-3 py-1 text-[11px] backdrop-blur">
                  <Sparkles className="h-3 w-3" />
                  {copy.badge}
                </p>
                <h1 className="mt-4 font-display text-3xl font-semibold leading-tight sm:text-4xl">
                  {copy.title}
                </h1>
                <p className="mt-3 max-w-md text-sm text-white/80">{copy.description}</p>
              </div>
            </div>
          </aside>
        )}

        <section className="relative grid place-items-center px-4 py-10 sm:px-10">
          <div className="w-full max-w-sm">
            <div className="mb-8 flex flex-col items-center justify-center gap-2 text-center lg:hidden">
              {site.logoUrl ? (
                <MediaImage
                  src={site.logoUrl}
                  alt="logo"
                  className="h-12 w-12 rounded-2xl object-cover shadow-sm ring-1 ring-border/60"
                />
              ) : (
                <span className="grid h-12 w-12 place-items-center rounded-2xl bg-primary text-2xl font-bold text-primary-foreground shadow-sm">
                  栞
                </span>
              )}
              <div>
                <div className="font-display text-xl font-semibold">{site.siteName}</div>
                <div className="text-xs text-foreground/60">{site.siteSubtitle}</div>
              </div>
            </div>

            <div className="mb-6">
              <h2 className="font-display text-xl font-semibold">{title}</h2>
              {subtitle && <p className="mt-1 text-xs text-foreground/60">{subtitle}</p>}
            </div>

            {children}
          </div>
        </section>
      </div>
    </main>
  );
}
