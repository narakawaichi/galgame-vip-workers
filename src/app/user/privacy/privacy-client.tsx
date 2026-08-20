'use client';

/*
 * 用户中心 · 隐私设置
 *
 * 当前只保留 NSFW 可见性偏好，设置变更会立即保存。
 */

import { useState } from 'react';
import { ShieldAlert, Save, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { Switch } from '@/components/ui/switch';
import { ApiError, api } from '@/lib/fetcher';

export function PrivacyClient({ initialAllowNsfw }: { initialAllowNsfw: boolean }) {
  const [allowNsfw, setAllowNsfw] = useState(initialAllowNsfw);
  const [saving, setSaving] = useState(false);

  async function toggleNsfw(next: boolean) {
    setAllowNsfw(next);
    setSaving(true);
    try {
      await api('/api/auth/profile', { method: 'PATCH', body: { allowNsfw: next } });
      toast.success(next ? '已开启 NSFW 显示' : '已关闭 NSFW 显示');
    } catch (e) {
      setAllowNsfw(!next); // 回滚
      toast.error(e instanceof ApiError ? e.message : '保存失败');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5">
      <header>
        <h1 className="font-display text-xl font-semibold">隐私设置</h1>
        <p className="mt-1 text-sm text-foreground/55">
          可见性偏好。这些设置只影响你自己看到的内容。
        </p>
      </header>

      <label className="flex items-start gap-3 rounded-2xl border border-border/60 bg-card p-4 shadow-card-soft">
        <Switch
          checked={allowNsfw}
          onCheckedChange={toggleNsfw}
          disabled={saving}
          aria-label="允许查看 NSFW 内容"
        />
        <div className="min-w-0 flex-1">
          <p className="inline-flex items-center gap-1.5 text-sm font-medium">
            <ShieldAlert className="h-3.5 w-3.5 text-destructive" />
            允许查看 NSFW 内容
            {saving && <Loader2 className="ml-1 h-3 w-3 animate-spin text-foreground/40" />}
          </p>
          <p className="mt-1 text-xs leading-relaxed text-foreground/60">
            打开后，全站标记为 NSFW · 18+ 的卡片与文章详情对你直接可见。
            <span className="text-foreground/45">关闭时卡片会模糊显示，文章详情页会拦截。</span>
          </p>
          <p className="mt-2 inline-flex items-center gap-1 text-[11px] text-foreground/45">
            <Save className="h-3 w-3" />
            开关变化会立即保存
          </p>
        </div>
      </label>
    </div>
  );
}
