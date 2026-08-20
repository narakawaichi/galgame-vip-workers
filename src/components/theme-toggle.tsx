'use client';

import * as React from 'react';
import { Moon, Sun, Monitor } from 'lucide-react';
import { useTheme } from './theme-provider';
import { cn } from '@/lib/utils';

type Theme = 'light' | 'dark' | 'system';

const OPTIONS: {
  value: Theme;
  label: string;
  Icon: React.ComponentType<{ className?: string }>;
}[] = [
  { value: 'light', label: '浅色', Icon: Sun },
  { value: 'dark', label: '深色', Icon: Moon },
  { value: 'system', label: '跟随系统', Icon: Monitor },
];

/**
 * 三档主题切换器，radio 风格
 */
export function ThemeToggle() {
  const { theme, setTheme } = useTheme();
  const [mounted, setMounted] = React.useState(false);

  React.useEffect(() => setMounted(true), []);

  const active: Theme = mounted ? theme : 'system';

  return (
    <fieldset
      className={cn(
        'flex items-center gap-0.5 rounded-full border border-border/80 bg-background/70 p-0.5 shadow-sm backdrop-blur',
        'dark:bg-sumi-800/60',
      )}
    >
      <legend className="sr-only">切换主题</legend>
      {OPTIONS.map(({ value, label, Icon }) => {
        const selected = active === value;
        return (
          <label
            key={value}
            title={label}
            className={cn(
              'tappable relative grid h-7 w-7 cursor-pointer place-items-center rounded-full text-foreground/50 transition-all',
              'hover:text-primary',
              selected && 'bg-primary/10 text-primary shadow-sm',
            )}
          >
            <input
              type="radio"
              name="theme"
              value={value}
              checked={selected}
              onChange={() => setTheme(value)}
              className="sr-only"
              aria-label={label}
            />
            <Icon className="h-3.5 w-3.5" />
          </label>
        );
      })}
    </fieldset>
  );
}
