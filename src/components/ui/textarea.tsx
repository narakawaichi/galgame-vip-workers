'use client';

import * as React from 'react';
import { cn } from '@/lib/utils';

export interface TextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  invalid?: boolean;
}

const Textarea = React.forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ className, invalid, rows = 4, ...props }, ref) => {
    return (
      <textarea
        ref={ref}
        rows={rows}
        {...props}
        className={cn(
          'w-full rounded-2xl border bg-white/60 px-3 py-2 text-sm outline-none transition-[border-color,box-shadow] placeholder:text-foreground/40 dark:bg-white/5',
          invalid
            ? 'border-destructive/60 focus:ring-2 focus:ring-destructive/30'
            : 'border-border hover:border-foreground/30 focus:border-primary/60 focus:ring-2 focus:ring-primary/20 dark:border-white/15 dark:hover:border-white/30',
          'resize-y disabled:cursor-not-allowed disabled:opacity-50',
          className,
        )}
      />
    );
  },
);
Textarea.displayName = 'Textarea';

export { Textarea };
