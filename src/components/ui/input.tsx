'use client';

import * as React from 'react';
import { cn } from '@/lib/utils';

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  invalid?: boolean;
  leftIcon?: React.ReactNode;
  rightSlot?: React.ReactNode;
}

const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, invalid, leftIcon, rightSlot, type = 'text', ...props }, ref) => {
    if (leftIcon || rightSlot) {
      return (
        <div
          className={cn(
            'group flex h-10 items-center gap-2 rounded-xl border bg-white/60 px-3 transition-[border-color,box-shadow] dark:bg-white/5',
            invalid
              ? 'border-destructive/60 focus-within:ring-2 focus-within:ring-destructive/30'
              : 'border-border focus-within:border-primary/60 focus-within:ring-2 focus-within:ring-primary/20 hover:border-foreground/30 dark:border-white/15 dark:hover:border-white/30',
            className,
          )}
        >
          {leftIcon && (
            <span className="text-foreground/50 group-focus-within:text-primary">{leftIcon}</span>
          )}
          <input
            ref={ref}
            type={type}
            {...props}
            className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-foreground/40 disabled:cursor-not-allowed disabled:opacity-50"
          />
          {rightSlot}
        </div>
      );
    }
    return (
      <input
        ref={ref}
        type={type}
        {...props}
        className={cn(
          'h-10 w-full rounded-xl border bg-white/60 px-3 text-sm outline-none transition-[border-color,box-shadow] placeholder:text-foreground/40 dark:bg-white/5',
          invalid
            ? 'border-destructive/60 focus:ring-2 focus:ring-destructive/30'
            : 'border-border hover:border-foreground/30 focus:border-primary/60 focus:ring-2 focus:ring-primary/20 dark:border-white/15 dark:hover:border-white/30',
          'disabled:cursor-not-allowed disabled:opacity-50',
          className,
        )}
      />
    );
  },
);
Input.displayName = 'Input';

export { Input };
