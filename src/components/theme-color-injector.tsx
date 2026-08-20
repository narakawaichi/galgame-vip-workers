import * as React from 'react';
import { hexToHsl } from '@/lib/color';

/**
 * 服务端注入站点主题色到 :root --primary / --ring / --accent 等 CSS 变量
 * 使所有 Tailwind 工具类（bg-primary / ring / border-primary）自动跟随后台配置
 */
export function ThemeColorInjector({ themeColor }: { themeColor: string }) {
  const primary = hexToHsl(themeColor);
  if (!primary) return null;
  // Brand-colored action buttons stay legible on every configured theme color.
  // The public request is intentionally white text, so do not switch to dark
  // foreground text for pale custom colors.
  const fg = '0 0% 100%';
  const css = `:root{--primary:${primary};--primary-foreground:${fg};--ring:${primary};--sidebar-primary:${primary};}.dark{--primary:${primary};--primary-foreground:${fg};--ring:${primary};--sidebar-primary:${primary};}`;
  return <style dangerouslySetInnerHTML={{ __html: css }} />;
}
