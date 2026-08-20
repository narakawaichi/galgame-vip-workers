import { permanentRedirect } from 'next/navigation';

/**
 * 兼容旧 `/photos` 入口，统一跳到图片文章筛选列表。
 */
export const dynamic = 'force-static';

export default function PhotosPage(): never {
  permanentRedirect('/search?type=PHOTO');
}
