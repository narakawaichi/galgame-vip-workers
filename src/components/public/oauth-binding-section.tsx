'use client';

import { useEffect, useState } from 'react';
import { Gamepad2, Link2, Link2Off, Loader2, ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';
import { ApiError, api, apiGet } from '@/lib/fetcher';
import { useConfirm } from '@/components/ui/confirm-dialog';
import { Button } from '@/components/ui/button';

interface BoundSteamAccount {
  id: string;
  provider: 'STEAM';
  providerId: string;
  displayName: string | null;
  createdAt: string;
}

interface SitePublicLite {
  steamLoginEnabled: boolean;
}

const DEFAULT_REDIRECT = '/user/security';

/** Lets an account bind or unbind its one supported external identity: Steam. */
export function OAuthBindingSection({
  redirectAfterBind = DEFAULT_REDIRECT,
}: {
  redirectAfterBind?: string;
}) {
  const confirm = useConfirm();
  const [site, setSite] = useState<SitePublicLite | null>(null);
  const [account, setAccount] = useState<BoundSteamAccount | null>(null);
  const [loading, setLoading] = useState(true);
  const [unbinding, setUnbinding] = useState(false);

  useEffect(() => {
    let alive = true;
    void Promise.all([
      apiGet<SitePublicLite>('/api/public/site'),
      apiGet<BoundSteamAccount[]>('/api/u/me/oauth'),
    ])
      .then(([currentSite, accounts]) => {
        if (!alive) return;
        setSite(currentSite);
        setAccount(accounts.find((item) => item.provider === 'STEAM') ?? null);
      })
      .catch((error: unknown) => {
        if (alive) toast.error(error instanceof ApiError ? error.message : '加载 Steam 绑定信息失败');
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, []);

  async function unbind() {
    const accepted = await confirm({
      title: '解绑 Steam？',
      description: '解绑后将不能用该 Steam 账号登录。若账号还未设置密码，系统会拒绝此操作以防止账号无法登录。',
      tone: 'warning',
      confirmText: '解绑',
    });
    if (!accepted) return;
    setUnbinding(true);
    try {
      await api('/api/u/me/oauth/steam', { method: 'DELETE' });
      setAccount(null);
      toast.success('Steam 已解绑');
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : '解绑失败');
    } finally {
      setUnbinding(false);
    }
  }

  if (!loading && !site?.steamLoginEnabled && !account) return null;

  const bindHref = `/api/auth/oauth/steam/start?bind=1&redirect=${encodeURIComponent(redirectAfterBind)}`;
  return (
    <section className="space-y-4 rounded-2xl border border-border/60 bg-card p-5 shadow-card-soft">
      <header className="flex items-center gap-2">
        <ShieldCheck className="h-4 w-4 text-primary" />
        <h2 className="font-display text-base font-semibold">Steam 账号绑定</h2>
      </header>
      {loading ? (
        <div className="flex items-center gap-2 text-sm text-foreground/55">
          <Loader2 className="h-3.5 w-3.5 animate-spin" />加载中…
        </div>
      ) : (
        <div className="flex items-center gap-3 rounded-xl border border-border/40 bg-background/50 p-3">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-[#1B2838] text-white">
            <Gamepad2 className="h-4 w-4" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="text-sm font-medium">Steam</div>
            <div className="mt-0.5 truncate text-[11px] text-foreground/55">
              {account ? `已绑定 · ${account.displayName ?? account.providerId}` : '未绑定'}
            </div>
          </div>
          {account ? (
            <Button type="button" variant="outline" size="sm" onClick={unbind} disabled={unbinding}>
              {unbinding ? <Loader2 className="mr-1 h-3 w-3 animate-spin" /> : <Link2Off className="mr-1 h-3 w-3" />}
              解绑
            </Button>
          ) : site?.steamLoginEnabled ? (
            <Button asChild type="button" size="sm">
              <a href={bindHref}><Link2 className="mr-1 h-3 w-3" />绑定</a>
            </Button>
          ) : (
            <span className="text-xs text-foreground/45">站点未开启 Steam 登录</span>
          )}
        </div>
      )}
    </section>
  );
}
