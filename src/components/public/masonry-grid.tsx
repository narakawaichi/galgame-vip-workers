import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

/**
 * CSS multi-column 瀑布流：高度按子元素自适应，避免 JS 测量的抖动。
 * 子元素通过 break-inside-avoid 防止跨列截断。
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
        'columns-1 gap-4 sm:columns-2 lg:columns-3 xl:columns-4 2xl:columns-5',
        '[&>*]:mb-4 [&>*]:break-inside-avoid',
        className,
      )}
    >
      {children}
    </div>
  );
}
