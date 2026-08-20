'use client';

import * as React from 'react';

type Theme = 'light' | 'dark' | 'system';

interface ThemeProviderState {
  theme: Theme;
  resolvedTheme: 'light' | 'dark';
  setTheme: (theme: Theme) => void;
}

const ThemeContext = React.createContext<ThemeProviderState | undefined>(undefined);

export interface ThemeProviderProps {
  children: React.ReactNode;
  attribute?: 'class' | 'data-theme';
  defaultTheme?: Theme;
  enableSystem?: boolean;
  disableTransitionOnChange?: boolean;
  storageKey?: string;
}

const STORAGE_KEY_DEFAULT = 'roar-theme';

function getSystemTheme(): 'light' | 'dark' {
  if (typeof window === 'undefined') return 'light';
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function applyTheme(
  resolved: 'light' | 'dark',
  attribute: 'class' | 'data-theme',
  disableTransition: boolean,
) {
  const root = document.documentElement;

  if (disableTransition) {
    const css = document.createElement('style');
    css.appendChild(
      document.createTextNode(
        '*,*::before,*::after{transition:none !important;animation-duration:0s !important;}',
      ),
    );
    document.head.appendChild(css);
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        document.head.removeChild(css);
      });
    });
  }

  if (attribute === 'class') {
    root.classList.remove('light', 'dark');
    root.classList.add(resolved);
  } else {
    root.setAttribute('data-theme', resolved);
  }
  root.style.colorScheme = resolved;
}

export function ThemeProvider({
  children,
  attribute = 'class',
  defaultTheme = 'system',
  enableSystem = true,
  disableTransitionOnChange = false,
  storageKey = STORAGE_KEY_DEFAULT,
}: ThemeProviderProps) {
  const [theme, setThemeState] = React.useState<Theme>(defaultTheme);
  const [resolvedTheme, setResolvedTheme] = React.useState<'light' | 'dark'>('light');
  const mountedRef = React.useRef(false);

  // 初次挂载：从 localStorage 读取
  React.useEffect(() => {
    const stored = (typeof window !== 'undefined' &&
      localStorage.getItem(storageKey)) as Theme | null;
    const initial: Theme = stored ?? defaultTheme;
    const resolved = initial === 'system' ? getSystemTheme() : initial;
    setThemeState(initial);
    setResolvedTheme(resolved);
    applyTheme(resolved, attribute, false);
    mountedRef.current = true;
  }, [attribute, defaultTheme, storageKey]);

  // 主题变化：应用到 root 并写入 localStorage
  React.useEffect(() => {
    if (!mountedRef.current) return;
    const resolved = theme === 'system' ? getSystemTheme() : theme;
    setResolvedTheme(resolved);
    applyTheme(resolved, attribute, disableTransitionOnChange);
    try {
      localStorage.setItem(storageKey, theme);
    } catch {
      // ignore quota errors
    }
  }, [theme, attribute, disableTransitionOnChange, storageKey]);

  // 监听系统主题
  React.useEffect(() => {
    if (!enableSystem) return;
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = () => {
      if (theme === 'system') {
        const next = mq.matches ? 'dark' : 'light';
        setResolvedTheme(next);
        applyTheme(next, attribute, false);
      }
    };
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, [enableSystem, theme, attribute]);

  const value = React.useMemo<ThemeProviderState>(
    () => ({
      theme,
      resolvedTheme,
      setTheme: setThemeState,
    }),
    [theme, resolvedTheme],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const ctx = React.useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useTheme 必须在 ThemeProvider 内部使用');
  }
  return ctx;
}
