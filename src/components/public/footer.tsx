import Link from 'next/link';
import type { MenuItemPublic } from '@/lib/site';
import type { FriendLinkPublic } from '@/lib/friend-links-repository';
import { MediaImage } from './media-image';

interface FooterProps {
  siteName: string;
  siteSubtitle: string;
  logoUrl: string | null;
  footerText: string | null;
  icp: string | null;
  menu: MenuItemPublic[];
  friends: FriendLinkPublic[];
}

/**
 * 全站底部：品牌、导航和备案信息在同一层级呈现，窄屏自动堆叠。
 *
 * 站点信息、备案信息和 Footer 导航。
 */
export function Footer({ siteName, siteSubtitle, logoUrl, footerText, icp, menu, friends }: FooterProps) {
  const year = new Date().getFullYear();
  return (
    <footer className="mt-16 border-t border-border/60 bg-background/75 backdrop-blur-xl">
      <div className="container py-10 sm:py-12">
        <div className="flex flex-col gap-8 lg:flex-row lg:items-start lg:justify-between">
          <div className="max-w-md space-y-4">
            <Link
              href="/"
              aria-label={siteName}
              className="inline-flex items-center rounded-xl transition-opacity hover:opacity-80"
            >
              {logoUrl ? (
                <MediaImage
                  src={logoUrl}
                  alt={siteName}
                  className="h-12 w-auto max-w-none object-contain object-left sm:h-14"
                />
              ) : (
                <span className="font-display text-xl font-semibold text-foreground">
                  {siteName}
                </span>
              )}
            </Link>
            <p className="max-w-sm text-sm leading-6 text-foreground/55">
              {footerText || siteSubtitle || `${siteName} 的游戏与写真资源收藏。`}
            </p>
          </div>

          {menu.length > 0 && (
            <nav aria-label="页脚导航" className="flex flex-wrap gap-x-6 gap-y-3 lg:max-w-md lg:justify-end">
              {menu.slice(0, 8).map((it) => (
                <Link
                  key={it.id}
                  href={it.url}
                  target={it.target}
                  className="text-sm text-foreground/60 transition-colors hover:text-foreground"
                >
                  {it.label}
                </Link>
              ))}
            </nav>
          )}
        </div>

        {friends.length > 0 && (
          <div className="mt-8 border-t border-border/50 pt-6">
            <div className="mb-3 flex items-center justify-between gap-3">
              <h2 className="text-sm font-semibold text-foreground/80">友情链接</h2>
              <Link href="/links" className="text-xs text-foreground/50 transition-colors hover:text-primary">
                查看全部
              </Link>
            </div>
            <div className="flex flex-wrap gap-2">
              {friends.map((friend) => (
                <a
                  key={friend.id}
                  href={friend.url}
                  target="_blank"
                  rel="noopener nofollow"
                  className="inline-flex max-w-full items-center gap-2 rounded-full border border-border/50 bg-card/50 px-3 py-1.5 text-xs text-foreground/65 transition-colors hover:border-primary/40 hover:text-primary"
                >
                  {friend.logoUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={friend.logoUrl} alt="" className="h-4 w-4 rounded object-cover" />
                  ) : (
                    <span className="grid h-4 w-4 place-items-center rounded bg-primary/10 text-[9px] text-primary">
                      {friend.name.slice(0, 1)}
                    </span>
                  )}
                  <span className="max-w-[12rem] truncate">{friend.name}</span>
                </a>
              ))}
            </div>
          </div>
        )}

        <div className="mt-8 border-t border-border/50 pt-5 text-xs text-foreground/45">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span>© {year} {siteName}</span>
            {icp && (
              <>
                <span aria-hidden className="text-foreground/25">·</span>
                <a
                  href="https://beian.miit.gov.cn"
                  target="_blank"
                  rel="noopener"
                  className="transition-colors hover:text-foreground/80"
                >
                  {icp}
                </a>
              </>
            )}
          </div>
        </div>
      </div>
    </footer>
  );
}
