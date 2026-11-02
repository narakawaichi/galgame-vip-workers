import Link from 'next/link';
import { Building2, CalendarDays, Download, ExternalLink, Gamepad2, Tag } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { MediaImage } from './media-image';

export interface GameResourceMetric {
  label: string;
  value: ReactNode;
}

export interface GameResourceCardProps {
  /** Optional article URL. It is used for the title and as the download fallback. */
  href?: string;
  coverUrl?: string | null;
  coverAlt?: string;
  iconUrl?: string | null;
  iconAlt?: string;
  /** Name entered in the admin editor (the public GAME title). */
  title: string;
  /** Steam AppID shown immediately below the title. */
  identifier?: ReactNode;
  /** Optional category chip. The chip itself is a link to the category archive. */
  category?: { name: ReactNode; href: string } | null;
  /** Steam store URL. If omitted, it is derived from `steamAppId`. */
  steamHref?: string | null;
  steamAppId?: number | string | null;
  /** Article/download URL. `matchedHref` is kept as a compatibility alias. */
  downloadHref?: string | null;
  matchedHref?: string | null;
  downloadLabel?: string;
  matchedLabel?: string;
  releaseDate?: ReactNode;
  developer?: ReactNode;
  /** Legacy callers may still provide two metrics; these are used as a fallback. */
  metrics?: readonly [GameResourceMetric, GameResourceMetric];
  /** Kept for custom consumers that need to append a footer. */
  footer?: ReactNode;
  badge?: ReactNode;
  emptyLabel?: ReactNode;
  className?: string;
}

/**
 * Shared GAME card used by public lists and the Steam user center.
 *
 * The card intentionally does not wrap the whole surface in a Link: the
 * category, Steam and download actions are independent controls and must stay
 * keyboard/focus accessible without nested anchors.
 */
export function GameResourceCard({
  href,
  coverUrl,
  coverAlt = '',
  iconUrl,
  iconAlt = '',
  title,
  identifier,
  category,
  steamHref,
  steamAppId,
  downloadHref,
  matchedHref,
  downloadLabel = '下载游戏',
  matchedLabel = '下载游戏',
  releaseDate,
  developer,
  metrics,
  footer,
  badge,
  emptyLabel = '暂无下载资源',
  className,
}: GameResourceCardProps) {
  const resolvedSteamHref =
    steamHref ??
    (steamAppId !== null && steamAppId !== undefined && String(steamAppId).trim()
      ? `https://store.steampowered.com/app/${steamAppId}`
      : null);
  const resolvedDownloadHref = downloadHref ?? matchedHref ?? href ?? null;
  const legacyMetrics = metrics ?? [];
  const release = releaseDate ?? legacyMetrics[0]?.value ?? '未知';
  const studio = developer ?? legacyMetrics[1]?.value ?? '未知';

  const titleContent = (
    <div className="min-w-0">
      <h2 className="line-clamp-2 min-h-[2.75rem] font-display text-base font-semibold leading-snug transition group-hover:text-primary">
        {title}
      </h2>
      {identifier !== undefined && (
        <p className="mt-1 line-clamp-1 text-xs text-foreground/50">{identifier}</p>
      )}
    </div>
  );

  return (
    <article
      className={cn(
        'group flex h-full flex-col overflow-hidden rounded-2xl border border-border/60 bg-card shadow-card-soft transition',
        'hover:border-primary/45 hover:shadow-card-float',
        className,
      )}
    >
      <div className="relative aspect-[16/7] shrink-0 bg-foreground/5">
        {coverUrl ? (
          <MediaImage
            src={coverUrl}
            alt={coverAlt}
            loading="lazy"
            className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.02]"
          />
        ) : (
          <div className="grid h-full place-items-center text-foreground/30">
            <Gamepad2 className="h-8 w-8" />
          </div>
        )}

        {category && (
          <Link
            href={category.href}
            onClick={(event) => event.stopPropagation()}
            className="absolute bottom-2 left-2 inline-flex max-w-[calc(100%-1rem)] items-center gap-1 rounded-full bg-black/60 px-2.5 py-1 text-[11px] font-medium text-white shadow ring-1 ring-white/20 backdrop-blur transition hover:bg-primary hover:text-primary-foreground"
          >
            <Tag className="h-3 w-3 shrink-0" />
            <span className="truncate">{category.name}</span>
          </Link>
        )}
        {badge && <div className="absolute right-2 top-2">{badge}</div>}
      </div>

      <div className="flex min-h-0 flex-1 flex-col gap-3 p-4">
        <div className="flex items-start gap-3">
          {iconUrl ? (
            <MediaImage
              src={iconUrl}
              alt={iconAlt}
              loading="lazy"
              className="mt-0.5 h-9 w-9 shrink-0 rounded-md object-cover"
            />
          ) : (
            <div className="mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-md bg-foreground/5 text-foreground/35">
              <Gamepad2 className="h-4 w-4" />
            </div>
          )}
          {href ? (
            <Link href={href} className="min-w-0" aria-label={title}>
              {titleContent}
            </Link>
          ) : (
            titleContent
          )}
        </div>

        <div className="grid grid-cols-2 gap-2 text-xs">
          <InfoCell Icon={CalendarDays} label="发售时间" value={release} />
          <InfoCell Icon={Building2} label="开发商" value={studio} />
        </div>

        <div className="mt-auto grid grid-cols-2 gap-2">
          {resolvedSteamHref ? (
            <a
              href={resolvedSteamHref}
              target="_blank"
              rel="noopener noreferrer nofollow"
              className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-xl border border-border/70 bg-background px-2.5 py-2 text-xs font-medium text-foreground transition hover:border-primary/45 hover:bg-primary/10 hover:text-primary"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              Steam 查看
            </a>
          ) : (
            <span className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-xl border border-border/50 bg-foreground/5 px-2.5 py-2 text-xs text-foreground/40">
              <ExternalLink className="h-3.5 w-3.5" />
              Steam 查看
            </span>
          )}
          {resolvedDownloadHref ? (
            <Link
              href={resolvedDownloadHref}
              className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-xl bg-primary px-2.5 py-2 text-xs font-medium text-primary-foreground transition hover:bg-primary/90"
            >
              <Download className="h-3.5 w-3.5" />
              {downloadLabel || matchedLabel}
            </Link>
          ) : (
            <span className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-xl bg-foreground/5 px-2.5 py-2 text-xs text-foreground/45">
              <Download className="h-3.5 w-3.5" />
              {emptyLabel}
            </span>
          )}
        </div>

        {footer && <div>{footer}</div>}
      </div>
    </article>
  );
}

function InfoCell({
  Icon,
  label,
  value,
}: {
  Icon: typeof CalendarDays;
  label: string;
  value: ReactNode;
}) {
  return (
    <div className="min-w-0 rounded-xl bg-foreground/5 px-3 py-2">
      <div className="flex min-w-0 items-center gap-1.5 text-[11px] text-foreground/45">
        <Icon className="h-3 w-3 shrink-0" />
        <span>{label}</span>
      </div>
      <div
        className="mt-1 line-clamp-1 text-xs font-medium text-foreground/85"
        title={typeof value === 'string' ? value : undefined}
      >
        {value}
      </div>
    </div>
  );
}
