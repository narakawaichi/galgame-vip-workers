'use client';

import { FormEvent, useEffect, useState } from 'react';
import { Loader2, ShieldCheck, UserPlus } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ApiError, apiGet, apiPost } from '@/lib/fetcher';

type BootstrapState = 'checking' | 'ready' | 'initialized' | 'error';

export function SetupForm() {
  const router = useRouter();
  const [bootstrapState, setBootstrapState] = useState<BootstrapState>('checking');
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let cancelled = false;
    apiGet<{ needsBootstrap: boolean }>('/api/auth/bootstrap')
      .then(({ needsBootstrap }) => {
        if (!cancelled) setBootstrapState(needsBootstrap ? 'ready' : 'initialized');
      })
      .catch(() => {
        // Keep the form available when a local Worker is briefly unavailable;
        // the POST endpoint still performs the authoritative bootstrap lock.
        if (!cancelled) setBootstrapState('error');
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (bootstrapState === 'initialized') router.replace('/login');
  }, [bootstrapState, router]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (username.trim().length < 3) {
      toast.error('用户名至少 3 位');
      return;
    }
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) {
      toast.error('请输入有效邮箱');
      return;
    }
    if (password.length < 6) {
      toast.error('密码至少 6 位');
      return;
    }
    if (password !== confirmPassword) {
      toast.error('两次输入的密码不一致');
      return;
    }

    setSubmitting(true);
    try {
      await apiPost('/api/auth/bootstrap', {
        username: username.trim(),
        displayName: displayName.trim() || undefined,
        email: email.trim(),
        password,
      });
      toast.success('超级管理员已创建');
      router.replace('/admin/dashboard');
      router.refresh();
    } catch (error) {
      if (error instanceof ApiError && error.code === 'ALREADY_INITIALIZED') {
        setBootstrapState('initialized');
      }
      toast.error(error instanceof ApiError ? error.message : '初始化失败');
    } finally {
      setSubmitting(false);
    }
  }

  if (bootstrapState === 'checking') {
    return (
      <div className="flex min-h-24 items-center justify-center text-sm text-foreground/60">
        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
        正在检查站点状态…
      </div>
    );
  }

  if (bootstrapState === 'initialized') {
    return (
      <div className="flex min-h-24 items-center justify-center text-sm text-foreground/60">
        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
        站点已初始化，正在返回登录页…
      </div>
    );
  }

  return (
    <form noValidate onSubmit={submit} className="space-y-4">
      <div className="rounded-xl border border-primary/20 bg-primary/5 px-3 py-3 text-xs leading-5 text-foreground/75">
        <ShieldCheck className="mr-1.5 inline h-3.5 w-3.5 text-primary" />
        这是一次性初始化入口。提交后账号会获得完整后台权限，普通注册也会自动开启。
        <div className="mt-1 text-foreground/55">密码至少 6 位；之后请使用同一账号登录后台。</div>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="setup-username">用户名</Label>
        <Input
          id="setup-username"
          value={username}
          onChange={(event) => setUsername(event.target.value)}
          maxLength={32}
          autoComplete="username"
          placeholder="3~32 位，字母、数字、下划线或连字符"
          autoFocus
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="setup-display-name">昵称</Label>
        <Input
          id="setup-display-name"
          value={displayName}
          onChange={(event) => setDisplayName(event.target.value)}
          maxLength={40}
          placeholder="留空则使用用户名"
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="setup-email">邮箱</Label>
        <Input
          id="setup-email"
          type="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          maxLength={200}
          autoComplete="email"
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="setup-password">密码</Label>
        <Input
          id="setup-password"
          type="password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          maxLength={128}
          autoComplete="new-password"
          placeholder="至少 6 位"
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="setup-password-confirm">确认密码</Label>
        <Input
          id="setup-password-confirm"
          type="password"
          value={confirmPassword}
          onChange={(event) => setConfirmPassword(event.target.value)}
          maxLength={128}
          autoComplete="new-password"
        />
      </div>
      <Button type="submit" className="w-full" loading={submitting}>
        <UserPlus className="h-4 w-4" />
        创建首位管理员
      </Button>
    </form>
  );
}
