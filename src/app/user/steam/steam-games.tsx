'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Clock3, ExternalLink, Heart, Library, Loader2, Unplug } from 'lucide-react';
import type {
  SteamGamesResult,
  SteamOwnedGame,
  SteamPaginationConfig,
  SteamRecentGame,
  SteamWishlistGame,
} from '@/lib/steam/user-games';
import { PagePagination } from '@/components/public/page-pagination';
import { GameResourceCard } from '@/components/public/game-resource-card';

type SteamGame = SteamOwnedGame | SteamRecentGame | SteamWishlistGame;

export function SteamHeader({
  eyebrow,
  title,
  description,
  icon,
  total,
  matchedCount,
}: {
  eyebrow: string;
  title: string;
  description: string;
  icon: 'library' | 'recent' | 'wishlist';
  total: number;
  matchedCount: number;
}) {
  const Icon = icon === 'library' ? Library : icon === 'wishlist' ? Heart : Clock3;
  return (
    <header className="rounded-3xl border border-border/60 bg-card p-5 shadow-card-soft">
      <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-2.5 py-1 text-xs font-medium text-primary">
        <Icon className="h-3.5 w-3.5" />
        {eyebrow}
      </span>
      <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold">{title}</h1>
          <p className="mt-1 text-sm text-foreground/60">{description}</p>
        </div>
        <div className="grid grid-cols-2 gap-2 text-center text-xs">
          <div className="rounded-2xl bg-foreground/5 px-4 py-2">
            <div className="font-display text-lg font-bold tabular-nums">{total}</div>
            <div className="text-foreground/50">游戏</div>
          </div>
          <div className="rounded-2xl bg-primary/10 px-4 py-2 text-primary">
            <div className="font-display text-lg font-bold tabular-nums">{matchedCount}</div>
            <div className="text-primary/70">站内匹配</div>
          </div>
        </div>
      </div>
    </header>
  );
}

export function SteamState({
  result,
  emptyText,
  requireApiKey = true,
}: {
  result: SteamGamesResult<SteamGame>;
  emptyText: string;
  requireApiKey?: boolean;
}) {
  if (!result.steamId) {
    return (
      <div className="rounded-2xl border border-dashed border-border/70 bg-card/50 p-8 text-center">
        <Unplug className="mx-auto h-8 w-8 text-foreground/35" />
        <h2 className="mt-3 font-display text-lg font-semibold">尚未绑定 Steam</h2>
        <p className="mt-1 text-sm text-foreground/55">
          到账户安全中绑定 Steam 后，这里会显示游戏库、心愿单和最近游玩。
        </p>
        <Link
          href="/user/security"
          className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition hover:bg-primary/90"
        >
          去绑定 Steam
          <ExternalLink className="h-3.5 w-3.5" />
        </Link>
      </div>
    );
  }

  if (requireApiKey && !result.hasApiKey) {
    return (
      <div className="rounded-2xl border border-dashed border-border/70 bg-card/50 p-8 text-center text-sm text-foreground/60">
        Steam API Key 尚未配置，暂时无法读取游戏数据。
      </div>
    );
  }

  if (result.privateOrUnavailable || result.games.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-border/70 bg-card/50 p-8 text-center text-sm text-foreground/60">
        {emptyText}
      </div>
    );
  }

  return null;
}

export function SteamGamesGrid({
  games,
  page,
  config,
  baseQuery = '',
}: {
  games: SteamGame[];
  page: number;
  config: SteamPaginationConfig;
  baseQuery?: string;
}) {
  if (games.length === 0) return null;

  if (config.paginationMode === 'AJAX') {
    return <SteamGamesLoadMore games={games} pageSize={config.pageSize} />;
  }

  const totalPages = Math.max(1, Math.ceil(games.length / config.pageSize));
  const currentPage = Math.min(Math.max(1, page), totalPages);
  const start = (currentPage - 1) * config.pageSize;
  const pageGames = games.slice(start, start + config.pageSize);

  return (
    <>
      <SteamGamesCards games={pageGames} />
      <PagePagination
        total={games.length}
        page={currentPage}
        pageSize={config.pageSize}
        mode="LINK"
        baseQuery={baseQuery}
      />
    </>
  );
}

function SteamGamesLoadMore({ games, pageSize }: { games: SteamGame[]; pageSize: number }) {
  const [visibleCount, setVisibleCount] = useState(() => Math.min(pageSize, games.length));
  const visibleGames = games.slice(0, visibleCount);
  const hasMore = visibleCount < games.length;

  return (
    <>
      <SteamGamesCards games={visibleGames} />
      <div className="mt-6 flex justify-center">
        {hasMore ? (
          <button
            type="button"
            onClick={() => setVisibleCount((count) => Math.min(count + pageSize, games.length))}
            className="inline-flex items-center gap-2 rounded-full border border-border/60 bg-card px-5 py-2 text-sm font-medium transition hover:border-primary/50 hover:text-primary"
          >
            <Loader2 className="hidden h-3.5 w-3.5" />
            加载更多
          </button>
        ) : (
          <p className="text-xs text-foreground/45">— 已经到底了 —</p>
        )}
      </div>
    </>
  );
}

function SteamGamesCards({ games }: { games: SteamGame[] }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {games.map((game) => (
        <SteamGameCard key={game.appId} game={game} />
      ))}
    </div>
  );
}

export function SteamGameCard({ game }: { game: SteamGame }) {
  const matched = game.post;
  const releaseDate =
    (isWishlistGame(game) ? game.releaseDate : null) ?? matched?.releaseDate ?? '未知';
  const developer = matched?.developer ?? '未知';

  return (
    <GameResourceCard
      title={matched?.title ?? game.name}
      coverUrl={matched?.coverUrl ?? game.logoUrl ?? null}
      iconUrl={game.imgIconUrl || null}
      identifier={`AppID ${game.appId}`}
      category={
        matched?.category
          ? { name: matched.category.name, href: `/category/${matched.category.slug}` }
          : null
      }
      steamAppId={game.appId}
      releaseDate={releaseDate}
      developer={developer}
      downloadHref={matched?.href ?? null}
      emptyLabel="暂无站内下载资源"
    />
  );
}

function isWishlistGame(game: SteamGame): game is SteamWishlistGame {
  return 'releaseDate' in game;
}
