import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const badgeVariants = cva(
  'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-medium transition-colors',
  {
    variants: {
      variant: {
        default:
          'border-white/40 bg-white/60 text-foreground/80 dark:border-white/10 dark:bg-white/10',
        primary:
          'border-sakura-300/50 bg-sakura-100/80 text-sakura-700 dark:border-sakura-400/30 dark:bg-sakura-500/15 dark:text-sakura-200',
        secondary:
          'border-secondary/30 bg-sky2d-100/70 text-sky2d-700 dark:border-secondary/30 dark:bg-secondary/15 dark:text-sky2d-200',
        success:
          'border-emerald-300/40 bg-emerald-50 text-emerald-700 dark:border-emerald-400/30 dark:bg-emerald-500/15 dark:text-emerald-200',
        warning:
          'border-amber-300/40 bg-amber-50 text-amber-700 dark:border-amber-400/30 dark:bg-amber-500/15 dark:text-amber-200',
        danger:
          'border-rose-300/40 bg-rose-50 text-rose-700 dark:border-rose-400/30 dark:bg-rose-500/15 dark:text-rose-200',
        outline: 'border-foreground/20 bg-transparent text-foreground/70',
      },
    },
    defaultVariants: { variant: 'default' },
  },
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>, VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}
