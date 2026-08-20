import { permanentRedirect } from 'next/navigation';

/**
 * 兼容旧 `/games` 入口，统一跳到游戏文章筛选列表。
 */
export const dynamic = 'force-static';

export default function GamesPage(): never {
  permanentRedirect('/search?type=GAME');
}
