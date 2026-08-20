'use client';

import { FormEvent, useState } from 'react';
import { Gamepad2, UserPlus } from 'lucide-react';
import { toast } from 'sonner';
import {
  SettingsCard,
  SettingsHeader,
  ToggleField,
} from '@/components/admin/settings/settings-bits';
import { api, ApiError } from '@/lib/fetcher';

export interface AuthInitial {
  enableRegister: boolean;
  enableEmailVerify: boolean;
  enableEmailLogin: boolean;
  steamLoginEnabled: boolean;
}

/** Central configuration for the shared account entrypoint and Steam OpenID. */
export function AuthClient({ initial }: { initial: AuthInitial }) {
  const [settings, setSettings] = useState<AuthInitial>(initial);
  const [submitting, setSubmitting] = useState(false);

  function patch<K extends keyof AuthInitial>(key: K, value: AuthInitial[K]) {
    setSettings((previous) => ({ ...previous, [key]: value }));
  }

  async function save(event?: FormEvent) {
    event?.preventDefault();
    setSubmitting(true);
    try {
      await api('/api/admin/site', { method: 'PUT', body: settings });
      toast.success('登录注册设置已保存');
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : '保存失败');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form noValidate onSubmit={save} className="mx-auto max-w-3xl space-y-5">
      <SettingsHeader
        title="登录注册"
        description="统一管理站内账号、邮箱验证码和 Steam 登录"
        submitting={submitting}
        onSubmit={save}
      />
      <SettingsCard title="账号" Icon={UserPlus}>
        <ToggleField
          label="开放注册"
          hint="关闭后普通访客不能创建新账号，首位管理员初始化不受影响"
          checked={settings.enableRegister}
          onChange={(value) => patch('enableRegister', value)}
        />
        <ToggleField
          label="注册需要邮箱验证码"
          hint="开启前请先在邮件配置中完成 SMTP 主机、端口、账号和授权码设置"
          checked={settings.enableEmailVerify}
          onChange={(value) => patch('enableEmailVerify', value)}
        />
        <ToggleField
          label="允许邮箱验证码登录"
          hint="开启后登录页提供无需密码的邮箱验证码入口，依赖已配置的 SMTP 邮件服务"
          checked={settings.enableEmailLogin}
          onChange={(value) => patch('enableEmailLogin', value)}
        />
      </SettingsCard>
      <SettingsCard title="Steam（OpenID 2.0）" Icon={Gamepad2}>
        <ToggleField
          label="启用 Steam 登录"
          hint="无需 OAuth Client；配置 Steam Web API Key 后可自动补全头像与昵称"
          checked={settings.steamLoginEnabled}
          onChange={(value) => patch('steamLoginEnabled', value)}
        />
      </SettingsCard>
    </form>
  );
}
