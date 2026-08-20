import { Wrench } from 'lucide-react';

/**
 * 维护中提示页。
 *
 * 由 SiteShell 在 maintenanceMode=true 且当前访客不是 ADMIN+ 时直接渲染，
 * 替代正常的页面内容；header / footer / dock 一律不展示，避免误导访客以为站点正常。
 */
export function MaintenancePage({
  siteName,
  message,
}: {
  siteName: string;
  message?: string | null;
}) {
  return (
    <main className="grid min-h-screen place-items-center bg-gradient-to-br from-fuji-50 via-background to-sakura-50 px-6 py-16 dark:from-sumi-900 dark:via-background dark:to-sumi-800">
      <div className="max-w-md text-center">
        <div className="mx-auto mb-5 grid h-16 w-16 place-items-center rounded-full bg-amber-500/15 text-amber-600 ring-1 ring-amber-500/30">
          <Wrench className="h-8 w-8" />
        </div>
        <h1 className="font-display text-2xl font-bold text-foreground">
          {siteName} · 维护中
        </h1>
        <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-foreground/65">
          {message?.trim()
            ? message
            : '站点正在升级维护，预计很快恢复。给您带来的不便敬请谅解。'}
        </p>
        <p className="mt-6 text-[11px] text-foreground/40">
          管理员可继续登录后台执行运维操作
        </p>
      </div>
    </main>
  );
}
