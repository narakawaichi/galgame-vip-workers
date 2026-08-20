import { getCurrentUser } from '@/lib/auth/session';
import { getSteamPaginationConfig, getUserSteamWishlist } from '@/lib/steam/user-games';
import { SteamGamesGrid, SteamHeader, SteamState } from '../steam-games';

export const metadata = { title: 'Steam 心愿单' };

export default async function SteamWishlistPage({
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
  const result = await getUserSteamWishlist(me.id);
  const matchedCount = result.games.filter((game) => game.post).length;

  return (
    <section className="space-y-4">
      <SteamHeader
        eyebrow="STEAM WISHLIST"
        title="Steam 心愿单"
        description="展示已绑定 Steam 账号的公开心愿单，并标记站内已有资源。"
        icon="wishlist"
        total={result.totalCount ?? result.games.length}
        matchedCount={matchedCount}
      />

      <SteamState result={result} emptyText="Steam 心愿单为空或暂不可见。" requireApiKey={false} />

      {result.games.length > 0 && (
        <SteamGamesGrid games={result.games} page={page} config={pagination} />
      )}
    </section>
  );
}
