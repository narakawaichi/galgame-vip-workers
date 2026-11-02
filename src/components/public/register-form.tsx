'use client';

import { FormEvent, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Mail, UserPlus } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { apiPost, ApiError } from '@/lib/fetcher';

/** The public account flow intentionally remains a single, low-friction form. */
export function RegisterForm({ needEmailVerify }: { needEmailVerify: boolean }) {
  const router = useRouter();
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [sending, setSending] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  // 发码倒计时定时器：组件卸载时清理
  const cooldownTimer = useRef<number | null>(null);
  useEffect(
    () => () => {
      if (cooldownTimer.current !== null) window.clearInterval(cooldownTimer.current);
    },
    [],
  );

  async function sendCode() {
    if (!email.trim()) {
      toast.error('请先填写邮箱');
      return;
    }
    setSending(true);
    try {
      await apiPost('/api/auth/email-code', { email: email.trim(), purpose: 'REGISTER' });
      toast.success('验证码已发送，请查收邮箱');
      setCooldown(60);
      const timer = window.setInterval(() => {
        setCooldown((current) => {
          if (current <= 1) {
            window.clearInterval(timer);
            return 0;
          }
          return current - 1;
        });
      }, 1000);
      cooldownTimer.current = timer;
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : '发送失败');
    } finally {
      setSending(false);
    }
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    setSubmitting(true);
    try {
      await apiPost('/api/auth/register', {
        username: username.trim(),
        displayName: displayName.trim() || undefined,
        email: email.trim(),
        password,
        code: needEmailVerify ? code : undefined,
      });
      toast.success('注册成功');
      router.replace('/user');
      router.refresh();
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : '注册失败');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form noValidate onSubmit={submit} className="space-y-4">
      <div className="space-y-1.5"><Label htmlFor="username">用户名</Label><Input id="username" autoComplete="username" value={username} onChange={(event) => setUsername(event.target.value)} maxLength={32} placeholder="3~32 位，字母数字与下划线" /></div>
      <div className="space-y-1.5"><Label htmlFor="displayName">昵称（可选）</Label><Input id="displayName" value={displayName} onChange={(event) => setDisplayName(event.target.value)} maxLength={40} placeholder="留空则使用用户名" /></div>
      <div className="space-y-1.5"><Label htmlFor="email">邮箱</Label><Input id="email" type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} maxLength={200} /></div>
      <div className="space-y-1.5"><Label htmlFor="password">密码</Label><Input id="password" type="password" autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} maxLength={128} placeholder="至少 6 位" /></div>
      {needEmailVerify && <div className="space-y-1.5"><Label htmlFor="code">邮箱验证码</Label><div className="flex gap-2"><Input id="code" value={code} onChange={(event) => setCode(event.target.value)} maxLength={6} placeholder="6 位验证码" /><Button type="button" variant="outline" disabled={sending || cooldown > 0 || !email.trim()} onClick={sendCode} className="shrink-0"><Mail className="mr-1 h-3.5 w-3.5" />{cooldown > 0 ? `${cooldown}s` : '发送'}</Button></div></div>}
      <Button type="submit" className="w-full" disabled={submitting}><UserPlus className="mr-1 h-3.5 w-3.5" />{submitting ? '提交中…' : '注册'}</Button>
      <p className="text-center text-xs text-foreground/55">已有账号？ <Link href="/login" className="text-primary hover:underline">去登录</Link></p>
    </form>
  );
}
