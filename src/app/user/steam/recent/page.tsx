import { getCurrentUser } from '@/lib/auth/session';
import { getSteamPaginationConfig, getUserSteamRecentGames } from '@/lib/steam/user-games';
import { SteamGamesGrid, SteamHeader, SteamState } from '../steam-games';

export const metadata = { title: '最近游玩' };

export default async function SteamRecentPage({
  searchParams,
}: {
  searchParams?: Promise<{ page?: string | string[] }>;
}) {
  const me = await getCurrentUser();
  if (!me) return null;

  const params = await searchParams;
  const pageParam = Array.isArray(params?.page) ? params.page[0] : params?.page;
  const page = Math.max(1, Number(pageParam) || 1);
  const pagination = await getSteamPaginationConfig();
  const result = await getUserSteamRecentGames(me.id);
  const matchedCount = result.games.filter((game) => game.post).length;

  return (
    <section className="space-y-4">
      <SteamHeader
        eyebrow="RECENTLY PLAYED"
        title="最近游玩"
        description="展示已绑定 Steam 账号近两周的游玩记录，并标记站内已有资源。"
        icon="recent"
        total={result.totalCount ?? result.games.length}
        matchedCount={matchedCount}
      />

      <SteamState result={result} emptyText="最近两周没有公开的 Steam 游玩记录。" />

      {result.games.length > 0 && (
        <SteamGamesGrid games={result.games} page={page} config={pagination} />
      )}
    </section>
  );
}
