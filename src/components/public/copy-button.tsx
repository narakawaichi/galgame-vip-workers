'use client';

import * as React from 'react';
import { Check, Copy } from 'lucide-react';
import { cn } from '@/lib/utils';

export function CopyButton({
  text,
  className,
  label = '复制',
  successLabel = '已复制',
  variant = 'ghost',
}: {
  text: string;
  className?: string;
  label?: string;
  successLabel?: string;
  variant?: 'ghost' | 'solid';
}) {
  const [copied, setCopied] = React.useState(false);
  React.useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(false), 1600);
    return () => clearTimeout(t);
  }, [copied]);

  const onClick = async () => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      // ignore
    }
  };

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={!text}
      className={cn(
        'inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium transition-all',
        variant === 'ghost'
          ? 'text-foreground/70 hover:bg-foreground/5 hover:text-foreground'
          : 'bg-primary text-primary-foreground shadow-card-soft hover:bg-primary/90',
        'disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:scale-100',
        className,
      )}
    >
      {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
      {copied ? successLabel : label}
    </button>
  );
}
