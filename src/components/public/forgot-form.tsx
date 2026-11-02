'use client';

import { FormEvent, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Mail, KeyRound, ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { apiPost, ApiError } from '@/lib/fetcher';

export function ForgotForm() {
  const router = useRouter();
  const [step, setStep] = useState<1 | 2>(1);
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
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
      toast.error('请输入邮箱');
      return;
    }
    setSending(true);
    try {
      await apiPost('/api/auth/email-code', { email: email.trim(), purpose: 'RESET' });
      toast.success('如果邮箱已注册，验证码已发送');
      setCooldown(60);
      setStep(2);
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
      await apiPost('/api/auth/reset', {
        email: email.trim(),
        code,
        password,
      });
      toast.success('密码已重置，请使用新密码登录');
      router.replace('/login');
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : '重置失败');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form noValidate onSubmit={submit} className="space-y-4">
      <div className="space-y-1.5">
        <Label htmlFor="email">注册邮箱</Label>
        <div className="flex gap-2">
          <Input
            id="email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            maxLength={200}
            disabled={step === 2}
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

      {step === 2 && (
        <>
          <div className="space-y-1.5">
            <Label htmlFor="code">验证码</Label>
            <Input
              id="code"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              maxLength={6}
              placeholder="6 位验证码"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="password">新密码</Label>
            <Input
              id="password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              minLength={6}
              maxLength={128}
              placeholder="至少 6 位"
            />
          </div>
          <Button type="submit" className="w-full" disabled={submitting}>
            <ShieldCheck className="mr-1 h-3.5 w-3.5" />
            {submitting ? '提交中…' : '重置密码'}
          </Button>
        </>
      )}

      <p className="text-center text-xs text-foreground/55">
        想起来了？{' '}
        <Link href="/login" className="text-primary hover:underline">
          <KeyRound className="mr-1 inline h-3 w-3" />
          返回登录
        </Link>
      </p>
    </form>
  );
}
