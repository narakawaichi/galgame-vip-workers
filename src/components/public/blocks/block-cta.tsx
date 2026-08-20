import Link from 'next/link';
import * as Icons from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { CtaConfig } from '@/lib/layout/types';

/**
 * CTA 块（行动召唤）：标题 + 描述 + 一组按钮。
 * 主要靠 BlockShell 的样式（背景渐变 / 阴影）拉出视觉强度。
 */
export function BlockCta({ config }: { config: CtaConfig }) {
  return (
    <div className="mx-auto max-w-3xl space-y-3">
      {config.title && (
        <h2 className="font-display text-2xl font-semibold sm:text-3xl">{config.title}</h2>
      )}
      {config.description && (
        <p className="text-sm leading-relaxed text-foreground/70">{config.description}</p>
      )}
      {config.buttons.length > 0 && (
        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          {config.buttons.map((btn, i) => {
            const Icon = btn.icon ? resolveIcon(btn.icon) : null;
            return (
              <Link
                key={i}
                href={btn.href || '#'}
                className={cn(
                  'tappable inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-sm font-medium',
                  btn.primary
                    ? 'bg-primary text-primary-foreground shadow-glow-fuji hover:opacity-95'
                    : 'border border-border/60 bg-background/60 text-foreground/85 hover:border-primary/50 hover:text-primary',
                )}
              >
                {Icon && <Icon className="h-4 w-4" />}
                {btn.label}
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}

function resolveIcon(name: string): LucideIcon | null {
  const map = Icons as unknown as Record<string, LucideIcon>;
  const Found = map[name];
  if (typeof Found === 'function' || (typeof Found === 'object' && Found !== null)) return Found;
  return null;
}
