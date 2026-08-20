'use client';

import { FormEvent, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Save, ShieldCheck, Unlock } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { api, apiPost, ApiError } from '@/lib/fetcher';
import { FloatingSaveBar } from '@/components/admin/floating-save-bar';

interface InitialPolicy {
  maxFailedAttempts: number;
  lockoutDuration: number;
  attemptWindow: number;
  publicRatePerMin: number;
  enableCaptcha: boolean;
  ipWhitelist: string;
  ipBlacklist: string;
}

interface Lockout {
  id: string;
  ip: string;
  lockedAt: string;
  expiresAt: string;
  reason: string | null;
}

export function SecurityClient({
  initial,
  lockouts,
}: {
  initial: InitialPolicy;
  lockouts: Lockout[];
}) {
  const router = useRouter();
  const [s, setS] = useState(initial);
  const [submitting, setSubmitting] = useState(false);

  function patch<K extends keyof InitialPolicy>(k: K, v: InitialPolicy[K]) {
    setS((prev) => ({ ...prev, [k]: v }));
  }

  async function save(e: FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      await api(`/api/admin/security`, { method: 'PUT', body: s });
      toast.success('已保存');
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : '保存失败');
    } finally {
      setSubmitting(false);
    }
  }

  async function unlock(ip: string) {
    try {
      await apiPost(`/api/admin/lockouts/unlock`, { ip });
      toast.success('已解锁');
      router.refresh();
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : '解锁失败');
    }
  }

  return (
    <div className="max-w-3xl space-y-5">
      <header>
        <h1 className="font-display text-2xl font-bold">
          <ShieldCheck className="mr-1.5 inline h-6 w-6 text-primary" />
          安全策略
        </h1>
        <p className="mt-1 text-xs text-foreground/55">
          仅超级管理员可调整登录失败阈值 / 锁定时长 / 限流 / 黑白名单
        </p>
      </header>

      <form
        noValidate
        onSubmit={save}
        className="space-y-4 rounded-2xl border border-border/60 bg-card p-5 shadow-card-soft"
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label className="text-xs">最大失败次数</Label>
            <Input
              type="number"
              value={s.maxFailedAttempts}
              onChange={(e) => patch('maxFailedAttempts', Number(e.target.value) || 5)}
              min={1}
              max={50}
            />
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs">锁定时长（秒）</Label>
            <Input
              type="number"
              value={s.lockoutDuration}
              onChange={(e) => patch('lockoutDuration', Number(e.target.value) || 600)}
              min={60}
            />
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs">统计窗口（秒）</Label>
            <Input
              type="number"
              value={s.attemptWindow}
              onChange={(e) => patch('attemptWindow', Number(e.target.value) || 900)}
              min={60}
            />
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs">公开 API 限流（次/分）</Label>
            <Input
              type="number"
              value={s.publicRatePerMin}
              onChange={(e) => patch('publicRatePerMin', Number(e.target.value) || 60)}
              min={10}
            />
          </div>
        </div>
        <label className="flex items-center justify-between rounded-xl border border-border/40 px-3 py-2">
          <span className="text-sm">启用图形验证码（前台敏感操作）</span>
          <Switch checked={s.enableCaptcha} onCheckedChange={(v) => patch('enableCaptcha', v)} />
        </label>
        <div className="space-y-1.5">
          <Label className="text-xs">IP 白名单（逗号 / 空白分隔）</Label>
          <Textarea
            rows={2}
            value={s.ipWhitelist}
            onChange={(e) => patch('ipWhitelist', e.target.value)}
            className="resize-none"
          />
        </div>
        <div className="space-y-1.5">
          <Label className="text-xs">IP 黑名单（逗号 / 空白分隔）</Label>
          <Textarea
            rows={2}
            value={s.ipBlacklist}
            onChange={(e) => patch('ipBlacklist', e.target.value)}
            className="resize-none"
          />
        </div>
        <div className="flex justify-end">
          <Button type="submit" disabled={submitting}>
            <Save className="mr-1 h-3.5 w-3.5" />
            {submitting ? '保存中…' : '保存'}
          </Button>
          <FloatingSaveBar submitting={submitting} />
        </div>
      </form>

      <section className="rounded-2xl border border-border/60 bg-card p-5 shadow-card-soft">
        <h2 className="font-display text-base font-semibold">当前锁定 IP（{lockouts.length}）</h2>
        {lockouts.length === 0 ? (
          <p className="py-6 text-center text-xs text-foreground/55">没有锁定中的 IP</p>
        ) : (
          <table className="mt-3 w-full text-sm">
            <thead className="text-xs text-foreground/55">
              <tr>
                <th className="px-2 py-2 text-left">IP</th>
                <th className="px-2 py-2 text-left">锁定时间</th>
                <th className="px-2 py-2 text-left">解除时间</th>
                <th className="px-2 py-2 text-left">原因</th>
                <th className="px-2 py-2 text-right">操作</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/40">
              {lockouts.map((l) => (
                <tr key={l.id}>
                  <td className="px-2 py-2 font-mono text-xs">{l.ip}</td>
                  <td className="px-2 py-2 text-xs">
                    {new Date(l.lockedAt).toLocaleString('zh-CN')}
                  </td>
                  <td className="px-2 py-2 text-xs">
                    {new Date(l.expiresAt).toLocaleString('zh-CN')}
                  </td>
                  <td className="px-2 py-2 text-xs text-foreground/65">{l.reason ?? '—'}</td>
                  <td className="px-2 py-2 text-right">
                    <button
                      type="button"
                      onClick={() => unlock(l.ip)}
                      className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2.5 py-0.5 text-[11px] text-primary hover:bg-primary/20"
                    >
                      <Unlock className="h-3 w-3" />
                      解锁
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}
