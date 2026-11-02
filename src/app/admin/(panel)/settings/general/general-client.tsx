'use client';

import { FormEvent, useState } from 'react';
import { Palette, Image as ImageIcon, AlignEndHorizontal, Wrench, Code } from 'lucide-react';
import { toast } from 'sonner';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { ImageUploadField } from '@/components/admin/image-upload-field';
import {
  SettingsCard,
  SettingsHeader,
  Field,
  ToggleField,
} from '@/components/admin/settings/settings-bits';
import { api, ApiError } from '@/lib/fetcher';

/**
 * 设置 → 常规：站点品牌（名称/副标题/Logo/Favicon/主题色）、背景图、页脚。
 *
 * 后端走通用的 PUT /api/admin/site，schema 全字段 optional，因此本页只需提交自己关心的字段。
 */

export interface GeneralInitial {
  siteName: string;
  siteSubtitle: string;
  logoUrl: string;
  faviconUrl: string;
  homeBgUrl: string;
  loginBgUrl: string;
  themeColor: string;
  footerText: string;
  customHtml: string;
  icp: string;
  maintenanceMode: boolean;
  maintenanceMessage: string;
}

export function GeneralClient({ initial }: { initial: GeneralInitial }) {
  const [s, setS] = useState<GeneralInitial>(initial);
  const [submitting, setSubmitting] = useState(false);

  function patch<K extends keyof GeneralInitial>(k: K, v: GeneralInitial[K]) {
    setS((prev) => ({ ...prev, [k]: v }));
  }

  // e 设为可选：FloatingSaveBar 通过 onSave 直接调，不带 FormEvent；外层 form onSubmit 仍能传 e
  async function save(e?: FormEvent) {
    e?.preventDefault();
    setSubmitting(true);
    try {
      await api(`/api/admin/site`, {
        method: 'PUT',
        body: {
          siteName: s.siteName,
          siteSubtitle: s.siteSubtitle,
          logoUrl: s.logoUrl || null,
          faviconUrl: s.faviconUrl || null,
          homeBgUrl: s.homeBgUrl || null,
          loginBgUrl: s.loginBgUrl || null,
          themeColor: s.themeColor,
          footerText: s.footerText || null,
          customHtml: s.customHtml || null,
          icp: s.icp || null,
          maintenanceMode: s.maintenanceMode,
          maintenanceMessage: s.maintenanceMessage || null,
        },
      });
      toast.success('已保存，前台 60s 内生效');
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : '保存失败');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form noValidate onSubmit={save} className="mx-auto max-w-5xl space-y-5">
      <SettingsHeader
        title="常规"
        description="品牌信息、背景图、页脚 — 保存后前台 60s 内生效"
        submitting={submitting}
        onSubmit={save}
      />

      <SettingsCard title="品牌信息" Icon={Palette}>
        <Field label="站点名称">
          <Input value={s.siteName} onChange={(e) => patch('siteName', e.target.value)} />
        </Field>
        <Field label="站点副标题">
          <Input value={s.siteSubtitle} onChange={(e) => patch('siteSubtitle', e.target.value)} />
        </Field>
        <Field label="Logo" hint="顶栏 / 抽屉 / 页脚共用，建议 256×256 png" fullWidth>
          <ImageUploadField
            label=""
            value={s.logoUrl}
            onChange={(v) => patch('logoUrl', v)}
            shape="square"
          />
        </Field>
        <Field label="Favicon" hint="浏览器标签页图标，建议 32×32 或 .ico" fullWidth>
          <ImageUploadField
            label=""
            value={s.faviconUrl}
            onChange={(v) => patch('faviconUrl', v)}
            shape="square"
            accept="image/*,.ico"
          />
        </Field>
        <Field label="主题色 HEX" fullWidth>
          <div className="flex gap-2">
            <Input
              value={s.themeColor}
              onChange={(e) => patch('themeColor', e.target.value)}
              maxLength={20}
            />
            <input
              type="color"
              value={s.themeColor}
              onChange={(e) => patch('themeColor', e.target.value)}
              className="h-9 w-12 cursor-pointer rounded-xl border border-border"
            />
          </div>
        </Field>
      </SettingsCard>

      <SettingsCard
        title="背景图"
        Icon={ImageIcon}
        description="首页/分类/搜索/标签等顶部 HERO 与文章详情若没有单独配置背景图时，自动使用此「默认背景图」。首页布局编辑器中的 HERO 块也可单独覆盖。"
      >
        <Field
          label="默认背景图"
          hint="建议 1600×900 横版；可在「首页布局」HERO 块中覆盖"
          fullWidth
        >
          <ImageUploadField
            label=""
            value={s.homeBgUrl}
            onChange={(v) => patch('homeBgUrl', v)}
            shape="wide"
          />
        </Field>
        <Field
          label="登录页背景图"
          hint="/login 、/register 、/forgot 背景，会以 cover 铺满"
          fullWidth
        >
          <ImageUploadField
            label=""
            value={s.loginBgUrl}
            onChange={(v) => patch('loginBgUrl', v)}
            shape="wide"
          />
        </Field>
      </SettingsCard>

      <SettingsCard title="页脚" Icon={AlignEndHorizontal}>
        <Field label="页脚文字" fullWidth>
          <Textarea
            rows={2}
            value={s.footerText}
            onChange={(e) => patch('footerText', e.target.value)}
            className="resize-none"
          />
        </Field>
        <Field label="ICP / 备案号" fullWidth>
          <Input value={s.icp} onChange={(e) => patch('icp', e.target.value)} />
        </Field>
      </SettingsCard>

      <SettingsCard
        title="自定义 HTML 注入"
        Icon={Code}
        description="粘贴任意 HTML 到前台 <body> 末尾：右下角悬浮图、公告条、统计代码（GA/百度）、客服挂件等。保存后前台约 60s 内生效。注入的 <script> 会被执行；请勿粘贴来源不明的代码。"
      >
        <Field
          label="自定义 HTML"
          hint="支持 HTML / 内联 CSS / JS。例：<a href='https://example.com' style='position:fixed;right:20px;bottom:90px;z-index:50'>点我</a>"
          fullWidth
        >
          <Textarea
            rows={6}
            value={s.customHtml}
            onChange={(e) => patch('customHtml', e.target.value)}
            placeholder={'<style>/* 你的样式 */</style>\n<a href="https://example.com" style="position:fixed;right:20px;bottom:90px;z-index:50">点我</a>'}
            className="resize-y font-mono text-xs"
            spellCheck={false}
          />
        </Field>
      </SettingsCard>

      <SettingsCard
        title="维护模式"
        Icon={Wrench}
        description="开启后访客与普通用户访问前台均看到「维护中」页。后台不受影响，管理员仍可正常访问前台预览。"
      >
        <ToggleField
          label="启用维护模式"
          hint="启用后非管理员访问前台会被引到「维护中」页"
          checked={s.maintenanceMode}
          onChange={(v) => patch('maintenanceMode', v)}
        />
        <Field label="提示文案" hint="留空走默认：「站点正在升级维护…」" fullWidth>
          <Textarea
            rows={3}
            value={s.maintenanceMessage}
            onChange={(e) => patch('maintenanceMessage', e.target.value)}
            placeholder="例：数据库迁移中，预计 22:00 恢复。"
            className="resize-none"
          />
        </Field>
      </SettingsCard>
    </form>
  );
}
