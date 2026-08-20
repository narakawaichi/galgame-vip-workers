import Link from 'next/link';
import { ArrowRight, Folder } from 'lucide-react';
import type { ReactNode } from 'react';

/**
 * 列表区块的统一标题组件：左侧 eyebrow + title + description，右侧「查看全部」
 *
 * 从原 src/app/page.tsx 提取出来，让 LayoutBlock 渲染体系统一复用。
 */
export function SectionHeader({
  icon,
  eyebrow,
  title,
  description,
  total,
  hint,
  moreHref,
  moreLabel,
  showMoreLink = true,
}: {
  icon?: ReactNode;
  eyebrow?: string;
  title: string;
  description?: string | null;
  total?: number;
  hint?: string;
  moreHref?: string;
  moreLabel?: string;
  showMoreLink?: boolean;
}) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        {(eyebrow || icon) && (
          <div className="mb-1 inline-flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-[0.18em] text-foreground/55">
            {icon && (
              <span className="grid h-5 w-5 place-items-center rounded-full bg-primary/10 text-primary">
                {icon}
              </span>
            )}
            {eyebrow}
          </div>
        )}
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="font-display text-xl font-semibold sm:text-2xl">{title}</h2>
          {typeof total === 'number' && (
            <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-medium text-primary">
              共 {total} 篇
            </span>
          )}
        </div>
        {(description || hint) && (
          <p className="mt-1 line-clamp-2 max-w-3xl text-xs leading-relaxed text-foreground/55">
            {description || hint}
          </p>
        )}
      </div>
      {showMoreLink && moreHref && moreLabel && (
        <Link
          href={moreHref}
          className="inline-flex shrink-0 items-center gap-1 rounded-full border border-border/60 bg-background/60 px-3 py-1.5 text-xs text-foreground/65 backdrop-blur transition-colors hover:border-primary/40 hover:text-primary"
        >
          <Folder className="h-3 w-3" />
          {moreLabel}
          <ArrowRight className="h-3 w-3" />
        </Link>
      )}
    </div>
  );
}
