import type { Metadata, Viewport } from 'next';
import './globals.css';
import { ThemeProvider } from '@/components/theme-provider';
import { ThemeColorInjector } from '@/components/theme-color-injector';
import { Toaster } from '@/components/ui/toaster';
import { ConfirmDialogProvider } from '@/components/ui/confirm-dialog';
import { getSitePublic } from '@/lib/site';
import { resolveSiteSeo } from '@/lib/seo';

export const dynamic = 'force-dynamic';

// 字体：改用系统字体栈（见 globals.css `:root` 里的 `--font-sans` 等）
// 原因：`next/font/google` 在 build 期会去 fonts.gstatic.com 下字体文件，
// 国内服务器经常访问失败导致 build 反复重试（~60s 超时后才继续）。
// 中文字体直接使用系统已装的 PingFang SC / Microsoft YaHei，视觉效果等价且零外网依赖。

export async function generateMetadata(): Promise<Metadata> {
  const site = await getSitePublic();
  const seo = resolveSiteSeo(site);
  const icons = site.faviconUrl
    ? { icon: site.faviconUrl, apple: site.faviconUrl }
    : { icon: '/icon.svg', apple: '/icon.svg' };

  return {
    title: {
      default: seo.title,
      template: `%s · ${seo.title}`,
    },
    description: seo.description,
    keywords: seo.keywords,
    icons,
    openGraph: {
      type: 'website',
      locale: 'zh_CN',
      title: seo.title,
      description: seo.description,
      siteName: site.siteName,
    },
    twitter: { card: 'summary', title: seo.title, description: seo.description },
  };
}

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#FDFCF8' },
    { media: '(prefers-color-scheme: dark)', color: '#14141D' },
  ],
  width: 'device-width',
  initialScale: 1,
};

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const site = await getSitePublic();
  const favicon = site.faviconUrl || '/icon.svg';
  return (
    <html lang="zh-CN" suppressHydrationWarning>
      <head>
        <ThemeColorInjector themeColor={site.themeColor} />
        <link rel="icon" href={favicon} />
        <link rel="apple-touch-icon" href={favicon} />
      </head>
      <body className="min-h-screen font-sans antialiased">
        <ThemeProvider
          attribute="class"
          defaultTheme="system"
          enableSystem
          disableTransitionOnChange={false}
        >
          <ConfirmDialogProvider>{children}</ConfirmDialogProvider>
          <Toaster />
        </ThemeProvider>
      </body>
    </html>
  );
}
