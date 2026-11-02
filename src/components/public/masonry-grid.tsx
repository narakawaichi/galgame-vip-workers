import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

/**
 * 文章卡片网格。
 *
 * 历史：这里原本是 CSS multi-column 瀑布流（columns-*）。multi-column 有两个硬伤：
 *   1. 排列顺序是「先竖后横」——第 3 张卡片会跑到第 1 列的第 2 行，看起来像乱序；
 *   2. 卡片高度不一致时，列与列之间会留下参差不齐的空白。
 *
 * 现在改成标准 CSS Grid：从左到右逐行排列，同行卡片自动等高。
 * 卡片内部（GameResourceCard / ArticleCard）用 flex + mt-auto 把按钮压到底部，
 * 因此任何组合下视觉都是齐的。
 *
 * 列数：手机 1 / sm 2 / lg 3 / xl 及以上 4。桌面最多 4 列是有意的——
 * 4 列时封面比例（16/7）和标题两行都能完整显示；5 列会把卡片压到 300px 以下。
 */
export function MasonryGrid({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'grid grid-cols-1 items-stretch gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4',
        className,
      )}
    >
      {children}
    </div>
  );
}
