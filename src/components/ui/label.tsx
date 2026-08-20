'use client';

import * as React from 'react';
import * as LabelPrimitive from '@radix-ui/react-label';
import { cn } from '@/lib/utils';

const Label = React.forwardRef<
  React.ElementRef<typeof LabelPrimitive.Root>,
  React.ComponentPropsWithoutRef<typeof LabelPrimitive.Root> & {
    required?: boolean;
    hint?: string;
  }
>(({ className, children, required, hint, ...props }, ref) => (
  <LabelPrimitive.Root
    ref={ref}
    className={cn('mb-1 flex items-center gap-1 text-xs font-medium text-foreground/80', className)}
    {...props}
  >
    {children}
    {required && <span className="text-destructive">*</span>}
    {hint && <span className="ml-1 text-foreground/40">· {hint}</span>}
  </LabelPrimitive.Root>
));
Label.displayName = LabelPrimitive.Root.displayName;

export { Label };
