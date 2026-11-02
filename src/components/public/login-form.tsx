'use client';

import { FormEvent, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Mail, LogIn, KeyRound } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { apiGet, apiPost, ApiError } from '@/lib/fetcher';
import { cn } from '@/lib/utils';
import { OAuthButtons } from './oauth-buttons';

interface LoginResponse {
  id: string;
  username: string;
  displayName?: string;
  role: 'USER' | 'ADMIN' | 'SUPER_ADMIN';
  mustChangePwd?: boolean;
}

export function LoginForm({
  enableEmailLogin,
  steamLoginEnabled,
}: {
  enableEmailLogin: boolean;
  steamLoginEnabled: boolean;
}) {
  const router = useRouter();
  const search = useSearchParams();
  const redirect = search.get('redirect') || '/user';
  const isAdminRedirect = redirect.startsWith('/admin');
  // OAuth 回调失败时通过 ?error= 把错误带回来，弹一下 toast 让用户知道
  useEffect(() => {
    const e = search.get('error');
    if (e) toast.error(e);
  }, [search]);
  const [mode, setMode] = useState<'password' | 'email'>('password');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [sending, setSending] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [needsBootstrap, setNeedsBootstrap] = useState(false);
  // 发码倒计时定时器：组件卸载时清理，避免空转
  const cooldownTimer = useRef<number | null>(null);
  useEffect(
    () => () => {
      if (cooldownTimer.current !== null) window.clearInterval(cooldownTimer.current);
    },
    [],
  );

  useEffect(() => {
    let cancelled = false;
    apiGet<{ needsBootstrap: boolean }>('/api/auth/bootstrap')
      .then(({ needsBootstrap: needsSetup }) => {
        if (!cancelled) setNeedsBootstrap(needsSetup);
      })
      .catch(() => {
        // Hide the one-time setup link when the status cannot be verified.
        if (!cancelled) setNeedsBootstrap(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  async function sendCode() {
    if (!email.trim()) {
      toast.error('请输入邮箱');
      return;
    }
    setSending(true);
    try {
      await apiPost('/api/auth/email-code', { email: email.trim(), purpose: 'LOGIN' });
      toast.success('验证码已发送，请查收邮箱');
      setCooldown(60);
      const t = window.setInterval(() => {
        setCooldown((c) => {
          if (c <= 1) {
            window.clearInterval(t);
            return 0;
          }
          return c - 1;
        });
      }, 1000);
      cooldownTimer.current = t;
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : '发送失败');
    } finally {
      setSending(false);
    }
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      let user: LoginResponse;
      if (mode === 'password') {
        user = await apiPost<LoginResponse>('/api/auth/login', {
          identifier: identifier.trim(),
          password,
        });
      } else {
        user = await apiPost<LoginResponse>('/api/auth/login-email', {
          email: email.trim(),
          code,
        });
      }
      if (isAdminRedirect && user.role === 'USER') {
        toast.error('当前账号没有后台访问权限');
        router.replace('/user');
        router.refresh();
        return;
      }
      toast.success('登录成功');
      router.replace(redirect);
      router.refresh();
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : '登录失败');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form noValidate onSubmit={submit} className="space-y-4">
      {enableEmailLogin && (
        <div className="grid grid-cols-2 rounded-full border border-border/60 bg-muted/30 p-1 text-xs">
          <button
            type="button"
            onClick={() => setMode('password')}
            className={cn(
              'rounded-full py-1.5 transition',
              mode === 'password' ? 'bg-background shadow-sm' : 'text-foreground/60',
            )}
          >
            密码登录
          </button>
          <button
            type="button"
            onClick={() => setMode('email')}
            className={cn(
              'rounded-full py-1.5 transition',
              mode === 'email' ? 'bg-background shadow-sm' : 'text-foreground/60',
            )}
          >
            邮箱验证码
          </button>
        </div>
      )}

      {mode === 'password' ? (
        <>
          <div className="space-y-1.5">
            <Label htmlFor="identifier">用户名 / 邮箱</Label>
            <Input
              id="identifier"
              autoComplete="username"
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              maxLength={200}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="password">密码</Label>
            <Input
              id="password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              maxLength={128}
            />
          </div>
        </>
      ) : (
        <>
          <div className="space-y-1.5">
            <Label htmlFor="email">邮箱</Label>
            <Input
              id="email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              maxLength={200}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="code">验证码</Label>
            <div className="flex gap-2">
              <Input
                id="code"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                maxLength={6}
                placeholder="6 位验证码"
              />
              <Button
                type="button"
                variant="outline"
                disabled={sending || cooldown > 0 || !email.trim()}
                onClick={sendCode}
                className="shrink-0"
              >
                <Mail className="mr-1 h-3.5 w-3.5" />
                {cooldown > 0 ? `${cooldown}s` : '发送'}
              </Button>
            </div>
          </div>
        </>
      )}

      <Button type="submit" className="w-full" disabled={submitting}>
        <LogIn className="mr-1 h-3.5 w-3.5" />
        {submitting ? '登录中…' : '登录'}
      </Button>

      {steamLoginEnabled && <OAuthButtons steamEnabled={steamLoginEnabled} redirect={redirect} />}

      <div className="flex justify-between text-xs text-foreground/55">
        <Link href="/forgot" className="inline-flex items-center gap-1 hover:text-primary">
          <KeyRound className="h-3 w-3" />
          忘记密码
        </Link>
        <Link href="/register" className="hover:text-primary">
          没有账号？去注册
        </Link>
      </div>
      {needsBootstrap && (
        <div className="rounded-xl border border-primary/20 bg-primary/5 px-3 py-2.5 text-center text-xs text-foreground/65">
          <span>首次部署还没有管理员？</span>{' '}
          <Link href="/setup" className="font-medium text-primary underline-offset-4 hover:underline">
            创建首位管理员
          </Link>
        </div>
      )}
    </form>
  );
}
