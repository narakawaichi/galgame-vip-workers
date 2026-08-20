'use client';

/**
 * 用户中心 · 账户安全（client）
 *
 *  三块功能各自独立 form，互不影响：
 *    1) 修改密码：邮箱 OTP（发到当前邮箱）+ 新密码
 *    2) 修改邮箱：旧邮箱 OTP（发到当前邮箱）+ 新邮箱地址
 *       —— 注：本次改为「旧邮箱发码」策略；新邮箱仅作为目标地址保存，
 *          后端会校验该旧邮箱发出的 OTP 通过后才更新到新邮箱。
 *    3) 第三方登录绑定：复用 <OAuthBindingSection>
 *
 *  OAuth 占位邮箱（如 `xxx@oauth.discord.local`）的用户：
 *    - 修改密码受阻：因为无法收 OTP，先去修改邮箱
 *    - 修改邮箱：本次改造下「旧邮箱发码」也走不通 —— 提示先绑定 OAuth 后用前端
 *               已绑定的 provider 解绑/重绑流程，或联系管理员
 */

import { FormEvent, useEffect, useState } from 'react';
import { KeyRound, Mail, Send, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ApiError, api } from '@/lib/fetcher';
import { OAuthBindingSection } from '@/components/public/oauth-binding-section';

interface Initial {
  username: string;
  email: string;
}

export function SecurityClient({ initial }: { initial: Initial }) {
  // 修改密码
  const [pwdCode, setPwdCode] = useState('');
  const [newPwd, setNewPwd] = useState('');
  const [savingPwd, setSavingPwd] = useState(false);
  const [pwdSending, setPwdSending] = useState(false);
  const [pwdCountdown, setPwdCountdown] = useState(0);

  // 修改邮箱：本地态保存"当前邮箱"以便换绑后立即更新展示
  const [currentEmail, setCurrentEmail] = useState(initial.email);
  const [newEmail, setNewEmail] = useState('');
  const [emailCode, setEmailCode] = useState('');
  const [savingEmail, setSavingEmail] = useState(false);
  const [emailSending, setEmailSending] = useState(false);
  const [emailCountdown, setEmailCountdown] = useState(0);

  // 占位邮箱（OAuth 注册自动生成的内部邮箱）
  const isPlaceholderEmail = /@oauth\.[a-z0-9_-]+\.local$/i.test(currentEmail);

  // 倒计时滴答
  useEffect(() => {
    if (pwdCountdown <= 0) return;
    const t = setTimeout(() => setPwdCountdown((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [pwdCountdown]);
  useEffect(() => {
    if (emailCountdown <= 0) return;
    const t = setTimeout(() => setEmailCountdown((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [emailCountdown]);

  // ── 密码 ──────────────────────────────────────
  async function sendPwdCode() {
    if (pwdCountdown > 0 || pwdSending) return;
    if (isPlaceholderEmail) {
      toast.error('请先在下方「修改邮箱」绑定真实邮箱后再设置密码');
      return;
    }
    setPwdSending(true);
    try {
      const r = await api<{ expiresIn: number }>('/api/auth/email-code', {
        method: 'POST',
        body: { purpose: 'CHANGE_PWD' },
      });
      toast.success(`验证码已发送至 ${maskEmail(currentEmail)}`);
      setPwdCountdown(Math.min(r.expiresIn, 60));
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : '发送失败');
    } finally {
      setPwdSending(false);
    }
  }

  async function changePwd(e: FormEvent) {
    e.preventDefault();
    setSavingPwd(true);
    try {
      await api('/api/auth/change-password', {
        method: 'POST',
        body: { code: pwdCode, newPassword: newPwd },
      });
      toast.success('密码已更新');
      setPwdCode('');
      setNewPwd('');
      setPwdCountdown(0);
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : '修改失败');
    } finally {
      setSavingPwd(false);
    }
  }

  // ── 邮箱（旧邮箱发码） ───────────────────────────
  async function sendEmailCode() {
    if (emailCountdown > 0 || emailSending) return;
    if (isPlaceholderEmail) {
      toast.error('OAuth 占位邮箱不能发码；请通过第三方绑定先获取真实邮箱');
      return;
    }
    setEmailSending(true);
    try {
      // purpose=CHANGE_EMAIL，不传 email 字段 → 后端发到当前账号邮箱
      const r = await api<{ expiresIn: number }>('/api/auth/email-code', {
        method: 'POST',
        body: { purpose: 'CHANGE_EMAIL' },
      });
      toast.success(`验证码已发送至当前邮箱 ${maskEmail(currentEmail)}`);
      setEmailCountdown(Math.min(r.expiresIn, 60));
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : '发送失败');
    } finally {
      setEmailSending(false);
    }
  }

  async function changeEmail(e: FormEvent) {
    e.preventDefault();
    setSavingEmail(true);
    try {
      const r = await api<{ email: string }>('/api/auth/change-email', {
        method: 'POST',
        body: { newEmail: newEmail.trim(), code: emailCode },
      });
      toast.success('邮箱已更新');
      setCurrentEmail(r.email);
      setNewEmail('');
      setEmailCode('');
      setEmailCountdown(0);
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : '修改失败');
    } finally {
      setSavingEmail(false);
    }
  }

  return (
    <div className="space-y-6">
      <header>
        <h1 className="font-display text-xl font-semibold">账户安全</h1>
        <p className="mt-1 text-sm text-foreground/55">
          修改密码、更换邮箱、绑定第三方登录。所有动作都需要验证码确认所有权。
        </p>
      </header>

      {/* ── 修改密码 ── */}
      <form
        noValidate
        onSubmit={changePwd}
        className="space-y-4 rounded-2xl border border-border/60 bg-card p-5 shadow-card-soft"
      >
        <header>
          <h2 className="inline-flex items-center gap-2 font-display text-base font-semibold">
            <KeyRound className="h-4 w-4 text-primary" />
            修改密码
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-foreground/55">
            {isPlaceholderEmail ? (
              <span className="text-destructive">
                请先在下方「修改邮箱」绑定真实邮箱后再设置密码。
              </span>
            ) : (
              <>
                验证码将发送到当前邮箱：
                <span className="font-medium text-foreground/80">{maskEmail(currentEmail)}</span>
              </>
            )}
          </p>
        </header>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="pwdCode">邮箱验证码</Label>
            <div className="flex gap-2">
              <Input
                id="pwdCode"
                inputMode="numeric"
                maxLength={6}
                value={pwdCode}
                onChange={(e) => setPwdCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="6 位验证码"
              />
              <Button
                type="button"
                variant="outline"
                onClick={sendPwdCode}
                disabled={pwdCountdown > 0 || pwdSending || isPlaceholderEmail}
                className="shrink-0 whitespace-nowrap"
              >
                {pwdSending ? (
                  <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Send className="mr-1 h-3.5 w-3.5" />
                )}
                {pwdCountdown > 0 ? `${pwdCountdown}s` : '发送验证码'}
              </Button>
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="newPwd">新密码</Label>
            <Input
              id="newPwd"
              type="password"
              value={newPwd}
              onChange={(e) => setNewPwd(e.target.value)}
              autoComplete="new-password"
              minLength={6}
              disabled={isPlaceholderEmail}
            />
          </div>
        </div>
        <div className="flex justify-end">
          <Button type="submit" disabled={savingPwd || isPlaceholderEmail}>
            <KeyRound className="mr-1 h-3.5 w-3.5" />
            {savingPwd ? '更新中…' : '更新密码'}
          </Button>
        </div>
      </form>

      {/* ── 修改邮箱（旧邮箱发码） ── */}
      <form
        noValidate
        onSubmit={changeEmail}
        className="space-y-4 rounded-2xl border border-border/60 bg-card p-5 shadow-card-soft"
      >
        <header>
          <h2 className="inline-flex items-center gap-2 font-display text-base font-semibold">
            <Mail className="h-4 w-4 text-primary" />
            修改邮箱
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-foreground/55">
            当前邮箱：
            <span className="font-medium text-foreground/80">
              {isPlaceholderEmail ? '未绑定（OAuth 占位邮箱）' : maskEmail(currentEmail)}
            </span>
            。<strong className="text-foreground/80">验证码会发到旧邮箱</strong>
            ，验证你对旧邮箱的所有权后才会绑到新邮箱。
          </p>
        </header>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="newEmail">新邮箱</Label>
            <Input
              id="newEmail"
              type="email"
              value={newEmail}
              onChange={(e) => setNewEmail(e.target.value)}
              placeholder="you@example.com"
              autoComplete="email"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="emailCode">旧邮箱验证码</Label>
            <div className="flex gap-2">
              <Input
                id="emailCode"
                inputMode="numeric"
                maxLength={6}
                value={emailCode}
                onChange={(e) => setEmailCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="6 位验证码"
              />
              <Button
                type="button"
                variant="outline"
                onClick={sendEmailCode}
                disabled={emailCountdown > 0 || emailSending || isPlaceholderEmail}
                className="shrink-0 whitespace-nowrap"
              >
                {emailSending ? (
                  <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Send className="mr-1 h-3.5 w-3.5" />
                )}
                {emailCountdown > 0 ? `${emailCountdown}s` : '发送到旧邮箱'}
              </Button>
            </div>
          </div>
        </div>
        <div className="flex justify-end">
          <Button type="submit" disabled={savingEmail}>
            <Mail className="mr-1 h-3.5 w-3.5" />
            {savingEmail ? '保存中…' : '更新邮箱'}
          </Button>
        </div>
      </form>

      {/* ── 第三方登录绑定 ── */}
      <OAuthBindingSection redirectAfterBind="/user/security" />
    </div>
  );
}

/** 把邮箱本地部分中间打码 */
function maskEmail(email: string): string {
  const at = email.indexOf('@');
  if (at < 0) return email;
  const local = email.slice(0, at);
  const domain = email.slice(at);
  if (local.length <= 2) return `${local[0] ?? ''}*${domain}`;
  if (local.length <= 4) return `${local.slice(0, 1)}***${local.slice(-1)}${domain}`;
  return `${local.slice(0, 2)}***${local.slice(-2)}${domain}`;
}
