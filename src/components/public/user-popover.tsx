'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  LayoutDashboard,
  LogIn,
  LogOut,
  User as UserIcon,
  UserCog,
} from 'lucide-react';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { MediaImage } from './media-image';

interface CurrentUser {
  username: string;
  displayName: string;
  email?: string;
  avatarUrl: string | null;
  role: 'USER' | 'ADMIN' | 'SUPER_ADMIN';
}

/**
 * 外链头像组件：使用统一图片渲染器，站内 R2 地址与公开头像都可直接显示。
 * 加载错误时降级到 fallback 图形（首字母 / icon）。
 */
function ExternalAvatar({
  src,
  alt,
  fallback,
  className,
}: {
  src: string;
  alt: string;
  fallback: React.ReactNode;
  className?: string;
}) {
  const [errored, setErrored] = React.useState(false);
  if (errored) return <>{fallback}</>;
  return (
    <MediaImage
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      className={className}
      onError={() => setErrored(true)}
    />
  );
}

/**
 * 顶栏用户头像 + 悬浮菜单（参考兽音译者：登录后变成头像，hover 出菜单）
 *
 * - 未登录：显示「登录」胶囊按钮
 * - 已登录：显示圆形头像，鼠标悬浮 / focus 时弹出小卡片
 *   - 用户基础信息（昵称、@用户名、邮箱）
 *   - 用户中心 / 个人资料
 *   - 角色为 ADMIN / SUPER_ADMIN 时多一项「后台管理」
 *   - 退出登录
 *
 * 使用 hover 触发：在 Touch 设备上点头像也会切换显隐（focus-within）。
 */
export function UserPopover({ currentUser }: { currentUser: CurrentUser | null }) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);

  if (!currentUser) {
    return (
      <Link
        href="/login"
        className="tappable ml-1 inline-flex items-center gap-1.5 rounded-full border border-border/60 bg-background/60 px-3 py-1.5 text-xs text-foreground/80 backdrop-blur transition-colors hover:bg-foreground/5 hover:text-foreground"
      >
        <LogIn className="h-3.5 w-3.5" />
        登录
      </Link>
    );
  }

  const isAdmin =
    currentUser.role === 'ADMIN' || currentUser.role === 'SUPER_ADMIN';

  async function logout() {
    try {
      await fetch('/api/auth/logout', { method: 'POST', credentials: 'include' });
      toast.success('已退出登录');
      setOpen(false);
      router.refresh();
    } catch {
      toast.error('退出失败');
    }
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={currentUser.displayName}
          className={cn(
            'tappable ml-1 grid h-9 w-9 place-items-center overflow-hidden rounded-full',
            'border border-border/60 bg-background text-foreground/80',
            'transition-colors hover:border-primary/40 hover:text-primary',
          )}
          title={currentUser.displayName}
        >
        {currentUser.avatarUrl ? (
          <ExternalAvatar
            src={currentUser.avatarUrl}
            alt={currentUser.displayName}
            fallback={<UserIcon className="h-4 w-4" />}
            className="h-full w-full object-cover"
          />
        ) : (
          <UserIcon className="h-4 w-4" />
        )}
        </button>
      </PopoverTrigger>

      {/* 悬浮菜单 */}
      <PopoverContent
        role="menu"
        align="end"
        sideOffset={8}
        className="w-64 rounded-2xl p-3"
      >
        {/* 基础信息 */}
        <div className="flex items-center gap-3 rounded-xl bg-foreground/5 p-3">
          <div className="relative h-11 w-11 shrink-0 overflow-hidden rounded-xl bg-primary/15 ring-1 ring-border/50">
            {currentUser.avatarUrl ? (
              <ExternalAvatar
                src={currentUser.avatarUrl}
                alt={currentUser.displayName}
                fallback={
                  <span className="grid h-full w-full place-items-center font-display text-base font-bold text-primary">
                    {currentUser.displayName.slice(0, 1)}
                  </span>
                }
                className="h-full w-full object-cover"
              />
            ) : (
              <span className="grid h-full w-full place-items-center font-display text-base font-bold text-primary">
                {currentUser.displayName.slice(0, 1)}
              </span>
            )}
          </div>
          <div className="min-w-0 leading-tight">
            <div className="truncate text-sm font-semibold">
              {currentUser.displayName}
            </div>
            <div className="truncate text-[11px] text-foreground/55">
              @{currentUser.username}
            </div>
            {currentUser.email && (
              <div className="truncate text-[11px] text-foreground/45">
                {currentUser.email}
              </div>
            )}
          </div>
        </div>

        {/* 菜单项 */}
        <ul className="mt-2 space-y-0.5">
          <li>
            <Link
              href="/user"
              onClick={() => setOpen(false)}
              className="tappable flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm text-foreground/80 hover:bg-foreground/5 hover:text-foreground"
            >
              <UserCog className="h-4 w-4 text-foreground/55" />
              用户中心
            </Link>
          </li>
          {isAdmin && (
            <li>
              <Link
                href="/admin/dashboard"
                onClick={() => setOpen(false)}
                className="tappable flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm text-foreground/80 hover:bg-foreground/5 hover:text-foreground"
              >
                <LayoutDashboard className="h-4 w-4 text-foreground/55" />
                后台管理
                <span className="ml-auto rounded-full bg-primary/12 px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wider text-primary">
                  Admin
                </span>
              </Link>
            </li>
          )}
        </ul>

        <div className="my-2 border-t border-border/40" />

        <button
          type="button"
          onClick={logout}
          className="tappable flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm text-foreground/80 hover:bg-destructive/10 hover:text-destructive"
        >
          <LogOut className="h-4 w-4 text-foreground/55" />
          退出登录
        </button>
      </PopoverContent>
    </Popover>
  );
}
