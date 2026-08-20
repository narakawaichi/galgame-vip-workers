'use client';

import { FormEvent, useState } from 'react';
import { CircleAlert, Mail, Save, Send } from 'lucide-react';
import { toast } from 'sonner';
import { FloatingSaveBar } from '@/components/admin/floating-save-bar';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { api, apiPost, ApiError } from '@/lib/fetcher';

interface InitialMail {
  enabled: boolean;
  smtpHost: string;
  smtpPort: number;
  smtpSecure: boolean;
  smtpUser: string;
  hasPassword: boolean;
  smtpPass: string;
  fromName: string;
  fromEmail: string;
  notifyEmail: string;
}

type MailSettings = Omit<InitialMail, 'smtpPass'>;

export function MailClient({ initial }: { initial: InitialMail }) {
  const { smtpPass: initialSmtpPass, ...initialSettings } = initial;
  const [settings, setSettings] = useState<MailSettings>(initialSettings);
  // The server sends the decrypted value only to this admin-only page. Track
  // whether the field was edited so unrelated saves keep the existing secret.
  const [smtpPass, setSmtpPass] = useState(initialSmtpPass);
  const [smtpPassTouched, setSmtpPassTouched] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [testEmail, setTestEmail] = useState('');
  const [testing, setTesting] = useState(false);

  function patch<K extends keyof MailSettings>(key: K, value: MailSettings[K]) {
    setSettings((previous) => ({ ...previous, [key]: value }));
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    setSubmitting(true);
    try {
      const saved = await api<InitialMail>('/api/admin/mail', {
        method: 'PUT',
        body: {
          ...settings,
          ...(smtpPassTouched ? { smtpPass: smtpPass.trim() } : {}),
        },
      });
      const { smtpPass: savedSmtpPass, ...savedSettings } = saved;
      setSettings(savedSettings);
      setSmtpPass(savedSmtpPass);
      setSmtpPassTouched(false);
      toast.success('SMTP 邮件配置已保存');
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : '保存失败');
    } finally {
      setSubmitting(false);
    }
  }

  async function sendTest() {
    if (!testEmail.trim()) {
      toast.error('请输入收件人邮箱');
      return;
    }
    setTesting(true);
    try {
      await apiPost('/api/admin/mail/test', { to: testEmail.trim() });
      toast.success('测试邮件已提交');
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : '发送失败');
    } finally {
      setTesting(false);
    }
  }

  return (
    <div className="max-w-3xl space-y-5">
      <header>
        <h1 className="font-display text-2xl font-bold">
          <Mail className="mr-1.5 inline h-6 w-6 text-fuji-500" />
          邮件配置
        </h1>
        <p className="mt-1 text-xs text-foreground/55">
          验证码和通知通过外部 SMTP 服务器发送，收件人使用用户填写的邮箱。
        </p>
      </header>

      <div className="flex gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-foreground/80">
        <CircleAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
        <p className="leading-6">
          邮件验证码和通知通过这里配置的外部 SMTP 服务器发送。请使用支持 465 或 587 端口的 SMTP
          服务，并填写 SMTP 服务允许使用的发件地址。收件人会使用用户填写的邮箱地址。
        </p>
      </div>

      <form
        noValidate
        onSubmit={save}
        className="space-y-4 rounded-xl border border-border/60 bg-card p-5 shadow-card-soft"
      >
        <label className="flex items-center justify-between rounded-lg border border-border/40 px-3 py-2">
          <span className="text-sm">启用邮件</span>
          <Switch checked={settings.enabled} onCheckedChange={(value) => patch('enabled', value)} />
        </label>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5 sm:col-span-2">
            <Label className="text-xs" htmlFor="mail-smtp-host">
              SMTP 主机
            </Label>
            <Input
              id="mail-smtp-host"
              value={settings.smtpHost}
              onChange={(event) => patch('smtpHost', event.target.value)}
              maxLength={200}
              placeholder="smtp.qq.com"
            />
            <p className="text-xs text-foreground/50">
              Workers 不能连接 25 端口，请使用 465 或 587。
            </p>
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs" htmlFor="mail-smtp-port">
              SMTP 端口
            </Label>
            <Input
              id="mail-smtp-port"
              type="number"
              min={1}
              max={65535}
              value={settings.smtpPort}
              onChange={(event) => patch('smtpPort', Number(event.target.value) || 0)}
            />
          </div>
          <label className="flex items-center justify-between self-end rounded-lg border border-border/40 px-3 py-2">
            <span className="text-sm">隐式 TLS（465）</span>
            <Switch
              checked={settings.smtpSecure}
              onCheckedChange={(value) => patch('smtpSecure', value)}
            />
          </label>
          <div className="space-y-1.5">
            <Label className="text-xs" htmlFor="mail-smtp-user">
              SMTP 用户名
            </Label>
            <Input
              id="mail-smtp-user"
              value={settings.smtpUser}
              onChange={(event) => patch('smtpUser', event.target.value)}
              maxLength={200}
              placeholder="通常是完整邮箱地址"
            />
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs" htmlFor="mail-smtp-pass">
              SMTP 授权码 / 密码
            </Label>
            <Input
              id="mail-smtp-pass"
              type="text"
              value={smtpPass}
              onChange={(event) => {
                setSmtpPassTouched(true);
                setSmtpPass(event.target.value);
              }}
              maxLength={500}
              placeholder={
                settings.hasPassword ? '已保存但暂时无法解密，请重新填写' : '请输入 SMTP 授权码'
              }
              autoComplete="off"
            />
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs" htmlFor="mail-from-name">
              发件人名称
            </Label>
            <Input
              id="mail-from-name"
              value={settings.fromName}
              onChange={(event) => patch('fromName', event.target.value)}
              maxLength={100}
              placeholder="Galgame VIP"
            />
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs" htmlFor="mail-from-address">
              发件人邮箱
            </Label>
            <Input
              id="mail-from-address"
              type="email"
              value={settings.fromEmail}
              onChange={(event) => patch('fromEmail', event.target.value)}
              maxLength={200}
              placeholder="例如：no-reply@example.com"
            />
            <p className="text-xs text-foreground/50">
              可自定义，但必须是有效邮箱，并且 SMTP 账号或服务商允许使用该地址。
            </p>
          </div>
          <div className="space-y-1.5 sm:col-span-2">
            <Label className="text-xs" htmlFor="mail-notify-address">
              运营通知邮箱
            </Label>
            <Input
              id="mail-notify-address"
              type="email"
              value={settings.notifyEmail}
              onChange={(event) => patch('notifyEmail', event.target.value)}
              maxLength={200}
              placeholder="接收待审评论等站点通知，可留空"
            />
          </div>
        </div>

        <div className="flex justify-end">
          <Button type="submit" disabled={submitting}>
            <Save className="mr-1 h-3.5 w-3.5" />
            {submitting ? '保存中...' : '保存配置'}
          </Button>
          <FloatingSaveBar submitting={submitting} label="保存配置" />
        </div>
      </form>

      <section className="space-y-3 rounded-xl border border-border/60 bg-card p-5 shadow-card-soft">
        <h2 className="font-display text-base font-semibold">发送测试邮件</h2>
        <div className="flex gap-2">
          <Input
            type="email"
            placeholder="收件人邮箱"
            value={testEmail}
            onChange={(event) => setTestEmail(event.target.value)}
            className="flex-1"
          />
          <Button type="button" onClick={sendTest} disabled={testing || !settings.enabled}>
            <Send className="mr-1 h-3.5 w-3.5" />
            {testing ? '发送中...' : '发送'}
          </Button>
        </div>
      </section>
    </div>
  );
}
