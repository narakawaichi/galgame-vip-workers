'use client';

import { Toaster as Sonner } from 'sonner';
import { useTheme } from '@/components/theme-provider';

/**
 * shadcn 风格的 Sonner 全局通知。
 * Sonner 自己负责堆叠、进出和 hover 展开动画，这里只提供主题与语义颜色。
 */
export function Toaster() {
  const { resolvedTheme } = useTheme();
  return (
    <Sonner
      position="bottom-right"
      richColors
      expand={false}
      gap={12}
      visibleToasts={4}
      theme={resolvedTheme === 'dark' ? 'dark' : 'light'}
      toastOptions={{
        classNames: {
          toast:
            'group toast group-[.toaster]:bg-background group-[.toaster]:text-foreground group-[.toaster]:border-border group-[.toaster]:shadow-lg',
          description: 'group-[.toast]:text-muted-foreground',
          actionButton: 'group-[.toast]:bg-primary group-[.toast]:text-primary-foreground',
          cancelButton: 'group-[.toast]:bg-muted group-[.toast]:text-muted-foreground',
        },
      }}
    />
  );
}
