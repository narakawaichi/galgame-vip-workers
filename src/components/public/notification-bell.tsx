'use client';

import * as React from 'react';
import { Bell, Sparkles } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

type NotificationType = 'SYSTEM';

export interface NotifPreview {
  id: string;
  type: NotificationType;
  title: string;
  body: string | null;
  link: string | null;
  read: boolean;
  createdAt: string;
}

interface MessageOverviewResponse {
  ok?: boolean;
  error?: { message?: string };
  data?: { items?: NotifPreview[]; unread?: number };
}

const TYPE_ICON: Record<NotificationType, React.ComponentType<{ className?: string }>> = {
  SYSTEM: Sparkles,
};

const TYPE_TINT: Record<NotificationType, string> = {
  SYSTEM: 'text-amber-500',
};

interface Props {
  /** SiteShell SSR 已预取的未读数（首屏直接展示，无 loading 闪烁） */
  initialUnread: number;
  /** SiteShell SSR 已预取的全部站内通知 */
  initialItems: NotifPreview[];
}

/**
 * 顶栏「站内通知」铃铛入口：
 *  - 图标 + 未读数 badge（>99 显示 99+）
 *  - hover / 点击 → popover 预览全部管理员广播
 *  - 点击单条通知打开 Dialog 查看完整正文
 *
 * 行为参考 UserPopover：120ms 延迟收起避免误触；ESC 关闭。
 */
export function NotificationBell({ initialUnread, initialItems }: Props) {
  const [open, setOpen] = React.useState(false);
  const [unread, setUnread] = React.useState(initialUnread);
  const [items, setItems] = React.useState(initialItems);
  const [selected, setSelected] = React.useState<NotifPreview | null>(null);
  const refreshing = React.useRef(false);

  /** 打开 popover 时拉一次新数据，保持与服务端同步 */
  async function refresh() {
    if (refreshing.current) return;
    refreshing.current = true;
    try {
      const res = await fetch('/api/u/me/notifications', { credentials: 'include' });
      const json = (await res.json()) as MessageOverviewResponse;
      if (json.ok && json.data) {
        setItems(json.data.items ?? []);
        setUnread(Number(json.data.unread) || 0);
      }
    } catch {
      // 静默失败，保留本地缓存
    } finally {
      refreshing.current = false;
    }
  }

  async function openNotification(item: NotifPreview) {
    setSelected(item);
    setOpen(false);
    if (item.read) return;
    try {
      const response = await fetch(`/api/u/me/notifications/${item.id}`, {
        method: 'PATCH',
        credentials: 'include',
      });
      if (!response.ok) return;
      setItems((prev) => prev.map((n) => (n.id === item.id ? { ...n, read: true } : n)));
      setUnread((count) => Math.max(0, count - 1));
    } catch {
      // The dialog remains useful even if marking read fails.
    }
  }

  // API 已按发布时间倒序返回；不截断，后台有多少条前台就显示多少条。
  const preview = items;

  return (
    <>
      <Popover
        open={open}
        onOpenChange={(value) => {
          setOpen(value);
          if (value) void refresh();
        }}
      >
      <PopoverTrigger asChild>
        <button
          type="button"
          title="站内通知"
          className={cn(
            'tappable relative grid h-9 w-9 place-items-center rounded-full',
            'border border-border/60 bg-background text-foreground/80',
            'transition-colors hover:border-primary/40 hover:text-primary',
          )}
        >
        <Bell className="h-4 w-4" />
        {unread > 0 && (
          <span
            className="absolute -right-0.5 -top-0.5 inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-sakura-500 px-1 text-[10px] font-semibold leading-none text-white shadow"
            aria-label={`${unread} 条未读`}
          >
            {unread > 99 ? '99+' : unread}
          </span>
        )}
        </button>
      </PopoverTrigger>

      {/* popover */}
      <PopoverContent
        role="menu"
        align="end"
        sideOffset={8}
        className="w-80 rounded-2xl p-2"
      >
        {/* 头：标题与未读数量 */}
        <header className="flex items-center justify-between gap-2 px-2 py-1.5">
          <h3 className="inline-flex items-center gap-1.5 text-sm font-semibold">
            <Bell className="h-3.5 w-3.5 text-amber-500" />
            站内通知
            {unread > 0 && (
              <span className="rounded-full bg-sakura-500/15 px-1.5 py-0.5 text-[10px] font-medium text-sakura-700 dark:text-sakura-300">
                {unread} 未读
              </span>
            )}
          </h3>
        </header>

        <div className="my-1 border-t border-border/40" />

        {preview.length === 0 ? (
          <div className="py-8 text-center">
            <Bell className="mx-auto h-6 w-6 text-foreground/25" />
            <p className="mt-2 text-xs text-foreground/55">暂无消息</p>
          </div>
        ) : (
          <ul className="scrollbar-thin max-h-[60vh] overflow-y-auto">
            {preview.map((n) => {
              const Icon = TYPE_ICON[n.type] ?? Sparkles;
              const tint = TYPE_TINT[n.type] ?? 'text-amber-500';
              const inner = (
                <div
                  className={cn(
                    'flex items-start gap-2 rounded-lg p-2 transition',
                    n.read
                      ? 'hover:bg-foreground/5'
                      : 'bg-primary/5 ring-1 ring-primary/15 hover:bg-primary/10',
                  )}
                >
                  <span
                    className={cn(
                      'mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full bg-foreground/5',
                      tint,
                    )}
                  >
                    <Icon className="h-3.5 w-3.5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="line-clamp-1 text-xs font-semibold">{n.title}</p>
                      <span className="shrink-0 text-[10px] text-foreground/45">
                        {timeAgo(n.createdAt)}
                      </span>
                    </div>
                    {n.body && (
                      <p className="mt-0.5 line-clamp-2 text-[11px] text-foreground/65">
                        {n.body}
                      </p>
                    )}
                  </div>
                </div>
              );
              return (
                <li key={n.id}>
                  <button type="button" className="block w-full text-left" onClick={() => void openNotification(n)}>
                    {inner}
                  </button>
                </li>
              );
            })}
          </ul>
        )}

        <div className="my-1 border-t border-border/40" />

        <p className="px-2 py-2 text-center text-[11px] text-foreground/45">点击通知查看完整内容</p>
      </PopoverContent>
      </Popover>

      <Dialog open={selected !== null} onOpenChange={(value) => !value && setSelected(null)}>
      <DialogContent size="md">
        <DialogHeader>
          <DialogTitle>{selected?.title ?? '站内通知'}</DialogTitle>
          <DialogDescription>
            {selected ? timeAgo(selected.createdAt) : ''}
          </DialogDescription>
        </DialogHeader>
        <div className="max-h-[60vh] overflow-y-auto whitespace-pre-line text-sm leading-7 text-foreground/80">
          {selected?.body || '这条通知没有附加内容。'}
        </div>
        {selected?.link && (
          <DialogFooter>
            <a
              href={selected.link}
              className="inline-flex items-center justify-center rounded-lg bg-primary px-3 py-2 text-sm font-medium text-primary-foreground"
              onClick={() => setSelected(null)}
            >
              查看关联内容
            </a>
          </DialogFooter>
        )}
      </DialogContent>
      </Dialog>
    </>
  );
}

function timeAgo(date: string | Date): string {
  const t = new Date(date).getTime();
  const diff = Date.now() - t;
  const m = Math.floor(diff / 60000);
  if (m < 1) return '刚刚';
  if (m < 60) return `${m}分钟前`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}小时前`;
  const d = Math.floor(h / 24);
  if (d < 7) return `${d}天前`;
  return new Date(date).toLocaleDateString('zh-CN');
}
